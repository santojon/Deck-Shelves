"""History records and the segments that hold them, joined the way the renderer joins them."""

import math
from typing import Any

from ..answers import Refused
from ..text import compact
from .periods import Range, is_period, level_of, period_range

Record = dict[str, Any]
EMPTY: dict[str, list[Any]] = {"records": [], "coverage": [], "tombstones": []}


def series_of(record: Record) -> str:
    """The identity of a record without its period: who wrote what about which entity."""
    origin = record["origin"]
    entity = record.get("entity") or ""
    return compact(
        [origin.get("device"), origin.get("epoch"), record["metric"], entity, record["kind"]]
    )


def identity_of(record: Record) -> str:
    return series_of(record) + record["period"]


def _number(value: Any) -> bool:
    plain = isinstance(value, (int, float)) and not isinstance(value, bool)
    return plain and math.isfinite(value)


def _count(value: Any) -> bool:
    return _number(value) and float(value).is_integer() and value >= 0


def _members(value: Any) -> bool:
    return isinstance(value, list) and all(isinstance(member, str) for member in value)


FITS = {
    "count": _count,
    "sum": _number,
    "max": _number,
    "min": _number,
    "last": _number,
    "set": _members,
}


def record_error(record: Record) -> Refused | None:
    """Why a value does not fit its kind or its period is not one, if so."""
    if not is_period(record.get("period")):
        return Refused("bad-period", period=str(record.get("period")))
    fit = FITS.get(record.get("kind"))
    return (
        None
        if fit and fit(record.get("value"))
        else Refused("bad-value", kind=str(record.get("kind")))
    )


def later(a: Record, b: Record) -> Record:
    """The later of two writes: by time, then by revision."""
    return b if b["at"] > a["at"] or (b["at"] == a["at"] and b["revision"] > a["revision"]) else a


JOINS = {
    "count": lambda a, b: a + b,
    "sum": lambda a, b: a + b,
    "max": max,
    "min": min,
    "set": lambda a, b: sorted(set(a) | set(b)),
}


def join(a: Record, b: Record) -> Any:
    """Two values of one kind joined; for `last`, the later write's."""
    return later(a, b)["value"] if a["kind"] == "last" else JOINS[a["kind"]](a["value"], b["value"])


def _shaped(raw: Any) -> bool:
    if not isinstance(raw, dict) or not isinstance(raw.get("origin"), dict):
        return False
    texts = isinstance(raw.get("metric"), str) and isinstance(raw.get("period"), str)
    whole = isinstance(raw.get("revision"), int) and not isinstance(raw.get("revision"), bool)
    return texts and whole and _number(raw.get("at")) and record_error(raw) is None


def is_segment(raw: Any) -> bool:
    """Whether a stored value is a segment whose records all fit."""
    if not isinstance(raw, dict) or not isinstance(raw.get("records"), list):
        return False
    lists = isinstance(raw.get("coverage"), list) and isinstance(raw.get("tombstones"), list)
    return lists and all(map(_shaped, raw["records"]))


def ordered(records: list[Record]) -> list[Record]:
    """Records in one stored order, so equal segments are equal text."""
    return sorted(records, key=identity_of)


def unit_in(consolidated: str, period: str) -> str:
    """The part of a finer period a consolidated one counts in: a day of a month, a month of a year."""
    return period if level_of(consolidated) == "month" else period[:7]


def holds(consolidated: Record, record: Record) -> bool:
    """Whether a consolidated record already counts a finer record of its series."""
    within = record["period"].startswith(consolidated["period"] + "-")
    if not within or series_of(consolidated) != series_of(record):
        return False
    folded = consolidated.get("folded")
    return folded is None or unit_in(consolidated["period"], record["period"]) in folded


def counted_in(record: Record) -> list[Range]:
    """The days a record counts: of a consolidated one, those of the days or months it names."""
    folded = record.get("folded")
    named = bool(folded) and isinstance(folded, list) and all(is_period(unit) for unit in folded)
    return [period_range(unit) for unit in (folded if named else [record["period"]])]


def unheld(records: list[Record]) -> list[Record]:
    """The records no consolidated record among them already counts."""
    consolidated = [record for record in records if level_of(record["period"]) != "day"]
    return [record for record in records if not any(holds(other, record) for other in consolidated)]


def join_all(records: list[Record]) -> Record:
    """Several values of one series joined by their kind, with the latest time and revision."""
    total = records[0]
    for record in records[1:]:
        total = {
            **record,
            "value": join(total, record),
            "at": max(total["at"], record["at"]),
            "revision": max(total["revision"], record["revision"]),
        }
    return total
