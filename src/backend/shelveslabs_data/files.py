"""One folder of records, one file per key, each written through a synced temporary file and a
rename. A file holds its key, the SHA-256 of its text and the text, so a damaged one is caught."""

import errno
import hashlib
import io
import json
import os
import re
import secrets
import stat
import time
from contextlib import suppress
from pathlib import Path
from typing import Any

from .answers import Refused
from .text import compact, sha256

KEY = re.compile(r"[A-Za-z0-9._:-]{1,200}")
SUFFIX = ".record"
# Seconds after which a temporary file belongs to a write that was cut, not to one under way.
ABANDONED = 600
# Tells one file written under a key from the next.
Stamp = tuple[int, int]
# The most a record's file holds: what a backup file may unpack to.
RECORD = 64 << 20

# Windows has none of the first three; there a folder cannot be opened to be synced. It has the
# last one, without which a file's bytes are read as text.
NO_LINK = getattr(os, "O_NOFOLLOW", 0)
NO_BLOCK = getattr(os, "O_NONBLOCK", 0)
FOLDER = getattr(os, "O_DIRECTORY", None)
BYTES = getattr(os, "O_BINARY", 0)


def sync_folder(folder: Path) -> None:
    """Makes a rename in the folder last through a power cut, where the system allows it."""
    if FOLDER is None:
        return
    handle = os.open(folder, os.O_RDONLY | FOLDER)
    try:
        os.fsync(handle)
    finally:
        os.close(handle)


def write_atomic(path: Path, data: bytes) -> None:
    """Writes the whole file or leaves the earlier one as it was."""
    temporary = path.with_name(f".{path.name}.{secrets.token_hex(4)}.tmp")
    try:
        with open(temporary, "xb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, path)
    except OSError:
        temporary.unlink(missing_ok=True)
        raise
    sync_folder(path.parent)


def write_new(path: Path, data: bytes) -> None:
    """Writes a file under a name nothing holds yet, whole or not at all."""
    try:
        # The name is taken first, so a file that appears meanwhile is never written over.
        open(path, "xb").close()
    except FileExistsError as error:
        raise Refused("bad-path", path=path.name, reason="exists") from error
    try:
        write_atomic(path, data)
    except OSError:
        path.unlink(missing_ok=True)
        raise


def _is_file(path: Path) -> bool:
    """As `Path.is_file`, but a folder that cannot be searched fails on every Python: 3.14 takes it
    for an empty one."""
    try:
        return stat.S_ISREG(os.stat(path).st_mode)
    except OSError as error:
        if error.errno in (errno.ENOENT, errno.ENOTDIR, errno.ELOOP):
            return False
        raise


def read_limited(path: Path, limit: int) -> bytes:
    """The first `limit + 1` bytes of a regular file, so a longer one shows. A link is not
    followed."""
    if path.is_symlink():
        raise Refused("bad-path", path=path.name, reason="link")
    # A named pipe opened without NO_BLOCK hangs until something writes to it.
    handle = os.open(path, os.O_RDONLY | NO_LINK | NO_BLOCK | BYTES)
    if not stat.S_ISREG(os.fstat(handle).st_mode):
        os.close(handle)
        raise Refused("bad-path", path=path.name, reason="not-a-file")
    with open(handle, "rb") as file:
        return file.read(limit + 1)


def _name(key: str) -> str:
    # Keys differ in case and hold ':', which some file systems fold or refuse.
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:40] + SUFFIX


def _checked(key: Any) -> str:
    if not isinstance(key, str) or not KEY.fullmatch(key):
        raise Refused("invalid-key", key=str(key))
    return key


def _parts(path: Path) -> tuple[str, str, str]:
    """The key, the checksum and the text; empty parts for a file that is not a record."""
    try:
        data = read_limited(path, RECORD)
        if len(data) > RECORD:
            return "", "", ""
        # As text, so line ends another system rewrote still split the parts.
        whole = io.TextIOWrapper(io.BytesIO(data), encoding="utf-8").read()
        key, total, text = whole.split("\n", 2)
    except (Refused, UnicodeDecodeError, ValueError):
        return "", "", ""
    return key, total, text


class Records:
    """The records of one folder."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder

    def read(self, key: Any) -> tuple[bool, Any]:
        """Whether the key is there, and its value."""
        path = self.folder / _name(_checked(key))
        if not _is_file(path):
            return False, None
        stored, total, text = _parts(path)
        if stored != key or sha256(text) != total:
            raise Refused("corrupt", key=key)
        return True, _parsed(text, key)

    def write(self, key: Any, value: Any) -> None:
        key = _checked(key)
        text = compact(value)
        data = f"{key}\n{sha256(text)}\n{text}".encode()
        if len(data) > RECORD:
            # A file past the limit would not read back, and a commit's journal has to.
            raise Refused("too-large", key=key, size=len(data))
        write_atomic(self.folder / _name(key), data)

    def has(self, key: str) -> bool:
        return _is_file(self.folder / _name(_checked(key)))

    def stamp(self, key: str) -> Stamp | None:
        """Which file the key has now; None when there is none."""
        try:
            found = os.stat(self.folder / _name(_checked(key)))
        except OSError:
            return None
        return found.st_ino, found.st_mtime_ns

    def clear_temporary(self) -> None:
        """Removes the temporary files that cut writes left."""
        for path in self.folder.glob(f".*{SUFFIX}.*.tmp"):
            with suppress(OSError):
                if time.time() - path.stat().st_mtime > ABANDONED:
                    path.unlink()

    def sorted_keys(self) -> list[str]:
        """Every key, sorted."""
        return sorted(self.sizes())

    def remove(self, key: Any, lasting: bool = True) -> None:
        """Removes the key; one that is not `lasting` may be back after a power cut."""
        try:
            (self.folder / _name(_checked(key))).unlink()
        except FileNotFoundError:
            return
        if lasting:
            sync_folder(self.folder)

    def sizes(self) -> dict[str, int]:
        """Each key with the bytes of its text."""
        found = {}
        # Listed here: a glob takes a folder it cannot read for an empty one.
        for name in sorted(os.listdir(self.folder)):
            key, _, text = _parts(self.folder / name) if name.endswith(SUFFIX) else ("", "", "")
            if key:
                found[key] = len(text.encode("utf-8"))
        return found


def _parsed(text: str, key: str) -> Any:
    try:
        return json.loads(text)
    except ValueError as error:
        raise Refused("corrupt", key=key) from error
