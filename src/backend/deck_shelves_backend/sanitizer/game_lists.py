"""The game lists as account fields of the document: entries of the wrong shape left out, each id
once, the tags cleaned and each list within its caps."""

import re
from collections.abc import Callable
from typing import Any

from .table import LIMITS
from .values import WHITESPACE, is_app_id, is_number, read_clock, whole

PREFIX = {"pinnedGames": "pin:", "gameQueue": "queue:", "gameTags": "tags:"}
DEVICE_ID = re.compile(r"[0-9a-f]{16}")


def _read_entry(value: Any, game_list: str) -> dict[str, Any] | None:
    if not isinstance(value, dict) or not is_app_id(value.get("appId")):
        return None
    app_id = whole(value["appId"])
    device_id = value.get("deviceId")
    if value.get("id") != f"{PREFIX[game_list]}{app_id}":
        return None
    if not isinstance(device_id, str) or not DEVICE_ID.fullmatch(device_id):
        return None
    entry: dict[str, Any] = {"id": value["id"], "appId": app_id, "deviceId": device_id}
    clock = read_clock(value.get("updatedAt"))
    if clock is not None:
        entry["updatedAt"] = clock
    return entry


def _first_of_each(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[str] = set()
    unique = []
    for entry in entries:
        if entry["id"] not in seen:
            seen.add(entry["id"])
            unique.append(entry)
    return unique


def clean_tags(tags: list[Any]) -> list[str]:
    """Trimmed, cut, each once without regard to case (the first spelling kept), at most a few."""
    bounds = LIMITS["gameTags"]
    seen: set[str] = set()
    clean: list[str] = []
    for tag in tags:
        if not isinstance(tag, str):
            continue
        text = tag.strip(WHITESPACE)[: bounds["tagLength"]].strip(WHITESPACE)
        if not text or text.lower() in seen:
            continue
        seen.add(text.lower())
        clean.append(text)
        if len(clean) == bounds["perGame"]:
            break
    return clean


def rank_order(entry: dict[str, Any]) -> tuple[Any, str, int]:
    """Lowest rank first, then the device id, then the app id."""
    return (entry["rank"], entry["deviceId"], entry["appId"])


def _read_ranked(value: Any, game_list: str) -> dict[str, Any] | None:
    entry = _read_entry(value, game_list)
    if entry is None or not is_number(value.get("rank")):
        return None
    return {**entry, "rank": value["rank"]}


def ranked_list(game_list: str) -> Callable[[Any, dict[str, Any] | None], Any]:
    """The pinned games or the queue, in rank order and within the list's cap."""

    def read(value: Any, rule: dict[str, Any] | None) -> list[dict[str, Any]] | None:
        if not isinstance(value, list):
            return None
        entries = [e for e in (_read_ranked(item, game_list) for item in value) if e is not None]
        ordered = sorted(_first_of_each(entries), key=rank_order)
        return ordered[: (rule or {}).get("maxItems")]

    return read


def _read_tagged(value: Any) -> dict[str, Any] | None:
    entry = _read_entry(value, "gameTags")
    tags = clean_tags(value["tags"]) if entry and isinstance(value.get("tags"), list) else []
    return {**entry, "tags": tags} if entry and tags else None


def _newest_first(entry: dict[str, Any]) -> tuple[Any, str, int]:
    return (-entry.get("updatedAt", 0), entry["deviceId"], entry["appId"])


def read_tag_list(value: Any, rule: dict[str, Any] | None) -> list[dict[str, Any]] | None:
    """The custom tags: past a cap, the games with the newest stamps keep theirs."""
    if not isinstance(value, list):
        return None
    entries = _first_of_each([e for e in map(_read_tagged, value) if e is not None])
    games_cap = (rule or {}).get("maxItems")
    tags_cap = LIMITS["gameTags"]["total"]
    kept: set[str] = set()
    total = 0
    for entry in sorted(entries, key=_newest_first):
        if len(kept) == games_cap or total + len(entry["tags"]) > tags_cap:
            break
        kept.add(entry["id"])
        total += len(entry["tags"])
    return [entry for entry in entries if entry["id"] in kept]
