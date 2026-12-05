"""The `data_*` methods a consumer's backend exposes to its renderer. Each takes named arguments and
answers `{ok: True, ...}` or `{ok: False, code, params}`; none raises."""

import os
import re
import secrets
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

from . import __version__, journal
from .answers import Answer, Refused, answer, answering
from .archive import FILE
from .datasets import Dataset
from .envelope import read_backup, write_backup
from .files import Records, write_atomic
from .operations import Operations

PROTOCOL = 1
NAME = re.compile(r"[A-Za-z0-9._ -]{1,120}\.slvault")


def _inside(path: Path, roots: list[Path]) -> bool:
    return any(path == root or root in path.parents for root in roots)


class DataMethods(Operations):
    """The methods over the folders the consumer's host gives at start; nothing is written outside
    them. A method's `folder` is one of them or a folder inside one.

    `datasets` are the consumer's datasets with the same rules its renderer declares; the
    operations over a whole folder run with them. `random` gives the bytes of snapshot ids.
    """

    def __init__(
        self,
        folders: Iterable[str],
        datasets: Iterable[Dataset] = (),
        random: Callable[[int], bytes] = secrets.token_bytes,
    ) -> None:
        self._roots = [Path(os.path.realpath(folder)) for folder in folders]
        self._datasets = {dataset.id: dataset for dataset in datasets}
        self._random = random

    def _records(self, folder: Any) -> Records:
        path = Path(os.path.realpath(folder)) if isinstance(folder, str) and folder else None
        if path is None or not _inside(path, self._roots):
            raise Refused("no-access", folder=str(folder))
        path.mkdir(parents=True, exist_ok=True)
        return Records(path)

    def _file(self, folder: Any, name: Any) -> Path:
        if not isinstance(name, str) or not NAME.fullmatch(name) or name.startswith("."):
            raise Refused("bad-path", path=str(name))
        return self._records(folder).folder / name

    @answering
    def data_protocol(self, **_: Any) -> Answer:
        return answer(protocol=PROTOCOL, version=__version__)

    @answering
    def data_open(self, folder: Any = None, **_: Any) -> Answer:
        return answer(outcome=journal.recover(self._records(folder)))

    @answering
    def data_read(self, folder: Any = None, key: Any = None, **_: Any) -> Answer:
        found, value = self._records(folder).read(key)
        return answer(value=value) if found else answer()

    @answering
    def data_write(
        self, folder: Any = None, key: Any = None, value: Any = None, **_: Any
    ) -> Answer:
        self._records(folder).write(key, value)
        return answer()

    @answering
    def data_remove(self, folder: Any = None, key: Any = None, **_: Any) -> Answer:
        self._records(folder).remove(key)
        return answer()

    @answering
    def data_list(self, folder: Any = None, **_: Any) -> Answer:
        return answer(keys=list(self._records(folder).sizes()))

    @answering
    def data_measure(self, folder: Any = None, **_: Any) -> Answer:
        return answer(sizes=self._records(folder).sizes())

    @answering
    def data_commit(self, folder: Any = None, changes: Any = None, **_: Any) -> Answer:
        journal.commit(self._records(folder), changes)
        return answer()

    @answering
    def data_export(
        self,
        folder: Any = None,
        name: Any = None,
        capture: Any = None,
        container: Any = None,
        **_: Any,
    ) -> Answer:
        """Writes a capture as a backup file through a synced temporary file and a rename, and
        answers only after the file reads back and verifies."""
        path = self._file(folder, name)
        if not isinstance(capture, dict) or container not in ("archive", "text"):
            raise Refused("invalid-value", reason="capture")
        write_atomic(path, write_backup(capture, container))
        read_backup(path.read_bytes(), [capture["manifest"]["product"]])
        return answer(size=path.stat().st_size)

    @answering
    def data_backup_read(
        self,
        folder: Any = None,
        name: Any = None,
        products: Any = None,
        scope: Any = None,
        maxBytes: Any = FILE,
        **_: Any,
    ) -> Answer:
        """A backup file read within limits and verified, as the capture an import takes."""
        path = self._file(folder, name)
        limit = maxBytes if isinstance(maxBytes, int) and maxBytes > 0 else FILE
        with open(path, "rb") as file:
            data = file.read(limit + 1)
        return answer(capture=read_backup(data, list(products or []), scope, limit))
