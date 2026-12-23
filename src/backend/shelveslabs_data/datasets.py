"""Datasets as the consumer declares them in its backend, and their documents' keys and records.
The rules are the ones the consumer's renderer declares: same ids, versions, scopes, validators,
migrations and merges."""

import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any

from .answers import Refused
from .files import Records

DATASET_ID = re.compile(r"[a-z][a-z0-9._-]{0,39}")
SEGMENT = re.compile(r"[A-Za-z0-9._-]{1,64}")


def _incoming(_: Any, incoming: Any) -> Any:
    return incoming


@dataclass(frozen=True)
class Dataset:
    """A set of values the consumer keeps.

    `scope` is `account`, `device` or `product`; `durability` is `essential`, `cache`, `secret` or
    `transient`. `validate` takes a value already migrated to `version`; `migrations` maps each
    older version to the step to the next. `merge` and `replace` take the stored value, or `None`,
    and the incoming one. `section` is where the entry goes in a backup file.
    """

    id: str
    version: int
    scope: str
    durability: str
    validate: Callable[[Any], bool]
    merge: Callable[[Any, Any], Any] = _incoming
    replace: Callable[[Any, Any], Any] = _incoming
    migrations: Mapping[int, Callable[[Any], Any]] = field(default_factory=dict)
    quota: int | None = None
    section: str = "documents"
    observed: frozenset[str] = frozenset()


def dataset_of(key: str) -> str:
    return key.split(":", 1)[0]


def place_of(dataset: Dataset, key: str) -> dict[str, str]:
    """Where a store key sits in its dataset: its account and its id, when they apply."""
    parts = key.split(":")[1:3]
    names = ["account", "id"] if dataset.scope == "account" else ["id"]
    return dict(zip(names, parts, strict=False))


def key_of(dataset: Dataset, place: Mapping[str, Any]) -> str:
    """`<dataset>`, then `:<account>` and `:<id>` when they apply."""
    account = place.get("account")
    stray = dataset.scope != "account" and account is not None
    if dataset.scope == "account":
        account = account or ""
    parts = [part for part in (account, place.get("id")) if part is not None]
    if stray or not all(isinstance(part, str) and SEGMENT.fullmatch(part) for part in parts):
        raise Refused("invalid-key", dataset=dataset.id)
    return ":".join([dataset.id, *parts])


def keys_of(keys: list[str], dataset: Dataset, scope: Any = "all") -> list[str]:
    """The keys of a dataset's documents among a store's keys, in scope."""
    own = [key for key in keys if not key.startswith("_") and dataset_of(key) == dataset.id]
    if scope == "all" or dataset.scope != "account":
        return own
    return [key for key in own if place_of(dataset, key).get("account") == scope["account"]]


def _number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _whole(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def is_record(raw: Any) -> bool:
    if not isinstance(raw, dict) or "value" not in raw:
        return False
    return (
        _whole(raw.get("version")) and _whole(raw.get("revision")) and _number(raw.get("updatedAt"))
    )


def _migrated(dataset: Dataset, record: dict[str, Any]) -> Any:
    value = record["value"]
    for start in range(record["version"], dataset.version):
        step = dataset.migrations.get(start)
        if step is None:
            raise Refused("missing-migration", dataset=dataset.id, **{"from": start})
        value = step(value)
    return value


def decode(dataset: Dataset, raw: Any) -> dict[str, Any]:
    """A stored value as its reader sees it; the stored value is never touched."""
    if not is_record(raw):
        raise Refused("unreadable", dataset=dataset.id)
    value = _migrated(dataset, raw)
    if not dataset.validate(value):
        raise Refused("unreadable", dataset=dataset.id)
    return {
        "value": value,
        "revision": raw["revision"],
        "updatedAt": raw["updatedAt"],
        "version": raw["version"],
        "newer": raw["version"] > dataset.version,
    }


def read_document(records: Records, dataset: Dataset, place: Mapping[str, Any]) -> Any:
    """A document, validated and migrated, or `None` when there is none."""
    found, raw = records.read(key_of(dataset, place))
    return decode(dataset, raw) if found else None


def list_documents(records: Records, dataset: Dataset, account: str) -> list[str]:
    """The ids of one account's documents in a collection, sorted."""
    prefix = key_of(dataset, {"account": account}) + ":"
    ids = [key[len(prefix) :] for key in records.sorted_keys() if key.startswith(prefix)]
    return [one for one in ids if ":" not in one]
