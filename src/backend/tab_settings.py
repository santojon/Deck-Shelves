"""The tab plugin's saved settings, read for the tab import: the live file and the backups beside
it, listed and read as text. Nothing in that folder is ever written, moved or removed."""
import os
import stat
from typing import Any, Dict, List, Mapping, Optional

LIVE = "settings.json"
MAX_BYTES = 8 * 1024 * 1024


def settings_folder(environ: Mapping[str, str] = os.environ) -> str:
    home = environ.get("DECKY_HOME") or os.path.expanduser("~/homebrew")
    return os.path.join(home, "settings", "TabMaster")


def _regular(path: str) -> Optional[os.stat_result]:
    """The file's status when it is a regular file reached without a link."""
    try:
        status = os.lstat(path)
    except OSError:
        return None
    return status if stat.S_ISREG(status.st_mode) else None


def _entry(folder: str, name: str) -> Optional[Dict[str, Any]]:
    status = _regular(os.path.join(folder, name))
    if status is None:
        return None
    return {"name": name, "modified": status.st_mtime, "live": name == LIVE}


def settings_files(folder: str) -> List[Dict[str, Any]]:
    """The live file first, then the other JSON files beside it, newest first."""
    try:
        names = os.listdir(folder)
    except OSError:
        return []
    found = [_entry(folder, name) for name in names if name.lower().endswith(".json")]
    files = [entry for entry in found if entry is not None]
    backups = sorted((f for f in files if not f["live"]), key=lambda f: f["modified"], reverse=True)
    return [f for f in files if f["live"]] + backups


def _chosen(files: List[Dict[str, Any]], name: Any) -> Optional[Dict[str, Any]]:
    if name:
        return next((f for f in files if f["name"] == name), None)
    return files[0] if files else None


def _text(path: str) -> Dict[str, Any]:
    # No link is followed, so a link put where the file was is never read.
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    try:
        descriptor = os.open(path, flags)
        with os.fdopen(descriptor, "rb") as file:
            data = file.read(MAX_BYTES + 1)
    except OSError:
        return {"ok": False, "error": "unreadable"}
    if len(data) > MAX_BYTES:
        return {"ok": False, "error": "too_large"}
    try:
        return {"ok": True, "text": data.decode("utf-8")}
    except UnicodeDecodeError:
        return {"ok": False, "error": "unreadable"}


def read_settings(name: Any = "", folder: Optional[str] = None) -> Dict[str, Any]:
    """The list of files, and the text of the one named: else the live file, else the newest
    backup. A name off the list is refused."""
    where = folder or settings_folder()
    files = settings_files(where)
    chosen = _chosen(files, name if isinstance(name, str) else "")
    if chosen is None:
        error = "not_listed" if name else "file_not_found"
        return {"ok": False, "error": error, "files": files}
    read = _text(os.path.join(where, chosen["name"]))
    return {**read, "files": files, "name": chosen["name"], "modified": chosen["modified"]}
