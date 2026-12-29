#!/usr/bin/env python3
"""R-887 (T-06, T-08): rules for the admin-panel browser tests (apps/dashboard/e2e/*.mjs).

1. The clock has one door. page.clock is used only in support.mjs (fixClock, wait, clockTo, runClock, setClock):
   those wait for the page's own server reads to land before the clock jumps. A jump while a read is on its way
   left the panel's 60-second refresh unarmed and failed today-handled-uat.spec.mjs:137 by chance (CI run
   47206564886, 3 Dec 2026). Any other page.clock call fails here. TF-465: a test on the real day never takes a day by
   its place in the "Day" list: on a Sunday the week has one day left. Tap "Next week" first, or use fixClock.
   TF-596: a test never puts its own timer in place of setInterval or setTimeout: the test clock has put its own there,
   so the new one never runs (quick check 52627168685). Move the test clock with runClock.
2. Scroll before you check (the browser twin of scripts/ci/flow_scroll_lint.py). The number of bare
   `toBeVisible(` / `toBeInViewport(` checks per file may only go down (apps/dashboard/e2e/scroll-baseline.json);
   new checks use see(locator) from support.mjs, which scrolls the thing into view first (parts that load only near
   the screen, R-540, never show otherwise). A line marked `// in-view` is allowed (pinned bars, a sheet that is open).
3. R-978: after the line comes back (server.reconnect()), check the END state, never wait for a button to come back.
   The shared save resends by itself and closes the form, so a toBeEnabled( on its button after reconnect waits for
   a button that is gone (CI run 48820166748: 20 s on a closed form, read as a hang that was not there). Wait for the
   form to close and count the rows instead; a line marked `// still-open` is allowed (a form that must stay open).
4. R-1124: a "Membership request" form has no Cancel (its footer is Decline and the main button), so
   getByTestId('member-form-close') never comes there (CI run 50982783377: 90 s on a form that was open and right).
   Close it with getByRole('button', { name: 'Close' }).
5. R-1125: a gym's logo in a test sits in our own picture store (.../storage/v1/object/public/gym-logos/...). The panel
   drops a logo from any other address (LOGO_URL_RE, and img-src in public/_headers), so the picture never shows (try-out
   run 50986095466: the receipt without its logo, read as a fault that was not there).
6. TF-601: on a phone, Dark | Light and English | Hinglish are behind the button "Screen and language", so a radio inside
   [data-top-bar] never comes there (try-out 52637934685: 90 s). Use pickInTopBar(page, 'Dark') from support.mjs, or
   open that menu; a line marked `// computer` is allowed (a test that runs only at computer width).

  python3 scripts/ci/e2e_lint.py            check (ci.yml)
  python3 scripts/ci/e2e_lint.py --write    rewrite the baseline to today's counts (only ever lower it by hand)

Tests: scripts/ci/test_e2e_lint.py.
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
E2E = os.path.join(ROOT, "apps", "dashboard", "e2e")
BASELINE = os.path.join(E2E, "scroll-baseline.json")
DOOR = "support.mjs"

CLOCK = re.compile(r"\.clock\s*\.\s*\w+\s*\(")
OWN_TIMER = re.compile(r"\b(?:window|globalThis|self)\.set(?:Interval|Timeout)\s*=(?!=)")
DAY_BY_PLACE = re.compile(r"getByLabel\(\s*'Day'.*selectOption\(\s*\{\s*index:\s*[1-9]")
BARE = re.compile(r"\.(toBeVisible|toBeInViewport)\s*\(")
COMMENT = re.compile(r"^\s*(//|\*|/\*)")


def clock_problems(name, text):
    """Lines of one file that touch page.clock outside the door. PURE."""
    if name == DOOR:
        return []
    lines = text.splitlines()
    out = [f"{name}:{i}: page.clock outside support.mjs; use fixClock / wait / clockTo / runClock / setClock"
           for i, line in enumerate(lines, 1) if CLOCK.search(line) and not COMMENT.match(line)]
    out += [f"{name}:{i}: an own timer never runs under the test clock; move the clock with runClock"
            for i, line in enumerate(lines, 1) if OWN_TIMER.search(line) and not COMMENT.match(line)]
    if "fixClock(" not in text:
        out += [f"{name}:{i}: on a Sunday the \"Day\" list has one day; tap 'Next week' first, or use fixClock"
                for i, line in enumerate(lines, 1) if DAY_BY_PLACE.search(line) and not COMMENT.match(line)
                and "'Next week'" not in "\n".join(lines[max(0, i - 16):i])]
    return out


TEST_START = re.compile(r"^\s*test(\.\w+)?\(")
RECONNECT = re.compile(r"\.reconnect\(\s*\)")
ENABLED = re.compile(r"\.toBeEnabled\s*\(")


def reconnect_problems(name, text):
    """toBeEnabled( after .reconnect() in the same test, unless the line says `// still-open`. PURE."""
    out, back = [], False
    for i, line in enumerate(text.splitlines(), 1):
        if TEST_START.match(line):
            back = False
        if COMMENT.match(line):
            continue
        if RECONNECT.search(line):
            back = True
        elif back and ENABLED.search(line) and "// still-open" not in line:
            out.append(f"{name}:{i}: toBeEnabled( after the line is back: the save may have closed the form; wait for "
                       f"the form to close and count the rows, or mark the line `// still-open`")
    return out


REQUEST_FORM = re.compile(r"\b(?:const|let)\s+(\w+)\s*=\s*sheet\(\s*\w+\s*,\s*['\"]Membership request['\"]")
FORM_CANCEL = re.compile(r"(\w+|sheet\([^)]*Membership request[^)]*\))\.getByTestId\(\s*['\"]member-form-close['\"]")


def request_close_problems(name, text):
    """The Cancel of the Add member form, looked for on a request form, which has none. PURE."""
    out, forms = [], set()
    for i, line in enumerate(text.splitlines(), 1):
        if TEST_START.match(line):
            forms = set()
        if COMMENT.match(line):
            continue
        forms.update(REQUEST_FORM.findall(line))
        for who in FORM_CANCEL.findall(line):
            if who in forms or who.startswith("sheet("):
                out.append(f"{name}:{i}: a \"Membership request\" form has no Cancel, so member-form-close never comes; "
                           f"close it with getByRole('button', {{ name: 'Close' }})")
    return out


LOGO_LINK = re.compile(r"\b(?:\w*logo\w*)\s*[:=]\s*(['\"`])(https?://.*?)\1", re.I)


def logo_link_problems(name, text):
    """A gym logo on an address that the panel never loads. PURE."""
    return [f"{name}:{i}: the panel never loads a logo from {url[:60]}; use .../storage/v1/object/public/gym-logos/"
            f"<48 hex>/<name> (LOGO_URL_RE in packages/theme/src/brand.ts)"
            for i, line in enumerate(text.splitlines(), 1) if not COMMENT.match(line)
            for _, url in LOGO_LINK.findall(line) if "/storage/v1/object/public/gym-logos/" not in url]


TOP_BAR_RADIO = re.compile(r"data-top-bar.*'radio(?:group)?'")


def top_bar_problems(name, text):
    """A switch of the computer's top bar, which a phone does not have. PURE."""
    if name in (DOOR, "r561-uat.spec.mjs", "r573-uat.spec.mjs"):  # these two set a computer width themselves
        return []
    return [f"{name}:{i}: a phone has no switches in its top bar; use pickInTopBar (support.mjs), or mark // computer"
            for i, line in enumerate(text.splitlines(), 1)
            if TOP_BAR_RADIO.search(line) and "// computer" not in line and not COMMENT.match(line)]


def pin_server_problems(name, text):
    """TF-461: "Set your own PIN" comes only from a gym server with the PIN part, and the pretend server has it off."""
    if "'Set your own PIN'" in text and "pinServer" not in text:
        return [f"{name}: waits for 'Set your own PIN', but never sets server.pinServer = true (support.mjs has it off)"]
    return []


def bare_count(text):
    """Bare visible-checks in one file (comment lines and `// in-view` lines do not count). PURE."""
    return sum(len(BARE.findall(line)) for line in text.splitlines()
               if not COMMENT.match(line) and "// in-view" not in line)


def scroll_problems(counts, baseline):
    """Files with more bare checks than their baseline (a new file has 0). PURE."""
    return [f"{n}: {c} bare toBeVisible/toBeInViewport checks, baseline {baseline.get(n, 0)}: use see(locator) from "
            f"support.mjs (it scrolls first), or mark a line `// in-view` when it must be seen unscrolled"
            for n, c in sorted(counts.items()) if c > baseline.get(n, 0)]


def read_all():
    out = {}
    for p in sorted(glob.glob(os.path.join(E2E, "*.mjs"))):
        with open(p, encoding="utf-8") as fh:
            out[os.path.basename(p)] = fh.read()
    return out


def main(argv):
    files = read_all()
    counts = {n: bare_count(t) for n, t in files.items()}
    if "--write" in argv:
        with open(BASELINE, "w", encoding="utf-8", newline="\n") as fh:
            json.dump({n: c for n, c in sorted(counts.items()) if c}, fh, indent=1)
            fh.write("\n")
        print(f"baseline written: {sum(counts.values())} bare checks in {sum(1 for c in counts.values() if c)} files")
        return 0
    with open(BASELINE, encoding="utf-8") as fh:
        baseline = json.load(fh)
    problems = ([p for n, t in files.items() for p in clock_problems(n, t)] + scroll_problems(counts, baseline)
                + [p for n, t in files.items() for p in reconnect_problems(n, t)]
                + [p for n, t in files.items() for p in request_close_problems(n, t)]
                + [p for n, t in files.items() for p in logo_link_problems(n, t)]
                + [p for n, t in files.items() for p in top_bar_problems(n, t)]
                + [p for n, t in files.items() for p in pin_server_problems(n, t)])
    for p in problems:
        print(f"::error::{p}")
    lower = [n for n, c in counts.items() if c < baseline.get(n, 0)]
    if lower:
        print(f"::notice::fewer bare checks than the baseline in {', '.join(sorted(lower))}: lower "
              f"apps/dashboard/e2e/scroll-baseline.json (python3 scripts/ci/e2e_lint.py --write)")
    print(f"e2e lint: {len(files)} files, {sum(counts.values())} bare visible-checks "
          f"(baseline {sum(baseline.values())}), {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
