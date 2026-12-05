"""What an edition tells the backend about the place it runs in, and the disk the store writes
through."""

import os
from collections.abc import Mapping
from typing import Protocol

# Windows has no such flag.
NO_LINK = getattr(os, "O_NOFOLLOW", 0)


def no_link(path: str, flags: int) -> int:
    """An opener for `open` that fails when the path's last part is a symbolic link."""
    return os.open(path, flags | NO_LINK, 0o666)


class Host(Protocol):
    """What an edition tells the backend about the place it runs in."""

    def settings_folder(self) -> str:
        """The edition's own folder for settings."""
        ...

    def earlier_folders(self) -> list[str]:
        """Folders where a copy of the earlier line ran under this edition's place."""
        ...

    def shared_folder_allowed(self) -> bool:
        """Whether this edition may write the line's shared folder."""
        ...

    def environment(self) -> Mapping[str, str]: ...

    def platform(self) -> str:
        """One of linux, darwin and win32."""
        ...

    def home(self) -> str: ...

    def pid(self) -> int: ...

    def log(self, level: str, message: str) -> None: ...


class Disk(Protocol):
    """The file operations the store needs; a write never leaves a half-written file in place."""

    def join(self, folder: str, *names: str) -> str: ...

    def read(self, path: str) -> bytes | None:
        """The file's bytes, None when it does not exist; raises OSError when it cannot be read."""
        ...

    def write_new(self, path: str, data: bytes, private: bool = False) -> None:
        """Writes a file, flushes it and syncs it to disk; a private one only its user reads."""
        ...

    def replace(self, source: str, target: str) -> None:
        """Renames `source` over `target` in one step."""
        ...

    def remove(self, path: str) -> None:
        """Removes a file; a missing file is not an error."""
        ...

    def listing(self, folder: str) -> list[tuple[str, float]]:
        """The names of the files in `folder` with their modification times, or [] without it."""
        ...

    def set_modified(self, path: str, at: float) -> None:
        """Gives a file the modification time `at`, in seconds since the epoch."""
        ...

    def link(self, source: str, target: str) -> bool:
        """Gives a file a second name without copying its bytes; False where it cannot."""
        ...

    def make_folder(self, path: str) -> None: ...


class LocalDisk:
    """The store's disk: plain files, each write synced before it replaces anything."""

    def join(self, folder: str, *names: str) -> str:
        return os.path.join(folder, *names)

    def read(self, path: str) -> bytes | None:
        try:
            with open(path, "rb") as file:
                return file.read()
        except FileNotFoundError:
            return None

    def write_new(self, path: str, data: bytes, private: bool = False) -> None:
        mode = 0o600 if private else 0o666
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | NO_LINK, mode)
        with os.fdopen(descriptor, "wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())

    def replace(self, source: str, target: str) -> None:
        os.replace(source, target)

    def remove(self, path: str) -> None:
        try:
            os.remove(path)
        except FileNotFoundError:
            pass

    def listing(self, folder: str) -> list[tuple[str, float]]:
        try:
            with os.scandir(folder) as entries:
                return [(e.name, e.stat().st_mtime) for e in entries if e.is_file()]
        except FileNotFoundError:
            return []

    def set_modified(self, path: str, at: float) -> None:
        os.utime(path, (at, at))

    def link(self, source: str, target: str) -> bool:
        if os.path.islink(source):
            return False
        try:
            os.link(source, target)
        except OSError:
            return False
        return True

    def make_folder(self, path: str) -> None:
        os.makedirs(path, exist_ok=True)
