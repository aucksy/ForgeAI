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
#  B. Next set, weight and reps on the crown, Done, effort, a warm-up, an empty warm-up,
#     every button once.
#  C. (R-674 / R-689 G6) The crown pick after a wait, the screen dim for 2 minutes with a box picked, leaving
#     the app with a box picked, the effort tapped at once, the grey Done naming what is missing, and the
#     phone check switched back on (no phone exists: "Phone not connected").
#  D. (F378 / R-1173) The rest screen with heart rate and steps, the line that ends the rest, the question about
#     steps. Part D is the only part with verdicts: PASS, FAIL or INFO lines in results.txt. FAIL only when the app is
#     proven wrong (the run is red then); INFO when the watch or this script could not do or see a step.
#
#  E. (R-1171) The first workout on a watch where MettleUp was never opened and has no permission: which page shows, what
#     is in front with the arm down, and who buzzes. Verdicts as in part D. About 35 minutes.
#
# Usage: watch_feel.sh <apk> <out-dir> [all|rest|first|battery]
#   all = parts A to E, rest = parts D and E, first = only part E, battery = only the battery of the held screen (an hour)
set -uo pipefail

APK="$1"
OUT="$2"
PART="${3:-all}"
PKG=com.mettleup.app
ACT=$PKG/com.forgeai.wear.MainActivity
DATA=/data/data/$PKG
FF="$(cd "$(dirname "$0")/../.." && pwd)/apps/mobile/qa/feel_facts.py"
VITAL="$(cd "$(dirname "$0")" && pwd)/watch_vital.py" # F378: the number above "bpm" or "steps" on the rest screen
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
# F378 (R-1173): the rest screen of the logging screens writes the number (or the words) above "bpm".
heart() {
  local h
  h=$(grep -oE 'text="♥[^"]*"' "$1" 2>/dev/null | head -1 | sed -E 's/^text="//; s/"$//')
  if [ -z "$h" ]; then
    h=$(python3 "$VITAL" "$1" bpm 2>/dev/null | cut -f2)
    [ -z "$h" ] || h="♥ $h"
  fi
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

watch_now() { # the watch's clock in seconds; 0 = no answer (an empty answer would stop the whole script in a sum)
  local t
  t="$(adb shell date +%s 2>/dev/null | tr -dc '0-9')" || true
  echo "${t:-0}"
}

# load <name>: stop the app, write one workout moment as the phone leaves it, open the app.
# Set before: TITLE SETL LAST GOAL EW ER UNIT WARM RPE REST ENDS_IN (s, 0 = no rest) ROW
# ASKED_STEPS=1 before it (F378): the question about steps was answered already.
# FIRST=1 before it (R-1171): no question was answered yet. START_ARGS: more words for `am start` (the phone's link).
load() {
  local now ends started
  adb shell am force-stop $PKG
  sleep 1
  now=$(($(watch_now) * 1000))
  if [ "${ENDS_IN:-0}" -gt 0 ]; then ends=$((now + ENDS_IN * 1000)); started=$((now - 20000)); else ends=0; started=0; fi
  E_ENDS=$ends # part E reads the buzz against it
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
    <string name="next">$(xml_text "$TITLE, set $(grep -oE '[0-9]+' <<< "$SETL" | head -1)")</string>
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
    <boolean name="askedExact" value="true" />${ASKED_STEPS:+ <boolean name=\"askedSteps\" value=\"true\" />}
</map>
EOF
  cp /tmp/w.xml "$OUT/preset-$1.xml"
  adb push /tmp/w.xml /data/local/tmp/forgeai_watch.xml >/dev/null
  adb push /tmp/wu.xml /data/local/tmp/forgeai_watch_ui.xml >/dev/null
  for f in forgeai_watch.xml forgeai_watch_ui.xml; do
    if [ "${KEEP_UI:-0}" = "1" ] && [ "$f" = "forgeai_watch_ui.xml" ]; then continue; fi # the answers saved on the watch stay
    if [ "${FIRST:-0}" = "1" ] && [ "$f" = "forgeai_watch_ui.xml" ]; then adb shell rm -f "$DATA/shared_prefs/$f"; continue; fi
    adb shell "cp /data/local/tmp/$f $DATA/shared_prefs/$f && chown $OWNER $DATA/shared_prefs/$f && chmod 660 $DATA/shared_prefs/$f && chcon $CTX $DATA/shared_prefs/$f"
  done
  # R-1170: a set of the moment before that no phone took is kept on the watch, and the next start would send it again.
  adb shell rm -f $DATA/shared_prefs/forgeai_watch_done.xml || true
  adb shell input keyevent KEYCODE_WAKEUP
  # shellcheck disable=SC2086 # START_ARGS is several words
  adb shell am start -W -n $ACT ${START_ARGS:-} >/dev/null 2>&1 || true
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

# F378 (R-1173): does this watch app have the new rest screen? An older one ("before" pictures) has Skip and no steps.
F378=0
[ "$(adb shell dumpsys package $PKG 2>/dev/null | grep -c "android.permission.ACTIVITY_RECOGNITION")" -gt 0 ] && F378=1
end_rest() { # step: ends the rest as a member does: a tap on the bottom line (228, 275 of 456), Skip on an older app
  if [ "$F378" = "0" ]; then tapw "$1" 'skip'; return; fi
  log "$1: tap the bottom line at $((228 * WW / 456)) $((275 * WW / 456))"
  adb shell input tap $((228 * WW / 456)) $((275 * WW / 456))
}

if [ "$PART" = "all" ]; then # parts A, B and C, down to "Part D"
# ---------------- Part A: rest, leaving the app, the dim screen, the rest running out ----------------
log "Part A"
rest_set; ENDS_IN=75; load a1
snap a1-rest
tapw a1 '^[+] ?15' && { sleep 1; snap a1-plus15; }
tapw a1 '^[-−–] ?15' && { sleep 1; snap a1-minus15; }
end_rest a1 && { sleep 1; snap a1-skip-1s; sleep 5; snap a1-skip-6s; }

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

# B5 (largest text) removed by R-1050: no large-text tests (owner hard rule 13 Dec 2026).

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
fi # end of parts A, B and C

# ---------------- Part D (F378 / R-1173): heart rate and steps in the rest, the bottom line, the question about steps ----
# Plan: openspec watch-rest-screen, task 3.3. The app reads "qaWorkout" as an item from the phone (test builds of the
# watch system only); "steps" in it is a made-up count. The watch app's own log and its diary say when something
# happened, on the watch's own clock, so a slow cloud watch turns a check into INFO and never into FAIL.
RES="$OUT/results.txt"
: > "$RES"
FAILS=0
result() { # name PASS|FAIL|INFO text
  echo "$2 $1: $3" | tee -a "$RES"
  if [ "$2" = "FAIL" ]; then FAILS=$((FAILS + 1)); fi
}
STEPS_PERM=android.permission.ACTIVITY_RECOGNITION
WHS=com.google.android.wearable.healthservices
D_MARK=0      # a line of our own in the watch's log: a check reads only what comes after its mark
DN=0          # every item gets a higher seq
DSEQ=0        # the seq of the newest item
D_LOOK=0      # the number of the newest screen tree
D_IS="?"      # what that tree shows (d_is)
D_CAN="?"     # can this watch image count steps? yes / no / ?
D_ASKED=0     # 1 = this run has seen the question, so "no question" says something
d_x() { echo $(($1 * WW / 456)); }                        # a place of the design (456 px wide) on this watch
d_near() { [ $(($1 - $2)) -le 4 ] && [ $(($2 - $1)) -le 4 ]; } # two places, 4 px or less apart
d_mark() {
  D_MARK=$((D_MARK + 1))
  adb shell log -p i -t ForgeUat "d-mark-$D_MARK-" || true
}
d_log() { # the watch app's log lines after the newest mark, each with its time in seconds first
  adb logcat -d -v epoch -s ForgeWear:V ForgeUat:V 2>/dev/null | tr -d '\r' \
    | awk -v m="d-mark-$D_MARK-" 'on { print } index($0, m) { on = 1 }'
}
d_line() { d_log | grep -cE "$1" >/dev/null; } # never grep -q in a pipe here: it stops early, and pipefail calls that a "no"
D_COPY="" # one saved copy of d_log for d_ms (d_link reads many times from it)
d_ms() { # pattern: the time (ms, watch clock) of the first such line of D_COPY; 0 = none
  local t
  t="$(grep -E "$1" <<< "$D_COPY" | awk 'NR == 1 { printf "%.0f", $1 * 1000 }')" || true
  echo "${t:-0}"
}
d_wait() { # seconds condition...: 0 as soon as the condition holds, 1 when the time is up
  local end=$((SECONDS + $1))
  shift
  while :; do
    "$@" && return 0
    [ "$SECONDS" -ge "$end" ] && return 1
    sleep 0.5
  done
}
d_is() { # tree file: question | rest | set | logged | calm (no workout open) | other | ?
  case "$(words "$1")" in
    *"your daily steps"*) echo question ;;
    *"Shows how hard your heart works"*|*"Your watch buzzes when rest is over"*|*"Turn on Alarms"*) echo other ;;
    *"New on your watch"*|*"MettleUp Plus"*) echo other ;;
    *"How hard"*|*"Not saved"*) echo logged ;;
    *"Saved · Next set"*|*"Saved · New exercise"*) echo set ;; # R-1274: the set page after a Done with no rest
    *"End the rest"*|*"15s"*|*"Next: "*|*"Next set"*) echo rest ;;
    *"Start a workout"*|*"Phone not connected"*|*"Get MettleUp"*) echo calm ;;
    *Done*) echo set ;;
    *) echo "?" ;;
  esac
}
d_look() { # name: one try to read the screen's tree; its start and end stand in the watch's log. Sets D_IS
  D_LOOK=$((D_LOOK + 1))
  rm -f "$F/$1.xml"
  adb shell "rm -f /sdcard/d.xml; log -p i -t ForgeUat look-$D_LOOK-start-; uiautomator dump /sdcard/d.xml >/dev/null 2>&1; log -p i -t ForgeUat look-$D_LOOK-end-" >/dev/null 2>&1
  adb pull /sdcard/d.xml "$F/$1.xml" >/dev/null 2>&1 || true
  D_IS="$(d_is "$F/$1.xml")"
}
d_until() { # seconds name what...: reads the screen until it is one of these
  local end=$((SECONDS + $1)) name="$2" w
  shift 2
  while :; do
    d_look "$name"
    for w in "$@"; do [ "$D_IS" = "$w" ] && return 0; done
    [ "$SECONDS" -ge "$end" ] && return 1
  done
}
d_vital() { python3 "$VITAL" "$F/$1.xml" "$2" 2>/dev/null; } # name bpm|steps: "x y<TAB>words"
d_pic() { shot "$1"; state "$1"; log "picture $1 ($D_IS)"; }    # after d_look of the same name
d_tap() { adb shell input tap "$(d_x "$1")" "$(d_x "$2")"; }
d_front() { adb shell dumpsys window 2>/dev/null | grep mCurrentFocus | grep -c "$PKG" >/dev/null; }
d_rest() { # 1 = the watch's saved state has a rest that still runs, 0 = it has none, ? = no answer
  local x i ends now
  for i in 1 2 3; do
    x="$(adb shell "date +%s; cat $DATA/shared_prefs/forgeai_watch.xml" 2>/dev/null | tr -d '\r')"
    if grep -q '</map>' <<< "$x"; then
      now="$(head -1 <<< "$x")"
      ends="$(grep -oE 'name="endsAt" value="[0-9]+"' <<< "$x" | grep -oE '[0-9]+')" || true
      if [ $((${ends:-0} / 1000)) -gt "${now:-0}" ]; then echo 1; else echo 0; fi
      return
    fi
    sleep 0.5
  done
  echo "?"
}
d_rest_gone() { [ "$(d_rest)" = "0" ]; }
d_key() { # 1 = "askedSteps" is saved on the watch, 0 = it is not, ? = no answer
  local x
  x="$(adb shell cat $DATA/shared_prefs/forgeai_watch_ui.xml 2>/dev/null | tr -d '\r')"
  if grep -q 'name="askedSteps" value="true"' <<< "$x"; then echo 1
  elif grep -q '<map' <<< "$x"; then echo 0
  else echo "?"; fi
}
d_key_saved() { [ "$(d_key)" = "1" ]; }
d_perm_is() { adb shell dumpsys package $PKG 2>/dev/null | tr -d '\r' | grep -c "$STEPS_PERM: granted=$1" >/dev/null; }
d_perm() { # grant|revoke; 0 = the watch says so too
  local want=true
  [ "$1" = "revoke" ] && want=false
  adb shell pm "$1" $PKG $STEPS_PERM >/dev/null 2>&1 || true
  d_wait 6 d_perm_is "$want"
}
D_SET='"title":"Bench Press","text":"Set 3 of 4","set":"Set 3 of 4","last":"60 kg \u00d7 8","goal":"62.5 kg \u00d7 8","eOn":true,"done":"{\"workout\":42,\"exKey\":\"b\",\"setKey\":\"b3\",\"open\":false}"'
d_item_file() { # json fields: writes the next item of the phone on the watch
  DN=$((DN + 1))
  DSEQ=$(($(watch_now) * 1000 + 999 + DN))
  printf '%s' "{\"seq\":$DSEQ,\"logFlow\":true,$1}" > /tmp/d-item.json
  adb push /tmp/d-item.json /data/local/tmp/d-item.json >/dev/null
}
d_item() { # json fields: the item reaches the app (it has to run already). 0 = the app's diary says that it took it
  d_item_file "$1"
  adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/d-item.json)\"" >/dev/null 2>&1 || true
  d_wait 10 d_line "diag .* qa-workout seq $DSEQ"
}
d_calm() { # [start arguments]: a start with no workout open and the question about steps not answered yet
  local now
  adb shell am force-stop $PKG
  sleep 1
  now=$(($(watch_now) * 1000))
  echo "<?xml version='1.0' encoding='utf-8' standalone='yes' ?><map><boolean name=\"active\" value=\"false\" /><long name=\"workoutSeq\" value=\"$now\" /><boolean name=\"phoneAppSeen\" value=\"true\" /></map>" > /tmp/w.xml
  echo "<?xml version='1.0' encoding='utf-8' standalone='yes' ?><map><boolean name=\"askedHr\" value=\"true\" /><boolean name=\"askedNotif\" value=\"true\" /><boolean name=\"askedExact\" value=\"true\" /></map>" > /tmp/wu.xml
  adb push /tmp/w.xml /data/local/tmp/forgeai_watch.xml >/dev/null
  adb push /tmp/wu.xml /data/local/tmp/forgeai_watch_ui.xml >/dev/null
  for f in forgeai_watch.xml forgeai_watch_ui.xml; do
    adb shell "cp /data/local/tmp/$f $DATA/shared_prefs/$f && chown $OWNER $DATA/shared_prefs/$f && chmod 660 $DATA/shared_prefs/$f && chcon $CTX $DATA/shared_prefs/$f"
  done
  adb shell input keyevent KEYCODE_WAKEUP
  d_mark
  adb shell am start -n $ACT "$@" >/dev/null 2>&1 || true
}
d_quiet() { # name since seconds: no question on a screen with no workout, read this long after "since" (SECONDS)
  # prints question | none | ? (the screen could not be read, or it was another screen)
  local left=$(($2 + $3 - SECONDS))
  [ "$left" -gt 0 ] && sleep "$left"
  d_until 15 "$1" question calm || true
  case "$D_IS" in question) echo question ;; calm) echo none ;; *) echo "?" ;; esac
}
d_aod() { # 0|1: the watch's Always-on display. On = the app never dims the screen itself
  adb shell settings put global ambient_enabled "$1" || true
  adb shell settings put secure doze_always_on "$1" 2>/dev/null || true
}
d_arm() { adb emu sensor set acceleration "$1" >/dev/null 2>&1 || true; }
D_UP=0:1.2:9.7
D_DOWN=0:9.7:0.8
D_OPEN=0
d_restore() { # the watch as it was before part D, also when the script stops early
  [ "$D_OPEN" = "1" ] || return 0
  D_OPEN=0
  adb shell am force-stop $PKG || true
  adb shell pm grant $PKG $STEPS_PERM >/dev/null 2>&1 || true
  adb shell am broadcast -a whs.synthetic.user.STOP_EXERCISE $WHS >/dev/null 2>&1 || true
  adb shell am broadcast -a whs.USE_SENSOR_PROVIDERS $WHS >/dev/null 2>&1 || true
  d_aod 1
  d_arm "$D_DOWN"
  for c in $comps; do adb shell pm enable "$c" >/dev/null 2>&1 || true; done
  adb shell am force-stop $GMS 2>/dev/null || true
}
trap d_restore EXIT
d_begin() { # the watch as parts D and E need it; d_restore takes it back
  D_OPEN=1
  adb logcat -G 16M >/dev/null 2>&1 || true
  adb logcat -c || true
  adb shell svc power stayon true || true
  adb shell settings put system screen_off_timeout 1800000 || true
  # C6 switched the phone check on again. With no phone it would put "Phone not connected" in the place of the set.
  for c in $comps; do adb shell pm disable "$c" >/dev/null 2>&1 || true; done
  adb shell am force-stop $GMS 2>/dev/null || true
  # Google's page "Simulated data". From Wear OS 4 on, the walk may do nothing: then K-steps says so.
  adb shell am broadcast -a whs.USE_SYNTHETIC_PROVIDERS $WHS >/dev/null 2>&1 || true
  adb shell am broadcast -a whs.synthetic.user.START_WALKING $WHS >/dev/null 2>&1 || true
  sleep 3
}

# The line "End rest" in a screen's words. Its tap area lies over it, so the tree then has only the words of the tap area
# (they are there only while a line shows and takes a tap); the picture shows the line itself.
D_END='End rest|End the rest and open the next set'
d_heart_now() { # words over "bpm". C-80, K-heart-now: a watch that calls every number bad still shows its numbers
  local h="$1"
  if ! d_line 'heart: mark (no contact|unreliable)' || d_line 'heart: mark good'; then
    result K-heart-now INFO "not decided (\"$h\"): this image did not send only bad marks. HeartReadingTest proves the rule"
    return
  fi
  if grep -qE '^[0-9]+$' <<< "$h"; then
    result K-heart-now PASS "only bad marks, and a heart number shows: $h"
    return
  fi
  d_look d-heart-now
  h="$(d_vital d-heart-now bpm)"; h="${h#*$'\t'}"
  d_pic d-heart-now
  if grep -qE '^[0-9]+$' <<< "$h"; then
    result K-heart-now PASS "only bad marks, and a heart number shows, one look later: $h"
  else # a 0 or a quiet sensor after one bad number also ends in "Reading…", and the log does not show that: never a FAIL
    result K-heart-now INFO "look at the picture d-heart-now: only bad marks in the log, and the screen ($D_IS) says \"$h\""
  fi
}
d_rest_mix() { # K-rest-mix: heart rate left, steps right, bright and on the app's own dim screen; long name; "End rest"
  local s h sx sy hx hy e ds dh dsx dsy dhx dhy w strap
  d_aod 0
  d_arm "$D_UP"
  d_perm grant || true
  d_mark
  rest_set; ENDS_IN=900; load d-mix
  if ! d_item "$D_SET,\"steps\":6420"; then
    result K-rest-mix INFO "not decided: the item with 6420 steps did not reach the app"
    return
  fi
  e=$((SECONDS + 15)) # with Always-on off the app dims by itself 30 s after the start
  while :; do
    d_look d-mix-bright
    s="$(d_vital d-mix-bright steps)"; h="$(d_vital d-mix-bright bpm)"
    [ "$D_IS" = "rest" ] && [ "${s#*$'\t'}" = "6,420" ] && grep -qE '^[0-9]+$' <<< "${h#*$'\t'}" && break
    [ "$SECONDS" -ge "$e" ] && break
  done
  d_pic d-mix-bright
  w="$(words "$F/d-mix-bright.xml")"
  read -r sx sy _ <<< "$s"; read -r hx hy _ <<< "$h"
  if [ "$D_IS" != "rest" ]; then
    result K-rest-mix INFO "not decided: the rest screen could not be read (it was: $D_IS, words: $w)"
    return
  elif [ "${s#*$'\t'}" != "6,420" ]; then
    result K-rest-mix FAIL "the app took 6420 steps, but the rest screen does not show 6,420 over \"steps\" (words: $w)"
  elif grep -qiE '(^|\|)skip(\||$)' <<< "$w"; then
    result K-rest-mix FAIL "the rest screen still has a Skip button (words: $w)"
  elif [ -z "$h" ]; then
    result K-rest-mix INFO "6,420 steps at $sx,$sy and no Skip; no heart rate on this watch image, so the two together were not seen"
  elif d_near "$hx" "$(d_x 152)" && d_near "$sx" "$(d_x 300)" && d_near "$hy" "$sy"; then
    if grep -qE '^[0-9]+$' <<< "${h#*$'\t'}"; then
      result K-rest-mix PASS "bright: heart rate ${h#*$'\t'} left at $hx,$hy, 6,420 steps right at $sx,$sy, no Skip"
    else
      result K-rest-mix INFO "places are right (heart $hx,$hy; 6,420 steps $sx,$sy; no Skip), but the watch image gave no heart number in 15 s: \"${h#*$'\t'}\""
    fi
  else
    result K-rest-mix FAIL "wrong place: heart ${h#*$'\t'} at $hx,$hy (want x $(d_x 152)), steps at $sx,$sy (want x $(d_x 300)), one row"
  fi

  d_heart_now "${h#*$'\t'}"
  d_arm "$D_DOWN"
  if ! d_wait 8 d_line 'diag .* self-dim-enter'; then # once more, up and down again
    d_arm "$D_UP"; sleep 3; d_arm "$D_DOWN"
    d_wait 10 d_line 'diag .* self-dim-enter' || true
  fi
  if ! d_line 'diag .* self-dim-enter'; then
    result K-rest-mix-dim INFO "not decided: the app did not dim its screen when the wrist went down"
  else
    e=$((SECONDS + 15))
    while :; do
      d_look d-mix-dim
      ds="$(d_vital d-mix-dim steps)"; dh="$(d_vital d-mix-dim bpm)"
      [ -n "$ds" ] && [ -n "$dh" ] && break
      [ "$SECONDS" -ge "$e" ] && break
    done
    d_pic d-mix-dim
    w="$(words "$F/d-mix-dim.xml")"
    read -r dsx dsy _ <<< "$ds"; read -r dhx dhy _ <<< "$dh"
    if d_line 'diag .* self-dim-exit' || [ "$D_IS" != "rest" ]; then
      result K-rest-mix-dim INFO "not decided: the dim rest screen could not be read (it was: $D_IS, or it was bright again)"
    elif [ "${s#*$'\t'}" = "6,420" ] &&[ "${ds#*$'\t'}" != "6,420" ]; then
      result K-rest-mix-dim FAIL "bright showed 6,420 steps, the dim rest screen does not (words: $w)"
    elif [ -z "$ds" ] || [ -z "$h" ]; then
      result K-rest-mix-dim INFO "not decided: bright had steps \"${s#*$'\t'}\" and heart \"${h#*$'\t'}\""
    elif [ -z "$dh" ]; then
      result K-rest-mix-dim FAIL "bright showed the heart (${h#*$'\t'}), the app's own dim rest screen does not (words: $w)"
    elif ! d_near "$dsx" "$sx" || ! d_near "$dsy" "$sy" || ! d_near "$dhx" "$hx" || ! d_near "$dhy" "$hy"; then
      result K-rest-mix-dim FAIL "a number moved when the screen dimmed: heart $hx,$hy -> $dhx,$dhy, steps $sx,$sy -> $dsx,$dsy"
    elif grep -qE '›|15s' <<< "$w"; then
      result K-rest-mix-dim FAIL "the dim rest screen still shows the arrow or -15 / +15 (words: $w)"
    else
      result K-rest-mix-dim PASS "dim: heart ${dh#*$'\t'} and 6,420 steps at the same places, no arrow, no -15 / +15"
    fi
  fi
  d_arm "$D_UP"
  d_aod 1 # from here on the app never dims by itself
  d_wait 5 d_line 'diag .* self-dim-exit' || adb shell input tap $((WW / 2)) $((WH * 6 / 100))

  # Pictures for a person: the longest kind of name, and the rest after the last set.
  if d_item "${D_SET/Bench Press/Single Arm Dumbbell Bench Press With Pause},\"steps\":28640" && d_until 15 d-mix-long rest \
    && grep -q "Single Arm Dumbbell" <<< "$(words "$F/d-mix-long.xml")"; then
    d_pic d-mix-long
    result K-rest-mix-long INFO "read the picture d-mix-long: a long name and 28,640 steps, nothing cut or touching"
  else
    result K-rest-mix-long INFO "no picture: the rest with the long name was not on screen ($D_IS)"
  fi
  if d_item '"title":"Bench Press","text":"All sets done","set":"","last":"","goal":"","steps":6420'; then
    e=$((SECONDS + 15))
    while :; do
      d_look d-mix-end-rest
      w="$(words "$F/d-mix-end-rest.xml")"
      grep -qE "$D_END" <<< "$w" && break
      [ "$SECONDS" -ge "$e" ] && break
    done
    d_pic d-mix-end-rest
    if grep -qE "$D_END" <<< "$w" && grep -q "All sets done" <<< "$w"; then
      result K-rest-mix-end PASS "all sets done and a rest runs: \"All sets done...\" and the line \"End rest\""
    elif [ "$D_IS" = "rest" ] && grep -q "All sets done" <<< "$w"; then
      result K-rest-mix-end FAIL "all sets done and a rest runs, but the line \"End rest\" does not show in 15 s (words: $w)"
    else
      result K-rest-mix-end INFO "not decided: that rest screen could not be read ($D_IS)"
    fi
  else
    result K-rest-mix-end INFO "not decided: the item did not reach the app"
  fi

  # "Check strap": only when this emulator has a sensor that says "off the wrist".
  strap="$(adb emu sensor status 2>/dev/null | tr -d '\r' | grep -ioE '^[a-z-]*off-?body[a-z-]*' | head -1)" || true
  if [ -z "$strap" ]; then
    result K-rest-strap INFO "this emulator has no sensor for \"off the wrist\": read \"Check strap\" in the picture of WatchScreensRenderTest (18c-heart-off-wrist-rest and the F378 pictures)"
  else
    adb emu sensor set "$strap" 0 >/dev/null 2>&1 || true
    e=$((SECONDS + 12))
    while :; do
      d_look d-mix-strap
      h="$(d_vital d-mix-strap bpm)"
      [ "${h#*$'\t'}" = "Check strap" ] && break
      [ "$SECONDS" -ge "$e" ] && break
    done
    adb emu sensor set "$strap" 1 >/dev/null 2>&1 || true
    d_pic d-mix-strap
    if [ "${h#*$'\t'}" = "Check strap" ]; then result K-rest-strap PASS "off the wrist: \"Check strap\" over bpm at ${h%%$'\t'*}"
    else result K-rest-strap INFO "the sensor $strap was switched off, but the watch did not say \"off the wrist\" (heart: \"${h#*$'\t'}\")"; fi
  fi
}

d_end_rest() { # K-end-rest: taps beside the line do nothing (also where Skip was), a tap on the line ends the rest
  local before after i taps=0 skip=0
  if ! d_item "$D_SET,\"steps\":6420" || ! d_until 15 d-end-before rest; then
    result K-end-rest INFO "not decided: the rest screen was not up ($D_IS)"
    return
  fi
  before="$(d_rest)"
  if [ "$before" != "1" ]; then
    result K-end-rest INFO "not decided: no rest runs before the taps (saved rest: $before)"
    return
  fi
  # The clock, the countdown, the old place of Skip (228, 351: the row of the numbers now), the heart rate, the steps.
  for i in "228 62" "228 165" "228 351" "152 340" "300 340"; do d_tap $i; sleep 0.3; done
  sleep 2
  after="$(d_rest)"
  if [ "$after" = "0" ]; then
    d_look d-end-wrong; d_pic d-end-wrong
    result K-end-rest FAIL "a tap on the clock, the countdown, the old place of Skip, the heart rate or the steps ended the rest"
    return
  fi
  d_mark
  for i in 1 2 3; do
    taps=$i
    d_tap 228 275
    d_wait 5 d_rest_gone && break
  done
  after="$(d_rest)"
  if [ "$after" = "1" ]; then
    d_look d-end-after; d_pic d-end-after
    if [ "$D_IS" = "rest" ] && d_front; then
      result K-end-rest FAIL "3 taps on the line at $(d_x 228),$(d_x 275) did not end the rest (picture d-end-after)"
    else
      result K-end-rest INFO "not decided: the rest still runs, but the bright rest screen was not in front ($D_IS)"
    fi
    return
  fi
  d_until 12 d-end-after set calm || true
  d_pic d-end-after
  d_wait 15 d_line '/forge/act/skip (sent|not sent: )' && skip=1
  if [ "$after" != "0" ]; then
    result K-end-rest INFO "not decided: no answer from the watch about its saved rest after the tap"
  elif [ "$D_IS" = "set" ] && [ "$skip" = "1" ]; then
    result K-end-rest PASS "5 taps beside the line (also where Skip was) left the rest running; tap $taps on the line ended it, the next set is on screen, and the log has the \"skip\" message for the phone"
  elif [ "$D_IS" = "rest" ]; then
    result K-end-rest FAIL "the rest ended, but the rest screen stays (picture d-end-after)"
  else
    result K-end-rest INFO "the tap on the line ended the rest; not seen: next set on screen ($D_IS), \"skip\" line in the log in 15 s ($skip)"
  fi
}

D_NEXT='"title":"Incline Press","last":"20 kg \u00d7 10","goal":"22.5 kg \u00d7 10","eOn":true'
d_new_exercise() { # R-873. K-new-exercise: the next exercise opens at its boxes. K-not-saved: "Not saved" goes when the phone moves on
  local w
  # Bench Press stands on the screen after d_end_rest; the app has to have seen it, so it is sent once more.
  if ! d_item "$D_SET" || ! d_until 15 d-new-before set; then
    result K-new-exercise INFO "not decided: the set of the exercise before was not on screen ($D_IS)"
    result K-not-saved INFO "not decided: K-new-exercise did not get to its screen"
    return
  fi
  d_mark
  if ! d_item "$D_NEXT,\"text\":\"Set 1 of 3\",\"set\":\"Set 1 of 3\",\"done\":\"{\\\"workout\\\":42,\\\"exKey\\\":\\\"i\\\",\\\"setKey\\\":\\\"i1\\\",\\\"open\\\":false}\""; then
    result K-new-exercise INFO "not decided: the item of the next exercise did not reach the app"
    result K-not-saved INFO "not decided: K-new-exercise did not get to its screen"
    return
  fi
  d_until 15 d-new-exercise set || true
  d_pic d-new-exercise
  w="$(words "$F/d-new-exercise.xml")"
  if [ "$D_IS" != "set" ]; then
    result K-new-exercise INFO "not decided: the set screen could not be read ($D_IS, words: $w)"
  elif [[ "$w" == *"Incline Press"* && "$w" == *"New exercise"* && "$w" != *"Set 1 of"* ]]; then
    result K-new-exercise PASS "the next exercise is at its boxes with no tap, with \"New exercise\" and no set number"
  else
    result K-new-exercise FAIL "the next exercise does not say \"New exercise\" at its boxes, or it says a set number (words: $w)"
  fi
  # Done with no phone near: "Not saved". Then the phone names set 2, as after a tick on the phone.
  d_mark
  d_item "$D_NEXT,\"text\":\"Set 1 of 3\",\"set\":\"Set 1 of 3\",\"qaDone\":true,\"done\":\"{\\\"workout\\\":42,\\\"exKey\\\":\\\"i\\\",\\\"setKey\\\":\\\"i1\\\",\\\"open\\\":false}\"" || true
  if ! d_wait 25 d_line 'set logged here not saved: not sent'; then
    result K-not-saved INFO "not decided: the watch did not say \"not sent\" in 25 s"
    return
  fi
  d_until 8 d-not-saved logged || true
  d_pic d-not-saved
  w="$(words "$F/d-not-saved.xml")"
  if [[ "$w" != *"Not saved"* ]]; then
    result K-not-saved INFO "not decided: \"Not saved\" was not read on the screen ($D_IS, words: $w)"
    return
  fi
  if ! d_item "$D_NEXT,\"text\":\"Set 2 of 3\",\"set\":\"Set 2 of 3\",\"done\":\"{\\\"workout\\\":42,\\\"exKey\\\":\\\"i\\\",\\\"setKey\\\":\\\"i2\\\",\\\"open\\\":false}\""; then
    result K-not-saved INFO "not decided: the item of set 2 did not reach the app"
    return
  fi
  d_until 15 d-not-saved-gone set rest || true
  d_pic d-not-saved-gone
  w="$(words "$F/d-not-saved-gone.xml")"
  if [ "$D_IS" = "set" ] || [ "$D_IS" = "rest" ]; then
    result K-not-saved PASS "\"Not saved\" went by itself when the phone named the next set (now: $D_IS)"
  elif [[ "$w" == *"Not saved"* ]]; then
    result K-not-saved FAIL "\"Not saved\" stays 15 s after the phone named the next set"
  else
    result K-not-saved INFO "not decided: the screen could not be read after set 2 came ($D_IS, words: $w)"
  fi
}

d_number() { d_vital "$1" steps | cut -f2 | tr -d ','; }
d_steps() { # K-steps-listen + K-steps: the watch's own count, only while MettleUp is up in a workout
  local n1="" n2="" i e stopped=0 back=0 left=0
  d_perm grant || true
  d_mark
  rest_set; ENDS_IN=600; load d-steps
  d_wait 20 d_line 'steps: (listening|not available)' || true
  if d_line 'steps: not available'; then D_CAN=no
  elif d_line 'steps: listening'; then D_CAN=yes; fi
  if [ "$D_CAN" != "yes" ]; then
    e="no answer from Health Services in 20 s"
    [ "$D_CAN" = "no" ] && e="this image cannot count steps"
    result K-steps-listen INFO "$e"
    result K-steps INFO "$e"
    return
  fi
  e=$((SECONDS + 20))
  while :; do
    d_look d-steps-1
    n1="$(d_number d-steps-1)"
    [ -n "$n1" ] && break
    [ "$SECONDS" -ge "$e" ] && break
  done
  d_pic d-steps-1
  # HOME: the count stops. Two tries, because one answer of Health Services can get lost. Each way back asks for a new count.
  for i in 1 2; do
    d_mark
    adb shell input keyevent KEYCODE_HOME
    d_wait 12 d_line 'diag .* stop( |$)' || continue
    left=$((left + 1))
    d_wait 12 d_line 'steps: (stopped|not stopped)' || true
    d_line 'steps: stopped' && stopped=1
    [ "$stopped" = "1" ] && break
    adb shell am start -n $ACT >/dev/null 2>&1 || true
    d_wait 15 d_line 'steps: listening' && back=$((back + 1))
  done
  if [ "$stopped" = "1" ]; then
    result K-steps-listen PASS "in a workout the log has \"steps: listening\", and \"steps: stopped\" after HOME"
  elif [ "$left" = "2" ] && [ "$back" = "2" ] && ! d_line 'steps: not stopped'; then
    result K-steps-listen FAIL "MettleUp left the screen 2 times, and the log never says \"steps: stopped\", although the watch answered \"steps: listening\" each time"
  else
    result K-steps-listen INFO "\"steps: listening\" is there; not decided for the stop (left the screen: $left, listened again: $back, \"not stopped\": $(d_line 'steps: not stopped' && echo yes || echo no))"
  fi
  d_mark
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  e=$((SECONDS + 40))
  [ -n "$n1" ] || e=$((SECONDS + 12))
  while :; do
    d_look d-steps-2
    n2="$(d_number d-steps-2)"
    [ -n "$n2" ] && [ "$n2" -gt "${n1:-0}" ] && break
    [ "$SECONDS" -ge "$e" ] && break
  done
  d_pic d-steps-2
  if [ -z "$n1$n2" ]; then
    result K-steps INFO "no simulated steps on this image"
  elif [ -n "$n1" ] && [ -n "$n2" ] && [ "$n2" -gt "$n1" ]; then
    result K-steps PASS "the watch's own count shows in the rest and grows: $n1 -> $n2"
  else
    result K-steps INFO "a count shows (${n1:-none} -> ${n2:-none}), but it did not grow in the time of this check: the simulated walk may not count here"
  fi
  # K-steps-end: the workout ends on the phone, MettleUp stays in front: the watch stops listening.
  if [ "$D_IS" != "rest" ]; then
    result K-steps-end INFO "not decided: the workout was not on screen before its end ($D_IS)"
    return
  fi
  d_mark
  if ! d_item '"active":false'; then
    result K-steps-end INFO "not decided: the end of the workout did not reach the app"
  elif d_wait 12 d_line 'steps: stopped' && d_front; then
    result K-steps-end PASS "the workout ended with MettleUp in front, and the log has \"steps: stopped\""
  else
    result K-steps-end INFO "not decided: no \"steps: stopped\" in 12 s after the end of the workout (one answer of Health Services can get lost), MettleUp in front: $(d_front && echo yes || echo no)"
  fi
}

d_ask() { # K-steps-ask: the question, "Not now", and never again
  local i gone=0 q t0 tries=0 last="?"
  if ! d_perm revoke; then
    result K-steps-ask INFO "not decided: the watch did not take the permission away"
    return
  fi
  for i in 1 2; do
    d_calm
    d_until 25 d-ask question && break
    last="$D_IS"
    d_line 'steps: not available' && break
  done
  if [ "$D_IS" != "question" ]; then
    d_pic d-ask
    if d_line 'steps: not available'; then
      D_CAN=no
      result K-steps-ask INFO "this image cannot count steps"
    elif [ "$D_CAN" = "yes" ] && [ "$last" = "calm" ] && [ "$(d_key)" = "0" ]; then
      result K-steps-ask FAIL "no workout, permission not given, never asked, and this watch counts steps: no question in 25 s, at 2 starts (picture d-ask)"
    else
      result K-steps-ask INFO "not decided: no question seen (screen: $last, this image counts steps: $D_CAN)"
    fi
    return
  fi
  D_ASKED=1
  d_pic d-ask
  for i in 1 2 3; do
    tapw d-ask '^not now$' && tries=$((tries + 1))
    d_until 6 d-ask-after calm && { gone=1; break; }
  done
  if [ "$gone" = "0" ]; then
    if [ "$D_IS" = "question" ] && [ "$tries" = "3" ]; then
      result K-steps-ask FAIL "3 taps on \"Not now\" and the question is still there"
    else
      result K-steps-ask INFO "the question showed; not decided after \"Not now\" ($tries taps, screen: $D_IS)"
    fi
    return
  fi
  d_wait 5 d_key_saved || true # written a moment after the tap; force-stop must not cut it off
  adb shell am force-stop $PKG
  sleep 1
  d_mark
  t0=$SECONDS
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  q="$(d_quiet d-ask-again "$t0" 9)"
  D_IS="$(d_is "$F/d-ask-again.xml")"
  d_pic d-ask-again
  case "$q" in
    question) result K-steps-ask FAIL "after \"Not now\" and a new start the question came again (saved answer: $(d_key))" ;;
    none) result K-steps-ask PASS "no workout, no permission: the question showed; \"Not now\" closed it; after a new start no question in 9 s" ;;
    *) result K-steps-ask INFO "the question showed and \"Not now\" closed it; the screen after the new start could not be read" ;;
  esac
}

d_deny() { # K-steps-deny: "Allow", then "Don't allow" in the watch's own question: no crash, and never asked again
  local i t0 q said=0
  if [ "$D_CAN" != "yes" ] || ! d_perm revoke; then
    result K-steps-deny INFO "not decided: this image counts steps: ${D_CAN:-?}; or the watch did not take the permission away"
    return
  fi
  adb shell pm clear-permission-flags $PKG $STEPS_PERM user-set user-fixed >/dev/null 2>&1 || true
  d_calm
  if ! d_until 25 d-deny question || ! tapw d-deny '^allow$'; then
    result K-steps-deny INFO "not decided: the question did not show ($D_IS)"
    return
  fi
  for i in 1 2 3 4; do
    sleep 1
    d_look d-deny-system
    shot d-deny-system
    # The watch's own question can write the word with ' or with the curly mark.
    tapw d-deny-system "^don.*t allow$" && { said=1; break; }
    e_box && adb shell input swipe $((WW/2)) $((WH*70/100)) $((WW/2)) $((WH*35/100)) 300 # below the edge on a small watch
    d_until 1 d-deny-after calm && break
  done
  if [ "$said" = "0" ]; then
    result K-steps-deny INFO "not decided: no \"Don't allow\" in the watch's own question (words: $(words "$F/d-deny-system.xml"))"
    return
  fi
  d_until 10 d-deny-after calm || true
  d_pic d-deny-after
  d_wait 5 d_key_saved || true
  adb shell am force-stop $PKG
  sleep 1
  d_mark
  t0=$SECONDS
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  q="$(d_quiet d-deny-again "$t0" 9)"
  if [ "$q" = "question" ]; then
    result K-steps-deny FAIL "after \"Don't allow\" and a new start the question came again (saved answer: $(d_key))"
  elif [ "$q" = "none" ] && [ "$(d_key)" = "1" ] && d_perm_is false; then
    result K-steps-deny PASS "\"Don't allow\" in the watch's own question: MettleUp is back with no question, and after a new start no question in 9 s"
  else
    result K-steps-deny INFO "not decided: question after a new start: $q, answer saved: $(d_key)"
  fi
}

d_middle() { # name seconds: waits until the rest screen shows the heart in the middle. 0 = middle, 1 = at the side, 2 = not read
  local h x e=$((SECONDS + $2))
  D_HEART=""
  while :; do
    d_look "$1"
    h="$(d_vital "$1" bpm)"
    if [ "$D_IS" = "rest" ] && [ -n "$h" ]; then
      D_HEART="$h"
      x="${h%% *}"
      d_near "$x" "$(d_x 228)" && return 0
    fi
    [ "$SECONDS" -ge "$e" ] && break
  done
  [ -n "$D_HEART" ] && return 1
  return 2
}
d_countdown() { grep -oE 'text="[0-9]+:[0-9][0-9]"' "$F/$1.xml" 2>/dev/null | tail -1 | tr -d 'a-z="' | awk -F: '{ print $1 * 60 + $2 }'; }
d_after_workout() { # name: the workout ends, and 10 s later: question | none | ?
  local t0
  d_item '"active":false' || { echo "?"; return; }
  t0=$SECONDS
  d_quiet "$1" "$t0" 10
}

d_no() { # K-steps-no: the permission is refused and the question was answered: the rest works, and nothing asks again
  local m c1 c2="" q e
  if ! d_perm revoke; then
    result K-steps-no INFO "not decided: the watch did not take the permission away"
    return
  fi
  d_mark
  rest_set; ENDS_IN=300; ASKED_STEPS=1 load d-no
  d_middle d-no 20; m=$?
  d_pic d-no
  c1="$(d_countdown d-no)"
  e=$((SECONDS + 10))
  while :; do
    d_look d-no-2
    c2="$(d_countdown d-no-2)"
    [ -n "$c1" ] && [ -n "$c2" ] && [ "$c2" -lt "$c1" ] && break
    [ "$SECONDS" -ge "$e" ] && break
  done
  q="$(d_after_workout d-no-over)"
  shot d-no-over
  if [ "$q" = "question" ]; then
    result K-steps-no FAIL "the question was answered already, and it came again after the workout"
  elif [ "$m" = "1" ]; then
    result K-steps-no FAIL "steps are refused, but the heart rate is not in the middle (at ${D_HEART%%$'\t'*}, want x $(d_x 228))"
  elif [ -n "$c1" ] && [ -n "$c2" ] && [ "$c2" -ge "$c1" ]; then
    result K-steps-no FAIL "the rest does not count down: $c1 s left, 10 s later $c2 s"
  elif [ "$m" = "0" ] && [ -n "$c1" ] && [ -n "$c2" ] && [ "$q" = "none" ] && [ "$D_ASKED" = "1" ]; then
    result K-steps-no PASS "steps refused: heart rate \"${D_HEART#*$'\t'}\" in the middle, the rest counts down ($c1 -> $c2 s), no question 10 s after the workout"
  else
    result K-steps-no INFO "not decided: heart in the middle=$([ "$m" = 0 ] && echo yes || echo "not read"), countdown ${c1:-?} -> ${c2:-?}, question after the workout: $q (this run saw the question before: $D_ASKED)"
  fi
}

# ---- R-1412: "Turn on" in the rest, for a number that was never answered (K-rest-offer, -no, -heart, -end, and d_rest_offer_more)
D_YES='^(allow|while using (the )?app|allow only while using the app|allow all the time)$'
d_offer_at() { # name words: "x y" of the button with these spoken words, nothing = not there
  python3 "$FF" clicks "$F/$1.xml" 2>/dev/null | awk -F'\t' -v re="$2" 'tolower($2) ~ re { print $1; exit }' || true
}
d_offer_open() { # name words: a rest with a thing that was never answered (load's words stand before it). 0 = the button was
  # there and a tap on it opened the watch's own box. Sets D_OFFER (its place), D_OFFER_LEFT (the countdown), D_OFFER_STEP,
  # and D_OFFER_BRIGHT: 1 = the last look was a bright rest (a dim rest has no button, and that is right)
  local i end
  adb shell pm clear-permission-flags $PKG $STEPS_PERM user-set user-fixed >/dev/null 2>&1 || true
  adb shell pm clear-permission-flags $PKG android.permission.BODY_SENSORS user-set user-fixed >/dev/null 2>&1 || true
  adb shell pm clear-permission-flags $PKG android.permission.health.READ_HEART_RATE user-set user-fixed >/dev/null 2>&1 || true
  D_OFFER=""; D_OFFER_STEP=button; D_OFFER_BRIGHT=0
  for i in 1 2; do # the button waits for the watch's word that it can count steps; a lost word is asked again at a new start
    d_mark
    rest_set; ENDS_IN="${D_OFFER_ENDS:-600}"; load "$1"
    end=$((SECONDS + 25))
    while :; do
      d_offer_see "$1" "$2"
      [ -n "$D_OFFER" ] && break 2
      [ "$SECONDS" -ge "$end" ] && break
      [ "$D_IS" = "rest" ] && [ "$D_OFFER_BRIGHT" = "0" ] && touch_wake
    done
  done
  d_pic "$1"
  [ -n "$D_OFFER" ] || return 1
  D_OFFER_LEFT="$(d_countdown "$1")"; D_OFFER_STEP=box
  [ "${D_OFFER_ONLY:-0}" = "0" ] || return 0 # only the button, no tap
  touch_wake # the app's own dim screen would only wake
  sleep 2 # it takes a tap one second after it first shows, also after a dim screen
  for i in 1 2 3; do tapw "$1" "$2" || true; d_wait 8 e_box && break; done # one tap can get lost
  if e_box; then sleep 1; d_look "$1-box"; shot "$1-box"; return 0; fi
  d_offer_see "$1-box" "$2"
  shot "$1-box"
  return 1
}
d_offer_see() { # name words: one look. Sets D_IS, D_OFFER, D_OFFER_BRIGHT
  d_look "$1"
  D_OFFER_BRIGHT=0
  [ "$D_IS" = "rest" ] || return 0
  words "$F/$1.xml" | grep -c '15s' >/dev/null && D_OFFER_BRIGHT=1
  if [ "$D_OFFER_STEP" = "button" ]; then D_OFFER="$(d_offer_at "$1" "$2")"; fi
}
d_box_answer() { # name words: answers the watch's own box. 0 = it is closed. 1 = it still stood; Back takes it away
  local i
  for i in 1 2 3 4 5; do
    e_box || return 0
    # On a small watch "Don't allow" stands below the edge: scroll the box, as a finger does.
    tapw "$1" "$2" || adb shell input swipe $((WW/2)) $((WH*70/100)) $((WW/2)) $((WH*35/100)) 300 || true
    sleep 1
  done
  e_box || return 0
  shot "$1"
  adb shell input keyevent KEYCODE_BACK || true
  return 1
}
d_offer_not() { # check name: what to write when d_offer_open did not get to the box
  if [ "$D_OFFER_STEP" = "button" ] && [ "$D_OFFER_BRIGHT" = "1" ] && ! d_line 'steps: not available'; then
    result "$1" FAIL "a rest runs and this number was never answered: no button \"Turn on\" in 25 s, at 2 starts (words: $(words "$F/$2.xml"))"
  elif [ "$D_OFFER_STEP" = "box" ] && [ "$D_OFFER_BRIGHT" = "1" ]; then
    result "$1" FAIL "3 taps on \"Turn on\" (at $D_OFFER) opened no box of the watch (picture $2-box)"
  else
    result "$1" INFO "not decided: step $D_OFFER_STEP, screen $D_IS, bright rest: $D_OFFER_BRIGHT, \"steps: not available\": $(d_line 'steps: not available' && echo yes || echo no)"
  fi
}
d_offer_after() { # name words: the rest again. Sets D_LEFT (its countdown); 0 = the rest shows and this button is gone
  d_until 15 "$1" rest || true
  [ -z "$(d_offer_at "$1" "$2")" ] || { sleep 1; d_look "$1"; }
  D_LEFT="$(d_countdown "$1")"
  d_pic "$1"
  [ "$D_IS" = "rest" ] && [ -z "$(d_offer_at "$1" "$2")" ]
}
d_offer_lost() { # check words: after an answer the rest with no button did not come back. An unread screen decides nothing
  if [ "$D_IS" = "?" ]; then result "$1" INFO "not decided: the screen after $2 could not be read"
  else result "$1" FAIL "after $2 the rest with no button did not come back (screen: $D_IS)"; fi
}
d_heart_perm() { # grant|revoke
  local p
  for p in BODY_SENSORS health.READ_HEART_RATE; do adb shell pm "$1" $PKG android.permission.$p >/dev/null 2>&1 || true; done
}
d_rest_offer() { # K-rest-offer: "Turn on steps", "Allow". K-rest-offer-no: the same, "Don't allow"
  local x h k
  if [ "$D_CAN" != "yes" ] || ! d_perm revoke; then
    result K-rest-offer INFO "not decided: this image counts steps: ${D_CAN:-?}; or the watch did not take the permission away"
    result K-rest-offer-no INFO "not decided: the same reason as K-rest-offer"
    return
  fi
  if ! d_offer_open d-offer 'turn on steps'; then
    d_offer_not K-rest-offer d-offer
    result K-rest-offer-no INFO "not decided: K-rest-offer did not get to the watch's own box"
    return
  fi
  x="${D_OFFER%% *}"
  if ! d_box_answer d-offer-box "$D_YES"; then
    result K-rest-offer INFO "not decided: the button opened the box of $E_BOX, and the box did not close after \"Allow\" (picture d-offer-box)"
  elif ! d_offer_after d-offer-allowed 'turn on steps'; then
    d_offer_lost K-rest-offer '"Allow"'
  elif ! d_near "$x" "$(d_x 300)"; then
    result K-rest-offer FAIL "the button stands at x $x, want $(d_x 300)"
  elif ! d_wait 5 d_perm_is true; then
    result K-rest-offer FAIL "after \"Allow\" the watch does not have the permission for steps"
  elif ! d_wait 5 d_key_saved; then
    k="$(d_key)"
    if [ "$k" = "0" ]; then result K-rest-offer FAIL "after \"Allow\" the answer is not saved"
    else result K-rest-offer INFO "not decided: the saved answer could not be read"; fi
  elif [ -n "$D_OFFER_LEFT" ] && [ -n "$D_LEFT" ] && [ "$D_LEFT" -lt "$D_OFFER_LEFT" ] && [ $((D_OFFER_LEFT - D_LEFT)) -lt 120 ]; then
    result K-rest-offer PASS "\"Turn on\" at x $x; a tap opened the watch's box; \"Allow\": the button is gone and the same rest counts on ($D_OFFER_LEFT -> $D_LEFT s)"
  else
    result K-rest-offer INFO "the button, the box and \"Allow\" worked; the countdown was not read (${D_OFFER_LEFT:-?} -> ${D_LEFT:-?} s)"
  fi
  if ! d_perm revoke; then result K-rest-offer-no INFO "not decided: the watch did not take the permission away"; return; fi
  if ! d_offer_open d-offer-no 'turn on steps'; then
    d_offer_not K-rest-offer-no d-offer-no
    return
  fi
  if ! d_box_answer d-offer-no-box "^don.*t allow$"; then
    result K-rest-offer-no INFO "not decided: the box of $E_BOX did not close after \"Don't allow\" (picture d-offer-no-box)"
    return
  fi
  if ! d_offer_after d-offer-refused 'turn on steps'; then
    d_offer_lost K-rest-offer-no "\"Don't allow\""
    return
  fi
  d_wait 5 d_key_saved || true
  h="$(d_vital d-offer-refused bpm)"
  k="$(d_key)"
  if [ "$k" = "0" ]; then
    result K-rest-offer-no FAIL "\"Don't allow\" was not saved as the answer"
  elif [ "$k" != "1" ]; then
    result K-rest-offer-no INFO "not decided: the button is gone; the saved answer could not be read"
  elif [ -n "$h" ] && ! d_near "${h%% *}" "$(d_x 228)"; then
    result K-rest-offer-no FAIL "after \"Don't allow\" the heart rate is not in the middle (x ${h%% *}, want $(d_x 228))"
  else
    result K-rest-offer-no PASS "\"Don't allow\": the button is gone, the answer is saved, the heart rate is in the middle (\"${h#*$'\t'}\")"
  fi
}
d_rest_offer_heart() { # K-rest-offer-heart: a new watch, Always-on off, the arm down while the box is open, "Allow".
  # K-rest-offer-end: the rest ends while the box is open, then "Don't allow"
  # An image that names no heart sensor offers no heart rate (run 52584770276): there both checks use "Turn on steps",
  # with heart rate allowed. The box, the dimming and the end of the rest are the same code.
  local x h held dimmed back t0 features what='turn on heart rate' thing="heart rate" first=1 want=228
  features="$(adb shell pm list features 2>/dev/null | tr -d '\r')"
  d_perm revoke || true
  if grep -q 'android.hardware.sensor.heartrate' <<< "$features"; then d_heart_perm revoke
  elif [ "$D_CAN" = "yes" ]; then what='turn on steps'; thing="steps (this image names no heart sensor)"; first=0; want=300
  else
    result K-rest-offer-heart INFO "not decided: this image names no heart sensor and does not count steps"
    result K-rest-offer-end INFO "not decided: this image names no heart sensor and does not count steps"
    return
  fi
  d_aod 0
  d_arm "$D_UP"
  if ! FIRST=$first d_offer_open d-offer-heart "$what"; then
    d_offer_not K-rest-offer-heart d-offer-heart
  else
    x="${D_OFFER%% *}"
    held=0; d_line 'self-dim-on' && held=1
    d_mark
    d_arm "$D_DOWN" # MettleUp must not dim itself under the box
    sleep 5
    d_arm "$D_UP"
    dimmed=0; d_line 'self-dim-enter' && dimmed=1 # read before the answer: after it, the usual dimming is right again
    if ! d_box_answer d-offer-heart-box "$D_YES"; then
      result K-rest-offer-heart INFO "not decided: the button opened the box of $E_BOX, and the box did not close after \"Allow\" (picture d-offer-heart-box)"
    else
      t0=$SECONDS
      back=0; d_offer_after d-offer-heart-allowed "$what" && back=1
      h="$(d_vital d-offer-heart-allowed bpm)"
      if [ "$dimmed" = "1" ]; then
        result K-rest-offer-heart FAIL "MettleUp dimmed itself under the watch's own box"
      elif [ "$back" = "0" ]; then
        d_offer_lost K-rest-offer-heart '"Allow"'
      elif ! d_near "$x" "$(d_x "$want")"; then
        result K-rest-offer-heart FAIL "the button stands at x $x, want $(d_x "$want")"
      elif ! words "$F/d-offer-heart-allowed.xml" | grep -c '15s' >/dev/null; then
        if [ $((SECONDS - t0)) -lt 12 ]; then result K-rest-offer-heart FAIL "right after \"Allow\" the rest came back dim"
        else result K-rest-offer-heart INFO "not decided: the rest was read late after \"Allow\", and dim"; fi
      elif [ -z "$h" ]; then
        result K-rest-offer-heart FAIL "$thing was allowed in the rest, and nothing shows over \"bpm\" (words: $(words "$F/d-offer-heart-allowed.xml"))"
      elif [ "$held" = "0" ]; then
        result K-rest-offer-heart INFO "the button, the box, \"Allow\" and the heart line work; MettleUp did not hold the screen, so \"no dimming under the box\" was not tested ($thing)"
      else
        result K-rest-offer-heart PASS "$thing, the arm down while the box was open: no dimming under it. \"Turn on\" at x $x, \"Allow\": the heart line shows (\"${h#*$'\t'}\"), bright; next button: \"$(d_offer_at d-offer-heart-allowed 'turn on steps')\"; workout service up: $(adb shell dumpsys activity services $PKG 2>/dev/null | grep -c 'WorkoutService')"
      fi
    fi
  fi
  d_perm revoke || true
  [ "$first" = "0" ] || d_heart_perm revoke
  if ! FIRST=$first D_OFFER_ENDS=75 d_offer_open d-offer-end "$what"; then
    result K-rest-offer-end INFO "not decided: step $D_OFFER_STEP, screen $D_IS"
  elif ! d_wait 90 d_rest_gone; then
    result K-rest-offer-end INFO "not decided: the rest did not end"
  else
    sleep 2
    shot d-offer-end-box
    if ! e_box; then
      d_look d-offer-end-box
      case "$D_IS" in
        "?") result K-rest-offer-end INFO "not decided: no box in front after the end of the rest, and the screen could not be read" ;;
        *) result K-rest-offer-end FAIL "the rest ended, and the box went away without an answer (screen: $D_IS)" ;;
      esac
    elif ! d_box_answer d-offer-end-box "^don.*t allow$"; then
      result K-rest-offer-end INFO "the box stayed over the end of the rest; not decided: it did not close after \"Don't allow\""
    else
      d_until 15 d-offer-end-after set other || true
      d_pic d-offer-end-after
      case "$D_IS" in
        logged|rest) result K-rest-offer-end FAIL "the answer to the box pressed Done under it: a set was logged (screen: $D_IS)" ;;
        set) result K-rest-offer-end PASS "$thing: the rest ended under the open box and the box stayed; after \"Don't allow\" the set shows, and nothing was logged" ;;
        *) result K-rest-offer-end INFO "the box stayed over the end of the rest; the screen after \"Don't allow\" could not be read (picture d-offer-end-after)" ;;
      esac
    fi
  fi
  d_heart_perm grant
  d_perm grant || true
  d_aod 1
}
# The three moments of an open box in a rest that the four checks above do not reach (proof check of 30 Dec 2026):
# K-rest-offer-new (a new workout closes it), -again (MettleUp opened again closes it), -twice, -twice-no (two quick taps on
# the answer), -finish (Finish on the phone while it is open). They use "Turn on steps".
d_offer_late() { # name json: a rest with the button; the phone's item goes out 10 s late, so it comes while the box is open:
  # an item sent then would itself bring MettleUp to the front. @NOW@ = the watch's clock. 0 = the box was there first
  local i
  D_LATE=""
  if ! D_OFFER_ONLY=1 d_offer_open "$1" 'turn on steps'; then D_LATE="the button was not seen"; return 1; fi
  touch_wake
  d_mark
  d_item_file "${2//@NOW@/$(($(watch_now) * 1000))},\"delayMs\":10000"
  adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/d-item.json)\"" >/dev/null 2>&1 || true
  sleep 1.5 # the button takes a tap one second after it first shows
  for i in 1 2; do adb shell input tap $D_OFFER; d_wait 3 e_box && break; done
  if ! e_box; then D_LATE="the tap opened no box in time"; return 1; fi
  if d_line "diag .* qa-workout seq $DSEQ"; then D_LATE="the item came before the box"; return 1; fi
  if ! d_wait 20 d_line "diag .* qa-workout seq $DSEQ"; then D_LATE="the item did not come"; return 1; fi
  return 0
}
d_box_reopen() { # HOME while the box is open, then MettleUp in the normal way. 0 = the watch showed both
  # Not e_reopen: MettleUp's own "stop" line came already when the box covered it (run 52745205135).
  adb shell input keyevent KEYCODE_HOME || true
  d_wait 12 e_away || return 1
  if e_box; then return 1; fi
  sleep 2
  d_mark
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  d_wait 12 d_line 'diag .* resume '
}
d_offer_back() { # name: the next rest, with the answers that are saved on the watch now. 0 = the button is there again
  KEEP_UI=1 D_OFFER_ONLY=1 d_offer_open "$1" 'turn on steps'
}
d_offer_unsaved() { # check pictures what: the box closed with no answer: nothing is saved, and the next rest has the button
  local k
  k="$(d_key)"
  if [ "$k" = "1" ]; then result "$1" FAIL "$3 closed the box, and it is saved as an answer"
  elif [ "$k" != "0" ]; then result "$1" INFO "not decided: $3 closed the box; the saved answer could not be read"
  elif d_offer_back "$2-next"; then result "$1" PASS "$3 closed the box in a rest, nothing is saved as an answer, and the next rest has \"Turn on\" again (at $D_OFFER)"
  else d_offer_not "$1" "$2-next"; fi
}
d_offer_twice() { # check pictures answer(words) said granted(true|false): two quick taps on an answer of the box
  local i j xy y gap a b k
  for i in 1 2; do
    d_perm revoke || true
    if ! d_offer_open "$2" 'turn on steps'; then result "$1" INFO "not decided: step $D_OFFER_STEP, screen $D_IS"; return; fi
    xy=""
    for j in 1 2 3 4; do # on a small watch "Don't allow" stands below the edge: scroll the box, as a finger does
      d_look "$2-box"
      xy="$(d_offer_at "$2-box" "$3")"; y="${xy#* }"
      [ -n "$xy" ] && [ "$y" -lt $((WH * 94 / 100)) ] && break
      xy=""
      adb shell input swipe $((WW/2)) $((WH*70/100)) $((WW/2)) $((WH*35/100)) 300 || true
      sleep 1
    done
    if [ -z "$xy" ]; then result "$1" INFO "not decided: $4 was not read in the box (picture $2-box)"; return; fi
    d_mark
    adb shell "input tap $xy & sleep 0.2; input tap $xy; wait; log -p i -t ForgeUat twice-end-" >/dev/null 2>&1 || true
    sleep 2 # a second box, or a set that was logged, would stand there now
    if e_box; then
      if d_perm_is "$5" && [ "$(d_key)" = "1" ]; then result "$1" FAIL "two quick taps on $4: it is answered, and a box is open again"; return; fi
      log "$1: the box is still open after two taps at $xy"; d_box_answer "$2-box" "$3" || true
      continue
    fi
    d_until 10 "$2-after" rest logged set || true
    d_pic "$2-after"
    D_COPY="$(d_log)"
    a="$(d_ms 'diag .* (resume|focus) ')"; b="$(d_ms 'twice-end-')"; gap=$((b - a)); k="$(d_rest)"
    log "$1: two taps at $xy, MettleUp in front at $a, taps over at $b, screen $D_IS, rest runs $k"
    if [ "$a" = "0" ] || [ "$b" = "0" ]; then continue; fi
    if [ "$D_IS" = "logged" ] || [ "$k" = "0" ]; then
      # Later than half a second it is a new tap of its own, and then the page under it may take it.
      if [ "$gap" -le 500 ]; then result "$1" FAIL "the second of two quick taps on $4 reached the page under the box ($gap ms after it came): screen $D_IS, rest runs: $k"; return; fi
      continue
    fi
    if [ "$gap" -gt 900 ] || [ "$D_IS" != "rest" ] || [ "$k" != "1" ]; then continue; fi
    if [ "$(d_key)" != "1" ] || ! d_perm_is "$5"; then continue; fi
    result "$1" PASS "two quick taps on $4 at $xy (over $gap ms after MettleUp was in front again): one answer, no second box, the rest goes on, no set logged"
    return
  done
  result "$1" INFO "not decided in 2 tries: screen $D_IS, rest runs ${k:-?}, taps over ${gap:-?} ms after MettleUp was in front"
}
d_offer_quick() { # K-rest-offer-quick: "Allow", then tap after tap on the orange line of the page under the box, until about
  # half a second after MettleUp is in front again. None of them may end the rest. [d_offer_twice] sends one second tap, and
  # Android itself drops that one while the box closes (30 Dec 2026); here some taps come after Android lets them through.
  local i j n=9 xy a b k all lost got late best=""
  for i in 1 2 3 4 5 6; do
    d_perm revoke || true
    if ! d_offer_open d-offer-quick 'turn on steps'; then [ -n "$best" ] && break; result K-rest-offer-quick INFO "not decided: step $D_OFFER_STEP, screen $D_IS"; return; fi
    d_look d-offer-quick-box
    xy="$(d_offer_at d-offer-quick-box "$D_YES")"
    if [ -z "$xy" ]; then log "K-rest-offer-quick: no Allow in the box"; continue; fi
    d_mark
    adb shell "input tap $xy; for i in \$(seq 1 $n); do log -p i -t ForgeUat quick-tap-; input tap $(d_x 228) $(d_x 275); done; log -p i -t ForgeUat quick-end-" >/dev/null 2>&1 || true
    sleep 2
    D_COPY="$(d_log)"
    a="$(d_ms 'diag .* resume ')"; b="$(d_ms 'quick-end-')"; k="$(d_rest)"
    # Android's own word for each tap that it did not hand on (lost). A tap reached MettleUp for sure (got) when it began after
    # MettleUp came in front and after the last tap that Android dropped.
    lost="$(adb logcat -d -v epoch -s ForgeWear:V ForgeUat:V InputDispatcher:V 2>/dev/null | tr -d '\r' \
      | awk -v m="d-mark-$D_MARK-" 'index($0, m) { on = 1 } index($0, "quick-end-") { on = 0 } !on { next }
        index($0, "quick-tap-") { g++ } / resume screen=/ { g = 0 } /Dropping untrusted touch event|No new touched window/ { n++; g = 0 }
        END { print n + 0, g + 0 }')"
    got="${lost#* }"; lost="${lost% *}"
    all="$(grep -c 'quick-tap-' <<< "$D_COPY")" || true
    late=$((b - a))
    log "K-rest-offer-quick: $all taps, $lost dropped by Android, $got reached MettleUp, the last one over $late ms after MettleUp came, rest runs $k"
    if [ "$a" = "0" ] || [ "$b" = "0" ] || e_box || ! d_perm_is true; then continue; fi
    if [ "$k" = "0" ]; then # a tap after half a second is a new tap of its own, and it may end the rest
      if [ "$late" -le 500 ]; then
        d_pic d-offer-quick-after
        result K-rest-offer-quick FAIL "a quick tap after \"Allow\" ended the rest ($late ms after MettleUp came in front, $all taps, $lost dropped by Android)"
        return
      fi
      n=$((n - 1)); continue
    fi
    if [ "$k" != "1" ]; then continue; fi
    if [ "$late" -lt 400 ]; then n=$((n + 2)); continue; fi
    d_until 10 d-offer-quick-after rest logged set || true
    d_pic d-offer-quick-after
    if [ "$D_IS" != "rest" ]; then result K-rest-offer-quick INFO "not decided: the rest runs, but the screen shows $D_IS"; return; fi
    for j in 1 2 3; do d_tap 228 275; d_wait 5 d_rest_gone && break; done # the same place must take a tap that comes later
    if [ "$(d_rest)" != "0" ]; then result K-rest-offer-quick INFO "not decided: later taps on the line did not end the rest, so the place was wrong"; return; fi
    best="$all taps on the orange line right after \"Allow\", the last one over $late ms after MettleUp came in front: none ended the rest. Android dropped $lost of them; $got reached MettleUp and did nothing. A later tap at the same place ended the rest"
    [ "$got" -gt 0 ] && break
    n=$((n + 2)) # Android dropped them all: a little longer, so that MettleUp's own half second is tried too
  done
  if [ -n "$best" ]; then result K-rest-offer-quick PASS "$best"; return; fi
  result K-rest-offer-quick INFO "not decided in 6 tries: ${all:-?} taps, the last one over ${late:-?} ms after MettleUp came in front, rest runs ${k:-?}"
}
d_rest_offer_more() {
  local c b
  if [ "$D_CAN" != "yes" ] || ! d_perm revoke; then
    for c in new again twice twice-no quick finish; do result "K-rest-offer-$c" INFO "not decided: this image counts steps: ${D_CAN:-?}; or the watch did not take the permission away"; done
    return
  fi
  d_aod 1
  d_arm "$D_UP"
  # A new workout begins on the phone while the box is open.
  if ! d_offer_late d-offer-new "$D_SET,\"active\":true,\"workoutStart\":@NOW@,\"openOnWatch\":true"; then
    result K-rest-offer-new INFO "not decided: $D_LATE"
  else
    d_until 15 d-offer-new-set set rest logged || true
    d_pic d-offer-new-set
    if e_box; then result K-rest-offer-new FAIL "a new workout began, and the box still stands over it (picture d-offer-new-set)"
    # The rest of [load] names no workout of its own, so it may go on: its page or the first set, both without the box.
    elif [ "$D_IS" != "set" ] && [ "$D_IS" != "rest" ]; then result K-rest-offer-new INFO "not decided: no page of the workout was read after the box (screen: $D_IS)"
    else d_offer_unsaved K-rest-offer-new d-offer-new "a new workout"; fi
  fi
  # They leave to the watch face and open MettleUp again.
  if ! d_offer_open d-offer-again 'turn on steps'; then
    result K-rest-offer-again INFO "not decided: step $D_OFFER_STEP, screen $D_IS"
  elif ! d_box_reopen; then
    result K-rest-offer-again INFO "not decided: the watch's log does not show that MettleUp was left and came back"
  else
    d_until 15 d-offer-again-rest rest set logged || true
    d_pic d-offer-again-rest
    if e_box; then result K-rest-offer-again FAIL "MettleUp was opened again, and the box still stands over it"
    elif [ "$D_IS" != "rest" ]; then result K-rest-offer-again INFO "not decided: the rest was not read after the new opening (screen: $D_IS)"
    else d_offer_unsaved K-rest-offer-again d-offer-again "a new opening from the watch face"; fi
  fi
  d_offer_twice K-rest-offer-twice d-offer-twice "$D_YES" '"Allow"' true
  d_offer_twice K-rest-offer-twice-no d-offer-twice-no "^don.*t allow$" "\"Don't allow\"" false
  d_offer_quick
  # Finish on the phone while the box is open: the box waits for its answer, then the page with no workout shows, bright.
  d_perm revoke || true
  if ! d_offer_late d-offer-finish "$E_CLOSE"; then
    result K-rest-offer-finish INFO "not decided: $D_LATE"
  else
    sleep 3
    shot d-offer-finish-box
    if ! e_box; then result K-rest-offer-finish FAIL "Finish on the phone took the open box away without an answer"
    elif ! d_box_answer d-offer-finish-box "^don.*t allow$"; then
      result K-rest-offer-finish INFO "the box stayed after Finish; not decided: it did not close after \"Don't allow\""
    else
      d_until 20 d-offer-finish-after calm set rest logged || true
      d_pic d-offer-finish-after
      b="$(e_sbrt)"
      case "$D_IS" in
        calm)
          if [ "$b" = "0.01" ]; then result K-rest-offer-finish FAIL "after the answer the page with no workout is at the lowest brightness"
          else result K-rest-offer-finish PASS "Finish on the phone under the open box: the box stayed; after \"Don't allow\" the page with no workout shows (brightness asked for: $b)"; fi ;;
        "?") result K-rest-offer-finish INFO "the box stayed after Finish; the page after the answer could not be read (picture d-offer-finish-after)" ;;
        *) result K-rest-offer-finish FAIL "the workout ended under the box, and after the answer a page of the workout shows (screen: $D_IS)" ;;
      esac
    fi
  fi
  d_heart_perm grant
  d_perm grant || true
}
d_gone() { # K-steps-gone: the permission is taken away in a workout
  local m q h
  if [ "$D_CAN" = "no" ]; then
    result K-steps-gone INFO "this image cannot count steps"
    return
  fi
  d_perm grant || true
  d_mark
  rest_set; ENDS_IN=300; load d-gone
  for m in 1 2 3; do
    d_until 10 d-gone-before rest || true
    h="$(d_vital d-gone-before bpm)"
    [ -n "$h" ] && break
  done
  if [ -z "$h" ] || ! d_near "${h%% *}" "$(d_x 152)"; then
    result K-steps-gone INFO "not decided: before the change the heart rate was not seen on the left (\"$h\")"
    return
  fi
  if ! d_perm revoke; then
    result K-steps-gone INFO "not decided: the watch did not take the permission away"
    return
  fi
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  d_middle d-gone 25; m=$?
  d_pic d-gone
  q="$(d_after_workout d-gone-over)"
  shot d-gone-over
  if [ "$q" = "question" ]; then
    result K-steps-gone FAIL "steps were allowed once and then taken away, and the question came after the workout (saved answer: $(d_key))"
  elif [ "$m" = "1" ]; then
    result K-steps-gone FAIL "the permission is gone and MettleUp was opened again, but the heart rate stays at ${D_HEART%%$'\t'*} (want x $(d_x 228))"
  elif [ "$m" = "0" ] && [ "$q" = "none" ] && [ "$D_ASKED" = "1" ]; then
    result K-steps-gone PASS "permission taken away in a workout: after opening the app again the heart rate is in the middle, and no question 10 s after the workout"
  else
    result K-steps-gone INFO "not decided: heart in the middle=$([ "$m" = 0 ] && echo yes || echo "not read"), question after the workout: $q (this run saw the question before: $D_ASKED)"
  fi
}

d_link() { # K-steps-link: the phone's link opened the app and no workout comes: the question waits 15 s
  local looks="" t0 n is s e t early=0 first=0 bad=0
  if [ "$D_CAN" = "no" ]; then
    result K-steps-link INFO "this image cannot count steps"
    return
  fi
  if ! d_perm revoke; then
    result K-steps-link INFO "not decided: the watch did not take the permission away"
    return
  fi
  t0=$SECONDS
  d_calm -a android.intent.action.VIEW -d mettleup-watch://workout
  while [ $((SECONDS - t0)) -lt 40 ]; do
    d_look d-link
    looks="$looks $D_LOOK:$D_IS"
    [ "$D_IS" = "question" ] && break
  done
  d_pic d-link
  D_COPY="$(d_log)"
  t="$(d_ms 'diag .* create')" # the app notes the link right after this line
  for n in $looks; do
    is="${n#*:}"; n="${n%%:*}"
    s="$(d_ms "look-$n-start-")"; e="$(d_ms "look-$n-end-")"
    if [ "$t" = "0" ] || [ "$s" = "0" ] || [ "$e" = "0" ]; then continue; fi
    s=$((s - t)); e=$((e - t))
    [ "$is" = "calm" ] && [ "$s" -ge 7000 ] && early=$s  # the normal wait is 3 s
    if [ "$is" = "question" ]; then
      first=$e
      [ "$e" -lt 14500 ] && bad=$e
    fi
  done
  [ "$first" -gt 0 ] && D_ASKED=1
  if [ "$bad" -gt 0 ]; then
    result K-steps-link FAIL "the phone's link opened the app, and the question was there after $bad ms already (it has to wait 15 s for the workout)"
  elif [ "$first" -gt 0 ] && [ "$early" -gt 0 ]; then
    result K-steps-link PASS "opened by the phone's link: no question at $early ms (a normal start asks after 3 s), the question was read at $first ms"
  elif [ "$first" -gt 0 ]; then
    result K-steps-link INFO "the question was read at $first ms, but no read between 7 and 15 s: it came too late to judge the wait"
  elif d_line 'steps: not available'; then
    result K-steps-link INFO "this image cannot count steps"
  elif [ "$D_ASKED" = "1" ] && [ "$t" != "0" ] && [ "$D_IS" = "calm" ] && [ "$early" -ge 25000 ]; then
    result K-steps-link FAIL "the phone's link opened the app, no workout came, and there was still no question $early ms after the start (the question showed at a normal start)"
  else
    result K-steps-link INFO "not decided: no question seen, last read at $early ms (screen: $D_IS)"
  fi
}

d_front_face() { # K-front-no-alerts (R-1171): what is in front 3 minutes after the arm goes down, with no permission at all?
  # Only a measurement, never red. The "Workout in progress" sign needs the alerts permission; without that sign Wear OS 5
  # may put the watch face over MettleUp. The same with every permission is part of watch_keep_screen_uat.sh.
  local p front
  for p in POST_NOTIFICATIONS BODY_SENSORS health.READ_HEART_RATE; do
    adb shell pm revoke $PKG android.permission.$p >/dev/null 2>&1 || true
  done
  d_aod 1
  d_mark
  rest_set; ENDS_IN=0; ASKED_STEPS=1 load d-front
  if ! d_until 20 d-front-before set rest || ! d_front; then
    d_pic d-front-before
    result K-front-no-alerts INFO "not decided: the set was not on screen before the arm went down ($D_IS)"
  else
    d_pic d-front-before
    adb shell input keyevent KEYCODE_SLEEP
    sleep 180
    front="$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 mCurrentFocus | grep -oE '[a-zA-Z0-9_.]+/[a-zA-Z0-9_.]+' | head -1)"
    shot d-front-after
    if [ "${front%%/*}" = "$PKG" ]; then
      result K-front-no-alerts INFO "no permission, Always-on on, arm down for 3 minutes: MettleUp is in front"
    else
      result K-front-no-alerts INFO "no permission, Always-on on, arm down for 3 minutes: in front is ${front:-nothing that can be read}, not MettleUp"
    fi
    adb shell input keyevent KEYCODE_WAKEUP
  fi
  for p in POST_NOTIFICATIONS BODY_SENSORS health.READ_HEART_RATE; do
    adb shell pm grant $PKG android.permission.$p >/dev/null 2>&1 || true
  done
}

d_tap_safe() { # K-steps-tap: a workout comes while the question is up, and a tap falls at once where Done is
  local i t a b after why="" x y start key
  if [ "$D_ASKED" = "0" ]; then
    result K-steps-tap INFO "not decided: this run never saw the question (this image counts steps: $D_CAN)"
    return
  fi
  x="$(d_x 228)"; y="$(d_x 368)" # the middle of Done
  for i in 1 2; do
    if [ "$D_IS" != "question" ]; then
      d_perm revoke || true
      d_calm
      if ! d_until 25 d-tap-before question; then why="the question was not on screen ($D_IS)"; continue; fi
    fi
    d_mark
    start="$(($(watch_now) * 1000))"
    d_item_file "$D_SET,\"active\":true,\"workoutStart\":$start,\"openOnWatch\":true"
    # On the watch itself: the tap goes out as soon as the new workout stands in the app's saved state.
    adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/d-item.json)\" >/dev/null 2>&1 & i=0; until grep -q 'name=\"workoutSeq\" value=\"$DSEQ\"' $DATA/shared_prefs/forgeai_watch.xml 2>/dev/null || [ \$i -ge 500 ]; do i=\$((i + 1)); sleep 0.01; done; log -p i -t ForgeUat tap-start-; input tap $x $y; log -p i -t ForgeUat tap-end-" >/dev/null 2>&1 || true
    d_until 10 d-tap-after set logged rest || true
    after="$D_IS"
    d_pic d-tap-after
    D_COPY="$(d_log)"
    t="$(d_ms "diag .* qa-workout seq $DSEQ")"; a="$(d_ms 'tap-start-')"; b="$(d_ms 'tap-end-')"
    if [ "$t" = "0" ] || [ "$a" = "0" ] || [ "$b" = "0" ]; then why="the item or the tap did not reach the watch"; D_IS="?"; continue; fi
    why="the tap ended $((b - t)) ms after the workout came (it has to be 0 to 500)"
    if [ "$b" -lt "$t" ] || [ $((b - t)) -gt 500 ]; then D_IS="?"; continue; fi
    if [ "$after" = "logged" ] || [ "$after" = "rest" ]; then
      result K-steps-tap FAIL "a tap at $x,$y, $((b - t)) ms after the workout took the place of the question, pressed Done: a set was logged (picture d-tap-after)"
      return
    fi
    if [ "$after" != "set" ]; then why="the set screen could not be read after the tap ($after)"; D_IS="?"; continue; fi
    # The tap proves something only when the question was gone already: a tap on its "Not now" saves the answer.
    key="$(d_key)"
    if [ "$key" = "1" ]; then why="the tap hit the old question (its answer \"askedSteps\" is saved)"; D_IS="?"; continue; fi
    if [ "$key" != "0" ]; then why="the watch did not say whether the tap hit the old question"; D_IS="?"; continue; fi
    # The same tap now, long after the 500 ms: it has to press Done, or this check tapped beside it.
    adb shell input tap "$x" "$y"
    if d_until 8 d-tap-control logged rest; then
      result K-steps-tap PASS "a tap where Done is, $((b - t)) ms after the workout took the place of the question, logged nothing; the same tap later pressed Done"
    else
      result K-steps-tap INFO "nothing was logged by the first tap ($((b - t)) ms), but the later tap did not press Done either ($D_IS): the check may tap beside it"
    fi
    return
  done
  result K-steps-tap INFO "not decided: $why"
}

d_dim_run() { # steps(0|1): wakes the dim rest screen with a touch, then sends the same item every 2 s until it dims again
  # With 1 each item has 10 steps more, with 0 the items have no steps. Sets D_DIM (ms from the touch until the screen
  # dimmed, 0 = never in 20 s) and D_DIM_N (items that the app took in that time). 1 = the touch did not wake the screen.
  local end next from steps=6420 extra=""
  D_DIM=0; D_DIM_N=0
  d_mark
  touch_wake
  d_wait 5 d_line 'diag .* self-dim-exit touch' || return 1
  end=$((SECONDS + 20))
  while [ "$SECONDS" -lt "$end" ]; do
    next=$((SECONDS + 2))
    if [ "$1" = "1" ]; then
      steps=$((steps + 10))
      extra=",\"steps\":$steps"
    fi
    d_item_file "$D_SET$extra"
    adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/d-item.json)\"" >/dev/null 2>&1 || true
    while :; do
      d_line 'diag .* self-dim-enter' && break 2
      [ "$SECONDS" -ge "$next" ] && break
      sleep 0.3
    done
  done
  D_COPY="$(d_log)"
  from="$(d_ms 'diag .* self-dim-exit touch')"
  end="$(d_ms 'diag .* self-dim-enter')"
  if [ "$end" -gt 0 ]; then D_DIM=$((end - from)); fi
  D_DIM_N="$(awk '/self-dim-enter/ { exit } /diag .* qa-workout seq/ { n++ } END { print n + 0 }' <<< "$D_COPY")"
  return 0
}
d_dim_near() { [ "$1" -gt 0 ] && [ "$2" -gt 0 ] && [ $(($1 - $2)) -le 2000 ]; } # $1 at most 2 s later than $2. Earlier is no fault: then only the time without new steps was slow
d_dim_judge() { # the two times of d_steps_dim, and what they say
  local without with s
  if ! d_item "$D_SET"; then
    result K-steps-dim INFO "not decided: the item did not reach the app"
    return
  fi
  if ! d_wait 20 d_line 'diag .* self-dim-enter'; then
    result K-steps-dim INFO "not decided: the app did not dim its screen in 20 s"
    return
  fi
  # Without new steps: the same items, so only the number is different in the second time.
  if ! d_dim_run 0 || [ "$D_DIM" = "0" ] || [ "$D_DIM_N" -lt 3 ]; then
    result K-steps-dim INFO "not decided: without new steps the screen dimmed $D_DIM ms after a touch (0 = not seen), with $D_DIM_N items"
    return
  fi
  without=$D_DIM
  if ! d_dim_run 1; then
    result K-steps-dim INFO "not decided: a touch did not wake the dim screen before the new steps"
    return
  fi
  with=$D_DIM
  if ! d_dim_near "$with" "$without"; then # one more time: a slow cloud watch is no fault of the app
    log "K-steps-dim: first try $with ms with new steps (0 = never in 20 s), $without ms without"
    # Still bright: a touch would wake nothing. The items have stopped, so the screen has to dim now.
    if [ "$with" = "0" ] && ! d_wait 14 d_line 'diag .* self-dim-enter'; then
      result K-steps-dim FAIL "with new steps every 2 s the screen did not dim in 20 s, and not in 14 s after the newest one; without new steps it dimmed after $without ms"
      return
    fi
    if ! d_dim_run 1; then
      result K-steps-dim INFO "not decided: with new steps $with ms (0 = never in 20 s), without $without ms, and the touch for the second try did not wake the screen"
      return
    fi
    with=$D_DIM
    if ! d_dim_near "$with" "$without"; then
      result K-steps-dim FAIL "with new steps every 2 s the screen dimmed after $with ms (0 = never in 20 s), at the second try too; without new steps after $without ms. With new steps it may be at most 2 s later"
      return
    fi
  fi
  d_look d-steps-dim
  s="$(d_number d-steps-dim)"
  d_pic d-steps-dim
  if [ "$D_DIM_N" -ge 3 ] && grep -qE '^[0-9]+$' <<< "$s" && [ "$s" -gt 6430 ]; then
    result K-steps-dim PASS "the screen dimmed $with ms after a touch with new steps every 2 s ($D_DIM_N times, now $s), and $without ms without new steps"
  else
    result K-steps-dim INFO "not decided: dimmed after $with ms with and $without ms without new steps, but the new number was not seen on the screen (\"$s\", $D_DIM_N items)"
  fi
}
d_steps_dim() { # K-steps-dim, scenario "Only the steps change": new steps do not keep the screen bright. 60 to 90 s
  local t0=$SECONDS
  # The watch's own steps would come in between: no permission, so only the made-up count changes.
  if ! d_perm revoke; then
    result K-steps-dim INFO "not decided: the watch did not take the permission away"
    return
  fi
  d_aod 0 # only then the app dims the screen itself
  d_arm "$D_UP"
  adb shell settings put system screen_off_timeout 12000 || true # how long the app waits before it dims (SelfDim.timeoutMs)
  d_mark
  rest_set; ENDS_IN=600; load d-steps-dim
  d_dim_judge
  adb shell settings put system screen_off_timeout 1800000 || true
  d_aod 1
  log "K-steps-dim took $((SECONDS - t0)) s"
}

d_sum() { # the last word on parts D and E: how many of each, and the name of each check that is not PASS (INFO is not red)
  awk '/^(PASS|INFO|FAIL) / { n[$1]++; sub(/:$/, "", $2); if ($1 != "PASS") rest = rest (rest ? ", " : "") $2 " (" $1 ")" }
    END { printf "Parts D and E: %d PASS, %d INFO, %d FAIL\n", n["PASS"], n["INFO"], n["FAIL"]; print "Not PASS: " (rest ? rest : "none") }' "$RES"
}

# ---------------- Part E (R-1171): the first workout on a watch where MettleUp was never opened ----------------
# Plan: openspec watch-questions-wait, tasks 1.1 and 1.2. Each check starts from a new install: no permission, and nothing
# saved as answered. A FAIL needs proof that the app is wrong; a look that is missing or could not be read is INFO.
E_IS="?"      # what the newest look shows: hr | alerts | alarms | saved, or a word of d_is
E_NO=""       # the "1 of 3" of a question page, "" = no number
E_BOX=""      # the package that shows the watch's own Allow box
E_CLOSE='"title":"","active":false,"saved":true' # the phone's item after Finish
e_bright() { # the watch as the looks need it: lit, arm up, Always-on on
  d_aod 1
  adb shell svc power stayon true || true
  adb shell settings put system screen_off_timeout 1800000 || true
  adb shell input keyevent KEYCODE_WAKEUP || true
  d_arm "$D_UP"
}
e_fresh() { # MettleUp as on the day of its install: no permission, nothing saved. 1 = the watch did not do it
  adb shell am force-stop $PKG || true
  adb uninstall $PKG >/dev/null 2>&1 || true
  if [ "$(adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -cx "package:$PKG")" != "0" ]; then
    log "new install: the old app is still there"
    return 1
  fi
  adb install "$APK" >/dev/null 2>&1 || { log "new install: the app did not install"; return 1; }
  if [ "$SDK" -ge 34 ]; then adb shell appops set $PKG SCHEDULE_EXACT_ALARM deny || true; fi
  OWNER=$(adb shell stat -c %u:%g $DATA | tr -d '\r')
  CTX=$(adb shell ls -Zd $DATA | awk '{print $1}' | tr -d '\r')
  if [ -z "$OWNER" ] || [ -z "$CTX" ]; then log "new install: no data folder"; return 1; fi
  adb shell "mkdir -p $DATA/shared_prefs && chown $OWNER $DATA/shared_prefs && chmod 771 $DATA/shared_prefs && chcon $CTX $DATA/shared_prefs"
}
e_look() { # name: d_look, and which question it is
  local w
  d_look "$1"
  w="$(words "$F/$1.xml")"
  E_NO=""
  case "$w" in
    *"Shows how hard your heart works"*) E_IS=hr ;;
    *"Your watch buzzes when rest is over"*) E_IS=alerts ;;
    *"Turn on Alarms"*) E_IS=alarms ;;
    *"Workout saved"*) E_IS=saved ;;
    *) E_IS="$D_IS" ;;
  esac
  case "$E_IS" in hr|alerts|alarms) E_NO="$(tr '|' '\n' <<< "$w" | grep -m1 -xE '[0-9] of [0-9]')" || true ;; esac
}
e_until() { # seconds name what...: looks until the screen is one of these
  local end=$((SECONDS + $1)) name="$2" w
  shift 2
  while :; do
    e_look "$name"
    for w in "$@"; do [ "$E_IS" = "$w" ] && return 0; done
    [ "$SECONDS" -ge "$end" ] && return 1
  done
}
e_looks() { # name count: E_READ looks could be read, E_SETS of them show a set, E_BAD = a question that showed
  local i
  E_READ=0; E_SETS=0; E_BAD=""
  for i in $(seq 1 "$2"); do
    e_look "$1"
    [ "$E_IS" = "?" ] && continue
    E_READ=$((E_READ + 1))
    case "$E_IS" in
      set) E_SETS=$((E_SETS + 1)) ;;
      hr|alerts|alarms|question) E_BAD="${E_BAD:-$E_IS${E_NO:+, \"$E_NO\"}}" ;;
    esac
  done
}
e_pic() { shot "$1"; state "$1"; log "picture $1 ($E_IS${E_NO:+, $E_NO})"; } # after e_look of the same name
e_box() { # 0 = the watch's own Allow box is in front; its package goes into E_BOX
  local w
  w="$(adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep mCurrentFocus | grep GrantPermissionsActivity)" || true
  [ -n "$w" ] || return 1
  E_BOX="$(grep -oE '[a-zA-Z0-9_.]+/' <<< "$w" | head -1)"
  E_BOX="${E_BOX%/}"
}
e_card() { # id: 1 = this notification of the app is posted, 0 = it is not, ? = no answer (notif_up of watch_keep_screen_uat.sh)
  local n i
  for i in 1 2 3 4; do
    n="$(adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r')"
    if grep -Eq "NotificationRecord.*pkg=$PKG.*id=$1( |$)" <<< "$n"; then echo 1; return; fi
    if grep -q "Current Notification Manager state" <<< "$n" && grep -q "Ranking Config:" <<< "$n"; then echo 0; return; fi
    sleep 1
  done
  echo "?"
}
e_front() { # the app and screen in front, "" = the watch did not say
  adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep mCurrentFocus | grep -oE '[a-zA-Z0-9_.]+/[a-zA-Z0-9_.]+' | head -1
}
e_wake() { adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -oE 'mWakefulness=[A-Za-z]+' | head -1 | cut -d= -f2; }
e_sbrt() { # the brightness that MettleUp's window asks for: a number, none (the watch decides) or ? (no window read)
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | awk -v p="$PKG/" '
    /Window #/ { on = index($0, p) > 0; if (on) seen = 1 }
    on && match($0, /sbrt=[0-9.]+/) { v = substr($0, RSTART + 5, RLENGTH - 5) }
    END { print (v != "" ? v : (seen ? "none" : "?")) }'
}
e_key() { # key: 1 = saved as true on the watch, 0 = it is not, ? = no answer
  local x
  x="$(adb shell "cat $DATA/shared_prefs/forgeai_watch_ui.xml 2>/dev/null; echo; echo e-end" 2>/dev/null | tr -d '\r')"
  if grep -q "name=\"$1\" value=\"true\"" <<< "$x"; then echo 1
  elif grep -q 'e-end' <<< "$x"; then echo 0
  else echo "?"; fi
}
e_new_set() { d_item "$D_SET,\"active\":true,\"workoutStart\":$(($(watch_now) * 1000)),\"openOnWatch\":true"; } # a new workout

e_closing() { # name seconds [picture]: Finish on the phone, then looks until a question shows. 1 = the item did not come
  # E_GOT = the question ("" = none), E_GOTNO = its number, E_SAVED = 1 when "Workout saved" was read, E_LAST = the last
  # screen, E_END = the end of the last look, in ms after the item (0 = the watch's log gave no time)
  local end a b
  E_GOT=""; E_GOTNO=""; E_SAVED=0; E_LAST="?"; E_END=0
  d_mark
  d_item "$E_CLOSE" || return 1
  end=$((SECONDS + $2))
  [ -z "${3:-}" ] || shot "$3" & # beside the first look: "Workout saved" stands 4 seconds
  while :; do
    e_look "$1"
    [ "$E_IS" = "?" ] || E_LAST="$E_IS"
    case "$E_IS" in
      saved) E_SAVED=1 ;;
      hr|alerts|alarms) E_GOT="$E_IS"; E_GOTNO="$E_NO"; break ;;
    esac
    [ "$SECONDS" -ge "$end" ] && break
  done
  wait
  D_COPY="$(d_log)"
  a="$(d_ms "diag .* qa-workout seq $DSEQ")"; b="$(d_ms "look-$D_LOOK-end-")"
  if [ "$a" != "0" ] && [ "$b" != "0" ]; then E_END=$((b - a)); fi
}
e_early() { [ -n "$E_GOT" ] && [ "$E_END" -gt 0 ] && [ "$E_END" -lt 3500 ]; } # half a second for a slow cloud watch

e_arm_down() { # name alerts(0|1): an open workout, the arm down for 3 minutes, nobody touches the watch
  # E_READY = 1 when the set was on screen before; E_FRONT = what is in front at the end, E_WAKE = the power state then
  E_READY=0; E_FRONT=""; E_WAKE=""
  e_bright
  e_fresh || return 1
  if [ "$2" = "1" ]; then adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true; fi
  d_mark
  main_set; ENDS_IN=0; load "$1"
  if e_until 20 "$1-before" set; then E_READY=1; fi
  e_pic "$1-before"
  # Only now the watch's own timeout: a slow start must not run into it. Never the sleep key: that turns the screen off
  # by force, and no app can hold against it.
  adb shell svc power stayon false || true
  adb shell settings put system screen_off_timeout 15000 || true
  d_arm "$D_DOWN"
  sleep 180
  E_FRONT="$(e_front)"
  E_WAKE="$(e_wake)"
  shot "$1"
  adb shell svc power stayon true || true
  adb shell settings put system screen_off_timeout 1800000 || true
}

e_hold() { # K-hold-front and K-hold-allow: no alerts, Always-on on. MettleUp stays, until alerts are allowed
  local on=0 i=0
  e_arm_down e-hold 0
  d_line 'diag .* self-dim-on' && on=1
  if [ "$E_READY" = "0" ] || [ -z "$E_FRONT" ]; then
    result K-hold-front INFO "not decided: the set was not on screen before the arm went down ($E_IS), or the watch did not say what is in front (\"$E_FRONT\")"
  elif [ "${E_FRONT%%/*}" != "$PKG" ]; then
    result K-hold-front FAIL "no alerts, Always-on on, arm down for 3 minutes: in front is $E_FRONT, not MettleUp"
  elif [ "$on" = "0" ]; then
    result K-hold-front FAIL "no alerts, Always-on on, arm down for 3 minutes: MettleUp is in front ($E_WAKE), but it does not hold the screen (no self-dim-on)"
  elif [ "$E_WAKE" = "Awake" ]; then
    result K-hold-front PASS "no alerts, Always-on on, arm down for 3 minutes: MettleUp is in front, holds the screen, brightness $(e_sbrt)"
  else
    result K-hold-front INFO "MettleUp is in front and held the screen (self-dim-on), but the power state is \"$E_WAKE\", not Awake"
  fi
  if [ "$on" = "0" ] || [ "${E_FRONT%%/*}" != "$PKG" ]; then
    result K-hold-allow INFO "not decided: MettleUp did not hold the screen before alerts were allowed"
    return
  fi
  d_mark
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
  i=$SECONDS
  if d_wait 20 d_line 'diag .* self-dim-off'; then
    i=$((SECONDS - i))
    if [ "$i" -le 10 ]; then result K-hold-allow PASS "alerts allowed in the workout: the hold ended after $i s"
    else result K-hold-allow INFO "alerts allowed in the workout: the hold ended, but only after $i s"; fi
  elif d_front && adb shell dumpsys package $PKG 2>/dev/null | tr -d '\r' | grep -c 'POST_NOTIFICATIONS: granted=true' >/dev/null; then
    result K-hold-allow FAIL "alerts allowed in the workout, and MettleUp still holds the screen after 20 s"
  else
    result K-hold-allow INFO "not decided: MettleUp left the screen, or the watch did not take the permission"
  fi
}

e_control() { # K-hold-control: the same with alerts allowed. The watch dims MettleUp by itself, as before
  e_arm_down e-control 1
  if d_line 'diag .* self-dim-on'; then
    result K-hold-control FAIL "alerts are allowed and Always-on is on, and MettleUp holds the screen itself (self-dim-on)"
  elif [ "$E_READY" = "0" ] || [ -z "$E_FRONT" ]; then
    result K-hold-control INFO "not decided: the set was not on screen before the arm went down ($E_IS), or the watch did not say what is in front"
  elif [ "${E_FRONT%%/*}" = "$PKG" ]; then
    result K-hold-control INFO "alerts allowed, Always-on on, arm down for 3 minutes: MettleUp is in front ($E_WAKE)"
  else
    result K-hold-control INFO "alerts allowed, Always-on on, arm down for 3 minutes: in front is $E_FRONT ($E_WAKE), not MettleUp"
  fi
}

e_finish() { # K-hold-finish: Finish with the arm down is bright; so is the question after the watch's own dim state
  local got b b0 b3 # the brightness at the end, before Finish, and 3 seconds after it
  FIRST=1 e_arm_down e-finish 0
  if [ "$E_READY" = "0" ] || [ "${E_FRONT%%/*}" != "$PKG" ]; then
    result K-hold-finish INFO "not decided: the set was not on screen before the arm went down ($E_IS), or MettleUp was not in front after it (\"$E_FRONT\")"
    return
  fi
  b0="$(e_sbrt)"
  d_mark
  if ! d_item "$E_CLOSE"; then
    result K-hold-finish INFO "not decided: the item after Finish did not reach the app"
    return
  fi
  sleep 3
  b3="$(e_sbrt)"
  adb shell input keyevent KEYCODE_SLEEP
  sleep 5
  adb shell input keyevent KEYCODE_WAKEUP
  d_wait 10 d_line 'diag .* ambient-exit' || true
  e_until 30 e-finish-ask hr || true
  got="$E_IS"
  b="$(e_sbrt)"
  e_pic e-finish-ask
  if [ "${b3:0:3}" = "0.0" ]; then
    result K-hold-finish FAIL "3 seconds after Finish MettleUp's screen is still at the lowest brightness ($b3)"
  elif ! d_line 'diag .* ambient-enter' || ! d_line 'diag .* ambient-exit'; then
    result K-hold-finish INFO "not decided: the watch did not go into its own dim state and back (screen: $got, brightness $b)"
  elif [ "${b:0:3}" = "0.0" ]; then
    result K-hold-finish FAIL "awake again after Finish, but MettleUp's screen stays at the lowest brightness ($b)"
  elif [ "${b0:0:3}" != "0.0" ] || [ "$b3" != "none" ]; then
    result K-hold-finish INFO "not decided: brightness $b0 before Finish (a dimmed screen has 0.01) and $b3 three seconds after it"
  elif [ "$got" = "hr" ] && [ "$b" = "none" ]; then
    result K-hold-finish PASS "Finish with the arm down: MettleUp was still in front, the screen was bright 3 seconds later, the first question came, and it is bright after the dim state"
  else
    result K-hold-finish INFO "not decided: screen $got, brightness $b"
  fi
}

e_want() { # the number of the first question on this watch
  if [ "$SDK" -ge 34 ]; then echo "1 of 3"; else echo "1 of 2"; fi
}
e_ask_first() { # K-ask-first: the first workout, opened by the phone's link: the set, and no question
  E_FIRST_OK=0
  e_bright
  if ! e_fresh; then result K-ask-first INFO "not decided: no new install"; return; fi
  d_mark
  main_set; ENDS_IN=0
  FIRST=1 OPEN_WAIT=1 START_ARGS="-a android.intent.action.VIEW -d mettleup-watch://workout" load e-first
  e_looks e-first-set 6
  e_pic e-first-set
  E_FIRST_OK=1
  if [ -n "$E_BAD" ]; then result K-ask-first FAIL "the first workout on a new install: a question stands over the set ($E_BAD)"
  elif [ "$E_READ" -ge 4 ] && [ "$E_SETS" = "$E_READ" ]; then result K-ask-first PASS "the first workout on a new install: $E_SETS looks, each one the set, no question"
  else result K-ask-first INFO "not decided: $E_READ of 6 looks could be read, $E_SETS of them the set (last: $E_IS)"; fi
}
e_ask_after() { # K-ask-after: Finish: "Workout saved", then the first question with a true number
  E_Q1=0
  if [ "$E_FIRST_OK" = "0" ] || ! e_closing e-question-1 40 e-saved; then
    result K-ask-after INFO "not decided: no workout was open, or the item after Finish did not reach the app"
    return
  fi
  e_pic e-question-1
  [ "$E_GOT" = "hr" ] && E_Q1=1
  if e_early; then result K-ask-after FAIL "Finish: a question ($E_GOT) was read $E_END ms after it, in the place of \"Workout saved\""
  elif [ -n "$E_GOT" ] && { [ "$E_GOT" != "hr" ] || [ "$E_GOTNO" != "$(e_want)" ]; }; then
    result K-ask-after FAIL "the first question after Finish is $E_GOT with \"$E_GOTNO\" (want: hr with \"$(e_want)\")"
  elif [ "$E_SAVED" = "0" ]; then result K-ask-after INFO "not decided: \"Workout saved\" was not read (last: $E_LAST, question: \"$E_GOT\", $E_END ms)"
  elif [ -z "$E_GOT" ] && [ "$E_LAST" = "calm" ]; then result K-ask-after FAIL "\"Workout saved\" showed, and no question came in 40 s"
  elif [ -n "$E_GOT" ] && [ "$E_END" -gt 0 ] && [ "$E_END" -le 20000 ]; then
    result K-ask-after PASS "Finish: \"Workout saved\", then the heart rate question with \"$E_GOTNO\", read $E_END ms after Finish"
  else result K-ask-after INFO "not decided: question \"$E_GOT\", last screen $E_LAST, read at $E_END ms"; fi
}
e_ask_middle() { # K-ask-middle: a workout starts while question 2 stands there; it comes back after it with its number
  local i no
  if [ "$E_Q1" = "0" ]; then result K-ask-middle INFO "not decided: the first question was not on screen"; return; fi
  for i in 1 2 3; do
    e_look e-question-2
    [ "$E_IS" = "hr" ] && tapw e-q1 '^not now$'
    e_until 6 e-question-2 alerts && break
  done
  e_pic e-question-2
  if [ "$E_IS" != "alerts" ]; then result K-ask-middle INFO "not decided: the alerts question was not seen after \"Not now\" ($E_IS)"; return; fi
  no="$E_NO"
  d_mark
  if ! e_new_set; then result K-ask-middle INFO "not decided: the new workout did not reach the app"; return; fi
  e_looks e-middle-set 3
  e_pic e-middle-set
  if [ -n "$E_BAD" ]; then result K-ask-middle FAIL "a workout started at question 2, and the question stands over the set ($E_BAD)"; return; fi
  if [ "$E_SETS" -lt 3 ]; then result K-ask-middle INFO "not decided: $E_SETS of 3 looks show the set (last: $E_IS)"; return; fi
  if ! e_closing e-question-2-again 40; then result K-ask-middle INFO "the set showed; the item after Finish did not reach the app"; return; fi
  e_pic e-question-2-again
  if [ -z "$E_GOT" ] && [ "$E_LAST" = "calm" ]; then result K-ask-middle FAIL "question 2 did not come back in 40 s after the workout"
  elif [ -z "$E_GOT" ]; then result K-ask-middle INFO "the set showed; the screen after the workout could not be read ($E_LAST)"
  elif [ "$E_GOT" = "alerts" ] && [ "$E_GOTNO" = "$no" ]; then result K-ask-middle PASS "a workout started at question 2: the set in 3 looks, then the same question with \"$no\" again"
  else result K-ask-middle FAIL "after the workout came $E_GOT with \"$E_GOTNO\", not the alerts question with \"$no\""; fi
  if [ "$E_GOT" = "alerts" ] && [ "$E_GOTNO" = "$no" ]; then e_ask_reopen "$no"
  else result K-ask-reopen INFO "not decided: question 2 was not on screen after the workout"; fi
}
e_waited() { # how long the questions wait at this opening, in the app's own words after the newest mark; "" = no line
  d_log | grep -oE 'questions wait [0-9]+ ms' | tail -1 | grep -oE '[0-9]+'
}
e_reopen() { # HOME, then MettleUp in the normal way. 0 = the watch's log shows both, and D_MARK stands before the new start
  d_mark
  adb shell input keyevent KEYCODE_HOME || true
  d_wait 12 d_line 'diag .* stop ' || return 1
  sleep 2
  d_mark
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  d_wait 12 d_line 'diag .* resume '
}
e_ask_reopen() { # number: K-ask-reopen, scenario "He does not look at the watch after the workout": nobody answers the
  # question, MettleUp is left and opened again, and the same question has to come back with the same number
  # R-1175, K-ask-wait: at this second opening the questions wait 3 seconds for a workout
  local end last="?" n t e bad=0
  if ! e_reopen; then result K-ask-reopen INFO "not decided: the watch's log does not show that MettleUp left the screen and came back"; return; fi
  end=$((SECONDS + 20))
  while :; do
    e_look e-question-2-reopen
    [ "$E_IS" = "?" ] || last="$E_IS"
    case "$E_IS" in hr|alerts|alarms|question) break ;; esac
    [ "$SECONDS" -ge "$end" ] && break
  done
  e_pic e-question-2-reopen
  n="$(e_waited)" || true
  D_COPY="$(d_log)"; t="$(d_ms 'diag .* resume ')"; e="$(d_ms "look-$D_LOOK-end-")"
  case "$E_IS" in hr|alerts|alarms) if [ "$t" != "0" ] && [ "$e" != "0" ] && [ $((e - t)) -lt 2000 ]; then bad=1; fi ;; esac
  if [ "$bad" = "1" ]; then result K-ask-wait FAIL "opened again, and a question was there after $((e - t)) ms (it waits 3 seconds for a workout)"
  elif [ -z "$n" ]; then result K-ask-wait INFO "not decided: the app did not say how long the questions wait"
  elif [ "$n" -lt 3000 ]; then result K-ask-wait FAIL "opened again, and the questions wait only $n ms (want 3000)"
  else result K-ask-wait PASS "opened again: the questions waited $n ms, none was read in the first 2 seconds"; fi
  if [ "$E_IS" = "alerts" ] && [ "$E_NO" = "$1" ]; then result K-ask-reopen PASS "question 2 was not answered; MettleUp was left and opened again, and it came back with \"$1\""
  elif [ "$E_IS" = "alerts" ] && [ -z "$E_NO" ]; then result K-ask-reopen INFO "question 2 came back; its number could not be read"
  elif d_line 'diag .* stop '; then result K-ask-reopen INFO "not decided: MettleUp left the screen again by itself (last: $last)"
  elif [ "$E_IS" = "calm" ]; then result K-ask-reopen FAIL "question 2 was not answered; MettleUp was opened again, and the question did not come back in 20 s"
  else
    case "$E_IS" in
      hr|alerts|alarms|question) result K-ask-reopen FAIL "MettleUp was opened again, and there came $E_IS with \"$E_NO\", not the alerts question with \"$1\"" ;;
      *) result K-ask-reopen INFO "not decided: the screen after the new start could not be read (last: $last)" ;;
    esac
  fi
}
e_ask_link() { # K-ask-link: the phone's link opened the app and the workout comes late: the question waits 15 s
  local looks="" t0 n is s e t early=0 late=0 first=0 bad=0
  e_bright
  if ! e_fresh; then result K-ask-link INFO "not decided: no new install"; return; fi
  t0=$SECONDS
  d_mark
  adb shell am start -n $ACT -a android.intent.action.VIEW -d mettleup-watch://workout >/dev/null 2>&1 || true
  while [ $((SECONDS - t0)) -lt 40 ]; do
    e_look e-link
    looks="$looks $D_LOOK:$E_IS"
    case "$E_IS" in hr|alerts|alarms) break ;; esac
  done
  e_pic e-link
  D_COPY="$(d_log)"
  t="$(d_ms 'diag .* create')" # the app notes the link right after this line
  for n in $looks; do
    is="${n#*:}"; n="${n%%:*}"
    s="$(d_ms "look-$n-start-")"; e="$(d_ms "look-$n-end-")"
    if [ "$t" = "0" ] || [ "$s" = "0" ] || [ "$e" = "0" ]; then continue; fi
    s=$((s - t)); e=$((e - t))
    if [ "$is" = "calm" ]; then
      late=$s
      [ "$s" -ge 7000 ] && [ "$s" -lt 14500 ] && early=$s
    fi
    case "$is" in hr|alerts|alarms) first=$e; [ "$e" -lt 14500 ] && bad=$e ;; esac
  done
  if [ "$bad" -gt 0 ]; then
    result K-ask-link FAIL "the phone's link opened a new install, and a question was there after $bad ms already (it has to wait 15 s for the workout)"
  elif [ "$first" = "0" ] && [ "$late" -ge 25000 ]; then
    result K-ask-link FAIL "the phone's link opened a new install, no workout came, and there was still no question $late ms after the start"
  elif [ "$first" = "0" ] || [ "$early" = "0" ]; then
    result K-ask-link INFO "not decided: question read at $first ms, a page without a question read at $early ms (it has to be 7000 to 14500)"
  elif ! e_new_set; then
    result K-ask-link INFO "the question waited ($early ms: none, read at $first ms); the late workout did not reach the app"
  else
    e_looks e-link-set 3
    e_pic e-link-set
    if [ -n "$E_BAD" ]; then result K-ask-link FAIL "the late workout came, and the question stands over the set ($E_BAD)"
    elif [ "$E_SETS" -ge 2 ]; then result K-ask-link PASS "opened by the phone's link: no question at $early ms, read at $first ms, and the late workout shows its set"
    else result K-ask-link INFO "the question waited; the set of the late workout could not be read ($E_IS)"; fi
  fi
}
e_to_ask() { # name: a new install, a normal start. 0 = the heart rate question is on screen; the mark stands before the start
  e_bright
  e_fresh || return 1
  d_mark
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  e_until 30 "$1" hr
}
e_to_box() { # name: e_to_ask, then a tap on "Allow". 0 = the box is open
  local i
  e_to_ask "$1" || return 1
  for i in 1 2 3; do
    e_box && return 0
    tapw "$1" '^allow$' || true
    d_wait 8 e_box && return 0
  done
  return 1
}
e_ask_dialog() { # K-ask-dialog: a workout closes the watch's own box; nothing counts as answered
  local k
  if ! e_to_box e-dialog; then result K-ask-dialog INFO "not decided: the watch's own box was not seen (screen: $E_IS)"; return; fi
  shot e-dialog
  d_mark
  if ! e_new_set; then result K-ask-dialog INFO "not decided: the workout did not reach the app (box: $E_BOX)"; return; fi
  e_looks e-dialog-set 3
  e_pic e-dialog-set
  k="$(e_key askedHr)"
  if [ "$k" = "1" ]; then result K-ask-dialog FAIL "a workout closed the box of $E_BOX, and the question is saved as answered"; return; fi
  if [ -n "$E_BAD" ]; then result K-ask-dialog FAIL "a workout came while the box was open, and a question stands over the set ($E_BAD)"; return; fi
  if [ "$E_SETS" = "0" ] || [ "$k" != "0" ]; then result K-ask-dialog INFO "not decided: the set was not read after the box ($E_IS), saved answer: $k"; return; fi
  if ! e_closing e-dialog-after 25; then result K-ask-dialog INFO "the set showed, nothing saved; the item after Finish did not reach the app"; return; fi
  e_pic e-dialog-after
  if [ -z "$E_GOT" ] && [ "$E_LAST" = "calm" ]; then result K-ask-dialog FAIL "after the workout the question did not come back in 25 s"
  elif [ -z "$E_GOT" ]; then result K-ask-dialog INFO "the set showed, nothing saved; the screen after the workout could not be read ($E_LAST)"
  elif [ "$E_GOT" = "hr" ] && [ "$E_GOTNO" = "$(e_want)" ]; then result K-ask-dialog PASS "a workout closed the box of $E_BOX: the set, nothing saved as answered, then the same question with \"$E_GOTNO\""
  else result K-ask-dialog FAIL "after the workout came $E_GOT with \"$E_GOTNO\", not hr with \"$(e_want)\""; fi
}
e_ask_allow() { # K-ask-allow: "Allow" in the watch's own box, then question 2 with no 3 seconds of waiting (R-1175)
  local i n
  if [ "$E_GOT" != "hr" ]; then result K-ask-allow INFO "not decided: question 1 was not on screen after the workout"; return; fi
  for i in 1 2 3; do tapw e-allow '^allow$' || true; d_wait 8 e_box && break; done
  if ! e_box; then result K-ask-allow INFO "not decided: the watch's own box was not seen"; return; fi
  d_mark
  for i in 1 2 3 4; do e_box || break; tapw e-allow-box '^(allow|while using (the )?app|allow all the time)$' || true; sleep 1; done
  if e_box; then result K-ask-allow INFO "not decided: the box of $E_BOX did not close after Allow"; return; fi
  e_until 20 e-allow-next alerts alarms || true
  e_pic e-allow-next
  n="$(e_waited)" || true
  case "$E_IS" in
    alerts|alarms)
      if [ "${n:-0}" -ge 3000 ]; then result K-ask-allow FAIL "after Allow question 2 waited $n ms, with an empty waiting page in between"
      else result K-ask-allow PASS "Allow in the box of $E_BOX, then question 2 with no wait (${n:-no new opening})"; fi ;;
    *) result K-ask-allow INFO "not decided: question 2 was not read after Allow ($E_IS)" ;;
  esac
}
e_ask_swipe() { # K-ask-swipe: a swipe that closes the watch's own box counts as "Not now": question 2 comes, question 1 never again
  # One quick swipe closed the box in some runs and not in others (51495969763, 51522465338), so up to 4, each one slower.
  local k ms n=0
  if ! e_to_box e-swipe; then result K-ask-swipe INFO "not decided: the watch's own box was not seen (screen: $E_IS)"; return; fi
  for ms in 200 400 700 1000; do
    e_box || break # never a swipe over MettleUp itself
    n=$((n + 1))
    adb shell input swipe $((WW * 5 / 100)) $((WH / 2)) $((WW * 95 / 100)) $((WH / 2)) "$ms" || true
    sleep 4
  done
  if e_box; then result K-ask-swipe INFO "not decided: the box of $E_BOX stayed after $n swipes, so this watch image does not close it with a swipe"; shot e-swipe-after; return; fi
  e_until 15 e-swipe-after alerts alarms hr || true
  e_pic e-swipe-after
  k="$(e_key askedHr)"
  case "$k:$E_IS" in
    1:alerts|1:alarms) result K-ask-swipe PASS "swipe $n closed the box: question 1 is saved as answered, and $E_IS with \"$E_NO\" is next" ;;
    1:hr) result K-ask-swipe FAIL "swipe $n closed the box, question 1 is saved as answered, and it is on screen again" ;;
    0:hr) result K-ask-swipe FAIL "swipe $n closed the box, nothing is saved, and question 1 is asked again (a swipe has to count as \"Not now\")" ;;
    *) result K-ask-swipe INFO "not decided: after swipe $n the screen was $E_IS, saved answer: $k" ;;
  esac
}
e_ask_open() { # K-ask-open: he opens MettleUp himself (no link) in the middle of a workout, on a new install: the set, no question
  # The workout stands on the watch already, as the phone's item leaves it. K-ask-read has the wait for the phone's data.
  local n
  e_bright
  if ! e_fresh; then result K-ask-open INFO "not decided: no new install"; return; fi
  d_mark
  main_set; ENDS_IN=0
  FIRST=1 OPEN_WAIT=1 load e-open
  e_looks e-open-set 6
  e_pic e-open-set
  n="$(e_waited)" || true
  if [ -n "$E_BAD" ]; then result K-ask-open FAIL "MettleUp opened by himself in the middle of a workout, on a new install: a question stands over the set ($E_BAD)"
  elif [ -n "$n" ]; then result K-ask-open INFO "not decided: no question was read ($E_SETS of 6 looks show the set), but the app began to wait for one ($n ms)"
  elif [ "$E_READ" -ge 4 ] && [ "$E_SETS" = "$E_READ" ]; then result K-ask-open PASS "MettleUp opened by himself in the middle of a workout, on a new install: $E_SETS looks, each one the set, no question"
  else result K-ask-open INFO "not decided: $E_READ of 6 looks could be read, $E_SETS of them the set (last: $E_IS)"; fi
}
e_ask_read() { # K-ask-read: on a new install the questions wait until the phone's data was read, 2 seconds at most
  # Right after e_to_ask. The cloud watch has no phone link, so reading the data fails; the app's own lines give the order.
  local c r q
  D_COPY="$(d_log)"
  c="$(d_ms 'diag .* create')"
  r="$(d_ms 'phone items not read|Data Layer not available')"
  q="$(d_ms 'questions wait [0-9]+ ms')"
  if [ "$c" = "0" ] || [ "$q" = "0" ]; then result K-ask-read INFO "not decided: the watch's log has no start of MettleUp or no \"questions wait\""
  elif [ "$r" -gt 0 ] && [ "$r" -le "$q" ]; then
    result K-ask-read PASS "a new install: the phone's data was asked first (answer $((r - c)) ms after the start), then the questions began ($((q - c)) ms)"
  elif [ $((q - c)) -ge 1990 ]; then result K-ask-read PASS "a new install: no answer about the phone's data, and the questions began after $((q - c)) ms (2 seconds)"
  elif [ "$r" -gt 0 ]; then
    result K-ask-read FAIL "a new install: the questions began $((q - c)) ms after the start, before the answer about the phone's data ($((r - c)) ms)"
  else result K-ask-read INFO "not decided: the questions began after $((q - c)) ms, and the log does not say when the phone's data was read"; fi
}
e_ask_twice() { # K-ask-twice: two quick taps on "Allow" open one box of the watch, and they answer nothing
  # Both taps have to reach MettleUp, so the second one has to be over before the box takes the screen ("focus-lost").
  local i xy b=0 f=0 n k no box
  for i in 1 2; do
    if ! e_to_ask e-twice; then
      [ "$i" = "2" ] || result K-ask-read INFO "not decided: the first question was not seen ($E_IS)"
      result K-ask-twice INFO "not decided: the first question was not seen ($E_IS)"
      return
    fi
    [ "$i" = "2" ] || e_ask_read
    xy="$(python3 "$FF" clicks "$F/e-twice.xml" | awk -F'\t' 'tolower($2) ~ /^allow$/ { print $1; exit }')"
    if [ -z "$xy" ]; then result K-ask-twice INFO "not decided: no \"Allow\" button was read"; return; fi
    sleep 1 # a touch in the first half second of a question does not count
    d_mark
    adb shell "input tap $xy; input tap $xy; log -p i -t ForgeUat twice-end-" >/dev/null 2>&1 || true
    d_wait 10 e_box || true
    sleep 3 # a second box would stand there now
    box=0; e_box && box=1
    n="$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -oE 'ActivityRecord\{[0-9a-f]+ [^}]*GrantPermissionsActivity' | sort -u | wc -l | tr -d ' ')"
    k="$(e_key askedHr)"
    # Android itself refuses a second request while a box is open, and says so in the log of the app.
    no="$(adb logcat -d -v epoch -s Activity:W ForgeUat:V 2>/dev/null | tr -d '\r' \
      | awk -v m="d-mark-$D_MARK-" 'on && /Can request only one set of permissions/ { n++ } index($0, m) { on = 1 } END { print n + 0 }')"
    D_COPY="$(d_log)"
    b="$(d_ms 'twice-end-')"; f="$(d_ms 'diag .* focus-lost')"
    shot e-twice-box
    log "two taps at $xy: box in front $box, boxes $n, second request $no, saved answer $k, taps over at $b, box at $f"
    if [ "$n" -gt 1 ]; then result K-ask-twice FAIL "two quick taps on Allow opened $n boxes"; return; fi
    if [ "$no" -gt 0 ]; then result K-ask-twice FAIL "two quick taps on Allow: MettleUp asked the watch $((no + 1)) times"; return; fi
    if [ "$box" = "1" ] && [ "$k" = "1" ]; then result K-ask-twice FAIL "two quick taps on Allow: the box is still open, and the question is saved as answered already"; return; fi
    if [ "$b" != "0" ] && [ "$b" -lt "$f" ]; then
      if [ "$box$n$k" = "110" ]; then
        result K-ask-twice PASS "two quick taps on Allow (over $((f - b)) ms before the box): one box of $E_BOX, asked one time, nothing saved as answered"
        return
      fi
      break
    fi
  done
  result K-ask-twice INFO "not decided: box in front $box, boxes $n, saved answer $k, taps over at $b ms, box at $f ms (the taps have to be over first)"
}
e_ask_steps() { # K-ask-steps: "Not now" to all; the steps question comes at the next opening, not right after these
  local i t0 late=0 last="?"
  e_bright
  if ! e_fresh; then result K-ask-steps INFO "not decided: no new install"; return; fi
  d_mark
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  if ! e_until 30 e-steps hr; then result K-ask-steps INFO "not decided: the first question was not seen ($E_IS)"; return; fi
  for i in 1 2 3 4 5 6; do # "Not now" on "Rest alerts" answers "Alarms & reminders" too: two pages are enough
    case "$E_IS" in hr|alerts|alarms) tapw e-steps '^not now$' || true ;; *) break ;; esac
    t0=$SECONDS
    sleep 1
    e_until 6 e-steps hr alerts alarms calm question || true
    [ "$(e_key askedHr)$(e_key askedNotif)$(e_key askedExact)" = "111" ] && break
  done
  if [ "$(e_key askedHr)$(e_key askedNotif)$(e_key askedExact)" != "111" ]; then
    e_pic e-steps
    result K-ask-steps INFO "not decided: the questions did not all get \"Not now\" (screen: $E_IS)"
    return
  fi
  while [ "$E_IS" != "question" ] && [ $((SECONDS - t0)) -lt 10 ]; do
    i=$((SECONDS - t0)) # the start of the look: the page was there at that time or later
    e_look e-steps
    [ "$E_IS" = "calm" ] && late=$i
  done
  e_pic e-steps
  if d_line 'diag .* stop '; then result K-ask-steps INFO "not decided: MettleUp left the screen by itself, so a new opening began"; return; fi
  if [ "$E_IS" = "question" ]; then
    result K-ask-steps FAIL "the steps question came as one more question, $((SECONDS - t0)) s after the last \"Not now\", in the same opening"
    return
  fi
  adb shell input keyevent KEYCODE_HOME
  if ! d_wait 12 d_line 'diag .* stop '; then result K-ask-steps INFO "not decided: MettleUp did not leave the screen after HOME"; return; fi
  sleep 2
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  for i in 1 2 3 4 5 6 7 8; do
    e_until 3 e-steps-again question && break
    [ "$E_IS" = "?" ] || last="$E_IS"
  done
  e_pic e-steps-again
  if [ "$E_IS" = "question" ] && [ "$late" -ge 5 ]; then
    result K-ask-steps PASS "three answers, no steps question ${late} s later; it came at the next opening"
  elif [ "$E_IS" = "question" ]; then
    result K-ask-steps INFO "the steps question came at the next opening; the page 5 to 10 s after the last answer could not be read"
  elif d_line 'steps: not available'; then
    result K-ask-steps INFO "this image cannot count steps"
  elif [ "$D_CAN" = "yes" ] && [ "$last" = "calm" ] && [ "$(d_key)" = "0" ]; then
    result K-ask-steps FAIL "this watch counts steps, and at the next opening the steps question did not come"
  else
    result K-ask-steps INFO "not decided: no steps question at the next opening (screen: $last, this image counts steps: $D_CAN)"
  fi
}
e_perms_are() { # true|false: does the watch say this of heart rate and of alerts?
  local x p
  x="$(adb shell dumpsys package $PKG 2>/dev/null | tr -d '\r')"
  for p in BODY_SENSORS POST_NOTIFICATIONS; do
    [ "$(grep -c "android.permission.$p: granted=$1" <<< "$x")" != "0" ] || return 1
  done
}
e_perms() { # grant|revoke: heart rate and alerts, as in the watch's settings. 0 = the watch says so too
  local p want=true
  [ "$1" = "revoke" ] && want=false
  for p in BODY_SENSORS POST_NOTIFICATIONS health.READ_HEART_RATE; do # the third one only from Wear OS 6 on
    adb shell pm "$1" $PKG android.permission.$p >/dev/null 2>&1 || true
  done
  d_wait 6 e_perms_are "$want"
}
e_ask_revoked() { # K-ask-revoked, scenario "A permission is taken away later": the member allowed something on its page and
  # takes it away in the watch's settings. The spec wants: MettleUp does not ask again. So for 10 seconds after the next
  # start: no question about heart rate, alerts or Alarms & reminders. The steps question is not part of it: it may still
  # wait for its first answer. The answers come from K-ask-steps; an answer by "Allow" is saved under the same names.
  local t0 i bad="" late=0
  if [ "$(e_key askedHr)$(e_key askedNotif)$(e_key askedExact)" != "111" ]; then
    result K-ask-revoked INFO "not decided: the questions have no saved answers from K-ask-steps"
    return
  fi
  if ! e_perms grant || ! e_reopen; then
    result K-ask-revoked INFO "not decided: MettleUp was not opened with heart rate and alerts allowed"
    return
  fi
  if ! e_perms revoke; then result K-ask-revoked INFO "not decided: the watch did not take the permissions away"; return; fi
  adb shell am force-stop $PKG || true # a new start, also on a watch that does not end the app for this
  sleep 1
  d_mark
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  if ! d_wait 20 d_line 'diag .* resume '; then result K-ask-revoked INFO "not decided: the watch's log does not show the new start"; return; fi
  t0=$SECONDS
  while [ $((SECONDS - t0)) -lt 10 ]; do
    i=$((SECONDS - t0)) # the start of the look: the page was there at that time or later
    e_look e-revoked
    case "$E_IS" in
      hr|alerts|alarms) bad="$E_IS${E_NO:+, \"$E_NO\"}"; break ;;
      calm|question) late=$i ;;
    esac
  done
  e_pic e-revoked
  if [ -n "$bad" ]; then result K-ask-revoked FAIL "heart rate and alerts were allowed and then taken away, and MettleUp asks again ($bad)"
  elif [ "$late" -ge 5 ]; then result K-ask-revoked PASS "heart rate and alerts were allowed and then taken away: no question about them ${late} s after the new start"
  else result K-ask-revoked INFO "not decided: the page 5 to 10 s after the new start could not be read ($E_IS)"; fi
}
e_away() { local w; w="$(e_front)"; [ -n "$w" ] && [ "${w%%/*}" != "$PKG" ]; } # 0 = another app is in front
# ---- R-1274: the calm page's button for a thing that is off (K-offer, K-offer-tap)
e_has() { [ "$(words "$F/$1.xml" | tr '|' '\n' | grep -cxF "$2")" != "0" ]; } # name words: this look shows exactly these words
e_button() { words "$F/$1.xml" | tr '|' '\n' | grep -m1 -E '^(Turn on (rest alerts|heart rate|steps)|Get alerts on time)$'; } # name: the button of the calm page, "" = none
e_offer_wait() { # name words: up to 12 looks until the calm page has this button. 1 = it does not (E_IS = the last look)
  local i
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    e_look "$1"
    [ "$E_IS" = "calm" ] && e_has "$1" "$2" && return 0
  done
  return 1
}
e_offer_open() { # name button page: taps the button of the calm page until its page shows
  local i re
  re="^$(tr 'A-Z' 'a-z' <<< "$2")\$"
  for i in 1 2 3; do
    tapw "$1" "$re" || true
    e_until 6 "$1" "$3" && return 0
  done
  return 1
}
e_offer_not() { # step words: the end of K-offer at a page that is not the right one: FAIL only when it could be read
  if [ "$E_IS" = "?" ]; then result K-offer INFO "not decided: step $1, the page could not be read"
  else result K-offer FAIL "step $1: $2 (screen: $E_IS)"; fi
}
e_offer() { # K-offer: what was refused can be turned on again from the calm page. It starts where K-ask-revoked ends: all
  # questions answered, heart rate and alerts off. K-offer-tap: a finger on its way to that button logs no set
  E_TAPPED=0
  e_offer_run
  [ "$E_TAPPED" = "1" ] || result K-offer-tap INFO "not decided: K-offer ended before this step"
}
e_offer_run() {
  local i t0 s e t n is b looks="" early=0 bad="" shown=0 late=0 open="" left="" sensor=1 features ok
  # (1)
  if [ "$(e_key askedHr)$(e_key askedNotif)$(e_key askedExact)" != "111" ]; then
    result K-offer INFO "not decided: step 1, the questions have no saved answers from K-ask-steps"
    return
  fi
  features="$(adb shell pm list features 2>/dev/null | tr -d '\r')"
  grep -q 'android.hardware.sensor.heartrate' <<< "$features" || sensor=0
  # (2)
  if ! e_reopen; then result K-offer INFO "not decided: step 2, the watch's log does not show that MettleUp was opened again"; return; fi
  if [ "$(d_key)" != "1" ]; then
    if e_until 12 e-offer question; then tapw e-offer '^not now$' || true; fi
    if ! d_wait 6 d_key_saved && ! d_line 'steps: not available'; then
      result K-offer INFO "not decided: step 2, the question about steps got no answer ($E_IS)"
      return
    fi
  fi
  # (3)
  if ! e_offer_wait e-offer "Turn on rest alerts"; then
    e_pic e-offer
    if [ "$E_IS" = "calm" ]; then result K-offer FAIL "step 3: rest alerts are off, and the calm page has no \"Turn on rest alerts\" ($(e_button e-offer))"
    else result K-offer INFO "not decided: step 3, the calm page could not be read ($E_IS)"; fi
    return
  fi
  e_pic e-offer
  # (4)
  if ! e_offer_open e-offer-ask "Turn on rest alerts" alerts; then e_pic e-offer-ask; e_offer_not 4 "a tap on \"Turn on rest alerts\" does not open its page"; return; fi
  e_pic e-offer-ask
  if [ -n "$E_NO" ]; then result K-offer FAIL "step 4: the page that they opened again has a number ($E_NO)"; return; fi
  # (5)
  tapw e-offer-no '^not now$' || true
  if ! e_until 6 e-offer-no calm; then e_offer_not 5 "\"Not now\" does not lead back to the calm page"; return; fi
  if e_has e-offer-no "Turn on rest alerts" || e_has e-offer-no "Get alerts on time"; then
    result K-offer FAIL "step 5: right after \"Not now\" the calm page offers alerts again ($(e_button e-offer-no))"
    return
  fi
  if [ "$sensor" = "0" ]; then left="$left; this image names no heart sensor"
  else
    if ! e_offer_wait e-offer-no "Turn on heart rate"; then e_offer_not 5 "heart rate is off, and the calm page has no \"Turn on heart rate\""; return; fi
    if ! e_offer_open e-offer-no "Turn on heart rate" hr; then e_offer_not 5 "a tap on \"Turn on heart rate\" does not open its page"; return; fi
    tapw e-offer-no '^not now$' || true
    if ! e_until 6 e-offer-no calm; then e_offer_not 5 "\"Not now\" to heart rate does not lead back to the calm page"; return; fi
    if e_has e-offer-no "Turn on heart rate"; then result K-offer FAIL "step 5: right after \"Not now\" the calm page offers heart rate again"; return; fi
  fi
  # (6)
  if ! e_reopen; then result K-offer INFO "not decided: step 6, the watch's log does not show that MettleUp was opened again"; return; fi
  if ! e_offer_wait e-offer-back "Turn on rest alerts"; then
    e_pic e-offer-back
    if [ "$E_IS" = "calm" ]; then result K-offer FAIL "step 6: at the next opening \"Turn on rest alerts\" is not back ($(e_button e-offer-back))"
    else result K-offer INFO "not decided: step 6, the calm page could not be read ($E_IS)"; fi
    return
  fi
  # (7)
  if ! e_offer_open e-offer-allow "Turn on rest alerts" alerts; then e_offer_not 7 "a tap on \"Turn on rest alerts\" does not open its page"; return; fi
  for i in 1 2 3; do tapw e-offer-allow '^allow$' || true; d_wait 8 e_box && break; done
  if ! e_box; then result K-offer INFO "not decided: step 7, the watch's own box was not seen"; return; fi
  for i in 1 2 3 4; do e_box || break; tapw e-offer-box '^(allow|while using (the )?app|allow all the time)$' || true; sleep 1; done
  if e_box; then result K-offer INFO "not decided: step 7, the box of $E_BOX did not close after Allow"; return; fi
  if ! e_until 12 e-offer-on calm; then e_offer_not 7 "after Allow the calm page does not come back"; return; fi
  ok=0
  for i in 1 2 3; do
    e_look e-offer-on
    [ "$E_IS" = "calm" ] || continue
    ok=$((ok + 1))
    if e_has e-offer-on "Turn on rest alerts"; then result K-offer FAIL "step 7: alerts are allowed, and the calm page still says \"Turn on rest alerts\""; return; fi
    if e_has e-offer-on "Turn on heart rate"; then result K-offer FAIL "step 7: heart rate got \"Not now\" a moment ago, and its button is back"; return; fi
  done
  if [ "$ok" = "0" ]; then result K-offer INFO "not decided: step 7, the calm page could not be read after Allow ($E_IS)"; return; fi
  # (8)
  if [ "$SDK" -lt 34 ]; then left="$left; Alarms & reminders are on from the start (API $SDK)"
  else
    if ! e_offer_wait e-offer-settings "Get alerts on time"; then e_offer_not 8 "Alarms & reminders are off, and the calm page has no \"Get alerts on time\""; return; fi
    if ! e_offer_open e-offer-settings "Get alerts on time" alarms; then e_offer_not 8 "a tap on \"Get alerts on time\" does not open its page"; return; fi
    for i in 1 2 3; do tapw e-offer-settings '^open settings$' || true; d_wait 8 e_away && break; done
    shot e-offer-settings; log "picture e-offer-settings ($(e_front))"
    if ! e_away; then result K-offer INFO "not decided: step 8, the settings page did not open ($(e_front))"; return; fi
    adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow || true
    adb shell am start -n $ACT >/dev/null 2>&1 || true
    # Only a look that began 5 s after the start counts: before that the button's place can still be empty.
    t0=$SECONDS; ok=0
    while [ $((SECONDS - t0)) -lt 12 ]; do
      i=$((SECONDS - t0))
      e_look e-offer-exact
      if [ "$E_IS" = "calm" ] && [ "$i" -ge 5 ]; then ok=1; if e_has e-offer-exact "Get alerts on time"; then ok=2; else break; fi; fi
    done
    if [ "$ok" = "2" ] && e_has e-offer-exact "Get alerts on time"; then result K-offer FAIL "step 8: Alarms & reminders are on, and the calm page still says \"Get alerts on time\""; return; fi
    if [ "$ok" = "0" ]; then result K-offer INFO "not decided: step 8, the calm page could not be read after the settings ($E_IS)"; return; fi
  fi
  # (9)
  d_mark
  main_set; ASKED_STEPS=1 ENDS_IN=40 load e-offer-rest
  t0=$SECONDS; n="?"
  while [ $((SECONDS - t0)) -lt 10 ]; do n="$(e_card 51001)"; [ "$n" = "1" ] && break; sleep 0.5; done
  shot e-offer-rest
  if [ "$n" = "0" ]; then result K-offer FAIL "step 9: alerts were turned on again, and a rest has no card on the watch"; return; fi
  [ "$n" = "1" ] || open="$open; step 9, the watch did not list its cards"
  e_rest_end 8
  if [ -z "$D_COPY" ]; then open="$open; step 9, the watch's log could not be read"
  elif [ "$E_N" = "0" ] && ! d_front; then open="$open; step 9, no buzz, but MettleUp was not in front either ($(e_front))"
  elif [ "$E_N" != "1" ]; then result K-offer FAIL "step 9: alerts are on, and the end of the rest had $E_N buzzes"; return; fi
  # (10)
  if ! d_item "$E_CLOSE"; then result K-offer INFO "not decided: step 10, the item after Finish did not reach the app"; return; fi
  adb shell am force-stop $PKG || true
  sleep 1
  d_mark
  adb shell am start -n $ACT -a android.intent.action.VIEW -d mettleup-watch://workout >/dev/null 2>&1 || true
  t0=$SECONDS
  while [ $((SECONDS - t0)) -lt 30 ]; do
    e_look e-offer-link
    b=0; [ -n "$(e_button e-offer-link)" ] && b=1
    looks="$looks $D_LOOK:$E_IS:$b"
    [ "$b" = "1" ] && break
  done
  e_pic e-offer-link
  D_COPY="$(d_log)"
  t="$(d_ms 'diag .* create')"
  for n in $looks; do
    IFS=: read -r n is b <<< "$n"
    s="$(d_ms "look-$n-start-")"; e="$(d_ms "look-$n-end-")"
    if [ "$t" = "0" ] || [ "$s" = "0" ] || [ "$e" = "0" ]; then continue; fi
    s=$((s - t)); e=$((e - t))
    if [ "$b" = "1" ]; then
      shown=$e
      if [ "$e" -lt 14500 ]; then bad=$e; fi
    elif [ "$is" = "calm" ]; then
      late=$s
      if [ "$s" -ge 7000 ] && [ "$s" -lt 14500 ]; then early=$s; fi
    fi
  done
  if [ -n "$bad" ]; then result K-offer FAIL "step 10: the phone's link opened MettleUp, and the button was there after $bad ms already (it has to wait 15 s for the workout)"; return; fi
  if [ "$shown" = "0" ] && [ "$sensor" = "1" ] && [ "$late" -ge 23000 ]; then
    result K-offer FAIL "step 10: opened by the phone's link, heart rate is off, and $late ms later the calm page has no button"
    return
  fi
  if [ "$shown" = "0" ] && [ "$sensor" = "0" ]; then left="$left; nothing was left to offer after the phone's link"
  elif [ "$shown" = "0" ] || [ "$early" = "0" ]; then open="$open; step 10, button read at $shown ms, a page without it at $early ms (it has to be 7000 to 14500)"; fi
  # (11)
  E_TAPPED=1
  if [ "$shown" = "0" ]; then result K-offer-tap INFO "not decided: no button on the calm page to begin with"; else e_offer_tap; fi
  # (12) The workout of (11) ends first, so that no page of its last set stands over the new one.
  sleep 6
  d_item "$E_CLOSE" || true
  if ! e_new_set; then result K-offer INFO "not decided: step 12, the new workout did not reach the app$open"; return; fi
  ok=0
  for i in 1 2 3; do
    e_look e-offer-set
    [ "$E_IS" = "set" ] && ok=$((ok + 1))
    if [ -n "$(e_button e-offer-set)" ]; then e_pic e-offer-set; result K-offer FAIL "step 12: a workout is open, and \"$(e_button e-offer-set)\" is on the screen"; return; fi
    case "$E_IS" in hr|alerts|alarms|question) e_pic e-offer-set; result K-offer FAIL "step 12: a workout is open, and a question stands over the set ($E_IS)"; return ;; esac
  done
  e_pic e-offer-set
  [ "$ok" -ge 2 ] || open="$open; step 12, the set of the new workout could not be read ($E_IS)"
  if [ -n "$open" ]; then result K-offer INFO "no fault seen; not decided: ${open#; }${left:+ (left out: ${left#; })}"
  else result K-offer PASS "the calm page offers what is off, one thing at a time; \"Not now\", Allow and the settings do what they say; it waits after the phone's link and never stands over a set${left:+ (left out: ${left#; })}"; fi
}
e_offer_tap() { # K-offer-tap: a workout comes while the button is up, and a tap falls at once where Done is (a copy of d_tap_safe)
  local i j t a b after why="" x y start
  x="$(d_x 228)"; y="$(d_x 368)" # the middle of Done
  for i in 1 2; do
    if [ "$i" = "2" ]; then
      sleep 6 # the question about effort after a set is over
      if ! d_item "$E_CLOSE"; then why="the item after Finish did not reach the app"; continue; fi
      j=$((SECONDS + 25))
      while :; do
        e_look e-offer-tap-before
        [ -n "$(e_button e-offer-tap-before)" ] && break
        [ "$SECONDS" -ge "$j" ] && break
      done
      if [ -z "$(e_button e-offer-tap-before)" ]; then why="$why; at the second try the button was not on screen ($E_IS)"; continue; fi
    fi
    d_mark
    start="$(($(watch_now) * 1000))"
    d_item_file "$D_SET,\"active\":true,\"workoutStart\":$start,\"openOnWatch\":true"
    # On the watch itself: the tap goes out as soon as the new workout stands in the app's saved state.
    adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/d-item.json)\" >/dev/null 2>&1 & i=0; until grep -q 'name=\"workoutSeq\" value=\"$DSEQ\"' $DATA/shared_prefs/forgeai_watch.xml 2>/dev/null || [ \$i -ge 500 ]; do i=\$((i + 1)); sleep 0.01; done; log -p i -t ForgeUat tap-start-; input tap $x $y; log -p i -t ForgeUat tap-end-" >/dev/null 2>&1 || true
    d_until 10 e-offer-tap set logged rest || true
    after="$D_IS"
    d_pic e-offer-tap
    D_COPY="$(d_log)"
    t="$(d_ms "diag .* qa-workout seq $DSEQ")"; a="$(d_ms 'tap-start-')"; b="$(d_ms 'tap-end-')"
    if [ "$t" = "0" ] || [ "$a" = "0" ] || [ "$b" = "0" ]; then why="the item or the tap did not reach the watch"; continue; fi
    why="the tap ended $((b - t)) ms after the workout came (it has to be 0 to 500)"
    if [ "$b" -lt "$t" ] || [ $((b - t)) -gt 500 ]; then continue; fi
    if [ "$after" = "logged" ] || [ "$after" = "rest" ]; then
      result K-offer-tap FAIL "a tap at $x,$y, $((b - t)) ms after the workout took the place of the calm page, pressed Done: a set was logged (picture e-offer-tap)"
      return
    fi
    if [ "$after" != "set" ]; then why="the set screen could not be read after the tap ($after)"; continue; fi
    # The same tap now, long after the 500 ms: it has to press Done, or this check tapped beside it.
    adb shell input tap "$x" "$y"
    if d_until 8 e-offer-tap-control logged rest; then
      result K-offer-tap PASS "a tap where Done is, $((b - t)) ms after the workout took the place of the calm page, logged nothing; the same tap later pressed Done"
    else
      result K-offer-tap INFO "nothing was logged by the first tap ($((b - t)) ms), but the later tap did not press Done either ($D_IS): the check may tap beside it"
    fi
    return
  done
  result K-offer-tap INFO "not decided: $why"
}
e_ask_settings() { # K-ask-settings: a workout comes while he is in the watch's settings: "Open settings" is no answer
  local i no k page
  if [ "$SDK" -lt 34 ]; then result K-ask-settings INFO "left out: Alarms & reminders are on from the start on this watch (API $SDK)"; return; fi
  e_bright
  if ! e_fresh; then result K-ask-settings INFO "not decided: no new install"; return; fi
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true # "Not now" to alerts would answer this page too
  d_mark
  adb shell am start -n $ACT >/dev/null 2>&1 || true
  e_until 30 e-settings hr alarms || true
  for i in 1 2 3; do
    [ "$E_IS" = "hr" ] || break
    tapw e-settings '^not now$' || true
    e_until 6 e-settings alarms && break
  done
  e_pic e-settings
  if [ "$E_IS" != "alarms" ]; then result K-ask-settings INFO "not decided: the question about Alarms & reminders was not seen ($E_IS)"; return; fi
  no="$E_NO"
  for i in 1 2 3; do
    tapw e-settings '^open settings$' || true
    d_wait 8 e_away && break
  done
  if ! e_away; then result K-ask-settings INFO "not decided: the settings page did not open ($(e_front))"; return; fi
  page="$(e_front)"
  shot e-settings-page
  d_mark
  if ! e_new_set; then result K-ask-settings INFO "not decided: the workout did not reach the app (in front: $page)"; return; fi
  e_looks e-settings-set 3
  e_pic e-settings-set
  k="$(e_key askedExact)"
  if [ "$k" = "1" ]; then result K-ask-settings FAIL "a workout came while $page was open, nothing was changed there, and the question is saved as answered"; return; fi
  if [ -n "$E_BAD" ]; then result K-ask-settings FAIL "a workout came while $page was open, and a question stands over the set ($E_BAD)"; return; fi
  if [ "$E_SETS" = "0" ] || [ "$k" != "0" ]; then result K-ask-settings INFO "not decided: the set was not read after $page ($E_IS), saved answer: $k"; return; fi
  if ! e_closing e-settings-after 25; then result K-ask-settings INFO "the set showed, nothing saved; the item after Finish did not reach the app"; return; fi
  e_pic e-settings-after
  if [ -z "$E_GOT" ] && [ "$E_LAST" = "calm" ]; then result K-ask-settings FAIL "after the workout the question did not come back in 25 s"
  elif [ -z "$E_GOT" ]; then result K-ask-settings INFO "the set showed, nothing saved; the screen after the workout could not be read ($E_LAST)"
  elif [ "$E_GOT" = "alarms" ] && [ "$E_GOTNO" = "$no" ]; then result K-ask-settings PASS "a workout came while $page was open: the set, nothing saved as answered, then the same question with \"$no\""
  else result K-ask-settings FAIL "after the workout came $E_GOT with \"$E_GOTNO\", not alarms with \"$no\""; fi
}
e_rest_end() { # seconds: waits until this long after the end of the rest of [load], then reads the buzz
  # E_N = how many "rest buzz" lines, E_LATE = how late the first one came (ms), E_ALARM = how late the first line about
  # the alarm came (ms, "" = no such line), D_COPY = the app's log
  local t
  while [ $(($(watch_now) * 1000)) -lt $((E_ENDS + $1 * 1000)) ]; do sleep 2; done
  D_COPY="$(d_log)"
  E_N="$(grep -c 'rest buzz' <<< "$D_COPY")" || true
  t="$(d_ms 'rest buzz')"; E_LATE=$((t - E_ENDS))
  t="$(d_ms 'alarm for|alarm [0-9]+ ms late|rest over')"; E_ALARM=""
  [ "$t" = "0" ] || E_ALARM=$((t - E_ENDS))
}
e_buzz_open() { # check what: one buzz, 2 s late at most, with MettleUp in front
  if [ -z "$D_COPY" ]; then result "$1" INFO "not decided: the watch's log could not be read"
  elif [ "$E_N" = "0" ] && ! d_front; then result "$1" INFO "not decided: no buzz, but MettleUp was not in front either ($(e_front))"
  elif [ "$E_N" = "0" ]; then result "$1" FAIL "no permission, $2: the rest ended without a buzz"
  elif [ "$E_N" != "1" ]; then result "$1" FAIL "no permission, $2: $E_N buzzes at the end of one rest"
  elif [ "$E_LATE" -gt 2000 ]; then result "$1" FAIL "no permission, $2: the buzz came $E_LATE ms late"
  else result "$1" PASS "no permission, $2: one buzz, $E_LATE ms after the end of the rest"; fi
}
e_ask_buzz() { # K-ask-buzz, K-ask-buzz-dim: a rest ends with MettleUp in front, bright and dim
  e_bright
  if ! e_fresh; then result K-ask-buzz INFO "not decided: no new install"; return; fi
  d_mark
  main_set; FIRST=1 ENDS_IN=40 load e-buzz
  shot e-buzz
  e_rest_end 8
  e_buzz_open K-ask-buzz "MettleUp in front, bright"
  if ! e_fresh; then result K-ask-buzz-dim INFO "not decided: no new install"; return; fi
  d_mark
  main_set; FIRST=1 ENDS_IN=40 load e-buzz-dim
  adb shell svc power stayon false || true
  adb shell settings put system screen_off_timeout 15000 || true
  d_arm "$D_DOWN"
  sleep 20
  shot e-buzz-dim
  e_rest_end 8
  e_buzz_open K-ask-buzz-dim "MettleUp in front, arm down"
  e_bright
}
e_buzz_closed_run() { # alerts(0|1): a rest ends with MettleUp closed. Sets E_V (PASS, FAIL, INFO) and E_VW (its words)
  E_V=INFO; E_VW="no new install"
  e_bright
  e_fresh || return
  if [ "$1" = "1" ]; then adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true; fi
  d_mark
  main_set; FIRST=1 ENDS_IN=40 load "e-closed-$1"
  adb shell input keyevent KEYCODE_HOME
  e_rest_end 240
  if [ "$E_N" = "0" ] && [ -n "$E_ALARM" ]; then sleep 10; e_rest_end 240; fi # the buzz comes a moment after the alarm
  if [ "$E_N" -ge 2 ]; then E_V=FAIL; E_VW="$E_N buzzes"
  elif [ "$E_N" = "1" ]; then E_V=PASS; E_VW="one buzz, $E_LATE ms late"
  elif [ -z "$E_ALARM" ]; then E_VW="the alarm did not come in 4 minutes"
  elif [ "$E_ALARM" -gt 300000 ]; then E_VW="the alarm came $E_ALARM ms late and was silent, as it has to be after 5 minutes"
  else E_V=FAIL; E_VW="the alarm came $E_ALARM ms late, and no buzz"; fi
}
e_buzz_closed() { # K-ask-buzz-closed: without and with the alerts permission
  local v w
  e_buzz_closed_run 0; v="$E_V"; w="without alerts: $E_VW"
  e_buzz_closed_run 1; w="$w; with alerts: $E_VW"
  case "$v$E_V" in
    *FAIL*) v=FAIL ;;
    PASSPASS) v=PASS ;;
    *) v=INFO ;;
  esac
  result K-ask-buzz-closed "$v" "MettleUp closed, Alarms & reminders off, no phone. $w"
}

# ---------------- The battery of the held screen (R-1171, task 1.5): part=battery only, never in a normal round ----------
e_battery_half() { # check alerts(0|1) minutes: an open workout, arm down; a new set with a rest of 90 s every 5 minutes
  local m t0 left w b awake=0 read=0 locks bright
  e_bright
  if ! e_fresh; then result "$1" INFO "not measured: no new install"; return; fi
  if [ "$2" = "1" ]; then adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true; fi
  adb shell svc power stayon false || true
  adb shell settings put system screen_off_timeout 15000 || true
  d_arm "$D_DOWN"
  adb shell dumpsys battery unplug || true
  adb shell dumpsys batterystats --reset >/dev/null 2>&1 || true
  t0=$SECONDS
  for m in $(seq 1 "$3"); do
    if [ $(((m - 1) % 5)) = 0 ]; then
      main_set; SETL="Set $(((m - 1) / 5 % 4 + 1)) of 4"; ENDS_IN=90; load "$1"
      [ "$m" = "1" ] && shot "$1-start"
    fi
    left=$((t0 + m * 60 - SECONDS))
    [ "$left" -gt 0 ] && sleep "$left"
    w="$(e_wake)"; b="$(e_sbrt)"
    [ -n "$w" ] && read=$((read + 1))
    [ "$w" = "Awake" ] && awake=$((awake + 1))
    echo "$1 minute $m: mWakefulness=${w:-?} front=$(e_front) sbrt=$b" >> "$OUT/battery.txt"
  done
  shot "$1-end"
  adb shell dumpsys batterystats $PKG > "$OUT/$1-batterystats.txt" 2>/dev/null || true
  adb shell dumpsys power > "$OUT/$1-power.txt" 2>/dev/null || true
  locks="$(tr -d '\r' < "$OUT/$1-batterystats.txt" | grep -E '^ *Wake lock .*(partial|window|full)' | sed -E 's/^ *Wake lock //; s/ realtime.*//' | head -8 | paste -sd ';' -)" || true
  bright="$(grep "^$1 minute" "$OUT/battery.txt" | grep -oE 'sbrt=.*' | sort | uniq -c | sort -rn | awk '{ print $2 " in " $1 " min" }' | paste -sd ',' -)" || true
  result "$1" INFO "screen on $awake of $read minutes, brightness ${bright:-not read}, wake locks of MettleUp: ${locks:-none listed}"
}
e_battery() {
  log "Battery of the held screen"
  d_begin
  : > "$OUT/battery.txt"
  e_battery_half K-hold-battery 0 45
  e_battery_half K-hold-battery-control 1 15
  adb logcat -d > "$OUT/logcat-battery.txt" 2>/dev/null || true
  d_restore
  adb shell dumpsys battery reset || true
}

e_first() { # part E in its order
  E_T0=$SECONDS
  log "Part E: the first workout"
  if [ "$SDK" -lt 33 ]; then
    result K-first INFO "part E left out: alerts need no permission on this watch (API $SDK)"
    return
  fi
  d_begin
  d_front_face
  e_hold
  e_control
  e_finish
  e_ask_first
  e_ask_after
  e_ask_middle
  e_ask_link
  E_GOT=""; e_ask_dialog; e_ask_allow # the second one goes on from the question that the first one leaves there
  e_ask_swipe
  e_ask_open
  e_ask_twice # with K-ask-read
  e_ask_steps
  e_ask_revoked
  e_offer # goes on from the state that K-ask-revoked leaves
  e_ask_settings
  e_ask_buzz
  e_buzz_closed
  adb logcat -d > "$OUT/logcat-part-e.txt" 2>/dev/null || true
  d_restore
  log "Part E took $((SECONDS - E_T0)) s"
}

if [ "$F378" = "0" ]; then
  result K-F378 INFO "parts D and E left out: this watch app is older than the new rest screen"
elif [ "$PART" = "all" ] || [ "$PART" = "rest" ]; then
  log "Part D"
  D_T0=$SECONDS
  d_begin
  OPEN_WAIT=3 # the checks below wait for what they need
  d_rest_mix
  d_end_rest
  d_new_exercise
  d_steps
  d_ask
  d_deny
  d_no
  d_rest_offer
  d_rest_offer_heart
  d_rest_offer_more
  d_gone
  d_link
  d_tap_safe
  d_steps_dim
  adb logcat -d > "$OUT/logcat-part-d.txt" 2>/dev/null || true
  d_restore
  log "Part D took $((SECONDS - D_T0)) s"
fi
D_LINES="$(wc -l < "$RES")"
if [ "$F378" = "1" ]; then
  if [ "$PART" = "battery" ]; then e_battery; else e_first; fi
fi
if [ "$D_LINES" -gt 0 ]; then {
  echo "## Part D: the checks of the rest screen (F378 / R-1173)"
  echo
  head -n "$D_LINES" "$RES" | sed 's/^/- /'
  echo
} >> "$FACTS"; fi
if [ "$(wc -l < "$RES")" -gt "$D_LINES" ]; then {
  echo "## Part E: the first workout (R-1171)"
  echo
  tail -n +"$((D_LINES + 1))" "$RES" | sed 's/^/- /'
} >> "$FACTS"; fi

cat "$OUT/logcat-part-a.txt" "$OUT/logcat-part-a6.txt" "$OUT/logcat-part-b.txt" "$OUT/logcat-part-c.txt" "$OUT/logcat-part-c6.txt" "$OUT/logcat-part-d.txt" "$OUT/logcat-part-e.txt" 2>/dev/null | grep -E "ForgeWear|sent|not sent|could not log|phone check" | tail -600 > "$OUT/logcat-app.txt" || true
rm -f "$F"/_now.xml
PICTURES="$(ls "$F" | grep -c png)"
log "done: $PICTURES pictures"
ls -la "$F" | tail -5
echo "---- results of parts D and E ----"
cat "$RES"
d_sum
if [ "$FAILS" -gt 0 ]; then
  echo "::error::Watch rest screen and first workout: $FAILS check(s) failed (see results.txt)"
  exit 1
fi
[ "$PART" != "all" ] || [ "$PICTURES" -gt 20 ]
