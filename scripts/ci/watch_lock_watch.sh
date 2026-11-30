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
#   watchlock-2c-next-workout-locked.png      P4: the next workout on Basic -> the lock screen, "MettleUp Plus"
#   watchlock-2d-small-watch-locked.png       P4 on a small round watch (384 px)          (R-730)
#   watchlock-2e-small-watch-largest-text.png P4 on a small round watch at the largest text (R-730)
#   watchlock-3-gym-plus-open.png             P5: gym Plus -> the exercise again, no lock
#
# R-730: on each lock picture the title and every sentence must be drawn on the round glass (on-glass: their
# boxes in the screen tree, not only their words), and the locked watch must be quiet: no workout service, no
# screen held on, no heart reading. The quiet check is compared with P2 (an open workout) as its control: a
# signal the emulator never shows, even for P2, is noted, not passed.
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
LOCK="The watch app is part of Plus"   # R-730: the lock's first sentence (WATCH_LOCKED.text)
LINES=$(python3 "$ITEMS" lock-lines)     # the title and each sentence, '&&'-joined
WIDTH=$(echo "$SIZE" | grep -o '[0-9]*x[0-9]*' | tail -1 | cut -dx -f1)
[ -n "$WIDTH" ] || WIDTH=454

# glass <picture> <width>: R-730, every lock line is drawn on the round glass. If one is not, scroll once and
# look again (the lock screen scrolls as a safety net); a line seen on neither screen fails.
glass() {
  local pic="$1" w="$2" res r
  res=$(python3 "$ITEMS" on-glass "$W/$pic.xml" "$w" "$LINES")
  r=$?
  if [ $r != 0 ]; then
    adb shell input swipe $((w / 2)) $((w * 3 / 4)) $((w / 2)) $((w / 4)) 300
    sleep 2
    tree "$pic-scrolled"
    shot "$pic-scrolled"
    res=$(python3 "$ITEMS" on-glass "$W/$pic.xml,$W/$pic-scrolled.xml" "$w" "$LINES")
    r=$?
    res="(needed a scroll) $res"
  fi
  {
    echo "- on the glass ($w px): $([ $r = 0 ] && echo PASS || echo FAIL)"
    echo "$res" | sed 's/^/    - /'
    echo
  } >> "$FACTS"
  if [ $r != 0 ]; then rc=1; log "$pic OFF GLASS: $res"; else log "$pic on glass"; fi
}

# quiet <tag>: what the watch app is doing in the background right now: its workout service, a screen held on
# (FLAG_KEEP_SCREEN_ON on its window), a heart reading (Health Services or the sensor service naming the app).
# Prints three 0/1 words: service keep heart. The raw lines go in quiet-<tag>.txt.
quiet() {
  local t="$1" svc keep heart f="$W/quiet-$1.txt"
  {
    echo "## services"; adb shell dumpsys activity services $PKG 2>/dev/null | tr -d '\r' | grep -i "ServiceRecord\|WorkoutService" || true
    echo "## window"; adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | awk '/Window #/{w=($0 ~ /mettleup/)} w' | grep -i "Window #\|fl=\|KEEP_SCREEN_ON" || true
    echo "## health services"; adb shell dumpsys activity service com.google.android.wearable.healthservices 2>/dev/null | tr -d '\r' | grep -i "mettleup" || true
    echo "## sensor service"; adb shell dumpsys sensorservice 2>/dev/null | tr -d '\r' | grep -i "mettleup" || true
  } > "$f"
  svc=$(sed -n '/^## services/,/^## window/p' "$f" | grep -c "WorkoutService")
  keep=$(sed -n '/^## window/,/^## health/p' "$f" | grep -c "KEEP_SCREEN_ON")
  # The sensor service keeps old registrations (P2's) in its dump, so it is kept for reading, not counted.
  heart=$(sed -n '/^## health/,/^## sensor/p' "$f" | grep -vc "^## ")
  echo "$([ "$svc" -gt 0 ] && echo 1 || echo 0) $([ "$keep" -gt 0 ] && echo 1 || echo 0) $([ "$heart" -gt 0 ] && echo 1 || echo 0)"
}

# Step 1: Basic, the workout still open.
if load p2; then sleep 6; look watchlock-1-basic-workout-goes-on "$EX" "$LOCK&&MettleUp Plus"; Q2=$(quiet p2); else rc=1; fi
Q2=${Q2:-"0 0 0"}
# Step 2: the workout finished (the closed, saved item), then the next workout on Basic (the locked item).
if load p3 saved; then
  look watchlock-2a-finished-saved "Workout saved" "$LOCK" "shown for 4 s; the picture can come after it"
  sleep 6
  look watchlock-2b-finished-idle "-" "MettleUp Plus"
else rc=1; fi
if load p4; then
  sleep 6
  look watchlock-2c-next-workout-locked "$LINES" "$EX&&bpm&&BPM"
  glass watchlock-2c-next-workout-locked "$WIDTH"
  # R-730: the locked watch does no workout work. Each signal is compared with P2's (an open workout).
  Q4=$(quiet p4)
  {
    echo "### quiet while locked (P4), with P2 as the control"
    i=0
    for name in "workout service running" "screen held on (KEEP_SCREEN_ON)" "heart rate being read"; do
      i=$((i + 1))
      a=$(echo "$Q4" | cut -d' ' -f$i); c=$(echo "$Q2" | cut -d' ' -f$i)
      if [ "$a" = 1 ]; then echo "- FAIL: $name while locked"; rc=1; log "locked watch: $name"
      elif [ "$c" = 1 ]; then echo "- PASS: no $name (P2 showed it, so this check can see it)"
      else echo "- NOTED: no $name, but P2 did not show it either, so the emulator may not show it"; fi
    done
    echo
  } >> "$FACTS"
  # R-730: a small round watch (384 px, as the small Wear OS emulator), then the same at the largest text.
  adb shell wm size 384x384
  if load p4; then sleep 6; look watchlock-2d-small-watch-locked "$LINES" "$EX"; glass watchlock-2d-small-watch-locked 384; else rc=1; fi
  FS=$(adb shell settings get system font_scale | tr -d '\r')
  adb shell settings put system font_scale 1.3
  if load p4; then sleep 6; look watchlock-2e-small-watch-largest-text "$LINES" "$EX"; glass watchlock-2e-small-watch-largest-text 384; else rc=1; fi
  adb shell settings put system font_scale "${FS:-1.0}"
  case "$FS" in ""|null) adb shell settings put system font_scale 1.0 ;; esac
  adb shell wm size reset
  sleep 2
else rc=1; fi
# Step 3: gym Plus, the workout open again.
if load p5; then sleep 6; look watchlock-3-gym-plus-open "$EX" "$LOCK&&MettleUp Plus"; else rc=1; fi

ls "$W"/*.png >/dev/null 2>&1 || { echo "::error::no watch pictures"; rc=1; }
cat "$FACTS"
exit $rc
