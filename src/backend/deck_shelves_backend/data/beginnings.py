"""Where two histories of one account meet, only the earlier one began: what the other took as the
beginning of an app's time, or of the library's size, is one more observation after it. Taken as a
beginning again, it would leave out what was played or added before it."""

import calendar
from collections.abc import Callable, Iterator
from collections.abc import Set as AbstractSet
from typing import Any

from .history import EXTERNAL, GAMES, LIBRARY, PLAYTIME, PLAYTIME_FIRST

# The library's size in games as it began to be counted.
SIZE_FIRST = "gamesFirst"

# Each value of an account, by its dataset and by what follows the account in its key.
Side = dict[tuple[str, str], Any]
Record = dict[str, Any]


def _records(side: Side, *datasets: str) -> Iterator[Record]:
    for (dataset, _), segment in side.items():
        if dataset in datasets:
            yield from segment["records"]


def _observed(side: Side) -> Iterator[Record]:
    yield from _records(side, PLAYTIME.id, PLAYTIME_FIRST.id)
    yield from (r for r in _records(side, LIBRARY.id) if r["metric"] == SIZE_FIRST)


def _began(side: Side) -> dict[str, tuple[str, float]]:
    """When each app, and the size under its metric, was first observed."""
    began: dict[str, tuple[str, float]] = {}
    for record in _observed(side):
        name = record.get("entity", record["metric"])
        at = (record["period"], record["at"])
        began[name] = min(at, began.get(name, at))
    return began


def _place(record: Record) -> tuple[Any, ...]:
    return (record["period"], record["entity"], str(record["origin"]))


def _with(segment: Any, moved: list[Record]) -> Any:
    """The later observations with the moved ones among them; one of the same day stays."""
    own = segment or {"records": [], "coverage": [], "tombstones": []}
    held = {_place(record) for record in own["records"]}
    return {**own, "records": [*own["records"], *(r for r in moved if _place(r) not in held)]}


def _parted(segment: Any, goes: Callable[[Record], bool]) -> tuple[Any, list[Record]]:
    """The segment without the records that go, and those."""
    gone = [r for r in segment["records"] if goes(r)]
    return {**segment, "records": [r for r in segment["records"] if not goes(r)]}, gone


def _apps_continued(side: Side, late: set[str]) -> Side:
    out = dict(side)
    for dataset, place in side:
        if dataset != PLAYTIME_FIRST.id:
            continue
        stays, moved = _parted(side[dataset, place], lambda r: r["entity"] in late)
        if moved:
            out[dataset, place] = stays
            out[PLAYTIME.id, place] = _with(side.get((PLAYTIME.id, place)), moved)
    return out


def _size_continued(side: Side) -> Side:
    sizes = {
        key: _parted(segment, lambda r: r["metric"] == SIZE_FIRST)[0]
        for key, segment in side.items()
        if key[0] == LIBRARY.id
    }
    return {**side, **sizes}


def continued(side: Side, other: Side) -> Side:
    """The side with each beginning the other has an earlier one of taken as an observation."""
    own, before = _began(side), _began(other)
    late = {name for name, at in own.items() if name in before and before[name] < at}
    apps = _apps_continued(side, late)
    return _size_continued(apps) if SIZE_FIRST in late else apps


def _years_up_to(years: AbstractSet[str], last: int) -> Iterator[str]:
    while str(last) in years:
        yield str(last)
        last -= 1


def _totals(side: Side, years: list[str]) -> dict[str, Record]:
    """Each app's last observation in the years."""
    totals: dict[str, Record] = {}
    for record in _records(side, PLAYTIME.id, PLAYTIME_FIRST.id):
        if record["period"][:4] in years:
            own = totals.get(record["entity"], record)
            totals[record["entity"]] = max(own, record, key=lambda r: r["value"])
    return totals


def _begun(side: Side, totals: dict[str, Record], year: int) -> Side:
    """The side with the totals as what the year began with, where it goes on counting them."""
    later = {r["entity"] for r in _records(side, PLAYTIME.id) if int(r["period"][:4]) >= year}
    day = {"period": f"{year}-01-01", "at": calendar.timegm((year, 1, 1, 0, 0, 0)) * 1000}
    first = [{**record, **day} for app, record in totals.items() if app in later]
    place = (PLAYTIME_FIRST.id, f"{year}-01")
    return {**side, place: _with(side.get(place), first)} if first else side


def without_years(side: Side, years: AbstractSet[str]) -> Side:
    """The side without some years. What was played in them is no time played after them."""
    timeless = (GAMES.id, EXTERNAL.id)
    out = {
        place: value
        for place, value in side.items()
        if place[0] in timeless or place[1][:4] not in years
    }
    for year in sorted(int(year) for year in years):
        if str(year + 1) not in years:
            totals = _totals(side, list(_years_up_to(years, year)))
            out = _begun(out, totals, year + 1)
    return out
