"""JSON text as the TypeScript side writes it, and the SHA-256 of text."""

import hashlib
import json
from datetime import UTC, datetime, timedelta
from typing import Any

EPOCH = datetime(1970, 1, 1, tzinfo=UTC)


def _plain(value: Any) -> Any:
    # JSON numbers have one type: a whole float is written as the TypeScript side writes it.
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, dict):
        return {key: _plain(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_plain(item) for item in value]
    return value


def compact(value: Any) -> str:
    """`JSON.stringify` of a value read from JSON: no spaces, keys in their order."""
    return json.dumps(_plain(value), ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def canonical(value: Any) -> str:
    """The canonical form: keys sorted, no spaces."""
    return json.dumps(
        _plain(value), ensure_ascii=False, separators=(",", ":"), sort_keys=True, allow_nan=False
    )


def same(a: Any, b: Any) -> bool:
    return canonical(a) == canonical(b)


def iso_time(milliseconds: int) -> str:
    """A UTC instant as `toISOString` writes it."""
    at = EPOCH + timedelta(milliseconds=milliseconds)
    return at.strftime("%Y-%m-%dT%H:%M:%S.") + f"{at.microsecond // 1000:03d}Z"


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
