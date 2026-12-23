"""The wishlist of the signed-in account: the public answer first, the session's token only for a
private one, and no token in any answer or log line."""
import asyncio
import errno
import socket
import sys
import time
import types as pytypes
import urllib.error
import urllib.request

import pytest

from slow_answer import Clock, SlowLookup, slow_response

decky_mock = pytypes.ModuleType("decky")
decky_mock.logger = pytypes.SimpleNamespace(
    error=lambda *a, **kw: None, info=lambda *a, **kw: None, warning=lambda *a, **kw: None)
decky_mock.DECKY_PLUGIN_SETTINGS_DIR = "/tmp/test-deck-shelves-settings"
sys.modules.setdefault("decky", decky_mock)

import edition_methods  # noqa: E402
import secure_http  # noqa: E402

ACCOUNT = "76561198000000042"
TOKEN = "eyJhbGciOi.payload-part_42.signature"


class Steam:
    """Answers the wishlist requests in order and keeps the addresses asked."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.asked, self.deadlines = [], []

    def __call__(self, req, deadline):
        self.asked.append(req.full_url)
        self.deadlines.append(deadline)
        answer = self.answers.pop(0)
        if isinstance(answer, BaseException):
            raise answer
        return answer


def items(*ids):
    return 200, {"response": {"items": [{"appid": i} for i in ids]}}


@pytest.fixture
def world(monkeypatch):
    lines = []
    monkeypatch.setattr(edition_methods, "logger", pytypes.SimpleNamespace(
        error=lambda m: lines.append(("error", m)), info=lambda m: lines.append(("info", m))))
    plugin = edition_methods.EditionMethods()
    cookies = {"steamLoginSecure": f"{ACCOUNT}%7C%7C{TOKEN}"}
    monkeypatch.setattr(edition_methods, "_session_cookie", lambda: cookies["steamLoginSecure"])
    monkeypatch.setattr(edition_methods, "get_steam_id64", lambda requested=None: requested or ACCOUNT)

    def serve(*answers):
        steam = Steam(*answers)
        monkeypatch.setattr(edition_methods, "_fetch_json_page", steam)
        return steam

    return pytypes.SimpleNamespace(plugin=plugin, cookies=cookies, serve=serve, lines=lines)


def wishlist(world, *args, **kwargs):
    return asyncio.run(world.plugin.get_wishlist(*args, **kwargs))


def test_a_public_wishlist_is_read_without_the_session(world):
    steam = world.serve(items(10, 20, 30))
    assert wishlist(world, {"steamid": ACCOUNT}) == {"ok": True, "ids": [10, 20, 30], "count": 3, "authed": False}
    assert len(steam.asked) == 1
    assert f"steamid={ACCOUNT}" in steam.asked[0] and "access_token" not in steam.asked[0]


def test_a_private_wishlist_is_asked_again_with_the_sessions_token(world):
    steam = world.serve(items(), items(40, 50))
    assert wishlist(world, steamid=ACCOUNT) == {"ok": True, "ids": [40, 50], "count": 2, "authed": True}
    assert steam.asked[1].endswith(f"&access_token={TOKEN}")


def test_the_account_the_renderer_read_is_the_one_asked_for(world):
    other = "76561198000000077"
    steam = world.serve(items(1))
    wishlist(world, {"steamid": other})
    assert f"steamid={other}" in steam.asked[0]


def test_the_sessions_token_goes_only_with_a_request_for_the_sessions_own_account(world):
    steam = world.serve(items())
    assert wishlist(world, {"steamid": "76561198000000077"}) == {
        "ok": False, "error": "wishlist empty or private (no auth)"}
    assert len(steam.asked) == 1 and "access_token" not in steam.asked[0]


@pytest.mark.parametrize("steamid", ["76561197960265728", "7656119" + "\u0669" * 10, "7656119" + "\uff19" * 10])
def test_an_id_that_is_not_an_accounts_is_left_for_the_one_found_on_disk(world, steamid):
    steam = world.serve(items(1))
    wishlist(world, {"steamid": steamid})
    assert f"steamid={ACCOUNT}" in steam.asked[0]


def test_without_an_account_nothing_is_asked(world, monkeypatch):
    monkeypatch.setattr(edition_methods, "get_steam_id64", lambda requested=None: None)
    steam = world.serve()
    assert wishlist(world) == {"ok": False, "error": "could not determine SteamID64 from userdata"}
    assert steam.asked == []


@pytest.mark.parametrize("cookie", ["", "no-separator", f"{ACCOUNT}%7C%7C   "])
def test_a_private_wishlist_without_a_token_is_not_asked_again(world, cookie):
    world.cookies["steamLoginSecure"] = cookie
    steam = world.serve(items())
    assert wishlist(world) == {"ok": False, "error": "wishlist empty or private (no auth)"}
    assert len(steam.asked) == 1


def test_an_answer_other_than_200_with_the_token_is_a_private_wishlist(world):
    world.serve((204, {}), (204, {}))
    assert wishlist(world) == {"ok": False, "error": "wishlist empty or private (no auth)"}


def test_both_requests_keep_to_one_time_limit_from_the_call(world):
    steam = world.serve(items(), items(40))
    start = time.monotonic()
    wishlist(world)
    assert len(steam.deadlines) == 2 and steam.deadlines[0] == steam.deadlines[1]
    assert start + secure_http._WISHLIST_TOTAL_S <= steam.deadlines[0] <= time.monotonic() + secure_http._WISHLIST_TOTAL_S


def test_an_empty_answer_with_the_token_is_an_empty_list(world):
    world.serve(items(), items())
    assert wishlist(world) == {"ok": True, "ids": [], "count": 0, "authed": True}


def test_an_http_error_answers_its_code(world):
    world.serve(urllib.error.HTTPError("https://api.steampowered.com/", 500, "Server Error", {}, None))
    assert wishlist(world) == {"ok": False, "error": "HTTP 500"}


@pytest.mark.parametrize("error, failure", [
    (urllib.error.URLError(socket.gaierror(-3, "Temporary failure in name resolution")), "offline"),
    (urllib.error.URLError(ConnectionRefusedError(111, "Connection refused")), "offline"),
    (urllib.error.URLError(OSError(errno.ENETUNREACH, "Network is unreachable")), "offline"),
    (urllib.error.URLError(TimeoutError("timed out")), "timed-out"),
    (TimeoutError("The read operation timed out"), "timed-out"),
    (urllib.error.URLError("certificate verify failed"), "failed"),
    (ValueError("not JSON"), "failed"),
])
def test_a_request_without_an_answer_says_why(world, error, failure):
    world.serve(error)
    answer = wishlist(world)
    assert answer["ok"] is False and answer["failure"] == failure


def test_the_token_reaches_no_answer_and_no_log_line(world):
    url = f"https://api.steampowered.com/x?steamid={ACCOUNT}&access_token={TOKEN}"
    world.serve(items(), urllib.error.URLError(f"tunnel failed for {url}"))
    answer = wishlist(world)
    assert TOKEN not in answer["error"] and "access_token=REDACTED" in answer["error"]
    assert world.lines and all(TOKEN not in line for _, line in world.lines)


class Answer:
    """One answer of the store API, as the opener hands it over."""

    def __init__(self, status, body):
        self.status, self.body = status, body

    def read1(self, size):
        piece, self.body = self.body[:size], self.body[size:]
        return piece

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class Opener:
    """Hands over one answer, as the checked opener would, and keeps the wait asked."""

    def __init__(self, answer):
        self.answer, self.waits = answer, []

    def open(self, req, timeout):
        self.waits.append(timeout)
        return self.answer


LATER = float("inf")


def asking(url=f"https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid={ACCOUNT}"):
    return urllib.request.Request(url)


def answering(monkeypatch, answer):
    opener = Opener(answer)
    monkeypatch.setattr(secure_http, "_api_opener", lambda deadline: opener)
    return opener


def test_the_answer_is_read_through_the_checked_opener_and_capped(monkeypatch):
    small = b'{"response": {"items": [{"appid": 10}]}}'
    opener = answering(monkeypatch, Answer(200, small))
    assert secure_http._fetch_json_page(asking(), LATER) == (200, {"response": {"items": [{"appid": 10}]}})
    assert opener.waits == [secure_http._WISHLIST_STEP_S]
    answering(monkeypatch, Answer(200, small + b" " * secure_http._MAX_ANSWER))
    with pytest.raises(ValueError):
        secure_http._fetch_json_page(asking(), LATER)
    answering(monkeypatch, Answer(204, b""))
    assert secure_http._fetch_json_page(asking(), LATER) == (204, {})


def test_the_opener_checks_each_hop_against_its_deadline():
    hops = [h for h in secure_http._api_opener(123.0).handlers if isinstance(h, secure_http.ApiRedirects)]
    assert len(hops) == 1 and hops[0].deadline == 123.0


def test_no_request_starts_past_the_time_limit(monkeypatch):
    opener = answering(monkeypatch, Answer(200, b"{}"))
    with pytest.raises(TimeoutError):
        secure_http._fetch_json_page(asking(), time.monotonic() - 1)
    assert opener.waits == []


def test_a_wishlist_that_arrives_a_few_bytes_at_a_time_answers_a_time_out(world, monkeypatch):
    body = b'{"response": {"items": [' + b'{"appid": 10}, ' * 20_000 + b'{"appid": 20}]}}'
    clock = Clock()
    answering(monkeypatch, slow_response(b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\n\r\n%s" % (len(body), body), clock))
    monkeypatch.setattr(time, "monotonic", clock)
    start = clock.now
    assert wishlist(world) == {"ok": False, "error": "past the time limit", "failure": "timed-out"}
    assert clock.now <= start + secure_http._WISHLIST_TOTAL_S + 1


def test_the_time_limits_end_inside_the_cores_wait_for_the_wishlist():
    renderer_s, core_s = 10, 35
    assert renderer_s + secure_http._WISHLIST_TOTAL_S + secure_http._WISHLIST_STEP_S < core_s


@pytest.mark.parametrize("hop", [
    "http://api.steampowered.com/IWishlistService/GetWishlist/v1/",
    "https://store.steampowered.com/wishlist/",
    "https://api.steampowered.com:8443/x",
    "https://api.steampowered.com.example/x",
    "https://someone@api.steampowered.com/x",
])
def test_a_redirect_off_the_store_api_is_refused_before_it_is_asked(hop):
    closed = []
    answer = pytypes.SimpleNamespace(close=lambda: closed.append(True))
    with pytest.raises(ValueError):
        secure_http.ApiRedirects(LATER).redirect_request(asking(), answer, 302, "Found", {}, hop)
    assert closed == [True]


def test_a_redirect_on_the_store_api_over_https_is_followed():
    answer = pytypes.SimpleNamespace(close=lambda: None)
    hop = "https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=1"
    assert secure_http.ApiRedirects(LATER).redirect_request(asking(), answer, 302, "Found", {}, hop).full_url == hop


def test_a_redirect_past_the_time_limit_is_not_asked():
    closed = []
    answer = pytypes.SimpleNamespace(close=lambda: closed.append(True))
    hop = "https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=1"
    with pytest.raises(TimeoutError):
        secure_http.ApiRedirects(time.monotonic() - 1).redirect_request(asking(), answer, 302, "Found", {}, hop)
    assert closed == [True]


def test_a_name_lookup_that_takes_too_long_ends_the_wishlist_inside_its_time_limit(world, monkeypatch):
    lookup = SlowLookup()
    monkeypatch.setattr(secure_http, "_lookup", lookup)
    monkeypatch.setattr(edition_methods, "_WISHLIST_TOTAL_S", 0.3)
    began = time.monotonic()
    try:
        answer = wishlist(world)
    finally:
        lookup.released.set()
    assert answer == {"ok": False, "error": "<urlopen error name lookup past the time limit>", "failure": "timed-out"}
    assert lookup.asked == [("api.steampowered.com", 443)]
    assert time.monotonic() - began < 2


def test_no_name_lookup_starts_past_the_time_limit(monkeypatch):
    lookup = SlowLookup()
    monkeypatch.setattr(secure_http, "_lookup", lookup)
    with pytest.raises(TimeoutError):
        secure_http.resolved("api.steampowered.com", 443, time.monotonic() - 1)
    assert lookup.asked == []


def test_the_connection_goes_to_the_address_looked_up_waiting_no_longer_than_the_step(monkeypatch):
    found = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("203.0.113.7", 443))]
    monkeypatch.setattr(secure_http, "_lookup", lambda host, port, **kwargs: found)
    tried = []

    def refused(address, timeout):
        tried.append((address, timeout))
        raise ConnectionRefusedError(errno.ECONNREFUSED, "refused")

    monkeypatch.setattr(socket, "create_connection", refused)
    with pytest.raises(urllib.error.URLError) as caught:
        secure_http._fetch_json_page(asking(), time.monotonic() + secure_http._WISHLIST_TOTAL_S)
    assert tried == [(("203.0.113.7", 443), secure_http._WISHLIST_STEP_S)]
    assert secure_http.failure_of(caught.value) == "offline"


def test_a_name_that_does_not_resolve_is_offline(monkeypatch):
    lookup = SlowLookup()
    lookup.released.set()
    monkeypatch.setattr(secure_http, "_lookup", lookup)
    with pytest.raises(urllib.error.URLError) as caught:
        secure_http._fetch_json_page(asking(), time.monotonic() + secure_http._WISHLIST_TOTAL_S)
    assert secure_http.failure_of(caught.value) == "offline"
