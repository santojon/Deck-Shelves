"""Answers in the shape the TypeScript side reads: `{ok: True, ...}` or `{ok: False, code, params}`."""

import errno
import functools
from collections.abc import Callable
from typing import Any

Answer = dict[str, Any]


class Refused(Exception):
    """A failure with a code from the library's closed list and plain parameters."""

    def __init__(self, code: str, /, **params: str | int | bool) -> None:
        super().__init__(code)
        self.code = code
        self.params = params

    def answer(self) -> Answer:
        return {"ok": False, "code": self.code, "params": self.params}


def answer(**more: Any) -> Answer:
    return {"ok": True, **more}


_CODES = {
    errno.ENOSPC: "no-space",
    errno.EDQUOT: "no-space",
    errno.EACCES: "no-access",
    errno.EPERM: "no-access",
    errno.EROFS: "no-access",
}


def refused_by(error: OSError) -> Refused:
    """The failure an operating system error means to the library."""
    return Refused(_CODES.get(error.errno or 0, "unavailable"))


def answering(method: Callable[..., Answer]) -> Callable[..., Answer]:
    """A method that answers its failure instead of raising it."""

    @functools.wraps(method)
    def run(*args: Any, **named: Any) -> Answer:
        try:
            return method(*args, **named)
        except Refused as refusal:
            return refusal.answer()
        except OSError as error:
            return refused_by(error).answer()
        # The consumer's validators and merges run here too: a throw in one is not an answer.
        except Exception:  # noqa: BLE001
            return Refused("unavailable").answer()

    return run
