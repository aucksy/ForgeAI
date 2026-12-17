"""store-truth-api (R-1074) edit script. Run: python c9_edit.py <repo root> tests|code
All or nothing: every edit's old text must be in its file exactly once and its new text must not be there yet, and
every edit of the mode is checked in memory before any file is written. On a mismatch it stops with "STOP: ..."
naming the file and the text, and writes nothing (the plan no longer fits: paste it under "Open from build", stop)."""
import os
import sys

ROOT, MODE = sys.argv[1], sys.argv[2]


def stop(msg):
    raise SystemExit("STOP: " + msg)


def apply(edits):
    """edits: [(rel, old, new)]. Checks every edit in memory first, then writes each changed file once."""
    texts = {}
    for rel, old, new in edits:
        if rel not in texts:
            with open(os.path.join(ROOT, rel), encoding="utf-8", newline="") as f:
                texts[rel] = f.read()
        text = texts[rel]
        if "\r\n" in text:  # a Windows checkout (core.autocrlf): match and write its line ends
            old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
        if text.count(new):
            stop(f"{rel}: this edit is already in the file (run each mode once, on a clean checkout): {new[:90]!r}")
        n = text.count(old)
        if n != 1:
            stop(f"{rel}: expected the text once, found it {n} times: {old[:90]!r}")
        texts[rel] = text.replace(old, new)
    for rel, text in texts.items():
        with open(os.path.join(ROOT, rel), "w", encoding="utf-8", newline="") as f:
            f.write(text)
    for rel, _, _ in edits:
        print(f"edited {rel}")


T = "scripts/ci/test_store_truth.py"
S = "scripts/ci/store_truth.py"
W = ".github/workflows/store-truth.yml"

# ------------------------------------------------------------------------------------------------ tests (task 1.1)
OLD_UNKNOWN = '''    def test_api_missing_or_page_unknown_is_unknown(self):
        self.assertIsNone(st().build_state("0.80.0", None, iso())["phone_live"])
        self.assertIsNone(st().build_state(None, [{"track": "production", "releases": [rel(80000)]}], iso())["phone_live"])
'''
NEW_UNKNOWN = '''    def test_api_missing_or_page_unknown_is_unknown(self):
        # store-truth-api (R-1074): with no page version and no earlier page read, nothing is proven (class ApiOnly)
        self.assertIsNone(st().build_state("0.80.0", None, iso())["phone_live"])
        self.assertIsNone(st().build_state(None, [{"track": "production", "releases": [rel(80000)]}], iso())["phone_live"])
        self.assertIsNone(st().build_state(None, None, iso())["phone_live"])
'''
OLD_PAGES = '''PAGE_VARIES = '<div>Version</div><div>Varies with device</div>'
'''
NEW_PAGES = '''PAGE_VARIES = '<div>Version</div><div>Varies with device</div>'
# The page's version slot since 10 Dec 2026 (shape only, no page text): Play shows no single version.
PAGE_NO_VERSION = 'x"]],"Some words"]],1],"141":[[null,[]],[[[35]],[null,[]]]],"145":[null'
'''
OLD_END = '''

if __name__ == "__main__":
    unittest.main()
'''
NEW_END = '''

PROVEN_10_DEC = {"schema": 1, "read_at": "2026-12-10T03:17:00Z", "phone_live": "0.81.0",
                 "public_page": {"version": "0.81.0", "reason": None}}


def api_truth(proven, completed, **kw):
    """An api-only read: phone_live is the last page-proven version, Play's production in its own field."""
    t = truth(proven, **kw)
    t.update({"phone_live_source": "api only", "phone_live_proven_at": "2026-12-10T03:17:00Z",
              "phone_production_completed": completed, "public_page": {"version": None, "reason": "x"}})
    return t


def prod(*rels):
    return [{"track": "production", "releases": list(rels)}]


class ApiOnly(unittest.TestCase):
    """store-truth-api (R-1074, F406, 17 Dec 2026): the public page shows no single version, so a read is "api only":
    phone_live stays the last version a page read proved, and Play's production release is written beside it."""

    def test_the_real_no_version_page_shape_gives_no_version(self):
        self.assertIsNone(st().page_version(PAGE_NO_VERSION))

    def test_no_page_version_keeps_the_proven_version_and_writes_the_api_one(self):
        s = st().build_state(None, prod(rel(85000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual((s["phone_live"], s["phone_live_source"]), ("0.81.0", "api only"))
        self.assertEqual(s["phone_live_proven_at"], "2026-12-10T03:17:00Z")
        self.assertEqual(s["phone_production_completed"], "0.85.0")
        self.assertEqual(s["phone_production_waiting"], "0.85.0")
        self.assertEqual(s["public_page"], {"version": None, "reason": st().WHY_PAGE})

    def test_an_api_only_read_carries_its_proof_date_forward(self):
        first = st().build_state(None, prod(rel(85000)), iso(hours_ago=6), prev=PROVEN_10_DEC)
        s = st().build_state(None, prod(rel(85000)), iso(), prev=first)
        self.assertEqual((s["phone_live"], s["phone_live_proven_at"]), ("0.81.0", "2026-12-10T03:17:00Z"))

    def test_a_carried_version_never_goes_above_play_production(self):
        s = st().build_state(None, prod(rel(80000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual(s["phone_live"], "0.80.0")

    def test_with_no_earlier_page_read_the_phone_version_stays_unknown(self):
        s = st().build_state(None, prod(rel(85000)), iso())
        self.assertIsNone(s["phone_live"])
        self.assertEqual((s["phone_live_source"], s["phone_production_completed"]), ("api only", "0.85.0"))
        self.assertFalse(st().is_fresh(s, NOW))

    def test_a_page_that_could_not_be_fetched_says_so(self):
        s = st().build_state(None, prod(rel(85000)), iso(), page_reason=st().WHY_PAGE_FETCH, prev=PROVEN_10_DEC)
        self.assertEqual(s["public_page"]["reason"], st().WHY_PAGE_FETCH)
        self.assertEqual(s["phone_live"], "0.81.0")

    def test_page_and_api_keep_the_lower_and_say_both(self):
        s = st().build_state("0.84.0", prod(rel(85000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual((s["phone_live"], s["phone_live_source"]), ("0.84.0", "public page and API"))
        self.assertEqual((s["phone_live_proven_at"], s["phone_production_completed"]), (iso(), "0.85.0"))
        self.assertEqual(s["phone_production_waiting"], "0.85.0")

    def test_api_only_counts_only_completed_releases(self):
        s = st().build_state(None, prod(rel(84000), rel(85000, "inProgress", fraction=0.2)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual(s["phone_production_completed"], "0.84.0")
        self.assertEqual(s["phone_production_waiting"], "0.85.0")
        self.assertEqual(s["phone_production_rollout"], 0.2)

    def test_no_completed_production_release_stays_unknown(self):
        s = st().build_state(None, [{"track": "internal", "releases": [rel(85000)]}], iso(), prev=PROVEN_10_DEC)
        self.assertIsNone(s["phone_live"])
        self.assertIsNone(s["phone_production_completed"])

    def test_page_reads_hours_apart_do_not_commit_again(self):
        a = st().build_state("0.80.0", prod(rel(81000)), iso(hours_ago=6))
        b = st().build_state("0.80.0", prod(rel(81000)), iso())
        self.assertFalse(st().should_commit(a, b, NOW))

    def test_the_run_summary_never_says_members_get_an_api_only_version(self):
        lines = "\\n".join(st().state_lines(st().build_state(None, prod(rel(85000)), iso(), prev=PROVEN_10_DEC)))
        self.assertIn("api only", lines)
        self.assertIn("last version proven on members: **0.81.0**", lines)
        self.assertIn("Play holds 0.85.0 on production; the public page shows no single version", lines)
        self.assertNotIn("what every member gets", lines)
        self.assertNotIn("None", lines)

    def test_the_run_summary_with_nothing_proven_says_so(self):
        lines = "\\n".join(st().state_lines(st().build_state(None, prod(rel(85000)), iso())))
        self.assertIn("no version proven yet", lines)
        self.assertNotIn("None", lines)

    def test_the_commit_line(self):
        api = st().build_state(None, prod(rel(85000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual(st().commit_line(api),
                         "R-667: store read: Play production holds phone 0.85.0 (api only; proven on members: 0.81.0)")
        self.assertEqual(st().commit_line(st().build_state("0.80.0", prod(rel(81000)), iso())),
                         "R-667: store read: Google Play serves phone 0.80.0")


class ApiOnlyTracker(unittest.TestCase):
    """An api-only read moves rows to Live only up to the page-proven version; newer phone rows wait for a hand move
    written "Published in vX (...)", which check_claims holds to Play's production."""

    def run_it(self, t, tag="v0.81.0"):
        return st().apply_live_truth(BACKLOG, t, lambda fid: tag, NOW)

    def test_rows_at_or_below_the_proven_version_still_flip(self):
        text, rep = self.run_it(api_truth("0.81.0", "0.85.0"))
        self.assertEqual(status_of(text, "F1")[1], "Live")
        self.assertIn("api only", rep["line"])
        self.assertIn("0.85.0", rep["line"])

    def test_rows_above_the_proven_version_wait_for_a_hand_move(self):
        text, rep = self.run_it(api_truth("0.80.0", "0.85.0"))
        self.assertEqual(status_of(text, "F1")[1], "Next release")
        self.assertEqual(rep["flipped"], [])
        f1 = [h for h in rep["held"] if h.startswith("F1 ")]
        self.assertEqual(len(f1), 1, rep["held"])
        self.assertIn("by hand", f1[0])
        self.assertIn("Published in v0.81.0 (Play Console Publishing overview, D Mon YYYY).", f1[0])

    def test_rows_above_play_production_are_held_with_plain_words(self):
        text, rep = self.run_it(api_truth("0.80.0", "0.80.0"))
        self.assertTrue(any(h.startswith("F1 ") and "production holds 0.80.0" in h for h in rep["held"]), rep["held"])

    def test_wrong_auto_rows_still_move_back(self):
        text, rep = self.run_it(api_truth("0.80.0", "0.85.0"))
        self.assertEqual(status_of(text, "F2")[1:3], ["Next release", "Built 26 Nov."])
        self.assertTrue(any("api only" in b for b in rep["back"]), rep["back"])

    def test_watch_and_admin_rows_are_held_as_before(self):
        text, rep = self.run_it(api_truth("0.81.0", "0.85.0"))
        self.assertTrue(any(h.startswith("F5 ") and "by hand" in h for h in rep["held"]), rep["held"])
        self.assertTrue(any("admin panel" in h for h in rep["held"]), rep["held"])

    def test_a_hand_move_above_play_production_is_a_claim_problem(self):
        text = BACKLOG.replace("| F6 Released fine |",
                               "| F8 Hand moved | Live | Published in v0.86.0 (Play Console Publishing overview, "
                               "17 Dec 2026). | |\\n| F9 Hand ok | Live | Published in v0.85.0 (Play Console Publishing "
                               "overview, 17 Dec 2026). | |\\n| F6 Released fine |")
        problems, notice = st().check_claims(text, api_truth("0.81.0", "0.85.0"), NOW)
        self.assertIsNone(notice)
        self.assertEqual(len(problems), 1, problems)
        self.assertIn("F8", problems[0])
        self.assertIn("0.85.0", problems[0])

    def test_a_released_claim_above_the_proven_version_says_how_to_move_it_by_hand(self):
        problems, notice = st().check_claims(BACKLOG, api_truth("0.80.0", "0.85.0"), NOW)
        self.assertEqual(len(problems), 1)
        self.assertIn("F2", problems[0])
        self.assertIn("api only", problems[0])
        self.assertIn("Published in v0.81.0", problems[0])

    def test_a_page_read_still_flips_rows_to_live(self):
        text, rep = self.run_it(truth("0.81.0"))
        self.assertEqual(status_of(text, "F1")[1], "Live")


class ReadRun(unittest.TestCase):
    """store-truth-api (R-1074): the scheduled read goes red only when Play's API cannot be read."""

    def read(self, html, tracks, prev=None):
        import contextlib
        import io
        import json
        import tempfile
        from unittest import mock
        m = st()

        def fake_tracks():
            if isinstance(tracks, Exception):
                raise tracks
            return tracks
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "truth.json")
            if prev:
                with open(out, "w", encoding="utf-8") as f:
                    json.dump(prev, f)
            env = {"GITHUB_STEP_SUMMARY": os.path.join(d, "summary.md"), "GITHUB_OUTPUT": os.path.join(d, "out.txt")}
            buf = io.StringIO()
            with mock.patch.object(m, "fetch_page", lambda: html), mock.patch.object(m, "read_tracks", fake_tracks), \\
                    mock.patch.dict(os.environ, env), contextlib.redirect_stdout(buf):
                rc = m.main(["--read", "--out", out])
            written = m.load_truth_file(out)
        return rc, (None if prev and written == prev else written), buf.getvalue()

    def test_no_version_page_and_a_readable_api_write_an_api_only_read(self):
        rc, t, log = self.read(PAGE_NO_VERSION, prod(rel(85000)), PROVEN_10_DEC)
        self.assertEqual(rc, 0)
        self.assertEqual((t["phone_live"], t["phone_live_source"]), ("0.81.0", "api only"))
        self.assertEqual(t["phone_production_completed"], "0.85.0")
        self.assertIn("::warning title=Store read: api only::", log)
        self.assertNotIn("::error", log)

    def test_a_page_not_fetched_after_a_page_read_keeps_the_proven_version(self):
        rc, t, log = self.read(None, prod(rel(85000)), PROVEN_10_DEC)
        self.assertEqual(rc, 0)
        self.assertEqual(t["public_page"]["reason"], st().WHY_PAGE_FETCH)
        self.assertEqual(t["phone_live"], "0.81.0")

    def test_an_api_that_cannot_be_read_is_red_and_writes_nothing(self):
        rc, t, log = self.read(PAGE_NO_VERSION, RuntimeError("no Play key"), PROVEN_10_DEC)
        self.assertEqual(rc, 1)
        self.assertIsNone(t)
        self.assertIn(st().WHY_API, log)

    def test_no_completed_production_release_is_red_and_writes_nothing(self):
        rc, t, log = self.read(PAGE_141, [{"track": "internal", "releases": [rel(85000)]}])
        self.assertEqual(rc, 1)
        self.assertIsNone(t)
        self.assertIn(st().WHY_NO_PROD, log)

    def test_a_page_with_a_version_keeps_the_page_rule(self):
        rc, t, log = self.read(PAGE_141, prod(rel(81000)))
        self.assertEqual(rc, 0)
        self.assertEqual((t["phone_live"], t["phone_live_source"]), ("0.80.0", "public page and API"))
        self.assertNotIn("::warning", log)


if __name__ == "__main__":
    unittest.main()
'''

# ------------------------------------------------------------------------------------------------ code (task 1.2)
DOC_OLD = '''  * docs/release/store-truth.json holds that read. Only .github/workflows/store-truth.yml writes it.
'''
DOC_NEW = '''  * When the page shows no single version (since 10 Dec 2026 Play shows "Varies with device"; the cause is not
    proven), a read is "api only" (store-truth-api, R-1074): phone_live stays the last version a page read proved
    (phone_live_proven_at), never above Play's production, and Play's newest completed production release is written
    as phone_production_completed. So every reader of phone_live, old copies of this file included, moves rows only
    on a version members were proven to have. Newer phone rows wait for a hand move written "Published in vX (Play
    Console Publishing overview, D Mon YYYY).", which check_claims holds to Play's production. Only a track list that
    cannot be read (or holds no completed production release) makes a read fail.
  * docs/release/store-truth.json holds that read. Only .github/workflows/store-truth.yml writes it.
'''
CONST_OLD = '''WHY_NO_PROD = "Play's track list shows no completed production release for the phone"
'''
CONST_NEW = '''WHY_NO_PROD = "Play's track list shows no completed production release for the phone"
# store-truth-api (R-1074, F406, 17 Dec 2026): where this read's phone version came from.
SOURCE_PAGE = "public page and API"
SOURCE_API = "api only"
API_ONLY_LINE = ("the public Play page shows no single version, so Play's API is the only source; under managed "
                 "publishing a completed release can still wait for Google's review or Publish")
HAND_MOVE = "Published in {tag} (Play Console Publishing overview, D Mon YYYY)."
PUBLISHED_RE = re.compile(r"^Published in v?(\\d+\\.\\d+\\.\\d+)")
'''
BUILD_DOC_OLD = '''def build_state(page_ver, tracks, read_at):
    """The store-truth dict from the page's version and Play's raw track list (None = not read). PURE.
    Holds no release-note text: only versions, codes, statuses, rollout fractions."""
'''
BUILD_DOC_NEW = '''def build_state(page_ver, tracks, read_at, page_reason=None, prev=None):
    """The store-truth dict from the page's version and Play's raw track list (None = not read). PURE.
    Holds no release-note text: only versions, codes, statuses, rollout fractions. page_reason: why the page gave no
    version (default WHY_PAGE). prev: the last committed read. With no page version the read is "api only":
    phone_live is prev's proven version (never above Play's production), phone_production_completed is Play's."""
'''
LIVE_OLD = '''    live = None
    if page_ver and prod_done is not None:
        live = min(page_ver, version_for_code(prod_done), key=vtuple)
'''
LIVE_NEW = '''    completed = version_for_code(prod_done) if prod_done is not None else None
    live, source, proven_at = None, None, None
    if completed:
        if page_ver:
            live, source, proven_at = min(page_ver, completed, key=vtuple), SOURCE_PAGE, read_at
        else:
            source = SOURCE_API
            carried = (prev or {}).get("phone_live")
            if carried:
                live = min(carried, completed, key=vtuple)
                proven_at = (prev or {}).get("phone_live_proven_at") or (prev or {}).get("read_at")
'''
DICT_OLD = '''        "public_page": {"version": page_ver, "reason": None if page_ver else WHY_PAGE},
        "api_reason": None if tracks is not None else WHY_API,
        "phone_live": live,
'''
DICT_NEW = '''        "public_page": {"version": page_ver, "reason": None if page_ver else (page_reason or WHY_PAGE)},
        "api_reason": None if tracks is not None else WHY_API,
        "phone_live": live,
        "phone_live_source": source,
        "phone_live_proven_at": proven_at,
        "phone_production_completed": completed,
'''
COMMIT_OLD = '''    strip = lambda d: {k: v for k, v in d.items() if k != "read_at"}  # noqa: E731
'''
COMMIT_NEW = '''    strip = lambda d: {k: v for k, v in d.items() if k not in ("read_at", "phone_live_proven_at")}  # noqa: E731
'''
LINE_OLD = '''    live = vtuple(truth["phone_live"])
    wear = truth.get("wear_production")
    rep["line"] = (f"Store read: phone {truth['phone_live']} live, Wear production {wear or 'none'}, "
                   f"read {age_text(truth, now)} ago ({truth.get('_source', 'file')}).")
'''
LINE_NEW = '''    live = vtuple(truth["phone_live"])
    wear = truth.get("wear_production")
    api_only = truth.get("phone_live_source") == SOURCE_API
    done = truth.get("phone_production_completed")
    if api_only:
        rep["line"] = (f"Store read: phone {truth['phone_live']} proven on members (public Play page read "
                       f"{str(truth.get('phone_live_proven_at'))[:10]}); Play's production holds {done} (api only: the "
                       f"public Play page shows no single version, so newer phone rows move to Live by hand), Wear "
                       f"production {wear or 'none'}, read {age_text(truth, now)} ago "
                       f"({truth.get('_source', 'file')}).")
    else:
        rep["line"] = (f"Store read: phone {truth['phone_live']} live, Wear production {wear or 'none'}, "
                       f"read {age_text(truth, now)} ago ({truth.get('_source', 'file')}).")
'''
HELD_OLD = '''            if vtuple(tag) > live:
                rep["held"].append(f"{name}: in {tag}, Play serves {truth['phone_live']} to members")
                continue
'''
HELD_NEW = '''            if vtuple(tag) > live:
                if api_only and done and vtuple(tag) <= vtuple(done):
                    rep["held"].append(f"{name}: in {tag}; Play's production holds {done} (api only), but the public "
                                       "Play page shows no single version, so nothing proves members have it. Check "
                                       "Play Console's Publishing overview, then move it by hand with Details "
                                       "starting '" + HAND_MOVE.format(tag=tag) + "'")
                elif api_only:
                    rep["held"].append(f"{name}: in {tag}, Play's production holds {done or 'no completed release'}")
                else:
                    rep["held"].append(f"{name}: in {tag}, Play serves {truth['phone_live']} to members")
                continue
'''
BACK_OLD = '''                rep["back"].append(f"{fid}: said v{m.group(1)}, Play serves {truth['phone_live']}")
'''
BACK_NEW = '''                rep["back"].append(f"{fid}: said v{m.group(1)}, " + (
                    f"proven on members: {truth['phone_live']} (api only)" if api_only
                    else f"Play serves {truth['phone_live']}"))
'''
CLAIM_OLD = '''    live = vtuple(truth["phone_live"])
    out = []
    for _, _, cells in _backlog_rows(text):
        if len(cells) < 5 or cells[2].strip() != "Live":
            continue
        m = CLAIM_RE.match(cells[3].strip())
        if m and vtuple(m.group(1)) > live:
            out.append(f"{cells[1].strip()}: says Live, 'Released in v{m.group(1)}', but Google Play serves "
                       f"{truth['phone_live']} to members (store read {truth.get('read_at')}). Put it back to "
                       "Next release; the tracker moves it to Live when Play serves it.")
    return out, None
'''
CLAIM_NEW = '''    live = vtuple(truth["phone_live"])
    api_only = truth.get("phone_live_source") == SOURCE_API
    done = truth.get("phone_production_completed") or truth["phone_live"]
    out = []
    for _, _, cells in _backlog_rows(text):
        if len(cells) < 5 or cells[2].strip() != "Live":
            continue
        m = CLAIM_RE.match(cells[3].strip())
        if m and vtuple(m.group(1)) > live:
            if api_only:
                out.append(f"{cells[1].strip()}: says Live, 'Released in v{m.group(1)}', but the last version proven "
                           f"on members is {truth['phone_live']} and Play's production holds {done} (api only, store "
                           f"read {truth.get('read_at')}). After a check in Play Console's Publishing overview, write "
                           "it as '" + HAND_MOVE.format(tag="v" + m.group(1)) + "'; otherwise put it back to Next "
                           "release.")
            else:
                out.append(f"{cells[1].strip()}: says Live, 'Released in v{m.group(1)}', but Google Play serves "
                           f"{truth['phone_live']} to members (store read {truth.get('read_at')}). Put it back to "
                           "Next release; the tracker moves it to Live when Play serves it.")
        p = PUBLISHED_RE.match(cells[3].strip())
        if p and vtuple(p.group(1)) > vtuple(done):
            out.append(f"{cells[1].strip()}: says Live, 'Published in v{p.group(1)}', but Google Play's production "
                       f"holds only {done} (store read {truth.get('read_at')}). Put it back to Next release.")
    return out, None


def commit_line(truth):
    """The commit subject store-truth.yml writes for a read (store-truth-api). PURE."""
    if truth.get("phone_live_source") == SOURCE_API:
        return (f"R-667: store read: Play production holds phone {truth.get('phone_production_completed')} (api only; "
                f"proven on members: {truth.get('phone_live') or 'none'})")
    return f"R-667: store read: Google Play serves phone {truth.get('phone_live')}"
'''
SUMMARY_OLD = '''    out = ["## What Google Play serves (store read, R-667)", "",
           f"- Phone, what every member gets: **{s['phone_live']}** (public Play page {s['public_page']['version']})"]
'''
SUMMARY_NEW = '''    out = ["## What Google Play serves (store read, R-667)", ""]
    if s.get("phone_live_source") == SOURCE_API:
        proven = (f"**{s['phone_live']}** (public Play page read {str(s.get('phone_live_proven_at'))[:10]})"
                  if s.get("phone_live") else "no version proven yet")
        out.append(f"- Phone, last version proven on members: {proven}.")
        out.append(f"- Play's production holds **{s.get('phone_production_completed')}** (api only: {API_ONLY_LINE}). "
                   f"Public Play page: {s['public_page']['reason']}.")
    else:
        out.append(f"- Phone, what every member gets: **{s['phone_live']}** (public Play page "
                   f"{s['public_page']['version']})")
'''
WAITING_OLD = '''        out.append(f"- Play holds {s['phone_production_waiting']} on production; the public page still serves "
                   f"{s['public_page']['version']}: {how}.")
'''
WAITING_NEW = '''        page = (f"the public page still serves {s['public_page']['version']}" if s["public_page"]["version"]
                else "the public page shows no single version")
        out.append(f"- Play holds {s['phone_production_waiting']} on production; {page}: {how}.")
'''
READ_OLD = '''    s = build_state(page_ver, tracks, now.strftime("%Y-%m-%dT%H:%M:%SZ"))
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if not s["phone_live"]:
        why = s["api_reason"] or (s["public_page"]["reason"] if html else WHY_PAGE_FETCH) or WHY_NO_PROD
'''
READ_NEW = '''    prev = load_truth_file(a.out)
    s = build_state(page_ver, tracks, now.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    page_reason=None if html else WHY_PAGE_FETCH, prev=prev)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if not s["phone_production_completed"]:
        why = s["api_reason"] or WHY_NO_PROD
'''
WARN_OLD = '''    prev = load_truth_file(a.out)
    commit = should_commit(prev, s, now)
'''
WARN_NEW = '''    if s["phone_live_source"] == SOURCE_API:
        print(f"::warning title=Store read: api only::{s['public_page']['reason']}. Play's production holds "
              f"{s['phone_production_completed']} (api only); the last version proven on members stays "
              f"{s['phone_live'] or 'unknown'}. Newer phone rows move to Live by hand.")
    commit = should_commit(prev, s, now)
'''
YML_HEAD_OLD = '''# so a dead job shows as an ageing file: after 7 days nothing moves to or from Live). A failed read writes
# nothing and turns this run red. The push uses this workflow's own token, which never starts other workflows.
'''
YML_HEAD_NEW = '''# so a dead job shows as an ageing file: after 7 days nothing moves to or from Live). A page with no single version
# is a warning: the read is then "api only" (store-truth-api, R-1074): the phone version stays the last one a page
# read proved, and Play's production release is written beside it. Only a track list that cannot be read (or holds
# no completed production release) writes nothing and turns this run red. The push uses this workflow's own token,
# which never starts other workflows.
'''
YML_MSG_OLD = '''          LIVE=$(python -c "import json;print(json.load(open('docs/release/store-truth.json'))['phone_live'])")
          git commit -q -m "R-667: store read: Google Play serves phone $LIVE"
'''
YML_MSG_NEW = '''          MSG=$(python -c "import json,sys;sys.path.insert(0,'scripts/ci');import store_truth as s;print(s.commit_line(json.load(open('docs/release/store-truth.json'))))")
          git commit -q -m "$MSG"
'''

if MODE == "tests":
    apply([(T, OLD_UNKNOWN, NEW_UNKNOWN), (T, OLD_PAGES, NEW_PAGES), (T, OLD_END, NEW_END)])
elif MODE == "code":
    apply([(S, DOC_OLD, DOC_NEW), (S, CONST_OLD, CONST_NEW), (S, BUILD_DOC_OLD, BUILD_DOC_NEW), (S, LIVE_OLD, LIVE_NEW),
           (S, DICT_OLD, DICT_NEW), (S, COMMIT_OLD, COMMIT_NEW), (S, LINE_OLD, LINE_NEW), (S, HELD_OLD, HELD_NEW),
           (S, BACK_OLD, BACK_NEW), (S, CLAIM_OLD, CLAIM_NEW), (S, SUMMARY_OLD, SUMMARY_NEW),
           (S, WAITING_OLD, WAITING_NEW), (S, READ_OLD, READ_NEW), (S, WARN_OLD, WARN_NEW),
           (W, YML_HEAD_OLD, YML_HEAD_NEW), (W, YML_MSG_OLD, YML_MSG_NEW)])
else:
    raise SystemExit("mode must be tests or code")
