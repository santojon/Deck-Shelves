"""Restore points and full backups the data library keeps in the data folder. A point holds the
settings record as its bytes were and every essential dataset the core declares, under one
watermark. The settings live in their own record, so each capture copies them in first."""

import json
import re
import threading
import time
from collections.abc import Callable, Iterable
from typing import Any

from shelveslabs_data import DataMethods, Dataset

from ..store.records import parse_record
from .datasets import DATASETS, SETTINGS
from .history import HISTORY, HISTORY_IDS
from .record_files import file_of, sweep

PRODUCT = "deck-shelves"
SETTINGS_ENTRY = f"documents/{SETTINGS}.json"
MAX_BYTES = 16 * 1024 * 1024
DAY_MS = 86_400_000
NAME = re.compile(r"snapshot-\d{8}-\d{6}(?:-[a-z][a-z-]*)?-([0-9a-f]{16})")
# The library keeps every `manual` point until the user removes it, and the newest 5 of the others.
LIBRARY_KIND = {
    "": "automatic",
    "manual": "manual",
    "pre-import": "pre-import",
    "pre-restore": "pre-restore",
    "pre-reset": "pre-reset",
    "pre-profile": "pre-operation",
    "account-switch": "pre-operation",
    # An automatic one the library may not find needless.
    None: "pre-operation",
}
SUMMARY = ("shelves", "smartShelves", "profiles", "filters")

Answer = dict[str, Any]


def _kind(info: dict[str, Any]) -> str:
    counts = info.get("counts")
    kind = counts.get("kind") if isinstance(counts, dict) else None
    return kind if isinstance(kind, str) else ""


def name_of(info: dict[str, Any]) -> str:
    """The point's name in the list: its time, its kind and its id."""
    stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime(info["createdAt"] / 1000))
    kind = _kind(info)
    return f"snapshot-{stamp}{'-' + kind if kind else ''}-{info['id']}"


def _key(info: dict[str, Any]) -> str:
    return f"_snapshot:{info['id']}"


def _entry(info: dict[str, Any], stored: dict[str, int]) -> Answer:
    """A point as the list shows it: the bytes it takes on disk, not those of what it holds."""
    counts = info.get("counts") if isinstance(info.get("counts"), dict) else {}
    return {
        "name": name_of(info),
        "mtime": int(info["createdAt"] // 1000),
        "size": stored.get(_key(info), 0),
        "summary": {key: int(counts.get(key, 0)) for key in SUMMARY},
        "history": True,
    }


def settings_in(capture: Any) -> Any:
    """The settings a capture carries, as its `ds.settings` document holds them."""
    try:
        rows = json.loads(capture["entries"][SETTINGS_ENTRY])
        return rows[0]["value"]
    except (KeyError, IndexError, TypeError, ValueError):
        return None


def state_of(value: Any) -> dict[str, Any] | None:
    """The document a settings copy holds: a record's bytes, or a document as a backup carries it."""
    if isinstance(value, dict) and isinstance(value.get("state"), dict):
        return value["state"]
    try:
        record = parse_record(value["record"].encode("utf-8"))
    except (KeyError, TypeError, ValueError, AttributeError):
        return None
    return record.state if record is not None else None


def _taken(answer: Answer) -> Answer:
    if not answer["ok"]:
        return {"error": "unreadable" if answer.get("code") == "corrupt" else "write_failed"}
    snapshot = answer["snapshot"]
    taken = snapshot.get("taken")
    return {"name": name_of(taken)} if taken else {"skipped": str(snapshot.get("skipped"))}


# Why the library refuses a path, as the error the screens explain.
_PATH_ERRORS = {"exists": "file_exists", "link": "file_is_link", "not-a-file": "not_a_file"}


def path_error(answer: Answer) -> str | None:
    """The error of a path the library refused; none for any other failure."""
    if answer.get("code") != "bad-path":
        return None
    reason = (answer.get("params") or {}).get("reason")
    return _PATH_ERRORS.get(str(reason), "invalid_path")


def _refused(answer: Answer) -> Answer:
    refused_path = path_error(answer)
    if refused_path:
        return {"ok": False, "error": refused_path}
    if answer.get("code") != "incomplete":
        return {"ok": False, "error": "write_failed"}
    missing = str((answer.get("params") or {}).get("datasets", "")).split(",")
    return {"ok": False, "error": "backup_incomplete", "missing": [m for m in missing if m]}


# What the renderer's history may run here: its documents and its segments, never the settings,
# the points or a backup.
DOCUMENT_METHODS = {"data_protocol", "data_open", "data_list", "data_measure"}
KEY_METHODS = {"data_read", "data_write", "data_remove"}
HISTORY_METHODS = {
    "data_history_write",
    "data_history_query",
    "data_history_consolidate",
    "data_history_retain",
    "data_history_remove",
    "data_history_merge",
}
# The history's own calls always name the account they change.
ACCOUNT_METHODS = {"data_history_consolidate", "data_history_retain", "data_history_remove"}
REFUSED: Answer = {"ok": False, "code": "invalid-key", "params": {}}
HISTORY_DECLARED = [{"id": d.id, "version": d.version} for d in HISTORY]


def history_key(key: Any) -> bool:
    return isinstance(key, str) and key.split(":", 1)[0] in HISTORY_IDS


def _history_changes(changes: Any) -> bool:
    return isinstance(changes, list) and all(
        isinstance(c, dict) and history_key(c.get("key")) for c in changes
    )


def _history_call(method: str, args: dict[str, Any]) -> bool:
    if args.get("dataset") not in HISTORY_IDS:
        return False
    return method not in ACCOUNT_METHODS or isinstance(args.get("account"), str)


def allowed(method: str, args: dict[str, Any]) -> bool:
    """Whether a call the renderer's history makes stays within the history."""
    if method in DOCUMENT_METHODS:
        return True
    if method in KEY_METHODS:
        return history_key(args.get("key"))
    if method == "data_commit":
        return _history_changes(args.get("changes"))
    return method in HISTORY_METHODS and _history_call(method, args)


def _only_history(answer: Answer) -> Answer:
    """A listing or a measure with the history's keys alone."""
    if "keys" in answer:
        return {**answer, "keys": [k for k in answer["keys"] if history_key(k)]}
    if "sizes" in answer:
        return {**answer, "sizes": {k: n for k, n in answer["sizes"].items() if history_key(k)}}
    return answer


def _restore_failure(answer: Answer) -> str:
    return "not_found" if answer.get("code") == "unknown-snapshot" else "invalid_backup"


class DataKeeper:
    """The library's methods over the data folder, one operation at a time. `export_folders` are
    the folders a full backup may be written to or read from."""

    def __init__(
        self,
        folder: str,
        clock: Callable[[], float],
        export_folders: Iterable[str] = (),
        datasets: Iterable[Dataset] = DATASETS,
    ) -> None:
        self.folder = folder
        self._clock = clock
        self._datasets = list(datasets)
        self._methods = DataMethods([folder, *export_folders], self._datasets)
        self._lock = threading.RLock()

    def now(self) -> int:
        return int(self._clock() * 1000)

    def alone(self) -> threading.RLock:
        """While held, no other operation comes in between."""
        return self._lock

    def call(self, method: str, **args: Any) -> Answer:
        context = {
            "folder": self.folder,
            "product": PRODUCT,
            "now": self.now(),
            "datasets": [{"id": d.id, "version": d.version} for d in self._datasets],
            "minimumGap": DAY_MS,
        }
        with self._lock:
            return getattr(self._methods, method)(**{**context, **args})

    def forward(self, method: Any, args: Any) -> Answer:
        """A call of the renderer's history, in this folder, over the history's datasets only."""
        given = args if isinstance(args, dict) else {}
        if not isinstance(method, str) or not allowed(method, given):
            return REFUSED
        forced = {"folder": self.folder, "product": PRODUCT, "datasets": HISTORY_DECLARED}
        kept = {key: value for key, value in given.items() if key != "method"}
        return _only_history(self.call(method, **{**kept, **forced}))

    def _copy_settings(self, value: Any) -> bool:
        read = self.call("data_read", key=SETTINGS)
        stored = read.get("value") if read["ok"] else None
        revision = stored.get("revision", 0) if isinstance(stored, dict) else 0
        record = {"version": 1, "revision": revision + 1, "updatedAt": self.now(), "value": value}
        return self.call("data_commit", changes=[{"key": SETTINGS, "value": record}])["ok"]

    def take(self, kind: str | None, data: bytes, summary: dict[str, int]) -> Answer:
        """A point of the record's bytes and every dataset: its name once it reads back whole,
        why a daily one was not needed, or the reason it failed. A safety point takes what reads
        when a dataset does not."""
        with self._lock:
            if not self._copy_settings({"record": data.decode("utf-8")}):
                return {"error": "write_failed"}
            answer = self.call(
                "data_snapshot",
                kind=LIBRARY_KIND.get(kind, "pre-import"),
                counts={"kind": kind or "", **summary},
                partial=LIBRARY_KIND.get(kind) not in ("automatic", "manual"),
            )
        return _taken(answer)

    def _index(self) -> list[dict[str, Any]]:
        answer = self.call("data_snapshots")
        return answer["snapshots"] if answer["ok"] else []

    def taken_within(self, kind: str, gap_ms: int) -> bool:
        """Whether the newest point of a kind is younger than the gap."""
        newest = next((info for info in self._index() if _kind(info) == kind), None)
        return newest is not None and self.now() - newest["createdAt"] < gap_ms

    def _stored(self) -> dict[str, int]:
        """The bytes each key takes in the folder."""
        answer = self.call("data_measure")
        return {key: int(n) for key, n in answer["sizes"].items()} if answer["ok"] else {}

    def entries(self) -> list[Answer]:
        stored = self._stored()
        return [_entry(info, stored) for info in self._index()]

    @staticmethod
    def owns(name: str) -> bool:
        return NAME.fullmatch(name) is not None

    def restorable(self, name: str) -> tuple[dict[str, Any] | None, str | None]:
        """The settings a point holds, or why it cannot be restored."""
        found = NAME.fullmatch(name)
        if found is None:
            return None, "invalid_name"
        answer = self.call("data_snapshot_read", id=found.group(1))
        if not answer["ok"]:
            return None, _restore_failure(answer)
        state = state_of(settings_in(answer["capture"]))
        return (state, None) if state else (None, "invalid_backup")

    def restore_history(self, name: str) -> str | None:
        """Puts the history a point holds in place of the current one; the caller took the
        restore point. Answers why it could not, or None."""
        found = NAME.fullmatch(name)
        if found is None:
            return "invalid_name"
        options = {"datasets": sorted(HISTORY_IDS), "withoutRestorePoint": True}
        answer = self.call("data_restore", id=found.group(1), options=options)
        return None if answer["ok"] else _restore_failure(answer)

    def remove(self, name: str) -> bool:
        found = NAME.fullmatch(name)
        return found is not None and self.call("data_snapshot_remove", id=found.group(1))["ok"]

    def remove_all(self) -> int:
        return sum(self.remove(name_of(info)) for info in self._index())

    def newest_state(self) -> dict[str, Any] | None:
        for info in self._index():
            state, _ = self.restorable(name_of(info))
            if state:
                return state
        return None

    def export(
        self, folder: str, name: str, settings: Any, account: str | None, partial: bool = False
    ) -> Answer:
        """Writes a full backup of one account, or of every one without `account`; answers only
        once the file reads back and verifies. A partial one names what did not read."""
        scope = {"all": True} if account is None else {"account": account}
        scope["partial"] = partial
        with self._lock:
            if not self._copy_settings(settings):
                return {"ok": False, "error": "write_failed"}
            captured = self.call("data_capture", options=scope)
            if not captured["ok"]:
                return _refused(captured)
            written = self.call(
                "data_export",
                folder=folder,
                name=name,
                capture=captured["capture"],
                container="archive",
            )
        return {"ok": True, "size": written["size"]} if written["ok"] else _refused(written)

    def read_backup(self, folder: str, name: str) -> Answer:
        """A backup file read within the limits and verified."""
        return self.call(
            "data_backup_read", folder=folder, name=name, products=[PRODUCT], maxBytes=MAX_BYTES
        )

    def _others(self) -> list[str]:
        return [d.id for d in self._datasets if d.id != SETTINGS]

    def preview(self, capture: dict[str, Any]) -> Answer:
        """What a backup brings: its settings, and what it would change in every other dataset."""
        others = self._others()
        options = {"datasets": others}
        plan = self.call("data_import_plan", capture=capture, options=options) if others else {}
        manifest = capture["manifest"]
        return {
            "ok": True,
            "createdAt": manifest.get("createdAt"),
            "scope": manifest.get("scope"),
            "complete": manifest.get("complete"),
            "settings": state_of(settings_in(capture)),
            "datasets": plan.get("preview", {}),
        }

    def bring_in(self, capture: dict[str, Any], mode: str) -> Answer:
        """Imports every dataset but the settings, which the renderer merges as an import does;
        the caller took the restore point."""
        others = self._others()
        if not others:
            return {"ok": True, "report": {}}
        options = {"datasets": others, "mode": mode, "withoutRestorePoint": True}
        return self.call("data_import", capture=capture, options=options)

    def sizes(self) -> dict[str, int]:
        """The bytes of each dataset, and of the points and set-aside copies together."""
        answer = self.call("data_measure")
        groups: dict[str, int] = {}
        for key, size in (answer.get("sizes") or {}).items() if answer["ok"] else ():
            group = "snapshots" if key.startswith("_") else key.split(":", 1)[0]
            groups[group] = groups.get(group, 0) + int(size)
        return groups

    def recover(self) -> Answer:
        """What the library found at start: the copies it set aside and the point it offers."""
        answer = self.call("data_recover")
        return answer.get("report", {}) if answer["ok"] else {}

    def clear(self, datasets: Iterable[str], kept: Iterable[Answer] = ()) -> Answer:
        """Removes every document of the datasets in one commit with what is written of it: a
        failure leaves both as they were."""
        only = set(datasets)
        with self._lock:
            listed = self.call("data_list")
            if not listed["ok"]:
                return listed
            gone = [{"key": key} for key in listed["keys"] if key.split(":", 1)[0] in only]
            answer = self.call("data_commit", changes=[*gone, *kept])
        return {"ok": True, "removed": len(gone)} if answer["ok"] else answer

    def erase(self, kept: Iterable[Answer] = ()) -> Answer:
        """Every document the library keeps here, and then every point and what does not read;
        answers how many files stayed besides what is written of it."""
        written = list(kept)
        with self._lock:
            answer = self.clear((d.id for d in self._datasets), written)
            if not answer["ok"]:
                return answer
            self.remove_all()
            return {"ok": True, "left": sweep(self.folder, {file_of(c["key"]) for c in written})}
