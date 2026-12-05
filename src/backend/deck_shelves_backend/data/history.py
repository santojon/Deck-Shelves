"""The history's datasets, with the renderer's ids, versions, scopes and rules: counts in history
segments, and plain documents for what is not a number."""

import math
import re
from collections.abc import Callable
from typing import Any

from shelveslabs_data import Dataset, history_dataset

LIBRARY_COUNTS = (
    "total",
    "steam",
    "nonSteam",
    "installed",
    "favorites",
    "hidden",
    "played",
    "neverPlayed",
    "verified",
    "playable",
    "unsupported",
    "unknown",
)

USAGE = history_dataset("ds.usage")
LAUNCHES = history_dataset("ds.launches")
PLAYTIME = history_dataset("ds.playtime", observed=("playtime",))
# Each app's first observation, written once, apart from the ones after it.
PLAYTIME_FIRST = history_dataset("ds.playtime.first", observed=("playtime",))
LIBRARY = history_dataset("ds.library", observed=LIBRARY_COUNTS)
DISCOVERY = history_dataset("ds.discovery")

DAY = re.compile(r"\d{4}-\d{2}-\d{2}")

Check = Callable[[Any], bool]


def _text(value: Any) -> bool:
    return isinstance(value, str)


def _flag(value: Any) -> bool:
    return isinstance(value, bool)


def _number(value: Any) -> bool:
    return isinstance(value, int | float) and not _flag(value) and math.isfinite(value)


def _whole(value: Any) -> bool:
    return _number(value) and float(value).is_integer()


def _count(value: Any) -> bool:
    return _whole(value) and value >= 0


def _day(value: Any) -> bool:
    return _text(value) and DAY.fullmatch(value) is not None


def _list(value: Any, check: Check) -> bool:
    return isinstance(value, list) and all(check(item) for item in value)


def _fields(value: Any, needed: dict[str, Check], optional: dict[str, Check] | None = None) -> bool:
    """A document with every needed field passing its check, and each optional one it holds."""
    if not isinstance(value, dict):
        return False
    held = {key: check for key, check in (optional or {}).items() if key in value}
    return all(check(value.get(key)) for key, check in {**needed, **held}.items())


def _event(value: Any) -> bool:
    return _fields(
        value, {"at": _number, "kind": _text, "origin": _text}, {"shelf": _text, "title": _text}
    )


SNAPSHOT_FLAGS = ("smart", "enabled", "hidden", "highlighted")


def _snapshot(value: Any) -> bool:
    needed: dict[str, Check] = {"id": _text, "title": _text, "slots": _count}
    needed.update(dict.fromkeys(SNAPSHOT_FLAGS, _flag))
    return _fields(value, needed, {"games": _count})


def _shelves_day(value: Any) -> bool:
    optional: dict[str, Check] = {
        "utc": _flag,
        "shelves": lambda s: _list(s, _snapshot),
        "count": _count,
        "slots": _count,
    }
    return _fields(value, {"day": _day}, optional)


def is_shelves_month(value: Any) -> bool:
    return _fields(
        value, {"events": lambda e: _list(e, _event), "days": lambda d: _list(d, _shelves_day)}
    )


def _event_key(event: dict[str, Any]) -> tuple[Any, ...]:
    return (event["at"], event["kind"], event["origin"], event.get("shelf", ""))


def join_months(stored: Any, incoming: Any) -> Any:
    """Both devices' events once each, oldest first; on one day, the stored snapshot stays."""
    before = stored or {"events": [], "days": []}
    events = {_event_key(e): e for e in [*before["events"], *incoming["events"]]}
    days = {d["day"]: d for d in [*incoming["days"], *before["days"]]}
    return {
        "events": sorted(events.values(), key=lambda e: e["at"]),
        "days": sorted(days.values(), key=lambda d: d["day"]),
    }


def _reference(value: Any) -> bool:
    return _fields(value, {"name": _text, "steam": _flag, "day": _day})


def is_games(value: Any) -> bool:
    apps = value.get("apps") if isinstance(value, dict) else None
    return isinstance(apps, dict) and all(_reference(ref) for ref in apps.values())


def join_games(stored: Any, incoming: Any) -> Any:
    """The newer refresh of each game wins, so a rename on either device is kept."""
    apps = dict((stored or {}).get("apps", {}))
    for key, ref in incoming["apps"].items():
        if key not in apps or apps[key]["day"] <= ref["day"]:
            apps[key] = ref
    return {"apps": apps}


def _summary(value: Any) -> bool:
    return _fields(
        value,
        {
            "metric": _text,
            "period": _text,
            "revision": _text,
            "schemaVersion": _count,
            "readAt": _number,
        },
    )


def is_external(value: Any) -> bool:
    return _fields(value, {"provider": _text, "summaries": lambda s: _list(s, _summary)})


def _read_at(external: Any) -> float:
    return max([0, *(s["readAt"] for s in external["summaries"])])


def newer_external(stored: Any, incoming: Any) -> Any:
    return stored if stored and _read_at(stored) > _read_at(incoming) else incoming


def is_recap(value: Any) -> bool:
    return _fields(value, {"year": _whole, "revision": _count})


def later_recap(stored: Any, incoming: Any) -> Any:
    return stored if stored and stored["revision"] > incoming["revision"] else incoming


def _app_id(value: Any) -> bool:
    return _whole(value) and value > 0


def is_earlier(value: Any) -> bool:
    return _fields(value, {"launched": lambda a: _list(a, _app_id), "copiedAt": _number})


def _first(stored: Any, incoming: Any) -> Any:
    return incoming if stored is None else stored


def _incoming(_: Any, incoming: Any) -> Any:
    return incoming


def _document(
    id: str, validate: Check, merge: Callable[[Any, Any], Any], section: str = "history"
) -> Dataset:
    return Dataset(id, 1, "account", "essential", validate, merge, _incoming, section=section)


SHELVES = _document("ds.shelves", is_shelves_month, join_months)
GAMES = _document("ds.games", is_games, join_games)
EXTERNAL = _document("ds.external", is_external, newer_external)
REWIND = _document("ds.rewind", is_recap, later_recap, section="archives")
EARLIER = Dataset(
    "ds.earlier", 1, "device", "essential", is_earlier, _first, _incoming, section="history"
)

HISTORY = (
    USAGE,
    LAUNCHES,
    PLAYTIME,
    PLAYTIME_FIRST,
    SHELVES,
    LIBRARY,
    DISCOVERY,
    GAMES,
    EXTERNAL,
    REWIND,
    EARLIER,
)
HISTORY_IDS = frozenset(d.id for d in HISTORY)
