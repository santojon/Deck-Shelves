"""The device's salt for account keys, in a record of its own in each store folder, apart from the
document, its copies and its snapshots."""

import json
import re

from ..host import Disk, Host
from .folders import Folders

FILE = "account.json"
_SALT = re.compile(r"^[0-9a-f]{32}$")


def is_salt(value: object) -> bool:
    return isinstance(value, str) and _SALT.match(value) is not None


class AccountSalt:
    """Answers the device's salt: the first valid one found, primary folder first, copied to a
    folder without it and never replaced."""

    def __init__(self, host: Host, disk: Disk, folders: Folders) -> None:
        self._host = host
        self._disk = disk
        self._folders = [folders.primary] + ([folders.shared] if folders.shared else [])

    def _read(self, folder: str) -> str | None:
        try:
            data = self._disk.read(self._disk.join(folder, FILE))
            value = json.loads(data.decode("utf-8")) if data else None
        except (OSError, ValueError):
            return None
        salt = value.get("salt") if isinstance(value, dict) else None
        return salt if is_salt(salt) else None

    def _write(self, folder: str, salt: str) -> bool:
        temporary = self._disk.join(folder, f"{FILE}.{self._host.pid()}.tmp")
        try:
            self._disk.make_folder(folder)
            self._disk.write_new(temporary, json.dumps({"salt": salt}).encode(), private=True)
            self._disk.replace(temporary, self._disk.join(folder, FILE))
            return True
        except OSError as error:
            self._disk.remove(temporary)
            self._host.log("error", f"account salt not kept: {type(error).__name__}")
            return False

    def offer(self, offered: object) -> str | None:
        """The device's salt; the offered one is kept only when no folder has one, and a salt no
        folder could keep is not answered."""
        found = {folder: self._read(folder) for folder in self._folders}
        salt = next((s for s in found.values() if s), None)
        kept = salt is not None
        if salt is None:
            if not is_salt(offered):
                return None
            salt = offered
        for folder, have in found.items():
            if have is None:
                kept = self._write(folder, salt) or kept
        return salt if kept else None
