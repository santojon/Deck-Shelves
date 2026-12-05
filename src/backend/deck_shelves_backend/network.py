"""HTTPS GETs to the hosts the online features ask, with TLS verified, for an edition's Network
port. Any renderer script can call it, so it sends only what those features ask: nothing the caller
gives goes on the wire but the address."""

import errno
import http.client
import io
import os
import re
import socket
import ssl
import time
from collections.abc import Callable
from contextlib import closing
from typing import Any, Protocol
from urllib.parse import SplitResult, urlsplit

HOSTS = ("store.steampowered.com",)

# The feature asks within 4 to 6 s and gets about 20 KB at most.
LONGEST_MS = 10_000
LARGEST = 1 << 20

# Added to the default trust store, never in place of it: some sandboxed processes find no
# certificates on their own.
_BUNDLES = ("/etc/ssl/certs/ca-certificates.crt", "/etc/ssl/cert.pem")

_PRINTABLE = re.compile(r"[\x21-\x7e]+")
_UNREACHABLE = (errno.ENETDOWN, errno.ENETUNREACH, errno.EHOSTDOWN, errno.EHOSTUNREACH)


class Connection(Protocol):
    def settimeout(self, timeout: float) -> None: ...
    def sendall(self, data: bytes) -> None: ...
    def recv_into(self, buffer: Any) -> int: ...
    def close(self) -> None: ...


Connect = Callable[[str, float], Connection]
Clock = Callable[[], float]


class AnswerTooLarge(http.client.HTTPException):
    pass


def tls_context() -> ssl.SSLContext:
    context = ssl.create_default_context()
    bundle = next((path for path in _BUNDLES if os.path.exists(path)), None)
    if bundle:
        try:
            context.load_verify_locations(cafile=bundle)
        except (OSError, ssl.SSLError):
            pass
    return context


def _connect_with(context: ssl.SSLContext) -> Connect:
    def connect(host: str, timeout: float) -> Connection:
        # A failed handshake closes the socket itself.
        return context.wrap_socket(
            socket.create_connection((host, 443), timeout), server_hostname=host
        )

    return connect


def allowed(address: Any) -> bool:
    if not isinstance(address, str) or not _PRINTABLE.fullmatch(address):
        return False
    try:
        parts = urlsplit(address)
    except ValueError:
        return False
    return parts.scheme == "https" and parts.netloc in HOSTS


def _timeout_allowed(timeout_ms: Any) -> bool:
    number = isinstance(timeout_ms, (int, float)) and not isinstance(timeout_ms, bool)
    return number and 1 <= timeout_ms <= LONGEST_MS


def refusal(address: Any, method: Any, headers: Any, body: Any, timeout_ms: Any) -> str | None:
    """Why a request goes unsent, or None for one the online features make."""
    if not allowed(address):
        return "address not allowed"
    if method != "GET" or headers not in (None, {}) or body not in (None, ""):
        return "only a GET without headers or body"
    if not _timeout_allowed(timeout_ms):
        return "time-out not allowed"
    return None


def failure_reason(error: BaseException) -> str:
    """`timed-out`, `offline` when the host cannot be reached, else `failed`."""
    if isinstance(error, TimeoutError):
        return "timed-out"
    unreachable = isinstance(error, (socket.gaierror, ConnectionError)) or (
        isinstance(error, OSError) and error.errno in _UNREACHABLE
    )
    return "offline" if unreachable else "failed"


class _Timed(io.RawIOBase):
    """A connection whose every send and read waits only for the time left before the deadline."""

    def __init__(self, connection: Connection, deadline: float, clock: Clock) -> None:
        self._connection = connection
        self._deadline = deadline
        self._clock = clock

    def _wait(self) -> None:
        left = self._deadline - self._clock()
        if left <= 0:
            raise TimeoutError("past the request's time-out")
        self._connection.settimeout(left)

    def send(self, data: bytes) -> None:
        self._wait()
        self._connection.sendall(data)

    def readable(self) -> bool:
        return True

    def readinto(self, buffer: Any) -> int:
        self._wait()
        return self._connection.recv_into(buffer)

    def makefile(self, mode: str) -> io.BufferedReader:
        return io.BufferedReader(self)


def _get(parts: SplitResult) -> bytes:
    target = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
    return (
        f"GET {target} HTTP/1.1\r\nHost: {parts.netloc}\r\n"
        "Accept-Encoding: identity\r\nConnection: close\r\n\r\n"
    ).encode("ascii")


def _body(response: http.client.HTTPResponse) -> bytes:
    body = response.read(LARGEST + 1)
    if len(body) > LARGEST:
        raise AnswerTooLarge()
    if response.length:
        raise http.client.IncompleteRead(body, response.length)
    return body


def _answer(response: http.client.HTTPResponse, body: bytes) -> dict[str, Any]:
    kind = response.getheader("Content-Type")
    return {
        "status": response.status,
        "headers": {} if kind is None else {"Content-Type": kind},
        "body": body.decode("utf-8", errors="replace"),
    }


class Network:
    """Sends only what the online features ask, to the listed hosts; every status is an answer and
    a redirect is not followed."""

    def __init__(self, connect: Connect | None = None, clock: Clock = time.monotonic) -> None:
        self._connect = connect or _connect_with(tls_context())
        self._clock = clock

    def request(
        self,
        address: Any,
        method: Any = "GET",
        headers: Any = None,
        body: Any = None,
        timeout_ms: Any = LONGEST_MS,
    ) -> dict[str, Any]:
        refused = refusal(address, method, headers, body, timeout_ms)
        if refused:
            return {"failure": "refused", "message": refused}
        try:
            return self._exchange(urlsplit(address), timeout_ms / 1000)
        except (OSError, ValueError, http.client.HTTPException) as error:
            # The kind alone: an error's text may carry the address or the answer.
            return {"failure": failure_reason(error), "message": type(error).__name__}

    def _exchange(self, parts: SplitResult, seconds: float) -> dict[str, Any]:
        deadline = self._clock() + seconds
        with closing(self._connect(parts.netloc, seconds)) as connection:
            timed = _Timed(connection, deadline, self._clock)
            timed.send(_get(parts))
            response = http.client.HTTPResponse(timed)  # type: ignore[arg-type]
            response.begin()
            return _answer(response, _body(response))
