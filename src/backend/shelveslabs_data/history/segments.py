"""History datasets: one segment per month, with its days, and one per year."""

from collections.abc import Iterable
from typing import Any

from ..datasets import Dataset, read_document
from ..session import Session
from ..text import compact
from .periods import joined, level_of, overlaps, period_range
from .records import EMPTY, Record, identity_of, is_segment, ordered, series_of, unheld

Segment = dict[str, Any]


def segment_of(period: str) -> str:
    """The segment a period's records live in: the month for days and months, the year for years."""
    return period if level_of(period) == "year" else period[:7]


def removed(tombstones: list[Any], record: Record) -> bool:
    """Whether a tombstone left by the user's removal covers a record."""
    return any(
        series_of(stone) == series_of(record)
        and overlaps(stone["range"], period_range(record["period"]))
        for stone in tombstones
    )


def _higher(a: Record, b: Record) -> Record:
    return b if b["revision"] > a["revision"] else a


def _merged_records(current: Segment, incoming: Segment, revive: bool) -> list[Record]:
    kept = {identity_of(record): record for record in current["records"]}
    for record in incoming["records"]:
        if revive or not removed(current["tombstones"], record):
            own = kept.get(identity_of(record))
            kept[identity_of(record)] = _higher(own, record) if own else record
    return list(kept.values())


def merged_coverage(a: Iterable[Any], b: Iterable[Any]) -> list[Any]:
    """Each origin's spans joined where they overlap or touch, in one stored order."""
    origins: dict[str, dict[str, Any]] = {}
    for span in [*a, *b]:
        found = origins.setdefault(
            compact(span["origin"]), {"origin": span["origin"], "ranges": []}
        )
        found["ranges"].append(span["range"])
    return [
        {"origin": found["origin"], "range": span}
        for _, found in sorted(origins.items())
        for span in joined(found["ranges"])
    ]


def _span_of(stone: Any) -> str:
    return compact({key: value for key, value in stone.items() if key != "at"})


def merged_tombstones(a: list[Any], b: list[Any]) -> list[Any]:
    """One tombstone per series and range, the latest removal kept, in one stored order."""
    every: dict[str, Any] = {}
    for stone in [*a, *b]:
        span = _span_of(stone)
        own = every.get(span)
        if own is None or stone["at"] > own["at"]:
            every[span] = stone
    return sorted(every.values(), key=compact)


def merge_segments(current: Segment | None, incoming: Segment, revive: bool = False) -> Segment:
    """Joins two segments of one period: new identities added, the higher revision kept, nothing a
    tombstone covers brought back, and no detail a consolidated record already counts."""
    base = current or EMPTY
    return {
        "records": ordered(unheld(_merged_records(base, incoming, revive))),
        "coverage": merged_coverage(base["coverage"], incoming["coverage"]),
        "tombstones": merged_tombstones(base["tombstones"], incoming["tombstones"]),
    }


def history_dataset(id: str, observed: Iterable[str] = (), quota: int | None = None) -> Dataset:
    """A history dataset: account-scoped, essential, in the backup's `history` folder. Metrics in
    `observed` are readings of one figure: a query answers the later one."""
    return Dataset(
        id=id,
        version=1,
        scope="account",
        durability="essential",
        validate=is_segment,
        merge=merge_segments,
        replace=lambda _, incoming: incoming,
        quota=quota,
        section="history",
        observed=frozenset(observed),
    )


def accounts_of(session: Session, dataset: Dataset) -> list[str]:
    """The accounts a history dataset holds segments for."""
    prefix = dataset.id + ":"
    own = [key.split(":")[1] for key in session.records.sorted_keys() if key.startswith(prefix)]
    return list(dict.fromkeys(own))


def read_segments(
    session: Session, dataset: Dataset, account: str, ids: list[str]
) -> list[tuple[str, Segment]]:
    """The segments among `ids` that exist, with their ids."""
    found = []
    for one in ids:
        document = read_document(session.records, dataset, {"account": account, "id": one})
        if document:
            found.append((one, document["value"]))
    return found
