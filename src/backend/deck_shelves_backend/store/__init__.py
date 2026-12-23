"""The settings file and its backups: atomic writes, mirrored copies and recovery."""

from .records import parse_record
from .settings_store import SettingsStore

__all__ = ["SettingsStore", "parse_record"]
