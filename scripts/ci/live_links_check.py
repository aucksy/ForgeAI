#!/usr/bin/env python3
"""F396 (R-1085, 18 Dec 2026): read the LIVE app-link files the phones and stores fetch, and ask Google and Apple.

Gap LIVE-FILE-NEVER-READ: the Android file was live once (14 Oct 2026), then the CI copy of the built site dropped
the hidden .well-known folder and the live server answered a web page instead, for weeks, and no check read it. The
panel Worker now answers both files itself (deploy/panel/wellKnown.js); this script reads what the live server says.

For each host in HOSTS (the 2 hosts in apps/mobile/app.json):
  - /.well-known/assetlinks.json and /.well-known/apple-app-site-association answer 200, a content type starting
    with application/json, and parse as JSON (redirects are NOT followed: a 3xx is a problem);
  - the Android file names com.mettleup.app and the Preview app com.mettleup.app.preview (owner ask 19 Dec 2026); the
    iPhone file names 6LR22K4WZ9.com.mettleup.app;
  - Google's statements:check says "linked": true for each fingerprint of each of those 2 apps in that host's live file;
  - Apple's copy (app-site-association.cdn-apple.com) answers 200 JSON naming the appID (left out with --skip-apple,
    used only on the deploy day, before Apple's copy refreshes).
Each problem is one plain line. Exit 1 when any, else "Live app-link files: OK" and exit 0.
Standard library only. Runs every night (.github/workflows/nightly.yml, job live-links) and by hand (tasks 2.5, 6.3).

Run: python3 scripts/ci/live_links_check.py [--skip-apple]
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Callable

HOSTS = ("app.mettleup.fit", "forgeai.aakashpahuja.in")
PACKAGE = "com.mettleup.app"
PREVIEW_PACKAGE = "com.mettleup.app.preview"
PACKAGES = (PACKAGE, PREVIEW_PACKAGE)
APP_ID = "6LR22K4WZ9.com.mettleup.app"
ANDROID = "assetlinks.json"
IPHONE = "apple-app-site-association"
RELATION = "delegate_permission/common.handle_all_urls"

Fetch = Callable[[str], "tuple[object, str, str]"]


def file_url(host: str, name: str) -> str:
    return f"https://{host}/.well-known/{name}"


def google_url(host: str, fingerprint: str, package: str = PACKAGE) -> str:
    q = urllib.parse.urlencode({
        "source.web.site": f"https://{host}",
        "relation": RELATION,
        "target.android_app.package_name": package,
        "target.android_app.certificate.sha256_fingerprint": fingerprint,
    })
    return f"https://digitalassetlinks.googleapis.com/v1/statements:check?{q}"


def apple_url(host: str) -> str:
    return f"https://app-site-association.cdn-apple.com/a/v1/{host}"


def _json(body: str):
    try:
        return json.loads(body)
    except (TypeError, ValueError):
        return None


def _read_file(fetch: Fetch, host: str, name: str, out: list[str]):
    """The parsed live file, or None (each problem appended to out)."""
    status, ctype, body = fetch(file_url(host, name))
    where = f"{host}/.well-known/{name}"
    if status != 200:
        out.append(f"{where}: HTTP {status}")
        return None
    if not (ctype or "").lower().startswith("application/json"):
        out.append(f"{where}: {ctype or 'no content type'}, not application/json")
        return None
    data = _json(body)
    if data is None:
        out.append(f"{where}: not JSON")
        return None
    return data


def _fingerprints(links, package: str = PACKAGE) -> list[str]:
    prints: list[str] = []
    if not isinstance(links, list):
        return prints
    for entry in links:
        target = entry.get("target", {}) if isinstance(entry, dict) else {}
        if target.get("package_name") == package:
            for fp in target.get("sha256_cert_fingerprints", []) or []:
                if fp not in prints:
                    prints.append(fp)
    return prints


def _app_ids(aasa) -> list[str]:
    ids: list[str] = []
    try:
        for d in aasa["applinks"]["details"]:
            ids += list(d.get("appIDs", []))
            if "appID" in d:
                ids.append(d["appID"])
    except (KeyError, TypeError, AttributeError):
        pass
    return ids


def problems(fetch: Fetch, skip_apple: bool = False) -> list[str]:
    """Every problem line, in a fixed order. fetch(url) -> (status, content_type, body_text); pure otherwise."""
    out: list[str] = []
    prints_by_host: dict[str, list[tuple[str, str]]] = {}
    for host in HOSTS:
        links = _read_file(fetch, host, ANDROID, out)
        if links is not None:
            pairs: list[tuple[str, str]] = []
            for package in PACKAGES:
                prints = _fingerprints(links, package)
                if not prints:
                    out.append(f"{host}/.well-known/{ANDROID}: no {package}")
                pairs += [(package, fp) for fp in prints]
            prints_by_host[host] = pairs
        aasa = _read_file(fetch, host, IPHONE, out)
        if aasa is not None and APP_ID not in _app_ids(aasa):
            out.append(f"{host}/.well-known/{IPHONE}: no {APP_ID}")
    for host in HOSTS:
        for package, fp in prints_by_host.get(host, []):
            status, _ctype, body = fetch(google_url(host, fp, package))
            data = _json(body) if status == 200 else None
            if not (isinstance(data, dict) and data.get("linked") is True):
                out.append(f"Google does not link it: {host} {package} {fp}")
    if not skip_apple:
        for host in HOSTS:
            status, _ctype, body = fetch(apple_url(host))
            if status != 200:
                out.append(f"Apple's copy for {host}: HTTP {status}")
                continue
            data = _json(body)
            if data is None or APP_ID not in _app_ids(data):
                out.append(f"Apple's copy for {host}: no appID")
    return out


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401 - urllib hook
        return None


def real_fetch(url: str) -> "tuple[object, str, str]":
    """GET without following redirects, 20 s timeout. A network failure is a status like 'no answer (timed out)'."""
    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(url, headers={"User-Agent": "mettleup-live-links-check/1.0", "Accept": "application/json"})
    try:
        with opener.open(req, timeout=20) as res:
            return res.status, res.headers.get("Content-Type", ""), res.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace") if e.fp else ""
        return e.code, e.headers.get("Content-Type", "") if e.headers else "", body
    except (urllib.error.URLError, OSError) as e:
        reason = getattr(e, "reason", e)
        return f"no answer ({reason})", "", ""


def main(argv: list[str] | None = None, fetch: Fetch = real_fetch) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--skip-apple", action="store_true", help="leave out Apple's copy (deploy day only)")
    args = ap.parse_args(argv)
    print(dt.datetime.now(dt.timezone.utc).strftime("Live app-link files, read %Y-%m-%d %H:%M:%S UTC"))

    def recording(url: str):
        status, ctype, body = fetch(url)
        print(f"read {url}: HTTP {status}, {ctype or 'no content type'}")
        return status, ctype, body

    found = problems(recording, skip_apple=args.skip_apple)
    for line in found:
        print(line)
    if found:
        return 1
    print("Live app-link files: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
