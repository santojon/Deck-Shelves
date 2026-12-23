"""The datasets the core keeps with the data library, as its renderer declares them."""

from typing import Any

from shelveslabs_data import Dataset

from .history import HISTORY

# The settings as a restore point or a backup carries them: the record's bytes, or the document
# alone in a backup of one account.
SETTINGS = "ds.settings"


def _settings(value: Any) -> bool:
    if not isinstance(value, dict):
        return False
    return isinstance(value.get("record"), str) or isinstance(value.get("state"), dict)


# Kept: the record has its own file, so the library never merges or replaces it on its own.
def _kept(stored: Any, _: Any) -> Any:
    return stored


DATASETS = (
    Dataset(SETTINGS, 1, "device", "essential", validate=_settings, merge=_kept, replace=_kept),
    *HISTORY,
)
