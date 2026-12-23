"""Removal with tombstones, and the merge of segments from a file or another device."""

from typing import Any

from ..datasets import Dataset, list_documents
from ..session import Session, transact
from .periods import Range, checked_range, clipped, overlaps, period_range, without
from .records import EMPTY, Record
from .segments import Segment, accounts_of, merge_segments

EVERYTHING = {"from": "0000-01-01", "to": "9999-12-31"}


def _tombstone(record: Record, span: Range, at: int) -> dict[str, Any]:
    entity = {"entity": record["entity"]} if record.get("entity") is not None else {}
    return {
        "origin": record["origin"],
        "metric": record["metric"],
        **entity,
        "kind": record["kind"],
        "range": span,
        "at": at,
    }


def cut_segment(segment: Segment, one: str, span: Range, at: int) -> Segment:
    """A segment without what falls in a range, with a tombstone per removed series."""
    part = clipped(span, period_range(one)) or span
    hit = [overlaps(period_range(record["period"]), span) for record in segment["records"]]
    gone = [record for record, cut in zip(segment["records"], hit, strict=True) if cut]
    coverage = [
        {"origin": item["origin"], "range": rest}
        for item in segment["coverage"]
        for rest in without(item["range"], span)
    ]
    cut = {
        "records": [record for record, cut in zip(segment["records"], hit, strict=True) if not cut],
        "coverage": coverage,
        "tombstones": [],
    }
    stones = segment["tombstones"] + [_tombstone(record, part, at) for record in gone]
    return merge_segments(cut, {**EMPTY, "tombstones": stones})


def _targets(
    session: Session, dataset: Dataset, span: Range, account: str | None
) -> list[tuple[str, str]]:
    found = []
    for one in [account] if account else accounts_of(session, dataset):
        ids = list_documents(session.records, dataset, one)
        found.extend((one, segment) for segment in ids if overlaps(period_range(segment), span))
    return found


def remove_history(
    session: Session, dataset: Dataset, raw: Any, at: int, account: str | None = None
) -> int:
    """Removes the records, consolidations and coverage in scope, in one commit, and leaves a
    tombstone per removed series and range so a merge does not bring them back."""
    span = checked_range(raw) if raw is not None else EVERYTHING
    found = _targets(session, dataset, span, account)
    updates = [
        (
            dataset,
            {"account": one, "id": segment},
            lambda current, segment=segment: cut_segment(current or EMPTY, segment, span, at),
        )
        for one, segment in found
    ]
    transact(session, updates)
    return len(found)


def merge_history(
    session: Session, dataset: Dataset, incoming: list[dict[str, Any]], revive: bool = False
) -> None:
    """Merges segments in one commit: new records added, the higher revision kept, and what a
    tombstone covers left out unless `revive` is set."""
    updates = [
        (
            dataset,
            {"account": item["account"], "id": item["id"]},
            lambda current, item=item: merge_segments(current, item["segment"], revive),
        )
        for item in incoming
    ]
    transact(session, updates)
