#!/usr/bin/env python3
"""R-1043 (13 Dec 2026): date a fixed Hevy .csv fixture from the PHONE's day, so a phone test sees the same gaps
whatever day it runs.

Why: qa-r951.csv had its newest workout on a fixed 1 Nov 2026. On 13 Dec that workout turned 42 days old, the
app's 6-week break rule (R-576) set a lighter start, and the box the tests check ("Previous 900 kg · Target ...")
was gone (owner runs 49051912514 u957, 49051917125 u951). make_uat_hevy.py and make_r482_backups.py already date
their files from the phone; this does the same for the hand-written ones.

Every "D Mon YYYY" date on or after --from moves by (today - ref) days; older dates stay (qa-r951.csv keeps its
2024 record, which the tests check as a stale one). `ref` is the day the fixture's gaps were meant for.

usage: shift_hevy_dates.py SRC DST --ref YYYY-MM-DD --today YYYY-MM-DD [--from YYYY-MM-DD] [--say YYYY-MM-DD]
--say prints the app's short date (lib/date.ts tinyDateWithYear: "29 Nov", or "29 Nov 2026" in another year) of
that original date after the move, with "." for each space, ready for a flow's regex.
"""
import argparse
import datetime as dt
import re

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
DATE = re.compile(r"\b(\d{1,2}) (" + "|".join(MONTHS) + r") (\d{4})\b")


def main() -> None:
    a = argparse.ArgumentParser()
    a.add_argument("src")
    a.add_argument("dst")
    a.add_argument("--ref", required=True)
    a.add_argument("--today", required=True)
    a.add_argument("--from", dest="since", default="2026-01-01")
    a.add_argument("--say")
    o = a.parse_args()
    today = dt.date.fromisoformat(o.today)
    shift = today - dt.date.fromisoformat(o.ref)
    since = dt.date.fromisoformat(o.since)

    def moved(d: dt.date) -> dt.date:
        return d + shift if d >= since else d

    def sub(m: re.Match) -> str:
        d = moved(dt.date(int(m.group(3)), MONTHS.index(m.group(2)) + 1, int(m.group(1))))
        return f"{d.day} {MONTHS[d.month - 1]} {d.year}"

    with open(o.src, encoding="utf-8", newline="") as f:
        text = f.read()
    with open(o.dst, "w", encoding="utf-8", newline="") as f:
        f.write(DATE.sub(sub, text))
    if o.say:
        d = moved(dt.date.fromisoformat(o.say))
        said = f"{d.day} {MONTHS[d.month - 1]}" + ("" if d.year == today.year else f" {d.year}")
        print(said.replace(" ", "."))


if __name__ == "__main__":
    main()
