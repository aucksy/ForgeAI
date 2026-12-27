#!/usr/bin/env python3
"""Try-out only, never landed (27 Dec 2026): the phone test's app and tools use a small server on the SAME cloud machine.

  own_server.py app            app.json (address, key, the QA stand-ins of qa-device.yml) + plain http allowed in this test build
  own_server.py key <given>    does the small server have the key that the app was built with?

10.0.2.2 is "the machine that runs me" for an Android emulator; the machine itself gets the same address on its own
loopback, so the app and the test tools use one address."""
import json
import pathlib
import re
import sys

URL = "http://10.0.2.2:54321"
KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH"  # the public example key of every local Supabase
APP = pathlib.Path("apps/mobile/app.json")
MANIFEST = pathlib.Path("apps/mobile/android/app/src/main/AndroidManifest.xml")

if sys.argv[1] == "key":
    ok = sys.argv[2] == KEY
    print("the small server's key is the app's key" if ok else "::error::the small server has another key than the app")
    sys.exit(0 if ok else 1)

j = json.loads(APP.read_text(encoding="utf-8"))
flow = pathlib.Path(".github/workflows/qa-device.yml").read_text(encoding="utf-8")
stand = json.loads(re.search(r"\['qaStandIns'\] = (\[.*?\])", flow).group(1).replace("'", '"'))
j["expo"]["extra"].update(qaStandIns=stand, supabaseUrl=URL, supabaseProxyUrl="", supabaseProxyFallbackUrls=[],
                          supabasePublishableKey=KEY)
APP.write_text(json.dumps(j, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
m = MANIFEST.read_text(encoding="utf-8")
assert m.count("<application ") == 1 and "usesCleartextTraffic" not in m
MANIFEST.write_text(m.replace("<application ", '<application android:usesCleartextTraffic="true" ', 1), encoding="utf-8")
print(f"app and tools use {URL}; {len(stand)} stand-ins; http allowed in this test build only")
