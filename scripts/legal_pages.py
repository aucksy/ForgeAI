#!/usr/bin/env python3
"""Build the public legal pages from their one source (R-445, 10 Nov 2026).

  python scripts/legal_pages.py          -> apps/dashboard/public/privacy.html, terms.html, data-agreement.html,
                                            refund.html, delivery.html, contact.html, about.html
  python scripts/legal_pages.py --check  -> exit 1 if a published page is not exactly what the source builds

THE SOURCE (the owner approved these words "all as recommended" on 10 Nov 2026, R-443/R-445):
  docs/legal/privacy.body.html      the English privacy notice (everything inside <main> after the menu)
  docs/legal/privacy-hi.body.html   its Hindi version, shown below the English ("English wins if they differ")
  docs/legal/terms.body.html        the terms of use (A members, B gyms)
  docs/legal/data-agreement.body.html  the gym data agreement; its "Version YYYY-MM-DD." line must equal
                                    TERMS_VERSION in apps/dashboard/src/crm/auth/terms.ts and the newest
                                    entry of _terms_versions() in supabase/migrations (tests check both)
  docs/legal/refund.body.html, delivery.body.html, contact.body.html, about.body.html
                                    the 4 policy pages Razorpay and Cashfree look for (refunds and
                                    cancellation, shipping and delivery, contact, about). Approved word for
                                    word on 13 Nov 2026 (R-480; they were docs/drafts/, see
                                    docs/drafts/POLICY-PAGES.md). No [TO CONFIRM] slot may stay in them.
Change the words ONLY in those files, then run this script. Never hand-edit the pages in public/:
apps/dashboard/test/crm/legalPages.test.ts fails when a published page and its source differ.
(Until 10 Nov 2026 the source was docs/launch/PRIVACY-NOTICE.md, TERMS.md and DATA-AGREEMENT.md; the
live page had been hand-edited past them, so rebuilding would have dropped approved lines. They are
retired: each now points here.)

The admin app's site serves the pages as static files (mettleup.fit/privacy, app.mettleup.fit/privacy.html,
the old forgeai.aakashpahuja.in too; deploy/panel/hosts.js). The member app links to the privacy notice
and terms; the admin app's "I agree" box to the terms and the data agreement. No script on the pages
(the site's security policy runs none). public/delete-account.html is hand-written (Google Play's
account-deletion page) and is not built here.
"""
import hashlib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "docs", "legal")
OUT = os.path.join(ROOT, "apps", "dashboard", "public")

PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} — MettleUp</title><style>
:root{{color-scheme:light dark;--bg:#fff;--ink:#1b1f27;--muted:#5b6372;--line:#dde1e8;--accent:#c4501a}}
@media (prefers-color-scheme:dark){{:root{{--bg:#0f1218;--ink:#e9ebf0;--muted:#a0a7b5;--line:#2c313b;--accent:#f08a4b}}}}
body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:760px;margin:0 auto;padding:24px 16px 64px}}h1{{font-size:1.6rem;line-height:1.25}}h2{{font-size:1.15rem;margin-top:1.8em}}h3{{font-size:1rem;margin-top:1.4em}}
.t{{overflow-x:auto}}table{{border-collapse:collapse;font-size:.92rem}}th,td{{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}}
a{{color:var(--accent)}}nav{{font-size:.9rem;color:var(--muted)}}hr{{border:0;border-top:1px solid var(--line);margin:40px 0}}
blockquote{{border-left:4px solid var(--line);margin:0;padding:4px 14px}}
.sum{{border-left:4px solid var(--accent);padding:4px 0 4px 14px}}.sum li{{margin:4px 0}}.muted{{color:var(--muted);font-size:.92rem}}
.toc{{font-size:.92rem;columns:2;column-gap:24px;padding-left:20px}}@media (max-width:520px){{.toc{{columns:1}}}}
</style></head><body><main>
<nav><a href="/privacy.html">Privacy notice</a> · <a href="/terms.html">Terms</a> · <a href="/data-agreement.html">Data agreement</a> · <a href="/refund.html">Refunds</a> · <a href="/delivery.html">Shipping and delivery</a> · <a href="/contact.html">Contact</a> · <a href="/about.html">About</a> · <a href="/delete-account.html">Delete your account</a></nav>
{body}</main></body></html>
"""


def read(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        text = f.read().replace("\r\n", "\n")
    # ([Gym name] in the data agreement's short notice is a blank for the gym to fill: it stays.)
    if re.search(r"<script|\[(?:OWNER NAME|CONTACT EMAIL|TO CONFIRM|date of publishing)|DRAFT", text):
        raise SystemExit(f"{name}: a script, a blank or a DRAFT mark is left; fix the source first")
    return text.rstrip() + "\n"


def pages():
    da = read("data-agreement.body.html")
    if not re.search(r"<strong>Version \d{4}-\d{2}-\d{2}\.</strong>", da):
        raise SystemExit("data-agreement.body.html: no 'Version YYYY-MM-DD.' line")
    return {
        "privacy.html": PAGE.format(title="Privacy notice", body=read("privacy.body.html") + "\n<hr>\n" + read("privacy-hi.body.html")),
        "terms.html": PAGE.format(title="Terms of use", body=read("terms.body.html")),
        "data-agreement.html": PAGE.format(title="Data agreement", body=da),
        "refund.html": PAGE.format(title="Refunds and cancellation", body=read("refund.body.html")),
        "delivery.html": PAGE.format(title="Shipping and delivery", body=read("delivery.body.html")),
        "contact.html": PAGE.format(title="Contact us", body=read("contact.body.html")),
        "about.html": PAGE.format(title="About us", body=read("about.body.html")),
    }


MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


NO_TICK = os.path.join(SRC, "no-tick-needed.json")
NO_TICK_CASES = os.path.join(ROOT, "apps", "mobile", "test", "fixtures", "no-tick-cases.json")
NO_TICK_FIELDS = ("notice", "tick", "why", "en", "hi")


def fingerprint(text):
    """PURE. The sha256 of a notice's words, the same on every computer (line ends and the empty end do not count)."""
    return hashlib.sha256(text.replace("\r\n", "\n").rstrip().encode("utf-8")).hexdigest()


def tick_problem(notice, tick, en, hi, no_tick):
    """PURE. F378 (23 Dec 2026). None = the app's tick version belongs to the notice of this date: the dates are the
    same, or the notice stands in docs/legal/no-tick-needed.json with this tick version and these exact words (data
    that stays on the member's own device). Else a problem line. no_tick = the text of that file, None = no file: a
    file that does not read, or an entry with a missing field, is always a problem. The same rule as tickProblem in
    apps/mobile/test/shop/termsReask.test.ts: both run NO_TICK_CASES."""
    try:
        rows = json.loads(no_tick or "")["notices"]
    except (ValueError, KeyError, TypeError):
        rows = None
    if not isinstance(rows, list):
        return "docs/legal/no-tick-needed.json cannot be read"
    if any(not isinstance(r, dict) or any(not isinstance(r.get(k), str) or not r[k].strip() for k in NO_TICK_FIELDS)
           for r in rows):
        return "an entry of docs/legal/no-tick-needed.json has a missing field"
    if notice == tick:
        return None
    e = next((r for r in rows if r["notice"] == notice), None)
    if e is None:
        return (f"the notice of {notice} needs a new tick, or an entry in docs/legal/no-tick-needed.json "
                f"(TERMS_AGREED_VERSION is {tick}: move both together, and the tests that pin them)")
    if e["tick"] != tick:
        return f"the entry of {notice} keeps the tick of {e['tick']}, but the app says {tick}"
    if e["en"] != en or e["hi"] != hi:
        return f"the notice of {notice} has other words than its entry: read them again"
    return None


def tick_pair(privacy, hindi, join_terms, no_tick):
    """PURE. TF-194 (1b, 21 Dec 2026): the app's tick version (TERMS_AGREED_VERSION, joinTerms.ts) must belong to the
    privacy notice's "Last updated" date (termsReask.test.ts pins the pair). A partial land that moves one without the
    other turned CI red twice in 2 days; this finds it in seconds. Returns None when they match ([tick_problem]), else a
    problem line."""
    m = re.search(r"Last updated: (\d{1,2}) ([A-Z][a-z]{2}) (\d{4})\.", privacy)
    v = re.search(r"TERMS_AGREED_VERSION = '(\d{4}-\d{2}-\d{2})'", join_terms)
    if not m or not v or m.group(2) not in MONTHS:
        return "cannot read the notice's 'Last updated' line or TERMS_AGREED_VERSION"
    iso = f"{m.group(3)}-{MONTHS.index(m.group(2)) + 1:02d}-{int(m.group(1)):02d}"
    return tick_problem(iso, v.group(1), fingerprint(privacy), fingerprint(hindi), no_tick)


def wrong_cases(cases):
    """PURE. The names of the cases that [tick_problem] answers wrong; a check that cannot see a fault is no check."""
    bad = [] if len(cases) > 10 else ["fewer than 11 cases"]
    for c in cases:
        said = tick_problem(c["notice"], c["tick"], c["en"], c["hi"], c["list"])
        if (said is not None) if c["says"] is None else (c["says"] not in (said or "")):
            bad.append(f"{c['name']}: {said}")
    return bad


def main(argv):
    check = "--check" in argv
    bad = 0
    if check:
        jt = os.path.join(ROOT, "apps", "mobile", "src", "shop", "joinTerms.ts")
        if os.path.exists(jt):
            with open(NO_TICK_CASES, encoding="utf-8") as f:
                wrong = wrong_cases(json.load(f)["cases"])
            print("same  the date check answers its cases" if not wrong else "DIFFERS the date check: " + "; ".join(wrong))
            bad += 1 if wrong else 0
            no_tick = None
            if os.path.exists(NO_TICK):
                with open(NO_TICK, encoding="utf-8") as f:
                    no_tick = f.read()
            with open(jt, encoding="utf-8") as f:
                problem = tick_pair(read("privacy.body.html"), read("privacy-hi.body.html"), f.read(), no_tick)
            print("same  privacy date = app tick version" if not problem else "DIFFERS " + problem)
            bad += 1 if problem else 0
    for name, text in pages().items():
        path = os.path.join(OUT, name)
        if check:
            with open(path, encoding="utf-8") as f:
                same = f.read() == text
            print(("same  " if same else "DIFFERS ") + os.path.relpath(path, ROOT))
            bad += 0 if same else 1
        else:
            with open(path, "w", encoding="utf-8", newline="\n") as f:
                f.write(text)
            print("wrote", os.path.relpath(path, ROOT))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
