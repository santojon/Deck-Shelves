"""What a renderer's record writer persists: each segment's new records and coverage, joined into
what the segment holds."""

from typing import Any

from ..datasets import Dataset
from ..session import Session, transact
from .records import EMPTY, Record, identity_of, join, ordered
from .segments import Segment, merged_coverage, merged_tombstones


def _stored(current: Segment, record: Record) -> Record:
    own = next(
        (item for item in current["records"] if identity_of(item) == identity_of(record)), None
    )
    fresh = {**record, "revision": (own["revision"] if own else 0) + 1}
    if own is None:
        return fresh
    return {**fresh, "value": join(own, fresh), "at": max(own["at"], record["at"])}


def _written(current: Segment | None, part: dict[str, Any]) -> Segment:
    base = current or EMPTY
    records = [_stored(base, record) for record in part["records"]]
    ids = {identity_of(record) for record in records}
    kept = [item for item in base["records"] if identity_of(item) not in ids]
    coverage = merged_coverage(base["coverage"], part["coverage"])
    tombstones = merged_tombstones(base["tombstones"], [])
    return {
        **base,
        "records": ordered(kept + records),
        "coverage": coverage,
        "tombstones": tombstones,
    }


def write_parts(
    session: Session, dataset: Dataset, account: str, parts: list[dict[str, Any]]
) -> None:
    """Joins each part into its segment of one account, in one commit."""
    updates = [
        (
            dataset,
            {"account": account, "id": part["id"]},
            lambda current, part=part: _written(current, part),
        )
        for part in parts
    ]
    transact(session, updates)
