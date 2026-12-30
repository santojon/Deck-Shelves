"""The values a shelf keeps for the parameters of a plugin's source, by the parameter's name. What
the source declares is not read here, so a value stays while its plugin is away."""

from itertools import islice
from typing import Any

from .table import LIMITS
from .values import PROTO, is_number

BOUNDS = LIMITS["sourceParams"]
# The names the renderer's objects hold first, in ascending order, end below this number.
INDEX_END = 2**32 - 1


def _is_text(value: Any, max_length: int) -> bool:
    return isinstance(value, str) and len(value) <= max_length


def _is_texts(value: Any) -> bool:
    return (
        isinstance(value, list)
        and len(value) <= BOUNDS["maxTexts"]
        and all(_is_text(text, BOUNDS["itemLength"]) for text in value)
    )


def _is_value(value: Any) -> bool:
    return (
        isinstance(value, bool)
        or is_number(value)
        or _is_text(value, BOUNDS["textLength"])
        or _is_texts(value)
    )


def _is_name(name: Any) -> bool:
    return _is_text(name, BOUNDS["nameLength"]) and name not in ("", PROTO)


def _place(name: str) -> int:
    """Where the renderer's objects hold a name: a whole number by its value, any other after."""
    if not (name.isascii() and name.isdigit()) or str(int(name)) != name:
        return INDEX_END
    return min(int(name), INDEX_END)


def read_params(value: Any) -> dict[str, Any] | None:
    """The entries within the bounds, each whole or left out; None without any."""
    if not isinstance(value, dict):
        return None
    fits = [name for name in value if _is_name(name) and _is_value(value[name])]
    kept = islice(sorted(fits, key=_place), BOUNDS["maxParams"])
    return {name: value[name] for name in kept} or None
