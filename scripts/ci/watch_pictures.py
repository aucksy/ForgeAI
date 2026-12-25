#!/usr/bin/env python3
"""R-1167 (plan apple-watch-screens, design.md sections 9 and 10): real pictures of the Apple Watch pages, on a cloud Mac.

    python3 scripts/ci/watch_pictures.py start
    python3 scripts/ci/watch_pictures.py run --app <WatchPictures.app> --out <folder> [--only W01,W13] [--sizes 40mm,46mm]
    python3 scripts/ci/watch_pictures.py same --old <folder> --new <folder> [<folder>] --changed W29 --added W70 --sizes 40mm,46mm

`start` finds (or makes) the first watch simulator, starts its boot and returns at once. `run` installs the picture app
(apps/mobile/targets/watch-pictures) on 3 watch sizes and takes all pictures of NAMES on each (or only the ones that are named). The app writes one line
"READY <name> <json>" with the place of each text and box; no line with exactly this name = no picture. The checks read
the pictures; their finds stand in report.md and never make the job red. Red only when no picture was made, or when the
picture made wrong on purpose (X01-broken) is not found to be wrong: then the checks are blind.
`same` needs no simulator: it compares the folders of two runs and ends with 1 when an old page is not as it was (R-1273).
Self-test of the checks: python3 -m unittest discover -s scripts/ci -p 'test_watch_pictures.py' (needs Pillow).
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import time
from pathlib import Path

APP_ID = "com.mettleup.watchpictures"
SIZES = (("46mm", "Apple Watch Series 11 (46mm)"), ("40mm", "Apple Watch SE 3 (40mm)"), ("49mm", "Apple Watch Ultra 3 (49mm)"))
FIRST = ("W01-next-set", "W13-rest")   # the two pages he sees most: these before all others
NAMES = FIRST + (
    "W02-weight-picked", "W03-no-numbers", "W04-warm-up", "W05-new-exercise", "W06-new-exercise-warm-up", "W07-drop-set",
    "W08-timed-set", "W09-weight-only", "W10-reps-only", "W11-long-name-pounds", "W32-hold-no-time",
    "W33-long-name-new-warm-up", "W60-pounds-check-strap", "W61-first-time", "W12-effort", "W59-effort-wide-numbers",
    "W15-rest-check-strap", "W16-rest-no-heart-no-steps", "W17-rest-saved", "W18-rest-set-waits", "W19-rest-next-no-numbers",
    "W20-rest-all-sets-done", "W50-rest-long-name-ten-minutes", "W53-rest-warm-up-next", "W63-rest-no-heart",
    "W64-rest-half-time", "W21-rest-over", "W65-rest-over-half-time", "W45-rest-over-new-exercise",
    "W57-rest-over-long-name", "W66-rest-over-warm-up", "W67-rest-over-new-exercise-warm-up",
    "D01-next-set", "D06-new-exercise-warm-up", "D12-effort", "D13-rest", "D21-rest-over",
    "W22-not-saved", "W23-workout-gone", "W24-phone-has-other-numbers", "W25-phone-kept-it", "W26-all-sets-done",
    "W27-nothing-open", "W28-phone-not-connected", "W29-phone-app-too-old", "W30-workout-saved", "W31-locked",
    "W34-three-sets-not-saved", "W35-removed-on-phone", "W36-weight-missing", "W37-set-saved", "W38-set-saved-on-watch",
    "W41-question", "W42-tip", "W43-news", "W44-nothing-open-with-link",   # these four for R-1168
    # R-1273: the phone gives no answer, and the colour of the member's gym.
    "W70-rest-open-phone", "W71-open-mettleup-on-phone", "W72-gym-dark-blue-set", "W73-gym-dark-blue-rest",
    "W74-gym-dark-blue-rest-over", "W75-gym-green-rest", "W76-gym-black-set", "W77-gym-dark-blue-question",
    "W78-set-saved-long-new-exercise", "D73-gym-dark-blue-rest")
NO_HEART = ("W16", "W61", "W63", "W70")         # these samples have no heart rate on purpose: its place stays empty
BROKEN = "X01-broken"
FULL_PAGE = "W21-rest-over"            # the whole page is orange: no clock check, and it proves that the corner mask works
LAST_PICTURE_AT = 34 * 60              # seconds after the start of the job
BOOT_LIMIT = 6 * 60
READY_LIMIT = 40
CUT, CLASH, EDGE, ALONE, CLOCK, CORNER, INK, CALM, SMALL = "cut", "clash", "edge", "alone", "clock", "corner", "ink", "calm", "small"
BALANCE, GYM = "balance", "gym"
ORANGES, NEAR_ORANGE = ((0xF2, 0x6B, 0x2A), (0xB9, 0x59, 0x2C)), 24    # ours, bright and dim (Paint in Look.swift)
MOST_LINES, CLEAR, HEAP, FINGER = 5, 6, 3, 5.5                # design.md section 4a: lines of words on a page, and a clear space between groups (c)
WIDEST_TIME, BEFORE_CLOCK = 3.9, 7.5    # "20:48" is 3.9 times as wide as high; real points from our words to it
LEAST_WORDS, UNDER_NEXT = 11.4, 7.5     # real points: the smallest words, and the space from "Next: ..." down to a button
FULL_PAGE_PART = "rest-over"           # in the name of each page that is orange from edge to edge
# Round 3 (his words of 24 Dec 2026, about 17:40: "there's a lot of space above and not down", "the +15 and -15 pills are
# touching the outer line", "the size of the weight and rep squares has just become too big"). Real points.
APART, TO_RING, MORE_AIR = 4, 6, 1.5    # over and under the page, left and right; to the rest line; between groups : in a group
CLOCK_ENDS = {162: 20.5, 208: 31.5}     # where the digits of Apple's clock end, measured in runs 51534128512 and 51576118822
OLD_BOX, OLD_NUMBER = 50 / 208, 32 / 208   # the boxes of the first next-set page, which he likes: height, letter size


# ---- the checks (PURE but for the picture; no simulator) -------------------------------------------------------------

def luminance(img):
    return img.convert("L")


def pixels(frame, scale: float, size: tuple[int, int]) -> tuple[int, int, int, int]:
    """[x, y, w, h] in points -> the box in pixels, inside the picture."""
    x, y, w, h = frame
    left, top = max(0, int(x * scale)), max(0, int(y * scale))
    right, bottom = min(size[0], int(round((x + w) * scale))), min(size[1], int(round((y + h) * scale)))
    return left, top, max(left, right), max(top, bottom)


def texts(facts: dict) -> list[dict]:
    return [f for f in facts["facts"] if f.get("text")]


def no_ink(img, facts: dict) -> list[str]:
    """The tags of the texts whose place in the picture has one flat colour. A page with a list scrolls: what stands
    under the glass there is not empty, it is not seen yet (W34, run 51688612333)."""
    grey, scale = luminance(img), img.width / facts["width"]
    scrolls = any(f["tag"] == "set1" for f in texts(facts))
    empty = []
    for f in texts(facts):
        if scrolls and f["frame"][1] * scale >= img.height:
            continue
        box = pixels(f["frame"], scale, img.size)
        if box[2] <= box[0] or box[3] <= box[1]:
            empty.append(f["tag"])
            continue
        low, high = grey.crop(box).getextrema()
        if high - low < 40:
            empty.append(f["tag"])
    return empty


def cut(facts: dict) -> list[str]:
    return [f'"{f["text"]}" ({f["tag"]}): {f["width"]:.1f} wide, room {f["room"]:.1f}' + (", cut" if f["cut"] else "")
            for f in texts(facts) if f["cut"] or (f["room"] > 0 and f["width"] > f["room"] + 0.5)]


def holders(fact: dict, by_tag: dict) -> set[str]:
    """The boxes around this text, from the inner one to the outer one."""
    seen: set[str] = set()
    tag = fact.get("inside", "")
    while tag and tag not in seen:
        seen.add(tag)
        tag = by_tag.get(tag, {}).get("inside", "")
    return seen


def overlap(a, b) -> tuple[float, float]:
    return (min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]), min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))


def clash(facts: dict) -> list[str]:
    all_facts = facts["facts"]
    by_tag = {f["tag"]: f for f in all_facts}
    found = []
    for i, a in enumerate(all_facts):
        for b in all_facts[i + 1:]:
            if a["tag"] in holders(b, by_tag) or b["tag"] in holders(a, by_tag):
                continue
            wide, high = overlap(a["frame"], b["frame"])
            if wide > 1 and high > 1:
                found.append(f'{a["tag"]} and {b["tag"]} lie over each other: {wide:.1f} × {high:.1f} points')
    return found


def edge(facts: dict) -> list[str]:
    found = []
    for f in facts["facts"]:
        x, y, w, h = f["frame"]
        near = min(x, y, facts["width"] - x - w, facts["height"] - y - h)
        if near < 2:
            found.append(f'{f["tag"]}: {near:.1f} points from the edge of the screen')
    return found


def alone(facts: dict) -> list[str]:
    """A text of 4 words or more, on 2 lines or more, whose last line is one word."""
    found = []
    for f in texts(facts):
        lines = f["lines"]
        if len(lines) > 1 and len(lines[-1].split()) == 1 and len(f["text"].split()) >= 4:
            found.append(f'{f["tag"]}: "{lines[-1]}" stands alone on the last line')
    return found


def calm(facts: dict) -> list[str]:
    """Too much on one page (his words of 24 Dec 2026: "way too crammed up"): too many lines of words under the clock, or
    three lines and more on one heap: fewer than two clear spaces between the groups; four lines of free text with no
    clear space between them; or two buttons so near that a wet finger hits the wrong one (real points)."""
    unit = facts["width"] / 208
    low = [f for f in facts["facts"] if f["frame"][1] + f["frame"][3] / 2 > facts["T"]]
    words = [f for f in low if f.get("text")]
    largest: dict[str, float] = {}
    for f in words:
        largest[f.get("inside", "")] = max(largest.get(f.get("inside", ""), 0), f["size"])
    middles: list[float] = []
    free: list[tuple[float, float]] = []
    # One page may have four lines on a heap (24 Dec 2026, 18:05): a name of two lines, "New exercise · Warm-up" under it,
    # and the previous numbers. All three say what to do now, and the page has no other place for them.
    outside = {f["tag"]: f for f in words if not f.get("inside")}
    long_warm_up = {"newExercise", "kind", "third"} <= set(outside) and len(outside.get("name", {}).get("lines") or []) == 2
    most = HEAP + 1 if long_warm_up else HEAP
    for f in words:
        if f.get("inside") and f["size"] < largest[f["inside"]]:
            continue                       # "kg" under its number: one thing to read
        if not f.get("inside"):
            lines = len(f.get("lines") or [1])
            free += [(f["frame"][1] + f["frame"][3] / lines * i, f["frame"][3] / lines) for i in range(lines)]
        x, y, w, h = f["frame"]
        count = len(f.get("lines") or [1])
        for i in range(count):
            middle = y + h / count * (i + 0.5)
            if not any(abs(middle - other) <= 5 for other in middles):
                middles.append(middle)
    spans: list[list[float]] = []
    for y, h in sorted((f["frame"][1], f["frame"][3]) for f in low):
        if spans and y <= spans[-1][1] + 0.5:
            spans[-1][1] = max(spans[-1][1], y + h)
        else:
            spans.append([y, y + h])
    clear = sum(1 for a, b in zip(spans, spans[1:]) if (b[0] - a[1]) / unit >= CLEAR)
    found = []
    if len(middles) > MOST_LINES:
        found.append(f"{len(middles)} lines of words, at most {MOST_LINES}")
    heap, last = 0, None
    for y, h in sorted(free):
        if last is None or y - last[1] >= CLEAR * unit:
            heap = 0
        if last is None or y - last[0] > 5:
            heap += 1                      # words side by side are one line
        last = (y, y + h)
        if heap == most + 1:
            found.append(f"{heap} lines of words on one heap, at most {most}")
    boxes = [f for f in low if f["tag"].endswith("Box") and f["tag"] != "pillBox"]
    for i, a in enumerate(boxes):
        for b in boxes[i + 1:]:
            wide, high = overlap(a["frame"], b["frame"])
            apart = max(-wide, -high)
            if 0 <= apart < FINGER:
                found.append(f'{a["tag"]} and {b["tag"]}: {apart:.1f} points between two buttons, at least {FINGER}')
    if len(middles) >= 3 and clear < 2:
        found.append(f"{len(middles)} lines of words with {clear} clear space(s) between them, at least 2")
    return found


def small(facts: dict) -> list[str]:
    """Two critics (run 51566415937) found what no check said: words that are too small for an arm's length, and "Next"
    (a tap ends the rest) so near to the buttons under it that a wet finger hits the wrong one."""
    found = [f'{f["tag"]}: {f["size"]:.1f} points, at least 12' for f in texts(facts) if f["size"] < LEAST_WORDS]
    for line in (f for f in facts["facts"] if f["tag"] == "next"):
        for box in (f for f in facts["facts"] if f["tag"].endswith("Box")):
            wide, high = overlap(line["frame"], box["frame"])
            if wide > 0 and box["frame"][1] > line["frame"][1] and -high < UNDER_NEXT:
                found.append(f'next stands {-high:.1f} points over {box["tag"]}, at least {UNDER_NEXT}')
    return found


def ink(img, facts: dict, fact: dict) -> tuple[float, float]:
    """From where to where (points) the thing is really drawn. A line of words has empty height over its letters, and the
    eye sees only the letters."""
    x, y, w, h = fact["frame"]
    if not fact.get("text"):
        return y, y + h
    scale = img.width / facts["width"]
    left, top, right, bottom = pixels(fact["frame"], scale, img.size)
    if right <= left or bottom <= top:
        return y, y + h
    part = luminance(img).crop((left, top, right, bottom))
    low, high = part.getextrema()
    ground = part.getpixel((0, 0))
    seen = part.point(lambda v: 255 if abs(v - ground) > max(30, (high - low) * 0.35) else 0).getbbox()
    return (y, y + h) if seen is None else ((top + seen[1]) / scale, (top + seen[3]) / scale)


def to_ring(facts: dict, fact: dict) -> float:
    """The points between this thing and the inner side of the rest line, also where the line goes round the corner. The
    line: its middle 4.5 c from the edge, 5 c thick, its corner 0.26 of the width (EdgeLine.swift)."""
    c = facts["width"] / 208
    side, bend = 7 * c, facts["width"] * 0.26 - 2.5 * c
    half = (facts["width"] / 2 - side, facts["height"] / 2 - side)
    x, y, w, h = fact["frame"]
    if fact.get("text"):                   # the letters, without the empty height over and under them
        y, h, corner_ = y + h * 0.2, h * 0.6, 0.0
    else:
        corner_ = min(w, h) / 2 if fact["tag"] in ("minusBox", "plusBox", "skipBox") else min(w, h) * 0.25
    nearest = 1e9
    for step in range(120):
        turn = 2 * math.pi * step / 120
        px = (x + w - corner_ if math.cos(turn) > 0 else x + corner_) + corner_ * math.cos(turn)
        py = (y + h - corner_ if math.sin(turn) > 0 else y + corner_) + corner_ * math.sin(turn)
        qx = abs(px - facts["width"] / 2) - half[0] + bend
        qy = abs(py - facts["height"] / 2) - half[1] + bend
        out = math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - bend
        nearest = min(nearest, -out)
    return nearest


def rows_over(img, facts: dict, box: dict) -> list[tuple[float, float]]:
    """The lines of words over this box, from the top down: from where to where the letters of each stand. Words side by
    side are one line."""
    rows: list[list[float]] = []
    words = [f for f in texts(facts) if not f.get("inside") and f["tag"] != "heart" and f["frame"][1] < box["frame"][1]]
    for f in sorted(words, key=lambda f: f["frame"][1] + f["frame"][3] / 2):
        middle, (a, b) = f["frame"][1] + f["frame"][3] / 2, ink(img, facts, f)
        if rows and abs(middle - rows[-1][2]) <= 5:
            rows[-1][:2] = [min(rows[-1][0], a), max(rows[-1][1], b)]
        else:
            rows.append([a, b, middle])
    return [(a, b) for a, b, _ in rows]


def uneven_line(img, facts: dict) -> int:
    """How many points of height the line at the left edge and the line at the right edge differ (24 Dec 2026, 18:05: the
    line of "Rest over" gets shorter from both ends). Only under the band with Apple's clock."""
    grey, scale, c = luminance(img), img.width / facts["width"], facts["width"] / 208
    left, right = int(4.5 * c * scale), img.width - 1 - int(4.5 * c * scale)
    heights = range(int((facts["T"] + 9 * c) * scale), int(facts["height"] * 0.72 * scale))
    other = sum(1 for y in heights if abs(grey.getpixel((left, y)) - grey.getpixel((right, y))) > 40)
    return round(other / scale)


def balance(img, facts: dict, heart: bool = True) -> list[str]:
    """The pages of a set, a rest, "Rest over", "How hard was it?" and the messages: the free space over the page (from the
    digits of Apple's clock) and under it (to the rest line, or to the edge) is the same, and so are left and right; nothing stands
    near the rest line; the boxes are not larger than on the first page; there is more air between the groups than between
    two neighbour lines of one group; the heart rate is always at the top left (`heart`: False = the sample has none)."""
    by_tag = {f["tag"]: f for f in facts["facts"]}
    kind = ("over" if "restOver" in by_tag else "effort" if any(t.startswith("effort") for t in by_tag)
            else "rest" if any(t in by_tag for t in ("minusBox", "plusBox", "countdown", "stepsTitle"))
            else "set" if "doneBox" in by_tag
            else "message" if "title" in by_tag and "set1" not in by_tag else "")   # with a list of sets the page scrolls
    if not kind:
        return []
    # "Rest over" has nothing at the top left: the eye sees the whole glass there, not the line of the clock (his words:
    # "why you're leaving so much space above", and the critic of run 51590994971). So over counts from the edge.
    ends = 0 if kind == "over" else CLOCK_ENDS.get(round(facts["width"]), facts["T"] * 0.6)
    low = [f for f in facts["facts"] if f["frame"][1] + f["frame"][3] / 2 > ends + 4]
    if not low:
        return []
    ring = kind in ("rest", "over", "effort")
    floor = facts["height"] - (7 * facts["width"] / 208 if ring and kind != "over" else 0)
    spans = [ink(img, facts, f) for f in low]
    over, under = min(a for a, _ in spans) - ends, floor - max(b for _, b in spans)
    left = min(f["frame"][0] for f in low)
    right = facts["width"] - max(f["frame"][0] + f["frame"][2] for f in low)
    found = []
    if abs(over - under) > APART:
        found.append(f"{over:.1f} points free over the page and {under:.1f} under it, at most {APART} apart")
    if abs(left - right) > APART:
        found.append(f"{left:.1f} points free at the left and {right:.1f} at the right, at most {APART} apart")
    if ring:
        near = sorted((to_ring(facts, f), f["tag"]) for f in low if not f.get("inside"))
        found += [f"{tag} stands {far:.1f} points from the rest line, at least {TO_RING}" for far, tag in near if far < TO_RING - 0.05]
    for tag in ("weightBox", "repsBox"):
        if tag in by_tag and by_tag[tag]["frame"][3] > OLD_BOX * facts["width"] + 1:
            found.append(f'{tag} is {by_tag[tag]["frame"][3]:.1f} high, at most {OLD_BOX * facts["width"]:.1f} (the first page)')
    for tag in ("weight", "reps"):
        if tag in by_tag and by_tag[tag]["size"] > OLD_NUMBER * facts["width"] + 0.5:
            found.append(f'the number {tag} is {by_tag[tag]["size"]:.1f}, at most {OLD_NUMBER * facts["width"]:.1f} (the first page)')
    box = by_tag.get("weightBox") or by_tag.get("repsBox")
    if kind == "set" and box and "name" in by_tag:
        rows = rows_over(img, facts, box)
        inside = max((b[0] - a[1] for a, b in zip(rows, rows[1:])), default=0.0)
        after = box["frame"][1] + box["frame"][3]
        for words, gap in (("over the boxes", box["frame"][1] - rows[-1][1]), ("over Done", by_tag["doneBox"]["frame"][1] - after)):
            if gap < MORE_AIR * inside:
                found.append(f"{gap:.1f} points {words}, and {inside:.1f} between two lines over the boxes: at least {MORE_AIR} times as much")
    if kind == "over" and uneven_line(img, facts) > 2:
        found.append(f"the line at the left and the line at the right are {uneven_line(img, facts)} points apart in length")
    if kind in ("set", "rest", "effort") and "heart" not in by_tag:
        if heart:
            found.append("no heart rate at the top left")
    elif kind in ("set", "rest", "effort") and (by_tag["heart"]["frame"][1] > facts["T"] / 2 or by_tag["heart"]["frame"][0] > facts["width"] / 2):
        found.append("the heart rate does not stand at the top left")
    return found


def clock(img, facts: dict) -> tuple[list[str], dict]:
    """Apple's clock: the bright pixels in the top right 45% of the band T that belong to nothing of ours."""
    grey, scale, band = luminance(img), img.width / facts["width"], facts["T"]
    left, bottom = int(img.width * 0.55), int(band * scale)
    ours = [pixels((f["frame"][0] - 1, f["frame"][1] - 1, f["frame"][2] + 2, f["frame"][3] + 2), scale, img.size)
            for f in facts["facts"]]
    data = grey.load()
    spots = [(x, y) for y in range(bottom) for x in range(left, img.width)
             if data[x, y] > 110 and not any(l <= x < r and t <= y < b for l, t, r, b in ours)]
    if not spots:
        return [], {"T": band, "clock": None}
    x0, x1 = min(s[0] for s in spots) / scale, (max(s[0] for s in spots) + 1) / scale
    y0, y1 = min(s[1] for s in spots) / scale, (max(s[1] for s in spots) + 1) / scale
    place = (x0, y0, x1 - x0, y1 - y0)
    around = (x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4)   # what lies under our text was taken away above
    found = []
    for f in texts(facts):
        wide, high = overlap(f["frame"], around)
        if wide > 0 and high > 0:
            found.append(f'{f["tag"]} touches Apple\'s clock')
            continue
        # "Check strap 11:41" (run 51576118822) read as one phrase, and "20:48" is wider than "11:41".
        end, start = f["frame"][0] + f["frame"][2], x1 - max(x1 - x0, WIDEST_TIME * (y1 - y0))
        if high > 0 and f["frame"][0] < x0 and start - end < BEFORE_CLOCK:
            found.append(f'{f["tag"]} ends {start - end:.1f} points before the widest time of Apple\'s clock, at least 8')
    return found, {"T": band, "clock": [round(v, 1) for v in place], "middle": round((y0 + y1) / 2, 1)}


def our_orange(img) -> int:
    """How many pixels are near one of our two oranges: each channel less than NEAR_ORANGE away."""
    from PIL import ImageChops
    count = 0
    for orange in ORANGES:
        near = [band.point([255 if abs(v - want) < NEAR_ORANGE else 0 for v in range(256)])
                for band, want in zip(img.convert("RGB").split(), orange)]
        count += ImageChops.darker(ImageChops.darker(near[0], near[1]), near[2]).histogram()[255]
    return count


def corner(square, rounded) -> int:
    """How many bright pixels the round corner of the glass takes away."""
    from PIL import ImageChops
    lost = ImageChops.subtract(luminance(square), luminance(rounded))
    return sum(lost.histogram()[41:])


def check(name: str, facts: dict, square, rounded) -> tuple[dict[str, list[str]], dict, int]:
    """Every find of one picture, what the clock check measured, and the pixels that the corner takes."""
    finds = {CUT: cut(facts), CLASH: clash(facts), EDGE: edge(facts), ALONE: alone(facts), CLOCK: [], CORNER: [], INK: [],
             CALM: calm(facts), SMALL: small(facts)}
    finds[INK] = [f"nothing is drawn where {tag} should stand" for tag in no_ink(square, facts)]
    seen: dict = {"T": facts["T"], "clock": None}
    if FULL_PAGE_PART not in name:
        finds[CLOCK], seen = clock(square, facts)
    finds[BALANCE] = balance(square, facts, heart=name.split("-")[0] not in NO_HEART)
    left = our_orange(square) if "gym-" in name else 0
    finds[GYM] = [f"{left} pixels in our orange, on a page with the colour of a gym"] if left else []
    lost = corner(square, rounded) if rounded is not None else 0
    if lost > 3 and FULL_PAGE_PART not in name:
        finds[CORNER] = [f"the round corner takes {lost} bright pixels away"]
    return {k: v for k, v in finds.items() if v}, seen, lost


# ---- two runs, side by side ------------------------------------------------------------------------------------------

def named(numbers: str) -> set[str]:
    """"W29,W70" -> the names of these pictures. A number that no picture has stops the command."""
    asked = {n.strip() for n in numbers.split(",") if n.strip()}
    unknown = asked - {n.split("-")[0] for n in NAMES}
    if unknown:
        raise SystemExit(f"::error::No picture has this name: {', '.join(sorted(unknown))}")
    return {n for n in NAMES if n.split("-")[0] in asked}


def taken(folder: Path, known: dict, size: str, name: str):
    """(facts, the picture under the band of Apple's clock) of one picture of a run, or None when the run has none."""
    from PIL import Image
    file, made = folder / f"{size}-{name}.png", known.get(size, {}).get(name)
    if made is None or not file.exists():
        return None
    facts = made["facts"]
    with Image.open(file) as img:
        top = min(img.height, math.ceil(facts["T"] * img.width / facts["width"]))
        return facts, img.convert("RGB").crop((0, top, img.width, img.height))


def same(old: Path, new: list[Path], changed: str, added: str, sizes: str) -> list[str]:
    """One line for each picture that is not as it has to be (design.md section 7 of apple-watch-phone-silent). With two
    new folders the later one wins for the pictures that it has: it holds what the first run had no time for."""
    wanted_new, wanted_other = named(added), named(changed)
    watches = [s.strip() for s in sizes.split(",") if s.strip()]
    if not watches or set(watches) - {s for s, _ in SIZES}:
        raise SystemExit(f"::error::These are not sizes of a watch: {sizes!r}")
    known = {f: json.loads((f / "facts.json").read_text(encoding="utf-8")) for f in [old, *new]}
    found = []
    for size in watches:
        for name in NAMES:
            now = next((got for f in reversed(new) if (got := taken(f, known[f], size, name))), None)
            if now is None:
                found.append(f"{size} {name}: missing in the new run")
            if name in wanted_new:
                continue
            before = taken(old, known[old], size, name)
            if before is None:
                found.append(f"{size} {name}: missing in the old run")
            if now is None or before is None:
                continue
            facts = now[0] == before[0]
            drawn = now[1].size == before[1].size and now[1].tobytes() == before[1].tobytes()
            if name in wanted_other:
                if facts and drawn:
                    found.append(f"{size} {name}: it had to change, and it is the same")
                continue
            if not facts:
                found.append(f"{size} {name}: the facts differ")
            if not drawn:
                found.append(f"{size} {name}: the picture differs under the clock")
    return found


# ---- the simulator ---------------------------------------------------------------------------------------------------

def sim(*args: str, limit: int = 90) -> subprocess.CompletedProcess:
    cmd = ["xcrun", "simctl", *args]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=limit)
    except subprocess.TimeoutExpired:
        r = subprocess.CompletedProcess(cmd, 124, "", f"no end after {limit} s")
    if r.returncode != 0:
        print(f"simctl {' '.join(args[:3])} -> {r.returncode}: {(r.stderr or r.stdout).strip()[:400]}", flush=True)
    return r


def listed(kind: str):
    return json.loads(sim("list", "-j", kind).stdout or "{}").get(kind)


def newest_runtime(platform: str) -> str:
    found = [r for r in listed("runtimes") or [] if r.get("isAvailable") and f".{platform}-" in r["identifier"]]
    if not found:
        raise SystemExit(f"::error::This Mac has no {platform} simulator.")
    return max(found, key=lambda r: [int(n) for n in r["version"].split(".")])["identifier"]


def device(platform: str, name: str) -> str:
    """The simulator with exactly this name in the newest system; made from its device type when it is not there."""
    runtime = newest_runtime(platform)
    for d in (listed("devices") or {}).get(runtime, []):
        if d["name"] == name and d.get("isAvailable", True):
            return d["udid"]
    kind = next((t["identifier"] for t in listed("devicetypes") or [] if t["name"] == name), None)
    if kind is None:
        raise LookupError(f"this Xcode knows no {name}")
    made = sim("create", name, kind, runtime)
    if made.returncode != 0:
        raise LookupError(f"{name} could not be made: {made.stderr.strip()[:200]}")
    return made.stdout.strip()


def ready_to_use(udid: str) -> bool:
    return sim("bootstatus", udid, "-b", limit=BOOT_LIMIT).returncode == 0


def install(udid: str, app: str) -> bool:
    return sim("install", udid, app, limit=180).returncode == 0


def log_file(udid: str) -> Path | None:
    r = sim("get_app_container", udid, APP_ID, "data")
    return Path(r.stdout.strip()) / "Documents" / "pictures.log" if r.returncode == 0 and r.stdout.strip() else None


def shot(udid: str, path: Path, mask: str):
    from PIL import Image
    path.unlink(missing_ok=True)
    r = sim("io", udid, "screenshot", "--type=png", f"--mask={mask}", str(path), limit=30)
    if r.returncode != 0 or not path.exists():
        return None
    with Image.open(path) as img:
        return img.convert("RGB")


def facts_of(log: Path, name: str) -> dict | None | str:
    """The facts of this picture, "unknown" when the app does not know the name, None when no whole line is there yet."""
    if not log.exists():
        return None
    for line in reversed(log.read_text(encoding="utf-8", errors="replace").split("\n")[:-1]):
        if line.startswith(f"READY {name} "):
            return json.loads(line[len(f"READY {name} "):])
        if line.strip() == f"UNKNOWN {name}":
            return "unknown"
    return None


def picture(udid: str, name: str, work: Path):
    """(facts, square picture, picture with round corners) or a text that says why there is none."""
    why = "the app never said READY"
    for _ in range(2):
        log = log_file(udid)
        if log is None:
            return "the app is not on the watch"
        log.unlink(missing_ok=True)
        sim("launch", "--terminate-running-process", udid, APP_ID, "-picture", name)
        facts, end = None, time.time() + READY_LIMIT
        while facts is None and time.time() < end:
            facts = facts_of(log, name)
            if facts is None:
                time.sleep(0.3)
        if facts == "unknown":
            return "the app does not know this name"
        if facts is None:
            continue
        before = None
        for _ in range(6):
            now = shot(udid, work / "shot.png", "ignored")
            if now is not None and before is not None and now.tobytes() == before.tobytes() and not no_ink(now, facts):
                rounded = shot(udid, work / "round.png", "black")
                # Apple's clock can go to the next minute between the two pictures: then the corner check sees a "lost"
                # digit (W15, run 51590994971). So the screen must still be the same after the round picture.
                after = shot(udid, work / "shot.png", "ignored")
                if after is not None and after.tobytes() == now.tobytes():
                    return facts, now, rounded
                now = after
            before = now if now is not None else before
            time.sleep(0.4)
        why = "no two pictures in a row were the same with all texts drawn"
        if before is not None and name != BROKEN:
            before.save(work / f"rejected-{name}.png")
            why += f"; empty: {', '.join(no_ink(before, facts)) or 'none'}"
    return why


def pair_with_iphone(watch: str) -> bool:
    """Only when the watch does not start our app alone: the same watch again, with an iPhone beside it."""
    print("No READY line from a watch without an iPhone. Its log, then the same watch with an iPhone:", flush=True)
    print(sim("spawn", watch, "log", "show", "--last", "3m", "--style", "compact", "--predicate",
              'process == "WatchPictures" OR eventMessage CONTAINS "watchpictures"', limit=90).stdout[-6000:], flush=True)
    sim("shutdown", watch)
    phone = next((p["phone"]["udid"] for p in (listed("pairs") or {}).values() if p["watch"]["udid"] == watch), None)
    if phone is None:
        kinds = [t for t in listed("devicetypes") or [] if t["name"].startswith("iPhone 17")]
        if not kinds:
            return False
        made = sim("create", "Pictures iPhone", kinds[0]["identifier"], newest_runtime("iOS"))
        phone = made.stdout.strip()
        if made.returncode != 0 or sim("pair", watch, phone).returncode != 0:
            return False
    sim("boot", phone)
    return ready_to_use(watch) and ready_to_use(phone)


# ---- the job ---------------------------------------------------------------------------------------------------------

def sheet(files: list[tuple[str, Path]], columns: int, out: Path) -> None:
    from PIL import Image, ImageDraw, ImageFont
    if not files:
        return
    images = [(name, Image.open(path).convert("RGB")) for name, path in files]
    wide, high = max(i.width for _, i in images) + 24, max(i.height for _, i in images) + 56
    rows = (len(images) + columns - 1) // columns
    page = Image.new("RGB", (wide * columns, high * rows), (70, 70, 70))
    pen, font = ImageDraw.Draw(page), ImageFont.load_default(size=22)
    for k, (name, image) in enumerate(images):
        x, y = (k % columns) * wide + 12, (k // columns) * high + 12
        page.paste(image, (x, y))
        pen.text((x, y + image.height + 6), name, fill=(255, 255, 255), font=font)
    page.save(out, optimize=True)


def report(done: dict, missing: dict, corner_proven: bool, broken: dict | None, out: Path, wanted: int = 0) -> str:
    lines = ["# Apple Watch pictures", ""]
    for size, watch in SIZES:
        if size not in done:
            continue
        made, gone = done[size], missing.get(size, {})
        lines += [f"## {size} ({watch}): {len(made)} of {wanted or len(NAMES)} pictures", ""]
        clocks = [m["clock"] for m in made.values() if m["clock"].get("clock")]
        if made:
            lines.append(f"- The band of Apple's clock (T): {sorted({m['clock']['T'] for m in made.values()})} points.")
        if clocks:
            middles = sorted({c["middle"] for c in clocks})
            lines.append(f"- Apple's clock [x, y, width, height]: {clocks[0]['clock']}; its middle: {middles[0]} to {middles[-1]}"
                         f" = {middles[0] / clocks[0]['T']:.3f} of T.")
        for name, why in gone.items():
            lines.append(f"- MISSING {name}: {why}")
        finds = [(name, kind, text) for name, m in made.items() for kind, all_ in m["finds"].items() for text in all_]
        lines += ["", "No finds." if made and not finds else ""]
        if finds:
            lines += ["| Picture | Check | Find |", "|---|---|---|"] + [f"| {n} | {k} | {t} |" for n, k, t in finds]
        lines.append("")
    lines.append("corner: proven (the round mask changes the orange page)" if corner_proven else "corner: not proven")
    lines.append(f"{BROKEN} (wrong on purpose): " + (json.dumps(broken, ensure_ascii=False) if broken else "no picture"))
    text = "\n".join(lines) + "\n"
    (out / "report.md").write_text(text, encoding="utf-8")
    return text


def chosen(only: str, sizes: str) -> tuple[tuple[str, ...], tuple[tuple[str, str], ...]]:
    """The pictures and the watches of this run: all, or the ones named ("W13" = every picture that begins so)."""
    starts = tuple(p.strip() for p in only.split(",") if p.strip())
    wanted = tuple(s.strip() for s in sizes.split(",") if s.strip())
    names = tuple(n for n in NAMES if not starts or n.startswith(starts))
    watches = tuple(s for s in SIZES if not wanted or s[0] in wanted)
    if not names or not watches:
        raise SystemExit("::error::No picture or no watch has this name.")
    return names, watches


def run(app: str, out: Path, only: str = "", sizes: str = "") -> int:
    all_names, all_sizes = chosen(only, sizes)
    started = float(os.environ.get("JOB_START") or time.time())
    out.mkdir(parents=True, exist_ok=True)
    work = out / "work"
    work.mkdir(exist_ok=True)
    done: dict[str, dict] = {}
    missing: dict[str, dict] = {}
    broken, corner_proven, paired = None, False, False
    for size, watch in all_sizes:
        made, gone = done.setdefault(size, {}), missing.setdefault(size, {})
        names = list(all_names)
        if size == all_sizes[0][0]:
            names.insert(min(len(FIRST), len(names)), BROKEN)
        problem = None
        if time.time() - started > LAST_PICTURE_AT:
            problem = "no time left"
        else:
            try:
                udid = device("watchOS", watch)
                if not ready_to_use(udid):
                    problem = f"the watch was not ready after {BOOT_LIMIT // 60} minutes"
                elif not install(udid, app):
                    problem = "the app could not be installed"
            except LookupError as e:
                problem = str(e)
        if problem:
            gone["all"] = problem
            print(f"{size}: {problem}", flush=True)
            continue
        for name in names:
            if time.time() - started > LAST_PICTURE_AT:
                gone[name] = "no time left"
                continue
            got = picture(udid, name, work)
            if isinstance(got, str) and "READY" in got and not made and not paired and size == all_sizes[0][0]:
                paired = True
                if pair_with_iphone(udid) and install(udid, app):
                    got = picture(udid, name, work)
            if isinstance(got, str):
                gone[name] = got
                print(f"{size} {name}: MISSING, {got}", flush=True)
                continue
            facts, square, rounded = got
            finds, seen, lost = check(name, facts, square, rounded)
            if name == BROKEN:
                broken = finds
                square.save(out / f"{size}-{name}.png", optimize=True)
                continue
            if name == FULL_PAGE and lost > 3:
                corner_proven = True
            square.save(out / f"{size}-{name}.png", optimize=True)
            made[name] = {"finds": finds, "clock": seen, "facts": facts}
            print(f"{size} {name}: {'; '.join(k for k in finds) or 'ok'} ({time.time() - started:.0f} s)", flush=True)
        sim("shutdown", udid)
        in_order = sorted(made, key=lambda n: (n[0] == "D", n))
        sheet([(n, out / f"{size}-{n}.png") for n in in_order], 7, out / f"sheet-{size}.png")
    sheet([(f"{size} {n}", out / f"{size}-{n}.png") for size, _ in all_sizes for n in FIRST if n in done.get(size, {})], 2,
          out / "sheet-options.png")
    (out / "facts.json").write_text(json.dumps(done, ensure_ascii=False, indent=1), encoding="utf-8")
    print(report(done, missing, corner_proven, broken, out, len(all_names)))
    if not any(done.values()):
        print("::error::No picture was made.")
        return 1
    if not broken or CUT not in broken or CLASH not in broken:
        print(f"::error::The check is blind: {BROKEN} was not found to be cut and to clash.")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("start")
    r = commands.add_parser("run")
    r.add_argument("--app", required=True)
    r.add_argument("--out", required=True, type=Path)
    r.add_argument("--only", default="")
    r.add_argument("--sizes", default="")
    s = commands.add_parser("same")
    s.add_argument("--old", required=True, type=Path)
    s.add_argument("--new", required=True, type=Path, nargs="+")
    s.add_argument("--changed", default="")
    s.add_argument("--added", default="")
    s.add_argument("--sizes", default=",".join(size for size, _ in SIZES))
    a = parser.parse_args()
    if a.command == "same":
        found = same(a.old, a.new, a.changed, a.added, a.sizes)
        print("\n".join(found), end="\n" if found else "")
        return 1 if found else 0
    if a.command == "start":
        udid = device("watchOS", SIZES[0][1])
        sim("boot", udid)
        print(f"{SIZES[0][1]} {udid} starts", flush=True)
        return 0
    return run(a.app, a.out, a.only, a.sizes)


if __name__ == "__main__":
    sys.exit(main())
