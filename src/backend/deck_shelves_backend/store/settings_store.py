"""The settings record on disk: the write, the previous copy, the copy in the shared folder, the
reconcile before each read and the recovery from a record that does not read."""

import json
import threading
import time
from collections.abc import Callable
from contextlib import suppress
from typing import Any

from ..host import Disk, Host
from ..sanitizer import fields_of, sanitize
from .folders import Folders, store_folders
from .points import AreaPoints, Points
from .records import (
    FILE,
    MAX_SIZE,
    PREVIOUS,
    Found,
    Origin,
    Record,
    origin_of,
    parse_record,
    record_bytes,
)
from .snapshots import TEMPORARY, SnapshotArea, sweep

# What an action answers when it stopped for lack of its restore point.
NO_RESTORE_POINT = "no_restore_point"
# In the folder while the settings are in use without the import that could not be made.
POSTPONED = "import-postponed"


def _same(a: dict[str, Any], b: dict[str, Any]) -> bool:
    # Serialized with sorted keys: equal dictionaries in Python still tell 1 from true.
    return json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)


def _overtaken(sent: Origin | None, record: Record | None) -> bool:
    """Whether a later save of the same renderer store already wrote the record."""
    kept = record.origin if record else None
    return bool(sent and kept and sent.session == kept.session and sent.order < kept.order)


def _is_filled(value: Any) -> bool:
    return any(map(_is_filled, value.values())) if isinstance(value, dict) else bool(value)


def _holds_content(document: dict[str, Any]) -> bool:
    """Whether anyone made something here: the account shown, or one whose settings are kept."""
    buckets = document.get("accountSettings", {}).get("buckets", {})
    names = [*fields_of("syncList"), "widgetPlaces"]
    return any(_is_filled(own.get(name)) for own in (document, *buckets.values()) for name in names)


class ImportPending(Exception):
    """The settings to import are there and could not be read now."""


class SettingsStore:
    """One edition's settings record, mirrored into the line's shared folder."""

    def __init__(
        self,
        host: Host,
        disk: Disk,
        clock: Callable[[], float] = time.time,
        import_step: Callable[[], bool] | None = None,
        first_record: bool = True,
    ) -> None:
        self._host = host
        self._disk = disk
        self._clock = clock
        self._import_step = import_step
        self._first_record = first_record
        self._lock = threading.RLock()
        self._recovered = False
        self._import_pending = False
        # Whether the last start read the settings back from a copy; kept for the Recovery line.
        self.recovered_at_start = False
        self.folders: Folders = store_folders(host, disk)
        self.points: Points = AreaPoints(self.area(self.folders.primary), self.exists)

    def keep_points_in(self, points: Points) -> None:
        """Takes the restore points through `points` from now on."""
        self.points = points

    def all_folders(self) -> list[str]:
        shared = self.folders.shared
        return [self.folders.primary] + ([shared] if shared else [])

    def area(self, folder: str) -> SnapshotArea:
        return SnapshotArea(self._disk, folder, self._clock)

    def _find(self, path: str) -> Found:
        try:
            data = self._disk.read(path)
        except OSError:
            return Found(path, unreadable=True)
        if data is None:
            return Found(path)
        try:
            return Found(path, parse_record(data), data=data)
        except (ValueError, RecursionError):
            return Found(path, unreadable=True, data=data)

    def _record_in(self, folder: str) -> Found:
        return self._find(self._disk.join(folder, FILE))

    def _put(self, folder: str, data: bytes, name: str = FILE) -> None:
        """Writes a file through a temporary one named for this process, then renames it."""
        self._disk.make_folder(folder)
        temporary = self._disk.join(folder, f"{name}.{self._host.pid()}.tmp")
        try:
            self._disk.write_new(temporary, data)
            self._disk.replace(temporary, self._disk.join(folder, name))
        except OSError:
            self._disk.remove(temporary)
            raise

    def _next_rev(self, current: Found) -> int:
        if current.record is not None:
            return current.record.rev + 1
        # A record that does not read has no revision; the previous copy's keeps the count.
        previous = self._find(self._disk.join(self.folders.primary, PREVIOUS))
        return previous.record.rev + 1 if current.unreadable and previous.record else 1

    def _set_aside(self, current: Found, snapshot: str | None) -> None:
        if current.unreadable:
            if current.data is not None:
                self.area(self.folders.primary).quarantine(current.data)
            return
        if current.record is None or current.data is None:
            return
        self.points.daily(current.data)
        if snapshot is not None:
            try:
                failure = self.points.safety(snapshot, current.data)
            except OSError as error:
                failure = str(error)
            if failure:
                self._host.log("warning", f"settings: the safety snapshot failed: {failure}")
        self._put(self.folders.primary, current.data, PREVIOUS)

    def _mirror(self, record: Record, data: bytes) -> None:
        shared = self.folders.shared
        if shared is None:
            return
        try:
            found = self._record_in(shared)
            if found.record is not None and found.record.rev >= record.rev:
                return
            if found.unreadable and found.data is not None:
                self.area(shared).quarantine(found.data)
            self._put(shared, data)
        except OSError as error:
            self._host.log("warning", f"settings: the shared copy was not written: {error}")

    def _sweep(self) -> None:
        for folder in self.all_folders():
            try:
                sweep(self._disk, folder, self._host.pid(), self._clock)
                self.area(folder).prune_quarantined()
            except OSError as error:
                self._host.log("warning", f"settings: the sweep failed: {error}")

    def write(self, document: Any, snapshot: str | None = None, origin: Any = None) -> bool:
        """Writes the document unless it changes nothing; False when the write failed or a later
        save of the same renderer store already landed."""
        state = sanitize(document)
        sent = origin_of(origin)
        with self._lock:
            current = self._record_in(self.folders.primary)
            if _overtaken(sent, current.record):
                self._host.log("warning", "settings: refused a save older than the record")
                return False
            if current.record is not None and _same(current.record.state, state):
                return True
            # A write without an origin, as a restore or a reset makes, keeps the record's.
            kept = sent or (current.record.origin if current.record else None)
            record = Record(state, self._next_rev(current), int(self._clock() * 1000), kept)
            data = record_bytes(record)
            if len(data) > MAX_SIZE:
                self._host.log("error", "settings: refused a document over 16 MiB")
                return False
            temporary = self._disk.join(self.folders.primary, f"{FILE}.{self._host.pid()}.tmp")
            try:
                self._disk.make_folder(self.folders.primary)
                self._disk.write_new(temporary, data)
                self._set_aside(current, snapshot)
                self._disk.replace(temporary, current.path)
            except OSError as error:
                self._disk.remove(temporary)
                self._host.log("error", f"settings: the write failed: {error}")
                return False
            self._mirror(record, data)
            self._sweep()
            return True

    def _reconcile(self) -> None:
        folders = self.all_folders()
        found = [self._record_in(folder) for folder in folders]
        readable = [copy for copy in found if copy.record is not None]
        if not readable:
            return
        # The highest revision wins; max keeps the first of equals, and the primary is first.
        winner = max(readable, key=lambda copy: copy.record.rev)
        for folder, copy in zip(folders, found, strict=True):
            if copy is winner or (copy.record is not None and copy.record.rev >= winner.record.rev):
                continue
            if copy.unreadable:
                if copy.data is not None:
                    self.area(folder).quarantine(copy.data)
                self._recovered = True
            self._put(folder, winner.data)

    def _recover(self, found: Found) -> dict[str, Any]:
        area = self.area(self.folders.primary)
        self._recovered = True
        self.recovered_at_start = True
        self._host.log("warning", "settings: the record did not read; restored from a copy")
        try:
            if found.data is not None:
                area.quarantine(found.data)
        except OSError as error:
            self._host.log("warning", f"settings: the quarantine failed: {error}")
        previous = self._find(self._disk.join(self.folders.primary, PREVIOUS))
        if previous.record is not None:
            return sanitize(previous.record.state)
        return sanitize(self.points.newest_state() or {})

    def read(self) -> dict[str, Any]:
        """The document after reconciling the folders, recovered when the record does not read."""
        with self._lock:
            try:
                self._reconcile()
            except OSError as error:
                self._host.log("warning", f"settings: the reconcile failed: {error}")
            found = self._record_in(self.folders.primary)
            if found.record is not None:
                return sanitize(found.record.state)
            return self._recover(found) if found.unreadable else sanitize({})

    @property
    def disk(self) -> Disk:
        return self._disk

    def clock(self) -> float:
        return self._clock()

    def pid(self) -> int:
        return self._host.pid()

    def log(self, level: str, message: str) -> None:
        self._host.log(level, message)

    def exists(self, path: str) -> bool:
        try:
            return self._disk.read(path) is not None
        except OSError:
            return False

    def remove(self, path: str) -> bool:
        if not self.exists(path):
            return False
        try:
            self._disk.remove(path)
            return True
        except OSError:
            return False

    def current_bytes(self) -> bytes | None:
        """The record's bytes as they are on disk; None without a readable record."""
        found = self._record_in(self.folders.primary)
        return found.data if found.record is not None else None

    def snapshot_now(self, kind: str) -> str | None:
        """A snapshot of the record as it is, of a user-made kind; nothing without a record.
        Answers why it was not kept, or None."""
        with self._lock:
            return self._keep("the snapshot", lambda points, data: points.take(kind, data))

    def safety_now(self, requested: str) -> str | None:
        """The safety snapshot a risky action asks for, before it; answers as `snapshot_now`."""
        with self._lock:
            return self._keep(
                "the safety snapshot", lambda points, data: points.safety(requested, data)
            )

    def safety_first(self, requested: str, unprotected: bool = False) -> str | None:
        """The safety snapshot before an action that stops without it: `no_restore_point` when it
        was not kept, unless the user chose to go on without it."""
        if unprotected:
            return None
        return NO_RESTORE_POINT if self.safety_now(requested) else None

    def _keep(self, what: str, take: Callable[[Points, bytes], str | None]) -> str | None:
        # Without a record there is nothing a restore point would bring back.
        data = self.current_bytes()
        if data is None:
            return None
        try:
            failure = take(self.points, data)
        except OSError as error:
            self._host.log("warning", f"settings: {what} failed: {error}")
            return "write_failed"
        if failure:
            self._host.log("warning", f"settings: {what} was not kept: {failure}")
        return failure

    def record_sizes(self) -> list[int]:
        """The bytes of the record and its previous copy in every store folder."""
        sizes = []
        for folder in self.all_folders():
            for name in (FILE, PREVIOUS):
                data = self._find(self._disk.join(folder, name)).data
                sizes.append(len(data) if data else 0)
        return sizes

    def _files(self) -> list[str]:
        """Every copy of the settings in the store folders."""
        found = []
        for folder in self.all_folders():
            names = [name for name, _ in self._disk.listing(folder)]
            own = [n for n in names if n in (FILE, PREVIOUS) or TEMPORARY.fullmatch(n)]
            found += [*(self._disk.join(folder, name) for name in own), *self.area(folder).files()]
        return found

    def erase(self) -> int:
        """Removes every copy of the settings in the store folders; answers how many stayed."""
        with self._lock:
            self._forget_postponed()
            for path in self._files():
                with suppress(OSError):
                    self._disk.remove(path)
            return len(self._files())

    def was_recovered(self) -> bool:
        """Whether a read recovered the settings since the last time this was asked."""
        with self._lock:
            recovered, self._recovered = self._recovered, False
            return recovered

    def reset(self) -> dict[str, Any]:
        """Writes the defaults, keeping the fields no reset touches, and returns them."""
        with self._lock:
            current = self.read()
            kept = {name: current[name] for name in fields_of("notExported") if name in current}
            document = sanitize(kept)
            self.write(document)
            return document

    def start(self) -> None:
        """Sweeps leftovers and, on the first start, writes the first record."""
        with self._lock:
            self._sweep()
            self._begin()

    def _is_new(self) -> bool:
        first = self._record_in(self.folders.primary)
        return self._first_record and first.record is None and not first.unreadable

    def _begin(self) -> None:
        """Imports and writes the first record, unless there is one; the import that could not be
        made now is left pending."""
        self._import_pending = False
        is_new = self._is_new()
        if not is_new and not self._is_postponed():
            return
        self._import_pending = not (self._import_step is None or self._import_step())
        if self._import_pending:
            return
        self._forget_postponed()
        if is_new:
            self.write(self.read())

    def _is_postponed(self) -> bool:
        """Whether an import is still due over a record nobody made anything in."""
        if not self.exists(self._disk.join(self.folders.primary, POSTPONED)):
            return False
        document = self.read()
        if not _holds_content(document):
            return True
        self._forget_postponed()
        return False

    def _forget_postponed(self) -> None:
        self.remove(self._disk.join(self.folders.primary, POSTPONED))

    def _postpone(self) -> None:
        self._import_pending = False
        try:
            self._put(self.folders.primary, b"{}", POSTPONED)
        except OSError as error:
            self._host.log("warning", f"settings: the import was not put off: {error}")

    def read_imported(self, without_import: bool = False) -> dict[str, Any]:
        """The document once the import was made, which a pending one is tried again for. With
        `without_import` it goes as it is, and the import is left for a later start."""
        with self._lock:
            if self._import_pending:
                self._begin()
            if self._import_pending:
                if not without_import:
                    raise ImportPending("the settings to import could not be read")
                self._postpone()
            return self.read()

    def unload(self) -> None:
        """Copies the record into the shared folder once more, when the copy there is older."""
        with self._lock:
            found = self._record_in(self.folders.primary)
            if found.record is not None and found.data is not None:
                self._mirror(found.record, found.data)
