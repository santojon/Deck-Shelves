"""Recovery at start: set aside what does not read, then offer the newest snapshot that does. Nothing
is applied: the consumer restores the offer if it wants."""

from typing import Any

from .answers import Refused
from .datasets import Dataset, dataset_of, decode, keys_of
from .session import Session
from .snapshots import read_snapshot, snapshot_index
from .text import canonical

QUARANTINE = "_quarantine:"
KEPT_COPIES = 3
KEPT_FOR = 7 * 24 * 60 * 60 * 1000


def _scan_key(session: Session, dataset: Dataset, key: str, scan: dict[str, Any]) -> None:
    found, raw = session.read(key)
    try:
        written = decode(dataset, raw)["updatedAt"] if found else None
    except Refused:
        written = None
    if written is None:
        scan["bad"].append((key, raw if found else None))
    else:
        scan["written"][dataset.id].append(written)


def _scanned(session: Session, datasets: list[Dataset], keys: list[str]) -> dict[str, Any]:
    scan: dict[str, Any] = {"bad": [], "written": {dataset.id: [] for dataset in datasets}}
    for dataset in datasets:
        for key in keys_of(keys, dataset):
            _scan_key(session, dataset, key, scan)
    return scan


def _copies(keys: list[str]) -> list[dict[str, Any]]:
    copies = []
    for key in keys:
        if key.startswith(QUARANTINE):
            at, _, of = key[len(QUARANTINE) :].partition(":")
            copies.append({"key": key, "at": int(at) if at.isdigit() else 0, "of": of})
    return sorted(copies, key=lambda copy: -copy["at"])


def _fresh(session: Session, copies: list[dict[str, Any]], key: str, raw: Any) -> bool:
    newest = next((copy for copy in copies if copy["of"] == key), None)
    if newest is None:
        return True
    found, value = session.read(newest["key"])
    return not found or canonical(value) != canonical(raw)


def _pruned(copies: list[dict[str, Any]], now: int) -> list[str]:
    # Per dataset, the newest copies inside the window stay; the rest go.
    seen: dict[str, int] = {}
    gone = []
    for copy in copies:
        name = dataset_of(copy["of"])
        seen[name] = seen.get(name, 0) + 1
        if seen[name] > KEPT_COPIES or now - copy["at"] > KEPT_FOR:
            gone.append(copy["key"])
    return gone


def _quarantine(session: Session, scan: dict[str, Any], keys: list[str]) -> int:
    now = session.now
    before = _copies(keys)
    added = [
        {"key": f"{QUARANTINE}{now}:{key}", "at": now, "of": key, "value": raw}
        for key, raw in scan["bad"]
        if _fresh(session, before, key, raw)
    ]
    every = sorted(added + before, key=lambda copy: -copy["at"])
    changes = [{"key": copy["key"], "value": copy["value"]} for copy in added]
    session.commit(changes + [{"key": key} for key in _pruned(every, now)])
    return len(added)


def _newest_whole(session: Session) -> tuple[dict[str, Any], set[str]] | None:
    try:
        index = snapshot_index(session)
    except Refused:
        return None
    for info in index:
        try:
            captured = read_snapshot(session, info["id"])
        except Refused:
            continue
        return info, {entry["id"] for entry in captured["manifest"]["datasets"]}
    return None


def _offer(found: Any, unreadable: list[str], scan: dict[str, Any]) -> dict[str, Any] | None:
    datasets = [name for name in unreadable if found and name in found[1]]
    if not datasets:
        return None
    info = found[0]
    changed = sum(
        at > info["createdAt"] for name in datasets for at in scan["written"].get(name, [])
    )
    return {"snapshot": info, "datasets": datasets, "changedSince": changed}


def recover_at_start(session: Session, only: Any = None) -> dict[str, Any]:
    """Checks the datasets (every registered one when `only` is left out), quarantines what does not
    read and finds a way back."""
    keys = session.records.sorted_keys()
    datasets = [dataset for dataset in session.datasets if only is None or dataset.id in only]
    scan = _scanned(session, datasets, keys)
    unreadable = list(dict.fromkeys(dataset_of(key) for key, _ in scan["bad"]))
    quarantined = _quarantine(session, scan, keys)
    offer = _offer(_newest_whole(session), unreadable, scan) if unreadable else None
    degraded = [name for name in unreadable if not offer or name not in offer["datasets"]]
    report = {"unreadable": unreadable, "quarantined": quarantined, "degraded": degraded}
    return {**report, "offer": offer} if offer else report
