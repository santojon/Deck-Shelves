"""The method set an edition's runner exposes to the renderer."""

import asyncio
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from . import __version__
from .data import DataPlace, data_place
from .earlier_line import EarlierImport
from .host import Host, LocalDisk
from .network import LONGEST_MS, Network
from .store import SettingsStore
from .store.account_salt import AccountSalt
from .store.backups import Backups
from .store.files import UserFiles
from .system import System

# The store search sends seven requests at once.
REQUESTS_AT_ONCE = 8


class SettingsMethods:
    """The settings methods. Each runs off the event loop, so that a slow disk or a large document
    never holds the backend's other calls; requests on threads of their own, so that a slow network
    never holds a settings call."""

    def __init__(
        self,
        store: SettingsStore,
        salt: AccountSalt | None = None,
        files: UserFiles | None = None,
        earlier: EarlierImport | None = None,
        system: System | None = None,
        network: Network | None = None,
        data: DataPlace | None = None,
    ) -> None:
        self._store = store
        self._network = network
        self._requests = ThreadPoolExecutor(REQUESTS_AT_ONCE, thread_name_prefix="request")
        self._system = system
        self._salt = salt
        self._files = files
        self._earlier = earlier
        self._backups = Backups(store, files) if files else None
        self._data = data or DataPlace(None, "no-folder")
        self._full = _full_backups(store, files, self._data)

    async def core_version(self) -> str:
        """The core this backend is, so an edition can check it embeds the bundle's own."""
        return __version__

    async def get_settings(self) -> dict[str, Any]:
        return await asyncio.to_thread(self._store.read)

    async def set_settings(
        self, settings: Any, snapshot: str | None = None, origin: Any = None
    ) -> bool:
        return await asyncio.to_thread(self._store.write, settings, snapshot, origin)

    async def was_settings_recovered(self) -> bool:
        return await asyncio.to_thread(self._store.was_recovered)

    async def reset_settings(self) -> dict[str, Any]:
        return await asyncio.to_thread(self._store.reset)

    async def keep_account_salt(self, salt: Any = "") -> dict[str, str]:
        """The device's salt, kept beside the settings record and never inside it; "" when none."""
        kept = await asyncio.to_thread(self._salt.offer, salt) if self._salt else None
        return {"salt": kept or ""}

    async def list_backups(self) -> dict[str, Any]:
        return await self._backup("listing")

    async def create_backup(self) -> dict[str, Any]:
        return await self._backup("create")

    async def create_safety_snapshot(self, kind: Any = "import") -> dict[str, Any]:
        return await self._backup("create_safety", kind)

    async def restore_backup(
        self, name: Any = "", unprotected: Any = False, history: Any = False
    ) -> dict[str, Any]:
        return await self._backup("restore", name, unprotected is True, history is True)

    async def delete_backup(self, name: Any = "") -> dict[str, Any]:
        return await self._backup("delete", name)

    async def clear_backups(self) -> dict[str, Any]:
        return await self._backup("clear")

    async def export_backup(self, name: Any = "", dest: Any = "") -> bool:
        return bool(await self._backup("export_snapshot", name, dest))

    async def import_backup(self, src_path: Any = "") -> dict[str, Any]:
        return await self._backup("import_snapshot", src_path)

    async def export_settings(self, dest_path: Any = "") -> bool:
        return bool(await self._backup("export_settings", dest_path))

    async def data_status(self) -> dict[str, Any]:
        """Whether the data library keeps the restore points and the full backup, and why not."""
        return {"on": self._full is not None, "reason": self._data.reason}

    async def data_protocol(self) -> dict[str, Any]:
        if self._full is None:
            return {"ok": False, "code": "unavailable", "params": {}}
        return await asyncio.to_thread(self._full.protocol)

    async def data_call(self, method: Any = "", args: Any = None) -> dict[str, Any]:
        """One call of the renderer's history to the data library, over its own datasets."""
        if self._full is None:
            return {"ok": False, "code": "unavailable", "params": {}}
        return await asyncio.to_thread(self._full.forward, method, args)

    async def data_sizes(self) -> dict[str, Any]:
        return await self._data_call("sizes")

    async def data_recovery(self) -> dict[str, Any]:
        return await self._data_call("recovery")

    async def export_full_backup(
        self, dest_path: Any = "", scope: Any = "account", account: Any = "", partial: Any = False
    ) -> dict[str, Any]:
        return await self._data_call("export", dest_path, scope, account, partial is True)

    async def inspect_full_backup(self, path: Any = "") -> dict[str, Any]:
        return await self._data_call("inspect", path)

    async def import_full_backup(
        self, path: Any = "", mode: Any = "merge", unprotected: Any = False
    ) -> dict[str, Any]:
        return await self._data_call("bring_in", path, mode, unprotected is True)

    async def erase_all_data(self) -> dict[str, Any]:
        return await self._data_call("erase")

    async def write_json_file(self, path: Any = "", content: Any = "") -> bool:
        return bool(self._files) and await asyncio.to_thread(self._files.write_json, path, content)

    async def read_json_file(self, path: Any = "") -> dict[str, Any]:
        if not self._files:
            return {"ok": False}
        return await asyncio.to_thread(self._files.read_json, path)

    async def default_folder(self) -> str:
        return self._files.default_folder() if self._files else ""

    async def pictures_folder(self) -> str:
        return self._files.pictures_folder() if self._files else ""

    async def list_folder(
        self, path: Any = "", folders_only: Any = False, extensions: Any = None
    ) -> dict[str, Any]:
        """Asked with no path, answers the user's folders without listing any, so the renderer
        knows the method is there."""
        if not self._files:
            return {"ok": False, "error": "unavailable"}
        return await asyncio.to_thread(
            self._files.list_folder, path, folders_only is True, extensions
        )

    async def save_picture(self, name: Any = "", data: Any = "") -> dict[str, Any]:
        """Asked with nothing to save, answers without writing, so the renderer knows the method
        is there."""
        if not self._files or not name:
            return {"ok": False}
        return await asyncio.to_thread(self._files.write_picture, name, data)

    async def read_image(self, path: Any = "") -> dict[str, Any]:
        if not self._files:
            return {"ok": False}
        return await asyncio.to_thread(self._files.read_image, path)

    async def system_info(self) -> dict[str, Any]:
        if self._system is None:
            return {"supported": False}
        return await asyncio.to_thread(self._system.system_info)

    async def hardware_info(self) -> dict[str, Any]:
        if self._system is None:
            return {"supported": False}
        return await asyncio.to_thread(self._system.hardware_info)

    async def request(
        self,
        address: Any = "",
        method: Any = "GET",
        headers: Any = None,
        body: Any = None,
        timeout_ms: Any = LONGEST_MS,
    ) -> dict[str, Any]:
        """An HTTPS GET to one of the online features' hosts: the answer, or the failure."""
        if self._network is None:
            return {"failure": "offline", "message": "no network"}
        return await asyncio.get_running_loop().run_in_executor(
            self._requests, self._network.request, address, method, headers, body, timeout_ms
        )

    async def earlier_import_marker(self) -> dict[str, Any] | None:
        """When and from which earlier record the settings were imported; None before."""
        return await asyncio.to_thread(self._earlier.marker) if self._earlier else None

    async def earlier_settings(self) -> dict[str, Any] | None:
        return await asyncio.to_thread(self._earlier.summary) if self._earlier else None

    async def import_earlier_settings(self, unprotected: Any = False) -> dict[str, Any]:
        if self._earlier is None:
            return {"ok": False, "error": "not_found"}
        return await asyncio.to_thread(self._earlier.again, unprotected is True)

    async def _data_call(self, action: str, *args: Any) -> Any:
        if self._full is None:
            return {"ok": False, "error": "unavailable"}
        return await asyncio.to_thread(getattr(self._full, action), *args)

    async def _backup(self, action: str, *args: Any) -> Any:
        if self._backups is None:
            return {"ok": False}
        return await asyncio.to_thread(getattr(self._backups, action), *args)


def settings_methods(
    host: Host, *, fixture_build: bool = False
) -> tuple[SettingsMethods, SettingsStore]:
    """The settings methods over the disk, and their store for the runner's start and unload.

    A build on fixture data writes no first record and neither imports the earlier line nor marks
    it as imported, so a later build on the same folders still finds it to import.
    """
    disk = LocalDisk()
    store = SettingsStore(
        host,
        disk,
        import_step=None if fixture_build else lambda: earlier.run(),
        first_record=not fixture_build,
    )
    salt = AccountSalt(host, disk, store.folders)
    earlier = None if fixture_build else EarlierImport(host, disk, store, salt)
    files = UserFiles(host, [*store.all_folders(), host.settings_folder()])
    place = data_place(host)
    methods = SettingsMethods(store, salt, files, earlier, System(host.home()), Network(), place)
    return methods, store


def _full_backups(store: SettingsStore, files: UserFiles | None, place: DataPlace) -> Any:
    """The full backup over the data library, which then keeps the restore points too; None when
    it keeps nothing."""
    if place.folder is None or files is None:
        return None
    from .data.backup import FullBackups
    from .data.keeper import DataKeeper
    from .store.points import KeptPoints

    keeper = DataKeeper(place.folder, store.clock, files.export_folders())
    store.keep_points_in(KeptPoints(store.area(store.folders.primary), store.exists, keeper))
    return FullBackups(store, files, keeper)
