#!/usr/bin/env python3
"""R-1287: how much does a page jump while it loads? Counts it in a film of the phone (plan smooth-loading, design 7.2).

One film:   steady.py VIDEO --name c1 --density 480 --top 24 --bottom 0 [--button BUTTON.png] [--splash RRGGBB[,RRGGBB]]
                      --out rows.jsonl
All films:  steady.py --table rows.jsonl
Two runs of the same app, and the app after a change:  steady.py --compare run1.jsonl run2.jsonl [after.jsonl]

What it prints for a film:
  total movement   for each step after the page came in: how far the parts of the page moved (dp), added up
  swapped          for each step after the page came in: the part of the page (%) that is another picture than before
                   the step, added up. A card that takes the place of another moves nothing, but the member sees it
                   (27 Dec 2026: Gym, Profile and Start had 0 dp and were not smooth). Above SWAP the film is named:
                   look at it
  button moved     how far Start, Resume, Check in or "Empty workout" moved after it could first be used (dp)
  first usable     ms from the act until that button stands on the page at full strength
  steps            groups of changed frames with less than 100 ms between them; printed, never judged alone
  until still      ms from the act until the last change
  plain frames     frames of one colour between the logo and the page
  left out         "turning areas" (a spinner, a clock): small places that change in 8 or more frames in a row
A film that cannot be read, or whose button is not in its last picture, ends with exit code 2: that film is missing.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from statistics import median

import imageio_ffmpeg
import numpy as np
from PIL import Image

WIDE = 360            # each frame is read 360 pixels wide
PIXEL = 12            # a pixel changed: more than this much of 255
CHANGED = 0.004       # a frame changed: more than this part of the page
PAGE_IN = 0.03        # the page came in: more than this part differs from the picture before the act (a touch mark is less)
CLOSE_S = 0.1         # a step is closed by this long without a change
STILL_S = 0.5         # the picture before the act stands at least this long (each film: 1 s)
PLAIN = 0.98          # this part of a page (or band) in one colour = plain
CELL = 8              # turning areas are looked for on squares of this size
TURN_AREA = 0.03
TURN_FRAMES = 8
BAND_DP = 8
REACH_DP = 400
SWAP = 3              # % of the page that may be another picture after the page came in, before a person must look
SAME = 0.08           # normalised difference under which a band is found again
FULL = 0.02           # the same for a button at full strength


class FilmError(Exception):
    """The film cannot be counted: it is as good as missing."""


def read_frames(video):
    """All frames (gray, WIDE wide) with their real times, and the width of the film."""
    with tempfile.TemporaryFile() as err:
        p = subprocess.run(
            [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-nostdin", "-i", video, "-fps_mode", "passthrough",
             "-vf", f"showinfo,scale={WIDE}:-2,format=rgb24,format=gray", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
            stdout=subprocess.PIPE, stderr=err)
        err.seek(0)
        said = err.read().decode("utf-8", "replace")
    times = [float(t) for t in re.findall(r"\bn:\s*\d+\s+pts:.*?pts_time:\s*(-?[\d.]+)", said)]
    size = re.search(r"\bs:(\d+)x(\d+)", said)
    if p.returncode or not times or not size:
        raise FilmError(f"{video}: ffmpeg could not read it: {said.strip().splitlines()[-1:]}")
    data = np.frombuffer(p.stdout, np.uint8)
    n = len(times)
    if data.size % (n * WIDE):
        raise FilmError(f"{video}: {n} times, but {data.size} bytes of pictures")
    return data.reshape(n, -1, WIDE), np.array(times), int(size.group(1))


def main_colour(a):
    """The colour that most of the picture has, and which part of it (within 6 of 255)."""
    counts = np.bincount(a.ravel(), minlength=256)
    c = int(counts.argmax())
    return c, counts[max(0, c - 6):c + 7].sum() / a.size


def is_plain(a):
    return main_colour(a)[1] >= PLAIN


def is_logo(a, splash, dp):
    """The logo screen: the start colour everywhere, and something in the middle."""
    h, w = a.shape
    half = int(150 / dp)
    y0, y1, x0, x1 = max(0, h // 2 - half), h // 2 + half, max(0, w // 2 - half), w // 2 + half
    near = np.abs(a.astype(np.int16) - splash) <= 10
    out = near.sum() - near[y0:y1, x0:x1].sum()
    all_out = a.size - near[y0:y1, x0:x1].size
    return out >= 0.995 * all_out and (~near[y0:y1, x0:x1]).sum() > 0.002 * a.size


def places(diff):
    """The places that changed, as boxes of squares: (top, left, bottom, right), the last two not included."""
    h, w = diff.shape
    rows, cols = -(-h // CELL), -(-w // CELL)
    full = np.zeros((rows * CELL, cols * CELL), bool)
    full[:h, :w] = diff
    on = full.reshape(rows, CELL, cols, CELL).sum(axis=(1, 3)) >= 4
    left = {(int(y), int(x)) for y, x in zip(*np.nonzero(on))}
    out = []
    while left:
        todo = [left.pop()]
        t, l, b, r = rows, cols, 0, 0
        while todo:
            y, x = todo.pop()
            t, l, b, r = min(t, y), min(l, x), max(b, y + 1), max(r, x + 1)
            for ny in (y - 1, y, y + 1):
                for nx in (x - 1, x, x + 1):
                    if (ny, nx) in left:
                        left.remove((ny, nx))
                        todo.append((ny, nx))
        out.append((t, l, b, r))
    return out, rows * cols


def turning_areas(diffs, times):
    """[(first frame, last frame, box)]: small places that change in 8 or more frames in a row."""
    chains = []
    for i, d in diffs.items():
        found, page = places(d)
        for box in found:
            for c in chains:
                t, l, b, r = c["box"]
                if times[i] - times[c["last"]] >= CLOSE_S or not (box[0] < b and t < box[2] and box[1] < r and l < box[3]):
                    continue
                both = (min(t, box[0]), min(l, box[1]), max(b, box[2]), max(r, box[3]))
                if (both[2] - both[0]) * (both[3] - both[1]) < TURN_AREA * page:
                    c["count"] += c["last"] != i
                    c["box"], c["last"] = both, i
                    break
            else:
                if (box[2] - box[0]) * (box[3] - box[1]) < TURN_AREA * page:
                    chains.append(dict(box=box, first=i, last=i, count=1))
    return [(c["first"], c["last"], c["box"]) for c in chains if c["count"] >= TURN_FRAMES]


def down_the_page(piece, after):
    """How well `piece` (h rows, zero = its background) fits at each row of `after` (same columns): 0 = the same."""
    h = piece.shape[0]
    dots = piece @ after.T
    fit = np.zeros(after.shape[0] - h + 1)
    for r in range(h):
        fit += dots[r, r:r + fit.size]
    power = np.concatenate([[0.0], np.cumsum((after * after).sum(axis=1))])
    power = power[h:] - power[:-h]
    own = float((piece * piece).sum())
    return (own + power - 2 * fit) / np.sqrt(np.maximum(own * power, 1e-6))


def step_move(before, after, dp):
    """The largest move (pixels) that at least 10 % of the bands of `before` share."""
    tall, reach = max(4, round(BAND_DP / dp)), round(REACH_DP / dp)
    later = after.astype(np.float32)
    moves = []
    for y in range(0, before.shape[0] - tall + 1, tall):
        band = before[y:y + tall]
        colour, part = main_colour(band)
        if part >= PLAIN:
            continue
        cols = (np.abs(band.astype(np.int16) - colour) > 6).any(axis=0)
        fit = down_the_page(band[:, cols].astype(np.float32) - colour, later[:, cols] - colour)
        lo = max(0, y - reach)
        near = fit[lo:y + reach + 1]
        if near.min() >= SAME:
            moves.append(None)
            continue
        good = np.nonzero(near <= min(SAME, near.min() + 0.01))[0] + lo - y  # rows that look alike: the nearest one
        moves.append(int(good[np.abs(good).argmin()]))
    need = max(2, 0.1 * len(moves))
    found = [m for m in moves if m is not None]
    shared = [m for m in set(found) if sum(abs(m - o) <= 1 for o in found) >= need]
    # 1 pixel is the wobble of the film; a real move of 1 dp is nothing that anybody sees
    return max((abs(m) for m in shared if abs(m) > 1), default=0)


class Button:
    """The button, cut out of the still picture at the end; found again in each frame, in the same columns."""

    def __init__(self, png, end, film_wide):
        im = Image.open(png).convert("L")
        k = WIDE / film_wide
        im = im.resize((max(4, round(im.width * k)), max(4, round(im.height * k))), Image.BILINEAR)
        t = np.asarray(im)[:end.shape[0], :end.shape[1]]
        face = main_colour(t)[0]
        t = t.astype(np.float32) - face
        best = (9.0, 0, 0)
        page = end.astype(np.float32) - face
        for x in range(0, WIDE - t.shape[1] + 1):
            fit = down_the_page(t, page[:, x:x + t.shape[1]])
            y = int(fit.argmin())
            best = min(best, (float(fit[y]), y, x))
        if best[0] > 0.15:
            raise FilmError(f"{os.path.basename(png)} is not in the last picture of the film (difference {best[0]:.2f})")
        _, self.y, self.x = best
        cut = end[self.y:self.y + t.shape[0], self.x:self.x + t.shape[1]]
        self.colour = main_colour(cut)[0]
        self.cut = cut.astype(np.float32) - self.colour
        self.power = float((self.cut ** 2).sum())
        self.last = self.y

    def top(self, frame):
        """Its top edge in this frame, or None when it is not there at full strength."""
        h, w = self.cut.shape
        page = frame[:, self.x:self.x + w].astype(np.float32) - self.colour
        here = page[self.last:self.last + h]
        if ((here - self.cut) ** 2).sum() < FULL * self.power / 4:
            return self.last
        good = np.nonzero(down_the_page(self.cut, page) < FULL)[0]
        good = [y for y in good if abs(np.sqrt((page[y:y + h] ** 2).sum() / self.power) - 1) < 0.06]
        if not good:
            return None
        self.last = int(min(good, key=lambda y: abs(y - self.last)))
        return self.last


def measure(video, name, density, top=24, bottom=0, button=None, splash=None):
    frames, times, film_wide = read_frames(video)
    dp = film_wide * 160 / density / WIDE  # dp for one pixel of the small picture
    stop = frames.shape[1] - round(bottom / dp)
    frames = frames[:, round(top / dp):stop]
    n, size = len(frames), frames[0].size

    diffs = {}
    for i in range(1, n):
        d = np.abs(frames[i].astype(np.int16) - frames[i - 1]) > PIXEL
        if d.any():
            diffs[i] = d
    turning = turning_areas(diffs, times)
    changed = []
    for i, d in diffs.items():
        for first, last, (t, l, b, r) in turning:
            if first <= i <= last:
                d[max(0, t - 1) * CELL:(b + 1) * CELL, max(0, l - 1) * CELL:(r + 1) * CELL] = False
        if d.sum() > CHANGED * size:
            changed.append(i)

    start = next((i for k, i in enumerate(changed)
                  if times[i] - times[changed[k - 1] if k else 0] >= STILL_S), None)
    changed = [i for i in changed if start is not None and i >= start]
    steps = []  # [first changed frame, last changed frame]
    for i in changed:
        if steps and times[i] - times[steps[-1][1]] < CLOSE_S:
            steps[-1][1] = i
        else:
            steps.append([i, i])

    lum = [round(0.299 * int(s[0:2], 16) + 0.587 * int(s[2:4], 16) + 0.114 * int(s[4:6], 16))
           for s in (splash or "").replace("#", "").split(",") if s]

    def logo_at(i):
        return any(is_logo(frames[i], s, dp) for s in lum)

    page_in = None  # the place in `steps` of step 0
    for k, (_, last) in enumerate(steps):
        other = np.abs(frames[last].astype(np.int16) - frames[start - 1]) > PIXEL
        if other.sum() > PAGE_IN * size and not is_plain(frames[last]) and not logo_at(last):
            page_in = k
            break
    later = steps[page_in + 1:] if page_in is not None else []
    moves = [step_move(frames[a - 1], frames[b], dp) for a, b in later]
    swaps = [100 * float((np.abs(frames[b].astype(np.int16) - frames[a - 1]) > PIXEL).sum()) / size for a, b in later]

    plain, logo_seen = 0, None
    if start is not None:
        until = steps[page_in][1] if page_in is not None else n - 1
        logos = [i for i in range(start, until + 1) if logo_at(i)] if lum else []
        logo_seen = bool(logos) if lum else None
        begin = logos[0] if logos else start
        plain = sum(1 for i in range(begin, until + 1) if not (lum and logo_at(i)) and is_plain(frames[i]))

    moved, usable = None, None
    if button:
        b = Button(button, frames[-1], film_wide)
        tops = {}
        seen = None
        for i in range(start or 0, n):
            if i not in diffs and seen is not None:
                tops[i] = seen
                continue
            seen = b.top(frames[i])
            if seen is not None:
                tops[i] = seen
        if not tops:
            raise FilmError(f"{name}: the button never stands at full strength")
        moved = round((max(tops.values()) - min(tops.values())) * dp)
        usable = round((times[min(tops)] - times[start]) * 1000) if start is not None else None

    return dict(
        name=name,
        start_ms=round(float(times[start] - times[0]) * 1000) if start is not None else None,
        steps=len(later),
        moves_dp=[round(m * dp) for m in moves],
        total_dp=round(sum(moves) * dp),
        swap_pct=round(sum(swaps), 1),
        button_dp=moved,
        usable_ms=usable,
        still_ms=round(float(times[steps[-1][1]] - times[start]) * 1000) if steps else None,
        page_ms=round(float(times[steps[page_in][1]] - times[start]) * 1000) if page_in is not None else None,
        plain_frames=plain,
        logo_seen=logo_seen,
        frames=n,
        film_ms=round(float(times[-1] - times[0]) * 1000),
        left_out=[[round(v * CELL * dp) for v in (l, t + round(top / dp) / CELL, r - l, b - t)] for _, _, (t, l, b, r) in turning],
    )


# ---------------------------------------------------------------- the tables
def numbers(rows, key):
    return [r[key] for r in rows if r.get(key) is not None]


def cell(rows, key, how):
    v = numbers(rows, key)
    if not v:
        return "-"
    return ", ".join(str(round({"middle": median, "worst": max}[h](v))) for h in how)


def by_name(rows):
    out = {}
    for r in rows:
        out.setdefault(r["name"], []).append(r)
    return out


def table(rows):
    out = ["| name | films | total movement dp (middle, worst) | swapped % of the page (middle, worst) | button moved dp (worst) | first usable picture ms (middle, worst) "
           "| steps (middle, worst) | ms until still (middle) | plain frames after the logo (worst) | left out |",
           "|---|---|---|---|---|---|---|---|---|---|"]
    both = ("middle", "worst")
    for name, rs in by_name(rows).items():
        out.append("| " + " | ".join([
            name, str(len(rs)), cell(rs, "total_dp", both), cell(rs, "swap_pct", both), cell(rs, "button_dp", ("worst",)), cell(rs, "usable_ms", both),
            cell(rs, "steps", both), cell(rs, "still_ms", ("middle",)), cell(rs, "plain_frames", ("worst",)),
            str(max(len(r["left_out"]) for r in rs))]) + " |")
    look = [f"{name} ({max(numbers(rs, 'swap_pct')):.0f} %)" for name, rs in by_name(rows).items() if max(numbers(rs, "swap_pct"), default=0) > SWAP]
    if look:
        out += ["", "LOOK AT THESE FILMS, a part of the page became another picture after the page came in: " + ", ".join(look)]
    return "\n".join(out)


def compare(first, second, after=None):
    """Design 7.5: noise = the difference of the middles of two runs of the same app. Better = lower by more than two
    times the noise; worse = higher by more than the noise; else the same."""
    a, b, c = by_name(first), by_name(second), by_name(after or [])
    out = ["| name | number | before (middle) | noise | after (middle) | word |", "|---|---|---|---|---|---|"]
    for name in list(a) + [x for x in b if x not in a]:
        for key, words in (("total_dp", "total movement dp"), ("button_dp", "button moved dp"),
                           ("usable_ms", "first usable picture ms"), ("still_ms", "ms until still"),
                           ("plain_frames", "plain frames after the logo")):
            v1, v2, v3 = numbers(a.get(name, []), key), numbers(b.get(name, []), key), numbers(c.get(name, []), key)
            if not v1 and not v2:
                continue
            if not v1 or not v2:
                out.append(f"| {name} | {words} | {median(v1 or v2):g} | filmed in one run only | - | - |")
                continue
            was, noise = median(v1 + v2), abs(median(v1) - median(v2))
            now = median(v3) if v3 else None
            word = "-" if now is None else "better" if was - now > 2 * noise else "worse" if now - was > noise else "the same"
            loud = " (too much, above 8)" if key.endswith("_dp") and noise > 8 else ""
            out.append(f"| {name} | {words} | {was:g} | {noise:g}{loud} | {'-' if now is None else f'{now:g}'} | {word} |")
    return "\n".join(out)


def load(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("video", nargs="?")
    a.add_argument("--name")
    a.add_argument("--density", type=int, help="pixels for one inch of the film: 480 = 3 pixels for one dp")
    a.add_argument("--top", type=float, default=24, help="dp left out at the top (the status bar)")
    a.add_argument("--bottom", type=float, default=0, help="dp left out at the bottom (the bar of the phone)")
    a.add_argument("--button", help="a cut-out of the button, from a screenshot of the still page")
    a.add_argument("--splash", help="the colour behind the logo at the start, RRGGBB; more than one with commas")
    a.add_argument("--out", help="the row is added to this file")
    a.add_argument("--table", metavar="ROWS")
    a.add_argument("--compare", nargs="+", metavar="ROWS")
    o = a.parse_args()
    if o.table:
        print(table(load(o.table)))
        return 0
    if o.compare:
        if len(o.compare) not in (2, 3):
            a.error("--compare needs run1 run2 [after]")
        print(compare(*[load(p) for p in o.compare]))
        return 0
    if not (o.video and o.name and o.density):
        a.error("a film needs VIDEO, --name and --density")
    try:
        row = measure(o.video, o.name, o.density, o.top, o.bottom, o.button, o.splash)
        if row["start_ms"] is None:
            raise FilmError(f"{o.name}: nothing happens in the film (no change after a still picture)")
    except (FilmError, OSError) as e:
        print(f"FILM NOT COUNTED: {o.name}: {e}")
        return 2
    line = json.dumps(row)
    print(line)
    if o.out:
        with open(o.out, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
