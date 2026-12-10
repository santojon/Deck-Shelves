"""An answer that arrives a few bytes at a time, on a clock of its own, and a name lookup that does
not answer, for the backend's time limits. Nothing reaches the network."""
import http.client
import io
import socket
import threading


class Clock:
    """Stands in for time.monotonic: it moves only when a slow answer is read."""

    def __init__(self, now: float = 100.0):
        self.now = now

    def __call__(self) -> float:
        return self.now


class Trickle(io.RawIOBase):
    """The raw bytes of an answer, a few per read of the socket, each read a second of the clock."""

    def __init__(self, raw: bytes, clock: Clock, size: int = 16):
        super().__init__()
        self.raw, self.clock, self.size = raw, clock, size

    def readable(self) -> bool:
        return True

    def readinto(self, buffer) -> int:
        self.clock.now += 1
        piece = self.raw[:min(self.size, len(buffer))]
        self.raw = self.raw[len(piece):]
        buffer[:len(piece)] = piece
        return len(piece)


class _Socket:
    def __init__(self, raw: Trickle):
        self.raw = raw

    def makefile(self, mode):
        return io.BufferedReader(self.raw)


def slow_response(raw: bytes, clock: Clock) -> http.client.HTTPResponse:
    """A response whose status line and headers have arrived, its body still trickling in."""
    response = http.client.HTTPResponse(_Socket(Trickle(raw, clock)), method="GET")
    response.begin()
    return response


class SlowLookup:
    """Stands in for the name lookup: it answers nothing until released, then fails as an unknown
    name. It keeps each name and port asked."""

    def __init__(self):
        self.asked = []
        self.released = threading.Event()

    def __call__(self, host, port, **kwargs):
        self.asked.append((host, port))
        self.released.wait(10)
        raise socket.gaierror(socket.EAI_NONAME, "released")
