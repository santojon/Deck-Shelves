"""The methods only this edition has: the device and library probes, the settings file of the tab
plugin, the shortcut tags, the wishlist of the signed-in account, how many people play an app and
the download of an update."""
import asyncio
import base64
import hashlib
import hmac
import http.client
import json
import os
import sqlite3
import sys
import tempfile
import time
import urllib.request
import urllib.error
import urllib.parse
from contextlib import closing
from typing import Any, Dict, Iterator, List, Optional, Tuple

from plugin_host import logger

from paths import _steam_install_candidates
from client_channel import read_client_channel
from css_themes import read_css_loader_themes
from display_state import read_display_state
from perf_probe import read_perf_snapshot
from hardware_info import get_device_identity as _device_identity
from library_location import get_library_locations as _library_locations
from peripherals import get_bluetooth_state as _bt_state, get_audio_state as _audio_state
from shortcuts import shortcut_tags as _shortcut_tags
from ttl_cache import TtlCache, wants_force
from secure_http import _WISHLIST_TOTAL_S, CheckedRedirects, DeadlineHTTPS, _capped, _fetch_json_page, _redact_secrets, arriving, failure_of
from release_download import ReleaseRedirects, _expected_sha256, DigestError, installed_version, newer_refusal, pre_release, release_address, release_package
from tab_settings import read_settings as _tab_settings
from steam_session import _STEAM_ID64_BASE, _requested_steam_id64, aes_128_cbc, bcrypt_aes_gcm_decrypt, dpapi_unprotect, get_steam_id64, macos_safe_storage_password

# Cached briefly: the visibility rules call these probes on every shelf evaluation.
_PERF_CACHE = TtlCache(5.0, read_perf_snapshot)
_BLUETOOTH_CACHE = TtlCache(10.0, _bt_state)
_AUDIO_CACHE = TtlCache(10.0, _audio_state)


_DOWNLOAD_MAX_BYTES = 200 * 1024 * 1024
# No request, read or redirect of the download starts past the total, and no wait on the network
# lasts longer than the step. The release is asked for again within one step before that, so the
# answer reaches the renderer before the Backend port's own 60 s ceiling.
_DOWNLOAD_TOTAL_S = 45
_DOWNLOAD_STEP_S = 10
_ONE_DOWNLOAD = asyncio.Lock()


def _release_opener(deadline: float) -> urllib.request.OpenerDirector:
    return urllib.request.build_opener(DeadlineHTTPS(deadline), ReleaseRedirects(deadline))


def _stream_to(resp, f, digest, deadline: float) -> None:
    total = 0
    for piece in arriving(resp, deadline):
        total += len(piece)
        if total > _DOWNLOAD_MAX_BYTES:
            raise ValueError("download exceeds the size cap")
        digest.update(piece)
        f.write(piece)


def _remove(path: str) -> None:
    try:
        os.remove(path)
    except OSError:
        pass


def _names(name: str) -> Iterator[str]:
    """The asked name, then `<stem>-2.zip`, `<stem>-3.zip` and on."""
    stem, extension = os.path.splitext(name)
    yield name
    for n in range(2, 100):
        yield f"{stem}-{n}{extension}"


def _free_name(folder: str, name: str) -> str:
    """Claims the first of the names that no file, folder or link in the folder holds yet."""
    for candidate in _names(name):
        path = os.path.join(folder, candidate)
        try:
            os.close(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
        except FileExistsError:
            continue
        return path
    raise FileExistsError("no free name for the download")


def _keep(part: str, folder: str, name: str) -> str:
    """Moves the verified file to a free name, never over a file the user already has."""
    dest = _free_name(folder, name)
    try:
        os.replace(part, dest)
    except OSError:
        _remove(dest)
        raise
    return dest


def _download_to(url: str, folder: str, name: str, sha256: str = "") -> str:
    """Blocking download (run off the asyncio loop) into a temporary file of its own beside the
    destination, made without following a link. Each redirect must stay on a release host over
    HTTPS, the size and the time are capped, and only a body whose SHA-256 matches the release
    digest is kept, under a name no file holds."""
    expected = _expected_sha256(sha256)
    deadline = time.monotonic() + _DOWNLOAD_TOTAL_S
    req = urllib.request.Request(url, headers={"Accept": "application/octet-stream", "User-Agent": "Deck-Shelves"})
    handle, part = tempfile.mkstemp(prefix=f"{name}.", suffix=".part", dir=folder)
    try:
        digest = hashlib.sha256()
        with os.fdopen(handle, "wb") as f, _release_opener(deadline).open(req, timeout=_DOWNLOAD_STEP_S) as resp:
            _stream_to(resp, f, digest, deadline)
        if not hmac.compare_digest(digest.hexdigest(), expected):
            raise DigestError("digest_mismatch")
        return _keep(part, folder, name)
    finally:
        _remove(part)


def _log(level: str, message: str) -> None:
    try:
        getattr(logger, level)(message)
    except Exception:
        pass


# The renderer's lines this log keeps: its warnings and errors and how far each start got, and its
# debug lines while the detailed log is on, each one printable line cut short, and a bounded number
# of each while the backend runs. The plugin's log is kept at the info level, so a debug line is
# written there as info, marked.
_RENDERER_LEVELS = {"debug": "info", "info": "info", "warn": "warning", "error": "error"}
_RENDERER_LINE_CHARS = 400
_RENDERER_LINES = {"debug": 3000, "others": 300}
_renderer_lines: Dict[str, int] = {}


def _renderer_line(given: Dict[str, Any]) -> Optional[Tuple[str, str]]:
    level, text = _RENDERER_LEVELS.get(given.get("level")), given.get("text")
    if level is None or not isinstance(text, str):
        return None
    printable = "".join(c if c.isprintable() else " " for c in text[:_RENDERER_LINE_CHARS])
    mark = "debug: " if given.get("level") == "debug" else ""
    return level, f"Deck Shelves renderer: {mark}{printable}"


def _keep_renderer_line(given: Dict[str, Any]) -> bool:
    line = _renderer_line(given)
    if line is None:
        return False
    kind = "debug" if given.get("level") == "debug" else "others"
    if _renderer_lines.get(kind, 0) >= _RENDERER_LINES[kind]:
        return False
    _renderer_lines[kind] = _renderer_lines.get(kind, 0) + 1
    _log(*line)
    return True


async def _pre_releases_wanted(plugin: Any) -> bool:
    """Whether the user's settings ask for pre-releases. The plugin class gets the core's
    `get_settings`; a class without it, or a read that fails, asks for none."""
    read = getattr(plugin, "get_settings", None)
    try:
        settings = await read() if read else {}
    except Exception:
        return False
    return isinstance(settings, dict) and settings.get("betaChannelEnabled") is True


def _release_answer(address: str) -> Any:
    """The release as GitHub's API gives it now: one HTTPS GET within the step, no redirect
    followed, its answer capped."""
    deadline = time.monotonic() + _DOWNLOAD_STEP_S
    req = urllib.request.Request(address, headers={"Accept": "application/vnd.github+json", "User-Agent": "Deck-Shelves"})
    opener = urllib.request.build_opener(DeadlineHTTPS(deadline), CheckedRedirects(deadline))
    with opener.open(req, timeout=_DOWNLOAD_STEP_S) as resp:
        return json.loads(_capped(resp, deadline).decode("utf-8"))


def _release_refusal(release: Any, pre_releases: bool) -> str:
    """Why the release as GitHub gave it may not be fetched; "" when its package may."""
    if not isinstance(release, dict) or release.get("draft") is not False:
        return "no_package"
    if release.get("prerelease") is not False and not pre_releases:
        return "pre_release_off"
    return "" if release_package(release) else "no_package"


def _download_folder() -> Optional[str]:
    """Downloads, else the desktop; never the home folder itself."""
    for candidate in ("~/Downloads", "~/Desktop"):
        folder = os.path.expanduser(candidate)
        if os.path.isdir(folder):
            return folder
    return None


def _download_failure(error: Exception) -> str:
    """The code a download that saved nothing answers: a refusal's own words, `timed-out` or
    `offline` when the network gave no answer, `network` for any other failed request, and
    `not_saved` when the file could not be written."""
    if isinstance(error, ValueError):
        return str(error)
    if isinstance(error, (urllib.error.URLError, http.client.HTTPException, ConnectionError, TimeoutError)):
        reason = failure_of(error)
        return "network" if reason == "failed" else reason
    return "not_saved" if isinstance(error, OSError) else "failed"


async def _release_saved(address: str, pre_releases: bool) -> Dict[str, Any]:
    """Asks for the release again and saves its package, as the answer names and sums it."""
    try:
        release = await asyncio.to_thread(_release_answer, address)
    except Exception as e:
        _log("error", f"download_release failed: {_redact_secrets(str(e))}")
        return {"ok": False, "error": _download_failure(e)}
    refused = _release_refusal(release, pre_releases)
    if refused:
        return {"ok": False, "error": refused}
    return await _saved(*release_package(release))


async def _one_download(address: str, pre_releases: bool) -> Dict[str, Any]:
    """A second call while a download runs saves nothing."""
    if _ONE_DOWNLOAD.locked():
        return {"ok": False, "error": "busy"}
    async with _ONE_DOWNLOAD:
        return await _release_saved(address, pre_releases)


async def _saved(url: str, name: str, sha256: Any) -> Dict[str, Any]:
    folder = _download_folder()
    if folder is None:
        return {"ok": False, "error": "no download folder"}
    try:
        loop = asyncio.get_event_loop()
        saved = await loop.run_in_executor(None, _download_to, url, folder, name, sha256)
    except Exception as e:
        _log("error", f"download_release failed: {_redact_secrets(str(e))}")
        return {"ok": False, "error": _download_failure(e)}
    _log("info", f"download_release saved: {saved}")
    return {"ok": True, "path": saved}


def _shortcut_tags_of(requested: Optional[str]) -> Dict[str, Any]:
    sid64 = get_steam_id64(requested)
    if not sid64:
        return {"ok": False, "error": "no Steam account found"}
    account = str(int(sid64) - _STEAM_ID64_BASE)
    for root in _steam_install_candidates():
        path = os.path.join(root, "userdata", account, "config", "shortcuts.vdf")
        if not os.path.isfile(path):
            continue
        try:
            return {"ok": True, "tags": _shortcut_tags(path)}
        except Exception as e:
            logger.info(f"get_shortcut_tags: unreadable shortcuts file ({type(e).__name__})")
            return {"ok": False, "error": "unreadable shortcuts file"}
    return {"ok": True, "tags": {}}


# The session's cookie and everything that reads or decrypts it are module functions, never members
# of the plugin class: the loader offers that class to every script of the renderer.

def _cookie_stores() -> List[str]:
    """Steam's Chromium cookie databases that exist on this machine."""
    paths = [
        os.path.join(root, "config", "htmlcache", "Default", "Cookies")
        for root in _steam_install_candidates()
    ]
    return [path for path in paths if os.path.exists(path)]


# Only the store's and the community's own hosts; the oldest row first, so one database always
# gives the same cookie.
_SESSION_COOKIE_QUERY = (
    "SELECT encrypted_value FROM cookies WHERE name = 'steamLoginSecure' AND host_key IN "
    "('store.steampowered.com', '.steampowered.com', 'steamcommunity.com', '.steamcommunity.com') "
    "ORDER BY rowid LIMIT 1"
)


def _encrypted_session_cookie(path: str) -> bytes:
    with closing(sqlite3.connect(f"file:{path}?immutable=1", uri=True, timeout=3)) as con:
        row = con.execute(_SESSION_COOKIE_QUERY).fetchone()
    return bytes(row[0]) if row and row[0] else b""


def _session_cookie_in(path: str) -> str:
    try:
        encrypted = _encrypted_session_cookie(path)
        return _decrypt_chromium_cookie(encrypted) if encrypted else ""
    except Exception:
        return ""


def _session_cookie() -> str:
    """The signed-in session's cookie from the first of Steam's cookie stores that holds it,
    decrypted. Fail-soft: "" when nothing is readable, so callers use the unauthenticated path."""
    for path in _cookie_stores():
        value = _session_cookie_in(path)
        if value:
            return value
    return ""


def _session_token(account: str) -> str:
    """The JWT of the session's cookie (`<SteamID64>||<token>`, URL-encoded), only when the cookie
    is the account's own; "" otherwise."""
    owner, _, token = urllib.parse.unquote(_session_cookie()).partition("||")
    return token.strip() if owner == account else ""


def _decrypt_chromium_cookie(ev: bytes) -> str:
    """Decrypt a Chromium `encrypted_value`, dispatched by OS (Steam's CEF
    stores cookies exactly like Chrome). Linux (SteamOS / Deck) is the
    primary path; macOS takes the password from the Keychain "Safe Storage"
    item; Windows (v10 = AES-256-GCM with a DPAPI-wrapped key in Local
    State) unwraps the key through the system. Always fail-soft."""
    try:
        if not ev:
            return ""
        if ev[:3] not in (b"v10", b"v11"):
            return ev.decode("utf-8", errors="replace")
        return _decrypt_on_this_system(ev[3:])
    except Exception:
        return ""


def _decrypt_on_this_system(body: bytes) -> str:
    if sys.platform.startswith("linux"):
        return aes_128_cbc(b"peanuts", 1, body)
    if sys.platform == "darwin":
        return _decrypt_macos(body)
    if sys.platform == "win32":
        return _decrypt_windows_gcm(body)
    return ""


def _decrypt_macos(body: bytes) -> str:
    pw = macos_safe_storage_password()
    if not pw:
        return ""
    return aes_128_cbc(pw, 1003, body)


def _decrypt_windows_gcm(body: bytes) -> str:
    """Windows v10 cookie = AES-256-GCM: nonce(12) + ciphertext + tag(16),
    keyed by a DPAPI-wrapped key in the profile's Local State. Uses native CNG
    via ctypes (no crypto dependency). Fail-soft — '' → public path. NOTE:
    implemented from the Chromium spec but not verified on a real Windows Steam
    install; the '' fallback keeps online features safe if anything is off."""
    try:
        if len(body) < 12 + 16:
            return ""
        key = _windows_aes_key()
        if not key:
            return ""
        nonce, ciphertext, tag = body[:12], body[12:-16], body[-16:]
        pt = bcrypt_aes_gcm_decrypt(key, nonce, ciphertext, tag)
        return pt.decode("utf-8", errors="replace") if pt else ""
    except Exception:
        return ""


def _windows_aes_key() -> bytes:
    """AES key from the CEF profile's Local State: base64 `os_crypt.
    encrypted_key`, minus the b'DPAPI' prefix, unwrapped via CryptUnprotectData."""
    try:
        roots = _steam_install_candidates()
    except Exception:
        return b""
    for root in roots:
        key = _local_state_key(os.path.join(root, "config", "htmlcache", "Local State"))
        if key:
            return key
    return b""


def _local_state_key(local_state: str) -> bytes:
    if not os.path.exists(local_state):
        return b""
    try:
        with open(local_state, encoding="utf-8") as f:
            enc = json.load(f).get("os_crypt", {}).get("encrypted_key")
        raw = base64.b64decode(enc) if enc else b""
        return dpapi_unprotect(raw[5:]) if raw[:5] == b"DPAPI" else b""
    except Exception:
        return b""


_WISHLIST_URL = "https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid={}"
def _wishlist_empty() -> Dict[str, Any]:
    return {"ok": False, "error": "wishlist empty or private (no auth)"}


async def _wishlist_items(url: str, deadline: float) -> Tuple[bool, Any]:
    """Whether the answer was a 200, and its items."""
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0"})
    status, data = await asyncio.to_thread(_fetch_json_page, req, deadline)
    if status != 200:
        return False, []
    return True, data.get("response", {}).get("items", [])


def _wishlist_listed(items: Any, authed: bool) -> Dict[str, Any]:
    ids: List[int] = [int(it["appid"]) for it in items if it.get("appid")]
    return {"ok": True, "ids": ids, "count": len(ids), "authed": authed}


def _wishlist_failed(error: Exception) -> Dict[str, Any]:
    msg = _redact_secrets(str(error))
    _log("error", f"get_wishlist failed: {msg}")
    return {"ok": False, "error": msg, "failure": failure_of(error)}


async def _wishlist_of(steam_id64: str) -> Dict[str, Any]:
    deadline = time.monotonic() + _WISHLIST_TOTAL_S
    base_url = _WISHLIST_URL.format(steam_id64)
    answered, items = await _wishlist_items(base_url, deadline)
    if answered and items:
        return _wishlist_listed(items, False)
    # Retry with the cookie JWT for a private wishlist, and only for the account the session is.
    jwt = await asyncio.to_thread(_session_token, steam_id64)
    if not jwt:
        return _wishlist_empty()
    # This endpoint ignores Bearer auth and only honours access_token as a query param; error paths redact it.
    answered, items = await _wishlist_items(f"{base_url}&access_token={urllib.parse.quote(jwt)}", deadline)
    return _wishlist_listed(items, True) if answered else _wishlist_empty()


_PLAYERS_URL = "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid={}"
_PLAYERS_TOTAL_S = 10
# Above it are the ids the client gives the games that are not Steam's.
_LARGEST_STEAM_APP_ID = 2**31 - 1


def _steam_app_id(asked: Any) -> Optional[int]:
    return asked if type(asked) is int and 0 < asked <= _LARGEST_STEAM_APP_ID else None


def _player_answer(app_id: int) -> Dict[str, Any]:
    req = urllib.request.Request(
        _PLAYERS_URL.format(app_id), headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0"})
    try:
        status, body = _fetch_json_page(req, time.monotonic() + _PLAYERS_TOTAL_S)
    except Exception as e:
        # Steam answers an app it does not count with an error status.
        return {"ok": False, "failure": failure_of(e)}
    return {"ok": status == 200, "body": body}


# The methods this edition adds for the renderer, by the kinds the core gives its own: `read`
# changes nothing, `write` adds a line to the plugin's log, `files` reads the tab plugin's settings
# and `network` asks a server, the release's package being saved once its digest matches. The
# loader offers every public method of the class below, so one that is not here fails the tests.
EDITION_METHODS: dict[str, str] = {
    "get_css_loader_themes": "read",
    "get_client_channel": "read",
    "get_display_state": "read",
    "get_device_identity": "read",
    "get_library_locations": "read",
    "get_perf_snapshot": "read",
    "get_bluetooth_state": "read",
    "get_audio_state": "read",
    "read_tab_settings": "files",
    "download_release": "network",
    "plugin_version": "read",
    "log_line": "write",
    "get_shortcut_tags": "read",
    "get_wishlist": "network",
    "get_player_count": "network",
}


class EditionMethods:
    # The folder main.py runs from, where the package's package.json says the installed version.
    plugin_folder: Optional[str] = None

    async def get_css_loader_themes(self, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(read_css_loader_themes)

    async def get_client_channel(self, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(read_client_channel)

    async def get_display_state(self, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(read_display_state)

    async def get_device_identity(self, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(_device_identity)

    async def get_library_locations(self, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(_library_locations)

    async def get_perf_snapshot(self, force: Any = False, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(_PERF_CACHE.get, wants_force(force, **kwargs))

    async def get_bluetooth_state(self, force: Any = False, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(_BLUETOOTH_CACHE.get, wants_force(force, **kwargs))

    async def get_audio_state(self, force: Any = False, *args, **kwargs) -> Dict[str, Any]:
        return await asyncio.to_thread(_AUDIO_CACHE.get, wants_force(force, **kwargs))

    async def read_tab_settings(self, name: Any = "", *args, **kwargs) -> Dict[str, Any]:
        """The tab plugin's settings files, and the text of the one named, else the live one."""
        asked = name.get("name", "") if isinstance(name, dict) else name or kwargs.get("name", "")
        return await asyncio.to_thread(_tab_settings, asked)

    async def download_release(self, version: Any = "", *args, **kwargs) -> Dict[str, Any]:
        # Only a version newer than the installed one is fetched, a pre-release only while the user
        # asked for them. GitHub is asked for that version's release again, and the package's
        # address, name and digest come from its answer: without a matching SHA-256 nothing is
        # saved.
        asked = version.get("version") if isinstance(version, dict) else version or kwargs.get("version")
        address = release_address(asked)
        if not address:
            return {"ok": False, "error": "version_unknown"}
        tag = address.rsplit("/", 1)[1]
        refused = newer_refusal(tag, installed_version(self.plugin_folder))
        wanted = await _pre_releases_wanted(self)
        if not refused and pre_release(tag) and not wanted:
            refused = "pre_release_off"
        if refused:
            return {"ok": False, "error": refused}
        return await _one_download(address, wanted)

    async def plugin_version(self, *args, **kwargs) -> str:
        """The version the package's package.json says, the one the loader shows; "" unread."""
        return installed_version(self.plugin_folder)

    async def log_line(self, level: Any = "", text: Any = "", *args, **kwargs) -> bool:
        """One line of the renderer's log in the plugin's own: the renderer's console does not reach
        the device's journal."""
        given = level if isinstance(level, dict) else {"level": level, "text": text, **kwargs}
        return _keep_renderer_line(given)

    async def get_shortcut_tags(self, *args, **kwargs) -> Dict[str, Any]:
        """Tags on the logged-in account's non-Steam shortcuts, `{appid: [tag]}`."""
        requested = _requested_steam_id64(args[0] if args else kwargs)
        return await asyncio.to_thread(_shortcut_tags_of, requested)

    async def get_player_count(self, appid: Any = 0, *args, **kwargs) -> Dict[str, Any]:
        """Steam's answer on how many people play an app now; nothing of the user's goes with it."""
        app_id = _steam_app_id(appid.get("appid") if isinstance(appid, dict) else appid)
        if app_id is None:
            return {"ok": False, "failure": "refused"}
        return await asyncio.to_thread(_player_answer, app_id)

    async def get_wishlist(self, community_url: Any = "", *args, **kwargs) -> Dict[str, Any]:
        """Fetch the current user's Steam wishlist appids.

        Uses IWishlistService/GetWishlist/v1/ with the account's SteamID64 (from the
        running client, else the userdata/ directory) — no cookie or login required for public profiles.
        Falls back to the JWT from the Chromium cookie store if the public call fails and the
        session is that account's.
        """
        try:
            steam_id64 = get_steam_id64(_requested_steam_id64(community_url) or _requested_steam_id64(kwargs))
            if not steam_id64:
                return {"ok": False, "error": "could not determine SteamID64 from userdata"}
            return await _wishlist_of(steam_id64)
        except urllib.error.HTTPError as e:
            return {"ok": False, "error": f"HTTP {e.code}"}
        except Exception as e:
            return _wishlist_failed(e)
