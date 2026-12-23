"""The filter trees of documents below version 3, in the shape the earlier line stored them: groups
of items with an inverted flag and parameters, and the flat filter of early releases. The renderer
converts them to conditions on its first load."""

from typing import Any

from .sorting import read_reverse, read_sort_keys
from .values import Read, read_flag, read_one_of, read_open, read_text, read_whole

GROUP_MODES = ["and", "or"]
DECK_LEVELS = ["verified", "playable", "unsupported", "unknown"]


def _read_item(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict) or not isinstance(value.get("type"), str) or not value["type"]:
        return None
    item: dict[str, Any] = {"type": value["type"]}
    inverted = read_flag(value.get("inverted"))
    if inverted is not None:
        item["inverted"] = inverted
    if isinstance(value.get("params"), dict):
        item["params"] = value["params"]
    return item


def read_earlier_group(value: Any) -> dict[str, Any] | None:
    """A group; items that are not a list stay as they are, for the migrations to skip."""
    if not isinstance(value, dict):
        return None
    mode = read_one_of(value.get("mode"), GROUP_MODES) or "and"
    items = value.get("items")
    if items is None:
        return {"mode": mode, "items": []}
    if not isinstance(items, list):
        return {"mode": mode, "items": items}
    return {"mode": mode, "items": [i for i in map(_read_item, items) if i is not None]}


def _read_levels(value: Any) -> list[str] | None:
    if not isinstance(value, list):
        return None
    return [level for level in value if isinstance(level, str) and level in DECK_LEVELS]


def _read_hidden(value: Any) -> Any:
    return value if value == "only" else read_flag(value)


FLAT_FIELDS: dict[str, Read] = {
    "favorites": read_flag,
    "nonSteam": read_flag,
    "installed": read_flag,
    "updatePending": read_flag,
    "hidden": _read_hidden,
    "playedWithinDays": lambda value: read_whole(value, {"min": 1}),
    "minPlaytimeMinutes": lambda value: read_whole(value, {"min": 0}),
    "maxPlaytimeMinutes": lambda value: read_whole(value, {"min": 0}),
    "nameIncludes": lambda value: read_text(value, None),
    "nameRegex": lambda value: read_text(value, None),
    "deckCompatibility": _read_levels,
    "sort": read_sort_keys,
    "sortReverse": read_reverse,
    "filterGroup": read_earlier_group,
}


def read_earlier_flat_filter(value: Any) -> dict[str, Any]:
    """The flat filter of a filter source: its known fields read, any other field kept."""
    return read_open(value, FLAT_FIELDS)
