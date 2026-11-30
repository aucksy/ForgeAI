#!/usr/bin/env bash
# R-724 (test only): the watch lock test, phone half (.github/workflows/watch-lock.yml, job "phone").
#
# A real phone and a real watch cannot be paired in CI (pairing needs the Wear OS companion app from the
# Play Store and a Google sign-in). So the test is split at the one place the two apps meet, the
# /forge/workout data item: this half drives the real QA phone app with Maestro and keeps, after each step,
# exactly what the phone hands the watch; the watch half (watch_lock_watch.sh) puts each item on the real
# watch app and photographs it.
#
# The phone's Wear Data Layer service is switched off (as watch_feel.sh does on the watch), so every
# /forge/workout item stays in the phone's own outbox (WearSync U-W2, saved in forgeai_wear_sync.xml) and is
# read with adb root. The phone's ForgeWear log ("watch next: ...") is kept too.
#
# Steps (the 3 owner steps, R-721 plan rules):
#   P1 free month (day 5): start a workout, 3 sets, tick set 1          (the baseline)
#   P2 Basic (day 31) while that workout is open: tick set 2           (step 1: the watch keeps the workout)
#   P3 finish the workout                                              (step 2: the lock words are saved)
#   P4 start the next workout, still on Basic                          (step 2: the watch gets the lock)
#   P5 MettleUp Plus from a gym (QA link) while P4's workout is open   (step 3: the watch opens at once)
#
# Usage: watch_lock_phone.sh <qa.apk> <out-dir>     exit 1 when a step or a check fails
set -uo pipefail

APK="$1"
OUT="$2"
PKG=com.mettleup.app
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
QA="$ROOT/apps/mobile/qa"
ITEMS="$ROOT/scripts/ci/watch_lock_items.py"
P="$OUT/phone"
mkdir -p "$P" "$OUT/items"
: > "$P/events.txt"
: > "$P/times.txt"
log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$P/events.txt"; }
rc=0

adb wait-for-device
adb root || true
sleep 3
adb wait-for-device
if [ "$(adb shell id -u | tr -d '\r')" != "0" ]; then
  echo "::error::adb root is not available on the phone emulator"
  exit 1
fi
log "phone: API $(adb shell getprop ro.build.version.sdk | tr -d '\r'), $(adb shell wm size | tr -d '\r')"
adb install -r "$APK" || { echo "::error::QA app did not install"; exit 1; }
log "app $(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d ' \r')"
sleep 30
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow || true
adb logcat -G 16M || true

# The phone's Wear Data Layer off: only Google Play services' wearable BIND services (watch_feel.sh's way).
GMS=com.google.android.gms
comps=$(adb shell pm query-services --components -a com.google.android.gms.wearable.BIND 2>/dev/null | tr -d '\r' | grep "^$GMS/" || true)
[ -n "$comps" ] || comps=$(adb shell dumpsys package $GMS 2>/dev/null | tr -d '\r' | grep -A4 "com.google.android.gms.wearable.BIND" | grep -o "$GMS/[A-Za-z0-9_.$]*" | sort -u || true)
[ -n "$comps" ] || log "Data Layer: no wearable service found on this phone image"
for c in $comps; do
  log "Data Layer off: pm disable $c -> $(adb shell pm disable "$c" 2>&1 | tr -d '\r')"
done
adb shell am force-stop $GMS 2>/dev/null || true
sleep 3
adb logcat -c || true
# Maestro clears the phone's log when each flow starts, so a log read after a flow misses most of it. One
# reader runs for the whole test instead and keeps every watch line (a clear does not stop a running reader).
adb logcat -v epoch -s ForgeWear:* ReactNativeJS:* > "$P/logcat-all.txt" 2>/dev/null &
LOGPID=$!

free_maestro() {
  adb shell am force-stop dev.mobile.maestro >/dev/null 2>&1 || true
  adb shell am force-stop dev.mobile.maestro.test >/dev/null 2>&1 || true
  sleep 5
}
now_ms() { echo $(( $(adb shell date +%s | tr -d '\r') * 1000 - 1000 )); }

# flow <name> <file>: one Maestro flow; its pictures go to $P/<name>.
flow() {
  local name="$1" file="$2"
  free_maestro
  adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow >/dev/null 2>&1 || true
  log "flow $name ($file)"
  (cd "$QA" && maestro test --format junit --output "$P/$name.xml" --test-output-dir "$P/$name" "$file") > "$P/$name.log" 2>&1
  local r=$?
  [ $r = 0 ] && log "flow $name passed" || log "flow $name FAILED (exit $r; see phone/$name.log)"
  return $r
}

# capture <step>: what the phone hands the watch now (outbox item + lock words) and a phone picture.
capture() {
  local s="$1"
  sleep 3
  adb shell cat /data/data/$PKG/shared_prefs/forgeai_wear_sync.xml > "$P/$s-wear-sync.xml" 2>/dev/null || true
  python3 "$ITEMS" phone "$P/$s-wear-sync.xml" "$s" > "$OUT/items/$s.json"
  adb logcat -d -v epoch -s ForgeWear:* ReactNativeJS:* > "$P/$s-logcat.txt" 2>/dev/null || true
  adb shell screencap -p /sdcard/p.png >/dev/null 2>&1 && adb pull /sdcard/p.png "$P/watchlock-phone-$s-after.png" >/dev/null 2>&1 || true
  log "$s captured: $(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); w=d.get("workout") or {}; print("lockTitle=%r item: active=%r title=%r set=%r saved=%r logFlow=%r" % (d.get("lockTitle"), w.get("active"), w.get("title"), w.get("set"), w.get("saved"), w.get("logFlow")))' "$OUT/items/$s.json")"
}

step() {
  local s="$1" file="$2"
  echo "$s $(now_ms)" >> "$P/times.txt"
  flow "$s" "$file" || rc=1
  capture "$s"
}

flow seed gate-demo.yaml || { echo "::error::the demo start failed"; rc=1; }
step p1 watchlock-p1.yaml
step p2 watchlock-p2.yaml
step p3 watchlock-p3.yaml
step p4 watchlock-p4.yaml
step p5 watchlock-p5.yaml
sleep 12  # P5's resend has 15 s; the check reads the log times, this only lets late lines land
echo "end $(now_ms)" >> "$P/times.txt"
adb logcat -d -v epoch -s ForgeWear:* ReactNativeJS:* > "$P/logcat-end.txt" 2>/dev/null || true
kill "$LOGPID" 2>/dev/null || true
wait "$LOGPID" 2>/dev/null || true
adb shell cat /data/data/$PKG/shared_prefs/forgeai_wear_sync.xml > "$P/p5-wear-sync-late.xml" 2>/dev/null || true
python3 "$ITEMS" phone "$P/p5-wear-sync-late.xml" p5 > "$OUT/items/p5-late.json"
# The late read wins for P5 when it has the item (a resend can land after the first read).
python3 - "$OUT/items" <<'PY'
import json, sys, pathlib
d = pathlib.Path(sys.argv[1])
late = json.loads((d / "p5-late.json").read_text())
if late.get("workout"):
    (d / "p5.json").write_text(json.dumps(late, indent=1, ensure_ascii=False))
PY
# Maestro's own pictures, next to the captures.
find "$P" -mindepth 2 -name 'watchlock-phone-*.png' -exec cp {} "$P/" \; 2>/dev/null || true
find "$QA" -maxdepth 1 -name 'watchlock-phone-*.png' -exec mv {} "$P/" \; 2>/dev/null || true

python3 "$ITEMS" phone-check "$OUT" || rc=1
exit $rc
