"""Restore points in the store: taken from a capture of every account, kept deflated, read back
before they count, rotated so the newest automatic ones and every manual one stay."""

import base64
import json
import zlib
from typing import Any

from .answers import Refused
from .archive import UNPACKED
from .capture import capture
from .envelope import content_digest, verify
from .session import Session
from .text import canonical

INDEX = "_snapshot:index"
AUTOMATIC_KEPT = 5


def _key(snapshot: str) -> str:
    return f"_snapshot:{snapshot}"


def snapshot_index(session: Session) -> list[dict[str, Any]]:
    """The snapshots, newest first."""
    found, raw = session.records.read(INDEX)
    listed = raw if found and isinstance(raw, list) else []
    return [info for info in listed if isinstance(info, dict) and isinstance(info.get("id"), str)]


def _is_capture(raw: Any) -> bool:
    return (
        isinstance(raw, dict)
        and isinstance(raw.get("manifest"), dict)
        and isinstance(raw.get("entries"), dict)
    )


def _packed(captured: dict[str, Any]) -> dict[str, str]:
    """The zlib stream of the capture's canonical text, in base64."""
    deflated = zlib.compress(canonical(captured).encode("utf-8"))
    return {"deflated": base64.b64encode(deflated).decode("ascii")}


def _inflated(text: str) -> bytes | None:
    stream = zlib.decompressobj()
    try:
        out = stream.decompress(base64.b64decode(text, validate=True), UNPACKED + 1)
    except (ValueError, zlib.error):
        return None
    return out if stream.eof and len(out) <= UNPACKED else None


def _unpacked(raw: Any) -> Any:
    """What a stored snapshot holds, deflated or not; None when it does not unpack."""
    if not (isinstance(raw, dict) and isinstance(raw.get("deflated"), str)):
        return raw
    data = _inflated(raw["deflated"])
    try:
        return None if data is None else json.loads(data.decode("utf-8"))
    except ValueError:
        return None


def read_snapshot(session: Session, snapshot: str) -> dict[str, Any]:
    """A snapshot's capture, when it reads whole."""
    found, stored = session.records.read(_key(snapshot))
    if not found:
        raise Refused("unknown-snapshot", id=snapshot)
    raw = _unpacked(stored)
    if not _is_capture(raw):
        raise Refused("corrupt", id=snapshot)
    try:
        return verify(raw, [session.product])
    except Refused as refusal:
        raise Refused("corrupt", id=snapshot, code=refusal.code) from refusal


def _too_soon(session: Session, index: list[dict[str, Any]]) -> bool:
    last = next((info for info in index if info.get("kind") == "automatic"), None)
    return last is not None and session.now - last["createdAt"] < session.minimum_gap


def _rotated(index: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    kept, dropped, automatic = [], [], 0
    for info in index:
        keep = info.get("kind") == "manual" or automatic < AUTOMATIC_KEPT
        automatic += info.get("kind") != "manual"
        (kept if keep else dropped).append(info)
    return kept, dropped


def _keep(
    session: Session, kind: str, captured: dict[str, Any], index: list[dict[str, Any]], counts: Any
) -> dict[str, Any]:
    snapshot = session.random(8).hex()
    session.records.write(_key(snapshot), _packed(captured))
    read_snapshot(session, snapshot)
    info = {
        "id": snapshot,
        "kind": kind,
        "createdAt": session.now,
        "watermark": captured["manifest"]["watermark"],
        "size": len(canonical(captured).encode("utf-8")),
        "counts": counts,
        "digest": content_digest(captured),
    }
    kept, dropped = _rotated([info, *index])
    session.commit([{"key": INDEX, "value": kept}, *({"key": _key(old["id"])} for old in dropped)])
    total = sum(item["size"] for item in kept)
    return {"taken": info, **({"warning": {"size": total}} if total > session.warn_at else {})}


def take_snapshot(
    session: Session, kind: str, counts: Any = None, partial: bool = False
) -> dict[str, Any]:
    """Takes a capture of every account as a snapshot. An automatic one is left out when the last
    was taken within the minimum gap or nothing changed."""
    index = snapshot_index(session)
    if kind == "automatic" and _too_soon(session, index):
        return {"skipped": "too-soon"}
    captured = capture(session, {"all": True, "partial": partial})
    if kind == "automatic" and index and index[0].get("digest") == content_digest(captured):
        return {"skipped": "unchanged"}
    return _keep(session, kind, captured, index, counts or {})


def remove_snapshot(session: Session, snapshot: Any) -> None:
    index = snapshot_index(session)
    if not any(info["id"] == snapshot for info in index):
        raise Refused("unknown-snapshot", id=str(snapshot))
    kept = [info for info in index if info["id"] != snapshot]
    session.commit([{"key": INDEX, "value": kept}, {"key": _key(snapshot)}])


def safety(session: Session, kind: str, skip: Any = False) -> None:
    """The safety snapshot before a destructive step, unless the user chose to go on without one."""
    if skip:
        return
    try:
        # What does not read is left out and named in the manifest: the step still has a way back.
        take_snapshot(session, kind, {}, True)
    except Refused as refusal:
        raise Refused("safety-failed", code=refusal.code) from refusal
