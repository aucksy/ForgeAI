#!/usr/bin/env python3
"""R-667 (family D-01): a release counts as Live only when Google Play really serves it.

A git tag is not Play, an upload is not a release, and Play's API calls a release "completed" while it still
waits for Publish (managed publishing; Google issue tracker 208842993). So:
  * "what every member gets" (the LIVE phone version) = the LOWER of what the public Play page serves and the
    newest production release Play's API calls completed. A staged rollout or a release waiting for Publish
    never counts.
  * When the page shows no single version (since 10 Dec 2026 Play shows "Varies with device"; the cause is not
    proven), a read is "api only" (store-truth-api, R-1074): phone_live stays the last version a page read proved
    (phone_live_proven_at), never above Play's production, and Play's newest completed production release is written
    as phone_production_completed. So every reader of phone_live, old copies of this file included, moves rows only
    on a version members were proven to have. Newer phone rows wait for a hand move written "Published in vX (Play
    Console Publishing overview, D Mon YYYY).", which check_claims holds to Play's production. Only a track list that
    cannot be read (or holds no completed production release) makes a read fail.
  * docs/release/store-truth.json holds that read. Only .github/workflows/store-truth.yml writes it.
  * The tracker (scripts/owner_inbox_page.py, mark_shipped) moves a backlog row to Live only on a fresh read
    (7 days or less) that serves the row's version, and moves a row it wrongly flipped back.
  * ci.yml's "Live claims match the store" fails a Live row whose "Released in vX" is above the live version.
  * play-upload.yml ends by reading every track back (--verify): the run goes red when a track lacks the build.

Modes (read-only on Play: an edit is opened to list the tracks and then DELETED, never committed):
  store_truth.py --read --out docs/release/store-truth.json
  store_truth.py --verify --tag v0.81.0 --phone-tracks internal,alpha,beta [--wear-tracks ...] [--report-only]
  store_truth.py --check-claims [--inbox docs/OWNER-INBOX.md] [--truth docs/release/store-truth.json]
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_store_truth.py'

Privacy (public repo): the public page also carries the developer's contact details, so page text is never
stored or printed; the file holds versions, version codes, statuses, rollout fractions and dates only, and
every reason is a fixed phrase from this file.
"""
import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from play_upload import (  # noqa: E402
    FALLBACK_NOTES, WEAR_CLOSED, WEAR_INTERNAL, is_production, wear_closed_track)
from release_checks import version_code_for, wear_version_code_for  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
PACKAGE = "com.mettleup.app"
TRUTH_REL = "docs/release/store-truth.json"
INBOX_REL = "docs/OWNER-INBOX.md"
PAGE_URL = "https://play.google.com/store/apps/details?id=" + PACKAGE + "&hl=en&gl=IN"
STALE_DAYS = 7
HEARTBEAT_DAYS = 3
WEAR_OFFSET = 1_000_000_000
REACHED = ("completed", "inProgress", "halted")
PUBLISH_LINE = ("Play holding a testing release does not prove testers have it: managed publishing is on, so an "
                "approved release reaches testers only after Publish in Play Console (Publishing overview).")

# Fixed reason phrases (never page text).
WHY_PAGE = "the public Play page did not show one version (page changed, or 'Varies with device')"
WHY_PAGE_FETCH = "the public Play page could not be fetched"
WHY_API = "Play's track list could not be read"
WHY_NO_PROD = "Play's track list shows no completed production release for the phone"
# store-truth-api (R-1074, F406, 17 Dec 2026): where this read's phone version came from.
SOURCE_PAGE = "public page and API"
SOURCE_API = "api only"
API_ONLY_LINE = ("the public Play page shows no single version, so Play's API is the only source; under managed "
                 "publishing a completed release can still wait for Google's review or Publish")
HAND_MOVE = "Published in {tag} (Play Console Publishing overview, D Mon YYYY)."
PUBLISHED_RE = re.compile(r"^Published in v?(\d+\.\d+\.\d+)")


# ---------- pure helpers ----------

def vtuple(v):
    """'0.81.0' or 'v0.81.0' -> (0, 81, 0), compared as numbers. PURE."""
    m = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", str(v or "").strip())
    if not m:
        raise ValueError(f"not a version like 0.81.0: {v!r}")
    return tuple(int(x) for x in m.groups())


def version_for_code(code):
    """A versionCode back to 'x.y.z' (phone MAJOR*1e6+MINOR*1e3+PATCH; watch = 1e9 + the phone's). PURE."""
    code = int(code)
    if code >= WEAR_OFFSET:
        code -= WEAR_OFFSET
    return f"{code // 1_000_000}.{(code // 1000) % 1000}.{code % 1000}"


def page_version(html):
    """The version the public Play page serves, or None (never a guess). PURE."""
    html = html or ""
    m = re.search(r'"141":\[\[\["(\d+\.\d+\.\d+)"\]\]', html)
    if m:
        return m.group(1)
    found = set(re.findall(r'\[\[\["(\d+\.\d+\.\d+)"\]\],\[\[\[\d+\]\]', html))
    return found.pop() if len(found) == 1 else None


def _codes(release):
    return [int(c) for c in release.get("versionCodes") or []]


def _stand_in(release):
    return any((n.get("text") or "").strip() == FALLBACK_NOTES for n in release.get("releaseNotes") or [])


def _newest(releases, statuses):
    codes = [c for r in releases if r.get("status") in statuses for c in _codes(r)]
    return max(codes) if codes else None


def build_state(page_ver, tracks, read_at, page_reason=None, prev=None):
    """The store-truth dict from the page's version and Play's raw track list (None = not read). PURE.
    Holds no release-note text: only versions, codes, statuses, rollout fractions. page_reason: why the page gave no
    version (default WHY_PAGE). prev: the last committed read. With no page version the read is "api only":
    phone_live is prev's proven version (never above Play's production), phone_production_completed is Play's."""
    summary = None
    prod_done = prod_any = wear_done = None
    rollout = None
    if tracks is not None:
        summary = {}
        for t in tracks:
            name = t.get("track", "?")
            rels = t.get("releases") or []
            summary[name] = [{"version": version_for_code(c), "code": c, "status": r.get("status"),
                              "user_fraction": r.get("userFraction"), "stand_in_notes": _stand_in(r)}
                             for r in rels for c in _codes(r)]
            if name == "production":
                prod_done = _newest(rels, ("completed",))
                prod_any = _newest(rels, REACHED)
                for r in rels:
                    if prod_any in _codes(r) and r.get("userFraction") is not None:
                        rollout = r.get("userFraction")
            if name == "wear:production":
                wear_done = _newest(rels, ("completed",))
    completed = version_for_code(prod_done) if prod_done is not None else None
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
    waiting = None
    if live and prod_any is not None and vtuple(version_for_code(prod_any)) > vtuple(live):
        waiting = version_for_code(prod_any)
    return {
        "schema": 1,
        "read_at": read_at,
        "package": PACKAGE,
        "public_page": {"version": page_ver, "reason": None if page_ver else (page_reason or WHY_PAGE)},
        "api_reason": None if tracks is not None else WHY_API,
        "phone_live": live,
        "phone_live_source": source,
        "phone_live_proven_at": proven_at,
        "phone_production_completed": completed,
        "phone_production_waiting": waiting,
        "phone_production_rollout": rollout if waiting else None,
        "wear_production": version_for_code(wear_done) if wear_done is not None else None,
        "tracks": summary,
    }


def _read_time(truth):
    try:
        return dt.datetime.strptime(truth["read_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    except Exception:
        return None


def freshness(truth, now):
    """(fresh?, plain reason). Fresh = read 7 days old or less AND its live version known. PURE."""
    if not isinstance(truth, dict):
        return False, "missing"
    when = _read_time(truth)
    if when is None:
        return False, "unreadable"
    days = (now - when).total_seconds() / 86400
    if days > STALE_DAYS:
        return False, f"{int(days)} days old"
    if not truth.get("phone_live"):
        return False, "unknown (the last read could not tell what members get)"
    return True, ""


def is_fresh(truth, now):
    return freshness(truth, now)[0]


def age_text(truth, now):
    when = _read_time(truth or {})
    if when is None:
        return "?"
    hours = (now - when).total_seconds() / 3600
    return f"{hours:.0f} h" if hours < 48 else f"{hours / 24:.0f} days"


def pick_newer(a, b):
    """The copy with the newer read time (a on a tie). PURE."""
    if not isinstance(a, dict):
        return b if isinstance(b, dict) else None
    if not isinstance(b, dict):
        return a
    return b if str(b.get("read_at", "")) > str(a.get("read_at", "")) else a


def should_commit(prev, new, now):
    """Commit the new read when what Play serves changed, or the last committed read is 3+ days old. PURE."""
    if not isinstance(prev, dict):
        return True
    strip = lambda d: {k: v for k, v in d.items() if k not in ("read_at", "phone_live_proven_at")}  # noqa: E731
    if strip(prev) != strip(new):
        return True
    when = _read_time(prev)
    return when is None or (now - when).total_seconds() >= HEARTBEAT_DAYS * 86400


def _track_state(track, code):
    """('holds' | 'newer' | 'missing', status, stand-in notes?) for one track and one versionCode. PURE."""
    rels = (track or {}).get("releases") or []
    for r in rels:
        if code in _codes(r) and r.get("status") != "draft":
            return "holds", r.get("status"), _stand_in(r)
    newer = _newest(rels, REACHED)
    if newer is not None and newer > code:
        return "newer", version_for_code(newer), False
    draft = any(code in _codes(r) for r in rels)
    return "missing", "draft only" if draft else None, False


def verify_rows(version, phone_tracks, wear_tracks, listed):
    """(rows, missing track names, looks like Google's review?) for the tracks a release asked for. PURE.
    The build or a newer one on a track = reached (a re-run counts). 'wear:closed' becomes Play's real Wear OS
    closed track. 'Review' = the phone tracks and wear:internal hold it, only the watch's closed/open lack it:
    Play takes one review at a time and the phone build is in it. A track Play does not list is never 'review'."""
    by_name = {t.get("track"): t for t in listed or []}
    rows, missing = [], []
    for form, names, code in (("phone", phone_tracks or [], version_code_for(version)),
                              ("watch", wear_tracks or [], wear_version_code_for(version))):
        for name in names:
            real = name
            if name == WEAR_CLOSED:
                real, _ = wear_closed_track(list(by_name))
                if real is None:
                    rows.append({"form": form, "track": WEAR_CLOSED + " (none on Play)", "state": "missing",
                                 "status": None, "stand_in_notes": False})
                    missing.append(WEAR_CLOSED)
                    continue
            state, status, stand_in = _track_state(by_name.get(real), code)
            rows.append({"form": form, "track": real, "state": state, "status": status, "stand_in_notes": stand_in})
            if state == "missing":
                missing.append(real)
    reached = {r["track"] for r in rows if r["state"] != "missing"}
    phone_ok = all(r["state"] != "missing" for r in rows if r["form"] == "phone")
    review = bool(missing) and phone_ok and WEAR_INTERNAL in reached and all(
        m in by_name and m != WEAR_INTERNAL and m.startswith("wear:") for m in missing)
    return rows, missing, review


def _backlog_rows(text):
    """Yield (line index, group, cells) for every row of the '## Feature backlog' section. PURE."""
    lines = text.split("\n")
    inside, group = False, ""
    for i, line in enumerate(lines):
        if line.startswith("## "):
            inside = line.startswith("## Feature backlog")
            continue
        if inside and line.strip() == "---":
            inside = False
            continue
        if not inside:
            continue
        if line.startswith("### "):
            group = line[4:].strip()
            continue
        if re.match(r"^\| F\d+ ", line):
            yield i, group, line.split("|")


AUTO_RE = re.compile(r"^Released in v(\d+\.\d+\.\d+)\.(?: |$)")
CLAIM_RE = re.compile(r"^Released in v?(\d+\.\d+\.\d+)")


def apply_live_truth(text, truth, tag_for, now):
    """Backlog rows moved to and from Live by the store read. PURE apart from tag_for (fid -> 'vX' or None).
    Returns (text, {"flipped", "back", "held", "line"}). A stale, missing or unknown read moves nothing."""
    rep = {"flipped": [], "back": [], "held": [], "line": ""}
    fresh, why = freshness(truth, now)
    if not fresh:
        rep["line"] = f"Store read is {why}: nothing moved to or from Live."
        return text, rep
    live = vtuple(truth["phone_live"])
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
    lines = text.split("\n")
    for i, group, cells in list(_backlog_rows(text)):
        if len(cells) < 5:
            continue
        name, status, details = cells[1].strip(), cells[2].strip(), cells[3].strip()
        fid = name.split()[0]
        if status == "Next release":
            tag = tag_for(fid)
            if not tag or not re.fullmatch(r"v\d+\.\d+\.\d+", tag):
                continue
            if group.startswith("Admin app"):
                rep["held"].append(f"{name}: in {tag}, but a phone release does not prove the admin panel "
                                   "(needs a panel build stamp)")
                continue
            if re.search(r"\bwatch\b", name, re.I):
                # No public page shows the watch version and Play's API says "completed" before managed
                # publishing goes live, so nothing here can prove a watch release reached members: move by hand.
                rep["held"].append(f"{name}: in {tag}; Play's API shows Wear OS production {wear or 'none'}, "
                                   "which cannot prove the watch is live (move it by hand after a check)")
                continue
            if vtuple(tag) > live:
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
            cells[2] = " Live "
            cells[3] = " " + ("Released in " + tag + ". " + details).strip() + " "
            lines[i] = "|".join(cells)
            rep["flipped"].append(f"{fid} -> {tag}")
        elif status == "Live":
            m = AUTO_RE.match(details)
            if m and vtuple(m.group(1)) > live:
                cells[2] = " Next release "
                cells[3] = " " + details[m.end():].strip() + " "
                lines[i] = "|".join(cells)
                rep["back"].append(f"{fid}: said v{m.group(1)}, " + (
                    f"proven on members: {truth['phone_live']} (api only)" if api_only
                    else f"Play serves {truth['phone_live']}"))
    return "\n".join(lines), rep


def check_claims(text, truth, now):
    """(problems, notice): every Live backlog row whose Details start 'Released in vX' with vX above what Play
    serves. A stale, missing or unknown read gives a notice and no problems. PURE."""
    fresh, why = freshness(truth, now)
    if not fresh:
        return [], f"Store read is {why}: the Live claims were not checked."
    live = vtuple(truth["phone_live"])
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


def load_truth_file(path):
    try:
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else None
    except Exception:
        return None


def load_truth(root=ROOT, fetch=True):
    """The newer of origin/main's copy (fetched first, 20 s limit) and the local file; None when neither."""
    local = load_truth_file(os.path.join(root, TRUTH_REL))
    if local:
        local["_source"] = "local file"
    remote = None
    if fetch:
        try:
            subprocess.run(["git", "-C", root, "fetch", "-q", "origin", "main"], capture_output=True, timeout=20)
            out = subprocess.run(["git", "-C", root, "show", "origin/main:" + TRUTH_REL], capture_output=True,
                                 text=True, encoding="utf-8", timeout=20)
            if out.returncode == 0:
                remote = json.loads(out.stdout)
                remote["_source"] = "origin/main"
        except Exception:
            remote = None
    return pick_newer(remote, local)


# ---------- Play (read-only) ----------

def fetch_page():
    req = urllib.request.Request(PAGE_URL, headers={
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
        "Accept-Language": "en-IN,en;q=0.9"})
    last = None
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001 (any network trouble = try again, then give up plainly)
            last = e
    print(f"::warning::{WHY_PAGE_FETCH} ({type(last).__name__}).")
    return None


def read_tracks():
    """Play's raw track list, through an edit that is opened and then DELETED (never committed)."""
    from play_common import service
    api = service()
    edits = api.edits()
    edit_id = edits.insert(packageName=PACKAGE, body={}).execute()["id"]
    try:
        return edits.tracks().list(packageName=PACKAGE, editId=edit_id).execute().get("tracks") or []
    finally:
        try:
            edits.delete(packageName=PACKAGE, editId=edit_id).execute()
        except Exception as e:  # noqa: BLE001 (an open edit expires by itself; the read still counts)
            print(f"::warning::The read-only edit could not be deleted ({type(e).__name__}); it expires by itself.")


def _summary(path, lines):
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


def _now():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0)


def state_lines(s):
    out = ["## What Google Play serves (store read, R-667)", ""]
    if s.get("phone_live_source") == SOURCE_API:
        proven = (f"**{s['phone_live']}** (public Play page read {str(s.get('phone_live_proven_at'))[:10]})"
                  if s.get("phone_live") else "no version proven yet")
        out.append(f"- Phone, last version proven on members: {proven}.")
        out.append(f"- Play's production holds **{s.get('phone_production_completed')}** (api only: {API_ONLY_LINE}). "
                   f"Public Play page: {s['public_page']['reason']}.")
    else:
        out.append(f"- Phone, what every member gets: **{s['phone_live']}** (public Play page "
                   f"{s['public_page']['version']})")
    if s.get("phone_production_waiting"):
        frac = s.get("phone_production_rollout")
        held = [r.get("status") for r in (s.get("tracks") or {}).get("production") or []
                if r.get("version") == s["phone_production_waiting"]]
        if "halted" in held:
            how = "its rollout is HALTED" + (f" at {frac:.0%} of members" if frac else "")
        else:
            how = f"rolling out to {frac:.0%} of members" if frac else "waiting for Publish or Google's review"
        page = (f"the public page still serves {s['public_page']['version']}" if s["public_page"]["version"]
                else "the public page shows no single version")
        out.append(f"- Play holds {s['phone_production_waiting']} on production; {page}: {how}.")
    out.append(f"- Watch (Wear OS) production: {s.get('wear_production') or 'none'}")
    out += ["", "| Track | Holds | Status |", "|---|---|---|"]
    for name, rels in sorted((s.get("tracks") or {}).items()):
        for r in rels or [{"version": "empty", "status": ""}]:
            frac = f" ({r['user_fraction']:.0%})" if r.get("user_fraction") else ""
            out.append(f"| {name} | {r.get('version')} | {r.get('status')}{frac} |")
    out += ["", "Testing tracks: Play holds them; whether testers have them is not provable from here. " + PUBLISH_LINE]
    return out


def do_read(a):
    now = _now()
    html = fetch_page()
    page_ver = page_version(html) if html else None
    tracks = None
    try:
        tracks = read_tracks()
    except Exception as e:  # noqa: BLE001
        print(f"::error::{WHY_API} ({type(e).__name__}).")
    prev = load_truth_file(a.out)
    s = build_state(page_ver, tracks, now.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    page_reason=None if html else WHY_PAGE_FETCH, prev=prev)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if not s["phone_production_completed"]:
        why = s["api_reason"] or WHY_NO_PROD
        _summary(summary, ["## Store read FAILED (R-667)", "", f"- {why}.",
                           "- The last good read stays; nothing moves to or from Live until a read works."])
        print(f"::error::Store read failed: {why}. Nothing was written.")
        return 1
    if s["phone_live_source"] == SOURCE_API:
        print(f"::warning title=Store read: api only::{s['public_page']['reason']}. Play's production holds "
              f"{s['phone_production_completed']} (api only); the last version proven on members stays "
              f"{s['phone_live'] or 'unknown'}. Newer phone rows move to Live by hand.")
    commit = should_commit(prev, s, now)
    if commit:
        os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
        with open(a.out, "w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(s, indent=2, sort_keys=True) + "\n")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"changed={'true' if commit else 'false'}\n")
    _summary(summary, state_lines(s) + ["", "File updated." if commit else "No change since the last read."])
    return 0


def verify_lines(tag, rows, missing, review):
    word = {"holds": "holds " + tag[1:], "newer": "holds a newer build", "missing": "**MISSING**"}
    out = [f"## What each Play track holds after the upload of {tag} (R-667)", "",
           "| App | Track | Result | Play's status | Notes |", "|---|---|---|---|---|"]
    for r in rows:
        status = r["status"] if r["state"] != "newer" else f"newer: {r['status']}"
        notes = "stand-in notes (What's new was missing)" if r["stand_in_notes"] else ""
        out.append(f"| {r['form']} | {r['track']} | {word[r['state']]} | {status or ''} | {notes} |")
    out += ["", PUBLISH_LINE]
    if missing and review:
        out += ["", f"WAITING FOR GOOGLE'S REVIEW (most likely): Play takes one review at a time and the phone build "
                f"is in review, so the watch's {', '.join(missing)} did not take {tag}. Re-run Play upload for "
                f"{tag} (dry run off) once that review ends; the release is not done until then."]
    elif missing:
        out += ["", f"NOT ON PLAY: {', '.join(missing)} do not hold {tag}. Read the upload log above for Play's "
                "answer, fix the track in Play Console if it is missing, then re-run Play upload for this tag."]
    return out


def do_verify(a):
    phone = [t for t in (a.phone_tracks or "").split(",") if t.strip()]
    wear = [t for t in (a.wear_tracks or "").split(",") if t.strip()]
    if any(is_production(t) for t in phone + wear):
        print("::error::--verify reads testing tracks only.")
        return 2
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    try:
        listed = read_tracks()
    except Exception as e:  # noqa: BLE001
        level = "warning" if a.report_only else "error"
        print(f"::{level}::{WHY_API} after the upload ({type(e).__name__}): nobody can tell which testers got {a.tag}.")
        return 0 if a.report_only else 1
    rows, missing, review = verify_rows(a.tag[1:], phone, wear, listed)
    _summary(summary, verify_lines(a.tag, rows, missing, review))
    if missing:
        title = "Waiting for Google's review" if review else "Release not on every Play track"
        level = "warning" if a.report_only else "error"
        print(f"::{level} title={title}::{a.tag} is not on {', '.join(missing)}. "
              + ("Re-run Play upload for this tag (dry run off) after Google's review of the phone build ends."
                 if review else "See the run summary."))
        return 0 if a.report_only else 1
    return 0


def do_check_claims(a):
    with open(a.inbox, encoding="utf-8") as f:
        text = f.read()
    problems, notice = check_claims(text, load_truth_file(a.truth), _now())
    if notice:
        print("::notice::" + notice)
    for p in problems:
        print("::error title=Live claim Play does not back::" + p)
    if not problems and not notice:
        print("Every 'Released in' Live row is served by Google Play.")
    return 1 if problems else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--read", action="store_true")
    mode.add_argument("--verify", action="store_true")
    mode.add_argument("--check-claims", action="store_true")
    ap.add_argument("--out", default=os.path.join(ROOT, TRUTH_REL))
    ap.add_argument("--tag")
    ap.add_argument("--phone-tracks", default="")
    ap.add_argument("--wear-tracks", default="")
    ap.add_argument("--report-only", action="store_true", help="a dry run: report, never turn the job red")
    ap.add_argument("--inbox", default=os.path.join(ROOT, INBOX_REL))
    ap.add_argument("--truth", default=os.path.join(ROOT, TRUTH_REL))
    a = ap.parse_args(argv)
    if a.read:
        return do_read(a)
    if a.verify:
        if not re.fullmatch(r"v\d+\.\d+\.\d+", a.tag or ""):
            print("::error::--verify needs --tag like v0.81.0")
            return 2
        return do_verify(a)
    return do_check_claims(a)


if __name__ == "__main__":
    sys.exit(main())
