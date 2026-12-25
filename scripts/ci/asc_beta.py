"""R-996: put a TestFlight build in an external test group with its notes and send it for Beta App Review,
through the App Store Connect API (no browser sign-in).

Steps (each one is skipped when it is already done, so a re-run is safe):
  1. find the build of <version> (newest upload), wait while Apple still processes it; a build of an Apple Watch test run
     is never taken (R-1275), so it reads the runs of ios-release.yml from GitHub;
  2. set its "What to Test" notes (betaBuildLocalizations) to the notes file;
  3. add it to the external group (by name, default "Friends test");
  4. submit it for Beta App Review (betaAppReviewSubmissions);
  5. print the build number and the review state.
It never touches the App Store version, production, or any other group.

Env: ASC_KEY_ID, ASC_ISSUER_ID, and the key file path in ASC_KEY_PATH (scripts/ci/asc_key.py makes it); GITHUB_TOKEN,
GITHUB_REPOSITORY.
Use: python3 scripts/ci/asc_beta.py --app 6836681097 --version 0.83.0 --notes docs/release/whats-new-0.83.0.txt
     [--group "Friends test"] [--read-only] [--wait-min 45] [--link-limit 1000]
--link-limit N (onboarding-signup-fixes task 4.3; owner yes 17 Dec 2026): only raises how many people may join through the
group's public link, reads it back and stops there: no build, notes or review is touched.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watch_app_stays as was  # noqa: E402

API = "https://api.appstoreconnect.apple.com/v1"
NOTES_MAX = 4000  # Apple's limit for What to Test
ERROR_MAX = 1500  # this much of an error text of Apple goes into the log


def read_notes(text):
    """PURE. The notes file -> the What to Test text: line ends made plain, outer blank lines gone. ValueError when
    empty or longer than Apple allows."""
    t = (text or "").replace("\r\n", "\n").replace("\r", "\n").strip("\n").strip()
    if not t:
        raise ValueError("the notes file is empty")
    if len(t) > NOTES_MAX:
        raise ValueError(f"the notes are {len(t)} characters; Apple allows {NOTES_MAX}")
    return t


def pick_build(builds, watch_numbers=()):
    """PURE. From /builds data (one version), the newest upload that is not expired and no Apple Watch test build (R-1275),
    or None. Such a build has the mark "internal only", or, when Apple did not set it, the run number of a watch run."""
    watch = {str(n) for n in watch_numbers}
    live = [b for b in builds if not (b.get("attributes") or {}).get("expired")
            and (b.get("attributes") or {}).get("buildAudienceType") != "INTERNAL_ONLY"
            and (b.get("attributes") or {}).get("version") not in watch]
    if not live:
        return None
    return max(live, key=lambda b: (b.get("attributes") or {}).get("uploadedDate") or "")


def pick_group(groups, name):
    """PURE. The external group with exactly this name, or None (an internal group never counts)."""
    for g in groups:
        a = g.get("attributes") or {}
        if a.get("name") == name and not a.get("isInternalGroup"):
            return g
    return None


LINK_LIMIT_MAX = 10000  # Apple's limit for people on a public link


def link_line(group):
    """PURE. The group's public link in one line: on or off, the address, and how many people may join."""
    a = group.get("attributes") or {}
    limit = a.get("publicLinkLimit") if a.get("publicLinkLimitEnabled") else "none set"
    return (f"LINK: enabled = {bool(a.get('publicLinkEnabled'))}; link = {a.get('publicLink')}; "
            f"limit = {limit}")


def link_limit_body(group, limit):
    """PURE. The PATCH body that changes only the limit. ValueError for a number Apple does not take, or when the link
    is off (this never switches a link on)."""
    if not 1 <= limit <= LINK_LIMIT_MAX:
        raise ValueError(f"the limit must be 1 to {LINK_LIMIT_MAX}, not {limit}")
    if not (group.get("attributes") or {}).get("publicLinkEnabled"):
        raise ValueError("the group's public link is off; this step never switches it on")
    return {"data": {"type": "betaGroups", "id": group["id"],
                     "attributes": {"publicLinkLimitEnabled": True, "publicLinkLimit": limit}}}


def short(text):
    """PURE. The beginning of a long error text, cut at a space: half an address would pass the cleaning of asc_watch.py."""
    return text if len(text) <= ERROR_MAX else re.sub(r"\S*$", "", text[:ERROR_MAX]) + "..."


def token():
    import jwt  # PyJWT, installed by the workflow
    key = open(os.environ["ASC_KEY_PATH"]).read()
    now = int(time.time())
    return jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 15 * 60,
                       "aud": "appstoreconnect-v1"}, key, algorithm="ES256",
                      headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})


def call(method, path, body=None, params=None):
    url = path if path.startswith("http") else API + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method,
                                 headers={"Authorization": f"Bearer {token()}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = short(e.read().decode("utf-8", "replace"))
        raise SystemExit(f"::error::App Store Connect {method} {path} -> {e.code}: {detail}")


def watch_numbers():
    """The build numbers of the Apple Watch test runs. Red when GitHub gives no list: then nobody knows which build is one."""
    try:
        return was.watch_numbers()
    except Exception as e:
        raise SystemExit("::error::It is not known which builds are Apple Watch test builds "
                         f"({type(e).__name__}). Start this job again.")


def find_build(app, version, wait_min):
    deadline = time.time() + wait_min * 60
    while True:
        res = call("GET", "/builds", params={"filter[app]": app, "filter[preReleaseVersion.version]": version,
                                             "sort": "-uploadedDate", "limit": "20"})
        b = pick_build(res.get("data") or [], watch_numbers())  # read after Apple's list, so each build has its run
        state = ((b or {}).get("attributes") or {}).get("processingState")
        if b and state == "VALID":
            return b
        if b and state in ("FAILED", "INVALID"):
            raise SystemExit(f"::error::build {b['attributes'].get('version')} of {version}: Apple says {state}")
        if time.time() > deadline:
            raise SystemExit(f"::error::no processed build of {version} after {wait_min} min (last state: {state})")
        print(f"waiting: build of {version} is {state or 'not there yet'}")
        time.sleep(60)


def set_notes(build_id, notes, app):
    locs = call("GET", f"/builds/{build_id}/betaBuildLocalizations").get("data") or []
    if locs:
        for loc in locs:
            if (loc.get("attributes") or {}).get("whatsNew") == notes:
                print(f"notes: already set ({loc['attributes'].get('locale')})")
                continue
            call("PATCH", f"/betaBuildLocalizations/{loc['id']}",
                 {"data": {"type": "betaBuildLocalizations", "id": loc["id"], "attributes": {"whatsNew": notes}}})
            print(f"notes: set ({loc['attributes'].get('locale')})")
        return
    app_locs = call("GET", f"/apps/{app}/betaAppLocalizations").get("data") or []
    locale = ((app_locs[0].get("attributes") or {}).get("locale")) if app_locs else "en-US"
    call("POST", "/betaBuildLocalizations",
         {"data": {"type": "betaBuildLocalizations", "attributes": {"whatsNew": notes, "locale": locale},
                   "relationships": {"build": {"data": {"type": "builds", "id": build_id}}}}})
    print(f"notes: created ({locale})")


def find_group(app, name):
    groups = call("GET", "/betaGroups", params={"filter[app]": app, "limit": "200"}).get("data") or []
    g = pick_group(groups, name)
    if not g:
        raise SystemExit(f"::error::no external TestFlight group named {name!r}")
    return g


def set_link_limit(app, name, limit):
    g = find_group(app, name)
    print("before " + link_line(g))
    call("PATCH", f"/betaGroups/{g['id']}", link_limit_body(g, limit))
    g = find_group(app, name)
    print("after " + link_line(g))
    if (g.get("attributes") or {}).get("publicLinkLimit") != limit:
        raise SystemExit("::error::Apple did not keep the new link limit")


def in_group(build_id, group_id):
    """Apple does not allow reading a build's groups (GET /builds/{id}/betaGroups -> 403, 'allowed: CREATE, DELETE'),
    so read the group's build ids instead."""
    ids = call("GET", f"/betaGroups/{group_id}/relationships/builds", params={"limit": "200"}).get("data") or []
    return any(x.get("id") == build_id for x in ids)


def add_to_group(build_id, app, name):
    g = find_group(app, name)
    if in_group(build_id, g["id"]):
        print(f"group: already in {name!r}")
        return
    call("POST", f"/betaGroups/{g['id']}/relationships/builds", {"data": [{"type": "builds", "id": build_id}]})
    print(f"group: added to {name!r}")


def review_state(build_id):
    sub = call("GET", f"/builds/{build_id}/betaAppReviewSubmission").get("data")
    detail = call("GET", f"/builds/{build_id}/buildBetaDetail").get("data") or {}
    return ((sub or {}).get("attributes") or {}).get("betaReviewState"), \
        (detail.get("attributes") or {}).get("externalBuildState"), sub


def submit(build_id):
    review, external, sub = review_state(build_id)
    if sub:
        print(f"review: already submitted ({review})")
        return
    call("POST", "/betaAppReviewSubmissions",
         {"data": {"type": "betaAppReviewSubmissions",
                   "relationships": {"build": {"data": {"type": "builds", "id": build_id}}}}})
    print("review: submitted for Beta App Review")


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--app", required=True)
    ap.add_argument("--version", required=True)
    ap.add_argument("--notes")
    ap.add_argument("--group", default="Friends test")
    ap.add_argument("--wait-min", type=int, default=45)
    ap.add_argument("--read-only", action="store_true")
    ap.add_argument("--link-limit", type=int)
    a = ap.parse_args(argv)
    if a.link_limit is not None:
        set_link_limit(a.app, a.group, a.link_limit)
        return 0
    build = find_build(a.app, a.version, 0 if a.read_only else a.wait_min)
    bid, num = build["id"], build["attributes"].get("version")
    print(f"build: {a.version} ({num}), id {bid}, processing {build['attributes'].get('processingState')}")
    if not a.read_only:
        if not a.notes:
            raise SystemExit("::error::--notes is needed unless --read-only")
        notes = read_notes(open(a.notes, encoding="utf-8").read())
        set_notes(bid, notes, a.app)
        add_to_group(bid, a.app, a.group)
        submit(bid)
    review, external, _ = review_state(bid)
    group = find_group(a.app, a.group)
    groups = [a.group] if in_group(bid, group["id"]) else []
    print(link_line(group))
    print(f"RESULT: {a.version} ({num}): Beta App Review = {review or 'not submitted'}; "
          f"external state = {external}; groups = {groups}")
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write(f"**{a.version} ({num})**: Beta App Review = {review or 'not submitted'}; external = {external}; "
                    f"groups = {', '.join(g or '?' for g in groups)}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
