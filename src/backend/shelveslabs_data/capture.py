"""A consistent read of the datasets a full capture takes, as a backup file's manifest and entries."""

from typing import Any

from .answers import Refused
from .datasets import Dataset, is_record, keys_of, place_of
from .session import Session
from .text import canonical, iso_time, sha256


def captured_datasets(datasets: list[Dataset], secrets: Any) -> list[Dataset]:
    """Every essential dataset, and the secret ones named in `secrets`."""
    named = set(secrets or [])
    return [
        dataset
        for dataset in datasets
        if dataset.durability == "essential"
        or (dataset.durability == "secret" and dataset.id in named)
    ]


def _rows(session: Session, dataset: Dataset, keys: list[str]) -> list[dict[str, Any]] | None:
    rows = []
    for key in keys:
        found, raw = session.read(key)
        if not found or not is_record(raw):
            return None
        rows.append({**raw, **place_of(dataset, key)})
    return rows


def _period(dataset: Dataset, rows: list[dict[str, Any]]) -> dict[str, Any]:
    # A history entry's rows are its segments, named by month or year: the first and last are its period.
    ids = sorted(row["id"] for row in rows if "id" in row)
    if dataset.section != "history" or not ids:
        return {}
    return {"period": {"from": ids[0], "to": ids[-1]}}


def _entry(dataset: Dataset, rows: list[dict[str, Any]]) -> tuple[dict[str, Any], str]:
    text = canonical(rows)
    entry = {
        "id": dataset.id,
        "version": dataset.version,
        "path": f"{dataset.section}/{dataset.id}.json",
        "size": len(text.encode("utf-8")),
        "sha256": sha256(text),
        "records": len(rows),
        **_period(dataset, rows),
    }
    return entry, text


def _scope(session: Session, options: dict[str, Any]) -> Any:
    if options.get("all"):
        return "all"
    account = options.get("account")
    return {"account": session.active if account is None else account}


def capture(session: Session, options: dict[str, Any]) -> dict[str, Any]:
    """Reads the datasets under one watermark; one that does not read fails the capture unless
    `partial` names it in the manifest instead."""
    keys = session.records.sorted_keys()
    scope = _scope(session, options)
    parts, missing = [], []
    for dataset in captured_datasets(session.datasets, options.get("secrets")):
        rows = _rows(session, dataset, keys_of(keys, dataset, scope))
        if rows is None:
            missing.append(dataset.id)
        else:
            parts.append(_entry(dataset, rows))
    if missing and not options.get("partial"):
        raise Refused("incomplete", datasets=",".join(missing))
    manifest = {
        "format": "shelveslabs-backup",
        "formatVersion": 1,
        "product": session.product,
        "createdAt": iso_time(session.now),
        "scope": scope,
        "complete": missing or True,
        "watermark": session.watermark,
        "datasets": [entry for entry, _ in parts],
    }
    return {"manifest": manifest, "entries": {entry["path"]: text for entry, text in parts}}
