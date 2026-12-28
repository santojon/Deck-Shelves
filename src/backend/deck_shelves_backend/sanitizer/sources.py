"""Shelf sources. A known kind is rebuilt from its declared fields; a kind this model does not know,
or a known one without the fields it needs, is kept as it is."""

import math
from collections.abc import Callable
from typing import Any

from .sorting import read_reverse, read_sort_keys
from .source_params import read_params
from .table import LIMITS
from .trees import Trees
from .values import is_app_id, read_flag, read_one_of, whole

COMBINES = ["union", "intersection"]
STORE_FLAGS = ("excludeOwned", "excludeOwnedNonSteam", "hideOwnedNonSteamCloud")
# Deeper composites are kept as they are; the resolver bounds the depth it follows.
MAX_DEPTH = 32

KindRead = Callable[[dict[str, Any], Trees, int], dict[str, Any] | None]


def _text(value: Any, minimum: int = 1) -> bool:
    return isinstance(value, str) and len(value) >= minimum


def _with_child_filter(source: dict[str, Any], raw: dict[str, Any], trees: Trees) -> dict[str, Any]:
    child_filter = trees.tree(raw.get("childFilter"))
    if child_filter is not None:
        source["childFilter"] = child_filter
    return source


def _read_store_kind(raw: dict[str, Any], trees: Trees, _depth: int) -> dict[str, Any]:
    source = _with_child_filter({"type": raw["type"]}, raw, trees)
    for name in STORE_FLAGS:
        flag = read_flag(raw.get(name))
        if flag is not None:
            source[name] = flag
    return source


def _is_limit(value: Any) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and value >= 1
    )


def _read_child(value: Any, trees: Trees, depth: int) -> dict[str, Any] | None:
    """A child's own pick inside a composite: its sort, the games it gives at most and, under a
    manual sort, the games placed first."""
    source = read_source(value, trees, depth)
    if source is None or source is value:
        return source
    sort = read_sort_keys(value.get("sort"))
    if sort is not None:
        source["sort"] = sort
    reverse = read_reverse(value.get("sortReverse"))
    if reverse is not None:
        source["sortReverse"] = reverse
    if _is_limit(value.get("limit")):
        source["limit"] = value["limit"]
    placed = value.get("manualOrder")
    if isinstance(placed, list):
        source["manualOrder"] = [whole(item) for item in placed if is_app_id(item)]
    return source


def _read_composite(raw: dict[str, Any], trees: Trees, depth: int) -> dict[str, Any] | None:
    combine = read_one_of(raw.get("combine"), COMBINES)
    if combine is None or depth >= MAX_DEPTH:
        return None
    children = raw.get("sources") if isinstance(raw.get("sources"), list) else []
    read = (_read_child(child, trees, depth + 1) for child in children)
    sources = [source for source in read if source is not None]
    composite = {"type": "composite", "combine": combine, "sources": sources}
    source = _with_child_filter(composite, raw, trees)
    post_filter = trees.tree(raw.get("postFilter"))
    if post_filter is not None:
        source["postFilter"] = post_filter
    return source


def _read_collection(raw: dict[str, Any], trees: Trees, _depth: int) -> dict[str, Any] | None:
    if not _text(raw.get("collectionId"), 0):
        return None
    return _with_child_filter(
        {"type": "collection", "collectionId": raw["collectionId"]}, raw, trees
    )


def _read_tab(raw: dict[str, Any], trees: Trees, _depth: int) -> dict[str, Any] | None:
    if not _text(raw.get("tab")):
        return None
    return _with_child_filter({"type": "tab", "tab": raw["tab"]}, raw, trees)


def _read_builtin(raw: dict[str, Any], _trees: Trees, _depth: int) -> dict[str, Any] | None:
    return {"type": "builtin", "sourceId": raw["sourceId"]} if _text(raw.get("sourceId")) else None


def _read_external(raw: dict[str, Any], _trees: Trees, _depth: int) -> dict[str, Any] | None:
    if not _text(raw.get("sourceId")):
        return None
    source = {"type": "external", "sourceId": raw["sourceId"]}
    params = read_params(raw.get("params"))
    if params is not None:
        source["params"] = params
    return source


def _read_smart(raw: dict[str, Any], _trees: Trees, _depth: int) -> dict[str, Any] | None:
    mode = raw.get("mode")
    if not _text(mode) or len(mode) > LIMITS["idLength"]:
        return None
    return {"type": "smart", "mode": mode}


def _read_filter(raw: dict[str, Any], trees: Trees, _depth: int) -> dict[str, Any]:
    raw_filter = raw.get("filter")
    return {"type": "filter", "filter": trees.filter({} if raw_filter is None else raw_filter)}


KINDS: dict[str, KindRead] = {
    "collection": _read_collection,
    "tab": _read_tab,
    "filter": _read_filter,
    "external": _read_external,
    "builtin": _read_builtin,
    "smart": _read_smart,
    "wishlist": _read_store_kind,
    "store": _read_store_kind,
    "composite": _read_composite,
}


def read_source(value: Any, trees: Trees, depth: int = 0) -> Any:
    """A shelf's source, or a composite's child at `depth`; None when it is not an object."""
    if not isinstance(value, dict):
        return None
    kind = value.get("type")
    read = KINDS.get(kind) if isinstance(kind, str) else None
    source = read(value, trees, depth) if read else None
    return value if source is None else source
