"""The store folders: the edition's own and the line's shared one, never a file of the earlier
line."""

from dataclasses import dataclass

from ..host import Disk, Host

# The line's own subfolder wherever a folder is also one the earlier line reads, sweeps or prunes.
CORE = "core"
CANONICAL = "deck-shelves"
OVERRIDE = "DECK_SHELVES_SETTINGS_DIR"


@dataclass(frozen=True)
class Folders:
    primary: str
    # None when this edition may not write the shared folder.
    shared: str | None
    # The shared folder by itself, which any edition may read.
    line: str = ""


def canonical_folder(host: Host, disk: Disk) -> str:
    """The earlier line's canonical folder, under the user's data folder."""
    environment = host.environment()
    if environment.get(OVERRIDE):
        return environment[OVERRIDE]
    platform = host.platform()
    if platform == "darwin":
        base = disk.join(host.home(), "Library", "Application Support")
    elif platform == "win32":
        base = environment.get("APPDATA") or disk.join(host.home(), "AppData", "Roaming")
    else:
        base = environment.get("XDG_DATA_HOME") or disk.join(host.home(), ".local", "share")
    return disk.join(base, CANONICAL)


def store_folders(host: Host, disk: Disk) -> Folders:
    canonical = canonical_folder(host, disk)
    own = host.settings_folder()
    earlier = {canonical, *host.earlier_folders()}
    primary = disk.join(own, CORE) if own in earlier else own
    shared = disk.join(canonical, CORE)
    allowed = host.shared_folder_allowed() and shared != primary
    return Folders(primary, shared if allowed else None, shared)
