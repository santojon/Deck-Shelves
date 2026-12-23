"""One folder of records, one file per key, each written through a synced temporary file and a
rename. A file holds its key, the SHA-256 of its text and the text, so a damaged one is caught."""

import hashlib
import json
import os
import re
import secrets
from pathlib import Path
from typing import Any

from .answers import Refused
from .text import compact, sha256

KEY = re.compile(r"[A-Za-z0-9._:-]{1,200}")
SUFFIX = ".record"

# Windows has neither flag; there a folder cannot be opened to be synced.
NO_LINK = getattr(os, "O_NOFOLLOW", 0)
FOLDER = getattr(os, "O_DIRECTORY", None)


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
        key, total, text = path.read_text(encoding="utf-8").split("\n", 2)
    except (UnicodeDecodeError, ValueError):
        return "", "", ""
    return key, total, text


class Records:
    """The records of one folder."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder

    def read(self, key: Any) -> tuple[bool, Any]:
        """Whether the key is there, and its value."""
        path = self.folder / _name(_checked(key))
        if not path.is_file():
            return False, None
        stored, total, text = _parts(path)
        if stored != key or sha256(text) != total:
            raise Refused("corrupt", key=key)
        return True, _parsed(text, key)

    def write(self, key: Any, value: Any) -> None:
        key = _checked(key)
        text = compact(value)
        data = f"{key}\n{sha256(text)}\n{text}".encode()
        write_atomic(self.folder / _name(key), data)

    def has(self, key: str) -> bool:
        return (self.folder / _name(_checked(key))).is_file()

    def sorted_keys(self) -> list[str]:
        """Every key, sorted."""
        return sorted(self.sizes())

    def remove(self, key: Any) -> None:
        (self.folder / _name(_checked(key))).unlink(missing_ok=True)

    def sizes(self) -> dict[str, int]:
        """Each key with the bytes of its text."""
        found = {}
        for path in sorted(self.folder.glob(f"*{SUFFIX}")):
            key, _, text = _parts(path)
            if key:
                found[key] = len(text.encode("utf-8"))
        return found


def _parsed(text: str, key: str) -> Any:
    try:
        return json.loads(text)
    except ValueError as error:
        raise Refused("corrupt", key=key) from error
