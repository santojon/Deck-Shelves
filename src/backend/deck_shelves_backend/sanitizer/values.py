"""Readers of single values. Each returns the value as the document keeps it, or None for unset;
null always reads as unset. The renderer reads with the same rules, so that a document read by one
side and sanitized by the other comes back the same."""

import copy
import json
import math
from collections.abc import Callable
from typing import Any

from .table import LIMITS

Read = Callable[[Any], Any]

# The characters the renderer's trim removes, so that both sides trim alike.
WHITESPACE = "\t\n\x0b\x0c\r \xa0                　﻿"

# The renderer skips this key: in its objects it would set the prototype instead of a field.
PROTO = "__proto__"


def is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def whole(value: float) -> int:
    return int(value)


def is_app_id(value: Any) -> bool:
    return is_number(value) and float(value).is_integer() and value > 0


def put(out: dict[str, Any], name: str, value: Any) -> None:
    """Sets the field only when the value reads as set."""
    if value is not None:
        out[name] = value


def read_flag(value: Any) -> bool | None:
    if value is True or value is False:
        return value
    if is_number(value) and value in (0, 1):
        return value == 1
    return None


def read_whole(value: Any, rule: dict[str, Any] | None) -> int | None:
    if not is_number(value):
        return None
    rule = rule or {}
    number = whole(value)
    if rule.get("min") is not None:
        number = max(number, rule["min"])
    if rule.get("max") is not None:
        number = min(number, rule["max"])
    return number


def read_clock(value: Any) -> int | None:
    """A finite number from 0, kept as its whole part."""
    return whole(value) if is_number(value) and value >= 0 else None


def read_one_of(value: Any, values: list[str] | None) -> str | None:
    return value if isinstance(value, str) and value in (values or []) else None


def cut(text: str, max_length: int | None) -> str:
    return text if max_length is None else text[:max_length]


def read_text(value: Any, max_length: int | None) -> str | None:
    return cut(value, max_length) if isinstance(value, str) else None


def read_name(value: Any, max_length: int | None) -> str | None:
    """A non-empty text, trimmed: names and titles."""
    if not isinstance(value, str):
        return None
    name = cut(value.strip(WHITESPACE), max_length).strip(WHITESPACE)
    return name or None


def read_texts(value: Any, rule: dict[str, Any] | None) -> list[str] | None:
    if not isinstance(value, list):
        return None
    rule = rule or {}
    texts = [cut(item, rule.get("maxLength")) for item in value if isinstance(item, str)]
    return texts[: rule["maxItems"]] if rule.get("maxItems") is not None else texts


def read_id_list(value: Any, rule: dict[str, Any] | None) -> list[str] | None:
    """Ids, each once; one of another kind or longer than the rule allows is dropped."""
    if not isinstance(value, list):
        return None
    limit = (rule or {}).get("maxLength")
    fits = [
        item for item in value if isinstance(item, str) and (limit is None or len(item) <= limit)
    ]
    return list(dict.fromkeys(fits))


def read_app_ids(value: Any) -> list[int] | None:
    if not isinstance(value, list):
        return None
    return [whole(item) for item in value if is_app_id(item)]


def serialized_size(value: Any) -> int | None:
    """Bytes of the value as compact JSON, or None when it does not serialize."""
    try:
        text = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    except (TypeError, ValueError, RecursionError):
        return None
    return len(text.encode("utf-8", "surrogatepass"))


def keep_unknown(raw: dict[str, Any], out: dict[str, Any], declared: dict[str, Any]) -> None:
    """Copies the fields `declared` does not name, within the unknown-field bounds."""
    bounds = LIMITS["unknownFields"]
    kept = 0
    for key, value in raw.items():
        if not isinstance(key, str) or key in declared or key == PROTO:
            continue
        if len(key) > bounds["maxKeyLength"]:
            continue
        if kept >= bounds["maxKeys"]:
            break
        size = serialized_size(value)
        if size is None or size > bounds["maxBytes"]:
            continue
        out[key] = value
        kept += 1


def read_fields(
    raw: dict[str, Any], fields: dict[str, Read], rules: dict[str, dict[str, Any]]
) -> dict[str, Any]:
    """Reads each declared field of `raw`; a field read as unset takes its rule's default."""
    out: dict[str, Any] = {}
    for name, read in fields.items():
        value = read(raw.get(name))
        if value is None and rules.get(name, {}).get("default") is not None:
            value = copy.deepcopy(rules[name]["default"])
        if value is not None:
            out[name] = value
    return out


def read_open(value: Any, fields: dict[str, Read]) -> dict[str, Any]:
    """Reads the declared fields of an object and keeps any other field as it is."""
    if not isinstance(value, dict):
        return {}
    out: dict[str, Any] = {}
    for key, raw in value.items():
        if key == PROTO:
            continue
        kept = fields[key](raw) if key in fields else raw
        if kept is not None:
            out[key] = kept
    return out
