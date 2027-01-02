"""A decoration as the document stores it: a card a shelf holds, or what a decoration among the
widgets shows."""

import re
from typing import Any

from .table import CARD
from .values import (
    WHITESPACE,
    Read,
    cut,
    is_number,
    put,
    read_fields,
    read_flag,
    read_one_of,
    read_whole,
)

_SPACE = re.escape(WHITESPACE)
# An address the editor gives without a scheme gets https://; one that still is not an address is
# dropped with its link.
ADDRESS = re.compile(rf"https?://[^{_SPACE}/?#]+(?:[/?#][^{_SPACE}]*)?", re.IGNORECASE)
SCHEME = re.compile(r"https?://", re.IGNORECASE)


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


def _read_hero_image(value: Any) -> Any:
    return _read_content(value, CARD["heroImage"])


LOOK_FIELDS: dict[str, Read] = {
    "heroImage": _read_hero_image,
    "alpha": _read_alpha,
    "placeholder": read_flag,
    "shadowMode": lambda value: read_one_of(value, CARD["shadowMode"]["values"]),
}
CARD_FIELDS: dict[str, Read] = {
    "position": lambda value: read_whole(value, CARD["position"]),
    "heroImage": _read_hero_image,
    "size": lambda value: read_one_of(value, CARD["size"]["values"]),
    **LOOK_FIELDS,
}


def _with_content(card: dict[str, Any], value: dict[str, Any]) -> dict[str, Any]:
    """An image or, without one, a text; a link only when it has either."""
    image = _read_content(value.get("image"), CARD["image"])
    text = _read_content(value.get("text"), CARD["text"]) if image is None else None
    put(card, "image", image)
    put(card, "text", text)
    put(card, "link", _read_link(value.get("link"), image is not None or text is not None))
    return card


def _is_card(value: Any) -> bool:
    """A record whose position, when it has one, is a number."""
    if not isinstance(value, dict):
        return False
    position = value.get("position")
    return position is None or is_number(position)


def read_cards(value: Any) -> list[dict[str, Any]] | None:
    """The decoration cards of a shelf."""
    if not isinstance(value, list):
        return None
    cards = [card for card in value if _is_card(card)]
    return [_with_content(read_fields(card, CARD_FIELDS, CARD), card) for card in cards]


def read_decoration(value: Any) -> dict[str, Any] | None:
    """What a decoration among the widgets shows, whose place and size are the widget's."""
    if not isinstance(value, dict):
        return None
    return _with_content(read_fields(value, LOOK_FIELDS, {}), value)
