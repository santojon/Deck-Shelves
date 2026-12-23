"""The place the backend runs in under the plugin loader: the folders the loader gives the plugin,
the folders the 3.4 line kept its files in, the line's shared folder, the plugin's installation and
the loader's logger."""
import os
import sys
from collections.abc import Mapping
from typing import Any

VARIABLE = "DECKY_PLUGIN_SETTINGS_DIR"
DATA_VARIABLE = "DECKY_PLUGIN_RUNTIME_DIR"
# Where the 3.4 line kept its files when the loader named no folder.
FALLBACK = os.path.join("~", ".config", "decky-loader", "settings", "deck-shelves")


class LoaderPlace:
    """What the core's backend asks of its host, answered from the loader's module."""

    def __init__(self, loader: Any, installation: str = "") -> None:
        self._loader = loader
        self._installation = installation

    def _named(self, variable: str) -> str:
        return os.environ.get(variable) or getattr(self._loader, variable, "")

    def settings_folder(self) -> str:
        return self._named(VARIABLE) or os.path.expanduser(FALLBACK)

    def data_folder(self) -> str:
        """The folder the loader keeps for the plugin's data, outside its installation; without
        one the core keeps its points where the 3.4 line did."""
        return self._named(DATA_VARIABLE)

    def installation_folder(self) -> str:
        return self._installation

    def earlier_folders(self) -> list[str]:
        """The 3.4 line wrote straight into these, so the core keeps to a folder of its own inside."""
        return list(dict.fromkeys([self.settings_folder(), os.path.expanduser(FALLBACK)]))

    def shared_folder_allowed(self) -> bool:
        """The store's install and the zip get folders named apart; the shared copy is how either
        finds the settings the other left."""
        return True

    def environment(self) -> Mapping[str, str]:
        return os.environ

    def platform(self) -> str:
        if sys.platform == "darwin":
            return "darwin"
        return "win32" if sys.platform.startswith("win") else "linux"

    def home(self) -> str:
        return os.path.expanduser("~")

    def pid(self) -> int:
        return os.getpid()

    def log(self, level: str, message: str) -> None:
        logger = self._loader.logger
        getattr(logger, level, logger.info)(message)
