"""What one operation runs with: the folder's records, the datasets the renderer registered, the
product, the active account, the time and the commit count the renderer gives."""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

from . import journal
from .answers import Refused
from .datasets import Dataset, dataset_of, is_record, key_of, read_document
from .files import Records
from .text import compact, same

Change = dict[str, Any]
Update = tuple[Dataset, Mapping[str, Any], Callable[[Any], Any]]


@dataclass
class Session:
    records: Records
    datasets: list[Dataset]
    product: str
    active: str
    now: int
    watermark: int
    random: Callable[[int], bytes]
    minimum_gap: int = 0
    warn_at: float = float("inf")

    def commit(self, changes: list[Change]) -> None:
        if changes:
            journal.commit(self.records, changes)

    def read(self, key: str) -> tuple[bool, Any]:
        """Whether a key reads, and its value: a damaged file reads as missing."""
        try:
            return self.records.read(key)
        except Refused:
            return False, None


def _stored(records: Records, key: str) -> dict[str, Any] | None:
    try:
        found, raw = records.read(key)
    except Refused as refusal:
        # A value that no longer reads can still be written over.
        if refusal.code == "corrupt":
            return None
        raise
    return raw if found and is_record(raw) else None


def _check_stored(dataset: Dataset, stored: dict[str, Any] | None, revision: int | None) -> None:
    if stored is None:
        return
    if stored["version"] > dataset.version:
        raise Refused("newer-schema", dataset=dataset.id, version=stored["version"])
    if revision is not None and revision < stored["revision"]:
        raise Refused("stale-revision", dataset=dataset.id, revision=stored["revision"])


def _check_quota(records: Records, dataset: Dataset, change: Change) -> None:
    if dataset.quota is None:
        return
    sizes = records.sizes()
    others = sum(
        size
        for key, size in sizes.items()
        if key != change["key"] and dataset_of(key) == dataset.id
    )
    if others + len(compact(change["value"]).encode("utf-8")) > dataset.quota:
        raise Refused("over-quota", dataset=dataset.id, quota=dataset.quota)


def prepare_write(
    session: Session,
    dataset: Dataset,
    value: Any,
    place: Mapping[str, Any],
    revision: int | None = None,
) -> Change:
    """The change that writes a document, after every check a write must pass."""
    key = key_of(dataset, place)
    if not dataset.validate(value):
        raise Refused("invalid-value", dataset=dataset.id)
    stored = _stored(session.records, key)
    _check_stored(dataset, stored, revision)
    if revision is None:
        revision = (stored["revision"] if stored else 0) + 1
    record = {
        "version": dataset.version,
        "revision": revision,
        "updatedAt": session.now,
        "value": value,
    }
    change = {"key": key, "value": record}
    _check_quota(session.records, dataset, change)
    return change


def _prepared(session: Session, update: Update) -> Change:
    dataset, place, next_value = update
    current = read_document(session.records, dataset, place)
    value = next_value(current["value"] if current else None)
    if value is None:
        return {"key": key_of(dataset, place)}
    return prepare_write(session, dataset, value, place)


def transact(session: Session, updates: list[Update]) -> None:
    """Writes what each update makes of its stored value, or removes it on `None`, in one commit."""
    session.commit([_prepared(session, update) for update in updates])


def read_back(session: Session, changes: list[Change]) -> None:
    """Fails unless every change reads back as it was written."""
    for change in changes:
        found, value = session.records.read(change["key"])
        if not same(value if found else None, change.get("value")):
            raise Refused("corrupt", key=change["key"])
