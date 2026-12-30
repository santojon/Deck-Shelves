"""A commit over a folder of records: stage every value, record the journal, apply, then clear both.
Staged values are written before the journal, so a journal on disk always names a complete set; the
checksums catch a staged value that changed after it was written. The journal also keeps what each
key held, so such a commit is undone instead of left half applied, and the folder still reads as it
was while there is no way to undo it. The keys and the journal's shape are the ones the TypeScript
side uses over a store without its own commit."""

from contextlib import suppress
from pathlib import Path
from typing import Any

from .answers import Refused
from .files import Records, Stamp, sync_folder
from .text import compact, same, sha256

JOURNAL = "_journal"
STAGED = "_staged:"

# By folder, the journal of a commit that answered a failure and could not be undone yet: it is
# never finished, as its caller may write the same again. A later journal there is another commit's.
_refused: dict[Path, Stamp] = {}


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
            records.remove(key, lasting=False)


def _end(records: Records) -> None:
    """A commit ends with its journal: staged values that would not go are left for the next one."""
    try:
        records.remove(JOURNAL)
        _clear_staged(records)
    except OSError:
        if records.has(JOURNAL):
            raise
        # Gone but not synced, it could be back after a power cut, in need of what it names.
        with suppress(OSError):
            sync_folder(records.folder)
    _refused.pop(records.folder, None)


def _refuse(records: Records, stamp: Stamp | None) -> None:
    if stamp:
        _refused[records.folder] = stamp


def _abandon(records: Records, entries: list[dict[str, Any]]) -> None:
    stamp = records.stamp(JOURNAL)
    try:
        if stamp is None:
            _clear_staged(records)
        elif same(_recorded(records), entries):
            _undo(records, entries)
    except (OSError, Refused):
        _refuse(records, stamp)


def commit(records: Records, raw_changes: Any) -> None:
    """Applies the changes whole or not at all: a failure is undone, and a cut after the journal is
    finished by `recover`."""
    changes = [_change(raw) for raw in raw_changes or []]
    entries = [_entry(records, at, change) for at, change in enumerate(changes)]
    try:
        for at, (_, writes, value) in enumerate(changes):
            if writes:
                records.write(f"{STAGED}{at}", value)
        records.write(JOURNAL, {"step": "apply", "entries": entries})
        _apply(records, changes)
        _end(records)
    except Exception:
        _abandon(records, entries)
        raise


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


def _holds(records: Records, change: tuple[str, bool, Any]) -> bool:
    key, writes, value = change
    try:
        found, stored = records.read(key)
    except Refused:
        return False
    return found == writes and same(stored, value)


def _bring_to(records: Records, changes: list[tuple[str, bool, Any]]) -> None:
    """Applies the last change of each key not there yet: writing over an equal value would need
    room for both."""
    # What is there, the journal included, may not have been synced by whoever wrote it.
    sync_folder(records.folder)
    last = {change[0]: change for change in changes}.values()
    _apply(records, [change for change in last if not _holds(records, change)])


def _undo(records: Records, entries: list[dict[str, Any]]) -> None:
    """Every key back to what it held. The staged values go first and the keys go back last to
    first, so none needs more room than the folder had."""
    _clear_staged(records)
    befores = [(entry["key"], entry["before"]) for entry in entries if "before" in entry]
    _bring_to(records, [(key, "value" in old, old.get("value")) for key, old in befores[::-1]])
    _end(records)


def _finish(records: Records, entries: list[dict[str, Any]]) -> bool:
    """Whether a cut commit was finished: every staged value intact, and room for them."""
    staged = [_staged(records, entry) for entry in entries]
    changes = [change for change in staged if change is not None]
    if len(changes) < len(staged):
        return False
    try:
        _bring_to(records, changes)
    except OSError:
        return False
    _end(records)
    return True


def _recorded(records: Records) -> list[dict[str, Any]] | None:
    """The journal's entries; None without one, or with one that does not read."""
    try:
        return _entries(records.read(JOURNAL)[1])
    except Refused:
        return None


def _clear_leftovers(records: Records) -> None:
    """Clears what a commit staged before its journal, or left after it: with the journal gone for
    good first, as it needs what it names."""
    if any(key.startswith(STAGED) for key in records.sizes()):
        sync_folder(records.folder)
        _clear_staged(records)


def recover(records: Records) -> str:
    """Finishes a commit cut after its journal when every staged value is intact and fits, and
    otherwise rolls it back, writing each key's earlier value again: `none`, `finished` or
    `rolled-back`."""
    if not records.has(JOURNAL):
        with suppress(OSError):
            _clear_leftovers(records)
        return "none"
    entries = _recorded(records)
    if entries is None:
        _end(records)
        return "rolled-back"
    refused = _refused.get(records.folder)
    if (refused is None or refused != records.stamp(JOURNAL)) and _finish(records, entries):
        return "finished"
    _undo(records, entries)
    return "rolled-back"


class _Before(Records):
    """The records as they were before the commit the journal holds; nothing is written."""

    def __init__(self, records: Records, failure: Exception) -> None:
        super().__init__(records.folder)
        self._failure = failure
        entries = _recorded(records) or []
        self._held = {entry["key"]: entry["before"] for entry in entries if "before" in entry}

    def read(self, key: Any) -> tuple[bool, Any]:
        if key not in self._held:
            return super().read(key)
        before = self._held[key]
        return "value" in before, before.get("value")

    def has(self, key: str) -> bool:
        return "value" in self._held[key] if key in self._held else super().has(key)

    def sorted_keys(self) -> list[str]:
        """Every key but the commit's own."""
        return [k for k in super().sorted_keys() if k != JOURNAL and not k.startswith(STAGED)]

    def sizes(self) -> dict[str, int]:
        found = {key: size for key, size in super().sizes().items() if key not in self._held}
        for key, before in self._held.items():
            if "value" in before:
                found[key] = len(compact(before["value"]).encode("utf-8"))
        return found

    def write(self, key: Any, value: Any) -> None:
        raise self._failure

    def remove(self, key: Any, lasting: bool = True) -> None:
        raise self._failure


def settle(records: Records) -> tuple[Records, str]:
    """The records with a commit left behind settled, and how. While it cannot be, they read as they
    were before it and refuse every write."""
    stamp = records.stamp(JOURNAL)
    try:
        return records, recover(records)
    except (OSError, Refused) as failure:
        # What reads as undone is never finished later.
        _refuse(records, stamp)
        return _Before(records, failure), "rolled-back"


def as_settled(records: Records) -> Records:
    """The records to read from, with nothing written: as they were before a commit left behind."""
    return _Before(records, Refused("unavailable")) if records.has(JOURNAL) else records
