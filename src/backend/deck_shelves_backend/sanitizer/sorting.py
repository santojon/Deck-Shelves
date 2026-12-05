"""Sort keys and their reverse flags, as shelves, smart shelves and filter sources keep them."""

from typing import Any

from .table import LIMITS
from .values import cut, read_flag


def read_sort_keys(value: Any, without: tuple[str, ...] = ()) -> str | list[str] | None:
    """One sort key or a chain of them; `without` lists the keys the place does not allow."""

    def usable(key: Any) -> bool:
        return isinstance(key, str) and key != "" and key not in without

    if isinstance(value, str):
        return cut(value, LIMITS["idLength"]) if usable(value) else None
    if not isinstance(value, list):
        return None
    keys = [cut(key, LIMITS["idLength"]) for key in value if usable(key)]
    return keys or None


def read_reverse(value: Any) -> bool | list[bool] | None:
    """A reverse flag, or one per key of a chain; a flag of a chain that does not read is off."""
    if not isinstance(value, list):
        return read_flag(value)
    return [read_flag(flag) or False for flag in value]
