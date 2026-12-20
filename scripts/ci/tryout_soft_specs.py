#!/usr/bin/env python3
"""Every panel check soft in the try-out's checkout (R-1099 12a A2.3, task 2.5; rows TF-060, TF-081, TF-094).

Usage: tryout_soft_specs.py <spec files...>
Rewrites only the files named, in place, in the try-out job's own checkout (never committed): `expect(` becomes
`expect.soft(` and `expect.poll(` becomes `expect.configure({ soft: true }).poll(`, so one round shows every wrong
check of a journey, not only the first (probe run 50532143816: 2 soft errors, retry 0). `expect()`,
`expect.soft(`, `expect.objectContaining(` and the like stay. apps/dashboard/e2e/support.mjs is never touched.
Prints `soft checks: <n> rewrites in <m> files`.
"""
import os
import re
import sys

PLAIN = re.compile(r"(?<![\w.$])expect\((?!\s*\))")
POLL = re.compile(r"(?<![\w.$])expect\.poll\(")
NEVER = ("support.mjs",)


def soften(text: str) -> tuple[str, int]:
    text, a = PLAIN.subn("expect.soft(", text)
    text, b = POLL.subn("expect.configure({ soft: true }).poll(", text)
    return text, a + b


def main(argv: list[str]) -> int:
    total, files = 0, 0
    for p in argv[1:]:
        if os.path.basename(p) in NEVER:
            continue
        with open(p, encoding="utf-8") as f:
            text = f.read()
        new, n = soften(text)
        if n:
            with open(p, "w", encoding="utf-8", newline="") as f:
                f.write(new)
            total, files = total + n, files + 1
    print(f"soft checks: {total} rewrites in {files} files")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
