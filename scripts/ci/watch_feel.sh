#!/usr/bin/env bash
# R-663 (test only): the watch workout "feel" round. Drives the MettleUp watch app on a Wear OS emulator
# through real moments of a workout and keeps a picture, a screen tree and the saved state of each step,
# for fresh reviewers who see only the pictures and watch-facts.md (scripts/ci/watch_video.sh is the model).
#
# No phone exists in CI. The workout is put on the watch by writing the state the phone's message leaves
# behind (needs `adb root`). The Data Layer service of Google Play services is switched off, so the
# watch's phone check gets no answer and keeps its workout screens (a watch with no phone at all says
# "Phone not connected" within 3 s). Nothing can reach a phone, so a set ends at "Not saved": that end
# comes from this test, not from the app. Two parts:
#  A. Rest timer, leaving the app, the dim screen, heart rate, the rest running out, the workout left alone.
#  B. Next set, weight and reps on the crown, Done, effort, a warm-up, an empty warm-up, largest text,
#     every button once.
#  C. (R-674 / R-689 G6) The crown pick after a wait, the screen dim for 2 minutes with a box picked, leaving
#     the app with a box picked, the effort tapped at once, the grey Done naming what is missing, and the
#     phone check switched back on (no phone exists: "Phone not connected").
#
# Usage: watch_feel.sh <apk> <out-dir>
set -uo pipefail

APK="$1"
OUT="$2"
PKG=com.mettleup.app
ACT=$PKG/com.forgeai.wear.MainActivity
DATA=/data/data/$PKG
FF="$(cd "$(dirname "$0")/../.." && pwd)/apps/mobile/qa/feel_facts.py"
F="$OUT/feel"
FACTS="$OUT/watch-facts.md"
mkdir -p "$F"
: > "$OUT/events.txt"
log() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$OUT/events.txt"; }

adb wait-for-device
adb root || true
sleep 3
adb wait-for-device
if [ "$(adb shell id -u | tr -d '\r')" != "0" ]; then
  echo "::error::adb root is not available on this emulator image"
  exit 1
fi
SDK=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
SIZE=$(adb shell wm size | tr -d '\r')
WXH=$(echo "$SIZE" | grep -oE '[0-9]+x[0-9]+' | tail -1)
WW=${WXH%x*}; WH=${WXH#*x}; [ -n "$WW" ] && [ -n "$WH" ] || { WW=384; WH=384; }
DENS=$(adb shell wm density | tr -d '\r')
adb shell dumpsys battery unplug || true
adb shell dumpsys battery set level 82 || true
adb shell svc power stayon true || true
adb shell settings put system screen_off_timeout 1800000 || true
adb shell input keyevent KEYCODE_WAKEUP || true

adb install -r -g "$APK" || exit 1
adb shell pm grant $PKG android.permission.BODY_SENSORS || true
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb shell pm grant $PKG android.permission.health.READ_HEART_RATE 2>/dev/null || true
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow || true
VER=$(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d ' \r')
adb shell am broadcast -a whs.USE_SYNTHETIC_PROVIDERS com.google.android.wearable.healthservices >/dev/null 2>&1 || true
adb shell am broadcast -a whs.synthetic.user.START_EXERCISE --ei exercise_options_heart_rate 128 com.google.android.wearable.healthservices >/dev/null 2>&1 || true
adb shell am start -W -n $ACT >/dev/null 2>&1 || true
sleep 6
adb shell am force-stop $PKG
OWNER=$(adb shell stat -c %u:%g $DATA | tr -d '\r')
CTX=$(adb shell ls -Zd $DATA | awk '{print $1}' | tr -d '\r')
adb shell "mkdir -p $DATA/shared_prefs && chown $OWNER $DATA/shared_prefs && chmod 771 $DATA/shared_prefs && chcon $CTX $DATA/shared_prefs"

{
  echo "# Watch facts (machine report, R-665 watch round 2)"
  echo
  echo "- Emulator: Wear OS, API $SDK, $SIZE, $DENS. Watch app $VER."
  echo "- No phone exists in this test. The watch's phone check is stopped, so it keeps its workout"
  echo "  screens; a set it sends cannot reach a phone, so \"Not saved\" after Done comes from the test,"
  echo "  not the app. A \"Phone not connected\" screen means the stop did not work at that moment."
  echo "- Heart rate is the emulator's made-up heart rate."
  echo "- Each step: the time, the app in front, the screen state (Awake / Dozing = dim), the words on"
  echo "  screen (text and spoken labels from the screen tree, | between them), the buttons (x y and words),"
  echo "  and the saved workout state."
  echo "- Heart rate on screen: each step says if the heart line is on the screen and what it shows."
  echo "  \"WAITING, ♥ Reading…\" (or \"♥ —\") means the line is there and the watch is still looking for a reading;"
  echo "  \"OFF WRIST, ♥ Check strap\" means the line is there and asks to tighten the strap (no reading)."
  echo "  A number in grey for up to 10 s after a short sensor drop also reads \"shown\" here."
  echo "- Touch wake: a real finger tap on an empty strip at the top of the screen. A wake key is not a touch."
  echo "- A6: the watch is left alone for 20 minutes in a rest that ends after 90 seconds (dim allowed)."
  echo "- B7: a drop set. Set 3 is a drop set: less weight (50 kg), straight after set 2. The watch has no"
  echo "  drop-set kind, so the phone sends it as a normal work set."
  echo "- Part C (R-674 / R-689): C1 the crown 7 s after a box tap; C2 the screen dim 2 minutes with the"
  echo "  weight box picked; C3 leaving the app with the weight box picked; C4 the effort 7 tapped at once"
  echo "  after Done; C5 empty boxes under a grey Done (the phone says the weight is needed); C6 the phone check"
  echo "  switched back on with no phone (the watch should say \"Phone not connected\")."
  echo
} > "$FACTS"

shot() { adb shell screencap -p /sdcard/s.png >/dev/null 2>&1 && adb pull /sdcard/s.png "$F/$1.png" >/dev/null 2>&1 || log "no picture for $1"; }
tree() {
  local i
  for i in 1 2 3; do
    adb shell rm -f /sdcard/t.xml >/dev/null 2>&1
    adb shell uiautomator dump /sdcard/t.xml >/dev/null 2>&1 && adb pull /sdcard/t.xml "$F/$1.xml" >/dev/null 2>&1 && return 0
    sleep 1
  done
  log "no screen tree for $1"
  return 1
}
words() { grep -oE '(text|content-desc)="[^"]+"' "$1" 2>/dev/null | sed -E 's/^[a-z-]+="//; s/"$//' | paste -sd '|' -; }
buttons() { python3 "$FF" clicks "$1" 2>/dev/null | tr '\t' ' ' | paste -sd ';' -; }
# T17 (R-665): the heart-rate line, read from the screen tree of each picture. Rest screens write "♥ 132";
# the other screens draw the heart as a picture (an empty text) and write only the number (or "—") after the
# clock ("1:11 PM"). Run 46265921542 read "NOT SHOWN" everywhere: it stopped at that empty text.
heart() {
  local h
  h=$(grep -oE 'text="♥[^"]*"' "$1" 2>/dev/null | head -1 | sed -E 's/^text="//; s/"$//')
  [ -n "$h" ] || h=$(grep -oE 'text="[^"]*"' "$1" 2>/dev/null | sed -E 's/^text="//; s/"$//' \
    | awk 'p && $0 != "" { if ($0 ~ /^[0-9][0-9][0-9]?$/ || $0 == "—" || $0 == "Reading…" || $0 == "Check strap") print "♥ " $0; exit } /^[0-9][0-9]?:[0-9][0-9]/ { p = 1 }')
  if [ -z "$h" ]; then echo "NOT SHOWN (no heart line in the screen tree)"
  elif echo "$h" | grep -qE '[0-9]'; then echo "shown, $h"
  elif echo "$h" | grep -q 'Check strap'; then echo "OFF WRIST, $h (no reading)"
  else echo "WAITING, $h (no reading)"; fi
}
# T23 (R-665): a real finger touch on a blank top strip. A wake key is not a touch.
touch_wake() { adb shell input tap $((WW/2)) $((WH*6/100)); }
state() {
  {
    echo "### $1"
    echo "- time: $(date +%H:%M:%S)"
    echo "- in front: $(adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|topResumedActivity' | tr -s ' ' | tr -d '\r')"
    echo "- screen: $(adb shell dumpsys power 2>/dev/null | grep -m1 -oE 'mWakefulness=[A-Za-z]+' | tr -d '\r')"
    echo "- words: $(words "$F/$1.xml")"
    echo "- heart rate on screen: $(heart "$F/$1.xml")"
    echo "- buttons: $(buttons "$F/$1.xml")"
    echo "- saved: $(adb shell cat $DATA/shared_prefs/forgeai_watch.xml 2>/dev/null | grep -oE 'name="(active|set|eW|eR|eWarm|eRpe|eRest|eWNeed|endsAt|overAt|ended|saved|handled)"[^>]*>[^<]*' | sed -E 's/name="([A-Za-z]+)"( value="([^"]*)")? ?\/?>/\1=\3/' | tr '\n' ' ' | tr -d '\r')"
    echo
  } >> "$FACTS"
}
snap() { shot "$1"; tree "$1"; state "$1"; log "picture $1"; }

# tapw <step> <regex>: tap the first button whose words match (any case). "no words" = a button with no words.
# DONE_RE: the Done tick. Before R-674 it had no words; since R-674 it is read out as "Done" ("Next" as an arrow).
DONE_RE='^done$|^next$|no words'
# REPS_RE: the reps box. Before R-674 its words were "8"; since R-674 "8 reps 8" (spoken name, then the number).
REPS_RE='^1?[0-9]( reps 1?[0-9])?$'
tapw() {
  tree _now || return 1
  local xy
  xy=$(python3 "$FF" clicks "$F/_now.xml" | awk -F'\t' -v re="$2" 'tolower($2) ~ tolower(re) {print $1; exit}')
  if [ -z "$xy" ]; then
    log "$1: no button matches '$2' (buttons: $(buttons "$F/_now.xml"))"
    return 1
  fi
  log "$1: tap '$2' at $xy"
  adb shell input tap $xy
}

# crown <n>: turn the crown n steps (minus = down). Tries the forms of the input command this image knows.
CROWN=""
crown() {
  local n=$1 i form
  for i in $(seq 1 ${n#-}); do
    if [ -n "$CROWN" ]; then
      adb shell input rotaryencoder scroll --axis "$CROWN$([ "$n" -lt 0 ] && echo -1 || echo 1)" >/dev/null 2>&1
    else
      for form in "SCROLL," "SCROLL=" "VSCROLL,"; do
        if adb shell input rotaryencoder scroll --axis "$form$([ "$n" -lt 0 ] && echo -1 || echo 1)" 2>&1 | grep -qiE "error|usage|unknown|invalid"; then
          continue
        fi
        CROWN="$form"
        log "crown form: --axis ${form}N"
        break
      done
    fi
    sleep 0.4
  done
}

xml_text() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/"/\&quot;/g'; }

# load <name>: stop the app, write one workout moment as the phone leaves it, open the app.
# Set before: TITLE SETL LAST GOAL EW ER UNIT WARM RPE REST ENDS_IN (s, 0 = no rest) ROW
load() {
  local now ends started
  adb shell am force-stop $PKG
  sleep 1
  now=$(( $(adb shell date +%s | tr -d '\r') * 1000 ))
  if [ "${ENDS_IN:-0}" -gt 0 ]; then ends=$((now + ENDS_IN * 1000)); started=$((now - 20000)); else ends=0; started=0; fi
  cat > /tmp/w.xml <<EOF
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="active" value="true" />
    <long name="workoutAt" value="$now" />
    <long name="workoutSeq" value="$now" />
    <long name="restSeq" value="$now" />
    <string name="title">$(xml_text "$TITLE")</string>
    <string name="text">$(xml_text "$SETL")</string>
    <string name="done">$(xml_text "$ROW")</string>
    <string name="set">$(xml_text "$SETL")</string>
    <string name="last">$(xml_text "$LAST")</string>
    <string name="goal">$(xml_text "$GOAL")</string>
    <string name="accent"></string>
    <boolean name="logFlow" value="true" />
    <boolean name="eOn" value="true" />
    <boolean name="eWOn" value="true" />
    <boolean name="eROn" value="true" />
    <string name="eW">$EW</string>
    <long name="eR" value="$ER" />
    <string name="eUnit">$UNIT</string>
    <string name="eStep">2.5</string>
    <boolean name="eWarm" value="$WARM" />
    <boolean name="eRpe" value="$RPE" />
    <long name="eRest" value="$REST" />
    <boolean name="eWNeed" value="${WNEED:-false}" />
    <long name="startedAt" value="$started" />
    <long name="endsAt" value="$ends" />
    <string name="next">$(xml_text "$SETL · $TITLE")</string>
    <boolean name="ringThroughDnd" value="false" />
    <string name="restDone"></string>
    <boolean name="phoneAppSeen" value="true" />
</map>
EOF
  cat > /tmp/wu.xml <<EOF
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="askedHr" value="true" />
    <boolean name="askedNotif" value="true" />
    <boolean name="askedExact" value="true" />
</map>
EOF
  cp /tmp/w.xml "$OUT/preset-$1.xml"
  adb push /tmp/w.xml /data/local/tmp/forgeai_watch.xml >/dev/null
  adb push /tmp/wu.xml /data/local/tmp/forgeai_watch_ui.xml >/dev/null
  for f in forgeai_watch.xml forgeai_watch_ui.xml; do
    adb shell "cp /data/local/tmp/$f $DATA/shared_prefs/$f && chown $OWNER $DATA/shared_prefs/$f && chmod 660 $DATA/shared_prefs/$f && chcon $CTX $DATA/shared_prefs/$f"
  done
  adb shell input keyevent KEYCODE_WAKEUP
  adb shell am start -W -n $ACT >/dev/null 2>&1 || true
  sleep "${OPEN_WAIT:-6}"  # run 1: at 3 s the system "Starting..." splash still showed
  log "loaded $1 ($TITLE, $SETL, $EW $UNIT x $ER, warm-up $WARM, effort $RPE, rest $REST s, rest left ${ENDS_IN:-0} s)"
}

# The moments (the phone's own words and rows, as its tests show them).
main_set() { WNEED=false; TITLE="Bench Press"; SETL="Set 2 of 4"; LAST="60 kg × 8"; GOAL="62.5 kg × 8"; EW=62.5; ER=8; UNIT=kg; WARM=false; RPE=true; REST=120
  ROW='{"workout":42,"exKey":"b","setKey":"b2","open":false,"values":"62.5|8","label":"Bench Press, set 2"}'; }
warm_set() { WNEED=false; TITLE="Bench Press"; SETL="Set 1 of 4"; LAST="20 kg × 10"; GOAL="20 kg × 10"; EW=20.0; ER=10; UNIT=kg; WARM=true; RPE=true; REST=60
  ROW='{"workout":42,"exKey":"b","setKey":"b0","open":false,"values":"20|10","label":"Bench Press, set 1"}'; }
empty_warm() { WNEED=false; TITLE="Barbell Row"; SETL="Set 1 of 3"; LAST=""; GOAL=""; EW=""; ER=-1; UNIT=lb; WARM=true; RPE=true; REST=0
  ROW='{"workout":42,"exKey":"r","setKey":"r1","open":false,"values":null,"label":null}'; }
rest_set() { main_set; SETL="Set 3 of 4"; LAST="60 kg × 8"; GOAL="62.5 kg × 8"
  ROW='{"workout":42,"exKey":"b","setKey":"b3","open":false,"values":"62.5|8","label":"Bench Press, set 3"}'; }

adb logcat -c || true

# The phone check is stopped for the whole round: only the Data Layer service of Google Play services
# is switched off, so the watch's "is my phone there?" call fails (and changes nothing) instead of
# answering "no phone". Run 1 switched off ALL of Google Play services: every screen became the
# system's "Enable Google Play services" box.
GMS=com.google.android.gms
comps=$(adb shell pm query-services --components -a com.google.android.gms.wearable.BIND 2>/dev/null | tr -d '\r' | grep "^$GMS/" || true)
[ -n "$comps" ] || comps=$(adb shell dumpsys package $GMS 2>/dev/null | tr -d '\r' | grep -A4 "com.google.android.gms.wearable.BIND" | grep -o "$GMS/[A-Za-z0-9_.$]*" | sort -u || true)
[ -n "$comps" ] || log "phone check: no Data Layer service found to switch off"
for c in $comps; do
  log "phone check off: pm disable $c -> $(adb shell pm disable "$c" 2>&1 | tr -d '\r')"
done
adb shell am force-stop $GMS 2>/dev/null || true
sleep 3

# ---------------- Part A: rest, leaving the app, the dim screen, the rest running out ----------------
log "Part A"
rest_set; ENDS_IN=75; load a1
snap a1-rest
tapw a1 '^[+] ?15' && { sleep 1; snap a1-plus15; }
tapw a1 '^[-−–] ?15' && { sleep 1; snap a1-minus15; }
tapw a1 'skip' && { sleep 1; snap a1-skip-1s; sleep 5; snap a1-skip-6s; }

rest_set; ENDS_IN=90; load a2
snap a2-rest
adb shell input keyevent KEYCODE_HOME
sleep 3
snap a2-home-3s
sleep 10
snap a2-home-13s
adb shell am start -n $ACT >/dev/null 2>&1
sleep 3
snap a2-back

log "A3 dim screen"
rest_set; ENDS_IN=120; load a3
adb shell settings put global ambient_enabled 1 || true
adb shell settings put secure doze_always_on 1 2>/dev/null || true
adb shell svc power stayon false || true
snap a3-awake
adb shell input keyevent KEYCODE_SLEEP
sleep 5
snap a3-dim-5s
sleep 35
snap a3-dim-40s
adb logcat -d 2>/dev/null | grep -E "ForgeWear|HeartRate|ambient" | tail -40 > "$OUT/logcat-a3-dim.txt" || true
adb shell input keyevent KEYCODE_WAKEUP
sleep 2
snap a3-wake

log "A4 rest runs out"
adb shell svc power stayon true || true
rest_set; ENDS_IN=12; load a4
snap a4-rest
sleep 11
snap a4-over-1s
sleep 5
snap a4-over-6s
sleep 15
snap a4-over-21s

log "A5 left alone (dim allowed): 3 min always-on screen on, then 2 min always-on screen off"
rest_set; ENDS_IN=400; load a5
adb shell svc power stayon false || true
adb shell settings put system screen_off_timeout 15000 || true
for m in 1 2 3; do sleep 60; snap a5-aod-on-${m}min; done
adb shell settings put global ambient_enabled 0 || true
adb shell settings put secure doze_always_on 0 2>/dev/null || true
adb shell input keyevent KEYCODE_WAKEUP
adb shell am start -n $ACT >/dev/null 2>&1
for m in 1 2; do sleep 60; snap a5-aod-off-${m}min; done
adb shell input keyevent KEYCODE_WAKEUP
sleep 2
snap a5-wake
sleep 2
touch_wake
sleep 2
snap a5-touch-wake
adb shell settings put global ambient_enabled 1 || true
adb shell settings put secure doze_always_on 1 2>/dev/null || true
adb shell svc power stayon true || true
adb shell settings put system screen_off_timeout 1800000 || true
adb logcat -d > "$OUT/logcat-part-a.txt" 2>/dev/null || true
adb logcat -c || true

# T20 (R-665): left alone for 20 minutes, the way a member puts the arm down between sets.
log "A6 left alone 20 min (dim allowed, always-on screen on): a rest of 90 s that ends on its own"
rest_set; ENDS_IN=90; load a6
adb shell svc power stayon false || true
adb shell settings put system screen_off_timeout 15000 || true
snap a6-start
for m in $(seq 1 20); do
  sleep 60
  case $m in
    1|2|5|10|15|20) snap a6-alone-${m}min ;;
    *) tree a6-alone-${m}min && state a6-alone-${m}min ;;
  esac
done
adb shell input keyevent KEYCODE_WAKEUP
sleep 2
snap a6-wake
sleep 2
touch_wake
sleep 2
snap a6-touch-wake
adb shell svc power stayon true || true
adb shell settings put system screen_off_timeout 1800000 || true
adb logcat -d > "$OUT/logcat-part-a6.txt" 2>/dev/null || true
adb logcat -c || true

# ---------------- Part B: next set, weight and reps, Done, effort ----------------
log "Part B"

main_set; ENDS_IN=0; load b1
snap b1-next-set
sleep 8
snap b1-next-set-11s
tapw b1 "$DONE_RE" && { sleep 1; snap b1-done-1s; }
tapw b1 '^7' && { sleep 1; snap b1-effort-7-1s; sleep 4; snap b1-effort-7-5s; sleep 8; snap b1-effort-7-13s; }
tapw b1 '.' && { sleep 2; snap b1-after-ok; }

main_set; ENDS_IN=0; load b2
tapw b2 "$DONE_RE" && { sleep 1; snap b2-done-1s; sleep 5; snap b2-effort-untouched-6s; sleep 10; snap b2-effort-untouched-16s; }

warm_set; ENDS_IN=0; load b3
snap b3-warm-up
tapw b3 'kg' && { sleep 1; snap b3-weight-tapped; crown 3; sleep 1; snap b3-weight-crown-up3; }
tapw b3 "$REPS_RE" && { sleep 1; snap b3-reps-tapped; crown -2; sleep 1; snap b3-reps-crown-down2; }
sleep 4
snap b3-after-change-4s
tapw b3 "$DONE_RE" && { sleep 1; snap b3-done-1s; sleep 5; snap b3-done-6s; sleep 8; snap b3-done-14s; }

empty_warm; ENDS_IN=0; load b4
snap b4-empty-warm-up
tapw b4 "$DONE_RE" && { sleep 1; snap b4-done-tapped; }
tapw b4 'lb' && { sleep 1; crown 4; sleep 1; snap b4-weight-crown-up4; }
tapw b4 '^[-—–]$|^0$|reps' && { sleep 1; crown 5; sleep 1; snap b4-reps-crown-up5; }
sleep 4
tapw b4 "$DONE_RE" && { sleep 1; snap b4-done-after-typing-1s; sleep 12; snap b4-done-after-typing-13s; }

log "B5 largest text"
adb shell settings put system font_scale 1.24 || true
main_set; ENDS_IN=0; OPEN_WAIT=7 load b5
snap b5-next-set-largest-text
tapw b5 "$DONE_RE" && { sleep 1; snap b5-effort-largest-text; }
rest_set; ENDS_IN=60; load b5r
snap b5-rest-largest-text
adb shell settings put system font_scale 1.0 || true

log "B6 every button once (fresh moment before each tap)"
for moment in main_set warm_set; do
  $moment; ENDS_IN=0; load "b6-$moment"
  tree "b6-$moment-start"
  n=0
  python3 "$FF" clicks "$F/b6-$moment-start.xml" | head -8 > "$OUT/b6-$moment-buttons.txt"
  mapfile -t rows < "$OUT/b6-$moment-buttons.txt"  # read first: adb in the loop would eat a loop's input
  for row in "${rows[@]}"; do
    xy=${row%%$'\t'*}
    what=${row#*$'\t'}
    n=$((n + 1))
    $moment; ENDS_IN=0; OPEN_WAIT=5 load "b6-$moment-$n"
    log "b6 $moment: tap $n '$what' at $xy"
    adb shell input tap $xy
    sleep 2
    snap "b6-$moment-t$n"
  done
done

# T19 (R-665): a drop set. Set 2 Done with effort 8, then set 3 is a drop set: less weight, straight after set 2.
log "B7 drop set: set 2 Done, effort 8, then the phone's next screens before and for the drop set"
main_set; ENDS_IN=0; load b7
tapw b7 "$DONE_RE" && { sleep 1; snap b7-done-1s; }
tapw b7 '^8' && { sleep 1; snap b7-effort-8-1s; sleep 4; snap b7-effort-8-5s; }
tapw b7 '.' && { sleep 2; snap b7-after-ok; }
DROP_ROW='{"workout":42,"exKey":"b","setKey":"b3","open":false,"values":"50|8","label":"Bench Press, set 3"}'
rest_set; GOAL="50 kg × 8"; EW=50; ER=8; REST=120; ENDS_IN=110; ROW=$DROP_ROW; load b7-rest
snap b7-rest-before-drop
rest_set; LAST=""; GOAL="50 kg × 8"; EW=50; ER=8; ENDS_IN=0; ROW=$DROP_ROW; load b7-drop
snap b7-drop-set
sleep 8
snap b7-drop-set-9s

adb logcat -d > "$OUT/logcat-part-b.txt" 2>/dev/null || true
adb logcat -c || true
# ---------------- Part C (R-674 / R-689 G6) ----------------
log "Part C"
log "C0 a fresh set, no tap: the crown changes the reps (the reps box starts picked)"
main_set; ENDS_IN=0; load c0
snap c0-start
crown -1
sleep 1
snap c0-crown-no-tap

log "C1 the crown pick after a wait (before R-674 the pick let go after 3 s)"
main_set; ENDS_IN=0; load c1
snap c1-start
tapw c1 'kg' && { sleep 1; snap c1-weight-tapped; sleep 6; crown 2; sleep 1; snap c1-weight-crown-up2-after-7s; }
tapw c1 "$REPS_RE" && { sleep 1; snap c1-reps-tapped; sleep 6; crown -1; sleep 1; snap c1-reps-crown-down1-after-7s; }

log "C2 the screen dims for 2 minutes with the weight box picked, then comes back"
main_set; ENDS_IN=0; load c2
tapw c2 'kg' && { sleep 1; snap c2-weight-tapped; }
adb shell settings put global ambient_enabled 1 || true
adb shell settings put secure doze_always_on 1 2>/dev/null || true
adb shell svc power stayon false || true
adb shell input keyevent KEYCODE_SLEEP
sleep 5
snap c2-dim-5s
sleep 115
snap c2-dim-2min
adb shell input keyevent KEYCODE_WAKEUP
sleep 2
snap c2-wake
touch_wake
sleep 2
snap c2-touch-wake
crown 1
sleep 1
snap c2-crown-up1-after-dim
adb shell svc power stayon true || true

log "C3 leaving the app with the weight box picked, and coming back"
main_set; ENDS_IN=0; load c3
tapw c3 'kg' && { sleep 1; snap c3-weight-tapped; }
adb shell input keyevent KEYCODE_HOME
sleep 3
snap c3-home-3s
sleep 10
adb shell am start -n $ACT >/dev/null 2>&1
sleep 3
snap c3-back
crown 1
sleep 1
snap c3-crown-up1-after-back

log "C4 Done, then effort 7 tapped at once (where B1's effort screen showed the 7)"
E7=$(python3 "$FF" clicks "$F/b1-done-1s.xml" 2>/dev/null | awk -F'\t' 'tolower($2) ~ /^7( |$)/ {print $1; exit}')
main_set; ENDS_IN=0; load c4
tapw c4 "$DONE_RE" && {
  sleep 1
  if [ -n "$E7" ]; then log "c4: tap effort 7 at $E7"; adb shell input tap $E7; else log "c4: no effort 7 found on b1-done-1s"; fi
  sleep 1; snap c4-effort-7-tapped; sleep 5; snap c4-after-7s; sleep 10; snap c4-after-17s
}

log "C5 empty boxes under a grey Done (the phone says the weight is needed)"
empty_warm; WNEED=true; ENDS_IN=0; load c5-both
snap c5-empty-weight-and-reps
tapw c5 "$DONE_RE" && { sleep 1; snap c5-grey-done-tapped; }
main_set; EW=""; WNEED=true; ENDS_IN=0; load c5-weight
snap c5-no-weight
main_set; ER=-1; ENDS_IN=0; load c5-reps
snap c5-no-reps

adb logcat -d > "$OUT/logcat-part-c.txt" 2>/dev/null || true
adb logcat -c || true

log "C6 the phone check switched back on (no phone exists)"
for c in $comps; do
  log "phone check on: pm enable $c -> $(adb shell pm enable "$c" 2>&1 | tr -d '\r')"
done
adb shell am force-stop $GMS 2>/dev/null || true
sleep 5
main_set; ENDS_IN=0; OPEN_WAIT=3 load c6
snap c6-open-3s
sleep 5
snap c6-open-8s
sleep 12
snap c6-open-20s
adb logcat -d > "$OUT/logcat-part-c6.txt" 2>/dev/null || true
cat "$OUT/logcat-part-a.txt" "$OUT/logcat-part-a6.txt" "$OUT/logcat-part-b.txt" "$OUT/logcat-part-c.txt" "$OUT/logcat-part-c6.txt" 2>/dev/null | grep -E "ForgeWear|sent|not sent|could not log|phone check" | tail -400 > "$OUT/logcat-app.txt" || true
rm -f "$F"/_now.xml
log "done: $(ls "$F" | grep -c png) pictures"
ls -la "$F" | tail -5
[ "$(ls "$F" | grep -c png)" -gt 20 ]
