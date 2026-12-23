"""The backup file: a manifest and one entry per dataset, as a ZIP archive or as one JSON text,
written and read as the TypeScript side does."""

import json
from typing import Any

from .answers import Refused
from .archive import ENTRIES, FILE, bad_path, read_zip, write_zip
from .text import canonical, sha256

MANIFEST = "manifest.json"
ZIP_START = 0x50
TEXT_START = 0x7B


def write_backup(capture: dict[str, Any], container: str) -> bytes:
    """A backup file in the chosen container, `archive` or `text`."""
    if container == "text":
        return canonical(capture).encode("utf-8")
    entries = [(path, text.encode("utf-8")) for path, text in capture["entries"].items()]
    return write_zip([(MANIFEST, canonical(capture["manifest"]).encode("utf-8")), *entries])


def _parsed(text: str | None) -> Any:
    try:
        return None if text is None else json.loads(text)
    except ValueError:
        return None


def _decoded(data: bytes) -> str | None:
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return None


def _from_text(text: str | None) -> dict[str, Any]:
    raw = _parsed(text)
    if not isinstance(raw, dict) or not isinstance(raw.get("entries"), dict):
        raise Refused("bad-entry", path="")
    if len(raw["entries"]) > ENTRIES:
        raise Refused("too-large", entries=len(raw["entries"]))
    refusal = next(filter(None, map(bad_path, raw["entries"])), None)
    if refusal:
        raise refusal
    if not all(isinstance(entry, str) for entry in raw["entries"].values()):
        raise Refused("bad-entry", path="")
    return raw


def _from_files(files: list[tuple[str, bytes]]) -> dict[str, Any]:
    if not files or files[0][0] != MANIFEST:
        raise Refused("bad-entry", path=MANIFEST)
    entries = {}
    for path, data in files[1:]:
        text = _decoded(data)
        if text is None:
            raise Refused("bad-entry", path=path)
        entries[path] = text
    return {"manifest": _parsed(_decoded(files[0][1])), "entries": entries}


def read_container(data: bytes, max_bytes: int = FILE) -> dict[str, Any]:
    """A backup file's capture, read within limits and told apart by its first byte; not verified."""
    if len(data) > max_bytes:
        raise Refused("too-large", size=len(data))
    if data[:1] == bytes([TEXT_START]):
        return _from_text(_decoded(data))
    if data[:1] != bytes([ZIP_START]):
        raise Refused("unknown-format")
    return _from_files(read_zip(data))


def _is_entry(raw: Any) -> bool:
    if not isinstance(raw, dict):
        return False
    texts = all(isinstance(raw.get(name), str) for name in ("id", "path", "sha256"))
    version = raw.get("version")
    return texts and isinstance(version, int) and not isinstance(version, bool)


def _check_format(manifest: Any) -> None:
    if not isinstance(manifest, dict) or manifest.get("format") != "shelveslabs-backup":
        raise Refused("unknown-format")
    version = manifest.get("formatVersion")
    if isinstance(version, (int, float)) and not isinstance(version, bool) and version > 1:
        raise Refused("newer-format", version=version)
    if version != 1 or isinstance(version, bool):
        raise Refused("unknown-format")
    datasets = manifest.get("datasets")
    if not isinstance(datasets, list) or not all(map(_is_entry, datasets)):
        raise Refused("bad-entry", path=MANIFEST)


def _check_origin(manifest: dict[str, Any], products: list[str], scope: Any) -> None:
    if manifest.get("product") not in products:
        raise Refused("wrong-product", product=str(manifest.get("product")))
    if scope is not None and manifest.get("scope") != scope:
        raise Refused("wrong-scope")


def _check_entry(entry: dict[str, Any], text: str | None) -> None:
    if text is None:
        raise Refused("bad-entry", path=entry["path"], reason="missing")
    intact = len(text.encode("utf-8")) == entry.get("size") and sha256(text) == entry["sha256"]
    if not intact:
        raise Refused("checksum", path=entry["path"])


def _check_entries(capture: dict[str, Any]) -> None:
    listed = {entry["path"] for entry in capture["manifest"]["datasets"]}
    unlisted = next((path for path in capture["entries"] if path not in listed), None)
    if unlisted is not None:
        raise Refused("bad-entry", path=unlisted, reason="unlisted")
    for entry in capture["manifest"]["datasets"]:
        _check_entry(entry, capture["entries"].get(entry["path"]))


def verify(capture: dict[str, Any], products: list[str], scope: Any = None) -> dict[str, Any]:
    """The capture when its manifest, origin and every entry check out."""
    _check_format(capture["manifest"])
    _check_origin(capture["manifest"], products, scope)
    _check_entries(capture)
    return capture


def read_backup(
    data: bytes, products: list[str], scope: Any = None, max_bytes: int = FILE
) -> dict[str, Any]:
    """A backup file read within limits and verified: its manifest, origin and every checksum."""
    return verify(read_container(data, max_bytes), products, scope)


def content_digest(capture: dict[str, Any]) -> str:
    """A digest of what a capture holds, the same for two captures of the same data."""
    datasets = capture["manifest"]["datasets"]
    return sha256("\n".join(f"{entry['id']}:{entry['sha256']}" for entry in datasets))
