"""The logger the edition's methods write to: the loader's, or one on stderr where the loader's
module is absent, as in the tests."""
import logging
import sys

try:
    import decky as _loader
except ImportError:
    _loader = None


def _make_stderr_logger() -> logging.Logger:
    log = logging.getLogger("deck-shelves")
    if not log.handlers:
        handler = logging.StreamHandler(sys.stderr)
        handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
        log.addHandler(handler)
        log.setLevel(logging.INFO)
        log.propagate = False
    return log


logger = getattr(_loader, "logger", None) or _make_stderr_logger()
