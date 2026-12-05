"""Conditions, as documents of version 3 keep them: a filter condition names a filter type with its
options, a field condition tests a field, a group joins its conditions by "all" or "any", and any of
them may be negated. A composite filter type keeps its own conditions in its options, and the
weighted one a weight beside each."""

from typing import Any

from .sorting import read_reverse, read_sort_keys
from .values import Read, is_number, read_flag, read_open

# Deeper groups are dropped; no editor builds anything near this deep.
MAX_DEPTH = 32
COMPOSITES = {"weightedFilter", "priorityFilter", "exclusionGroup"}
MAX_TEXT = 256
MAX_ITEMS = 64


def _scalar(value: Any) -> bool:
    return (
        isinstance(value, bool)
        or is_number(value)
        or (isinstance(value, str) and len(value) <= MAX_TEXT)
    )


def _storable(value: Any) -> bool:
    if isinstance(value, list):
        return len(value) <= MAX_ITEMS and all(_scalar(v) for v in value)
    return _scalar(value)


def _read_composite(options: dict[str, Any], depth: int) -> dict[str, Any]:
    listed = options.get("conditions") if isinstance(options.get("conditions"), list) else []
    weights = options.get("weights") if isinstance(options.get("weights"), list) else None
    conditions: list[dict[str, Any]] = []
    kept: list[Any] = []
    for i, item in enumerate(listed):
        condition = read_condition(item, depth + 1)
        if condition is None:
            continue
        conditions.append(condition)
        weight = weights[i] if weights is not None and i < len(weights) else None
        kept.append(weight if is_number(weight) else 1)
    out = {**options, "conditions": conditions}
    if weights is not None:
        out["weights"] = kept
    return out


def _read_field(value: dict[str, Any]) -> dict[str, Any]:
    node: dict[str, Any] = {"field": value["field"], "operator": value["operator"]}
    if _storable(value.get("value")):
        node["value"] = value["value"]
    if read_flag(value.get("matchCase")):
        node["matchCase"] = True
    return node


def _named(value: Any) -> bool:
    return isinstance(value, str) and value != ""


def _read_node(value: dict[str, Any], depth: int) -> dict[str, Any] | None:
    name = value.get("filter")
    if isinstance(name, str) and name:
        options = value.get("options")
        if not isinstance(options, dict):
            return {"filter": name}
        if name in COMPOSITES:
            options = _read_composite(options, depth)
        return {"filter": name, "options": options}
    if _named(value.get("field")) and _named(value.get("operator")):
        return _read_field(value)
    match = value.get("match")
    if match not in ("all", "any") or depth >= MAX_DEPTH:
        return None
    listed = value.get("conditions") if isinstance(value.get("conditions"), list) else []
    conditions = [c for c in (read_condition(item, depth + 1) for item in listed) if c is not None]
    return {"match": match, "conditions": conditions}


def read_condition(value: Any, depth: int = 0) -> dict[str, Any] | None:
    """A condition; None when it is neither a filter condition nor a group."""
    if not isinstance(value, dict):
        return None
    condition = _read_node(value, depth)
    if condition is not None and read_flag(value.get("negate")):
        condition["negate"] = True
    return condition


FILTER_FIELDS: dict[str, Read] = {
    "condition": read_condition,
    "sort": read_sort_keys,
    "sortReverse": read_reverse,
}


def read_filter(value: Any) -> dict[str, Any]:
    """A filter source's filter: its condition and sort, any other field kept."""
    return read_open(value, FILTER_FIELDS)
