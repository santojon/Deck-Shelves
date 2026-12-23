"""Folding finer periods into coarser ones: days into months, months into years."""

from collections.abc import Callable
from typing import Any

from ..datasets import Dataset, list_documents
from ..session import Session, transact
from .records import EMPTY, Record, holds, join_all, level_of, ordered, series_of, unit_in
from .segments import Segment, accounts_of, merged_coverage, read_segments

Plan = tuple[str, str, Callable[[Any], Any]]
Pick = Callable[[str, list[tuple[str, Segment]]], list[Plan]]


def _by_series(records: list[Record]) -> dict[str, list[Record]]:
    groups: dict[str, list[Record]] = {}
    for record in records:
        groups.setdefault(series_of(record), []).append(record)
    return groups


def _fold_series(period: str, base: Record | None, finer: list[Record]) -> Record:
    total = join_all([base, *finer] if base else finer)
    units = [unit_in(period, record["period"]) for record in finer]
    folded = sorted({*(base.get("folded", []) if base else []), *units})
    return {**total, "period": period, "folded": folded, "revision": total["revision"] + 1}


def _fold_into(period: str, consolidated: list[Record], finer: list[Record]) -> list[Record]:
    # Finer records a consolidated one already holds are dropped; the rest join it.
    fresh = [record for record in finer if not any(holds(other, record) for other in consolidated)]
    groups = _by_series(fresh)
    kept = [record for record in consolidated if series_of(record) not in groups]
    bases = {series_of(record): record for record in reversed(consolidated)}
    return kept + [_fold_series(period, bases.get(key), records) for key, records in groups.items()]


def _is_day(record: Record) -> bool:
    return level_of(record["period"]) == "day"


def _has_days(segment: Segment) -> bool:
    return any(map(_is_day, segment["records"]))


def fold_month(segment: Segment, month: str) -> Segment:
    """A month's segment with its days folded into one monthly record per series that names them."""
    if not _has_days(segment):
        return segment
    days = [record for record in segment["records"] if _is_day(record)]
    months = [record for record in segment["records"] if not _is_day(record)]
    return {**segment, "records": ordered(_fold_into(month, months, days))}


def months_before(month: str, count: int) -> str:
    """The month `count` months before another."""
    index = int(month[:4]) * 12 + int(month[5:7]) - 1 - count
    return f"{index // 12}-{index % 12 + 1:02d}"


def _planned(session: Session, dataset: Dataset, account: str | None, pick: Pick) -> list[Plan]:
    plans = []
    for one in [account] if account else accounts_of(session, dataset):
        ids = list_documents(session.records, dataset, one)
        plans.extend(pick(one, read_segments(session, dataset, one, ids)))
    return plans


def _applied(session: Session, dataset: Dataset, plans: list[Plan]) -> int:
    transact(
        session, [(dataset, {"account": account, "id": one}, step) for account, one, step in plans]
    )
    return len(plans)


def _months_to_fold(before: str) -> Pick:
    def pick(account: str, segments: list[tuple[str, Segment]]) -> list[Plan]:
        due = [
            one
            for one, segment in segments
            if len(one) == 7 and one < before and _has_days(segment)
        ]
        return [
            (account, one, lambda current, one=one: fold_month(current or EMPTY, one))
            for one in due
        ]

    return pick


def consolidate(session: Session, dataset: Dataset, month: str, account: str | None = None) -> int:
    """Folds the daily records of the months before `month` into monthly ones, in one commit."""
    return _applied(session, dataset, _planned(session, dataset, account, _months_to_fold(month)))


def fold_year(year: str, months: list[tuple[str, Segment]], current: Segment | None) -> Segment:
    """A year's segment with its months' records folded into one yearly record per series."""
    monthly = [record for one, segment in months for record in fold_month(segment, one)["records"]]
    base = current or EMPTY
    return {
        "records": ordered(_fold_into(year, base["records"], monthly)),
        "coverage": merged_coverage(
            base["coverage"], [span for _, month in months for span in month["coverage"]]
        ),
        "tombstones": base["tombstones"]
        + [stone for _, month in months for stone in month["tombstones"]],
    }


def _year_plans(account: str, year: str, own: list[tuple[str, Segment]]) -> list[Plan]:
    fold = (account, year, lambda current: fold_year(year, own, current))
    return [fold, *((account, one, lambda _: None) for one, _ in own)]


def _years_to_fold(before: str) -> Pick:
    def pick(account: str, segments: list[tuple[str, Segment]]) -> list[Plan]:
        months = [
            (one, segment)
            for one, segment in segments
            if len(one) == 7 and f"{one[:4]}-12" < before
        ]
        years = dict.fromkeys(one[:4] for one, _ in months)
        return [
            plan
            for year in years
            for plan in _year_plans(account, year, [item for item in months if item[0][:4] == year])
        ]

    return pick


def _retained(daily: int, monthly: int, now: str) -> Pick:
    to_years = _years_to_fold(months_before(now, monthly))
    to_months = _months_to_fold(months_before(now, daily))

    def pick(account: str, segments: list[tuple[str, Segment]]) -> list[Plan]:
        years = to_years(account, segments)
        taken = {one for _, one, _ in years}
        return years + [plan for plan in to_months(account, segments) if plan[1] not in taken]

    return pick


def retain(
    session: Session,
    dataset: Dataset,
    daily: int,
    monthly: int,
    month: str,
    account: str | None = None,
) -> int:
    """Months past `daily` fold their days and whole years past `monthly` fold their months, in one
    commit, so no value is dropped. Answers how many segments it changed."""
    return _applied(
        session, dataset, _planned(session, dataset, account, _retained(daily, monthly, month))
    )
