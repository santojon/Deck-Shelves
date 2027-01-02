"""The files of a history's records, by what they hold. The data library leaves out of its listing a
file whose key does not read, so a record lost that way shows only here."""

import hashlib
import os
import re
from collections.abc import Callable, Iterable
from collections.abc import Set as AbstractSet
from contextlib import suppress
from typing import Any

from .history import HISTORY

KEPT = {dataset.id: dataset for dataset in HISTORY if dataset.scope == "account"}
RECORD = re.compile(r"[0-9a-f]{40}\.record")
# A record's file, or the one a write of it was cut in.
STORED = re.compile(r"[0-9a-f]{40}\.record|\.[0-9a-f]{40}\.record\.[0-9a-f]+\.tmp")
YEARS = [str(year) for year in range(2000, 2100)]
SPANS = ["", *YEARS, *(f"{year}-{month:02}" for year in YEARS for month in range(1, 13))]

Answer = dict[str, Any]
Call = Callable[..., Answer]
# A dataset and what follows the account in its key.
Place = tuple[str, str]


class Unread(Exception):
    """Something did not read or was not kept: nothing is taken until the next start."""


def well(answer: Answer) -> Answer:
    if not answer["ok"]:
        raise Unread(str(answer.get("code")))
    return answer


def key_of(account: str, place: Place) -> str:
    return ":".join(part for part in (place[0], account, place[1]) if part)


def file_of(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:40] + ".record"


def _place(key: str, account: str) -> Place | None:
    """Where the key is in the account's history; None for any other."""
    dataset, _, rest = key.partition(":")
    owner, _, place = rest.partition(":")
    return (dataset, place) if dataset in KEPT and owner == account else None


def files_of(account: str, datasets: Iterable[str] = KEPT) -> dict[str, Place]:
    """The places an account's records may have, by the name of the file of each: what tells whose
    a file is when its key does not read."""
    places = [(dataset, span) for dataset in datasets for span in SPANS]
    return {file_of(key_of(account, place)): place for place in places}


def _stored(folder: str, kept: AbstractSet[str]) -> list[str]:
    names = (name for name in os.listdir(folder) if STORED.fullmatch(name))
    return [os.path.join(folder, name) for name in names if name not in kept]


def sweep(folder: str, kept: AbstractSet[str]) -> int:
    """Removes every record's file but those kept, and answers how many stayed."""
    for path in _stored(folder, kept):
        with suppress(OSError):
            os.remove(path)
    return len(_stored(folder, kept))


def _parts(folder: str, name: str) -> list[str]:
    try:
        with open(os.path.join(folder, name), encoding="utf-8") as file:
            return file.read().split("\n", 2)
    except (OSError, ValueError):
        return []


def is_whole(folder: str, name: str) -> bool:
    """Whether the file holds a record under its own name."""
    parts = _parts(folder, name)
    if len(parts) != 3 or file_of(parts[0]) != name:
        return False
    return hashlib.sha256(parts[2].encode("utf-8")).hexdigest() == parts[1]


def _is_anothers(folder: str, name: str, account: str) -> bool:
    """Whether a file that does not read still says it is not of this account."""
    key = next(iter(_parts(folder, name)), "")
    return file_of(key) == name and _place(key, account) is None


def holds_any(folder: str, names: Iterable[str], account: str) -> bool:
    """Whether one of the files is there, and is the account's."""
    there = [name for name in names if os.path.exists(os.path.join(folder, name))]
    own = files_of(account) if there else {}
    return any(name in own or _reads_as(folder, name, account) for name in there)


def _reads_as(folder: str, name: str, account: str) -> bool:
    key = next(iter(_parts(folder, name)), "")
    return file_of(key) == name and _place(key, account) is not None


def _lost(folder: str, keys: Iterable[str], account: str) -> set[str]:
    listed = {file_of(key) for key in keys}
    names = [name for name in os.listdir(folder) if RECORD.fullmatch(name) and name not in listed]
    damaged = [name for name in names if not is_whole(folder, name)]
    return {name for name in damaged if not _is_anothers(folder, name, account)}


def _document(call: Call, key: str) -> Answer | None:
    """The stored document; None when it is damaged or of a version this one does not read."""
    answer = call("data_read", key=key)
    if answer.get("code") == "corrupt":
        return None
    stored = well(answer).get("value")
    dataset = KEPT[key.split(":", 1)[0]]
    valid = isinstance(stored, dict) and stored.get("version") == dataset.version
    return stored if valid and dataset.validate(stored.get("value")) else None


def account_documents(
    call: Call, folder: str, account: str
) -> tuple[dict[Place, Answer], set[str]]:
    """The account's stored documents by their place, and the files of those that did not read."""
    keys = well(call("data_list"))["keys"]
    places = {key: place for key in keys if (place := _place(key, account))}
    read = {key: _document(call, key) for key in places}
    found = {places[key]: stored for key, stored in read.items() if stored is not None}
    lost = {file_of(key) for key, stored in read.items() if stored is None}
    return found, lost | _lost(folder, keys, account)
