"""How many people play an app: only Steam's Web API is asked, and only with the app's id."""
import asyncio
import sys
import types as pytypes
import urllib.error

import pytest

decky_mock = pytypes.ModuleType("decky")
decky_mock.logger = pytypes.SimpleNamespace(
    error=lambda *a, **kw: None, info=lambda *a, **kw: None, warning=lambda *a, **kw: None)
decky_mock.DECKY_PLUGIN_SETTINGS_DIR = "/tmp/test-deck-shelves-settings"
sys.modules.setdefault("decky", decky_mock)

import edition_methods  # noqa: E402

COUNTED = {"response": {"player_count": 1234, "result": 1}}


@pytest.fixture
def steam(monkeypatch):
    world = pytypes.SimpleNamespace(answer=(200, COUNTED), asked=[])

    def fetch(req, deadline):
        world.asked.append((req.full_url, dict(req.header_items())))
        if isinstance(world.answer, BaseException):
            raise world.answer
        return world.answer

    monkeypatch.setattr(edition_methods, "_fetch_json_page", fetch)
    return world


def players(*args, **kwargs):
    return asyncio.run(edition_methods.EditionMethods().get_player_count(*args, **kwargs))


def test_the_answer_comes_as_steam_gives_it(steam):
    assert players({"appid": 620}) == {"ok": True, "body": COUNTED}
    assert players(appid=620) == players(620) == {"ok": True, "body": COUNTED}


def test_the_app_id_is_all_that_is_sent(steam):
    players({"appid": 620, "steamid": "76561198000000042"})
    [(address, headers)] = steam.asked
    assert address == "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=620"
    assert set(headers) == {"Accept", "User-agent"}


@pytest.mark.parametrize("asked", [0, -1, True, 6.2, "620", "620&x=1", None, {}, {"appid": "1"}])
def test_what_is_no_app_id_is_not_asked(steam, asked):
    assert players(asked) == {"ok": False, "failure": "refused"}
    assert steam.asked == []


@pytest.mark.parametrize("app_id", [2**31, 2789012345, 2**32 - 1, 2**32])
def test_a_game_that_is_not_steams_is_not_asked(steam, app_id):
    assert players({"appid": app_id}) == {"ok": False, "failure": "refused"}
    assert steam.asked == []


def test_the_largest_id_steam_can_give_is_asked(steam):
    assert players({"appid": 2**31 - 1})["ok"]


@pytest.mark.parametrize("answer, failure", [
    (urllib.error.HTTPError("https://api.steampowered.com/", 404, "Not Found", {}, None), "failed"),
    (urllib.error.URLError(TimeoutError()), "timed-out"),
    (ValueError("redirected off the store API"), "failed"),
])
def test_a_failed_ask_says_why(steam, answer, failure):
    steam.answer = answer
    assert players({"appid": 620}) == {"ok": False, "failure": failure}
