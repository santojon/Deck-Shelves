"""Shelves and smart shelves as the document stores them."""

import re
from collections.abc import Callable
from typing import Any

from .sorting import read_reverse, read_sort_keys
from .sources import read_source
from .table import CARD, LIMITS, LOOK, SHELF, SMART_SHELF
from .trees import Trees
from .values import (
    WHITESPACE,
    Read,
    cut,
    is_number,
    keep_unknown,
    put,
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

_SPACE = re.escape(WHITESPACE)
# An address the editor gives without a scheme gets https://; one that still is not an address is
# dropped with its link.
ADDRESS = re.compile(rf"https?://[^{_SPACE}/?#]+(?:[/?#][^{_SPACE}]*)?", re.IGNORECASE)
SCHEME = re.compile(r"https?://", re.IGNORECASE)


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
    }


def _read_content(value: Any, rule: dict[str, Any]) -> str | None:
    return cut(value, rule.get("maxLength")) if isinstance(value, str) and value else None


def _read_address(value: str, max_length: int | None) -> str | None:
    raw = value.strip(WHITESPACE)
    if not raw:
        return None
    address = cut(raw if SCHEME.match(raw) else f"https://{raw}", max_length)
    return address if ADDRESS.fullmatch(address) else None


def _read_link(value: Any, has_content: bool) -> dict[str, Any] | None:
    if not has_content or not isinstance(value, dict):
        return None
    text = value.get("value")
    if not isinstance(text, str) or not text:
        return None
    max_length = CARD["linkValue"].get("maxLength")
    if value.get("type") == "app":
        return {"type": "app", "value": cut(text, max_length)}
    address = _read_address(text, max_length) if value.get("type") == "url" else None
    return None if address is None else {"type": "url", "value": address}


def _read_alpha(value: Any) -> Any:
    return value if is_number(value) and 0 <= value <= 1 else None


CARD_FIELDS: dict[str, Read] = {
    "position": _whole(CARD["position"]),
    "heroImage": lambda value: _read_content(value, CARD["heroImage"]),
    "size": _one_of(CARD["size"]),
    "alpha": _read_alpha,
    "placeholder": read_flag,
    "shadowMode": _one_of(CARD["shadowMode"]),
}


def _is_card(value: Any) -> bool:
    """A record whose position, when it has one, is a number."""
    if not isinstance(value, dict):
        return False
    position = value.get("position")
    return position is None or is_number(position)


def _read_card(value: Any) -> dict[str, Any] | None:
    """A decoration card: an image or, without one, a text; a link only when it has either."""
    if not _is_card(value):
        return None
    card = read_fields(value, CARD_FIELDS, CARD)
    image = _read_content(value.get("image"), CARD["image"])
    text = _read_content(value.get("text"), CARD["text"]) if image is None else None
    put(card, "image", image)
    put(card, "text", text)
    put(card, "link", _read_link(value.get("link"), image is not None or text is not None))
    return card


def _read_cards(value: Any) -> list[dict[str, Any]] | None:
    if not isinstance(value, list):
        return None
    return [card for card in map(_read_card, value) if card is not None]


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
        "syntheticCards": _read_cards,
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
