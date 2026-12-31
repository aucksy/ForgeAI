#!/usr/bin/env python3
"""R-1283 (F672): the settings of the test build that makes the App Store pictures of a gym member (trial ios-store-gym).

The gym of these pictures is made up and runs on the cloud Mac itself (store_gym_server.mjs), so no picture can show a
real gym. Only a build with the switch 'storeGym' (ios.yml, TRIAL_SWITCHES) gets this address and may use plain http;
every other build stays as it is. Runs after ios.yml wrote the stand-ins into app.json, before the iPhone project is made.

Usage: store_gym_app.py <app.json>
"""
import json
import sys

ADDRESS = "http://127.0.0.1:8787"


def with_store_gym(app: dict) -> bool:
    """Changes `app` in place when it is the build of the store pictures. True = changed."""
    expo = app["expo"]
    if "storeGym" not in expo.get("extra", {}).get("qaStandIns", []):
        return False
    expo["extra"].update(supabaseUrl=ADDRESS, supabaseProxyUrl="", supabaseProxyFallbackUrls=[], supabasePublishableKey="store-pictures-only")
    expo.setdefault("ios", {}).setdefault("infoPlist", {})["NSAppTransportSecurity"] = {"NSAllowsArbitraryLoads": True}
    return True


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as f:
        app = json.load(f)
    if with_store_gym(app):
        with open(sys.argv[1], "w", encoding="utf-8") as f:
            f.write(json.dumps(app, indent=2, ensure_ascii=False) + "\n")
        print("this build talks to the made-up gym only:", ADDRESS)
