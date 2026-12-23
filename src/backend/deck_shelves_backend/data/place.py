"""Whether the data library can keep files: its backend package beside this one, speaking the
protocol this core was written for, and a data folder the place gives outside its installation.

A place gives the folder through an optional `data_folder()`, and may name its installation
through `installation_folder()`."""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

try:
    import shelveslabs_data
except ImportError:
    shelveslabs_data = None

PROTOCOL = 1
# The folder that holds the backend packages, which an edition's installation keeps inside its own.
PACKAGES = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class DataPlace:
    folder: str | None
    # Why the library keeps nothing; "" when it does.
    reason: str = ""


def _inside(folder: Path, root: Path) -> bool:
    return folder == root or root in folder.parents


def _named(host: Any, member: str) -> str:
    found = getattr(host, member, None)
    value = found() if callable(found) else None
    return value if isinstance(value, str) else ""


def _folder_of(host: Any) -> tuple[Path | None, str]:
    folder = _named(host, "data_folder")
    if not folder:
        return None, "no-folder"
    real = Path(os.path.realpath(folder))
    installation = _named(host, "installation_folder")
    roots = [PACKAGES, *([Path(os.path.realpath(installation))] if installation else [])]
    if any(_inside(real, root) for root in roots):
        return None, "inside-installation"
    return real, ""


def data_place(host: Any) -> DataPlace:
    if shelveslabs_data is None:
        return DataPlace(None, "missing")
    if shelveslabs_data.PROTOCOL != PROTOCOL:
        return DataPlace(None, "protocol")
    folder, reason = _folder_of(host)
    return DataPlace(str(folder) if folder else None, reason)
