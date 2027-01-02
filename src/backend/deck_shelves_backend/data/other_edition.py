"""The history another edition of this line keeps on the device, taken in once for each account.

An edition that writes the line's shared folder leaves a note there: where its data is and the salt
its account keys are made with. One that does not write there finds the other's history by the note,
and only reads it. What an account already took, and what the user removed before it came, are kept
in the same commit as the history, so nothing comes twice or comes back. A file that does not read
keeps out only what it holds, and comes at the first start that reads it."""

import json
import os
import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from shelveslabs_data import DataMethods

from ..store.account_salt import is_salt
from ..store.settings_store import SettingsStore
from .beginnings import Side, continued, without_years
from .history import HISTORY, HISTORY_IDS, LIBRARY, PLAYTIME, PLAYTIME_FIRST, REWIND
from .keeper import DataKeeper
from .record_files import (
    KEPT,
    Answer,
    Place,
    Unread,
    account_documents,
    file_of,
    files_of,
    holds_any,
    is_whole,
    key_of,
    well,
)
from .taken_state import (
    CLOSED,
    EVERY_ACCOUNT,
    NOTHING,
    PARTS,
    STATES,
    WHOLE,
    State,
    is_closed,
    is_left,
    is_state,
    leaving,
    left_of,
)

NOTE = "history-place.json"
KEY = re.compile(r"[0-9a-f]{16}")
YEAR = re.compile(r"\d{4}")
PLAYTIMES = (PLAYTIME.id, PLAYTIME_FIRST.id)
# Where an app, and the library's size, have their beginnings.
BEGINNINGS = (PLAYTIME_FIRST.id, LIBRARY.id)


@dataclass(frozen=True)
class Note:
    folder: str
    salt: str


@dataclass(frozen=True)
class Coming:
    """What comes of the other edition's history, and the files it is not read from yet."""

    values: Side
    lost: set[str]


def _is_key(value: Any) -> bool:
    return isinstance(value, str) and KEY.fullmatch(value) is not None


def _is_year(value: Any) -> bool:
    return value == WHOLE or (isinstance(value, str) and YEAR.fullmatch(value) is not None)


def _joined(mine: Side, theirs: Side) -> Side:
    mine, theirs = continued(mine, theirs), continued(theirs, mine)
    joined = {
        place: KEPT[place[0]].merge(mine.get(place), value) for place, value in theirs.items()
    }
    return {**mine, **joined}


def _without(side: Side, held: set[Place]) -> Side:
    return {place: value for place, value in side.items() if place not in held}


def _without_apps(side: Side, apps: set[str]) -> Side:
    """The side without the playtime of some apps: where it goes, no day is covered whole."""
    out = dict(side)
    for place in filter(lambda place: place[0] in PLAYTIMES, side):
        records = side[place]["records"]
        rest = [r for r in records if r["entity"] not in apps]
        if len(rest) < len(records):
            out[place] = {**side[place], "records": rest, "coverage": []}
    return {
        place: value for place, value in out.items() if value == side[place] or value["records"]
    }


def _joined_but(
    mine: Side, theirs: Side, is_lost: Callable[[Place], bool]
) -> tuple[Side, set[Place]]:
    """Both sides joined, and what of theirs is held for when this one's file reads. An app's
    beginning that would go to a month that does not read stays where it is, and the app's playtime
    is held."""
    held = {place for place in theirs if is_lost(place)}
    ready = _without(theirs, held)
    joined = _joined(mine, ready)
    apps = {r["entity"] for place in filter(is_lost, joined) for r in joined[place]["records"]}
    if not apps:
        return joined, held
    rest = _without_apps(ready, apps)
    return _joined(mine, rest), held | {p for p in ready if rest.get(p) != ready[p]}


def _rejoined(mine: Side, back: set[Place], is_lost: Callable[[Place], bool]) -> Side | None:
    """This side with the beginnings that read again, as what another side began: an app has one.
    None while a month they would go to does not read."""
    joined = _joined(_without(mine, back), {place: mine[place] for place in back})
    return None if any(is_lost(place) for place in joined) else joined


def _kept(state: State) -> list[Answer]:
    return [{"key": key, "value": state} for key in STATES]


def _history_of(options: Any) -> set[str]:
    """The history's datasets a reset asks for; all of them when it names none."""
    asked = options.get("datasets") if isinstance(options, dict) else None
    return HISTORY_IDS.intersection(asked) if isinstance(asked, list) else set(HISTORY_IDS)


def _reset_state(state: State, datasets: set[str]) -> State:
    """The state after the datasets of every account go."""
    history, archive = PARTS
    if datasets - {REWIND.id}:
        state = leaving(state, history, EVERY_ACCOUNT)
    return leaving(state, archive, EVERY_ACCOUNT) if REWIND.id in datasets else state


def _but_left(state: State, account: str, side: Side) -> Side:
    """The side without what the user removed before it came."""
    history, archive = (left_of(state, part, account) for part in PARTS)
    recaps = {
        place: value
        for place, value in side.items()
        if place[0] == REWIND.id and archive.isdisjoint({WHOLE, place[1]})
    }
    if WHOLE in history:
        return recaps
    rest = {place: value for place, value in side.items() if place[0] != REWIND.id}
    return {**recaps, **without_years(rest, history)}


class OtherEdition:
    def __init__(self, store: SettingsStore, keeper: DataKeeper) -> None:
        self._store = store
        self._disk = store.disk
        self._folder = store.folders.line
        self._writes = store.folders.shared is not None
        self._keeper = keeper

    def leave_note(self, salt: str | None) -> None:
        """Tells the editions that only read where this one's history is."""
        if not self._writes or not is_salt(salt):
            return
        data = json.dumps({"folder": self._keeper.folder, "salt": salt}).encode()
        path = self._disk.join(self._folder, NOTE)
        temporary = f"{path}.{self._store.pid()}.tmp"
        try:
            if self._disk.read(path) == data:
                return
            self._disk.make_folder(self._folder)
            self._disk.write_new(temporary, data, private=True)
            self._disk.replace(temporary, path)
        except OSError as error:
            self._disk.remove(temporary)
            self._store.log("warning", f"history note not kept: {type(error).__name__}")

    def _note(self) -> Note | None:
        if self._writes:
            return None
        try:
            data = self._disk.read(self._disk.join(self._folder, NOTE))
            value = json.loads(data.decode("utf-8")) if data else {}
            note = Note(str(value["folder"]), value["salt"])
        except (OSError, ValueError, KeyError, TypeError):
            return None
        there = os.path.isdir(note.folder) and note.folder != self._keeper.folder
        return note if there and is_salt(note.salt) else None

    def _state(self) -> State:
        answers = [self._keeper.call("data_read", key=key) for key in STATES]
        kept = [answer for answer in answers if answer.get("code") != "corrupt"]
        values = [well(answer).get("value") for answer in kept]
        if len(kept) == len(STATES) and not any(values):
            return NOTHING
        return next((value for value in values if is_state(value)), CLOSED)

    def _commit(self, changes: list[Answer], state: State) -> None:
        well(self._keeper.call("data_commit", changes=[*changes, *_kept(state)]))

    def closing(self) -> list[Answer]:
        """What is written as everything is erased, for nothing to come back."""
        return [] if self._writes else _kept(CLOSED)

    def _reset(self, options: Any) -> Answer:
        """Removes the history's datasets of every account, and keeps them from coming back."""
        datasets = _history_of(options)
        kept = [] if self._writes else _kept(_reset_state(self._state(), datasets))
        return self._keeper.clear(datasets, kept)

    def _theirs(self, note: Note, account: str) -> Coming:
        """The account's history in the other edition's folder, as one moment left it."""
        methods = DataMethods([note.folder], HISTORY)

        def call(method: str, **args: Any) -> Answer:
            return getattr(methods, method)(folder=note.folder, **args)

        before = os.stat(note.folder).st_mtime_ns
        found, lost = account_documents(call, note.folder, account)
        if os.stat(note.folder).st_mtime_ns != before:
            raise Unread("changing")
        return Coming({place: stored["value"] for place, stored in found.items()}, lost)

    def _document(self, mine: dict[Place, Answer], place: Place, value: Any) -> Answer:
        return {
            "version": KEPT[place[0]].version,
            "revision": mine.get(place, {"revision": 0})["revision"] + 1,
            "updatedAt": self._keeper.now(),
            "value": value,
        }

    def _changes(
        self, account: str, theirs: Side, pending: list[str]
    ) -> tuple[list[Answer], set[Place], set[str]]:
        """What the account's history changes by, what of theirs is left for when its own file
        reads, and its own files whose beginnings are still to be told from theirs."""
        mine, lost = account_documents(self._keeper.call, self._keeper.folder, account)
        values = {place: stored["value"] for place, stored in mine.items()}

        def is_lost(place: Place) -> bool:
            return file_of(key_of(account, place)) in lost

        begun = files_of(account, BEGINNINGS) if lost or pending else {}
        back = {name for name in pending if begun.get(name) in values}
        rejoined = _rejoined(values, {begun[name] for name in back}, is_lost)
        late = lost.intersection(begun) | (back if rejoined is None else set())
        joined, held = _joined_but(values if rejoined is None else rejoined, theirs, is_lost)
        changes = [
            {"key": key_of(account, place), "value": self._document(mine, place, value)}
            for place, value in joined.items()
            if value != values.get(place)
        ]
        return changes, held, late

    def _coming(self, note: Note, other: str, state: State, account: str) -> Coming:
        """What the account has still to take: all of it, or what did not read before."""
        theirs = self._theirs(note, other)
        values = _but_left(state, account, theirs.values)
        pending = state["taken"].get(account)
        if pending is None:
            return Coming(values, theirs.lost)
        late = {
            place: value
            for place, value in values.items()
            if file_of(key_of(other, place)) in pending
        }
        gone = {name for name in pending if not is_whole(note.folder, name)}
        own = files_of(account, BEGINNINGS).keys()
        return Coming(late, (gone - own) | theirs.lost.intersection(pending))

    def _is_over(self, note: Note, state: State, account: str) -> bool:
        pending = state["taken"].get(account)
        if pending is None:
            return is_closed(state, account)
        folders = (note.folder, self._keeper.folder)
        return not any(is_whole(folder, name) for name in pending for folder in folders)

    def _take(self, account: str, other: str) -> bool:
        state, note = self._state(), self._note()
        if note is None or self._is_over(note, state, account):
            return False
        coming = self._coming(note, other, state, account)
        pending = state["taken"].get(account, [])
        changes, held, late = self._changes(account, coming.values, pending)
        lost = sorted(coming.lost | late | {file_of(key_of(other, place)) for place in held})
        if lost:
            self._store.log("warning", "some of the history did not read")
        if changes or lost != state["taken"].get(account):
            self._commit(changes, {**state, "taken": {**state["taken"], account: lost}})
        return bool(changes)

    def _leave(self, account: str, part: str, year: str) -> bool:
        """What the user removed here before the other's history came stays out of it."""
        if self._writes:
            return True
        state = self._state()
        is_done = state["taken"].get(account) == [] or is_left(state, part, account, year)
        if not is_done:
            self._commit([], leaving(state, part, account, year))
        return True

    def _is_unread(self, account: str, other: str) -> bool:
        """Whether some of the account's history, there or here, has still to read."""
        state, note = self._state(), self._note()
        if note is None or is_left(state, PARTS[0], account):
            return False
        pending = state["taken"].get(account, [])
        here = holds_any(self._keeper.folder, pending, account)
        return here or holds_any(note.folder, pending, other)

    def _alone(self, action: Callable[..., Any], *args: Any) -> Answer:
        try:
            with self._keeper.alone():
                done = action(*args)
                return done if isinstance(done, dict) else {"ok": True, "done": done}
        except (Unread, OSError) as error:
            self._store.log("warning", f"the other edition's history did not read: {error}")
            return {"ok": False, "code": "unreadable", "params": {}}

    def _salt(self) -> Answer:
        note = self._note()
        return {"ok": True, "salt": note.salt if note else ""}

    def _asked_to_leave(self, given: Answer) -> Answer | None:
        account, year = given.get("account", EVERY_ACCOUNT), given.get("year", WHOLE)
        if given.get("part") not in PARTS or not _is_year(year):
            return None
        return self._alone(self._leave, account, given["part"], year)

    def _of_account(self, method: Any, account: Any, other: Any) -> Answer | None:
        actions = {"other_history_take": self._take, "other_history_unread": self._is_unread}
        action = actions.get(str(method))
        if action is None or not _is_key(account) or not _is_key(other):
            return None
        return self._alone(action, account, other)

    def forward(self, method: Any, args: Any) -> Answer | None:
        """Answers the renderer's calls about the other edition's history, and the reset that keeps
        it from coming back; None for any other."""
        given = args if isinstance(args, dict) else {}
        if method == "data_reset":
            return self._alone(self._reset, given.get("options"))
        if method == "other_history":
            return self._salt()
        if method == "other_history_leave":
            return self._asked_to_leave(given)
        return self._of_account(method, given.get("account"), given.get("other"))
