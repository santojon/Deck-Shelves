"""The one-time import of the Deck Shelves 3.4.x data (dated 2026-11). It only reads the earlier
line's files; the folder goes as a whole when the earlier line is no longer read."""

from .importer import EarlierImport

__all__ = ["EarlierImport"]
