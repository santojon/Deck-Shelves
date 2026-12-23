"""Verified HTTPS for the backend's network calls: the TLS context, the name lookups, connections,
reads and redirects that keep to a deadline, one JSON GET through them to the store API, the
redaction that keeps tokens out of error text, and what kind of failure a call met."""
import functools
import http.client
import json
import os
import re
import socket
import ssl
import threading
import time
import urllib.error
import urllib.request
from typing import Iterator
from urllib.parse import urlsplit

from deck_shelves_backend.network import failure_reason


def _build_ssl_context() -> ssl.SSLContext:
    """Verified TLS context for the Steam API calls this file makes.

    SteamOS's default CA search can come up empty inside the plugin's
    sandboxed process, which used to make cert verification for
    steam.*/steamcommunity.* fail — that was previously "fixed" by
    disabling verification outright (`check_hostname=False`,
    `CERT_NONE`), which instead let ANY certificate through: a hostile
    Wi-Fi network could MITM the connection and steal the Steam session
    token or swap the downloaded update zip for a malicious one.
    Supplementing (never replacing — `load_verify_locations` adds to the
    existing trust store) with the distro's own CA bundle keeps
    verification on."""
    ctx = ssl.create_default_context()
    for candidate in ("/etc/ssl/certs/ca-certificates.crt", "/etc/ssl/cert.pem"):
        if os.path.exists(candidate):
            try:
                ctx.load_verify_locations(cafile=candidate)
            except Exception:
                pass
            break
    return ctx


_SSL_CTX = _build_ssl_context()


def _redact_secrets(text: str) -> str:
    """Strip auth tokens before a string is logged or returned to the frontend —
    some urllib / SSL errors stringify the full request URL, which carries the
    wishlist `access_token`; that must never reach the logs a bug report bundles."""
    return re.sub(r"(access_token|token|jwt)=[^&\s\"'}]+", r"\1=REDACTED", text,
                  flags=re.IGNORECASE)


_PAST = "past the time limit"
# The most one read hands back; less when less has arrived.
_PIECE = 65536


def check_deadline(deadline: float) -> None:
    if time.monotonic() > deadline:
        raise TimeoutError(_PAST)


def arriving(resp, deadline: float) -> Iterator[bytes]:
    """A body in the pieces it arrives in, no read started past the deadline. read1 hands back what
    one read of the socket brought, where read would wait for a whole piece: a server sending a few
    bytes at a time could hold that wait far past the deadline."""
    while True:
        check_deadline(deadline)
        piece = resp.read1(_PIECE)
        if not piece:
            return
        yield piece


_LOOKUP_PAST = f"name lookup {_PAST}"
_lookup = socket.getaddrinfo


def _look_up(host: str, port: int, found: list, done: threading.Event) -> None:
    try:
        found.append(_lookup(host, port, type=socket.SOCK_STREAM))
    except OSError as error:
        found.append(error)
    done.set()


def resolved(host: str, port: int, deadline: float) -> list:
    """The host's addresses. Python's lookup takes no time-out, so it runs in a thread of its own
    and the wait for it ends at the deadline; a lookup that outlasts it finishes unheard."""
    check_deadline(deadline)
    found: list = []
    done = threading.Event()
    threading.Thread(target=_look_up, args=(host, port, found, done), daemon=True).start()
    if not done.wait(max(0.0, deadline - time.monotonic())):
        raise TimeoutError(_LOOKUP_PAST)
    if isinstance(found[0], OSError):
        raise found[0]
    return found[0]


def _reached(addresses: list, deadline: float, step: float) -> socket.socket:
    """A connection to the first address that takes one, each try waiting no longer than the step
    or the time left."""
    failure: OSError = OSError("no address to connect to")
    for *_, address in addresses:
        check_deadline(deadline)
        try:
            return socket.create_connection(address[:2], min(step, deadline - time.monotonic()))
        except OSError as error:
            failure = error
    raise failure


def _connect_by(deadline: float, address: tuple, step: float, *_: object) -> socket.socket:
    host, port = address
    return _reached(resolved(host, port, deadline), deadline, step)


def _deadline_connection(deadline: float, host: str, **kwargs) -> http.client.HTTPSConnection:
    """An HTTPS connection whose name lookup and connect keep to the call's deadline; the TLS
    handshake still names the host, for its certificate. http.client connects through the
    instance's `_create_connection`, which takes the lookup with it."""
    connection = http.client.HTTPSConnection(host, **kwargs)
    connection._create_connection = functools.partial(_connect_by, deadline)
    return connection


class DeadlineHTTPS(urllib.request.HTTPSHandler):
    """HTTPS through the verified context, every connection of it kept to the deadline."""

    def __init__(self, deadline: float) -> None:
        super().__init__(context=_SSL_CTX)
        self.deadline = deadline

    def https_open(self, req):
        return self.do_open(functools.partial(_deadline_connection, self.deadline), req, context=self._context)


class CheckedRedirects(urllib.request.HTTPRedirectHandler):
    """Follows a redirect only to an address `allowed` takes, and only before the deadline; any other
    hop is refused before it is asked."""

    refusal = "redirected off the allowed hosts"

    def __init__(self, deadline: float) -> None:
        self.deadline = deadline

    def allowed(self, url: str) -> bool:
        return False

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Closed unread: urllib reads a redirect's whole body before the next hop, with no deadline.
        fp.close()
        if not self.allowed(newurl):
            raise ValueError(self.refusal)
        check_deadline(self.deadline)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


# The store API's host, the only one a wishlist request or its redirects may reach, and the largest
# answer read; a list of thousands of games is well under it.
_API_HOST = "api.steampowered.com"
_MAX_ANSWER = 4 * 1024 * 1024
# The whole wishlist read, both requests and the token between them, has the total: no request, read
# or redirect starts past it, and no wait on the network lasts longer than the step. After the
# renderer's own 10 s read, the answer still comes back inside the core's 35 s wait for the wishlist.
_WISHLIST_TOTAL_S = 15
_WISHLIST_STEP_S = 5


class ApiRedirects(CheckedRedirects):
    """Follows a redirect only to the store API's host over HTTPS on its default port."""

    refusal = "wishlist redirected off the store API"

    def allowed(self, url: str) -> bool:
        target = urlsplit(url)
        return target.scheme == "https" and target.netloc.lower() == _API_HOST


def _api_opener(deadline: float) -> urllib.request.OpenerDirector:
    return urllib.request.build_opener(DeadlineHTTPS(deadline), ApiRedirects(deadline))


def _capped(resp, deadline: float) -> bytearray:
    data = bytearray()
    for piece in arriving(resp, deadline):
        data += piece
        if len(data) > _MAX_ANSWER:
            raise ValueError("wishlist answer over its size cap")
    return data


def _fetch_json_page(req: "urllib.request.Request", deadline: float):
    """One HTTPS GET through the verified TLS context, its hops checked, its answer capped, and all
    of it before the deadline: (status, parsed JSON)."""
    check_deadline(deadline)
    with _api_opener(deadline).open(req, timeout=_WISHLIST_STEP_S) as resp:
        if resp.status != 200:
            return resp.status, {}
        data = _capped(resp, deadline)
    return 200, json.loads(data.decode("utf-8"))


def failure_of(error: BaseException) -> str:
    """offline, timed-out or failed: what kept a request from an answer, told as the core's request
    tells it. urllib wraps the cause in a URLError."""
    cause = error.reason if isinstance(error, urllib.error.URLError) else error
    return failure_reason(cause if isinstance(cause, BaseException) else error)
