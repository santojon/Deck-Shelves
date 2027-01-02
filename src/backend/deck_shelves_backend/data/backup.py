"""The full backup: one `.slvault` file with the settings and every essential dataset, written to
and read from the user's folders; and "Erase all data"."""

import os
from typing import Any

from ..store.backups import exported
from ..store.files import UserFiles
from ..store.settings_store import SettingsStore
from .keeper import DataKeeper, path_error
from .other_edition import OtherEdition

EXTENSION = ".slvault"

Answer = dict[str, Any]


class FullBackups:
    def __init__(
        self, store: SettingsStore, files: UserFiles, keeper: DataKeeper, other: OtherEdition
    ) -> None:
        self._store = store
        self._files = files
        self._keeper = keeper
        self.other = other
        self._recovery: Answer | None = None

    def protocol(self) -> Answer:
        return self._keeper.call("data_protocol")

    def forward(self, method: Any, args: Any) -> Answer:
        return self.other.forward(method, args) or self._keeper.forward(method, args)

    def _place(self, path: Any) -> tuple[str, str] | None:
        target = self._files.allowed(path, EXTENSION)
        return os.path.split(target) if target else None

    def _settings(self, every_account: bool) -> Any:
        """The record itself for every account; for one, the document without the fields that
        never leave the device, the other accounts' settings among them."""
        data = self._store.current_bytes() if every_account else None
        if data is not None:
            return {"record": data.decode("utf-8")}
        return {"state": exported(self._store.read())}

    def export(self, path: Any, scope: Any, account: Any, partial: bool) -> Answer:
        place = self._place(path)
        if place is None:
            return {"ok": False, "error": "invalid_path"}
        every = scope == "all"
        who = None if every else str(account or "")
        settings = self._settings(every)
        return self._keeper.export(*place, settings, who, partial)

    def _read(self, path: Any) -> Answer:
        place = self._place(path)
        if place is None:
            return {"ok": False, "error": "invalid_path"}
        read = self._keeper.read_backup(*place)
        if read["ok"]:
            return read
        return {"ok": False, "error": path_error(read) or read.get("code", "unreadable")}

    def inspect(self, path: Any) -> Answer:
        read = self._read(path)
        return self._keeper.preview(read["capture"]) if read["ok"] else read

    def bring_in(self, path: Any, mode: Any, unprotected: bool) -> Answer:
        """Takes the import's restore point, brings in every dataset but the settings, and answers
        the settings for the renderer to merge as an import does."""
        read = self._read(path)
        if not read["ok"]:
            return read
        failure = self._store.safety_first("import", unprotected)
        if failure:
            return {"ok": False, "error": failure}
        capture = read["capture"]
        brought = self._keeper.bring_in(capture, "replace" if mode == "replace" else "merge")
        if not brought["ok"]:
            return {"ok": False, "error": brought.get("code", "write_failed")}
        preview = self._keeper.preview(capture)
        return {"ok": True, "state": preview["settings"], "report": brought["report"]}

    def sizes(self) -> Answer:
        groups = self._keeper.sizes()
        records = sum(self._store.record_sizes())
        # The library's group already holds its points; the area's are counted beside it.
        snapshots = groups.pop("snapshots", 0) + self._store.points.area_size()
        groups.pop("ds.settings", None)
        return {"ok": True, "settings": records, "snapshots": snapshots, "datasets": groups}

    def recovery(self) -> Answer:
        """What the start found: the settings read back from a copy, the copies set aside, and
        what the library recovered; asked of the library once."""
        if self._recovery is None:
            self._recovery = self._keeper.recover()
        return {"settings": self._store.recovered_at_start, "data": self._recovery}

    def erase(self) -> Answer:
        """Nothing goes unless the library's documents do, with the note that none comes back.
        `left` is how many files stayed after that."""
        erased = self._keeper.erase(self.other.closing())
        if not erased["ok"]:
            return {"ok": False, "error": "write_failed"}
        return {"ok": True, "left": erased["left"] + self._store.erase()}
