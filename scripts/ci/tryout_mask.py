#!/usr/bin/env python3
"""Mask phone numbers and emails in a try-out round's screen trees (R-1099 12a A1.9; task 1.11).

    python3 scripts/ci/tryout_mask.py <dir> [--root <repo>] [--no-known]

Rewrites every JSON file under <dir> before any upload: a phone number becomes "[masked phone]" and an email
"[masked email]", unless it is a known test value (a phone or email literal written in apps/mobile/qa/**, .maestro/**
or scripts/ci/qa_*). Only string values change; numbers, bounds, times, weights and gym ids never match. Prints
`masked <n> values`.
"""
from __future__ import annotations

import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

PHONE = re.compile(r"(?<![\d.:/-])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\d.:/-])")
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")


def _phone_key(s: str) -> str:
    return re.sub(r"\D", "", s)[-10:]


def known_values(root: str = ROOT) -> set[str]:
    """Every phone (as its last 10 digits) and email (lower case) written in the phone tests and the qa scripts."""
    files: list[str] = []
    for rel in (os.path.join("apps", "mobile", "qa"), ".maestro"):
        for dirpath, _, names in os.walk(os.path.join(root, rel)):
            files += [os.path.join(dirpath, n) for n in names]
    files += glob.glob(os.path.join(root, "scripts", "ci", "qa_*"))
    out: set[str] = set()
    for p in files:
        if not os.path.isfile(p):
            continue
        try:
            with open(p, encoding="utf-8", errors="replace") as f:
                text = f.read()
        except OSError:
            continue
        out |= {_phone_key(m.group(0)) for m in PHONE.finditer(text)}
        out |= {m.group(0).lower() for m in EMAIL.finditer(text)}
    return out


def mask_text(s: str, known: set[str]) -> tuple[str, int]:
    n = 0

    def phone(m):
        nonlocal n
        if _phone_key(m.group(0)) in known:
            return m.group(0)
        n += 1
        return "[masked phone]"

    def email(m):
        nonlocal n
        if m.group(0).lower() in known:
            return m.group(0)
        n += 1
        return "[masked email]"

    s = EMAIL.sub(email, s)
    s = PHONE.sub(phone, s)
    return s, n


def _walk(x, known: set[str]):
    if isinstance(x, str):
        return mask_text(x, known)
    if isinstance(x, list):
        total, out = 0, []
        for v in x:
            v, k = _walk(v, known)
            out.append(v)
            total += k
        return out, total
    if isinstance(x, dict):
        total, out = 0, {}
        for k, v in x.items():
            v, c = _walk(v, known)
            out[k] = v
            total += c
        return out, total
    return x, 0


def mask_file(path: str, known: set[str]) -> int:
    with open(path, encoding="utf-8", errors="replace") as f:
        raw = f.read()
    try:
        data = json.loads(raw)
    except ValueError:
        new, n = mask_text(raw, known)
        if n:
            with open(path, "w", encoding="utf-8") as f:
                f.write(new)
        return n
    data, n = _walk(data, known)
    if n:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)
    return n


def mask_dir(d: str, known: set[str] | None = None) -> int:
    known = known_values() if known is None else known
    n = 0
    for dirpath, _, names in os.walk(d):
        for name in sorted(names):
            if name.endswith(".json"):
                n += mask_file(os.path.join(dirpath, name), known)
    return n


def main(argv: list[str]) -> int:
    args = argv[1:]
    dirs = [a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or args[i - 1] != "--root")]
    if not dirs:
        print("usage: tryout_mask.py <dir> [--root <repo>] [--no-known]")
        return 2
    root = args[args.index("--root") + 1] if "--root" in args else ROOT
    known = set() if "--no-known" in args else known_values(root)
    n = sum(mask_dir(d, known) for d in dirs if os.path.isdir(d))
    print(f"masked {n} values")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
