"""Range queries: each metric's joined value per entity over a half-open range of local days."""

from typing import Any

from ..datasets import Dataset
from ..session import Session
from ..text import compact
from .periods import (
    Range,
    checked_range,
    clipped,
    inside,
    joined,
    months_of,
    overlaps,
    period_range,
    without,
    years_of,
)
from .records import Record, counted_in, join_all, later, unheld
from .segments import Segment, read_segments


def _segments_in(session: Session, dataset: Dataset, account: str, span: Range) -> list[Segment]:
    ids = months_of(span) + years_of(span)
    return [segment for _, segment in read_segments(session, dataset, account, ids)]


def _is_within(record: Record, span: Range) -> bool:
    return all(inside(days, span) for days in counted_in(record))


def _is_cut_by(record: Record, span: Range) -> bool:
    days = counted_in(record)
    return not _is_within(record, span) and any(overlaps(part, span) for part in days)


def _group_key(metric: str, entity: Any) -> str:
    return compact([metric, entity or ""])


def _grouped(records: list[Record]) -> dict[str, list[Record]]:
    groups: dict[str, list[Record]] = {}
    for record in records:
        groups.setdefault(_group_key(record["metric"], record.get("entity")), []).append(record)
    return groups


def _observed_once(records: list[Record]) -> list[Record]:
    by_period: dict[str, Record] = {}
    for record in records:
        own = by_period.get(record["period"])
        by_period[record["period"]] = later(own, record) if own else record
    return list(by_period.values())


def _collected(segments: list[Segment], span: Range) -> list[Range]:
    spans = [item["range"] for segment in segments for item in segment["coverage"]]
    return joined([part for part in (clipped(item, span) for item in spans) if part])


def _coverage(collected: list[Range], cut: list[Record], span: Range) -> dict[str, Any]:
    """The days covered: not a period whose value cannot be told apart from that of days out of
    the range."""
    covered = collected
    for record in cut:
        days = period_range(record["period"])
        covered = [part for item in covered for part in without(item, days)]
    whole = len(covered) == 1 and covered[0] == span
    status = "known" if whole else "partial" if covered else "unknown"
    return {"covered": covered, "status": status}


def _pairs(query: dict[str, Any], records: list[Record]) -> list[tuple[str, Any]]:
    pairs = []
    for metric in query["metrics"]:
        found = list(
            dict.fromkeys(record.get("entity") for record in records if record["metric"] == metric)
        )
        asked = query.get("entities")
        entities = asked if asked is not None else found or [None]
        pairs.extend((metric, entity) for entity in entities)
    return pairs


def _result(
    dataset: Dataset,
    groups: dict[str, list[Record]],
    metric: str,
    entity: Any,
    coverage: dict[str, Any],
) -> dict[str, Any]:
    group = groups.get(_group_key(metric, entity), [])
    counted = _observed_once(group) if metric in dataset.observed else group
    value = join_all(counted)["value"] if counted else None
    own = {"metric": metric, **({"entity": entity} if entity is not None else {})}
    return {**own, **({"value": value} if value is not None else {}), **coverage}


def query_range(session: Session, dataset: Dataset, query: dict[str, Any]) -> list[dict[str, Any]]:
    """Each metric's joined value per entity over the range, with the days covered. Counts and sums
    of two origins add; an observed metric answers its later reading. A consolidated record answers
    when every day it counts is in the range; otherwise its period is not covered."""
    span = checked_range(query.get("range"))
    account = query.get("account")
    account = "unassigned" if account is None else account
    segments = _segments_in(session, dataset, account, span)
    counted = unheld([record for segment in segments for record in segment["records"]])
    records = [record for record in counted if _is_within(record, span)]
    groups = _grouped(records)
    collected = _collected(segments, span)
    cut = [record for record in counted if _is_cut_by(record, span)]
    coverage = {
        metric: _coverage(collected, [one for one in cut if one["metric"] == metric], span)
        for metric in query["metrics"]
    }
    return [
        _result(dataset, groups, metric, entity, coverage[metric])
        for metric, entity in _pairs(query, records)
    ]
