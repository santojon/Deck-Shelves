"""The widgets the user placed: the rows of them, those of the Home's other places, and those a
shelf holds. A widget that does not read is left out alone."""

from typing import Any

from .cards import read_decoration
from .source_params import read_params
from .table import LIMITS, WIDGET, WIDGET_ROW
from .values import (
    Read,
    keep_unknown,
    read_clock,
    read_fields,
    read_flag,
    read_name,
    read_one_of,
    read_text,
    read_whole,
)
from .visibility import read_tree


def _read_id(value: Any) -> str | None:
    return read_text(value, LIMITS["idLength"]) or None


# The rule lists a shelf has, which a widget and a row of them have too.
RULES: dict[str, Read] = {"visibility": read_tree, "autoPin": read_tree, "autoCollapse": read_tree}

WIDGET_FIELDS: dict[str, Read] = {
    "id": _read_id,
    "provider": lambda value: read_text(value, WIDGET["provider"]["maxLength"]) or None,
    "size": lambda value: read_one_of(value, WIDGET["size"]["values"]),
    "position": lambda value: read_whole(value, WIDGET["position"]),
    "under": _read_id,
    "whenEmpty": lambda value: read_one_of(value, WIDGET["whenEmpty"]["values"]),
    "options": read_params,
    "card": read_decoration,
    **RULES,
}
DECLARED = {**WIDGET_FIELDS, "place": True}
REQUIRED = ("id", "provider", "size")


def _place_of(value: Any, places: list[str]) -> str | None:
    """The place a widget is in: the one its list stands for, or the one it names among several."""
    return places[0] if len(places) == 1 else read_one_of(value, places)


def _read_widget(value: Any, places: list[str]) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    widget = read_fields(value, WIDGET_FIELDS, {})
    place = _place_of(value.get("place"), places)
    if place is None or any(field not in widget for field in REQUIRED):
        return None
    widget["place"] = place
    keep_unknown(value, widget, DECLARED)
    return widget


def _read_widgets(
    value: Any, places: list[str], most: int | None = None
) -> list[dict[str, Any]] | None:
    if not isinstance(value, list):
        return None
    widgets = [_read_widget(item, places) for item in value]
    return [widget for widget in widgets if widget is not None][:most]


ROW_FIELDS: dict[str, Read] = {
    "id": _read_id,
    "updatedAt": read_clock,
    "title": lambda value: read_name(value, WIDGET_ROW["title"]["maxLength"]),
    "hideTitle": read_flag,
    "hidden": read_flag,
    "limit": lambda value: read_whole(value, WIDGET_ROW["limit"]),
    "unlimited": read_flag,
    **RULES,
    "widgets": lambda value: _read_widgets(value, ["row"]),
}


def read_widget_row(value: Any) -> dict[str, Any] | None:
    """A row of widgets; None without an id."""
    if not isinstance(value, dict):
        return None
    row = read_fields(value, ROW_FIELDS, WIDGET_ROW)
    if "id" not in row:
        return None
    keep_unknown(value, row, ROW_FIELDS)
    return row


def read_shelf_widgets(value: Any) -> list[dict[str, Any]] | None:
    """The widgets a shelf or smart shelf holds: between its games, in its hero, by its title."""
    return _read_widgets(value, WIDGET["shelfPlaces"]["values"])


def read_widget_places(value: Any) -> dict[str, Any] | None:
    """The widgets of the Home's own places, by place; a place without any is left out."""
    if not isinstance(value, dict):
        return None
    rule = WIDGET["homePlaces"]
    places = {
        place: _read_widgets(value.get(place), [place], rule["maxItems"])
        for place in rule["values"]
    }
    return {place: widgets for place, widgets in places.items() if widgets} or None
