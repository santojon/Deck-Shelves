"""The `data_*` methods over a whole folder: capture, snapshots, import, restore, reset, recovery and
history. Each also takes what the renderer runs with: `product`, the `active` account, `now`, its
`watermark`, the `datasets` it registered (each `id` with its `version`) and the snapshot settings
`minimumGap` and `warnAt`."""

import time
from collections.abc import Callable
from typing import Any

from . import journal
from .answers import Answer, Refused, answer, answering
from .capture import capture
from .datasets import Dataset
from .files import Records
from .history.compact import consolidate, retain
from .history.query import query_range
from .history.remove import merge_history, remove_history
from .history.writer import write_parts
from .session import Session
from .snapshots import read_snapshot, remove_snapshot, snapshot_index, take_snapshot
from .startup import recover_at_start
from .transfer import import_capture, preview_capture, reset_data, restore_snapshot


def _account(value: Any) -> str:
    return "unassigned" if value is None else str(value)


def _now(context: dict[str, Any]) -> int:
    now = context.get("now")
    return int(now) if isinstance(now, (int, float)) else int(time.time() * 1000)


class Operations:
    _datasets: dict[str, Dataset]
    _random: Callable[[int], bytes]

    def _records(self, folder: Any) -> Records:
        raise NotImplementedError

    def _dataset(self, name: Any) -> Dataset:
        if name not in self._datasets:
            raise Refused("unknown-dataset", dataset=str(name))
        return self._datasets[name]

    def _settled(self, folder: Any) -> Records:
        """The folder's records, with a commit left behind settled first."""
        records = self._records(folder)
        return journal.settle(records)[0] if records.has(journal.JOURNAL) else records

    def _declared(self, entry: Any) -> Dataset:
        declared = entry if isinstance(entry, dict) else {"id": entry}
        name, version = declared.get("id"), declared.get("version")
        known = self._datasets.get(name) if isinstance(name, str) else None
        if known is None or known.version != version:
            given = {} if version is None else {"version": version}
            raise Refused("unknown-dataset", dataset=str(name), **given)
        return known

    def _session(self, folder: Any, context: dict[str, Any]) -> Session:
        warn_at = context.get("warnAt")
        return Session(
            records=self._settled(folder),
            datasets=[self._declared(entry) for entry in context.get("datasets") or []],
            product=str(context.get("product", "")),
            active=_account(context.get("active")),
            now=_now(context),
            watermark=int(context.get("watermark") or 0),
            random=self._random,
            minimum_gap=context.get("minimumGap") or 0,
            warn_at=float("inf") if warn_at is None else warn_at,
        )

    @answering
    def data_capture(self, folder: Any = None, options: Any = None, **context: Any) -> Answer:
        return answer(capture=capture(self._session(folder, context), options or {}))

    @answering
    def data_snapshot(
        self,
        folder: Any = None,
        kind: Any = None,
        counts: Any = None,
        partial: Any = False,
        **context: Any,
    ) -> Answer:
        taken = take_snapshot(self._session(folder, context), str(kind), counts, bool(partial))
        return answer(snapshot=taken)

    @answering
    def data_snapshots(self, folder: Any = None, **context: Any) -> Answer:
        return answer(snapshots=snapshot_index(self._session(folder, context)))

    @answering
    def data_snapshot_remove(self, folder: Any = None, id: Any = None, **context: Any) -> Answer:
        remove_snapshot(self._session(folder, context), id)
        return answer()

    @answering
    def data_snapshot_read(self, folder: Any = None, id: Any = None, **context: Any) -> Answer:
        return answer(capture=read_snapshot(self._session(folder, context), str(id)))

    @answering
    def data_import_plan(
        self, folder: Any = None, capture: Any = None, options: Any = None, **context: Any
    ) -> Answer:
        preview = preview_capture(self._session(folder, context), capture, options or {})
        return answer(preview=preview)

    @answering
    def data_import(
        self, folder: Any = None, capture: Any = None, options: Any = None, **context: Any
    ) -> Answer:
        return answer(report=import_capture(self._session(folder, context), capture, options or {}))

    @answering
    def data_restore(
        self, folder: Any = None, id: Any = None, options: Any = None, **context: Any
    ) -> Answer:
        return answer(report=restore_snapshot(self._session(folder, context), id, options or {}))

    @answering
    def data_reset(self, folder: Any = None, options: Any = None, **context: Any) -> Answer:
        return answer(removed=reset_data(self._session(folder, context), options or {}))

    @answering
    def data_recover(self, folder: Any = None, only: Any = None, **context: Any) -> Answer:
        return answer(report=recover_at_start(self._session(folder, context), only))

    @answering
    def data_history_write(
        self,
        folder: Any = None,
        dataset: Any = None,
        account: Any = None,
        parts: Any = None,
        **context: Any,
    ) -> Answer:
        known = self._dataset(dataset)
        write_parts(self._session(folder, context), known, _account(account), parts or [])
        return answer()

    @answering
    def data_history_query(
        self, folder: Any = None, dataset: Any = None, query: Any = None, **context: Any
    ) -> Answer:
        known = self._dataset(dataset)
        return answer(results=query_range(self._session(folder, context), known, query or {}))

    @answering
    def data_history_consolidate(
        self,
        folder: Any = None,
        dataset: Any = None,
        month: Any = None,
        account: Any = None,
        **context: Any,
    ) -> Answer:
        known = self._dataset(dataset)
        return answer(
            changed=consolidate(self._session(folder, context), known, str(month), account)
        )

    @answering
    def data_history_retain(
        self,
        folder: Any = None,
        dataset: Any = None,
        month: Any = None,
        daily: Any = None,
        monthly: Any = None,
        account: Any = None,
        **context: Any,
    ) -> Answer:
        known = self._dataset(dataset)
        session = self._session(folder, context)
        return answer(changed=retain(session, known, int(daily), int(monthly), str(month), account))

    @answering
    def data_history_remove(
        self,
        folder: Any = None,
        dataset: Any = None,
        range: Any = None,
        at: Any = None,
        account: Any = None,
        **context: Any,
    ) -> Answer:
        known = self._dataset(dataset)
        session = self._session(folder, context)
        moment = at if isinstance(at, (int, float)) else session.now
        return answer(changed=remove_history(session, known, range, moment, account))

    @answering
    def data_history_merge(
        self,
        folder: Any = None,
        dataset: Any = None,
        segments: Any = None,
        revive: Any = False,
        **context: Any,
    ) -> Answer:
        known = self._dataset(dataset)
        merge_history(self._session(folder, context), known, segments or [], bool(revive))
        return answer()
