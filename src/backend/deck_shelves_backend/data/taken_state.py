"""What each account took of another edition's history, with the files that did not read, and what
the user removed before it came. It is kept twice, so a damaged copy forgets neither."""

from typing import Any

STATES = ("_other_edition", "_other_edition.copy")
PARTS = ("history", "archive")
EVERY_ACCOUNT = "*"
# A part left whole, rather than some of its years.
WHOLE = "*"

State = dict[str, Any]

NOTHING: State = {"taken": {}, "left": {part: {} for part in PARTS}}
# With no copy that reads, what was removed is not known: nothing more comes.
CLOSED: State = {"taken": {}, "left": {part: {EVERY_ACCOUNT: [WHOLE]} for part in PARTS}}


def _names(value: Any) -> bool:
    return isinstance(value, dict) and all(
        isinstance(names, list) and all(isinstance(name, str) for name in names)
        for names in value.values()
    )


def is_state(value: Any) -> bool:
    left = value.get("left") if isinstance(value, dict) else None
    if not isinstance(left, dict) or not _names(value.get("taken")):
        return False
    return all(_names(left.get(part)) for part in PARTS)


def left_of(state: State, part: str, account: str) -> set[str]:
    """What of a part stays out for the account: years, or the whole of it."""
    held = state["left"][part]
    return {*held.get(account, []), *held.get(EVERY_ACCOUNT, [])}


def is_left(state: State, part: str, account: str, year: str = WHOLE) -> bool:
    return not {WHOLE, year}.isdisjoint(left_of(state, part, account))


def is_closed(state: State, account: str) -> bool:
    return all(is_left(state, part, account) for part in PARTS)


def leaving(state: State, part: str, account: str, year: str = WHOLE) -> State:
    """The state with a part, or a year of it, left; with every account's whole history, no account
    is named."""
    held = state["left"][part]
    years = [WHOLE] if year == WHOLE else sorted({*held.get(account, []), year})
    names = {account: years} if account == EVERY_ACCOUNT else {**held, account: years}
    after = {**state, "left": {**state["left"], part: names}}
    return CLOSED if is_closed(after, EVERY_ACCOUNT) else after
