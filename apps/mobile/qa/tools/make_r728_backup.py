#!/usr/bin/env python3
"""R-728 phone test fixture (part u728): one "MettleUp backup" (src/backup/backupFormat.ts, as make_r482_backups.py
writes one), dated from the PHONE's day, so the progress screens show each R-728 change whatever day the run is.

  qa-r728-progress.zip  "QA Progress": Push, Pull, Legs, followed.
    70, 69, 68 days ago: bench 80 kg x 5, barbell row 70 kg x 8, squat 110 kg x 5 (3 sets each); body weight 80 kg.
    Yesterday (21:00-22:00 on the phone): dumbbell curl 12 kg x 10, 6 sets only (Biceps rests from it).
    Today (ending two minutes before the phone's now): deadlift 60 kg x 5 (3 sets, the first deadlift ever) and lateral raise
    8 kg x 15 (4 sets, no front or rear shoulder work); body weight 84 kg.
    Three progress photos (the SAMPLE pictures qa/fixtures/sample-progress-*.png, never a real photo), dated
    1 Jun, 1 Aug and 1 Oct 2026.

  Expected (test/tracker/r728ProgressTruth.test.ts has the same rules):
    D-80 Charts, Strength score: "Down from <n> at the end of <last month>: Deadlift is now part of the score, and
         body weight went up from 80 kg to 84 kg."
    D-79 Ready today, Biceps: "... Your workout yesterday gave it 6 sets."; Side shoulders: "... today gave it 4 sets."
    D-77 the front shoulder caps are coloured by the side raises: the note "Shoulder colour includes your side
         shoulders." under the drawing, and a tap on a front cap names Side shoulders.
    C-54 Share before and after: Before 1 Jun, After 1 Oct; the photo in the other slot is greyed out.

Usage: make_r728_backup.py OUT_DIR --today YYYY-MM-DD [--now-ms MS --tz +0530]
"""
import argparse
import datetime as dt
import json
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "..", "fixtures")


def ref(key):
    return "c:" + key


def routine(day_id, day_type, order, name, keys):
    return [day_id, day_type, order, name, [[ref(k), i, 3, 6, 10] for i, k in enumerate(keys)]]


ROUTINES = [
    routine("r728-push", "push", 0, "Push", ["barbell_bench_press", "lateral_raise"]),
    routine("r728-pull", "pull", 1, "Pull", ["barbell_row", "dumbbell_curl"]),
    routine("r728-legs", "legs", 2, "Legs", ["barbell_back_squat", "deadlift"]),
]


def at(day, hour):
    return int(dt.datetime(day.year, day.month, day.day, hour, 0, tzinfo=dt.timezone.utc).timestamp() * 1000)


def workout(today, days_ago, hour, rid, name, day_type, lifts, span=None):
    """lifts = [(key, kg, reps, sets)]; span = (start ms, end ms) instead of `hour` UTC + one hour."""
    day = today - dt.timedelta(days=days_ago)
    start, end = span if span else (at(day, hour), at(day, hour) + 3600_000)
    groups = [[ref(k), [[i + 1, kg, reps] for i in range(sets)]] for k, kg, reps, sets in lifts]
    # w = [groups, date, started, dayType, source, ended, title, notes, easyWeek, routineId]
    return ["w", "r728-%d" % days_ago, [groups, day.isoformat(), start, day_type, "manual", end, name, None, None, rid]]


def spans(today, now_ms, tz):
    """Review fix (R-728 G5): Ready today counts only workouts that ended before now, so the phone's own clock
    places them. Yesterday: 21:00-22:00 on the phone (still resting today). Today: from a minute after the
    phone's midnight (or an hour before now) to two minutes before now."""
    sign = -1 if tz.startswith("-") else 1
    off = sign * (int(tz[-4:-2]) * 3600_000 + int(tz[-2:]) * 60_000)
    midnight = at(today, 0) - off
    start = max(now_ms - 62 * 60_000, midnight + 60_000)
    end = max(now_ms - 2 * 60_000, start + 60_000)
    return (midnight - 3 * 3600_000, midnight - 2 * 3600_000), (start, end)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--today", required=True)
    ap.add_argument("--now-ms", type=int, default=None, help="the phone's clock (date +%%s, times 1000)")
    ap.add_argument("--tz", default="+0000", help="the phone's offset from UTC (date +%%z)")
    a = ap.parse_args()
    today = dt.date.fromisoformat(a.today)
    now_ms = a.now_ms if a.now_ms else at(today, 12)
    yday, tday = spans(today, now_ms, a.tz)
    os.makedirs(a.out, exist_ok=True)
    first = (today - dt.timedelta(days=70)).isoformat()
    items = [
        ["r", "r728-folder", ["QA Progress", 1, ROUTINES, 1, None, json.dumps({"startISO": first})]],
        workout(today, 70, 12, "r728-push", "Push", "push", [("barbell_bench_press", 80, 5, 3)]),
        workout(today, 69, 12, "r728-pull", "Pull", "pull", [("barbell_row", 70, 8, 3)]),
        workout(today, 68, 12, "r728-legs", "Legs", "legs", [("barbell_back_squat", 110, 5, 3)]),
        workout(today, 1, 12, "r728-pull", "Pull", "pull", [("dumbbell_curl", 12, 10, 6)], yday),
        workout(today, 0, 1, "r728-legs", "Legs", "legs", [("deadlift", 60, 5, 3), ("lateral_raise", 8, 15, 4)], tday),
        ["b", (today - dt.timedelta(days=70)).isoformat(), [80.0]],
        ["b", today.isoformat(), [84.0]],
        ["u", "me", ["QA Progress", 30, 175, "strength", "intermediate", "", "2026-01-01", 2600, 150, 300, 80, "metric", "en"]],
    ]
    pics = []
    for i, (date, sample) in enumerate([("2026-06-01", 1), ("2026-08-01", 2), ("2026-10-01", 1)]):
        with open(os.path.join(FIX, "sample-progress-%d.png" % sample), "rb") as f:
            pic = f.read()
        pid = "r728-photo-%d" % (i + 1)
        made = at(dt.date.fromisoformat(date), 12)
        pics.append(({"kind": "progress", "id": pid, "file": "photos/progress-%s.png" % pid, "date": date, "createdAt": made, "bytes": len(pic)}, pic))
    backup = {
        "format": "mettleup-backup",
        "formatVersion": 1,
        "app": "MettleUp",
        "appVersion": "0.77.0",
        "packVersion": 1,
        "createdAt": today.isoformat() + "T06:00:00.000Z",
        "units": "metric",
        "counts": {"workouts": 5, "folders": 1, "routines": 3, "ownExercises": 0, "bodyWeights": 2, "measurements": 0, "photos": len(pics)},
        "items": items,
        "hiddenExercises": [],
        "libraryEdits": [],
        "meta": {},
        "rows": {},
        "settings": {"forgeai-settings": {"unitSystem": "metric", "language": "en"}},
        "photos": [p for p, _ in pics],
    }
    out = os.path.join(a.out, "qa-r728-progress.zip")
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_STORED) as z:
        for p, pic in pics:
            z.writestr(p["file"], pic)
        z.writestr("backup.json", json.dumps(backup, ensure_ascii=False))
    print("qa-r728-progress.zip")


if __name__ == "__main__":
    main()
