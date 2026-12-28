"""The files of the user's the plugin touches: the JSON files and full backups they export and
import, only as a `.json` or `.slvault` path under their home, with no symbolic link on the way,
inside a store folder or the Downloads, Desktop or Documents folder; their images, read for the
decoration cards from those folders and Pictures; the recap's pictures, saved in Pictures; and the
Downloads, Desktop, Documents and Pictures folders and what is under them, as the file picker
lists them, never through a symbolic link nor into a hidden entry."""

import base64
import contextlib
import json
import os
import re
import secrets
import time
from collections.abc import Callable, Iterable
from typing import Any

from ..host import Host, no_link
from .records import MAX_SIZE

USER_FOLDERS = ("Downloads", "Desktop", "Documents")
# Where the image picker opens.
IMAGE_FOLDER = "Pictures"
IMAGE_TYPES = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "bmp": "image/bmp",
}
MAX_IMAGE = 8 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
# A picture's name: no folder, no hidden file, a PNG.
PICTURE_NAME = re.compile(r"[^/\\\x00-\x1f.][^/\\\x00-\x1f]{0,150}\.png")
STALE_EXPORT = 600
# A temporary that young may be another export still writing.
FINISHED_GRACE = 30
# An export's temporary file: the export's name, then a random part, which earlier ones lacked.
EXPORT_TEMPORARY = re.compile(r"(.+\.json)(?:\.[0-9a-f]{8})?\.tmp")
# A folder past this many entries is listed cut, and the answer says so.
MOST_ENTRIES = 500


class TooLarge(OSError):
    """A file over the size its method reads."""


def read_at_most(path: str, limit: int) -> bytes:
    """The file's bytes, opened through no symbolic link; raises TooLarge past `limit`."""
    with open(path, "rb", opener=no_link) as file:
        if os.fstat(file.fileno()).st_size > limit:
            raise TooLarge
        data = file.read(limit + 1)
    if len(data) > limit:
        raise TooLarge
    return data


def _suffixes(extensions: Any) -> tuple[str, ...]:
    if not isinstance(extensions, list):
        return ()
    return tuple(f".{e.lower().lstrip('.')}" for e in extensions if isinstance(e, str) and e)


def _shown(entry: os.DirEntry[str]) -> bool:
    return not entry.name.startswith(".") and not entry.is_symlink()


def _entries(folder: str, folders_only: bool, suffixes: tuple[str, ...]) -> list[tuple[str, bool]]:
    """The paths of the folder's entries with whether each is a folder, hidden ones and symbolic
    links left out."""
    with os.scandir(folder) as found:
        entries = [(e.path, e.is_dir()) for e in found if _shown(e)]
    return [
        (path, is_folder)
        for path, is_folder in entries
        if is_folder or (not folders_only and (not suffixes or path.lower().endswith(suffixes)))
    ]


def _listing(folder: str, parent: str | None, entries: list[tuple[str, bool]]) -> dict[str, Any]:
    """Folders first, then files, each group by name, cut at the most a listing shows."""
    entries.sort(key=lambda entry: (not entry[1], os.path.basename(entry[0]).casefold()))
    return {
        "ok": True,
        "path": folder,
        "parent": parent,
        "entries": [
            {"name": os.path.basename(path), "path": path, "folder": is_folder}
            for path, is_folder in entries[:MOST_ENTRIES]
        ],
        "truncated": len(entries) > MOST_ENTRIES,
    }


def _real(path: str) -> str:
    """The real path, or "" for one no file can have, as one with a null character."""
    try:
        return os.path.realpath(path)
    except ValueError:
        return ""


def _under(path: str, folders: Iterable[str]) -> bool:
    reals = (os.path.realpath(folder) for folder in folders)
    return any(path == real or path.startswith(real + os.sep) for real in reals)


def _new_temporary(destination: str, data: bytes) -> str:
    """Writes the data to a new file beside the destination, under a name no file has yet, and
    returns its path."""
    temporary = f"{destination}.{secrets.token_hex(4)}.tmp"
    with open(temporary, "xb", opener=no_link) as file:
        try:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        except OSError:
            os.remove(temporary)
            raise
    return temporary


def _place(destination: str, data: bytes) -> None:
    """Moves the data into place through a new temporary, which never outlives a failed write."""
    temporary = _new_temporary(destination, data)
    try:
        os.replace(temporary, destination)
    finally:
        with contextlib.suppress(OSError):
            os.remove(temporary)


class UserFiles:
    def __init__(
        self, host: Host, store_folders: list[str], clock: Callable[[], float] = time.time
    ) -> None:
        self._host = host
        self._store_folders = store_folders
        self._clock = clock

    def _home(self) -> str:
        return os.path.realpath(self._host.home())

    def _roots(self) -> list[str]:
        home = self._host.home()
        return [*self._store_folders, *(os.path.join(home, name) for name in USER_FOLDERS)]

    def _image_roots(self) -> list[str]:
        return [*self._roots(), os.path.join(self._host.home(), IMAGE_FOLDER)]

    def _within_home(self, path: Any) -> str:
        if not isinstance(path, str):
            return ""
        path = path.strip().strip('"').strip("'")
        path = path.removeprefix("file://")
        if not path:
            return ""
        expanded = os.path.join(self._home(), path[2:]) if path.startswith("~/") else path
        resolved = _real(expanded)
        if os.path.abspath(expanded) != resolved:
            return ""
        home = self._home()
        return resolved if resolved == home or resolved.startswith(home + os.sep) else ""

    def allowed(self, path: Any, extension: str = ".json") -> str:
        """The resolved path when the user's files may be touched there, else ""."""
        resolved = self._within_home(path)
        ok = resolved.lower().endswith(extension) and _under(resolved, self._roots())
        return resolved if ok else ""

    def export_folders(self) -> list[str]:
        """The folders an export may be written to."""
        return self._roots()

    def _picker_roots(self) -> list[str]:
        home = self._host.home()
        paths = (
            os.path.realpath(os.path.join(home, name)) for name in (*USER_FOLDERS, IMAGE_FOLDER)
        )
        return [path for path in paths if os.path.isdir(path)]

    def _picked(self, path: Any, roots: list[str]) -> str:
        """The real path asked for, or "" for none or one outside the roots."""
        if not isinstance(path, str) or not path.strip():
            return ""
        path = path.strip()
        if path == "~" or path.startswith("~/"):
            path = os.path.join(self._host.home(), path[2:])
        real = os.path.realpath(path)
        return real if _under(real, roots) else ""

    def list_folder(self, path: Any, folders_only: bool, extensions: Any) -> dict[str, Any]:
        """The entries of a folder: its folders, then its files of the
        extensions, each group by name. No path, or one outside the user's folders, answers
        those folders themselves."""
        roots = self._picker_roots()
        try:
            folder = self._picked(path, roots)
            if not folder:
                return _listing("", None, [(root, True) for root in roots])
            entries = _entries(folder, folders_only, _suffixes(extensions))
        # A path no file can have, as one with a null character, is a ValueError.
        except (FileNotFoundError, NotADirectoryError, ValueError):
            return {"ok": False, "error": "not_found"}
        except OSError:
            return {"ok": False, "error": "unreadable"}
        return _listing(folder, "" if folder in roots else os.path.dirname(folder), entries)

    def _stale(self, path: str, finished: str) -> bool:
        try:
            age = self._clock() - os.path.getmtime(path)
        except OSError:
            return False
        return age >= STALE_EXPORT or (age >= FINISHED_GRACE and os.path.exists(finished))

    def sweep_exports(self, destination: str) -> None:
        """Earlier export temporaries in the destination's folder only."""
        folder = os.path.dirname(destination)
        try:
            names = os.listdir(folder)
        except OSError:
            return
        for name in names:
            found = EXPORT_TEMPORARY.fullmatch(name)
            path = os.path.join(folder, name)
            if found and self._stale(path, os.path.join(folder, found[1])):
                with contextlib.suppress(OSError):
                    os.remove(path)

    def write_text(self, destination: str, content: str) -> bool:
        """Writes through a new temporary next to the file, flushed, synced and renamed."""
        try:
            data = content.encode("utf-8")
            os.makedirs(os.path.dirname(destination), exist_ok=True)
            self.sweep_exports(destination)
            _place(destination, data)
            return True
        except (OSError, UnicodeError) as error:
            self._host.log("error", f"export not written: {type(error).__name__}")
            return False

    def write_json(self, path: Any, content: Any) -> bool:
        destination = self.allowed(path)
        if not destination or not isinstance(content, str) or len(content) > MAX_SIZE:
            return False
        try:
            json.loads(content)
            fits = len(content.encode("utf-8")) <= MAX_SIZE
        except ValueError:
            return False
        return fits and self.write_text(destination, content)

    def read_json(self, path: Any) -> dict[str, Any]:
        source = self.allowed(path)
        if not source or not os.path.exists(source):
            return {"ok": False}
        try:
            return {"ok": True, "content": read_at_most(source, MAX_SIZE).decode("utf-8")}
        except (OSError, ValueError) as error:
            self._host.log("error", f"import not read: {type(error).__name__}")
            return {"ok": False}

    def _first(self, names: tuple[str, ...]) -> str:
        """The first of the home's folders there is, else the home, as its real path: a write
        there takes no symbolic link on the way."""
        home = self._host.home()
        for candidate in (*(os.path.join(home, name) for name in names), home):
            if os.path.exists(candidate):
                return os.path.realpath(candidate)
        return home

    def default_folder(self) -> str:
        """Downloads, else Desktop, else the home folder."""
        return self._first(("Downloads", "Desktop"))

    def pictures_folder(self) -> str:
        """Pictures, else the home folder."""
        return self._first((IMAGE_FOLDER,))

    def read_image(self, path: Any) -> dict[str, Any]:
        """An image file of the folders the pickers open as a data address, since the client draws
        no path of the disk."""
        source = self._within_home(path)
        mime = IMAGE_TYPES.get(os.path.splitext(source)[1].lower().lstrip("."))
        if not mime or not _under(source, self._image_roots()) or not os.path.isfile(source):
            return {"ok": False}
        try:
            data = base64.b64encode(read_at_most(source, MAX_IMAGE)).decode("ascii")
        except OSError as error:
            self._host.log("error", f"image not read: {type(error).__name__}")
            return {"ok": False}
        return {"ok": True, "dataUrl": f"data:{mime};base64,{data}"}

    def _free_name(self, folder: str, name: str) -> str:
        """The name, or the first "name (n).png" no file in the folder has."""
        stem = name[: -len(".png")]
        candidate, n = name, 2
        while os.path.lexists(os.path.join(folder, candidate)):
            candidate, n = f"{stem} ({n}).png", n + 1
        return candidate

    def write_picture(self, name: Any, data: Any) -> dict[str, Any]:
        """Saves a PNG given in base64 under the name in Pictures, else the home folder, beside
        any file of the same name; the name it was saved under."""
        if not isinstance(name, str) or not PICTURE_NAME.fullmatch(name):
            return {"ok": False}
        try:
            png = base64.b64decode(data if isinstance(data, str) else "", validate=True)
        except ValueError:
            return {"ok": False}
        if not png.startswith(PNG_SIGNATURE) or len(png) > MAX_IMAGE:
            return {"ok": False}
        folder = self.pictures_folder()
        saved = self._free_name(folder, name)
        destination = os.path.join(folder, saved)
        try:
            _place(destination, png)
        except OSError as error:
            self._host.log("error", f"picture not saved: {type(error).__name__}")
            return {"ok": False}
        return {"ok": True, "name": saved}
