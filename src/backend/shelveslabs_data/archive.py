"""A ZIP file of stored entries, written byte for byte as the TypeScript side writes it, and a
reader that takes stored and deflated entries within limits. Everything read is untrusted: names,
sizes and attributes are checked before any byte is used."""

import re
import struct
import zlib
from dataclasses import dataclass

from .answers import Refused

FILE = 16 << 20
UNPACKED = 64 << 20
ENTRIES = 1000
RATIO = 100

# Names in UTF-8, every entry stored, and a fixed time, so one capture always gives the same bytes.
UTF8_NAMES = 0x0800
DOS_DATE = 0x21
SYMLINK = 0o120000


def _common(name: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(data)
    return struct.pack(
        "<HHHHHIIIHH", 20, UTF8_NAMES, 0, 0, DOS_DATE, crc, len(data), len(data), len(name), 0
    )


def write_zip(files: list[tuple[str, bytes]]) -> bytes:
    """A ZIP file holding the files in the order given."""
    local, central, offset = bytearray(), bytearray(), 0
    for path, data in files:
        name = path.encode("utf-8")
        head = struct.pack("<I", 0x04034B50) + _common(name, data)
        local += head + name + data
        rest = struct.pack("<HHHII", 0, 0, 0, 0, offset)
        central += struct.pack("<IH", 0x02014B50, 20) + _common(name, data) + rest + name
        offset += len(head) + len(name) + len(data)
    count = len(files)
    end = struct.pack("<IHHHHIIH", 0x06054B50, 0, 0, count, count, len(central), offset, 0)
    return bytes(local + central + end)


@dataclass(frozen=True)
class Member:
    path: str
    method: int
    flags: int
    packed: int
    size: int
    offset: int
    unix_mode: int


def _find_end(data: bytes) -> int:
    return data.rfind(b"PK\x05\x06", max(0, len(data) - 65_557), max(0, len(data) - 18))


def _name(raw: bytes) -> str:
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return "\x00"


def _member_at(data: bytes, at: int) -> tuple[Member, int]:
    if at + 46 > len(data) or data[at : at + 4] != b"PK\x01\x02":
        raise Refused("bad-entry", at=at)
    made, flags, method = data[at + 5], *struct.unpack_from("<HH", data, at + 8)
    packed, size, name_length, extra, comment = struct.unpack_from("<IIHHH", data, at + 20)
    external, offset = struct.unpack_from("<II", data, at + 38)
    path = _name(data[at + 46 : at + 46 + name_length])
    mode = external >> 16 if made == 3 else 0
    member = Member(path, method, flags, packed, size, offset, mode)
    return member, at + 46 + name_length + extra + comment


def _members(data: bytes) -> list[Member]:
    end = _find_end(data)
    if end < 0:
        raise Refused("unknown-format")
    (count,) = struct.unpack_from("<H", data, end + 10)
    if count > ENTRIES:
        raise Refused("too-large", entries=count)
    (at,) = struct.unpack_from("<I", data, end + 16)
    found = []
    for _ in range(count):
        member, at = _member_at(data, at)
        found.append(member)
    return found


def bad_path(path: str) -> Refused | None:
    """Why a path cannot be an entry: absolute, with `..`, an empty part or a backslash."""
    wrong = "\\" in path or re.match(r"[A-Za-z]:", path) is not None or "\x00" in path
    if wrong or any(part in ("", "..") for part in path.split("/")):
        return Refused("bad-path", path=path)
    return None


def _refused(member: Member) -> Refused | None:
    if member.unix_mode & 0o170000 == SYMLINK:
        return Refused("bad-path", path=member.path)
    if member.flags & 1:
        return Refused("bad-entry", path=member.path)
    if member.packed > 0 and member.size / member.packed > RATIO:
        return Refused("too-large", path=member.path)
    return bad_path(member.path)


def _check(found: list[Member]) -> None:
    if len({member.path for member in found}) != len(found):
        raise Refused("bad-entry", reason="duplicate")
    unpacked = sum(member.size for member in found)
    if unpacked > UNPACKED:
        raise Refused("too-large", unpacked=unpacked)
    refusal = next(filter(None, map(_refused, found)), None)
    if refusal:
        raise refusal


def _inflate(packed: bytes, cap: int) -> bytes:
    stream = zlib.decompressobj(-15)
    try:
        out = stream.decompress(packed, cap + 1)
    except zlib.error as error:
        raise Refused("bad-entry", reason="deflate") from error
    if len(out) > cap:
        raise Refused("too-large", size=len(out))
    if not stream.eof:
        raise Refused("bad-entry", reason="deflate")
    return out


def _contents(data: bytes, member: Member) -> bytes:
    at = member.offset
    if at + 30 > len(data) or data[at : at + 4] != b"PK\x03\x04":
        raise Refused("bad-entry", path=member.path)
    name_length, extra = struct.unpack_from("<HH", data, at + 26)
    start = at + 30 + name_length + extra
    packed = data[start : start + member.packed]
    if member.method == 8:
        return _inflate(packed, member.size)
    if member.method == 0 and len(packed) == member.size:
        return packed
    raise Refused("bad-entry", path=member.path)


def read_zip(data: bytes) -> list[tuple[str, bytes]]:
    """The entries of a ZIP file, in order, or the refusal."""
    found = _members(data)
    _check(found)
    return [(member.path, _contents(data, member)) for member in found]
