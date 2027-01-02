"""Shelves and smart shelves as the document stores them."""

from collections.abc import Callable
from typing import Any

from .cards import read_cards
from .sorting import read_reverse, read_sort_keys
from .sources import read_source
from .table import LIMITS, LOOK, SHELF, SMART_SHELF
from .trees import Trees
from .values import (
    Read,
    cut,
    is_number,
    keep_unknown,
    read_app_ids,
    read_clock,
    read_fields,
    read_flag,
    read_name,
    read_one_of,
    read_text,
    read_whole,
    whole,
)
from .visibility import read_tree
from .widgets import read_shelf_widgets

LOOK_FLAGS = (
    "matchNativeSize",
    "highlightFirst",
    "highlightAll",
    "highlightRandom",
    "enableLogo",
    "enableIcon",
    "enableDescription",
    "descriptionBelowLogo",
    "logoBelowShelf",
    "fullPageShelf",
    "hideStatusLine",
    "hideNewBadge",
    "hideDiscountBadge",
    "hideCompatIcons",
    "hideNonSteamBadge",
    "hideShelfTitle",
    "hideGameNames",
    "hideInstallIndicator",
    "hideSeeMore",
    "hideRefreshCard",
    "heroEnabled",
    "gameInfoAbove",
    "friendsPlayingOverlay",
    "friendsPlayingOverlayRecent",
    "dedupeByExactName",
    "autoCollapseWhenEmpty",
)


def _whole(rule: dict[str, Any] | None) -> Read:
    return lambda value: read_whole(value, rule)


def _one_of(rule: dict[str, Any] | None) -> Read:
    return lambda value: read_one_of(value, (rule or {}).get("values"))


def read_id(value: Any) -> str | None:
    return read_text(value, LIMITS["idLength"]) or None


def _read_mode(value: Any) -> str | None:
    """A recipe's id: 1 to 64 characters, never cut, since a cut id names another recipe."""
    ok = isinstance(value, str) and value != "" and len(value) <= LIMITS["idLength"]
    return value if ok else None


def _look_fields() -> dict[str, Read]:
    fields: dict[str, Read] = {name: read_flag for name in LOOK_FLAGS}
    for name, rule in LOOK.items():
        fields[name] = _one_of(rule) if "values" in rule else _whole(rule)
    return fields


def _common_fields(rules: dict[str, dict[str, Any]]) -> dict[str, Read]:
    title_length = rules.get("title", {}).get("maxLength")
    return {
        "id": read_id,
        "updatedAt": read_clock,
        # A title of only spaces takes the default, as one that is not text does.
        "title": lambda value: read_name(value, title_length),
        "enabled": read_flag,
        "hidden": read_flag,
        "limit": _whole(rules.get("limit")),
        "unlimited": read_flag,
        "randomHoldHours": _whole(rules.get("randomHoldHours")),
        "sort": read_sort_keys,
        "sortReverse": read_reverse,
        "manualOrder": read_app_ids,
        "manualBaseSort": lambda value: read_sort_keys(value, ("manual",)),
        "manualBaseSortReverse": read_reverse,
        **_look_fields(),
        "highlightedAppIds": read_app_ids,
        "hiddenAppIds": read_app_ids,
        "visibility": read_tree,
        "autoPin": read_tree,
        "autoCollapse": read_tree,
        "widgets": read_shelf_widgets,
    }


def _hour(value: Any) -> int | None:
    hour = whole(value) if is_number(value) else -1
    return hour if 0 <= hour <= 23 else None


def _read_days(value: Any) -> list[int]:
    if not isinstance(value, list):
        return []
    days = [whole(day) for day in value if is_number(day)]
    return [day for day in days if 0 <= day <= 6]


def _read_range(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    start, end = _hour(value.get("start")), _hour(value.get("end"))
    if start is None or end is None:
        return None
    days = _read_days(value.get("days"))
    return {"start": start, "end": end, "days": days} if days else {"start": start, "end": end}


def read_hours(value: Any) -> list[dict[str, Any]] | None:
    """Hour ranges; a single range as one object, as early releases wrote it, reads as a list."""
    ranges = [value] if isinstance(value, dict) else value
    if not isinstance(ranges, list):
        return None
    return [r for r in map(_read_range, ranges) if r is not None]


def read_week_days(value: Any) -> list[int] | None:
    """Days of the week, each once and in order."""
    return sorted(set(_read_days(value))) if isinstance(value, list) else None


def read_smart_params(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    return {key: n for key, n in value.items() if isinstance(key, str) and key and is_number(n)}


def _read_modes(value: Any) -> list[str] | None:
    if not isinstance(value, list):
        return None
    rule = SMART_SHELF["compositeModes"]
    modes = [cut(mode, rule["maxLength"]) for mode in value if isinstance(mode, str) and mode]
    return modes[: rule["maxItems"]]


def _read_year(value: Any) -> int | None:
    """A year as a whole number in the table's range; any other value is dropped, never moved."""
    rule = SHELF["year"]
    whole_year = isinstance(value, int) and not isinstance(value, bool)
    return value if whole_year and rule["min"] <= value <= rule["max"] else None


def _shelf_fields(trees: Trees) -> dict[str, Read]:
    return {
        **_common_fields(SHELF),
        "source": lambda value: read_source(value, trees),
        "syntheticCards": read_cards,
        "discountBadgeMode": _one_of(SHELF["discountBadgeMode"]),
        "discountBadgeFocusMode": _one_of(SHELF["discountBadgeFocusMode"]),
        "kind": _one_of(SHELF["kind"]),
        "year": _read_year,
    }


def _smart_fields(trees: Trees) -> dict[str, Read]:
    return {
        **_common_fields(SMART_SHELF),
        "mode": _read_mode,
        trees.smart_shelf_key: trees.tree,
        "refreshIntervalMinutes": _whole(SMART_SHELF["refreshIntervalMinutes"]),
        "smartParams": read_smart_params,
        "compositeModes": _read_modes,
        "compositeCombine": lambda value: read_one_of(value, ["union", "intersection"]),
        "visibleHours": read_hours,
        "visibleDaysOfWeek": read_week_days,
    }


def shelf_reader(trees: Trees) -> Callable[[Any], dict[str, Any] | None]:
    """The reader of a shelf, for documents whose trees have this shape; None without an id."""
    fields = _shelf_fields(trees)

    def read(value: Any) -> dict[str, Any] | None:
        if not isinstance(value, dict):
            return None
        shelf = read_fields(value, fields, SHELF)
        if "id" not in shelf:
            return None
        keep_unknown(value, shelf, fields)
        return shelf

    return read


def smart_shelf_reader(trees: Trees) -> Callable[[Any], dict[str, Any] | None]:
    """The reader of a smart shelf, whatever recipe its mode names; None without an id or mode."""
    fields = _smart_fields(trees)

    def read(value: Any) -> dict[str, Any] | None:
        if not isinstance(value, dict):
            return None
        smart = read_fields(value, fields, SMART_SHELF)
        if "id" not in smart or "mode" not in smart:
            return None
        keep_unknown(value, smart, fields)
        return smart

    return read
