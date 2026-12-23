"""A commit over a folder of records: stage every value, record the journal, apply, then clear both.
Staged values are written before the journal, so a journal on disk always names a complete set; the
checksums catch a staged value that changed after it was written. The journal also keeps what each
key held, so such a commit is undone instead of left half applied. The keys and the journal's shape
are the ones the TypeScript side uses over a store without its own commit."""

from typing import Any

from .answers import Refused
from .files import Records
from .text import compact, sha256

JOURNAL = "_journal"
STAGED = "_staged:"


def _change(raw: Any) -> tuple[str, bool, Any]:
    if not isinstance(raw, dict) or not isinstance(raw.get("key"), str):
        raise Refused("invalid-value", reason="change")
    return raw["key"], "value" in raw, raw.get("value")


def _before(records: Records, key: str) -> dict[str, Any]:
    try:
        found, value = records.read(key)
    except Refused as refusal:
        # A value that no longer reads can still be written over; undoing the commit removes it.
        if refusal.code == "corrupt":
            return {}
        raise
    return {"value": value} if found else {}


def _entry(records: Records, at: int, change: tuple[str, bool, Any]) -> dict[str, Any]:
    key, writes, value = change
    before = _before(records, key)
    if not writes:
        return {"key": key, "before": before}
    return {"key": key, "staged": f"{STAGED}{at}", "sum": sha256(compact(value)), "before": before}


def _apply(records: Records, changes: list[tuple[str, bool, Any]]) -> None:
    for key, writes, value in changes:
        if writes:
            records.write(key, value)
        else:
            records.remove(key)


def _clear_staged(records: Records) -> None:
    for key in records.sizes():
        if key.startswith(STAGED):
            records.remove(key)


def commit(records: Records, raw_changes: Any) -> None:
    """Applies the changes whole or not at all; a cut after the journal is finished by `recover`."""
    changes = [_change(raw) for raw in raw_changes or []]
    entries = [_entry(records, at, change) for at, change in enumerate(changes)]
    try:
        for at, (_, writes, value) in enumerate(changes):
            if writes:
                records.write(f"{STAGED}{at}", value)
        records.write(JOURNAL, {"step": "apply", "entries": entries})
    except Exception:
        _clear_staged(records)
        raise
    _apply(records, changes)
    records.remove(JOURNAL)
    _clear_staged(records)


def _staged(records: Records, entry: dict[str, Any]) -> tuple[str, bool, Any] | None:
    if "staged" not in entry:
        return entry["key"], False, None
    try:
        found, value = records.read(entry["staged"])
    except Refused:
        return None
    intact = found and sha256(compact(value)) == entry.get("sum")
    return (entry["key"], True, value) if intact else None


def _is_entry(entry: Any) -> bool:
    # `before` is optional, so a journal without it still reads; its commit then rolls back
    # without undoing.
    return (
        isinstance(entry, dict)
        and isinstance(entry.get("key"), str)
        and isinstance(entry.get("before", {}), dict)
    )


def _entries(journal: Any) -> list[dict[str, Any]] | None:
    entries = journal.get("entries") if isinstance(journal, dict) else None
    if not isinstance(entries, list):
        return None
    return entries if all(_is_entry(entry) for entry in entries) else None


def _undo(entries: list[dict[str, Any]]) -> list[tuple[str, bool, Any]]:
    """Every key back to what it held, whether or not the cut commit reached it."""
    befores = [(entry["key"], entry["before"]) for entry in entries if "before" in entry]
    return [(key, "value" in before, before.get("value")) for key, before in befores]


def _replay(records: Records, entries: list[dict[str, Any]]) -> str:
    changes = [_staged(records, entry) for entry in entries]
    if any(change is None for change in changes):
        _apply(records, _undo(entries))
        return "rolled-back"
    _apply(records, [change for change in changes if change is not None])
    return "finished"


def recover(records: Records) -> str:
    """Finishes a commit cut after its journal when every staged value is intact, and otherwise rolls
    it back, writing each key's earlier value again: `none`, `finished` or `rolled-back`."""
    try:
        found, journal = records.read(JOURNAL)
    except Refused:
        found, journal = True, None
    if not found:
        _clear_staged(records)
        return "none"
    entries = _entries(journal)
    outcome = _replay(records, entries) if entries is not None else "rolled-back"
    records.remove(JOURNAL)
    _clear_staged(records)
    return outcome
