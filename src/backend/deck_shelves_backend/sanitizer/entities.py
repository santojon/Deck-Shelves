"""Saved filters, saved smart filters, profiles and the document's other structured fields."""

import re
from collections.abc import Callable
from typing import Any

from .conditions import read_condition
from .shelves import read_hours, read_id, read_smart_params, read_week_days
from .sorting import read_reverse, read_sort_keys
from .sources import read_source
from .table import ALERT, FIELDS, LIMITS, fields_of
from .trees import Trees
from .values import (
    PROTO,
    WHITESPACE,
    Read,
    cut,
    is_number,
    read_clock,
    read_fields,
    read_flag,
    read_name,
    read_text,
    read_texts,
    read_whole,
)
from .visibility import read_tree

ACCOUNT_KEY = re.compile(r"[0-9a-f]{16}")


def _name(value: Any) -> str | None:
    return read_name(value, LIMITS["idLength"])


def _text_id(value: Any) -> str | None:
    return read_text(value, LIMITS["idLength"]) or None


def _record(value: Any) -> dict[str, Any] | None:
    return value if isinstance(value, dict) else None


def _only_true(value: Any) -> bool | None:
    return True if read_flag(value) else None


PROFILE: dict[str, Read] = {
    "id": read_id,
    "updatedAt": read_clock,
    "name": _text_id,
    "createdAt": lambda value: read_text(value, LIMITS["idLength"]),
    "snapshot": _record,
    "trigger": _record,
    "hidden": _only_true,
    "linkShelves": _only_true,
}


def _entity(fields: dict[str, Read], required: tuple[str, ...]) -> Callable[[Any], Any]:
    def read(value: Any) -> dict[str, Any] | None:
        if not isinstance(value, dict):
            return None
        entity = read_fields(value, fields, {})
        return entity if all(field in entity for field in required) else None

    return read


PREVIEW_KINDS = ("collection", "tab", "wishlist", "store")


def _description(value: Any) -> str | None:
    return read_name(value, LIMITS["descriptionLength"])


def _preview_source(trees: Trees) -> Read:
    """The source a saved filter previews: one of four kinds, never with a child filter of its
    own."""

    def read(value: Any) -> dict[str, Any] | None:
        source = read_source(value, trees)
        if not isinstance(source, dict) or source is value or source["type"] not in PREVIEW_KINDS:
            return None
        source.pop("childFilter", None)
        return source

    return read


def saved_filter_reader(trees: Trees) -> Callable[[Any], Any]:
    """The reader of a saved filter, for documents whose trees have this shape."""
    key = trees.saved_filter_key
    fields: dict[str, Read] = {
        "id": read_id,
        "updatedAt": read_clock,
        "name": _name,
        key: trees.tree,
        "description": _description,
        "source": _preview_source(trees),
    }
    required = ("id", "name", key) if trees.saved_filter_needs_tree else ("id", "name")
    return _entity(fields, required)


def saved_smart_filter_reader(trees: Trees) -> Callable[[Any], Any]:
    """The reader of a saved smart filter, for documents whose trees have this shape."""
    fields: dict[str, Read] = {
        "id": read_id,
        "updatedAt": read_clock,
        "name": _name,
        "mode": _text_id,
        "smartParams": read_smart_params,
        trees.saved_smart_filter_key: trees.tree,
        "sort": read_sort_keys,
        "sortReverse": read_reverse,
        "limit": lambda value: read_whole(value, LIMITS["savedFilterLimit"]),
        "visibleHours": read_hours,
        "visibleDaysOfWeek": read_week_days,
        "visibility": read_tree,
    }
    return _entity(fields, ("id", "name", "mode"))


read_profile = _entity(PROFILE, ("id", "name", "snapshot"))

TARGET_KINDS = ("shelf", "smartShelf", "savedFilter", "savedSmartFilter")


def _target(value: Any) -> dict[str, Any] | None:
    """What an alert follows: a shelf, a smart shelf, a saved filter or a saved smart filter."""
    if not isinstance(value, dict) or value.get("kind") not in TARGET_KINDS:
        return None
    target_id = read_id(value.get("id"))
    return {"kind": value["kind"], "id": target_id} if target_id is not None else None


ALERT_FIELDS: dict[str, Read] = {
    "id": read_id,
    "updatedAt": read_clock,
    "name": _name,
    "enabled": read_flag,
    "target": _target,
    "condition": read_condition,
    "leaving": read_flag,
}


def read_alert(value: Any) -> dict[str, Any] | None:
    """An alert; one without an id or a target it can follow is dropped."""
    if not isinstance(value, dict):
        return None
    alert = read_fields(value, ALERT_FIELDS, ALERT)
    return alert if "id" in alert and "target" in alert else None


def _is_account_key(key: Any) -> bool:
    return isinstance(key, str) and ACCOUNT_KEY.fullmatch(key) is not None


def _is_bucket_key(key: Any) -> bool:
    return key == "legacy" or _is_account_key(key)


def _read_drafts(drafts: dict[str, Any]) -> dict[str, Any]:
    """The accounts that changed another's settings, each with the key of whose they are and the ids
    of what it changed."""
    kept = [
        (key, {"from": draft["from"], "changed": _texts(draft.get("changed"))})
        for key, draft in drafts.items()
        if _is_account_key(key) and _is_draft(draft) and draft["from"] != key
    ]
    return dict(kept[: FIELDS["accountSettings"]["maxItems"]])


def _is_draft(value: Any) -> bool:
    return isinstance(value, dict) and _is_bucket_key(value.get("from"))


def _texts(value: Any) -> list[str]:
    return [text for text in value if isinstance(text, str)] if isinstance(value, list) else []


def _read_times(times: dict[str, Any]) -> dict[str, Any]:
    kept = [(k, v) for k, v in times.items() if _is_account_key(k) and is_number(v)]
    return dict(kept[: FIELDS["accountSettings"]["maxItems"]])


def _read_buckets(buckets: dict[str, Any]) -> dict[str, Any]:
    kept: dict[str, Any] = {}
    account_fields = fields_of("account")
    for key, bucket in buckets.items():
        if len(kept) >= FIELDS["accountSettings"]["maxItems"]:
            break
        if not _is_bucket_key(key) or not isinstance(bucket, dict):
            continue
        kept[key] = {field: bucket[field] for field in account_fields if field in bucket}
    return kept


# The fields of the per-account record that hold an account's key.
NAMED = ("owner", "by", "maker")
ACCOUNT_PARTS: dict[str, Callable[[dict[str, Any]], dict[str, Any]]] = {
    "buckets": _read_buckets,
    "drafts": _read_drafts,
    "listedAt": _read_times,
}


def read_account_record(value: Any, _rule: dict[str, Any] | None = None) -> dict[str, Any] | None:
    """The per-account record, by shape: never an account's id, only its key and fields."""
    if not isinstance(value, dict):
        return None
    record: dict[str, Any] = {}
    if value.get("mode") == "shared":
        record["mode"] = "shared"
    record.update({name: value[name] for name in NAMED if _is_account_key(value.get(name))})
    for field, read in ACCOUNT_PARTS.items():
        if isinstance(value.get(field), dict):
            record[field] = read(value[field])
    return record


def read_starter_apply(value: Any, rule: dict[str, Any] | None) -> dict[str, Any] | None:
    """The last starter pack applied, kept so that undoing it removes exactly what it added."""
    if not isinstance(value, dict) or not isinstance(value.get("packId"), str):
        return None
    rule = rule or {}
    previous = value.get("prevSettings") if isinstance(value.get("prevSettings"), dict) else {}
    return {
        "packId": cut(value["packId"], rule.get("maxLength")),
        "at": value["at"] if is_number(value.get("at")) else 0,
        "addedShelfIds": read_texts(value.get("addedShelfIds"), rule) or [],
        "addedSmartIds": read_texts(value.get("addedSmartIds"), rule) or [],
        "prevSettings": {cut(key, rule.get("maxLength")): v for key, v in previous.items()},
    }


def _read_combo(combo: str, upper: bool, max_length: int | None) -> str | None:
    text = combo.strip(WHITESPACE)
    text = cut(text.upper() if upper else text, max_length).strip(WHITESPACE)
    return text or None


def read_bindings(upper: bool) -> Callable[[Any, dict[str, Any] | None], Any]:
    """Bindings by action; null keeps an action unbound, and pad buttons read in upper case."""

    def read(value: Any, rule: dict[str, Any] | None) -> dict[str, Any] | None:
        if not isinstance(value, dict):
            return None
        rule = rule or {}
        out: dict[str, Any] = {}
        for action in rule.get("values", []):
            combo = value.get(action, ...)
            if combo is None:
                out[action] = None
            elif isinstance(combo, str):
                out[action] = _read_combo(combo, upper, rule.get("maxLength"))
        return out

    return read


def read_actions(value: Any, rule: dict[str, Any] | None) -> list[str] | None:
    if not isinstance(value, list):
        return None
    known = (rule or {}).get("values", [])
    actions: list[str] = []
    for action in value:
        if isinstance(action, str) and action in known and action not in actions:
            actions.append(action)
    return actions


def read_flag_map(value: Any, rule: dict[str, Any] | None) -> dict[str, Any] | None:
    """A map of names to flags, as the integrations and feature toggles keep them."""
    if not isinstance(value, dict):
        return None
    out: dict[str, Any] = {}
    for key, raw in value.items():
        flag = read_flag(raw)
        if flag is not None and key != PROTO:
            out[cut(key, (rule or {}).get("maxLength"))] = flag
    return out


def read_tombstones(value: Any, rule: dict[str, Any] | None) -> dict[str, Any] | None:
    """Deleted entity ids and the time each was deleted."""
    if not isinstance(value, dict):
        return None
    out: dict[str, Any] = {}
    for entity_id, time in value.items():
        clock = read_clock(time)
        if clock is not None and entity_id not in ("", PROTO):
            out[cut(entity_id, (rule or {}).get("maxLength"))] = clock
    return out
