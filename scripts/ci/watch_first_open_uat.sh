#!/usr/bin/env bash
# R-1171 (openspec watch-questions-wait, task 1.4), in every normal watch round (wear-build.yml, job "uat"): the first workout
# of a member who never opened MettleUp on the watch. A new install with no permission and nothing answered; the phone's link
# opens the app while a workout is open. Every other script of this job starts with all permissions given.
#
#   U-first-set  6 looks at the first set. PASS: at least 4 could be read, each one the set. FAIL: a question over it.
#   U-first-ask  the phone's Finish. PASS: "Workout saved", then the heart rate question with "1 of 3" within 20 s.
#                FAIL: a question in the first seconds after Finish, or another number.
# Everything else is INFO: a slow cloud watch, or a screen that could not be read. The longer checks: part E of watch_feel.sh.
#
# It is the first script on its emulator: at the end the app is uninstalled and the phone check is on again.
# No phone exists in CI (watch_feel.sh says how the workout gets on the watch and why the phone check is off).
#
# Usage: watch_first_open_uat.sh <apk> <out-dir>   (about 3 minutes)
set -uo pipefail

APK="$1"
OUT="$2"
PKG=com.mettleup.app
ACT=$PKG/com.forgeai.wear.MainActivity
DATA=/data/data/$PKG
GMS=com.google.android.gms
mkdir -p "$OUT/shots"
RES="$OUT/results.txt"
: > "$RES"
FAILS=0
N_LOOK=0
IS="?"   # what the newest look shows: hr | question (another one) | saved | set | other | ?
NO=""    # the "1 of 3" of a question page
log() { echo "[$(date +%H:%M:%S)] $*"; }
result() { # name PASS|FAIL|INFO text
  echo "$2 $1: $3" | tee -a "$RES"
  if [ "$2" = "FAIL" ]; then FAILS=$((FAILS + 1)); fi
}
shot() { adb shell screencap -p /sdcard/s.png >/dev/null 2>&1 && adb pull /sdcard/s.png "$OUT/shots/$1.png" >/dev/null 2>&1 || true; }
words() { grep -oE '(text|content-desc)="[^"]+"' "$1" 2>/dev/null | sed -E 's/^[a-z-]+="//; s/"$//' | paste -sd '|' -; }
is_of() { # the words of a screen: which page it is
  case "$1" in
    *"Shows how hard your heart works"*) echo hr ;;
    *"Your watch buzzes when rest is over"*|*"Turn on Alarms"*|*"your daily steps"*) echo question ;;
    *"Workout saved"*) echo saved ;;
    *"Start a workout"*|*"Phone not connected"*|*"Get MettleUp"*|*"New on your watch"*|*"MettleUp Plus"*) echo other ;;
    *Done*) echo set ;;
    *) echo "?" ;;
  esac
}
look() { # name: reads the screen once; its start and end stand in the watch's log. Sets IS and NO
  local w
  N_LOOK=$((N_LOOK + 1))
  : > "$OUT/$1.xml" # an old tree must not count for this look
  adb shell "rm -f /sdcard/u.xml; log -p i -t ForgeUat u-look-$N_LOOK-start-; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; log -p i -t ForgeUat u-look-$N_LOOK-end-" >/dev/null 2>&1
  adb pull /sdcard/u.xml "$OUT/$1.xml" >/dev/null 2>&1 || true
  w="$(words "$OUT/$1.xml")"
  IS="$(is_of "$w")"
  NO="$(tr '|' '\n' <<< "$w" | grep -m1 -xE '[0-9] of [0-9]')" || true
  log "look $N_LOOK ($1): $IS $NO"
}
ms_of() { # pattern: the time (ms, the watch's clock) of the first such line in the watch's log, 0 = none
  local t
  t="$(adb logcat -d -v epoch -s ForgeWear:V ForgeUat:V 2>/dev/null | tr -d '\r' | grep -E "$1" | awk 'NR == 1 { printf "%.0f", $1 * 1000 }')" || true
  echo "${t:-0}"
}
now_ms() {
  local t
  t="$(adb shell date +%s 2>/dev/null | tr -dc '0-9')" || true
  echo $((${t:-0} * 1000))
}

adb wait-for-device
adb root || true
sleep 3
adb wait-for-device
if [ "$(adb shell id -u | tr -d '\r')" != "0" ]; then
  echo "::error::adb root is not available on this emulator image"
  exit 1
fi
SDK=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
WANT="1 of 2"
[ "$SDK" -ge 34 ] && WANT="1 of 3" # "Alarms & reminders" is off on a new install from API 34 on
adb shell dumpsys battery unplug || true # a watch on its charger shows a clock over every app
adb shell dumpsys battery set level 82 || true
adb shell settings put system screen_off_timeout 1800000 || true
adb shell input keyevent KEYCODE_WAKEUP || true
adb logcat -G 16M >/dev/null 2>&1 || true

adb uninstall $PKG >/dev/null 2>&1 || true
adb install "$APK" || exit 1 # never -g here: the permissions are what this script is about
if [ "$SDK" -ge 34 ]; then adb shell appops set $PKG SCHEDULE_EXACT_ALARM deny || true; fi # as a new install has it

# With no phone the watch would say "Phone not connected" after some seconds. Only its Data Layer service goes off.
comps=$(adb shell pm query-services --components -a com.google.android.gms.wearable.BIND 2>/dev/null | tr -d '\r' | grep "^$GMS/" || true)
[ -n "$comps" ] || comps=$(adb shell dumpsys package $GMS 2>/dev/null | tr -d '\r' | grep -A4 "com.google.android.gms.wearable.BIND" | grep -o "$GMS/[A-Za-z0-9_.$]*" | sort -u || true)
[ -n "$comps" ] || log "phone check: no Data Layer service found to switch off"
for c in $comps; do adb shell pm disable "$c" >/dev/null 2>&1 || true; done
adb shell am force-stop $GMS 2>/dev/null || true
clean_up() { # the watch as the next script expects it
  adb shell am force-stop $PKG >/dev/null 2>&1 || true
  adb uninstall $PKG >/dev/null 2>&1 || true
  for c in $comps; do adb shell pm enable "$c" >/dev/null 2>&1 || true; done
  adb shell am force-stop $GMS >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
}
trap clean_up EXIT
sleep 3

# ---- one open workout, as the phone's item leaves it on the watch ----
OWNER=$(adb shell stat -c %u:%g $DATA | tr -d '\r')
CTX=$(adb shell ls -Zd $DATA | awk '{print $1}' | tr -d '\r')
NOW=$(now_ms)
cat > /tmp/u-w.xml <<XML
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="active" value="true" />
    <long name="workoutAt" value="$NOW" />
    <long name="workoutSeq" value="$NOW" />
    <long name="restSeq" value="$NOW" />
    <string name="title">Bench Press</string>
    <string name="text">Set 1 of 4</string>
    <string name="done">{"workout":42,"exKey":"b","setKey":"b1","open":false}</string>
    <string name="set">Set 1 of 4</string>
    <string name="last">60 kg × 8</string>
    <string name="goal">62.5 kg × 8</string>
    <string name="accent"></string>
    <boolean name="logFlow" value="true" />
    <boolean name="eOn" value="true" />
    <boolean name="eWOn" value="true" />
    <boolean name="eROn" value="true" />
    <string name="eW">62.5</string>
    <long name="eR" value="8" />
    <string name="eUnit">kg</string>
    <string name="eStep">2.5</string>
    <boolean name="eRpe" value="true" />
    <long name="eRest" value="120" />
    <boolean name="phoneAppSeen" value="true" />
</map>
XML
adb push /tmp/u-w.xml /data/local/tmp/forgeai_watch.xml >/dev/null
adb shell "mkdir -p $DATA/shared_prefs && chown $OWNER $DATA/shared_prefs && chmod 771 $DATA/shared_prefs && chcon $CTX $DATA/shared_prefs"
adb shell "cp /data/local/tmp/forgeai_watch.xml $DATA/shared_prefs/forgeai_watch.xml && chown $OWNER $DATA/shared_prefs/forgeai_watch.xml && chmod 660 $DATA/shared_prefs/forgeai_watch.xml && chcon $CTX $DATA/shared_prefs/forgeai_watch.xml"

# ---- U-first-set ----
adb logcat -c || true
adb shell am start -W -n $ACT -a android.intent.action.VIEW -d mettleup-watch://workout >/dev/null 2>&1 || true
read_n=0
sets=0
bad=""
for i in 1 2 3 4 5 6; do
  t0=$SECONDS
  look u-first-set
  [ "$IS" = "?" ] || read_n=$((read_n + 1))
  case "$IS" in
    set) sets=$((sets + 1)) ;;
    hr|question) bad="${bad:-$IS $NO}" ;;
  esac
  [ $((SECONDS - t0)) -ge 3 ] || sleep $((3 - (SECONDS - t0)))
done
shot u-first-set
if [ -n "$bad" ]; then
  result U-first-set FAIL "the first workout on a new install: a question stands over the set ($bad)"
elif [ "$read_n" -ge 4 ] && [ "$sets" = "$read_n" ]; then
  result U-first-set PASS "the first workout on a new install: $sets looks, each one the set, no question"
else
  result U-first-set INFO "not decided: $read_n of 6 looks could be read, $sets of them the set (last: $IS)"
fi

# ---- U-first-ask ----
SEQ=$(($(now_ms) + 1999))
printf '%s' "{\"seq\":$SEQ,\"logFlow\":true,\"title\":\"\",\"active\":false,\"saved\":true}" > /tmp/u-item.json
adb push /tmp/u-item.json /data/local/tmp/u-item.json >/dev/null
adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/u-item.json)\"" >/dev/null 2>&1 || true
shot u-saved & # beside the first look: "Workout saved" stands 4 seconds
saved=0
got=""
no=""
last="?"
end=$((SECONDS + 40))
while :; do
  look u-first-ask
  [ "$IS" = "?" ] || last="$IS"
  case "$IS" in
    saved) saved=1 ;;
    hr|question) got="$IS"; no="$NO"; break ;;
  esac
  [ "$SECONDS" -ge "$end" ] && break
done
wait
shot u-first-ask
a="$(ms_of "diag .* qa-workout seq $SEQ")"
b="$(ms_of "u-look-$N_LOOK-end-")"
late=0
if [ "$a" != "0" ] && [ "$b" != "0" ]; then late=$((b - a)); fi
if [ "$a" = "0" ]; then
  result U-first-ask INFO "not decided: the item after Finish did not reach the app (last: $last)"
elif [ -n "$got" ] && [ "$late" -gt 0 ] && [ "$late" -lt 3500 ]; then # half a second for a slow cloud watch
  result U-first-ask FAIL "a question was read $late ms after Finish, in the place of \"Workout saved\""
elif [ -n "$got" ] && { [ "$got" != "hr" ] || [ "$no" != "$WANT" ]; }; then
  result U-first-ask FAIL "the first question after Finish is not heart rate with \"$WANT\" (it was: $got, \"$no\")"
elif [ "$saved" = "1" ] && [ -n "$got" ] && [ "$late" -gt 0 ] && [ "$late" -le 20000 ]; then
  result U-first-ask PASS "\"Workout saved\", then the heart rate question with \"$no\", read $late ms after Finish"
else
  result U-first-ask INFO "not decided: \"Workout saved\" read: $saved, question: \"$got\" at $late ms, last screen: $last"
fi
adb logcat -d -s ForgeWear:V ForgeUat:V > "$OUT/logcat-app.txt" 2>/dev/null || true

echo "---- results ----"
cat "$RES"
if [ "$FAILS" -gt 0 ]; then
  echo "::error::First opening on the watch: $FAILS check(s) failed (see first-open/results.txt)"
  exit 1
fi
exit 0
