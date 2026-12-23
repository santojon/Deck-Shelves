"""Import, restore and reset: plan in memory against the current state, take the safety snapshot,
then commit every change at once and read it back."""

import json
from typing import Any

from .answers import Refused
from .datasets import Dataset, decode, is_record, key_of, keys_of
from .session import Change, Session, read_back
from .snapshots import read_snapshot, safety
from .text import same

Step = dict[str, Any]


def _rows(text: Any) -> list[dict[str, Any]] | None:
    try:
        raw = json.loads(text if isinstance(text, str) else "")
    except ValueError:
        return None
    return [row for row in raw if is_record(row)] if isinstance(raw, list) else None


def _readable(session: Session, dataset: Dataset, key: str) -> dict[str, Any] | None:
    # A current document that does not read counts as absent: the file's value may take its place.
    found, raw = session.read(key)
    try:
        return decode(dataset, raw) if found else None
    except Refused:
        return None


def _current(session: Session, dataset: Dataset, scope: Any) -> dict[str, Any]:
    keys = keys_of(session.records.sorted_keys(), dataset, scope)
    return {key: _readable(session, dataset, key) for key in keys}


def _written(dataset: Dataset, key: str, value: Any, revision: int, now: int) -> Change:
    record = {"version": dataset.version, "revision": revision, "updatedAt": now, "value": value}
    return {"key": key, "value": record}


def _step(
    session: Session, dataset: Dataset, mode: str, key: str, current: Any, incoming: Any
) -> Step:
    rule = dataset.merge if mode == "merge" else dataset.replace
    value = rule(current["value"] if current else None, incoming["value"])
    if not dataset.validate(value):
        return {"action": "unreadable"}
    if not current:
        return {
            "action": "add",
            "change": _written(dataset, key, value, incoming["revision"], session.now),
        }
    conflict = not same(current["value"], incoming["value"])
    if same(value, current["value"]):
        return {"action": "keep", "conflict": conflict}
    revision = max(current["revision"], incoming["revision"]) + 1
    return {
        "action": "replace",
        "conflict": conflict,
        "change": _written(dataset, key, value, revision, session.now),
    }


def _incoming_step(
    session: Session, dataset: Dataset, mode: str, current: dict[str, Any], row: Any
) -> tuple[str | None, Step]:
    try:
        key = key_of(dataset, row)
        incoming = decode(dataset, row)
    except Refused:
        return None, {"action": "unreadable"}
    return key, _step(session, dataset, mode, key, current.get(key), incoming)


def _plan_dataset(
    session: Session, dataset: Dataset, rows: list[Any], mode: str, scope: Any
) -> list[Step]:
    current = _current(session, dataset, scope)
    steps = [_incoming_step(session, dataset, mode, current, row) for row in rows]
    carried = {key for key, _ in steps}
    removed = [key for key in current if key not in carried] if mode == "replace" else []
    return [step for _, step in steps] + [
        {"action": "remove", "change": {"key": key}} for key in removed
    ]


def _wanted(capture: dict[str, Any], options: dict[str, Any]) -> list[dict[str, Any]]:
    only = options.get("datasets")
    entries = capture["manifest"]["datasets"]
    return [entry for entry in entries if only is None or entry["id"] in only]


def _plan(
    session: Session, capture: dict[str, Any], options: dict[str, Any], mode: str
) -> dict[str, Any]:
    known = {dataset.id: dataset for dataset in session.datasets}
    entries = _wanted(capture, options)
    steps = {}
    for entry in (entry for entry in entries if entry["id"] in known):
        rows = _rows(capture["entries"].get(entry["path"]))
        if rows is None:
            raise Refused("bad-entry", path=entry["path"])
        steps[entry["id"]] = _plan_dataset(
            session, known[entry["id"]], rows, mode, capture["manifest"]["scope"]
        )
    return {"steps": steps, "unknown": [entry for entry in entries if entry["id"] not in known]}


def _count(steps: list[Step], action: str) -> int:
    return sum(step["action"] == action for step in steps)


def _preview_of(steps: list[Step]) -> dict[str, int]:
    counts = {
        name: _count(steps, action)
        for name, action in (
            ("adds", "add"),
            ("replaces", "replace"),
            ("keeps", "keep"),
            ("removes", "remove"),
            ("unreadable", "unreadable"),
        )
    }
    return {**counts, "conflicts": sum(bool(step.get("conflict")) for step in steps)}


def _report_of(plan: dict[str, Any]) -> dict[str, Any]:
    steps = plan["steps"]
    refused = {name: _count(own, "unreadable") for name, own in steps.items()}
    refused.update({entry["id"]: entry["records"] for entry in plan["unknown"]})
    return {
        "restored": {name: sum("change" in step for step in own) for name, own in steps.items()},
        "skipped": {name: _count(own, "keep") for name, own in steps.items()},
        "refused": refused,
    }


def _bring_in(
    session: Session, capture: dict[str, Any], options: dict[str, Any], mode: str, kind: str
) -> dict[str, Any]:
    plan = _plan(session, capture, options, mode)
    safety(session, kind, options.get("withoutRestorePoint"))
    changes = [step["change"] for own in plan["steps"].values() for step in own if "change" in step]
    session.commit(changes)
    read_back(session, changes)
    return _report_of(plan)


def preview_capture(
    session: Session, capture: dict[str, Any], options: dict[str, Any]
) -> dict[str, Any]:
    """What importing a verified capture would do, with the current state untouched."""
    plan = _plan(session, capture, options, options.get("mode", "merge"))
    manifest = capture["manifest"]
    return {
        "createdAt": manifest["createdAt"],
        "product": manifest["product"],
        "datasets": {name: _preview_of(own) for name, own in plan["steps"].items()},
        "unknown": [entry["id"] for entry in plan["unknown"]],
    }


def import_capture(
    session: Session, capture: dict[str, Any], options: dict[str, Any]
) -> dict[str, Any]:
    """Imports a verified capture after a `pre-import` safety snapshot, in one commit."""
    return _bring_in(session, capture, options, options.get("mode", "merge"), "pre-import")


def restore_snapshot(session: Session, snapshot: Any, options: dict[str, Any]) -> dict[str, Any]:
    """Restores a snapshot after a `pre-restore` safety snapshot; history stays unless named."""
    captured = read_snapshot(session, snapshot)
    configuration = [dataset.id for dataset in session.datasets if dataset.section != "history"]
    wanted = {**options, "datasets": options.get("datasets", configuration)}
    return _bring_in(session, captured, wanted, options.get("mode", "replace"), "pre-restore")


def reset_data(session: Session, options: dict[str, Any]) -> int:
    """Removes every document of the datasets, every account's, after a `pre-reset` safety snapshot."""
    only = options.get("datasets")
    keys = session.records.sorted_keys()
    datasets = [dataset for dataset in session.datasets if only is None or dataset.id in only]
    removed = [{"key": key} for dataset in datasets for key in keys_of(keys, dataset)]
    safety(session, "pre-reset", options.get("withoutRestorePoint"))
    session.commit(removed)
    read_back(session, removed)
    return len(removed)
