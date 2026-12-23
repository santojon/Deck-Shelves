"""The snapshot list and the files the user moves settings with: create, restore, delete, delete
all, export and import a snapshot, and the full export. Every action is best-effort: a failure
answers false or a reason and changes nothing. A snapshot counts as taken only once it reads back
whole."""

import json
from typing import Any

from ..sanitizer import fields_of
from .files import UserFiles, read_at_most
from .records import MAX_SIZE
from .settings_store import SettingsStore
from .snapshots import sweep

# A write that young may be under way, in this copy or another.
CLEAR_GRACE = 5


class Backups:
    def __init__(self, store: SettingsStore, files: UserFiles) -> None:
        self._store = store
        self._files = files

    def _area(self, folder: str | None = None):
        return self._store.area(folder or self._store.folders.primary)

    def _entries(self) -> list[dict[str, Any]]:
        return self._store.points.entries()

    def listing(self) -> dict[str, Any]:
        quarantined = sum(len(self._area(f).quarantined()) for f in self._store.all_folders())
        entries = self._entries()
        return {
            "backups": entries,
            "quarantined": quarantined,
            "size": sum(entry["size"] for entry in entries),
        }

    def create(self) -> dict[str, Any]:
        return self._taken(self._store.snapshot_now("manual"))

    def create_safety(self, kind: Any) -> dict[str, Any]:
        return self._taken(self._store.safety_now(str(kind or "import")))

    def _taken(self, failure: str | None) -> dict[str, Any]:
        answer = {"ok": failure is None, "backups": self._entries()}
        if failure:
            answer["error"] = failure
        return answer

    def restore(
        self, name: Any, unprotected: bool = False, history: bool = False
    ) -> dict[str, Any]:
        """Writes a snapshot's settings after a snapshot of what it replaces, and with `history`
        puts back the history it holds first; `unprotected` goes on without that snapshot, once
        the user chose to."""
        name = str(name or "")
        state, failure = self._store.points.restorable(name)
        failure = failure or self._store.safety_first("restore", unprotected)
        if not failure and history:
            failure = self._store.points.restore_history(name)
        if failure or state is None:
            return {"ok": False, "error": failure}
        if not self._store.write(state):
            return {"ok": False, "error": "write_failed"}
        return {"ok": True, "state": self._store.read()}

    def delete(self, name: Any) -> dict[str, Any]:
        removed = self._store.points.remove(str(name or ""))
        return {"ok": removed, "backups": self._entries()}

    def clear(self) -> dict[str, Any]:
        store = self._store
        removed = 0
        try:
            removed += store.points.remove_all()
        except OSError as error:
            store.log("warning", f"settings: delete all failed: {type(error).__name__}")
        for folder in store.all_folders():
            try:
                if folder != store.folders.primary:
                    removed += self._area(folder).remove_all()
                removed += sweep(store.disk, folder, store.pid(), store.clock, CLEAR_GRACE)
            except OSError as error:
                store.log("warning", f"settings: delete all failed: {type(error).__name__}")
        return {"ok": True, "removed": removed, "backups": self._entries()}

    def export_snapshot(self, name: Any, destination: Any) -> bool:
        """The snapshot's document without the fields that never leave the device."""
        state, _ = self._store.points.restorable(str(name or ""))
        target = self._files.allowed(destination)
        if state is None or not target:
            return False
        return self._files.write_text(target, _text(exported(state)))

    def import_snapshot(self, source: Any) -> dict[str, Any]:
        path = self._files.allowed(source)
        ok = False
        if path:
            try:
                data = read_at_most(path, MAX_SIZE)
                value = json.loads(data.decode("utf-8"))
                state = value.get("state") if isinstance(value.get("state"), dict) else value
                if isinstance(state, dict) and ("enabled" in state or "shelves" in state):
                    self._area().take(data, "import")
                    ok = True
            except (OSError, ValueError, AttributeError):
                ok = False
        return {"ok": ok, "backups": self._entries()}

    def export_settings(self, destination: Any) -> bool:
        """The whole document without the fields that never leave the device."""
        target = self._files.allowed(destination)
        if not target:
            return False
        return self._files.write_text(target, _text(exported(self._store.read())))


def exported(state: dict[str, Any]) -> dict[str, Any]:
    """The document without the fields that never leave the device."""
    return {k: v for k, v in state.items() if k not in fields_of("notExported")}


def _text(state: dict[str, Any]) -> str:
    return json.dumps({"state": state}, ensure_ascii=False, indent=2)
