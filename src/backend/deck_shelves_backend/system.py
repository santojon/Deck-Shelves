"""What the Diagnostics section shows of the machine: the operating system and the hardware.

Every reading fails soft: a field it cannot read is None and neither call raises. Linux reads the
release file, /proc and sysfs; Windows and macOS fall back to the platform module.
"""

import os
import platform
import shutil
import string
from collections.abc import Callable
from typing import Any

DECK_MODELS = {"jupiter": "Steam Deck (LCD)", "galileo": "Steam Deck (OLED)"}
MEMORY_BLOCKS = "/sys/devices/system/memory"


def _read_file(path: str) -> str | None:
    try:
        with open(path, encoding="utf-8", errors="ignore") as file:
            return file.read().strip() or None
    except OSError:
        return None


def _list_folder(path: str) -> list[str]:
    try:
        return os.listdir(path)
    except OSError:
        return []


class System:
    """The readings, over the machine's files and the home folder an edition gives."""

    def __init__(
        self,
        home: str,
        read: Callable[[str], str | None] = _read_file,
        system: Callable[[], str] = platform.system,
        listing: Callable[[str], list[str]] = _list_folder,
    ) -> None:
        self._home = home
        self._read = read
        self._system = system
        self._list = listing

    def _release(self) -> dict[str, str]:
        out: dict[str, str] = {}
        for line in (self._read("/etc/os-release") or "").splitlines():
            key, sep, value = line.partition("=")
            if sep:
                out[key.strip()] = value.strip().strip('"').strip("'")
        return out

    def system_info(self) -> dict[str, Any]:
        system = self._system()
        distro: str | None = None
        version: str | None = None
        steamos = False
        try:
            if system == "Linux":
                release = self._release()
                distro = (release.get("ID") or "").lower() or None
                steamos = distro == "steamos" or "steamos" in (release.get("ID_LIKE") or "").lower()
                version = release.get("VERSION_ID") or platform.release() or None
            elif system == "Windows":
                version = platform.win32_ver()[0] or platform.release() or None
            elif system == "Darwin":
                version = platform.mac_ver()[0] or platform.release() or None
            else:
                version = platform.release() or None
        except (OSError, ValueError):
            version = None
        names = {"Darwin": "macOS", "Windows": "Windows", "Linux": "Linux"}
        name = "SteamOS" if steamos else names.get(system, system or "Unknown")
        return {
            "name": name,
            "version": version,
            "machine": platform.machine() or None,
            "distroId": distro,
            "isSteamOS": steamos,
            "supported": True,
        }

    def _dmi(self, field: str) -> str | None:
        return self._read("/sys/devices/virtual/dmi/id/" + field)

    def _model(self) -> str | None:
        # Without the hardware table there is no model; the computer's name never stands in.
        product = self._dmi("product_name")
        if not product:
            return None
        vendor = self._dmi("sys_vendor") or ""
        known = DECK_MODELS.get(product.strip().lower())
        return known if known and "valve" in vendor.lower() else product

    def _cpu(self) -> str | None:
        # The platform module rarely names the processor on Linux, so /proc comes first.
        for line in (self._read("/proc/cpuinfo") or "").splitlines():
            if line.lower().startswith("model name"):
                return line.split(":", 1)[1].strip() or None
        return platform.processor() or None

    def _memory(self) -> int | None:
        for line in (self._read("/proc/meminfo") or "").splitlines():
            if line.startswith("MemTotal:"):
                try:
                    return int(line.split()[1]) * 1024
                except (IndexError, ValueError):
                    return None
        try:
            return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
        except (ValueError, OSError, AttributeError):
            return _windows_memory()

    def _online_memory(self) -> int | None:
        try:
            block = int(self._read(f"{MEMORY_BLOCKS}/block_size_bytes") or "", 16)
        except ValueError:
            return None
        names = (n for n in self._list(MEMORY_BLOCKS) if n.startswith("memory"))
        online = sum(1 for n in names if self._read(f"{MEMORY_BLOCKS}/{n}/online") == "1")
        return block * online or None

    def _gpu_memory(self) -> int | None:
        for card in ("card0", "card1"):
            found = self._read(f"/sys/class/drm/{card}/device/mem_info_vram_total")
            if found and found.isdigit():
                return int(found)
        return None

    def _memory_split(self) -> dict[str, int | None]:
        # On a Deck the firmware sets part of the memory aside for the GPU, which the system's
        # total leaves out: the memory installed is what is online plus that part.
        model = self._dmi("product_name") or ""
        online = self._online_memory()
        gpu = self._gpu_memory() if model.strip().lower() in DECK_MODELS else None
        if not (online and gpu):
            return {"memInstalledBytes": None, "memGpuBytes": None}
        return {"memInstalledBytes": online + gpu, "memGpuBytes": gpu}

    def _gpu(self) -> str | None:
        for card in ("card0", "card1"):
            label = self._read(f"/sys/class/drm/{card}/device/label")
            if label:
                return label
        return None

    def _disks(self) -> list[dict[str, Any]]:
        try:
            home_device = os.stat(self._home).st_dev
        except OSError:
            home_device = None
        seen = {home_device} - {None}
        system = self._system()
        if system == "Windows":
            return _windows_disks(self._home)
        roots = ["/Volumes"] if system == "Darwin" else _mount_folders(("/run/media", "/media"))
        out: list[dict[str, Any]] = []
        for path, label in _entries(roots):
            found = _disk(path, label, seen)
            if found:
                out.append(found)
        return out

    def hardware_info(self) -> dict[str, Any]:
        try:
            usage = shutil.disk_usage(self._home)
            total, free = usage.total, usage.free
        except OSError:
            total, free = None, None
        try:
            disks = self._disks()
        except (OSError, ValueError, AttributeError):
            disks = []
        return {
            "model": self._model(),
            "product": self._dmi("product_name"),
            "vendor": self._dmi("sys_vendor"),
            "board": self._dmi("board_name"),
            "cpu": self._cpu(),
            "cpuCores": os.cpu_count(),
            "arch": platform.machine() or None,
            "memTotalBytes": self._memory(),
            **self._memory_split(),
            "gpu": self._gpu(),
            "diskTotalBytes": total,
            "diskFreeBytes": free,
            "externalDisks": disks,
            "supported": True,
        }


def _mount_folders(roots: tuple[str, ...]) -> list[str]:
    # Removable drives mount under a folder per user below these roots.
    out: list[str] = []
    for root in roots:
        try:
            out.extend(e.path for e in os.scandir(root) if e.is_dir())
        except OSError:
            continue
    return out


def _entries(folders: list[str]) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for folder in folders:
        try:
            out.extend((e.path, e.name) for e in os.scandir(folder) if e.is_dir())
        except OSError:
            continue
    return out


def _disk(path: str, label: str, seen: set[int]) -> dict[str, Any] | None:
    try:
        device = os.stat(path).st_dev
        if device in seen:
            return None
        seen.add(device)
        usage = shutil.disk_usage(path)
    except OSError:
        return None
    return {"label": label, "totalBytes": usage.total, "freeBytes": usage.free}


def _windows_memory() -> int | None:
    try:
        import ctypes

        class Status(ctypes.Structure):
            _fields_ = [
                ("dwLength", ctypes.c_ulong),
                ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong),
                ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong),
                ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong),
                ("ullAvailVirtual", ctypes.c_ulonglong),
                ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
            ]

        status = Status()
        status.dwLength = ctypes.sizeof(Status)
        kernel = ctypes.windll.kernel32  # type: ignore[attr-defined]
        return (
            int(status.ullTotalPhys) if kernel.GlobalMemoryStatusEx(ctypes.byref(status)) else None
        )
    except (ImportError, OSError, AttributeError):
        return None


def _windows_disks(home: str) -> list[dict[str, Any]]:
    try:
        import ctypes

        kernel = ctypes.windll.kernel32  # type: ignore[attr-defined]
        drives = kernel.GetLogicalDrives()
    except (ImportError, OSError, AttributeError):
        return []
    home_drive = os.path.splitdrive(home)[0].upper()
    out: list[dict[str, Any]] = []
    for i, letter in enumerate(string.ascii_uppercase):
        drive = f"{letter}:\\"
        if not (drives >> i) & 1 or drive.rstrip("\\").upper() == home_drive:
            continue
        # Removable and fixed drives only: no network share, optical drive or unknown kind.
        if kernel.GetDriveTypeW(drive) not in (2, 3):
            continue
        label = ctypes.create_unicode_buffer(261)
        kernel.GetVolumeInformationW(drive, label, 260, None, None, None, None, 0)
        try:
            usage = shutil.disk_usage(drive)
        except OSError:
            continue
        out.append(
            {"label": label.value or drive, "totalBytes": usage.total, "freeBytes": usage.free}
        )
    return out
