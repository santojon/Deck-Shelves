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
    period_range,
    years_of,
)
from .records import Record, join_all, later, unheld
from .segments import Segment, read_segments


def _segments_in(session: Session, dataset: Dataset, account: str, span: Range) -> list[Segment]:
    years = [year for year in years_of(span) if inside(period_range(year), span)]
    return [
        segment for _, segment in read_segments(session, dataset, account, months_of(span) + years)
    ]


def answering(records: list[Record], span: Range) -> list[Record]:
    """The records that answer for a range: inside it, and not already counted by a consolidated one."""
    return [record for record in unheld(records) if inside(period_range(record["period"]), span)]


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


def _coverage(segments: list[Segment], span: Range) -> dict[str, Any]:
    spans = [item["range"] for segment in segments for item in segment["coverage"]]
    covered = joined([part for part in (clipped(item, span) for item in spans) if part])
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
    of two origins add; an observed metric answers its later reading."""
    span = checked_range(query.get("range"))
    account = query.get("account")
    account = "unassigned" if account is None else account
    segments = _segments_in(session, dataset, account, span)
    records = answering([record for segment in segments for record in segment["records"]], span)
    groups = _grouped(records)
    coverage = _coverage(segments, span)
    return [
        _result(dataset, groups, metric, entity, coverage)
        for metric, entity in _pairs(query, records)
    ]
