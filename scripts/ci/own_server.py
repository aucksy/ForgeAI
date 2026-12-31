#!/usr/bin/env python3
"""A phone test with its own small gym server on the SAME cloud machine (27 Dec 2026, H/TEST-SERVER-FOR-PHONES-27dec.md).

qa-device.yml with own_server=true uses it: the live server gets no test gym and no load from that run. Proven with the
whole Android round 52066102305 and the small one 52114244776. Such a run never opens the release gate: its name holds
no "api 34" (phone_gate.partial_kind).

  own_server.py app                 app.json gets the small server's address and key; plain http in this test build only
  own_server.py key <given>         does the small server have the key that the app was built with?
  own_server.py split "<parts>"     prints the parts that can run here; the others go to stderr as a warning
  own_server.py named "<parts>"     exit 1 when a NAMED part cannot run here
  own_server.py yes "<parts>"       prints true when every part can run here, else false

10.0.2.2 is "the machine that runs me" for an Android emulator; the action own-server gives the machine the same
address on its own loopback, so the app and the test tools use one address."""
import json
import pathlib
import sys

URL = "http://10.0.2.2:54321"
KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH"  # the public example key of every local Supabase, no secret
APP = pathlib.Path("apps/mobile/app.json")
MANIFEST = pathlib.Path("apps/mobile/android/app/src/main/AndroidManifest.xml")
# These show a gym's logo, and the app takes a logo only from an https address with a real name (packages/theme
# brand.ts LOGO_URL_RE). The rule stays, so these parts stay on the live server.
LIVE_ONLY = ("br", "uatc", "uat", "u517", "u1405logo")


def words(text):
    return [w for w in text.replace(",", " ").split() if w]


def split(text):
    """PURE. (the parts that can run on the small server, the parts that need the live one)."""
    ws = words(text)
    return [w for w in ws if w not in LIVE_ONLY], [w for w in ws if w in LIVE_ONLY]


def pointed(app_json):
    """PURE. app.json for the small server: address, key, and no way round over our own proxy."""
    app_json["expo"].setdefault("extra", {}).update(
        supabaseUrl=URL, supabaseProxyUrl="", supabaseProxyFallbackUrls=[], supabasePublishableKey=KEY)
    return app_json


def http_allowed(manifest):
    """PURE. The manifest of this test build with plain http (the small server has no certificate)."""
    if manifest.count("<application ") != 1 or "usesCleartextTraffic" in manifest:
        raise ValueError("AndroidManifest.xml changed: look at how the test build allows http")
    return manifest.replace("<application ", '<application android:usesCleartextTraffic="true" ', 1)


def main(argv):
    what, given = (argv + ["", ""])[:2]
    if what == "key":
        ok = given == KEY
        print("the small server's key is the app's key" if ok else "::error::the small server has another key than the app")
        return 0 if ok else 1
    if what == "split":
        can, cannot = split(given)
        if cannot:
            print("::warning::NOT RUN HERE, they need the live server: " + " ".join(cannot), file=sys.stderr)
        print(" ".join(can))
        return 0
    if what == "named":
        cannot = split(given)[1]
        if not words(given):
            print("::error::own_server needs `only`: name the parts")
            return 1
        if cannot:
            print("::error::these parts need the live server, start them without own_server: " + " ".join(cannot))
            return 1
        return 0
    if what == "yes":
        print("true" if words(given) and not split(given)[1] else "false")
        return 0
    if what == "app":
        APP.write_text(json.dumps(pointed(json.loads(APP.read_text(encoding="utf-8"))), indent=2, ensure_ascii=False)
                       + "\n", encoding="utf-8")
        MANIFEST.write_text(http_allowed(MANIFEST.read_text(encoding="utf-8")), encoding="utf-8")
        print(f"app and test tools use {URL}; plain http in this test build only")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
