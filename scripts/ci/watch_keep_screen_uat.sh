#!/usr/bin/env bash
# F191 / R-297 UAT on a Wear OS emulator (wear-build.yml, job "uat"): with the watch's "Always-on
# screen" OFF, an open workout keeps MettleUp in front. The screen turns off, and when it wakes the
# workout screen is back, not the watch face. When the workout ends, the app lets go (no foreground
# service, no "Workout in progress" notice).
#
# No phone exists in CI: the workout is put on the watch by writing the saved state the phone's Data
# Layer message leaves behind (as scripts/ci/watch_video.sh does; needs `adb root`). The workout is
# written so that the phone "went silent" WorkoutLive.CAP_MS ago minus LEFT_S seconds: after LEFT_S
# the watch ends it by itself through the same code that runs when the phone says "ended"
# (WorkoutLive.sync(false)), which is how the "after the workout" half is tested.
#
# Phases:
#   C  control: no workout open. App up, screen off for HOLD_S, wake: what is in front (recorded).
#   A  workout open: the service is in the foreground and the notice is posted; screen off for
#      HOLD_S (checked: Always-on screen off and the screen black while off); wake:
#      MettleUp must be in front, showing the workout.
#   K  the watch follows the phone's items (R-1160, R-1161): one opening for each workout, none with
#      "Open MettleUp on my watch" off, "Rest over" goes with the next set, and HOME during the
#      effort question still sends the set. Runs in the time that A's workout has left.
#   B  workout over: the service and the notice must be gone; screen off for HOLD_S, wake: what is
#      in front (recorded).
# Required (exit 1 if not): A-service, A-notice, A-screen-off, A-front, K-start-off, K-start-on,
# K-start-same, K-over-card, K-done-home, K-done-killed, K-done-rebuild (these seven: INFO when their own set-up failed 3 times
# or the watch gave no answer),
# B-service, B-notice, and K-first-set (R-1164: a set with no numbers on the phone is set with the crown and
# logged; INFO when its own set-up failed 3 times; pictures K-first-set-1 to -3 are read by a person).
#
# Usage: watch_keep_screen_uat.sh <apk> <out-dir>
set -uo pipefail

APK="$1"
OUT="$2"
PKG=com.mettleup.app
ACT=$PKG/com.forgeai.wear.MainActivity
HOLD_S="${HOLD_S:-75}"
LEFT_S="${LEFT_S:-300}"
CAP_MS=$((4 * 60 * 60 * 1000))
mkdir -p "$OUT/shots"
RES="$OUT/results.txt"
: > "$RES"
FAILS=0
log() { echo "[$(date +%H:%M:%S)] $*"; }
shot() { adb shell screencap -p /sdcard/s.png && adb pull /sdcard/s.png "$OUT/shots/$1.png" >/dev/null || true; }
result() { # name PASS|FAIL|INFO text
  echo "$2 $1: $3" | tee -a "$RES"
  if [ "$2" = "FAIL" ]; then FAILS=$((FAILS + 1)); fi
}
front() { # the window that has the focus
  adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -2 | tr -d '\r' | tr '\n' ' '
}
resumed() {
  adb shell dumpsys activity activities 2>/dev/null | grep -E "topResumedActivity|ResumedActivity:" | head -2 | tr -d '\r' | tr '\n' ' '
}
wakefulness() {
  adb shell dumpsys power 2>/dev/null | grep -m1 -E "mWakefulness=" | tr -d '\r' | sed 's/.*mWakefulness=//'
}
service_fg() { # prints "fg", "bg" or "none"; ? = no answer from the watch
  # R-1170: "none" needs an answer. Android writes the line below first in each one; an empty answer is asked again.
  local s i
  for i in 1 2 3 4; do
    s="$(adb shell dumpsys activity services $PKG 2>/dev/null | tr -d '\r')"
    if grep -q "WorkoutService" <<< "$s"; then
      if grep -A30 "WorkoutService" <<< "$s" | grep "isForeground=true" >/dev/null; then echo fg; else echo bg; fi
      return
    fi
    if grep -q "ACTIVITY MANAGER SERVICES" <<< "$s"; then echo none; return; fi
    sleep 1
  done
  echo "?"
}
notif_up() { # id: 1 = this notification of the app is posted, 0 = it is not, ? = no answer from the watch
  # Read into a variable first: under pipefail a `grep -q` that stops early fails the whole pipe.
  # "Not posted" needs a whole answer: Android always writes the first line below before its list of notifications and
  # "Ranking Config:" after it. An empty or cut answer is asked again.
  local n i
  for i in 1 2 3 4; do
    n="$(adb shell dumpsys notification --noredact 2>/dev/null | tr -d '\r')"
    if grep -Eq "NotificationRecord.*pkg=$PKG.*id=$1( |$)" <<< "$n"; then echo 1; return; fi
    if grep -q "Current Notification Manager state" <<< "$n" && grep -q "Ranking Config:" <<< "$n"; then echo 0; return; fi
    sleep 1
  done
  echo "?"
}
notice_up() { notif_up 51004; } # the workout notice
dark() { # 1 if the picture is (nearly) all black: the screen is really off, no dimmed app on it
  python3 - "$1" <<'PY' 2>/dev/null || echo 0
import struct, sys, zlib
d = open(sys.argv[1], "rb").read()
idat = b"".join(d[i + 8:i + 8 + struct.unpack(">I", d[i:i + 4])[0]] for i in range(8, len(d) - 8) if d[i + 4:i + 8] == b"IDAT")
raw = zlib.decompress(idat)
lit = sum(1 for b in raw if b > 40)
print(1 if lit < len(raw) * 0.002 else 0)
PY
}
# Screen off for HOLD_S (Always-on off: the screen must be black), then wake; records what is in front.
off_and_wake() { # phase
  local p="$1"
  adb shell input keyevent KEYCODE_SLEEP
  sleep 4
  local w; w="$(wakefulness)"
  adb shell dumpsys power 2>/dev/null | grep -E "mWakefulness=|Display Power|mScreenOn|state=" | head -8 > "$OUT/$p-power-off.txt"
  echo "$w" > "$OUT/$p-wakefulness-off.txt"
  shot "$p-2-screen-off"
  OFF_DARK="$(dark "$OUT/shots/$p-2-screen-off.png")"
  sleep $((HOLD_S - 4))
  adb shell input keyevent KEYCODE_WAKEUP
  sleep 4
  shot "$p-3-after-wake"
  echo "$(front)" > "$OUT/$p-front-after-wake.txt"
  echo "$(resumed)" >> "$OUT/$p-front-after-wake.txt"
  WAKE_OFF="$w"
}

adb wait-for-device
SDK=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
echo "sdk $SDK" | tee "$OUT/device.txt"
adb shell getprop ro.build.fingerprint | tee -a "$OUT/device.txt"

adb root || true
sleep 3
adb wait-for-device
if [ "$(adb shell id -u | tr -d '\r')" != "0" ]; then
  echo "::error::adb root is not available on this emulator image"
  exit 1
fi

# A real member's watch: off the charger (a charging watch shows its big charging clock over every
# app), the screen times out after 15 s, and the Always-on screen setting is OFF.
adb shell dumpsys battery unplug || true
adb shell dumpsys battery set ac 0 || true
adb shell dumpsys battery set usb 0 || true
adb shell dumpsys battery set status 3 || true
adb shell dumpsys battery set level 82 || true
adb shell svc power stayon false || true
adb shell settings put system screen_off_timeout 15000 || true
{
  echo "== before"; for ns in global secure system; do adb shell settings list $ns | grep -iE "ambient|doze|always|aod|watchface|watch_face|return|timeout|wake|tilt" | sed "s/^/$ns: /"; done
} > "$OUT/settings.txt" 2>&1
# Wear OS keeps its "Always-on screen" switch in global ambient_enabled; doze_always_on is the
# phone-style twin. Both off.
adb shell settings put global ambient_enabled 0 || true
adb shell settings put secure doze_always_on 0 || true
{
  echo "== after"; for ns in global secure system; do adb shell settings list $ns | grep -iE "ambient|doze|always|aod" | sed "s/^/$ns: /"; done
} >> "$OUT/settings.txt" 2>&1
cat "$OUT/settings.txt"
adb shell input keyevent KEYCODE_WAKEUP || true

log "install"
adb install -r -g "$APK" || exit 1
adb shell pm grant $PKG android.permission.BODY_SENSORS || true
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb shell pm grant $PKG android.permission.health.READ_HEART_RATE 2>/dev/null || true
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow || true

DATA=/data/data/$PKG
write_prefs() { # file-on-host name
  adb push "$1" "/data/local/tmp/$2" >/dev/null
  adb shell "cp /data/local/tmp/$2 $DATA/shared_prefs/$2 && chown $OWNER $DATA/shared_prefs/$2 && chmod 660 $DATA/shared_prefs/$2 && chcon $CTX $DATA/shared_prefs/$2"
}

# First open creates the app's data folder; the first-launch questions are marked answered.
adb shell am start -W -n $ACT >/dev/null || true
sleep 5
adb shell am force-stop $PKG
sleep 1
OWNER=$(adb shell stat -c %u:%g $DATA | tr -d '\r')
CTX=$(adb shell ls -Zd $DATA | awk '{print $1}' | tr -d '\r')
adb shell "mkdir -p $DATA/shared_prefs && chown $OWNER $DATA/shared_prefs && chmod 771 $DATA/shared_prefs && chcon $CTX $DATA/shared_prefs"
cat > /tmp/forgeai_watch_ui.xml <<EOF
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="askedHr" value="true" />
    <boolean name="askedNotif" value="true" />
    <boolean name="askedExact" value="true" />
</map>
EOF
write_prefs /tmp/forgeai_watch_ui.xml forgeai_watch_ui.xml

# ---- C: control, no workout ----
log "C: no workout open"
adb shell input keyevent KEYCODE_WAKEUP
adb shell am start -W -n $ACT >/dev/null || true
sleep 6
shot "C-1-app-no-workout"
echo "$(front)" > "$OUT/C-front-before.txt"
off_and_wake C
C_FRONT="$(cat "$OUT/C-front-after-wake.txt")"
if grep -q "$PKG" <<< "$C_FRONT"; then C_APP=1; else C_APP=0; fi
result C-front INFO "no workout, Always-on off, screen off ${HOLD_S}s (watch was $WAKE_OFF), after wake MettleUp in front=$C_APP ($C_FRONT)"
adb shell am force-stop $PKG
sleep 1

# ---- A: a workout open ----
NOW=$(( $(adb shell date +%s | tr -d '\r') * 1000 ))
AT=$((NOW - CAP_MS + LEFT_S * 1000))
END_BY=$((AT + CAP_MS))
cat > /tmp/forgeai_watch.xml <<EOF
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="active" value="true" />
    <long name="workoutAt" value="$AT" />
    <long name="workoutSeq" value="1" />
    <long name="restSeq" value="1" />
    <string name="title">Bench Press</string>
    <string name="text">Set 3 of 4</string>
    <string name="done"></string>
    <string name="set">Set 3 of 4</string>
    <string name="last">60 kg × 8</string>
    <string name="goal">60 kg × 8</string>
    <string name="accent"></string>
    <boolean name="logFlow" value="true" />
    <boolean name="eOn" value="true" />
    <boolean name="eWOn" value="true" />
    <boolean name="eROn" value="true" />
    <string name="eW">60.0</string>
    <long name="eR" value="8" />
    <string name="eUnit">kg</string>
    <string name="eStep">2.5</string>
    <boolean name="eWarm" value="false" />
    <boolean name="eRpe" value="false" />
    <long name="eRest" value="90" />
    <string name="next">Set 3 of 4 · Bench Press</string>
    <boolean name="ringThroughDnd" value="false" />
    <string name="restDone"></string>
    <boolean name="phoneAppSeen" value="true" />
</map>
EOF
cp /tmp/forgeai_watch.xml "$OUT/workout-state.xml"
write_prefs /tmp/forgeai_watch.xml forgeai_watch.xml

log "A: workout open"
adb logcat -c || true
adb shell input keyevent KEYCODE_WAKEUP
adb shell am start -W -n $ACT >/dev/null || true
sleep 1
# Before the app's phone check runs (no phone exists in CI: a few seconds later it says
# "Phone not connected", which is what a real watch shows without its phone).
shot "A-0-workout-screen"
sleep 7
shot "A-1-workout-open"
adb shell dumpsys activity services $PKG > "$OUT/A-services.txt" 2>&1 || true
adb shell dumpsys notification --noredact > "$OUT/A-notifications.txt" 2>&1 || true
S="$(service_fg)"
[ "$S" = "fg" ] && result A-service PASS "WorkoutService runs in the foreground while the workout is open" \
  || result A-service FAIL "WorkoutService is '$S', not in the foreground"
[ "$(notice_up)" = "1" ] && result A-notice PASS "the workout notice (Ongoing Activity, id 51004) is posted" \
  || result A-notice FAIL "no workout notice (id 51004)"
off_and_wake A
# Wear OS reports a screen that is off as "Dozing" too, so the proof is the picture: with Always-on
# screen on, the app's dimmed twin would be drawn; off, the screen is black.
AMB="$(adb shell settings get global ambient_enabled | tr -d '')"
if [ "$AMB" = "0" ] && [ "$OFF_DARK" = "1" ]; then
  result A-screen-off PASS "Always-on screen off (ambient_enabled=0) and the screen was black while off (power: $WAKE_OFF)"
else
  result A-screen-off FAIL "Always-on screen not proven off: ambient_enabled=$AMB, black picture=$OFF_DARK, power $WAKE_OFF"
fi
A_FRONT="$(cat "$OUT/A-front-after-wake.txt")"
if grep -q "$PKG" <<< "$A_FRONT"; then
  result A-front PASS "after ${HOLD_S}s with the screen off, the wake shows MettleUp ($A_FRONT)"
else
  result A-front FAIL "after ${HOLD_S}s with the screen off, the wake shows something else: $A_FRONT"
fi
adb shell dumpsys activity services $PKG > "$OUT/A-services-after-wake.txt" 2>&1 || true

# ---- K: the watch follows the phone (R-1160, R-1161; openspec watch-and-phone-agree, task 4.2) ----
# The phone's items are pushed with `am start --es qaWorkout '<json>'` (MainActivity.qaWorkout, test builds of the
# watch system only), which goes the same way as an item from the phone. "delayMs" lets the item come after HOME, so
# the watch app is out of sight when the workout starts, as on a member's wrist.
# Each step waits for what it needs. A case whose own set-up did not work (the app did not leave the screen before the
# item came, a rest that ended before the app was up) is tried 3 times and is then INFO "not decided", never FAIL.
log "K: the watch follows the phone's items"
adb logcat -G 16M >/dev/null 2>&1 || true
KSEQ=100   # every pushed item gets a higher seq
KMARK=0    # a line of our own in the watch's log: a case reads only what comes after its mark
K_LAST=0   # the workoutStart of the last item that was applied
K_FIRST="" # the workoutStart of K-start-on, used again by K-start-same
K_START=0
K_WHY=""
k_now() { echo $(($(adb shell date +%s | tr -d '\r') * 1000)); }
k_mark() {
  KMARK=$((KMARK + 1))
  adb shell log -p i -t ForgeUat "k-mark-$KMARK-end" || true
}
k_log() { # the watch app's log lines after the last mark, each with its time in seconds first
  adb logcat -d -v epoch -s ForgeWear:V ForgeUat:V 2>/dev/null | tr -d '\r' \
    | awk -v m="k-mark-$KMARK-end" 'on { print } index($0, m) { on = 1 }'
}
k_stop() { # the app is ended before a new case or try. The cloud has no phone, so a set of the case before is still kept:
  # without the rm the next start would send it first, and its late log line would count for the new case (R-1170).
  adb shell am force-stop $PKG
  adb shell rm -f $DATA/shared_prefs/forgeai_watch_done.xml || true
}
k_count() { # pattern: how many of these lines
  local n
  n="$(k_log | grep -cE "$1")" || true
  echo "${n:-0}"
}
k_ms() { # pattern: the time (ms) of the first such line, 0 = none
  local t
  t="$(k_log | grep -E "$1" | awk 'NR == 1 { printf "%.0f", $1 * 1000 }')" || true
  echo "${t:-0}"
}
k_wait() { # seconds condition...: 0 as soon as the condition holds, 1 when the time is up
  local end=$((SECONDS + $1))
  shift
  while :; do
    "$@" && return 0
    [ "$SECONDS" -ge "$end" ] && return 1
    sleep 0.5
  done
}
k_line() { [ "$(k_count "$1")" -ge 1 ]; }
k_front() { # 1 = MettleUp is in front, 0 = something else is, ? = no answer from the watch (asked 3 times)
  local f i
  for i in 1 2 3; do
    f="$(front)"
    if grep -q "$PKG" <<< "$f"; then echo 1; return; fi
    if [ -n "${f// /}" ]; then echo 0; return; fi
    sleep 1
  done
  echo "?"
}
k_in_front() { [ "$(k_front)" = "1" ]; }
k_card() { [ "$(notif_up "$1")" = "1" ]; }
k_no_card() { [ "$(notif_up "$1")" = "0" ]; }
k_front_or_card() { k_in_front || k_card 51003; }
k_left() { k_line 'diag .* stop( |$)' && [ "$(k_front)" = "0" ]; }
k_service() { [ "$(service_fg)" = "fg" ]; }
k_saved() { # 1 = the newest pushed item is in the watch's saved state, 0 = not yet, ? = no answer from the watch
  local x i
  for i in 1 2 3; do
    x="$(adb shell cat $DATA/shared_prefs/forgeai_watch.xml 2>/dev/null | tr -d '\r')"
    if grep -q "name=\"workoutSeq\" value=\"$KSEQ\"" <<< "$x"; then echo 1; return; fi
    if grep -q "</map>" <<< "$x"; then echo 0; return; fi
    sleep 0.3
  done
  echo "?"
}
k_applied() { [ "$(k_saved)" = "1" ]; }
k_item() { # json fields: pushes one item as the phone sends it (ASCII only)
  KSEQ=$((KSEQ + 1))
  printf '{"seq":%d,"title":"Bench Press","last":"60 kg x 8","goal":"60 kg x 8","logFlow":true,%s}' \
    "$KSEQ" "$1" > /tmp/k-item.json
  adb push /tmp/k-item.json /data/local/tmp/k-item.json >/dev/null
  adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/k-item.json)\"" >/dev/null 2>&1 || true
}
k_bring() { # MettleUp in front (an activity start can be held back for 5 s after HOME)
  local i
  adb shell input keyevent KEYCODE_WAKEUP
  for i in 1 2 3 4; do
    adb shell am start -W -n $ACT >/dev/null 2>&1 || true
    if k_wait 6 k_in_front; then return 0; fi
  done
  return 1
}
k_close() { # the phone's item that closes the workout, as the start of a case
  k_item "\"active\":false,\"workoutStart\":$K_LAST"
  k_wait 10 k_applied && k_wait 5 k_no_card 51003
}
k_state() { # workoutAt-ms rest-ends-ms (0 = no rest): check A's workout as the saved state; the app must be stopped
  local rest=""
  if [ "$2" != "0" ]; then
    rest="<long name=\"startedAt\" value=\"$(($2 - 60000))\" /><long name=\"endsAt\" value=\"$2\" />"
  fi
  sed -e "s#name=\"workoutAt\" value=\"[0-9]*\"#name=\"workoutAt\" value=\"$1\"#" -e "s#</map>#$rest</map>#" \
    "$OUT/workout-state.xml" > /tmp/forgeai_watch.xml
  write_prefs /tmp/forgeai_watch.xml forgeai_watch.xml
}
k_timeout() { # ms: the watch's own screen timeout, set until it is really there (R-437: it can jump back)
  local i
  for i in 1 2 3 4 5; do
    adb shell settings put system screen_off_timeout "$1" || true
    sleep 1
    [ "$(adb shell settings get system screen_off_timeout | tr -d '\r')" = "$1" ] && return 0
  done
  return 0
}
k_seen() { # what a FAIL prints: the app in front, this app's notifications, the screen, the last log lines
  echo "in front: $(front); notifications: rest over 51002=$(notif_up 51002), workout started 51003=$(notif_up 51003)," \
    "workout icon 51004=$(notif_up 51004); screen: $(wakefulness); last log lines:" \
    "$(k_log | tail -8 | cut -c1-220 | tr '\n' '|')"
}
k_undecided() { # name proof
  result "$1" INFO "not decided: $K_WHY. $2 proves the rule. ($(k_seen))"
  echo "::warning::Watch UAT $1 was not decided on this watch: $K_WHY"
}
# A workout starts on the phone while MettleUp is out of sight on the watch. Returns 0 when the item came after the
# app had left the screen; 1 = not decided, K_WHY says why.
k_start() { # openOnWatch workoutStart ("new" = a new one for each try)
  local delay
  for delay in 3000 6000 9000; do
    K_WHY="MettleUp did not come to the front before the case"
    k_bring || continue
    K_WHY="the item that closes the workout was not taken"
    k_close || continue
    if [ "$2" = "new" ]; then K_START=$(($(k_now) + KSEQ)); else K_START="$2"; fi
    k_mark
    k_item "\"active\":true,\"text\":\"Set 1 of 4\",\"set\":\"Set 1 of 4\",\"workoutStart\":$K_START,\"openOnWatch\":$1,\"delayMs\":$delay"
    K_WHY="the pushed item did not reach the app"
    k_wait 10 k_line 'diag .* new-intent' || continue
    adb shell input keyevent KEYCODE_HOME
    K_WHY="MettleUp did not leave the screen after HOME"
    k_wait 12 k_left || continue
    K_WHY="the item came before MettleUp had left the screen"
    case "$(k_saved)" in
      0) ;;
      1) continue ;;
      *) K_WHY="no answer from the watch about its saved state"; continue ;;
    esac
    K_WHY="the item was never taken after HOME"
    k_wait $((delay / 1000 + 15)) k_applied || continue
    K_LAST="$K_START"
    K_WHY=""
    return 0
  done
  return 1
}
k_quiet() { # name log-line what: nothing may open, no card may come, and the log says why
  local f c n w
  sleep 7 # the "Workout started" card comes 4 s after a start that could not open the app
  w="$(wakefulness)"
  f="$(k_front)"
  c="$(notif_up 51003)"
  n="$(k_count "$2")"
  shot "$1"
  if [ "$f" = "0" ] && [ "$c" = "0" ] && [ "$n" -ge 1 ]; then
    result "$1" PASS "$3: MettleUp did not open, no \"Workout started\" card, and the log says \"$2\""
  elif [ "$f" = "1" ] && [ "$w" != "Awake" ]; then
    K_WHY="the screen went off by itself during the case ($w), and Wear OS brings an open workout back"
    k_undecided "$1" "WatchLinkTest"
  elif [ "$f" != "1" ] && [ "$c" != "1" ] && [ "$n" -ge 1 ]; then
    K_WHY="no answer from the watch (MettleUp in front=$f, \"Workout started\" card=$c)"
    k_undecided "$1" "WatchLinkTest"
  else
    result "$1" FAIL "$3: MettleUp in front=$f, \"Workout started\" card=$c, log line \"$2\"=$n. $(k_seen)"
  fi
}
# The three starts come in the order off, on, same. With the old code the first one opened the watch and began its 10
# quiet minutes, in which the second one was then missed: this order shows both old faults.
k_timeout 120000 # the screen stays on during a case: when it wakes, Wear OS itself brings an open workout to the front

# Old code: it did not know the switch. MettleUp opened or the card came, and the log line was not there.
log "K-start-off"
if k_start false new; then
  k_quiet K-start-off "workout start: not opened, switch off" "a workout starts with \"Open MettleUp on my watch\" off"
else
  k_undecided K-start-off "WatchLinkTest S2"
fi

# Old code: a workout had just begun on the watch (K-start-off), so its 10-minute rule ignored this one: no MettleUp
# and no card, although this is another workout.
log "K-start-on"
if k_start true new; then
  K_FIRST="$K_START"
  k_wait 15 k_front_or_card
  F="$(k_front)"
  C="$(notif_up 51003)"
  shot "K-start-on"
  if [ "$F" = "1" ] || [ "$C" = "1" ]; then
    result K-start-on PASS "a new workout with the switch on: MettleUp in front=$F, \"Workout started\" card=$C"
  elif [ "$F" = "?" ] || [ "$C" = "?" ]; then
    K_WHY="no answer from the watch (MettleUp in front=$F, \"Workout started\" card=$C)"
    k_undecided K-start-on "WatchLinkTest S1"
  else
    result K-start-on FAIL "a new workout with the switch on: MettleUp did not open and no \"Workout started\" card came in 15 s. $(k_seen)"
  fi
else
  k_undecided K-start-on "WatchLinkTest S1"
fi

# The start time of K-start-on comes once more. Old code: it knew no start time. It was quiet too, but only because of
# the 10 minutes, and never wrote this line, so the check is red there.
log "K-start-same"
if [ -z "$K_FIRST" ]; then
  K_WHY="K-start-on gave no start time to use again"
  k_undecided K-start-same "WatchLinkTest S1"
elif k_start true "$K_FIRST"; then
  k_quiet K-start-same "workout start: not opened, same workout" "the same workout starts a second time"
else
  k_undecided K-start-same "WatchLinkTest S1"
fi

# "Rest over" is up on the watch face, and the phone then names the next set. Old code: only the screen moved on, the
# card 51002 stayed until its own 2 minutes were over. (No closing item first: the saved state is written new here.)
log "K-over-card"
K_OVER=0
for LEFT in 6 12 20; do
  adb shell am force-stop $PKG
  sleep 1
  k_mark
  T="$(k_now)"
  k_state "$T" $((T + LEFT * 1000))
  K_WHY="MettleUp did not come to the front with the saved rest"
  k_bring || continue
  adb shell input keyevent KEYCODE_HOME
  if k_wait $((LEFT + 30)) k_card 51002; then K_OVER=1; break; fi
  K_WHY="the rest was over for more than 5 s before the app was up"
  if k_line 'lost rest dropped'; then continue; fi
  K_WHY="no answer from the watch about its notifications"
  if [ "$(notif_up 51002)" = "?" ]; then continue; fi
  K_OVER=2
  break
done
if [ "$K_OVER" = "1" ]; then
  shot "K-over-card-up"
  K_OK=0
  for i in 1 2 3; do
    k_item "\"active\":true,\"text\":\"Set 4 of 4\",\"set\":\"Set 4 of 4\""
    if k_wait 8 k_applied; then K_OK=1; break; fi
  done
  if [ "$K_OK" = "0" ]; then
    K_WHY="the item with the next set was not taken"
    k_undecided K-over-card "WatchLinkTest R1"
  elif k_wait 5 k_no_card 51002; then
    result K-over-card PASS "\"Rest over\" (51002) was up; the phone named the next set and the card went"
  elif [ "$(notif_up 51002)" = "?" ]; then
    K_WHY="no answer from the watch about its notifications after the next set came"
    k_undecided K-over-card "WatchLinkTest R1"
  else
    result K-over-card FAIL "the phone named the next set, but \"Rest over\" (51002) is still up 5 s later. $(k_seen)"
  fi
  shot "K-over-card-gone"
elif [ "$K_OVER" = "2" ]; then
  result K-over-card FAIL "a rest of $LEFT s ended with MettleUp out of sight and no \"Rest over\" card (51002) came. $(k_seen)"
else
  k_undecided K-over-card "WatchLinkTest R1"
fi

# HOME while the watch asks "How hard was it?". The Done of the test push comes 0.5 s after the item, the question
# closes by itself 4 s later: HOME has to land between the two. Old code: the question's timer died with the screen,
# nothing was sent and no such line came: the set was lost.
# That line is written BEFORE the set goes, and the watch can still refuse it ("set not sent: ..."). So PASS also needs
# the line of the message itself: "/forge/act/done sent", or "/forge/act/done not sent: ..." (no phone in the cloud).
log "K-done-home"
K_MSG='/forge/act/done (sent|not sent: )'
k_in() { # pattern: how many lines of K_LOG, one saved copy of the log, so that no count comes from an empty answer
  local n
  n="$(grep -cE "$1" <<< "$K_LOG")" || true
  echo "${n:-0}"
}
K_DONE=0
for PAUSE in 1.5 1 0.8; do
  k_stop
  sleep 1
  K_WHY="MettleUp did not come to the front before the case"
  k_bring || continue
  sleep 3
  K_WHY="the item that closes the workout was not taken"
  k_close || continue
  K_LAST=$(($(k_now) + KSEQ))
  k_mark
  k_item "\"active\":true,\"text\":\"Set 3 of 4\",\"set\":\"Set 3 of 4\",\"workoutStart\":$K_LAST,\"openOnWatch\":true,\"done\":\"{\\\"setKey\\\":\\\"qa-set-$KSEQ\\\",\\\"workout\\\":$K_LAST}\",\"eOn\":true,\"qaDone\":true"
  K_WHY="the pushed item did not reach the app"
  k_wait 10 k_line 'diag .* new-intent' || continue
  sleep "$PAUSE"
  adb shell input keyevent KEYCODE_HOME
  K_WHY="MettleUp did not leave the screen after HOME"
  k_wait 12 k_line 'diag .* stop( |$)' || continue
  k_wait 3 k_line 'set sent without effort: the screen closed'
  sleep 4 # past the end of the question: a late timer must not send the set a second time
  if k_line 'set sent without effort: the screen closed'; then k_wait 15 k_line "$K_MSG"; fi
  K_LOG="$(k_log)"
  K_N="$(k_in 'set sent without effort: the screen closed')"
  K_SENT="$(k_in "$K_MSG")"
  K_NOT="$(k_in 'ForgeWear *: set not sent')"
  K_GAP=$(($(k_ms 'diag .* stop( |$)') - $(k_ms 'diag .* new-intent')))
  if [ "$K_N" -ge 1 ]; then K_DONE=1; break; fi
  K_WHY="HOME did not land inside the question (the screen closed $K_GAP ms after the item; it has to be 700 to 4300)"
  if [ "$K_GAP" -ge 700 ] && [ "$K_GAP" -le 4300 ]; then K_DONE=1; break; fi
done
shot "K-done-home"
if [ "$K_DONE" = "0" ]; then
  k_undecided K-done-home "SetSenderTest D11"
elif [ "$K_N" = "1" ] && [ "$K_SENT" = "1" ] && [ "$K_NOT" = "0" ]; then
  result K-done-home PASS "HOME during the effort question ($K_GAP ms after the item): the kept set went once, without an effort ($(grep -oE "$K_MSG.*" <<< "$K_LOG" | cut -c1-120))"
else
  K_MISS=""
  [ "$K_N" = "1" ] || K_MISS="$K_MISS the log line for the kept set is there $K_N times, not once;"
  if [ "$K_SENT" = "0" ]; then K_MISS="$K_MISS no line that the message /forge/act/done was sent or tried;"
  elif [ "$K_SENT" != "1" ]; then K_MISS="$K_MISS the message /forge/act/done went $K_SENT times, not once;"; fi
  [ "$K_NOT" = "0" ] || K_MISS="$K_MISS the watch refused the set ($(grep -oE 'set not sent.*' <<< "$K_LOG" | head -1 | cut -c1-120));"
  result K-done-home FAIL "HOME during the effort question ($K_GAP ms after the item):$K_MISS $(k_seen)"
fi
k_log > "$OUT/K-done-home-log.txt" || true

# R-1170: the watch ends MettleUp while it asks "How hard was it?" (an app update, a crash). An app that is ended writes
# no "stop" line, so the case writes its own mark in the watch's log just before. The set was kept at Done: when MettleUp
# opens again it goes, one time, without an effort. Old code: nothing was kept, no such line came, and the set was lost.
# The cloud has no phone, so the set rightly stays kept after this; SetSenderTest proves that it goes once it was sent.
log "K-done-killed"
K_BACK='set sent without effort: the app was ended during the question'
K_DONE=0
for PAUSE in 1.5 1 0.8; do
  k_stop
  sleep 1
  K_WHY="MettleUp did not come to the front before the case"
  k_bring || continue
  sleep 3
  K_WHY="the item that closes the workout was not taken"
  k_close || continue
  K_LAST=$(($(k_now) + KSEQ))
  k_mark
  k_item "\"active\":true,\"text\":\"Set 3 of 4\",\"set\":\"Set 3 of 4\",\"workoutStart\":$K_LAST,\"openOnWatch\":true,\"done\":\"{\\\"setKey\\\":\\\"qa-set-$KSEQ\\\",\\\"workout\\\":$K_LAST}\",\"eOn\":true,\"qaDone\":true"
  K_WHY="the pushed item did not reach the app"
  k_wait 10 k_line 'diag .* new-intent' || continue
  sleep "$PAUSE"
  adb shell "log -p i -t ForgeUat k-kill; am force-stop $PKG"
  K_WHY="the mark of the end of the app is not in the watch's log"
  k_wait 5 k_line 'ForgeUat *: k-kill' || continue
  K_GAP=$(($(k_ms 'ForgeUat *: k-kill') - $(k_ms 'diag .* new-intent')))
  K_WHY="the app was not ended inside the question (it ended $K_GAP ms after the item; it has to be 700 to 4300)"
  if [ "$K_GAP" -lt 700 ] || [ "$K_GAP" -gt 4300 ]; then continue; fi
  K_WHY="MettleUp did not come to the front again after it was ended"
  k_bring || continue
  if k_wait 15 k_line "$K_BACK"; then k_wait 15 k_line "$K_MSG"; fi # its answer can come some seconds later
  sleep 4 # the set must not go a second time
  K_LOG="$(k_log)"
  K_N="$(k_in "$K_BACK")"
  K_SENT="$(k_in "$K_MSG")"
  K_NOT="$(k_in 'ForgeWear *: set not sent')"
  K_DONE=1
  break
done
shot "K-done-killed"
if [ "$K_DONE" = "0" ]; then
  k_undecided K-done-killed "SetSenderTest.theAppIsEndedDuringTheQuestion"
elif [ "$K_N" = "1" ] && [ "$K_SENT" = "1" ] && [ "$K_NOT" = "0" ]; then
  result K-done-killed PASS "the app was ended $K_GAP ms after the item, inside the effort question: at its next start the kept set went once, without an effort ($(grep -oE "$K_MSG.*" <<< "$K_LOG" | cut -c1-120))"
else
  result K-done-killed FAIL "the app was ended $K_GAP ms after the item, inside the effort question: at its next start the line for the kept set is there $K_N times and the message /forge/act/done $K_SENT times (both have to be 1), \"set not sent\" $K_NOT times (it has to be 0). $(k_seen)"
fi
k_log > "$OUT/K-done-killed-log.txt" || true
k_close || true

# The watch rebuilds MettleUp's screen while it asks "How hard was it?" (scenario D8). A small step of the watch's text
# size makes that rebuild on every version (the same path as a new language, or as the app's own repair of a black
# screen); it is no test of large text, and it is put back after the case. The question must live on in the new screen
# and close by itself, 4 s after Done: the set goes one time, not at the rebuild and not two times. Without the
# hand-over (keptLogUi, onStop's "rebuild") the set is lost, or goes at once with the line "the screen closed".
log "K-done-rebuild"
K_MADE='diag .* create restored'
K_FONT="$(adb shell settings get system font_scale | tr -d '\r')" || true
grep -qE '^[0-9.]+$' <<< "$K_FONT" || K_FONT=1.0
K_STEP=1.1
[ "$K_FONT" != "1.1" ] || K_STEP=1.0
K_DONE=0
for PAUSE in 1 0.7 0.4; do
  k_stop
  adb shell settings put system font_scale "$K_FONT" || true
  sleep 2
  K_WHY="MettleUp did not come to the front before the case"
  k_bring || continue
  sleep 3
  K_WHY="the item that closes the workout was not taken"
  k_close || continue
  K_LAST=$(($(k_now) + KSEQ))
  k_mark
  k_item "\"active\":true,\"text\":\"Set 3 of 4\",\"set\":\"Set 3 of 4\",\"workoutStart\":$K_LAST,\"openOnWatch\":true,\"done\":\"{\\\"setKey\\\":\\\"qa-set-$KSEQ\\\",\\\"workout\\\":$K_LAST}\",\"eOn\":true,\"qaDone\":true"
  K_WHY="the pushed item did not reach the app"
  k_wait 10 k_line 'diag .* new-intent' || continue
  sleep "$PAUSE"
  adb shell settings put system font_scale "$K_STEP" || true
  K_WHY="the watch did not rebuild MettleUp's screen"
  k_wait 12 k_line "$K_MADE" || continue
  shot "K-done-rebuild"
  k_wait 20 k_line "$K_MSG"
  sleep 5 # a second timer must not send the set again
  K_LOG="$(k_log)"
  K_N="$(k_in 'set sent without effort: the screen closed')"
  K_SENT="$(k_in "$K_MSG")"
  K_NOT="$(k_in 'ForgeWear *: set not sent')"
  K_FROM="$(k_ms 'diag .* new-intent')"
  K_GAP=$(($(k_ms "$K_MADE") - K_FROM))
  K_WHY="the rebuild did not land inside the question (the new screen came $K_GAP ms after the item; it has to be 700 to 4000)"
  if [ "$K_GAP" -ge 700 ] && [ "$K_GAP" -le 4000 ]; then K_DONE=1; break; fi
done
adb shell settings put system font_scale "$K_FONT" || true
if [ "$K_DONE" = "0" ]; then
  k_undecided K-done-rebuild "SetSenderTest theKeptSetSurvivesARebuild"
else
  K_AT=0
  if [ "$K_SENT" != "0" ]; then K_AT=$(($(grep -E "$K_MSG" <<< "$K_LOG" | awk 'NR == 1 { printf "%.0f", $1 * 1000 }') - K_FROM)); fi
  if [ "$K_N" = "0" ] && [ "$K_SENT" = "1" ] && [ "$K_NOT" = "0" ] && [ "$K_AT" -ge 4300 ]; then
    result K-done-rebuild PASS "the screen was rebuilt $K_GAP ms after the item, inside the effort question: the question went on, and the set went once, $K_AT ms after the item"
  else
    result K-done-rebuild FAIL "the screen was rebuilt $K_GAP ms after the item, inside the effort question: the set went $K_SENT times (it has to be once), $K_AT ms after the item (it has to be 4300 or more), the line \"the screen closed\" is there $K_N times and \"set not sent\" $K_NOT times (both have to be 0). $(k_seen)"
  fi
fi
k_log > "$OUT/K-done-rebuild-log.txt" || true

# ---- K-first-set (R-1164; openspec watch-first-sets, design.md section 8, list L): a set with no numbers on the phone.
# Push 1: empty boxes, a grey Done, "Set weight and reps first" (picture 1). Push 2: the crown sets 60 kg and 8 reps
# (picture 2, Done is lit). Push 3: Done, "How hard was it?" with "60 kg x 8" (picture 3).
# Picture 3 is taken 0.7 s after the item, and HOME follows at once: the app writes "set sent without effort: the screen
# closed" ONLY when the question is on the screen at that moment, so this line proves the question. A Done that stays
# grey asks nothing and writes nothing. No line at all is never a PASS.
# With no phone the watch says "Phone not connected" after 3 s in place of the set. As in watch_feel.sh, only the Data
# Layer service of Google Play services is switched off for this case, and on again after it.
log "K-first-set"
KF_MSG='/forge/act/done (sent|not sent: )'
KF_GMS=com.google.android.gms
KF_SIZE="$(adb shell wm size | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1)" || true
[ -n "$KF_SIZE" ] || KF_SIZE=384x384
KF_TAP="$((${KF_SIZE%x*} / 2)) $((${KF_SIZE#*x} * 6 / 100))" # an empty strip at the top: a tap there only wakes
kf_wake() { # a wake key does not brighten a screen that the app dimmed itself; a touch does (it is not a tap on a button)
  adb shell input keyevent KEYCODE_WAKEUP
  adb shell input tap $KF_TAP
  sleep 2
}
kf_in() { # pattern: how many lines of KF_LOG
  local n
  n="$(grep -cE "$1" <<< "$KF_LOG")" || true
  echo "${n:-0}"
}
k_stop
adb emu sensor set acceleration 0:1.2:9.7 >/dev/null 2>&1 || true # face up: a wrist that hangs down dims the screen
KF_COMPS="$(adb shell pm query-services --components -a $KF_GMS.wearable.BIND 2>/dev/null | tr -d '\r' | grep "^$KF_GMS/")" || true
[ -n "$KF_COMPS" ] || KF_COMPS="$(adb shell dumpsys package $KF_GMS 2>/dev/null | tr -d '\r' | grep -A4 "$KF_GMS.wearable.BIND" \
  | grep -o "$KF_GMS/[A-Za-z0-9_.$]*" | sort -u)" || true
KF_OFF=0
[ -n "$KF_COMPS" ] && KF_OFF=1
for c in $KF_COMPS; do
  KF_SAID="$(adb shell pm disable "$c" 2>&1 | tr -d '\r')" || true
  log "phone check off: $c -> $KF_SAID"
  grep -q "new state: disabled" <<< "$KF_SAID" || KF_OFF=0
done
KF_DONE=0
KF_LOG=""
KF_OPEN=0
KF_SENT=0
KF_NOT=0
KF_GAP=0
K_WHY="the phone check could not be switched off, so \"Phone not connected\" would hide the set"
for i in 1 2 3; do
  [ "$KF_OFF" = "1" ] || break
  k_stop
  sleep 1
  K_WHY="MettleUp did not come to the front before the case"
  k_bring || continue
  sleep 3
  K_WHY="the item that closes the workout was not taken"
  k_close || continue
  K_LAST=$(($(k_now) + KSEQ))
  KF_ITEM="\"last\":\"\",\"goal\":\"\",\"active\":true,\"text\":\"Set 1 of 3\",\"set\":\"Set 1 of 3\",\"workoutStart\":$K_LAST,\"openOnWatch\":true,\"done\":\"{\\\"setKey\\\":\\\"qa-first-$KSEQ\\\",\\\"workout\\\":$K_LAST,\\\"open\\\":true}\",\"eOn\":true,\"eEmpty\":true"
  kf_wake
  k_item "$KF_ITEM"
  K_WHY="the item with the empty set was not taken"
  k_wait 10 k_applied || continue
  sleep 1
  shot "K-first-set-1-empty"
  KF_TURNED=0
  for j in 1 2; do
    kf_wake
    k_mark
    k_item "$KF_ITEM,\"qaDial\":true"
    k_wait 10 k_line 'ForgeWear *: qa-dial ' || true
    if k_line 'ForgeWear *: qa-dial turned'; then KF_TURNED=1; break; fi
  done
  K_WHY="the crown was not turned: the screen was dim, or the item did not reach the app"
  [ "$KF_TURNED" = "1" ] || continue
  sleep 1
  shot "K-first-set-2-numbers"
  kf_wake
  adb shell rm -f /sdcard/kf3.png
  k_mark
  k_item "$KF_ITEM,\"qaDone\":true"
  K_WHY="the item with Done did not reach the app"
  k_wait 10 k_line 'diag .* new-intent' || continue
  sleep 0.7
  adb shell "screencap -p /sdcard/kf3.png; input keyevent KEYCODE_HOME"
  K_WHY="MettleUp did not leave the screen after HOME"
  k_wait 12 k_line 'diag .* stop( |$)' || continue
  k_wait 15 k_line "$KF_MSG" || true
  KF_LOG="$(k_log)" # one saved copy, so that no count comes from an empty answer
  KF_OPEN="$(kf_in 'set sent without effort: the screen closed')"
  KF_SENT="$(kf_in "$KF_MSG")"
  KF_NOT="$(kf_in 'ForgeWear *: set not sent')"
  KF_GAP=$(($(k_ms 'diag .* stop( |$)') - $(k_ms 'diag .* new-intent')))
  if [ "$KF_NOT" -ge 1 ]; then KF_DONE=1; break; fi
  if [ "$KF_OPEN" -ge 1 ]; then
    K_WHY="no line in 15 s that the message /forge/act/done was sent or tried (this case switched the phone link off)"
    [ "$KF_SENT" -ge 1 ] || continue
    rm -f "$OUT/shots/K-first-set-3-question.png"
    adb pull /sdcard/kf3.png "$OUT/shots/K-first-set-3-question.png" >/dev/null 2>&1 || true
    K_WHY="there is no picture of the question, or it is black"
    [ -s "$OUT/shots/K-first-set-3-question.png" ] || continue
    [ "$(dark "$OUT/shots/K-first-set-3-question.png")" = "0" ] || continue
    KF_DONE=1
    break
  fi
  K_WHY="HOME did not land inside the question (the screen closed $KF_GAP ms after the item; it has to be 1000 to 4300)"
  if [ "$KF_SENT" = "0" ] && [ "$KF_GAP" -ge 1000 ] && [ "$KF_GAP" -le 4300 ]; then KF_DONE=1; break; fi
done
if [ "$KF_DONE" = "0" ]; then
  k_undecided K-first-set "FirstSetPathTest"
elif [ "$KF_OPEN" = "1" ] && [ "$KF_SENT" = "1" ] && [ "$KF_NOT" = "0" ]; then
  result K-first-set PASS "empty boxes, 60 kg and 8 reps with the crown, Done: the effort question was on the screen and the set went once. Read the pictures K-first-set-1 to -3"
else
  result K-first-set FAIL "after 60 kg and 8 reps with the crown and Done: effort question on the screen=$KF_OPEN, message /forge/act/done=$KF_SENT, refused by the watch=$KF_NOT (each has to be 1, 1, 0; the screen closed $KF_GAP ms after the item). $(k_seen)"
fi
k_log > "$OUT/K-first-set-log.txt" || true
k_stop
for c in $KF_COMPS; do
  log "phone check on: $c -> $(adb shell pm enable "$c" 2>&1 | tr -d '\r')"
done
adb shell am force-stop $KF_GMS 2>/dev/null || true
adb emu sensor set acceleration 0:9.7:0.8 >/dev/null 2>&1 || true
sleep 3

# Check A's workout back, with its old end time, for check B. When less than 45 s of it are left (a case needed more
# tries), it ends 45 s from now: B needs a workout that is really open first.
k_stop
sleep 1
T="$(k_now)"
if [ $((END_BY - T)) -lt 45000 ]; then
  AT=$((T - CAP_MS + 45000))
  END_BY=$((AT + CAP_MS))
fi
k_state "$AT" 0
k_timeout 15000
k_bring || true
if k_wait 20 k_service; then
  result K-restore INFO "check A's workout is open again (WorkoutService in the foreground), its end is $(((END_BY - $(k_now)) / 1000)) s away"
else
  result K-restore INFO "check A's workout was put back, but WorkoutService is '$(service_fg)': check B then proves less"
  echo "::warning::Watch UAT K-restore: WorkoutService was not in the foreground before check B"
fi

# ---- B: the workout is over ----
log "B: waiting for the workout to end (the phone's silence runs out)"
while :; do
  T=$(( $(adb shell date +%s | tr -d '\r') * 1000 ))
  [ "$T" -ge $((END_BY + 15000)) ] && break
  sleep 5
done
adb shell input keyevent KEYCODE_WAKEUP
sleep 3
shot "B-1-workout-over"
adb shell dumpsys activity services $PKG > "$OUT/B-services.txt" 2>&1 || true
adb shell dumpsys notification --noredact > "$OUT/B-notifications.txt" 2>&1 || true
S="$(service_fg)"
case "$S" in
  none) result B-service PASS "after the workout WorkoutService is gone" ;;
  "?") result B-service FAIL "no answer from the watch about its services (asked 4 times)" ;;
  *) result B-service FAIL "after the workout WorkoutService is still '$S'" ;;
esac
case "$(notice_up)" in
  0) result B-notice PASS "after the workout the notice is gone" ;;
  1) result B-notice FAIL "after the workout the notice (id 51004) is still posted" ;;
  *) result B-notice FAIL "no answer from the watch about its notifications (asked 4 times)" ;;
esac
off_and_wake B
B_FRONT="$(cat "$OUT/B-front-after-wake.txt")"
if grep -q "$PKG" <<< "$B_FRONT"; then B_APP=1; else B_APP=0; fi
result B-front INFO "workout over, screen off ${HOLD_S}s (watch was $WAKE_OFF), after wake MettleUp in front=$B_APP ($B_FRONT)"

adb logcat -d > "$OUT/logcat.txt" || true
grep -E "ForgeWear|ActivityTaskManager|WindowManager.*mettleup" "$OUT/logcat.txt" | tail -400 > "$OUT/logcat-app.txt" || true
echo "---- results ----"
cat "$RES"
ls -la "$OUT/shots"
if [ "$FAILS" -gt 0 ]; then
  echo "::error::Watch UAT: $FAILS required check(s) failed (see results.txt)"
  exit 1
fi
