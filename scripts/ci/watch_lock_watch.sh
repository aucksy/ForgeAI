#!/usr/bin/env bash
# R-724 (test only): the watch lock test, watch half (.github/workflows/watch-lock.yml, job "watch").
#
# Takes the /forge/workout items the real QA phone app handed the watch in the phone half
# (watch_lock_phone.sh, <items-dir>/p2..p5.json), writes each one into the real watch app's saved state
# exactly as WatchState.onWorkout saves a received item (needs adb root; watch_feel.sh's way), opens the watch
# app, and keeps a picture, the screen tree and a word check. Google Play services' Data Layer is switched off
# on the watch, so its phone check gets no answer and the app keeps the screen it was given.
#
# Pictures (the 3 owner steps):
#   watchlock-1-basic-workout-goes-on.png     P2: Basic, workout still open -> the exercise, no lock
#   watchlock-2a-finished-saved.png           P3: the workout finished -> what the watch shows at once
#   watchlock-2b-finished-idle.png            P3: 6 s later
#   watchlock-2c-next-workout-locked.png      P4: the next workout on Basic -> "Your watch needs MettleUp Plus"
#   watchlock-3-gym-plus-open.png             P5: gym Plus -> the exercise again, no lock
#
# Usage: watch_lock_watch.sh <watch.apk> <items-dir> <out-dir>     exit 1 when a word check fails
set -uo pipefail

APK="$1"
ITEMS_DIR="$2"
OUT="$3"
PKG=com.mettleup.app
ACT=$PKG/com.forgeai.wear.MainActivity
DATA=/data/data/$PKG
ITEMS="$(cd "$(dirname "$0")" && pwd)/watch_lock_items.py"
W="$OUT/watch"
FACTS="$OUT/watch-facts.md"
mkdir -p "$W"
: > "$W/events.txt"
log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$W/events.txt"; }
rc=0

adb wait-for-device
adb root || true
sleep 3
adb wait-for-device
if [ "$(adb shell id -u | tr -d '\r')" != "0" ]; then
  echo "::error::adb root is not available on the watch emulator"
  exit 1
fi
SDK=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
SIZE=$(adb shell wm size | tr -d '\r')
adb shell dumpsys battery unplug || true
adb shell dumpsys battery set level 82 || true
adb shell svc power stayon true || true
adb shell settings put system screen_off_timeout 1800000 || true
adb shell input keyevent KEYCODE_WAKEUP || true

adb install -r -g "$APK" || { echo "::error::watch app did not install"; exit 1; }
adb shell pm grant $PKG android.permission.BODY_SENSORS || true
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb shell pm grant $PKG android.permission.health.READ_HEART_RATE 2>/dev/null || true
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow || true
VER=$(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d ' \r')
adb shell am start -W -n $ACT >/dev/null 2>&1 || true
sleep 6
adb shell am force-stop $PKG
OWNER=$(adb shell stat -c %u:%g $DATA | tr -d '\r')
CTX=$(adb shell ls -Zd $DATA | awk '{print $1}' | tr -d '\r')
adb shell "mkdir -p $DATA/shared_prefs && chown $OWNER $DATA/shared_prefs && chmod 771 $DATA/shared_prefs && chcon $CTX $DATA/shared_prefs"

GMS=com.google.android.gms
comps=$(adb shell pm query-services --components -a com.google.android.gms.wearable.BIND 2>/dev/null | tr -d '\r' | grep "^$GMS/" || true)
[ -n "$comps" ] || comps=$(adb shell dumpsys package $GMS 2>/dev/null | tr -d '\r' | grep -A4 "com.google.android.gms.wearable.BIND" | grep -o "$GMS/[A-Za-z0-9_.$]*" | sort -u || true)
[ -n "$comps" ] || log "phone check: no Data Layer service found to switch off"
for c in $comps; do
  log "phone check off: pm disable $c -> $(adb shell pm disable "$c" 2>&1 | tr -d '\r')"
done
adb shell am force-stop $GMS 2>/dev/null || true
sleep 3

cat > "$W/ui.xml" <<'EOF'
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="askedHr" value="true" />
    <boolean name="askedNotif" value="true" />
    <boolean name="askedExact" value="true" />
</map>
EOF

{
  echo "# Watch facts (R-724 watch lock test, watch half)"
  echo
  echo "- Emulator: Wear OS, API $SDK, $SIZE. Watch app $VER."
  echo "- Each picture: the /forge/workout item the real QA phone app handed the watch at that step (phone"
  echo "  half), written into the watch app's saved state the way the watch saves a received item, then the"
  echo "  app opened. The words are read from the screen tree (text and spoken labels, | between)."
  echo
} > "$FACTS"

shot() { adb shell screencap -p /sdcard/s.png >/dev/null 2>&1 && adb pull /sdcard/s.png "$W/$1.png" >/dev/null 2>&1 || log "no picture for $1"; }
tree() {
  local i
  for i in 1 2 3; do
    adb shell rm -f /sdcard/t.xml >/dev/null 2>&1
    adb shell uiautomator dump /sdcard/t.xml >/dev/null 2>&1 && adb pull /sdcard/t.xml "$W/$1.xml" >/dev/null 2>&1 && return 0
    sleep 1
  done
  log "no screen tree for $1"
  return 1
}

# load <step> [saved]: put the step's item on the watch and open the app. "saved" = the watch has just been
# told the workout was saved (WatchState.onWorkout's savedAt, set to the watch's clock now).
load() {
  local s="$1" now saved=""
  adb shell am force-stop $PKG
  sleep 1
  now=$(( $(adb shell date +%s | tr -d '\r') * 1000 ))
  [ "${2:-}" = saved ] && saved=$now
  python3 "$ITEMS" watch-prefs "$ITEMS_DIR/$s.json" "$now" "$saved" > "$W/preset-$s.xml" || { log "$s: no item from the phone"; return 1; }
  adb push "$W/preset-$s.xml" /data/local/tmp/forgeai_watch.xml >/dev/null
  adb push "$W/ui.xml" /data/local/tmp/forgeai_watch_ui.xml >/dev/null
  for f in forgeai_watch.xml forgeai_watch_ui.xml; do
    adb shell "cp /data/local/tmp/$f $DATA/shared_prefs/$f && chown $OWNER $DATA/shared_prefs/$f && chmod 660 $DATA/shared_prefs/$f && chcon $CTX $DATA/shared_prefs/$f"
  done
  adb shell input keyevent KEYCODE_WAKEUP
  adb shell am start -W -n $ACT >/dev/null 2>&1 || true
  log "loaded $s$([ -n "$saved" ] && echo ' (just saved)')"
}

# ready <picture>: wait (up to 20 s) until the watch app's own window has focus, not the system "Starting..."
# splash (run 46451549359: the picture showed the splash 9 s after the start while the screen tree already
# held the app). The focus line goes in the log.
ready() {
  local i f=""
  for i in $(seq 1 20); do
    f=$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' || true)
    case "$f" in *Splash*|*splash*) ;; *MainActivity*) break ;; esac
    sleep 1
  done
  sleep 1
  log "$1 focus: ${f# }"
}

# look <picture> <must have> <must not have> [soft]: wait for the app, screen tree, picture, word check.
look() {
  local pic="$1" has="$2" nots="$3" soft="${4:-}" res
  ready "$pic"
  tree "$pic"
  shot "$pic"
  res=$(python3 "$ITEMS" watch-check "$W/$pic.xml" "$has" "$nots")
  local r=$?
  {
    echo "### $pic"
    echo "- words: $(python3 "$ITEMS" words "$W/$pic.xml")"
    echo "- must show: ${has//&&/, }; must not show: ${nots//&&/, }"
    if [ $r = 0 ]; then echo "- PASS"
    elif [ -n "$soft" ]; then echo "- NOTED (not a failure: $soft): $res"
    else echo "- FAIL: $res"; fi
    echo
  } >> "$FACTS"
  if [ $r != 0 ] && [ -z "$soft" ]; then rc=1; log "$pic FAILED: $res"; else log "$pic: $([ $r = 0 ] && echo PASS || echo "noted: $res")"; fi
}

EX="Dumbbell Preacher Curl"
LOCK="Your watch needs MettleUp Plus"

# Step 1: Basic, the workout still open.
if load p2; then sleep 6; look watchlock-1-basic-workout-goes-on "$EX" "$LOCK"; else rc=1; fi
# Step 2: the workout finished (the closed, saved item), then the next workout on Basic (the locked item).
if load p3 saved; then
  look watchlock-2a-finished-saved "Workout saved" "$LOCK" "shown for 4 s; the picture can come after it"
  sleep 6
  look watchlock-2b-finished-idle "-" "MettleUp Plus"
else rc=1; fi
if load p4; then sleep 6; look watchlock-2c-next-workout-locked "$LOCK" "$EX"; else rc=1; fi
# Step 3: gym Plus, the workout open again.
if load p5; then sleep 6; look watchlock-3-gym-plus-open "$EX" "$LOCK"; else rc=1; fi

ls "$W"/*.png >/dev/null 2>&1 || { echo "::error::no watch pictures"; rc=1; }
cat "$FACTS"
exit $rc
