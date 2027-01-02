"""The one table of defaults, ranges, categories and classes, shared with the renderer."""

import json
from importlib import resources
from typing import Any

TABLE: dict[str, Any] = json.loads(
    resources.files(__package__).joinpath("settings-fields.json").read_text(encoding="utf-8")
)

FIELDS: dict[str, dict[str, Any]] = TABLE["fields"]
SHELF: dict[str, dict[str, Any]] = TABLE["shelf"]
SMART_SHELF: dict[str, dict[str, Any]] = TABLE["smartShelf"]
ALERT: dict[str, dict[str, Any]] = TABLE["alert"]
LOOK: dict[str, dict[str, Any]] = TABLE["look"]
CARD: dict[str, dict[str, Any]] = TABLE["card"]
WIDGET: dict[str, dict[str, Any]] = TABLE["widget"]
WIDGET_ROW: dict[str, dict[str, Any]] = TABLE["widgetRow"]
LIMITS: dict[str, Any] = TABLE["limits"]


def fields_of(field_class: str) -> list[str]:
    """The top-level fields of a class, in table order."""
    return [name for name, rule in FIELDS.items() if field_class in rule.get("classes", [])]
