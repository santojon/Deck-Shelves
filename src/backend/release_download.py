"""What the manual-update download may fetch and how its file may be named: the package of this
project's release of a version newer than the installed one, as GitHub's API gives the release
when asked by its tag, from GitHub's hosts, saved under a bare .zip name."""
import json
import os
import re
from typing import Any, Optional, Tuple
from urllib.parse import urlsplit

from secure_http import CheckedRedirects


# The hosts a release asset is served from. The download and each of its redirects stay on them.
_RELEASE_ASSET_HOSTS = ("github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")


def _is_github_asset_url(url: str) -> bool:
    try:
        p = urlsplit(url)
        return p.scheme == "https" and p.netloc.lower() in _RELEASE_ASSET_HOSTS
    except Exception:
        return False


class ReleaseRedirects(CheckedRedirects):
    """Follows a redirect only to a release asset host over HTTPS."""

    refusal = "download redirected off the release hosts"

    def allowed(self, url: str) -> bool:
        return _is_github_asset_url(url)


# A tag or a file name: letters, digits and `._+-`, never starting with a dot. No segment can be
# empty, `.` or `..`, and nothing percent-encoded reaches a server that might decode it.
_SEGMENT = r"[A-Za-z0-9][A-Za-z0-9._+-]*"
_RELEASE_ASSET = re.compile(
    re.escape("https://github.com/santojon/Deck-Shelves/releases/download/") + f"({_SEGMENT})/({_SEGMENT})"
)


_RELEASE_BY_TAG = "https://api.github.com/repos/santojon/Deck-Shelves/releases/tags/"


def release_address(version: Any) -> str:
    """Where GitHub's API answers the release of a version the renderer asks for, by its tag
    `v<version>`; "" for anything that is not a bare version."""
    if not isinstance(version, str) or version.startswith("v") or version_rank(version) is None:
        return ""
    tag = f"v{version}"
    return _RELEASE_BY_TAG + tag if re.fullmatch(_SEGMENT, tag) else ""


def _own_zip(asset: Any, tag: Any) -> Optional[Tuple[str, str, str]]:
    if not isinstance(asset, dict):
        return None
    url, name, digest = asset.get("browser_download_url"), asset.get("name"), asset.get("digest")
    if release_asset(url) != (tag, name) or _safe_zip_name(name) != name:
        return None
    return url, name, digest if isinstance(digest, str) else ""


def release_package(release: Any) -> Optional[Tuple[str, str, str]]:
    """The release's .zip at its own address under the release's tag, with its digest as GitHub
    gives it ("" when it gives none): (address, name, digest); None when the release has none."""
    if not isinstance(release, dict) or not isinstance(release.get("assets"), list):
        return None
    found = (_own_zip(asset, release.get("tag_name")) for asset in release["assets"])
    return next((package for package in found if package), None)


def release_asset(url: Any) -> Optional[Tuple[str, str]]:
    """The tag and the file name of one of this project's release downloads, an address that is
    exactly `https://github.com/santojon/Deck-Shelves/releases/download/<tag>/<name>`; None for
    any other."""
    found = _RELEASE_ASSET.fullmatch(url) if isinstance(url, str) else None
    return (found.group(1), found.group(2)) if found else None


def _safe_zip_name(name: Any) -> str:
    """Reduce a caller-supplied filename to a bare basename ending in .zip so it
    can never escape the download dir (path traversal) or write an executable."""
    if not isinstance(name, str):
        return ""
    base = re.sub(r"[^A-Za-z0-9._-]", "", os.path.basename(name.strip()))
    return base if base.lower().endswith(".zip") else ""


_SHA256_HEX = re.compile(r"[0-9a-f]{64}")


class DigestError(ValueError):
    """A release digest that is missing, malformed, unsupported or does not match; the
    message is a short code the frontend can tell apart from a network error."""


def _expected_sha256(digest: Any) -> str:
    """The lowercase hex from a release asset digest (`sha256:<hex>`, or the bare hex)."""
    if not isinstance(digest, str) or not digest.strip():
        raise DigestError("digest_missing")
    algo, _, value = digest.strip().rpartition(":")
    if algo and algo.lower() != "sha256":
        raise DigestError("digest_unsupported")
    value = value.lower()
    if not _SHA256_HEX.fullmatch(value):
        raise DigestError("digest_invalid")
    return value


_VERSION = re.compile(r"v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?")


def _pre_release_rank(pre: Optional[str]) -> Tuple[Any, ...]:
    # A version without a pre-release ranks above any with one; numeric parts rank below the others.
    if pre is None:
        return (1,)
    return (0, tuple((0, int(part), "") if part.isdigit() else (1, 0, part) for part in pre.split(".")))


def version_rank(text: Any) -> Optional[Tuple[Any, ...]]:
    """A SemVer version's precedence, as a tuple that compares the same way; None for anything else."""
    found = _VERSION.fullmatch(text.strip()) if isinstance(text, str) else None
    if not found:
        return None
    major, minor, patch, pre = found.groups()
    return (int(major), int(minor), int(patch), _pre_release_rank(pre))


def pre_release(text: Any) -> bool:
    """Whether a version is a pre-release (`3.5.0-beta.1`); False for anything that is not a version."""
    rank = version_rank(text)
    return rank is not None and rank[3] != (1,)


def installed_version(folder: Optional[str]) -> str:
    """The plugin's version, from the package.json the package carries beside main.py; "" unread."""
    if not folder:
        return ""
    try:
        with open(os.path.join(folder, "package.json"), encoding="utf-8") as f:
            version = json.load(f).get("version")
    except (OSError, ValueError, AttributeError):
        return ""
    return version if isinstance(version, str) else ""


def newer_refusal(tag: str, installed: str) -> str:
    """Why the release of a tag may not be fetched over the installed version; "" when it is newer."""
    candidate, current = version_rank(tag), version_rank(installed)
    if candidate is None or current is None:
        return "version_unknown"
    return "" if candidate > current else "version_not_newer"
