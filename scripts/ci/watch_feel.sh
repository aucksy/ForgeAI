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
# Usage: watch_feel.sh <apk> <out-dir> [all|rest]   ("rest" = only part D, about 5 minutes)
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
load() {
  local now ends started
  adb shell am force-stop $PKG
  sleep 1
  now=$(($(watch_now) * 1000))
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
    <boolean name="askedExact" value="true" />${ASKED_STEPS:+ <boolean name=\"askedSteps\" value=\"true\" />}
</map>
EOF
  cp /tmp/w.xml "$OUT/preset-$1.xml"
  adb push /tmp/w.xml /data/local/tmp/forgeai_watch.xml >/dev/null
  adb push /tmp/wu.xml /data/local/tmp/forgeai_watch_ui.xml >/dev/null
  for f in forgeai_watch.xml forgeai_watch_ui.xml; do
    adb shell "cp /data/local/tmp/$f $DATA/shared_prefs/$f && chown $OWNER $DATA/shared_prefs/$f && chmod 660 $DATA/shared_prefs/$f && chcon $CTX $DATA/shared_prefs/$f"
  done
  # R-1170: a set of the moment before that no phone took is kept on the watch, and the next start would send it again.
  adb shell rm -f $DATA/shared_prefs/forgeai_watch_done.xml || true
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
    *"1 of 2|"*|*"2 of 2|"*|*"New on your watch"*|*"MettleUp Plus"*) echo other ;;
    *"How hard"*|*"Not saved"*) echo logged ;;
    *"End the rest"*|*"15s"*|*"Next: set"*|*"Next: warm"*|*"Next: final"*) echo rest ;;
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

# The line "End rest" in a screen's words. Its tap area lies over it, so the tree then has only the words of the tap area
# (they are there only while a line shows and takes a tap); the picture shows the line itself.
D_END='End rest|End the rest and open the next set'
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
  elif [[ "$w" == *"Incline Press"* && "$w" == *"New exercise"* && "$w" == *"Set 1 of 3"* ]]; then
    result K-new-exercise PASS "the next exercise is at its boxes with no tap, with \"New exercise\" and \"Set 1 of 3\""
  else
    result K-new-exercise FAIL "the next exercise does not say \"New exercise\" at its boxes (words: $w)"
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

d_sum() { # the last word on part D: how many of each, and the name of each check that is not PASS (INFO is not red)
  awk '/^(PASS|INFO|FAIL) / { n[$1]++; sub(/:$/, "", $2); if ($1 != "PASS") rest = rest (rest ? ", " : "") $2 " (" $1 ")" }
    END { printf "Part D: %d PASS, %d INFO, %d FAIL\n", n["PASS"], n["INFO"], n["FAIL"]; print "Not PASS: " (rest ? rest : "none") }' "$RES"
}

if [ "$F378" = "0" ]; then
  result K-F378 INFO "part D left out: this watch app is older than the new rest screen"
else
  log "Part D"
  D_T0=$SECONDS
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
  OPEN_WAIT=3 # the checks below wait for what they need
  d_rest_mix
  d_end_rest
  d_new_exercise
  d_steps
  d_ask
  d_deny
  d_no
  d_gone
  d_link
  d_tap_safe
  d_front_face
  adb logcat -d > "$OUT/logcat-part-d.txt" 2>/dev/null || true
  d_restore
  log "Part D took $((SECONDS - D_T0)) s"
fi
{
  echo "## Part D: the checks of the rest screen (F378 / R-1173)"
  echo
  sed 's/^/- /' "$RES"
} >> "$FACTS"

cat "$OUT/logcat-part-a.txt" "$OUT/logcat-part-a6.txt" "$OUT/logcat-part-b.txt" "$OUT/logcat-part-c.txt" "$OUT/logcat-part-c6.txt" "$OUT/logcat-part-d.txt" 2>/dev/null | grep -E "ForgeWear|sent|not sent|could not log|phone check" | tail -600 > "$OUT/logcat-app.txt" || true
rm -f "$F"/_now.xml
PICTURES="$(ls "$F" | grep -c png)"
log "done: $PICTURES pictures"
ls -la "$F" | tail -5
echo "---- results of part D ----"
cat "$RES"
d_sum
if [ "$FAILS" -gt 0 ]; then
  echo "::error::Watch rest screen: $FAILS check(s) failed (see results.txt)"
  exit 1
fi
[ "$PART" != "all" ] || [ "$PICTURES" -gt 20 ]
