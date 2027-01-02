"""Reads the earlier line's record and salt, keeps its snapshots, and writes this line's first record
from them. Nothing in an earlier folder is ever created, changed or removed."""

import json
from typing import Any

from ..host import Disk, Host
from ..sanitizer import fields_of, sanitize
from ..store.account_salt import FILE as SALT_FILE
from ..store.account_salt import AccountSalt, is_salt
from ..store.folders import CORE, canonical_folder
from ..store.records import FILE, PREVIOUS, Record, parse_record
from ..store.settings_store import SettingsStore
from ..store.snapshots import BACKUPS, CORRUPT, EARLIER_KEPT

MARKER = "earlier-import.json"
# The earlier place's own configuration, which no place of this line reads.
PLACE_CONFIG = "hubConfig"
# A time under the first is in seconds, and one from the second on is in microseconds.
FIRST_MILLISECONDS = 10**11
FIRST_MICROSECONDS = 10**14
# The earlier document and where it came from.
Chosen = tuple[dict[str, Any], dict[str, Any]]


def in_milliseconds(at: int) -> int:
    """A record's time, which 3.4 writes in seconds and 3.5 in milliseconds."""
    if at < FIRST_MILLISECONDS:
        return at * 1000
    return at // 1000 if at >= FIRST_MICROSECONDS else at


class EarlierImport:
    def __init__(self, host: Host, disk: Disk, store: SettingsStore, salt: AccountSalt) -> None:
        self._host = host
        self._disk = disk
        self._store = store
        self._salt = salt

    def _folders(self) -> list[str]:
        """The canonical folder first, then the ones the edition names, each once."""
        found: list[str] = []
        for folder in [canonical_folder(self._host, self._disk), *self._host.earlier_folders()]:
            if folder not in found:
                found.append(folder)
        return found

    def _line_copy(self) -> list[str]:
        """The line's shared folder, where another edition mirrors its settings, for an edition that
        neither writes nor reconciles it."""
        folders = self._store.folders
        shared = self._disk.join(canonical_folder(self._host, self._disk), CORE)
        return [] if folders.shared or shared == folders.primary else [shared]

    def _read(self, path: str):
        try:
            data = self._disk.read(path)
            return parse_record(data) if data is not None else None
        except (OSError, ValueError, RecursionError):
            return None

    def _from_line(self) -> Chosen | None:
        """What another edition of this line keeps. One that holds no settings is passed over; an
        OSError means it is there and another try may read it."""
        for folder in self._line_copy():
            try:
                data = self._disk.read(self._disk.join(folder, FILE))
                record = parse_record(data) if data is not None else None
            except (ValueError, RecursionError) as error:
                self._tell_unread(error)
                continue
            if record is not None:
                return self._origin("record", folder, record)
        return None

    def _tell_unread(self, error: Exception) -> None:
        name = type(error).__name__
        self._host.log("warning", f"earlier import: this line's settings were not read: {name}")

    def _snapshots(self, folder: str) -> list[tuple[str, float]]:
        names = self._disk.listing(self._disk.join(folder, BACKUPS))
        kept = [
            (name, at)
            for name, at in names
            if name.startswith("settings-") and name.endswith(".json") and f"-{CORRUPT}" not in name
        ]
        return sorted(kept, key=lambda item: item[1], reverse=True)

    @staticmethod
    def _origin(source: str, folder: str, record: Record) -> Chosen:
        return record.state, {
            "source": source,
            "folder": folder,
            "rev": record.rev,
            "updatedAt": in_milliseconds(record.updated_at),
        }

    def _from_records(self) -> Chosen | None:
        records = []
        for folder in self._folders():
            record = self._read(self._disk.join(folder, FILE))
            if record is not None:
                records.append((folder, record))
        if not records:
            return None
        folder, record = max(records, key=lambda item: item[1].rev)
        return self._origin("record", folder, record)

    def _from_previous(self) -> Chosen | None:
        previous = []
        for folder in self._folders():
            record = self._read(self._disk.join(folder, PREVIOUS))
            times = dict(self._disk.listing(folder))
            if record is not None:
                previous.append((times.get(PREVIOUS, 0.0), folder, record))
        if not previous:
            return None
        _, folder, record = max(previous, key=lambda item: item[0])
        return self._origin("previous", folder, record)

    def _from_snapshots(self) -> Chosen | None:
        snapshots = [
            (at, folder, name) for folder in self._folders() for name, at in self._snapshots(folder)
        ]
        for _, folder, name in sorted(snapshots, reverse=True):
            record = self._read(self._disk.join(folder, BACKUPS, name))
            if record is not None and record.state:
                return self._origin("snapshot", folder, record)
        return None

    def _chosen(self) -> Chosen | None:
        """The earlier document and where it came from: what another edition of this line keeps,
        then the highest revision among the earlier line's records, then the newest previous copy,
        then the newest snapshot with a state. An OSError is of the first."""
        return (
            self._from_line()
            or self._from_records()
            or self._from_previous()
            or self._from_snapshots()
        )

    def _chosen_now(self) -> Chosen | None:
        """The earlier document when the user looks for it: none while the line's is not read."""
        try:
            return self._chosen()
        except OSError as error:
            self._tell_unread(error)
            return None

    def _earlier_salt(self) -> str | None:
        for folder in [*self._line_copy(), *self._folders()]:
            try:
                data = self._disk.read(self._disk.join(folder, SALT_FILE))
                salt = json.loads(data.decode("utf-8")).get("salt") if data else None
            except (OSError, ValueError, AttributeError):
                continue
            if is_salt(salt):
                return salt
        return None

    def _copy_snapshots(self) -> int:
        found = [
            (at, folder, name) for folder in self._folders() for name, at in self._snapshots(folder)
        ]
        area = self._store.area(self._store.folders.primary)
        copied = 0
        for at, folder, name in sorted(found, reverse=True)[:EARLIER_KEPT]:
            try:
                source = self._disk.join(folder, BACKUPS, name)
                copied += area.adopt(source, "import", at) is not None
            except OSError as error:
                self._host.log(
                    "warning", f"earlier import: a snapshot was not copied: {type(error).__name__}"
                )
        return copied

    def marker(self) -> dict[str, Any] | None:
        try:
            data = self._disk.read(self._disk.join(self._store.folders.primary, MARKER))
            value = json.loads(data.decode("utf-8")) if data else None
        except (OSError, ValueError):
            return None
        if not isinstance(value, dict):
            return None
        at = value.get("updatedAt")
        # A marker may hold a time that was taken for seconds when it already was in milliseconds.
        return {**value, "updatedAt": in_milliseconds(at)} if isinstance(at, int) else value

    def _write_marker(self, value: dict[str, Any]) -> None:
        folder = self._store.folders.primary
        temporary = self._disk.join(folder, f"{MARKER}.{self._host.pid()}.tmp")
        self._disk.make_folder(folder)
        self._disk.write_new(temporary, json.dumps(value).encode())
        self._disk.replace(temporary, self._disk.join(folder, MARKER))

    def run(self) -> bool:
        """The import at the first start: once, before the first read, marked even when nothing was
        found. A failed first write leaves no marker, so the next start tries again. False when
        the line's settings could not be read now, and the import is still to be made."""
        if self.marker() is not None:
            return True
        try:
            chosen = self._chosen()
        except OSError as error:
            self._tell_unread(error)
            return False
        self._bring(chosen)
        return True

    def _bring(self, chosen: Chosen | None) -> None:
        copied: dict[str, Any] = {"document": False, "snapshots": 0, "salt": False}
        origin: dict[str, Any] = {}
        if chosen is not None:
            state, origin = chosen
            document = {k: v for k, v in state.items() if k != PLACE_CONFIG}
            if not self._store.write(sanitize(document)):
                return
            copied["document"] = True
        salt = self._earlier_salt()
        if salt:
            copied["salt"] = self._salt.offer(salt) == salt
        copied["snapshots"] = self._copy_snapshots()
        origin.pop("folder", None)
        self._write_marker({"at": int(self._store.clock() * 1000), **origin, "copied": copied})

    def summary(self) -> dict[str, Any] | None:
        """The earlier document's time and counts, for the Backup screen; None without one."""
        chosen = self._chosen_now()
        if chosen is None:
            return None
        state, origin = chosen

        def count(key: str) -> int:
            value = state.get(key)
            return len(value) if isinstance(value, list) else 0

        return {
            "rev": origin["rev"],
            "updatedAt": origin["updatedAt"],
            "shelves": count("shelves"),
            "smartShelves": count("smartShelves"),
            "profiles": count("profiles"),
        }

    def again(self, unprotected: bool = False) -> dict[str, Any]:
        """Replaces this line's document with the earlier one, keeping this device's own fields and
        the game lists, after the import safety snapshot; `unprotected` goes on without it, once
        the user chose to."""
        chosen = self._chosen_now()
        if chosen is None:
            return {"ok": False, "error": "not_found"}
        failure = self._store.safety_first("import", unprotected)
        if failure:
            return {"ok": False, "error": failure}
        state, _ = chosen
        current = self._store.read()
        kept = {
            name: current[name]
            for name in [*fields_of("deviceLocal"), "pinnedGames", "gameQueue", "gameTags"]
            if name in current
        }
        document = {k: v for k, v in state.items() if k != PLACE_CONFIG and k not in kept}
        if not self._store.write(sanitize({**document, **kept})):
            return {"ok": False, "error": "not_written"}
        return {"ok": True, "state": self._store.read()}
