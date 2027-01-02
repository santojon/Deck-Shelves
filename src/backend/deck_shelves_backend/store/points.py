"""Where restore points go: the data library's points in the data folder when it can keep them,
else the 3.4.2-form area beside the record. Either way the list also shows what that area holds:
the snapshots imported from a file or from the earlier line, and older ones."""

from typing import Any, Protocol

from .snapshots import SAFETY, SnapshotArea, is_snapshot_name, summary_of

Restorable = tuple[dict[str, Any] | None, str | None]


class Points(Protocol):
    def daily(self, data: bytes) -> None: ...

    def take(self, kind: str, data: bytes) -> str | None:
        """Takes a user-made point; answers why it was not kept, or None."""
        ...

    def safety(self, requested: str, data: bytes) -> str | None:
        """The point a risky action asks for by its fixed kind; answers as `take`."""
        ...

    def entries(self) -> list[dict[str, Any]]: ...

    def restorable(self, name: str) -> Restorable: ...

    def remove(self, name: str) -> bool: ...

    def remove_all(self) -> int: ...

    def restore_history(self, name: str) -> str | None:
        """Puts back the history a point holds; answers why it could not, or None."""
        ...

    def newest_state(self) -> dict[str, Any] | None: ...

    def area_size(self) -> int:
        """The bytes of the points in the 3.4.2-form area alone."""
        ...


class AreaPoints:
    """Every point in the 3.4.2-form area."""

    def __init__(self, area: SnapshotArea, exists: Any) -> None:
        self.area = area
        self._exists = exists

    def daily(self, data: bytes) -> None:
        self.area.take_daily(data)

    def take(self, kind: str, data: bytes) -> str | None:
        return None if self.area.reads_back(self.area.take(data, kind), data) else "unreadable"

    def safety(self, requested: str, data: bytes) -> str | None:
        path = self.area.take_safety(requested, data)
        return None if path is None or self.area.reads_back(path, data) else "unreadable"

    def entries(self) -> list[dict[str, Any]]:
        return self.area.entries()

    def restorable(self, name: str) -> Restorable:
        if not is_snapshot_name(name):
            return None, "invalid_name"
        if not self._exists(self.area.path(name)):
            return None, "not_found"
        state = self.area.state_of(name)
        return (state, None) if state is not None else (None, "invalid_backup")

    def restore_history(self, name: str) -> str | None:
        # The area's points hold the record alone.
        return None

    def remove(self, name: str) -> bool:
        if not is_snapshot_name(name) or not self._exists(self.area.path(name)):
            return False
        self.area.remove(name)
        return True

    def remove_all(self) -> int:
        return self.area.remove_all()

    def newest_state(self) -> dict[str, Any] | None:
        return self.area.newest_state()

    def area_size(self) -> int:
        return sum(entry["size"] for entry in self.area.entries())


class KeptPoints(AreaPoints):
    """New points through the data library; the area's own files stay listed beside them."""

    def __init__(self, area: SnapshotArea, exists: Any, keeper: Any) -> None:
        super().__init__(area, exists)
        self.keeper = keeper

    def _kept(self, kind: str | None, data: bytes) -> str | None:
        return self.keeper.take(kind, data, summary_of(data)).get("error")

    def daily(self, data: bytes) -> None:
        self._kept("", data)

    def take(self, kind: str, data: bytes) -> str | None:
        return self._kept(kind, data)

    def safety(self, requested: str, data: bytes) -> str | None:
        kind, gap = SAFETY.get(requested, SAFETY["import"])
        if gap and self.keeper.taken_within(kind, gap * 1000):
            return None
        return self._kept(kind, data)

    def entries(self) -> list[dict[str, Any]]:
        both = self.keeper.entries() + super().entries()
        return sorted(both, key=lambda entry: entry["mtime"], reverse=True)

    def restorable(self, name: str) -> Restorable:
        return self.keeper.restorable(name) if self.keeper.owns(name) else super().restorable(name)

    def restore_history(self, name: str) -> str | None:
        return self.keeper.restore_history(name) if self.keeper.owns(name) else None

    def remove(self, name: str) -> bool:
        return self.keeper.remove(name) if self.keeper.owns(name) else super().remove(name)

    def remove_all(self) -> int:
        return self.keeper.remove_all() + super().remove_all()

    def newest_state(self) -> dict[str, Any] | None:
        return self.keeper.newest_state() or super().newest_state()
