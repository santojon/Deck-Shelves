"""The two shapes a document's filter trees come in: the earlier line's below version 3, and
conditions from version 3 on."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from .conditions import read_condition, read_filter
from .earlier_trees import read_earlier_flat_filter, read_earlier_group


@dataclass(frozen=True)
class Trees:
    # A child filter, and the tree of a smart shelf, a saved filter and a saved smart filter.
    tree: Callable[[Any], Any]
    # A filter source's filter.
    filter: Callable[[Any], dict[str, Any]]
    smart_shelf_key: str
    saved_filter_key: str
    saved_smart_filter_key: str
    # The earlier line dropped a saved filter without its group; a condition is optional.
    saved_filter_needs_tree: bool


EARLIER_TREES = Trees(
    read_earlier_group, read_earlier_flat_filter, "filterGroup", "group", "filterGroup", True
)
CONDITIONS = Trees(read_condition, read_filter, "condition", "condition", "condition", False)
