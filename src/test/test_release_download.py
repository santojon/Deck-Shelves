"""Tests for the manual-update download in edition_methods.py: the address and the name it takes,
the hosts its redirects may reach, and how the file lands in the download folder. The real
urllib runs against connections that answer from a table, so nothing reaches the network."""
import asyncio
import hashlib
import http.client
import io
import json
import os
import sys
import threading
import time
import types as pytypes
import urllib.error

import pytest

from slow_answer import Clock, SlowLookup, Trickle

decky_mock = pytypes.ModuleType("decky")
decky_mock.logger = pytypes.SimpleNamespace(
    error=lambda *a, **kw: None, info=lambda *a, **kw: None, warning=lambda *a, **kw: None)
decky_mock.DECKY_PLUGIN_SETTINGS_DIR = "/tmp/test-deck-shelves-settings"
sys.modules["decky"] = decky_mock

import edition_methods  # noqa: E402
import release_download  # noqa: E402
import secure_http  # noqa: E402

# The connection the wire stands in for, for the tests that need it to look the name up.
HTTPS = http.client.HTTPSConnection

NAME = "deck-shelves.zip"
ASSET = "https://objects.githubusercontent.com/a.zip"


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _release(tag, name=NAME):
    return f"https://github.com/santojon/Deck-Shelves/releases/download/{tag}/{name}"


def ok(body: bytes) -> bytes:
    return b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\n\r\n%s" % (len(body), body)


def moved(location: str) -> bytes:
    return f"HTTP/1.1 302 Found\r\nLocation: {location}\r\nContent-Length: 0\r\n\r\n".encode()


class _Socket:
    def __init__(self, raw):
        self.raw = raw

    def makefile(self, mode):
        return io.BufferedReader(self.raw) if isinstance(self.raw, Trickle) else io.BytesIO(self.raw)


class _Connection:
    """A connection of the wire's: the address asked goes to the wire, the answer comes from it."""

    debuglevel = 0
    wire = None
    scheme = "https"

    def __init__(self, host, timeout=None, **kwargs):
        self.origin, self.sock = f"{self.scheme}://{host}", None

    def set_debuglevel(self, level):
        pass

    def set_tunnel(self, host, port=None, headers=None):
        self.origin = f"{self.scheme}://{host}"

    def request(self, method, selector, body=None, headers=None, encode_chunked=False):
        self.address = self.origin + selector
        self.wire.asked.append(self.address)

    def getresponse(self):
        response = http.client.HTTPResponse(_Socket(self.wire.answer(self.address)), method="GET")
        response.begin()
        return response

    def close(self):
        pass


class Wire:
    """Stands in for the HTTP and HTTPS connections: keeps every address asked and answers it from
    a table (a callable entry is called first)."""

    def __init__(self):
        self.table, self.asked = {}, []

    def answer(self, address):
        raw = self.table[address]
        return raw() if callable(raw) else raw

    def connection(self, scheme):
        return type(f"{scheme}_connection", (_Connection,), {"wire": self, "scheme": scheme})


@pytest.fixture(autouse=True)
def wire(monkeypatch):
    wire = Wire()
    monkeypatch.setattr(http.client, "HTTPSConnection", wire.connection("https"))
    monkeypatch.setattr(http.client, "HTTPConnection", wire.connection("http"))
    return wire


def test_the_asset_hosts_are_githubs_three_over_https():
    for url in ("https://github.com/santojon/Deck-Shelves/releases/download/v3.1.0/deck-shelves-v3.1.0.zip",
                "https://objects.githubusercontent.com/foo/bar.zip",
                "https://release-assets.githubusercontent.com/foo.zip"):
        assert release_download._is_github_asset_url(url)
    for url in ("http://github.com/x.zip", "https://evil.example.com/x.zip", "https://github.com.evil.com/x.zip",
                "https://raw.githubusercontent.com/x/y/main/x.zip", "https://gist.githubusercontent.com/x.zip",
                "https://objects.githubusercontent.com:8443/x.zip", "https://me@objects.githubusercontent.com/x.zip",
                "", "file:///etc/passwd"):
        assert not release_download._is_github_asset_url(url), url


def test_safe_zip_name_strips_traversal_and_requires_zip():
    assert release_download._safe_zip_name("deck-shelves-v3.1.0.zip") == "deck-shelves-v3.1.0.zip"
    assert release_download._safe_zip_name("../../etc/evil.zip") == "evil.zip"
    assert release_download._safe_zip_name("/abs/path/pkg.zip") == "pkg.zip"
    for name in ("no-extension", "run.sh", "", None, 7):
        assert release_download._safe_zip_name(name) == ""


def test_a_release_address_is_this_projects_tag_and_file_and_nothing_else():
    assert release_download.release_asset(_release("v3.5.0-beta.1+build.7", "deck-shelves-v3.5.0.zip")) == (
        "v3.5.0-beta.1+build.7", "deck-shelves-v3.5.0.zip")
    prefix = "https://github.com/santojon/Deck-Shelves/releases/download"
    for url in (
        f"{prefix}/v99.0.0/../../../../../other/repo/releases/download/v1/x.zip",
        f"{prefix}/v99.0.0/%2e%2e/%2e%2e/%2e%2e/%2e%2e/%2e%2e/other/repo/releases/download/v1/x.zip",
        f"{prefix}/v99.0.0//x.zip", f"{prefix}/v99.0.0/./x.zip", f"{prefix}/../x.zip", f"{prefix}/v99.0.0/x.zip/",
        f"{prefix}/v99.0.0/sub/x.zip", f"{prefix}/v99.0.0/%78.zip", f"{prefix}/v99.0.0/.x.zip", f"{prefix}/v9\t9.0.0/x.zip",
        f"{prefix}/v99.0.0/x.zip?a=1", f"{prefix}/v99.0.0/x.zip#a", f"{prefix}/v99.0.0\\..\\x.zip",
        "https://github.com:443/santojon/Deck-Shelves/releases/download/v1/x.zip",
        "https://me@github.com/santojon/Deck-Shelves/releases/download/v1/x.zip",
        "http://github.com/santojon/Deck-Shelves/releases/download/v1/x.zip",
        "https://github.com/someone/else/releases/download/v1/x.zip",
        "https://objects.githubusercontent.com/santojon/Deck-Shelves/releases/download/v1/x.zip",
        None, 7,
    ):
        assert release_download.release_asset(url) is None, url


def _get(folder, url=_release("v9.9.9"), digest=None, body=b"PKzip"):
    return edition_methods._download_to(url, str(folder), NAME, digest or _sha(body))


def test_download_follows_redirects_on_the_release_hosts_and_keeps_only_the_file(tmp_path, wire):
    hops = [_release("v9.9.9"), "https://github.com/asset", ASSET]
    wire.table = {hops[0]: moved(hops[1]), hops[1]: moved(hops[2]), hops[2]: ok(b"PKzip")}
    assert _get(tmp_path, digest="sha256:" + _sha(b"PKzip")) == str(tmp_path / NAME)
    assert wire.asked == hops
    assert os.listdir(tmp_path) == [NAME] and (tmp_path / NAME).read_bytes() == b"PKzip"


@pytest.mark.parametrize("hop", [
    "https://raw.githubusercontent.com/x/y/main/a.zip",
    "http://objects.githubusercontent.com/a.zip",
    "http://127.0.0.1:8080/json",
    "https://evil.example.com/a.zip",
])
def test_a_redirect_off_the_release_hosts_is_refused_before_it_is_asked(tmp_path, wire, hop):
    wire.table = {_release("v9.9.9"): moved(ASSET), ASSET: moved(hop), hop: ok(b"PKzip")}
    with pytest.raises(ValueError, match="redirected off the release hosts"):
        _get(tmp_path)
    assert wire.asked == [_release("v9.9.9"), ASSET]
    assert os.listdir(tmp_path) == []


def test_a_middle_hop_off_the_hosts_ends_the_download_there(tmp_path, wire):
    wire.table = {_release("v9.9.9"): moved("https://evil.example.com/a"), "https://evil.example.com/a": moved(ASSET)}
    with pytest.raises(ValueError):
        _get(tmp_path)
    assert wire.asked == [_release("v9.9.9")]


def test_download_enforces_the_size_cap(tmp_path, wire, monkeypatch):
    monkeypatch.setattr(edition_methods, "_DOWNLOAD_MAX_BYTES", 4)
    wire.table = {_release("v9.9.9"): ok(b"123456")}
    with pytest.raises(ValueError, match="size cap"):
        _get(tmp_path, body=b"123456")
    assert os.listdir(tmp_path) == []


def test_download_stops_past_its_time_limit(tmp_path, wire, monkeypatch):
    clock = iter([100.0, 100.0 + edition_methods._DOWNLOAD_TOTAL_S + 1])
    monkeypatch.setattr(edition_methods.time, "monotonic", lambda: next(clock))
    wire.table = {_release("v9.9.9"): ok(b"PKzip")}
    with pytest.raises(TimeoutError, match="time limit"):
        _get(tmp_path)
    assert os.listdir(tmp_path) == []


def test_a_body_that_arrives_a_few_bytes_at_a_time_stops_at_the_time_limit(tmp_path, wire, monkeypatch):
    clock = Clock()
    monkeypatch.setattr(time, "monotonic", clock)
    body = b"PK" * 100_000
    wire.table = {_release("v9.9.9"): Trickle(ok(body), clock)}
    with pytest.raises(TimeoutError, match="time limit"):
        _get(tmp_path, body=body)
    assert clock.now <= 100 + edition_methods._DOWNLOAD_TOTAL_S + 1
    assert os.listdir(tmp_path) == []


def test_a_redirect_past_the_time_limit_is_not_asked(tmp_path, wire, monkeypatch):
    clock = Clock()
    monkeypatch.setattr(time, "monotonic", clock)

    def late():
        clock.now += edition_methods._DOWNLOAD_TOTAL_S + 1
        return moved(ASSET)

    wire.table = {_release("v9.9.9"): late, ASSET: ok(b"PKzip")}
    with pytest.raises(TimeoutError, match="time limit"):
        _get(tmp_path)
    assert wire.asked == [_release("v9.9.9")]
    assert os.listdir(tmp_path) == []


def test_a_redirects_body_is_never_read(tmp_path, wire, monkeypatch):
    clock = Clock()
    monkeypatch.setattr(time, "monotonic", clock)
    slow = b"HTTP/1.1 302 Found\r\nLocation: %s\r\nContent-Length: 100000\r\n\r\n" % ASSET.encode() + b"x" * 100_000
    wire.table = {_release("v9.9.9"): Trickle(slow, clock), ASSET: ok(b"PKzip")}
    assert _get(tmp_path) == str(tmp_path / NAME)
    assert clock.now < 100 + edition_methods._DOWNLOAD_TOTAL_S


def test_the_time_limits_end_before_the_backend_calls_ceiling():
    worst = edition_methods._DOWNLOAD_TOTAL_S + edition_methods._DOWNLOAD_STEP_S
    assert worst < 60


def test_download_hashes_every_chunk_of_a_multi_chunk_body(tmp_path, wire):
    body = b"".join(bytes([i]) * 65536 for i in range(5)) + b"tail"
    wire.table = {_release("v9.9.9"): ok(body)}
    assert _get(tmp_path, digest="SHA256:" + _sha(body).upper(), body=body) == str(tmp_path / NAME)
    assert (tmp_path / NAME).read_bytes() == body


def test_digest_mismatch_deletes_the_temp_file_and_saves_nothing(tmp_path, wire):
    wire.table = {_release("v9.9.9"): ok(b"PKtampered")}
    with pytest.raises(edition_methods.DigestError, match="digest_mismatch"):
        _get(tmp_path, digest="sha256:" + _sha(b"PKzip"))
    assert os.listdir(tmp_path) == []


def test_missing_invalid_or_other_algorithm_digest_fails_before_any_request(tmp_path, wire):
    cases = {None: "digest_missing", "": "digest_missing", "  ": "digest_missing",
             "sha256:abc": "digest_invalid", "sha256:" + "g" * 64: "digest_invalid",
             "sha512:" + "a" * 128: "digest_unsupported", "md5:" + "a" * 32: "digest_unsupported",
             "sha1:" + "a" * 64: "digest_unsupported"}
    for digest, code in cases.items():
        with pytest.raises(edition_methods.DigestError, match=code):
            edition_methods._download_to(_release("v9.9.9"), str(tmp_path), NAME, digest)
    assert wire.asked == [] and os.listdir(tmp_path) == []


def test_a_link_at_the_old_temporary_name_is_never_followed(tmp_path, wire):
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "target").write_bytes(b"the user's")
    folder = tmp_path / "downloads"
    folder.mkdir()
    (folder / f"{NAME}.part").symlink_to(outside / "target")
    wire.table = {_release("v9.9.9"): ok(b"PKzip")}
    assert _get(folder) == str(folder / NAME)
    assert (outside / "target").read_bytes() == b"the user's"
    assert sorted(os.listdir(folder)) == [NAME, f"{NAME}.part"] and (folder / f"{NAME}.part").is_symlink()


def test_a_file_of_the_same_name_is_kept_and_the_download_takes_a_free_name(tmp_path, wire):
    (tmp_path / NAME).write_bytes(b"the user's")
    (tmp_path / "deck-shelves-2.zip").symlink_to(tmp_path / "nowhere")
    wire.table = {_release("v9.9.9"): ok(b"PKzip")}
    assert _get(tmp_path) == str(tmp_path / "deck-shelves-3.zip")
    assert (tmp_path / NAME).read_bytes() == b"the user's"
    assert not (tmp_path / "nowhere").exists()
    assert (tmp_path / "deck-shelves-3.zip").read_bytes() == b"PKzip"


def test_two_downloads_of_one_name_at_once_each_keep_their_own_file(tmp_path, wire):
    second_done = threading.Event()
    wire.table = {
        _release("v9.9.8"): lambda: (second_done.wait(5), ok(b"PK-first"))[1],
        _release("v9.9.9"): ok(b"PK-second"),
    }
    first = threading.Thread(target=_get, args=(tmp_path, _release("v9.9.8"), None, b"PK-first"))
    first.start()
    assert _get(tmp_path, body=b"PK-second") == str(tmp_path / NAME)
    second_done.set()
    first.join(5)
    assert sorted(os.listdir(tmp_path)) == ["deck-shelves-2.zip", NAME]
    assert (tmp_path / NAME).read_bytes() == b"PK-second"
    assert (tmp_path / "deck-shelves-2.zip").read_bytes() == b"PK-first"


def _installed(tmp_path, monkeypatch, version="3.4.2", beta=False):
    """A plugin whose package.json says `version`, downloading into a folder of its own, with the
    pre-release option of its settings at `beta`."""
    plugin, downloads = tmp_path / "plugin", tmp_path / "downloads"
    plugin.mkdir()
    downloads.mkdir()
    (plugin / "package.json").write_text(json.dumps({"name": "deck-shelves", "version": version}))
    p = edition_methods.EditionMethods()
    p.plugin_folder = str(plugin)

    async def settings():
        return {"betaChannelEnabled": beta}

    p.get_settings = settings
    monkeypatch.setattr(edition_methods, "_download_folder", lambda: str(downloads))
    return p, downloads


def _api(version):
    return release_download._RELEASE_BY_TAG + f"v{version}"


def _answer(version, digest="sha256:" + "a" * 64, name=NAME, url=None, **more):
    """GitHub's answer for the release of `version`, with one package."""
    tag = f"v{version}"
    asset = {"name": name, "browser_download_url": url or _release(tag, name), "digest": digest}
    release = {"tag_name": tag, "draft": False, "prerelease": release_download.pre_release(tag),
               "assets": [{"name": "notes.txt", "browser_download_url": _release(tag, "notes.txt")}, asset], **more}
    return ok(json.dumps(release).encode())


def test_the_release_is_asked_again_by_its_tag_and_its_package_saved(tmp_path, monkeypatch, wire):
    p, downloads = _installed(tmp_path, monkeypatch)
    wire.table = {_api("9.9.9"): _answer("9.9.9", "sha256:" + _sha(b"PKzip")),
                  _release("v9.9.9"): moved(ASSET), ASSET: ok(b"PKzip")}
    assert asyncio.run(p.download_release({"version": "9.9.9"})) == {"ok": True, "path": str(downloads / NAME)}
    assert wire.asked == [_api("9.9.9"), _release("v9.9.9"), ASSET]
    assert asyncio.run(p.download_release(version="9.9.9"))["path"] == str(downloads / "deck-shelves-2.zip")


def test_a_body_that_does_not_match_the_releases_digest_is_not_kept(tmp_path, monkeypatch, wire):
    p, downloads = _installed(tmp_path, monkeypatch)
    wire.table = {_api("9.9.9"): _answer("9.9.9", "sha256:" + _sha(b"PKzip")), _release("v9.9.9"): ok(b"PKzap")}
    assert asyncio.run(p.download_release("9.9.9")) == {"ok": False, "error": "digest_mismatch"}
    assert os.listdir(downloads) == []


@pytest.mark.parametrize("digest, error", [
    ("", "digest_missing"), (None, "digest_missing"), ("sha512:" + "a" * 128, "digest_unsupported"),
])
def test_a_release_without_a_sha256_digest_fetches_nothing(tmp_path, monkeypatch, wire, digest, error):
    p, downloads = _installed(tmp_path, monkeypatch)
    wire.table = {_api("9.9.9"): _answer("9.9.9", digest)}
    assert asyncio.run(p.download_release("9.9.9")) == {"ok": False, "error": error}
    assert wire.asked == [_api("9.9.9")] and os.listdir(downloads) == []


@pytest.mark.parametrize("answer", [
    _answer("9.9.9", name="other.zip", url=_release("v9.9.9", NAME)),
    _answer("9.9.9", url=_release("v9.9.8")),
    _answer("9.9.9", url="https://objects.githubusercontent.com/deck-shelves.zip"),
    _answer("9.9.9", name="deck-shelves.tar.gz"),
    _answer("9.9.9", draft=True),
    _answer("9.9.9", assets=None),
    ok(b"[]"),
])
def test_a_release_with_no_package_of_its_own_fetches_nothing(tmp_path, monkeypatch, wire, answer):
    p, downloads = _installed(tmp_path, monkeypatch)
    wire.table = {_api("9.9.9"): answer}
    assert asyncio.run(p.download_release("9.9.9")) == {"ok": False, "error": "no_package"}
    assert wire.asked == [_api("9.9.9")] and os.listdir(downloads) == []


def test_a_release_answer_that_moves_is_not_followed(tmp_path, monkeypatch, wire):
    p, _ = _installed(tmp_path, monkeypatch)
    wire.table = {_api("9.9.9"): moved("https://api.github.com/repos/someone/else/releases/tags/v9.9.9")}
    answer = asyncio.run(p.download_release("9.9.9"))
    assert answer["ok"] is False and wire.asked == [_api("9.9.9")]


@pytest.mark.parametrize("version", ["3.4.2", "3.4.1", "3.4.2-beta.3", "3.4.2+build.7", "2.9.9"])
def test_a_release_not_newer_than_the_installed_one_is_refused_before_any_request(tmp_path, monkeypatch, wire, version):
    p, downloads = _installed(tmp_path, monkeypatch)
    answer = asyncio.run(p.download_release(version))
    assert answer == {"ok": False, "error": "version_not_newer"}
    assert wire.asked == [] and os.listdir(downloads) == []


@pytest.mark.parametrize("version, beta", [("3.4.3", False), ("3.5.0-beta.1", True), ("4.0.0", True), ("3.4.10", False)])
def test_a_newer_release_reaches_the_download(tmp_path, monkeypatch, wire, version, beta):
    p, downloads = _installed(tmp_path, monkeypatch, beta=beta)
    wire.table = {_api(version): _answer(version, "sha256:" + _sha(b"PK")), _release(f"v{version}"): ok(b"PK")}
    answer = asyncio.run(p.download_release(version))
    assert answer == {"ok": True, "path": str(downloads / NAME)}


@pytest.mark.parametrize("version", ["3.5.0-beta.1", "3.5.0-rc.2", "4.0.0-alpha"])
def test_a_pre_release_is_refused_while_the_user_did_not_ask_for_them(tmp_path, monkeypatch, wire, version):
    p, downloads = _installed(tmp_path, monkeypatch)
    answer = asyncio.run(p.download_release(version))
    assert answer == {"ok": False, "error": "pre_release_off"}
    assert wire.asked == [] and os.listdir(downloads) == []


def test_a_release_github_marks_as_a_pre_release_is_refused_while_the_user_did_not_ask_for_them(
        tmp_path, monkeypatch, wire):
    p, downloads = _installed(tmp_path, monkeypatch)
    wire.table = {_api("9.9.9"): _answer("9.9.9", prerelease=True)}
    assert asyncio.run(p.download_release("9.9.9")) == {"ok": False, "error": "pre_release_off"}
    assert wire.asked == [_api("9.9.9")] and os.listdir(downloads) == []


@pytest.mark.parametrize("settings", [None, "a read that fails", ["betaChannelEnabled"], {"betaChannelEnabled": "yes"}])
def test_without_the_option_read_a_pre_release_is_refused(tmp_path, monkeypatch, wire, settings):
    p, _ = _installed(tmp_path, monkeypatch)
    if settings is None:
        del p.get_settings
    else:
        async def read():
            if settings == "a read that fails":
                raise OSError("unreadable")
            return settings
        p.get_settings = read
    answer = asyncio.run(p.download_release("3.5.0-beta.1"))
    assert answer == {"ok": False, "error": "pre_release_off"}
    assert wire.asked == []


def test_one_download_runs_at_a_time(tmp_path, monkeypatch, wire):
    p, downloads = _installed(tmp_path, monkeypatch)
    wire.table = {_api("9.9.9"): _answer("9.9.9", "sha256:" + _sha(b"PK")), _release("v9.9.9"): ok(b"PK")}

    async def both():
        return await asyncio.gather(p.download_release("9.9.9"), p.download_release("9.9.9"))

    first, second = asyncio.run(both())
    assert first == {"ok": True, "path": str(downloads / NAME)}
    assert second == {"ok": False, "error": "busy"}
    assert os.listdir(downloads) == [NAME]
    assert asyncio.run(p.download_release("9.9.9"))["ok"] is True


def test_without_a_downloads_or_desktop_folder_nothing_is_fetched(tmp_path, monkeypatch, wire):
    folder_of = edition_methods._download_folder
    p, _ = _installed(tmp_path, monkeypatch)
    monkeypatch.setattr(edition_methods, "_download_folder", folder_of)
    home = tmp_path / "home"
    home.mkdir()
    monkeypatch.setenv("HOME", str(home))
    assert edition_methods._download_folder() is None
    (home / "Desktop").mkdir()
    assert edition_methods._download_folder() == str(home / "Desktop")
    (home / "Desktop").rmdir()
    wire.table = {_api("9.9.9"): _answer("9.9.9")}
    answer = asyncio.run(p.download_release("9.9.9"))
    assert answer == {"ok": False, "error": "no download folder"}
    assert wire.asked == [_api("9.9.9")] and os.listdir(home) == []


@pytest.mark.parametrize("package", [None, "not json", json.dumps(["3.4.2"]), json.dumps({"name": "x"}), json.dumps({"version": 3})])
def test_without_a_readable_installed_version_nothing_is_downloaded(tmp_path, monkeypatch, wire, package):
    p, _ = _installed(tmp_path, monkeypatch)
    package_json = tmp_path / "plugin" / "package.json"
    package_json.unlink()
    if package is not None:
        package_json.write_text(package)
    answer = asyncio.run(p.download_release("9.9.9"))
    assert answer == {"ok": False, "error": "version_unknown"}
    assert wire.asked == []


@pytest.mark.parametrize("version", ["latest", "v9.9.9", "9.9.9/../x", "", None, 7, {"version": "v9.9.9"}])
def test_what_is_not_a_bare_version_is_refused(tmp_path, monkeypatch, wire, version):
    p, _ = _installed(tmp_path, monkeypatch)
    answer = asyncio.run(p.download_release(version))
    assert answer == {"ok": False, "error": "version_unknown"}
    assert wire.asked == []


def test_versions_rank_as_semver_orders_them():
    ordered = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2",
               "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0", "1.0.1", "1.2.0", "2.0.0"]
    ranks = [release_download.version_rank(v) for v in ordered]
    assert ranks == sorted(ranks) and len(set(ranks)) == len(ranks)
    assert release_download.version_rank("v1.0.0+build.1") == release_download.version_rank("1.0.0")
    for text in ("", "1.0", "1.0.0.0", "v", None, 3):
        assert release_download.version_rank(text) is None


def test_a_pre_release_is_a_version_with_a_pre_release_part():
    assert [release_download.pre_release(t) for t in ("v3.5.0-beta.1", "3.5.0-rc.1", "v3.5.0", "v3.5.0+build.2", "latest", None)] == [
        True, True, False, False, False, False]


def test_a_name_lookup_that_takes_too_long_ends_the_download_inside_its_time_limit(tmp_path, monkeypatch):
    monkeypatch.setattr(http.client, "HTTPSConnection", HTTPS)
    lookup = SlowLookup()
    monkeypatch.setattr(secure_http, "_lookup", lookup)
    monkeypatch.setattr(edition_methods, "_DOWNLOAD_TOTAL_S", 0.3)
    began = time.monotonic()
    try:
        with pytest.raises(urllib.error.URLError, match="name lookup past the time limit"):
            _get(tmp_path)
    finally:
        lookup.released.set()
    assert lookup.asked == [("github.com", 443)]
    assert os.listdir(tmp_path) == []
    assert time.monotonic() - began < 2


def test_the_download_says_why_it_gave_up(tmp_path, monkeypatch):
    monkeypatch.setattr(http.client, "HTTPSConnection", HTTPS)
    lookup = SlowLookup()
    monkeypatch.setattr(secure_http, "_lookup", lookup)
    monkeypatch.setattr(edition_methods, "_DOWNLOAD_TOTAL_S", 0.3)
    monkeypatch.setattr(edition_methods, "_download_folder", lambda: str(tmp_path))
    try:
        answer = asyncio.run(edition_methods._saved(_release("v9.9.9"), NAME, _sha(b"PKzip")))
    finally:
        lookup.released.set()
    assert answer == {"ok": False, "error": "timed-out"}


@pytest.mark.parametrize("error, code", [
    (ValueError("download exceeds the size cap"), "download exceeds the size cap"),
    (edition_methods.DigestError("digest_mismatch"), "digest_mismatch"),
    (urllib.error.URLError(TimeoutError("past")), "timed-out"),
    (urllib.error.URLError(ConnectionRefusedError()), "offline"),
    (urllib.error.HTTPError(ASSET, 404, "Not Found", {}, None), "network"),
    (http.client.RemoteDisconnected("closed"), "offline"),
    (PermissionError("read-only"), "not_saved"),
    (RuntimeError("other"), "failed"),
])
def test_a_download_that_saved_nothing_answers_a_code_for_its_cause(tmp_path, monkeypatch, error, code):
    def fails(*_):
        raise error
    monkeypatch.setattr(edition_methods, "_download_folder", lambda: str(tmp_path))
    monkeypatch.setattr(edition_methods, "_download_to", fails)
    answer = asyncio.run(edition_methods._saved(_release("v9.9.9"), NAME, _sha(b"PKzip")))
    assert answer == {"ok": False, "error": code}
