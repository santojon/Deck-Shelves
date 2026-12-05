"""Visibility trees: when a shelf shows, moves to the front or collapses, and a trigger's rules."""

from typing import Any

from .table import LIMITS
from .values import PROTO, cut, is_number


def _is_scalar(value: Any) -> bool:
    return isinstance(value, (bool, str)) or is_number(value)


def _range_of(value: Any) -> dict[str, Any] | None:
    """The holiday rule's date ranges are the only records a rule keeps in a list."""
    if isinstance(value, dict) and _is_scalar(value.get("start")) and _is_scalar(value.get("end")):
        return {"start": value["start"], "end": value["end"]}
    return None


def _read_rule(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict) or not isinstance(value.get("kind"), str) or not value["kind"]:
        return None
    bounds = LIMITS["visibility"]
    rule: dict[str, Any] = {"kind": cut(value["kind"], bounds["kindLength"])}
    for key, param in value.items():
        if key in ("kind", PROTO) or not isinstance(key, str):
            continue
        if _is_scalar(param):
            rule[cut(key, bounds["kindLength"])] = param
        elif isinstance(param, list):
            ranges = rule["kind"] == "holiday" and key == "ranges"
            listed = []
            for item in param:
                if _is_scalar(item):
                    listed.append(item)
                elif ranges and (found := _range_of(item)) is not None:
                    listed.append(found)
            rule[cut(key, bounds["kindLength"])] = listed[: bounds["maxListItems"]]
    return rule


def read_tree(value: Any) -> dict[str, Any] | None:
    """A visibility tree: unset when no rule in it can be used."""
    if not isinstance(value, dict):
        return None
    listed = value.get("rules") if isinstance(value.get("rules"), list) else []
    rules = [rule for rule in map(_read_rule, listed) if rule is not None]
    rules = rules[: LIMITS["visibility"]["maxRules"]]
    if not rules:
        return None
    return {"mode": "all" if value.get("mode") == "all" else "any", "rules": rules}
