#!/usr/bin/env python3
"""Give an UNSIGNED iPhone simulator program its Keychain name (R-915, 28 Dec 2026).

Our simulator builds use CODE_SIGNING_ALLOWED=NO, so the simulator answers -34018 to each Keychain call. Xcode's own
signed simulator builds carry the names in two sections of the program, __TEXT,__entitlements (XML) and
__TEXT,__ents_der (DER). This writes the same two sections into the free room after the program's head. Nothing else of
the program changes. Sign it again afterwards (codesign --force --sign -).

  ios_sim_keys.py <program, arm64 only> <bundle id>
  ios_sim_keys.py --plist <bundle id>        prints the names as a plist
"""
import struct
import sys

SEGMENT_64, SECTION_SIZE = 0x19, 80


def group(bundle):
    return "T." + bundle


def plist(bundle):
    return ('<plist version="1.0"><dict><key>keychain-access-groups</key><array><string>' + group(bundle)
            + "</string></array></dict></plist>").encode()


def tlv(tag, body):
    assert len(body) < 128, "a longer name needs a longer length field"
    return bytes([tag, len(body)]) + body


def der(bundle):
    pair = tlv(0x30, tlv(0x0C, b"keychain-access-groups") + tlv(0x30, tlv(0x0C, group(bundle).encode())))
    return tlv(0x70, b"\x02\x01\x01" + tlv(0xB0, pair))


def add(prog, bundle):
    """PURE. The program with the two sections."""
    magic, _, _, _, ncmds, size = struct.unpack("<6I", prog[:24])
    if magic != 0xFEEDFACF:
        raise ValueError("not a thin 64-bit program")
    at = 32
    for _ in range(ncmds):
        cmd, cmdsize = struct.unpack("<2I", prog[at:at + 8])
        if cmd == SEGMENT_64 and prog[at + 8:at + 24].rstrip(b"\0") == b"__TEXT":
            break
        at += cmdsize
    else:
        raise ValueError("no __TEXT")
    vmaddr, = struct.unpack("<Q", prog[at + 24:at + 32])
    nsects, = struct.unpack("<I", prog[at + 64:at + 68])
    heads = [prog[at + 72 + SECTION_SIZE * k:][:SECTION_SIZE] for k in range(nsects)]
    if any(h[:16].rstrip(b"\0") == b"__entitlements" for h in heads):
        raise ValueError("the names are there already")
    first = min(struct.unpack("<I", h[48:52])[0] for h in heads)
    end = 32 + size
    blobs = [(b"__entitlements", plist(bundle)), (b"__ents_der", der(bundle))]
    new_end = end + SECTION_SIZE * len(blobs)
    if new_end + sum(len(b) for _, b in blobs) > first or any(prog[end:first]):
        raise ValueError(f"no free room: {first - end} bytes")
    rows, data, pos = b"", b"", new_end
    for name, blob in blobs:
        rows += struct.pack("<16s16s2Q8I", name, b"__TEXT", vmaddr + pos, len(blob), pos, 0, 0, 0, 0, 0, 0, 0)
        data += blob
        pos += len(blob)
    tail = at + cmdsize
    out = bytearray(prog[:tail] + rows + prog[tail:end] + data)
    out += bytes(first - len(out)) + prog[first:]
    struct.pack_into("<I", out, 20, size + len(rows))
    struct.pack_into("<I", out, at + 4, cmdsize + len(rows))
    struct.pack_into("<I", out, at + 64, nsects + len(blobs))
    assert len(out) == len(prog)
    return bytes(out)


def main(argv):
    if argv[1] == "--plist":
        print(plist(argv[2]).decode())
        return 0
    with open(argv[1], "rb") as f:
        prog = f.read()
    try:
        out = add(prog, argv[2])
    except ValueError as e:
        print(f"ios_sim_keys: {e}")
        return 1
    with open(argv[1], "wb") as f:
        f.write(out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
