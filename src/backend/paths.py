"""Where the Steam client is installed: the usual folders of each system and, on Windows, the
registry. Only the standard library."""
import os
import sys
from typing import List


def _steam_install_candidates() -> List[str]:
    """Candidate Steam install roots ordered by platform priority.

    Each platform contributes the paths that exist in the wild — the
    callers append the file-specific suffix (`config/htmlcache/Default/Cookies`,
    `userdata`, etc.) and pick the first one that resolves. Adding
    support for a new OS is a one-liner here; nothing else in this file
    needs platform-conditional logic for path discovery.

    Linux roots cover native Steam (`~/.local/share/Steam`,
    `~/.steam/steam`) and the Flatpak sandbox layout (default on
    Bazzite / ChimeraOS); both Flatpak variants are listed because the
    flatpak version determines which path is populated.

    Windows roots cover the standard installer paths under Program
    Files and an `APPDATA`-based fallback for portable installs. The
    cookie file lives under `config/htmlcache/Default/Cookies` on
    Windows too, so the same suffix appended by callers applies.

    macOS root is the standard Application Support directory; the
    htmlcache subtree is laid out identically to Linux.
    """
    candidates: List[str] = []
    if sys.platform.startswith("linux"):
        candidates += [
            os.path.expanduser("~/.local/share/Steam"),
            os.path.expanduser("~/.steam/steam"),
            os.path.expanduser("~/.var/app/com.valvesoftware.Steam/.local/share/Steam"),
            os.path.expanduser("~/.var/app/com.valvesoftware.Steam/data/Steam"),
        ]
    elif sys.platform == "win32":
        # The registry install dir catches a non-default drive the ProgramFiles guesses would miss.
        candidates += _windows_registry_steam_roots()
        for env in ("ProgramFiles(x86)", "ProgramFiles", "ProgramW6432"):
            base = os.environ.get(env)
            if base:
                candidates.append(os.path.join(base, "Steam"))
        appdata = os.environ.get("LOCALAPPDATA") or os.environ.get("APPDATA")
        if appdata:
            candidates.append(os.path.join(appdata, "Steam"))
    elif sys.platform == "darwin":
        candidates.append(os.path.expanduser("~/Library/Application Support/Steam"))
    candidates.append(os.path.expanduser("~/.local/share/Steam"))
    seen: set = set()
    out: List[str] = []
    for c in candidates:
        if c and c not in seen:
            seen.add(c)
            out.append(c)
    return out


def _windows_registry_steam_roots() -> List[str]:
    """Steam install roots from the Windows registry (empty on other OSes)."""
    if sys.platform != "win32":
        return []
    roots: List[str] = []
    try:
        import winreg
        for hive, sub, val in (
            (winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam", "SteamPath"),
            (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath"),
        ):
            try:
                with winreg.OpenKey(hive, sub) as k:
                    p = winreg.QueryValueEx(k, val)[0]
                    if p:
                        roots.append(os.path.normpath(p))
            except OSError:
                pass
    except Exception:
        pass
    return roots

