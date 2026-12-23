"""Deck Shelves under the plugin loader: the core's settings methods over the folder the loader
gives the plugin, and the methods only this edition has."""
import asyncio
import functools
import inspect
import os
import sys
from typing import Any

_PLUGIN_DIR = os.path.dirname(os.path.abspath(__file__))
for _p in (_PLUGIN_DIR, os.path.join(_PLUGIN_DIR, "py_modules"), os.path.join(_PLUGIN_DIR, "src", "backend")):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import decky  # noqa: E402

from deck_shelves_backend.methods import SettingsMethods, settings_methods  # noqa: E402
from edition_methods import EditionMethods  # noqa: E402
from loader_place import LoaderPlace  # noqa: E402
from release_download import installed_version  # noqa: E402


@functools.cache
def backend():
    """The core's methods and their store, made at the first call: the place names its folder then."""
    return settings_methods(LoaderPlace(decky, _PLUGIN_DIR))


def _form_of(args: tuple, kwargs: dict[str, Any]) -> str:
    if args:
        return "one positional dictionary" if isinstance(args[0], dict) else "positional values"
    return "keywords" if kwargs else "nothing"


_forms_seen: set[str] = set()


def named(args: tuple, kwargs: dict[str, Any]) -> dict[str, Any]:
    """A call's named arguments. The loader hands them over as one positional dictionary, as
    keywords, or not at all; each form is logged the first time it arrives."""
    form = _form_of(args, kwargs)
    if form not in _forms_seen:
        _forms_seen.add(form)
        decky.logger.info(f"Deck Shelves backend: a call's arguments arrived as {form}")
    first = args[0] if args and isinstance(args[0], dict) else {}
    return {**first, **kwargs}


def _core_method(name: str, takes: tuple[str, ...]):
    """One of the core's methods as the loader calls it; a name the core does not take is dropped."""
    async def method(self, *args: Any, **kwargs: Any) -> Any:
        given = named(args, kwargs)
        methods, _ = backend()
        return await getattr(methods, name)(**{key: given[key] for key in takes if key in given})

    method.__name__ = name
    method.__qualname__ = f"Plugin.{name}"
    return method


class Plugin(EditionMethods):
    plugin_folder = _PLUGIN_DIR

    async def _main(self):
        _, store = backend()
        await asyncio.to_thread(store.start)
        python = sys.version.split()[0]
        version = installed_version(_PLUGIN_DIR) or "of unknown version"
        decky.logger.info(f"Deck Shelves backend {version} loaded on Python {python}; settings in {store.folders.primary}")

    async def _unload(self):
        _, store = backend()
        await asyncio.to_thread(store.unload)
        decky.logger.info("Deck Shelves backend unloaded")

    async def _uninstall(self):
        decky.logger.info("Deck Shelves backend uninstalled")

    async def _migration(self):
        pass


# The core's methods the renderer may call, under the same names. One the core adds stays out of
# the plugin until it is named here.
CORE_METHODS = (
    "core_version", "get_settings", "set_settings", "was_settings_recovered", "reset_settings",
    "keep_account_salt", "list_backups", "create_backup", "create_safety_snapshot",
    "restore_backup", "delete_backup", "clear_backups", "export_backup", "import_backup",
    "export_settings", "data_status", "data_protocol", "data_call", "data_sizes", "data_recovery",
    "export_full_backup", "inspect_full_backup", "import_full_backup", "erase_all_data",
    "write_json_file", "read_json_file", "default_folder", "pictures_folder", "list_folder",
    "save_picture", "read_image", "system_info", "hardware_info", "request",
    "earlier_import_marker", "earlier_settings", "import_earlier_settings",
)

for _name in CORE_METHODS:
    _takes = tuple(inspect.signature(getattr(SettingsMethods, _name)).parameters)[1:]
    setattr(Plugin, _name, _core_method(_name, _takes))
