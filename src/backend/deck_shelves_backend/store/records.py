"""The record the backend keeps for the document: the state, its revision, its write time and the
save that wrote it."""

import json
import math
from dataclasses import dataclass
from typing import Any

FILE = "settings.json"
PREVIOUS = "settings.json.bak"
# The largest record and settings file the backend reads or writes. A hundred shelves, ten profiles
# and two more accounts on the device take about 10 MB written with indentation.
MAX_SIZE = 16 * 1024 * 1024


class UnreadableRecord(ValueError):
    """Bytes that hold neither a record nor a document."""


@dataclass(frozen=True)
class Origin:
    """The renderer store that sent a save, and the save's number in it."""

    session: str
    order: int


@dataclass(frozen=True)
class Record:
    state: dict[str, Any]
    rev: int
    # Milliseconds since the epoch, as the renderer counts time.
    updated_at: int
    origin: Origin | None = None


@dataclass(frozen=True)
class Found:
    """What a folder holds for the record: a record, nothing, or a file that does not read."""

    path: str
    record: Record | None = None
    unreadable: bool = False
    data: bytes | None = None


def _count(value: Any) -> int:
    number = isinstance(value, (int, float)) and not isinstance(value, bool)
    return int(value) if number and math.isfinite(value) else 0


def origin_of(value: Any) -> Origin | None:
    """The origin a save carries, or None when the value is not one."""
    if not isinstance(value, dict):
        return None
    session, order = value.get("session"), value.get("order")
    if isinstance(session, str) and session and type(order) is int:
        return Origin(session, order)
    return None


def parse_record(data: bytes) -> Record | None:
    """A record, or None when it holds no document; raises a ValueError when it does not read.

    A flat document from releases before the wrapper reads as revision 0 written at time 0.
    """
    value = json.loads(data.decode("utf-8"))
    if not isinstance(value, dict):
        raise UnreadableRecord(type(value).__name__)
    if "state" not in value:
        return Record(value, 0, 0)
    if not isinstance(value["state"], dict):
        return None
    rev = max(_count(value.get("rev")), 0)
    updated_at = _count(value.get("updatedAt"))
    return Record(value["state"], rev, updated_at, origin_of(value.get("origin")))


def record_bytes(record: Record) -> bytes:
    body: dict[str, Any] = {
        "state": record.state,
        "rev": record.rev,
        "updatedAt": record.updated_at,
    }
    if record.origin is not None:
        body["origin"] = {"session": record.origin.session, "order": record.origin.order}
    return json.dumps(body, ensure_ascii=False).encode("utf-8")
