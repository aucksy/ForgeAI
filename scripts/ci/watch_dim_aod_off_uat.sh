#!/usr/bin/env bash
# R-442 UAT on a Wear OS emulator (wear-build.yml, job "uat"): the owner's real case. The watch's
# "Always-on display" is OFF (global ambient_enabled 0 + secure doze_always_on 0), and during a workout
# MettleUp must DIM, not go black, like the watch's own exercise app. With Always-on off the watch gives
# no app its dim state, so MettleUp keeps the screen on and dims it itself (SelfDim.kt): lowest brightness
# and the black dim screens after the watch's timeout or a wrist down; bright on a tap, the crown or a
# wrist raise; the screen is let go (fully off) when the workout ends.
#
# Read from: the app's diary lines in logcat ("ForgeWear: diag ... self-dim-*", AmbientDiag.note), the
# window's flags and brightness (dumpsys window: KEEP_SCREEN_ON, sbrt=), the watch's power state
# (dumpsys power mWakefulness: Awake = screen on), and the pictures (a dimmed screen is not all black).
# The wrist is moved with the emulator's accelerometer (adb emu sensor set acceleration x:y:z).
#
# Required (exit 1 if not): C-aod-off (control: Always-on really off here), D-keep, D-timeout, D-touch,
# D-tap-safe, D-wrist-down, D-wrist-up, D-rest-end, D-leave, D-setting, D-saver (when the emulator enters
# Battery Saver; INFO when it cannot), D-end, D-no-workout, and the battery guard: D-idle, D-idle-touch,
# D-idle-off, D-idle-wake (no input for the idle wait lets the screen go; QA-only key shortens 12 min to 40 s),
# and R-636: D-change, D-change-same, D-change-rehold (a workout that keeps changing on the phone holds the
# screen; no change for the idle wait lets it go; a change holds it again), D-paused, D-paused-why,
# D-paused-resume (a paused workout is held until the idle wait, never let go at once), D-dim-heart (the dim
# rest screen shows the heart rate; INFO only when its screen cannot be read), and T-draws (R-1163: the bright
# rest screen draws 5 to 25 pictures in 10 s, so about one a second, and FAIL above 25; INFO when the watch gave
# no answer, the bright rest was not on screen, or it drew fewer than 5: the screen may be off).
#
# Usage: watch_dim_aod_off_uat.sh <apk> <out-dir>
set -uo pipefail

APK="$1"
OUT="$2"
PKG=com.mettleup.app
ACT=$PKG/com.forgeai.wear.MainActivity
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
diag() { adb logcat -d -s ForgeWear:I 2>/dev/null | tr -d '\r' | grep " diag " || true; }
count() { local n; n="$(diag | grep -cE "$1")" || true; echo "${n:-0}"; }
front() { adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'; }
awake() { adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -m1 -oE "mWakefulness=[A-Za-z]+" | sed 's/mWakefulness=//'; }
win() { # MettleUp's window block in dumpsys window (flags, brightness)
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' |
    awk '/Window #[0-9]+/{f=($0 ~ /com\.mettleup\.app\/com\.forgeai\.wear\.MainActivity/)} f'
}
keep_on() { if win | grep -q "KEEP_SCREEN_ON"; then echo 1; else echo 0; fi; }
dim_brightness() { if win | grep -qE "sbrt=0\.0"; then echo 1; else echo 0; fi; }
dark() { # 1 if the picture is (nearly) all black
  python3 - "$1" <<'PY' 2>/dev/null || echo 0
import struct, sys, zlib
d = open(sys.argv[1], "rb").read()
idat = b"".join(d[i + 8:i + 8 + struct.unpack(">I", d[i:i + 4])[0]] for i in range(8, len(d) - 8) if d[i + 4:i + 8] == b"IDAT")
raw = zlib.decompress(idat)
lit = sum(1 for b in raw if b > 40)
print(1 if lit < len(raw) * 0.002 else 0)
PY
}
face_up() { adb emu sensor set acceleration 0:1.2:9.7 >/dev/null 2>&1 || true; }
arm_down() { adb emu sensor set acceleration 0:9.7:0.8 >/dev/null 2>&1 || true; }
wait_for() { # pattern base seconds: wait until more diary lines match pattern than base (counted BEFORE the action)
  local pat="$1" b="$2" secs="$3" i
  for i in $(seq 1 "$secs"); do
    sleep 1
    if [ "$(count "$pat")" -gt "$b" ]; then echo 1; return; fi
  done
  echo 0
}
bring_app() {
  local i
  adb shell input keyevent KEYCODE_WAKEUP
  for i in 1 2 3 4; do
    adb shell am start -W -n $ACT >/dev/null 2>&1 || true
    sleep 4
    if front | grep -q "$PKG"; then return 0; fi
    sleep 3
  done
  echo "MettleUp not in front after 4 starts: $(front)"
}
aod() { # 0|1: the watch's Always-on display
  adb shell settings put global ambient_enabled "$1" || true
  adb shell settings put secure doze_always_on "$1" || true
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

# The owner's watch: off the charger, 15 s screen timeout, Always-on display OFF, Battery Saver off.
adb shell dumpsys battery unplug || true
adb shell dumpsys battery set ac 0 || true
adb shell dumpsys battery set usb 0 || true
adb shell dumpsys battery set status 3 || true
adb shell dumpsys battery set level 82 || true
adb shell svc power stayon false || true
adb shell cmd power set-mode 0 >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 15000 || true
aod 0
face_up
adb shell input keyevent KEYCODE_WAKEUP || true

log "install"
adb install -r -g "$APK" || exit 1
adb shell pm grant $PKG android.permission.BODY_SENSORS || true
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb shell pm grant $PKG android.permission.health.READ_HEART_RATE 2>/dev/null || true
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow || true

DATA=/data/data/$PKG
adb shell am start -W -n $ACT >/dev/null || true
sleep 5
adb shell am force-stop $PKG
sleep 1
OWNER=$(adb shell stat -c %u:%g $DATA | tr -d '\r')
CTX=$(adb shell ls -Zd $DATA | awk '{print $1}' | tr -d '\r')
adb shell "mkdir -p $DATA/shared_prefs && chown $OWNER $DATA/shared_prefs && chmod 771 $DATA/shared_prefs && chcon $CTX $DATA/shared_prefs"
write_prefs() { # file-on-host name
  adb push "$1" "/data/local/tmp/$2" >/dev/null
  adb shell "cp /data/local/tmp/$2 $DATA/shared_prefs/$2 && chown $OWNER $DATA/shared_prefs/$2 && chmod 660 $DATA/shared_prefs/$2 && chcon $CTX $DATA/shared_prefs/$2"
}
ui_prefs() { # [qa-idle-ms]: the first-launch screens answered; + the QA-only short idle wait (SelfDim.QA_IDLE_KEY)
  {
    echo "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>"
    echo "<map>"
    echo "    <boolean name=\"askedHr\" value=\"true\" />"
    echo "    <boolean name=\"askedNotif\" value=\"true\" />"
    echo "    <boolean name=\"askedExact\" value=\"true\" />"
    if [ -n "${1:-}" ]; then echo "    <long name=\"qaIdleReleaseMs\" value=\"$1\" />"; fi
    echo "</map>"
  } > /tmp/forgeai_watch_ui.xml
  write_prefs /tmp/forgeai_watch_ui.xml forgeai_watch_ui.xml
}
ui_prefs

now_ms() { echo $(( $(adb shell date +%s | tr -d '\r') * 1000 )); }
# The saved workout (as the phone's message leaves it). $1 rest end ms (0 = none); $2 when the phone last
# spoke (ms); $3 "log" = the watch-logging screens (a tap on the rest's bottom line ends it), else the glance screens;
# $4 the phone's set line (default "Set 3 of 4"; "Paused · ..." = the workout timer paused on the phone).
workout_state() {
  local now
  now="$(now_ms)"
  {
    echo "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>"
    echo "<map>"
    echo "    <boolean name=\"active\" value=\"true\" />"
    echo "    <long name=\"workoutAt\" value=\"$2\" />"
    echo "    <long name=\"workoutSeq\" value=\"1\" />"
    echo "    <long name=\"restSeq\" value=\"1\" />"
    echo "    <string name=\"title\">Bench Press</string>"
    echo "    <string name=\"text\">${4:-Set 3 of 4}</string>"
    echo "    <string name=\"done\"></string>"
    echo "    <string name=\"set\">Set 3 of 4</string>"
    echo "    <string name=\"last\">60 kg × 8</string>"
    echo "    <string name=\"goal\">60 kg × 8</string>"
    echo "    <string name=\"accent\"></string>"
    echo "    <string name=\"next\">Set 3 of 4 · Bench Press</string>"
    echo "    <boolean name=\"ringThroughDnd\" value=\"false\" />"
    echo "    <string name=\"restDone\"></string>"
    echo "    <boolean name=\"phoneAppSeen\" value=\"true\" />"
    if [ "${3:-}" = "log" ]; then echo "    <boolean name=\"logFlow\" value=\"true\" />"; fi
    if [ "$1" != "0" ]; then
      echo "    <long name=\"startedAt\" value=\"$now\" />"
      echo "    <long name=\"endsAt\" value=\"$1\" />"
    fi
    echo "</map>"
  } > /tmp/forgeai_watch.xml
  write_prefs /tmp/forgeai_watch.xml forgeai_watch.xml
}
rest_saved() { if adb shell cat $DATA/shared_prefs/forgeai_watch.xml 2>/dev/null | grep -q 'name="endsAt"'; then echo 1; else echo 0; fi; }
fresh_workout() { # rest-end-ms workoutAt-ms [log] [set line]
  adb shell am force-stop $PKG
  sleep 1
  workout_state "$1" "$2" "${3:-}" "${4:-}"
  face_up
  bring_app
}
# The screen timeout again (one API 35 image reset it to "never", run 42770521482).
for i in 1 2 3 4 5; do
  adb shell settings put system screen_off_timeout 15000 || true
  sleep 1
  TO="$(adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -oE 'mScreenOffTimeoutSetting=[0-9]+' | head -1)"
  [ "$TO" = "mScreenOffTimeoutSetting=15000" ] && break
done
result D-timeout-setting INFO "screen timeout: $TO; Always-on: global $(adb shell settings get global ambient_enabled | tr -d '\r'), secure $(adb shell settings get secure doze_always_on | tr -d '\r')"

NOW="$(now_ms)"
adb logcat -c || true
fresh_workout $((NOW + 25 * 60 * 1000)) $((NOW - 60000))
shot "0-workout-open"

# ---- D-keep: the app holds the screen (it will dim it itself) ----
sleep 2
K="$(keep_on)"
ON="$(count 'self-dim-on')"
if [ "$K" = "1" ] && [ "$ON" -ge 1 ]; then
  result D-keep PASS "workout open, Always-on off: MettleUp keeps the screen on to dim it itself (KEEP_SCREEN_ON, diary self-dim-on)"
else
  result D-keep FAIL "KEEP_SCREEN_ON=$K, self-dim-on lines=$ON ($(diag | tail -3 | tr '\n' ' '))"
fi
# R-557 (14 Nov 2026): every wake writes the app's check with each input (his diary had ~20 wakes and no line
# saying whether the screen was held). This wake: held, workout open, in front, Always-on off, Battery Saver off.
WHY="$(count 'self-dim-why resume hold=1 workout=1 front=1 aod=0 saver=0 blacked=0 paused=0 quiet=0')"
if [ "$WHY" -ge 1 ]; then
  result D-why PASS "the wake wrote why it holds the screen (self-dim-why resume hold=1 workout=1 front=1 aod=0 saver=0 ...)"
else
  result D-why FAIL "no self-dim-why hold=1 line for the wake ($(diag | grep -E 'self-dim-why' | tail -2 | tr '\n' ' '))"
fi

# ---- D-timeout: the watch's 15 s timeout passes: dimmed, not black ----
log "D-timeout"
B="$(count 'self-dim-enter timeout')"
AB="$(count 'ambient-enter')"
sleep 22
shot "D-timeout-dim"
W="$(awake)"
D="$(dark "$OUT/shots/D-timeout-dim.png")"
BR="$(dim_brightness)"
if [ "$(count 'self-dim-enter timeout')" -gt "$B" ] && [ "$W" = "Awake" ] && [ "$D" = "0" ] && [ "$BR" = "1" ]; then
  result D-timeout PASS "after the 15 s timeout the workout screen DIMMED (screen on: $W, lowest brightness, dim screen drawn), not black"
else
  result D-timeout FAIL "after the timeout: self-dim-enter=$(count 'self-dim-enter timeout') (was $B), power=$W, black=$D, low brightness=$BR"
fi
result D-timeout-ambient INFO "the watch's own dim state was not used: ambient-enter $AB -> $(count 'ambient-enter')"
win > "$OUT/D-timeout-window.txt"

# ---- D-touch + D-tap-safe: a tap brightens and presses nothing ----
# F378 (R-1173): the bottom line of the logging rest screen ("Next: ...") ends the rest; Skip is gone. A tap on the line
# while dimmed must only brighten (the rest stays); the same tap when bright ends the rest. Between the two, one bright
# tap on the old place of Skip (y 351 of 456, now the row of the two numbers): the rest must go on. So one run proves
# both: the line ends the rest, and this check sees a tap that does not.
rest_now() { # 1 = the watch's saved state has a rest, 0 = it has none, ? = no answer from the watch (asked 3 times)
  local x i
  for i in 1 2 3; do
    x="$(adb shell cat $DATA/shared_prefs/forgeai_watch.xml 2>/dev/null | tr -d '\r')"
    if grep -q 'name="endsAt"' <<< "$x"; then echo 1; return; fi
    if grep -q '</map>' <<< "$x"; then echo 0; return; fi
    sleep 0.5
  done
  echo "?"
}
bright_tap() { # x y: a tap on the bright screen. 0 = it was a real tap, 1 = the screen was dim 3 times (the tap only woke it)
  local i b
  for i in 1 2 3; do
    b="$(count 'self-dim-exit touch')"
    adb shell input tap "$1" "$2"
    sleep 1
    [ "$(count 'self-dim-exit touch')" = "$b" ] && return 0
  done
  return 1
}
log "D-touch"
NOW="$(now_ms)"
fresh_workout $((NOW + 10 * 60 * 1000)) $((NOW - 60000)) log
SIZE="$(adb shell wm size | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1)"
WPX="${SIZE%x*}"
SX=$((228 * WPX / 456))
SY=$((275 * WPX / 456))
OLD_SY=$((351 * WPX / 456)) # where Skip was
shot "D-touch-bright-before"
sleep 20
shot "D-touch-dim"
B="$(count 'self-dim-exit touch')"
adb shell input tap "$SX" "$SY"
sleep 2
shot "D-touch-woken"
WOKE=0
[ "$(count 'self-dim-exit touch')" -gt "$B" ] && WOKE=1
if [ "$WOKE" = "1" ] && [ "$(dim_brightness)" = "0" ]; then
  result D-touch PASS "a tap on the dim screen made it bright (brightness back to the watch's)"
else
  result D-touch FAIL "tap on the dim screen: self-dim-exit touch $B -> $(count 'self-dim-exit touch'), still low brightness=$(dim_brightness)"
fi
KEPT="$(rest_now)"
if [ "$WOKE" != "1" ]; then
  result D-tap-safe INFO "not decided: the screen was not dim when the first tap came (see D-touch)"
elif [ "$KEPT" = "0" ]; then
  result D-tap-safe FAIL "the tap that woke the dim screen ended the rest (the tap at $SX,$SY was counted)"
elif [ "$KEPT" != "1" ]; then
  result D-tap-safe INFO "not decided: no answer from the watch about its saved rest after the waking tap"
else
  OLD_TAP=0
  bright_tap "$SX" "$OLD_SY" && OLD_TAP=1
  OLD_KEPT="$(rest_now)"
  ENDED="$OLD_KEPT"
  if [ "$OLD_KEPT" = "1" ]; then
    # Up to 3 bright taps on the line; each one gets 5 s to end the rest.
    LINE_TAPS=0
    for i in 1 2 3; do
      bright_tap "$SX" "$SY" && LINE_TAPS=$((LINE_TAPS + 1))
      for j in 1 2 3 4 5; do
        ENDED="$(rest_now)"
        [ "$ENDED" = "0" ] && break 2
        sleep 1
      done
    done
  fi
  TAP_FRONT="$(front)"
  shot "D-touch-line-bright"
  if [ "$OLD_KEPT" = "0" ]; then
    result D-tap-safe FAIL "a bright tap on the old place of Skip ($SX,$OLD_SY), which is the row of the two numbers now, ended the rest"
  elif [ "$OLD_KEPT" = "1" ] && [ "$ENDED" = "0" ] && [ "$OLD_TAP" = "1" ]; then
    result D-tap-safe PASS "the waking tap on the line did NOT end the rest; a bright tap on the old place of Skip ($SX,$OLD_SY) did not end it; the bright tap on the line ($SX,$SY) did"
  elif [ "$OLD_KEPT" = "1" ] && [ "$ENDED" = "0" ]; then
    result D-tap-safe INFO "the waking tap did not end the rest and the bright tap on the line ($SX,$SY) did; the tap on the old place of Skip was not decided (the screen was dim each time)"
  elif [ "$ENDED" = "1" ] && [ "$LINE_TAPS" -ge 1 ] && grep -q "$PKG" <<< "$TAP_FRONT"; then
    result D-tap-safe FAIL "the bright tap at $SX,$SY did not end the rest ($LINE_TAPS bright taps, 5 s each: picture D-touch-line-bright)"
  else
    result D-tap-safe INFO "not decided: saved rest after the old place=$OLD_KEPT, after the line=$ENDED, in front: $TAP_FRONT"
  fi
fi

# ---- D-wrist: arm down dims within ~2 s, a raise brightens ----
log "D-wrist"
NOW="$(now_ms)"
fresh_workout $((NOW + 25 * 60 * 1000)) $((NOW - 60000))
sleep 3
B="$(count 'self-dim-enter wrist-down')"
arm_down
G="$(wait_for 'self-dim-enter wrist-down' "$B" 6)"
shot "D-wrist-down"
DW="$(dark "$OUT/shots/D-wrist-down.png")"
if [ "$G" = "1" ] && [ "$(awake)" = "Awake" ] && [ "$DW" = "0" ]; then
  result D-wrist-down PASS "wrist down: dimmed within seconds (not black, screen on)"
else
  result D-wrist-down FAIL "wrist down: self-dim-enter wrist-down=$G, power=$(awake), black=$DW"
fi
B="$(count 'self-dim-exit wrist-up')"
face_up
G="$(wait_for 'self-dim-exit wrist-up' "$B" 5)"
shot "D-wrist-up"
if [ "$G" = "1" ] && [ "$(dim_brightness)" = "0" ]; then
  result D-wrist-up PASS "wrist raised: bright again"
else
  result D-wrist-up FAIL "wrist raised: self-dim-exit wrist-up=$G, low brightness=$(dim_brightness)"
fi

# ---- D-rest-end: a rest ends while dimmed (buzz, Rest is over): still dimmed, not black ----
log "D-rest-end"
NOW="$(now_ms)"
ENDS=$((NOW + 32000))
fresh_workout "$ENDS" $((NOW - 60000))
sleep 20
EXIT_B="$(count 'self-dim-exit| stop ')"
shot "D-rest-dim"
while :; do
  T="$(now_ms)"
  [ "$T" -ge $((ENDS + 12000)) ] && break
  sleep 3
done
shot "D-rest-end-dim"
DE="$(dark "$OUT/shots/D-rest-end-dim.png")"
EXIT_A="$(count 'self-dim-exit| stop ')"
if [ "$(count 'self-dim-enter')" -ge 1 ] && [ "$EXIT_A" = "$EXIT_B" ] && [ "$(awake)" = "Awake" ] && [ "$DE" = "0" ] && [ "$(dim_brightness)" = "1" ]; then
  result D-rest-end PASS "the rest ended while dimmed: 12 s later still dimmed (screen on, not black, no exit)"
else
  result D-rest-end FAIL "after the rest ended: exit/stop lines $EXIT_B -> $EXIT_A, power=$(awake), black=$DE, low brightness=$(dim_brightness)"
fi

# ---- D-leave: out to the watch face and back: dims again ----
log "D-leave"
adb shell input keyevent KEYCODE_WAKEUP
adb shell input keyevent KEYCODE_HOME
sleep 4
shot "D-leave-out"
bring_app
face_up
B="$(count 'self-dim-enter timeout')"
sleep 22
shot "D-leave-dim"
DL="$(dark "$OUT/shots/D-leave-dim.png")"
if front | grep -q "$PKG" && [ "$(count 'self-dim-enter timeout')" -gt "$B" ] && [ "$(awake)" = "Awake" ] && [ "$DL" = "0" ]; then
  result D-leave PASS "after leaving the app and coming back it dims again (not black)"
else
  result D-leave FAIL "after leaving and coming back: self-dim-enter $B -> $(count 'self-dim-enter timeout'), power=$(awake), black=$DL, front: $(front)"
fi

# ---- C-aod-off: control. Always-on really is off on this emulator: a forced screen-off (sleep key, as a palm
# over the screen) gives a black screen and no dim state from the watch. Without this, D-* prove nothing. ----
log "C-aod-off"
AB="$(count 'ambient-enter')"
adb shell input keyevent KEYCODE_SLEEP
sleep 6
shot "C-sleep-key"
CD="$(dark "$OUT/shots/C-sleep-key.png")"
CW="$(awake)"
if [ "$(count 'ambient-enter')" = "$AB" ] && [ "$CD" = "1" ]; then
  result C-aod-off PASS "control: with Always-on off the watch gives no dim state (no ambient-enter; sleep key = black, power $CW)"
else
  result C-aod-off FAIL "control failed: ambient-enter $AB -> $(count 'ambient-enter'), black=$CD, power $CW: Always-on is not off here"
fi
adb shell input keyevent KEYCODE_WAKEUP
sleep 4
shot "C-wake"
result C-wake INFO "after the wake: front $(front)"

# ---- D-setting: Always-on switched ON mid-workout: the app lets the watch dim it; OFF again: back ----
log "D-setting"
bring_app
B="$(count 'self-dim-off setting')"
aod 1
G="$(wait_for 'self-dim-off setting' "$B" 6)"
K1="$(keep_on)"
B2="$(count 'self-dim-on setting')"
aod 0
G2="$(wait_for 'self-dim-on setting' "$B2" 6)"
K2="$(keep_on)"
if [ "$G" = "1" ] && [ "$K1" = "0" ] && [ "$G2" = "1" ] && [ "$K2" = "1" ]; then
  result D-setting PASS "Always-on on mid-workout: screen let go (the watch dims it); off again: the app holds and dims it again"
else
  result D-setting FAIL "Always-on on: off-line=$G keep=$K1; off again: on-line=$G2 keep=$K2"
fi

# ---- D-saver: Battery Saver on: the app leaves the screen to the watch (negative: no keep-on) ----
# Run 42785832942: "cmd power set-mode 1" alone left the emulator out of Battery Saver (the app read saver=0),
# so every way is tried, and the app's own reading (its resume line) decides whether the check can be judged.
log "D-saver"
adb shell cmd battery unplug >/dev/null 2>&1 || true
adb shell settings put global low_power 1 >/dev/null 2>&1 || true
adb shell cmd power set-mode 1 >/dev/null 2>&1 || true
adb shell cmd power set-adaptive-power-saver-enabled true >/dev/null 2>&1 || true
sleep 3
adb shell input keyevent KEYCODE_HOME
sleep 4
bring_app
sleep 7
KS="$(keep_on)"
SAVER="$(diag | grep -E ' resume ' | grep -oE 'saver=[01?]' | tail -1)"
result D-saver-state INFO "low_power=$(adb shell settings get global low_power | tr -d '\r'); $(adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -m2 -oiE '(mIsPowerSaveMode|mBatterySaverEnabled|mLowPowerModeEnabled)[=:] ?[a-z]+' | tr '\n' ' '); app read $SAVER"
if [ "$SAVER" = "saver=1" ] && [ "$KS" = "0" ]; then
  result D-saver PASS "Battery Saver on: no keep-screen-on (the app read saver=1); the watch saves its battery"
elif [ "$SAVER" = "saver=1" ]; then
  result D-saver FAIL "Battery Saver on (the app read saver=1) but the screen is still held on"
else
  result D-saver INFO "this emulator did not enter Battery Saver ($SAVER): not judged here (SelfDimTest covers the rule)"
fi
adb shell settings put global low_power 0 >/dev/null 2>&1 || true
adb shell cmd power set-mode 0 >/dev/null 2>&1 || true
sleep 7
result D-saver-off INFO "Battery Saver off again: keep-screen-on=$(keep_on)"

# ---- D-end: the workout ends while dimmed: the screen is let go and turns fully OFF ----
# The phone "went silent" CAP_MS ago minus 70 s: 70 s from now the watch ends the workout by itself, through
# the same code as the phone's "ended" (WorkoutLive.sync(false)).
log "D-end"
NOW="$(now_ms)"
fresh_workout 0 $((NOW - CAP_MS + 70000))
sleep 20
shot "D-end-dim-before"
G="$(wait_for 'self-dim-off check' "$(count 'self-dim-off check')" 75)"
KE="$(keep_on)"
sleep 20
shot "D-end-after"
DE="$(dark "$OUT/shots/D-end-after.png")"
WE="$(awake)"
if [ "$G" = "1" ] && [ "$KE" = "0" ] && [ "$WE" != "Awake" ] && [ "$DE" = "1" ]; then
  result D-end PASS "workout over: screen let go (no keep-on) and fully off 20 s later (power $WE, black)"
else
  result D-end FAIL "workout over: self-dim-off=$G keep=$KE, 20 s later power=$WE black=$DE"
fi

# ---- D-no-workout: no workout open: the app never holds the screen; it goes off by the timeout (negative) ----
log "D-no-workout"
adb shell input keyevent KEYCODE_WAKEUP
bring_app
sleep 2
KN="$(keep_on)"
sleep 22
shot "D-no-workout"
DN="$(dark "$OUT/shots/D-no-workout.png")"
WN="$(awake)"
if [ "$KN" = "0" ] && [ "$WN" != "Awake" ] && [ "$DN" = "1" ]; then
  result D-no-workout PASS "no workout: no keep-on, the screen turned fully off by the 15 s timeout (power $WN)"
else
  result D-no-workout FAIL "no workout: keep=$KN, after 22 s power=$WN black=$DN"
fi

# ---- D-idle: battery guard. A workout left open with nobody using the watch (walked away, forgot to finish):
# after the idle wait (12 min on a member's watch) the screen is let go: no keep-screen-on, wrist sensor
# stopped, and the watch's own timeout turns it fully off. A tap holds it again; so does the watch's own wake.
# The emulator cannot wait 12 real minutes, so the QA-only key qaIdleReleaseMs (app-private preferences, only
# adb root can write it; the app honours it only on a test system build, ro.build.type not "user") makes it
# 40 s. The watch's screen timeout is 90 s here (the dim wait is capped at 30 s), so the screen is still on
# when the let-go happens and a tap can be tried before the watch turns it off.
set_timeout() { # ms
  local i to=""
  for i in 1 2 3 4 5; do
    adb shell settings put system screen_off_timeout "$1" || true
    sleep 1
    to="$(adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -oE 'mScreenOffTimeoutSetting=[0-9]+' | head -1)"
    [ "$to" = "mScreenOffTimeoutSetting=$1" ] && break
  done
  echo "$to"
}
mine_sensors() { adb shell dumpsys sensorservice 2>/dev/null | tr -d '\r' | grep -c "$PKG" || true; }
log "D-idle"
BTYPE="$(adb shell getprop ro.build.type | tr -d '\r')"
adb shell am force-stop $PKG
sleep 1
ui_prefs 40000
adb shell input keyevent KEYCODE_WAKEUP
TO="$(set_timeout 90000)"
result D-idle-setup INFO "system build type $BTYPE (the QA idle key counts only when not \"user\"); screen timeout: $TO; QA idle wait 40 s"
NOW="$(now_ms)"
fresh_workout $((NOW + 25 * 60 * 1000)) $((NOW - 60000))
sleep 3
K0="$(keep_on)"
S0="$(mine_sensors)"
B="$(count 'self-dim-off idle')"
G="$(wait_for 'self-dim-off idle' "$B" 75)"
KI="$(keep_on)"
WI0="$(awake)"
shot "D-idle-let-go"
if [ "$K0" = "1" ] && [ "$G" = "1" ] && [ "$KI" = "0" ]; then
  result D-idle PASS "nobody used the watch for the idle wait: screen let go (diary self-dim-off idle, KEEP_SCREEN_ON cleared; it was held before)"
else
  result D-idle FAIL "idle wait: held before=$K0, self-dim-off idle=$G, KEEP_SCREEN_ON after=$KI ($(diag | tail -3 | tr '\n' ' '))"
fi
result D-idle-sensor INFO "MettleUp lines in dumpsys sensorservice: $S0 while held -> $(mine_sensors) after the let-go (wrist sensor stopped)"
# A tap on the (still dimmed) let-go screen holds it again, before the watch's 90 s timeout turns it off.
SIZE="$(adb shell wm size | tr -d '\r' | grep -oE '[0-9]+x[0-9]+' | tail -1)"
WPX="${SIZE%x*}"
B="$(count 'self-dim-on touch')"
adb shell input tap $((WPX / 2)) $((WPX / 2))
GT="$(wait_for 'self-dim-on touch' "$B" 4)"
KT="$(keep_on)"
shot "D-idle-touch"
if [ "$WI0" = "Awake" ] && [ "$GT" = "1" ] && [ "$KT" = "1" ]; then
  result D-idle-touch PASS "a tap on the let-go screen held it again (diary self-dim-on touch, KEEP_SCREEN_ON back)"
elif [ "$WI0" != "Awake" ]; then
  result D-idle-touch FAIL "the screen was already off ($WI0) right after the let-go: the tap could not be tried (watch timeout $TO)"
else
  result D-idle-touch FAIL "tap after the let-go: self-dim-on touch=$GT, KEEP_SCREEN_ON=$KT"
fi
# Untouched again: let go again, then the watch's own timeout turns the screen fully off. Android counts that
# timeout from the let-go itself (the keep-screen-on hold is released with ON_AFTER_RELEASE, which counts as a
# touch), not from the tap: with 90 s the screen was still on 85 s after the let-go (run 42803353941). So the
# timeout goes back to 15 s while the screen is held (a member's watch: one screen timeout after the let-go).
TO2="$(set_timeout 15000)"
B="$(count 'self-dim-off idle')"
G2="$(wait_for 'self-dim-off idle' "$B" 60)"
for i in $(seq 1 40); do
  [ "$(awake)" != "Awake" ] && break
  sleep 1
done
sleep 3
shot "D-idle-off"
WI="$(awake)"
DI="$(dark "$OUT/shots/D-idle-off.png")"
if [ "$G2" = "1" ] && [ "$(keep_on)" = "0" ] && [ "$WI" != "Awake" ] && [ "$DI" = "1" ]; then
  result D-idle-off PASS "let go again after the idle wait, and the watch's own timeout turned the screen fully off (power $WI, black)"
else
  result D-idle-off FAIL "second let-go: self-dim-off idle=$G2, keep=$(keep_on); then power=$WI black=$DI (timeout $TO2)"
fi
# The watch's own wake (tilt-to-wake, a tap on the black screen): MettleUp comes back and holds the screen again.
B="$(count 'self-dim-on (resume|state)')"
adb shell input keyevent KEYCODE_WAKEUP
GW="$(wait_for 'self-dim-on (resume|state)' "$B" 6)"
if [ "$GW" = "0" ]; then
  result D-idle-wake-front INFO "MettleUp not back by itself after the wake (front: $(front)); opened"
  bring_app
  GW="$(wait_for 'self-dim-on (resume|state)' "$B" 6)"
fi
sleep 1
KW="$(keep_on)"
shot "D-idle-woken"
DW="$(dark "$OUT/shots/D-idle-woken.png")"
if [ "$GW" = "1" ] && [ "$KW" = "1" ] && [ "$(awake)" = "Awake" ] && [ "$DW" = "0" ]; then
  result D-idle-wake PASS "the watch's wake brought MettleUp back and it holds the screen again (diary self-dim-on, KEEP_SCREEN_ON)"
else
  result D-idle-wake FAIL "after the wake: self-dim-on=$GW, KEEP_SCREEN_ON=$KW, power=$(awake), black=$DW, front: $(front)"
fi
adb shell am force-stop $PKG
sleep 1
ui_prefs
TO="$(set_timeout 15000)"
result D-idle-restore INFO "QA idle key removed; screen timeout: $TO"

# ---- R-636: a workout that keeps changing holds the screen; the heart rate on the dim screen ----
# The emulator has no paired phone, so a live update from the phone is pushed with a test-only extra:
# `am start --es qaWorkout '<json>'` reaches the running app (onNewIntent) and goes through the same
# WatchState.onWorkout path as the phone's message. MainActivity reads it only on a test system build
# (ro.build.type not "user", the same guard as the QA idle key): never on a member's watch.
QSEQ=10
qa_push() { # set-line: a live workout update as the phone sends it (ASCII text; the seq always goes up)
  QSEQ=$((QSEQ + 1))
  printf '{"seq":%d,"active":true,"title":"Bench Press","text":"%s","set":"%s","last":"60 kg x 8","goal":"60 kg x 8"}' \
    "$QSEQ" "$1" "$1" > /tmp/qa.json
  adb push /tmp/qa.json /data/local/tmp/qa.json >/dev/null
  adb shell "am start -n $ACT --es qaWorkout \"\$(cat /data/local/tmp/qa.json)\"" >/dev/null 2>&1 || true
}
idle_setup() { # the QA idle wait (ms) and the watch's screen timeout (ms), on a fresh start of the app
  adb shell am force-stop $PKG
  sleep 1
  ui_prefs "$1"
  adb shell input keyevent KEYCODE_WAKEUP
  set_timeout "$2" >/dev/null
}

# ---- D-change: the member logs on the phone and never touches the watch. Each change to the workout (a new
# set line) restarts the idle wait, so the screen stays held; with no change for the idle wait it is let go;
# a change after that holds it again (diary "self-dim-on change"). QA idle wait 30 s, screen timeout 90 s. ----
log "D-change"
idle_setup 30000 90000
NOW="$(now_ms)"
fresh_workout 0 $((NOW - 60000))
sleep 3
K0="$(keep_on)"
B="$(count 'self-dim-off idle')"
BQ="$(count 'qa-workout')"
for i in 1 2 3 4; do # pushes at about 0, 20, 40 and 60 s: 70 s with changes, never 30 s without one
  qa_push "Set $i of 4"
  if [ "$i" -lt 4 ]; then sleep 20; fi
done
LAST="$(date +%s)"
sleep 10
KC="$(keep_on)"
NC="$(count 'self-dim-off idle')"
NQ="$(count 'qa-workout')"
shot "D-change-held"
if [ "$K0" = "1" ] && [ "$KC" = "1" ] && [ "$NC" = "$B" ] && [ "$NQ" -ge $((BQ + 4)) ]; then
  result D-change PASS "70 s of workout changes from the phone, no watch input: still held (KEEP_SCREEN_ON), no self-dim-off idle"
else
  result D-change FAIL "changes every 20 s: held before=$K0, after 70 s=$KC, self-dim-off idle $B -> $NC, pushes read $BQ -> $NQ ($(diag | grep -E 'self-dim|qa-workout' | tail -4 | tr '\n' ' '))"
fi
# The same workout again (only the seq moves, as a phone resending it): not a change, so let go 30 s after the
# last real change.
G=0
for i in 1 2 3; do
  qa_push "Set 4 of 4"
  G="$(wait_for 'self-dim-off idle' "$B" 20)"
  [ "$G" = "1" ] && break
done
GONE=$(( $(date +%s) - LAST ))
KS="$(keep_on)"
shot "D-change-same"
if [ "$G" = "1" ] && [ "$KS" = "0" ] && [ "$GONE" -ge 25 ] && [ "$GONE" -le 50 ]; then
  result D-change-same PASS "the same workout resent (no change): let go ${GONE} s after the last change (diary self-dim-off idle)"
else
  result D-change-same FAIL "same workout resent: self-dim-off idle=$G after ${GONE} s (want 25-50), KEEP_SCREEN_ON=$KS"
fi
# A real change on the let-go screen (still on: 90 s timeout) holds it again.
B="$(count 'self-dim-on change')"
qa_push "Set 1 of 3"
GC="$(wait_for 'self-dim-on change' "$B" 8)"
KR="$(keep_on)"
shot "D-change-rehold"
if [ "$GC" = "1" ] && [ "$KR" = "1" ]; then
  result D-change-rehold PASS "a workout change after the let-go held the screen again (diary self-dim-on change, KEEP_SCREEN_ON)"
else
  result D-change-rehold FAIL "change after the let-go: self-dim-on change=$GC, KEEP_SCREEN_ON=$KR, power=$(awake)"
fi
result D-change-wrist INFO "off-wrist lines (a change off the wrist does not count): $(count 'self-dim-why off-wrist')"

# ---- D-paused: the workout timer is paused on the phone (R-636: no instant let-go any more). The screen is held
# (the wake's why line says hold=1 ... paused=1) until the idle wait, then let go as "idle", never "paused". The
# workout resumed on the phone is a change: held again. QA idle wait 30 s, screen timeout 90 s. ----
log "D-paused"
idle_setup 30000 90000
NOW="$(now_ms)"
BP="$(count 'self-dim-off paused')"
B="$(count 'self-dim-off idle')"
fresh_workout 0 $((NOW - 60000)) "" "Paused · Set 3 of 4"
T0="$(date +%s)"
sleep 3
KP="$(keep_on)"
shot "D-paused-open"
G="$(wait_for 'self-dim-off idle' "$B" 60)"
GONE=$(( $(date +%s) - T0 ))
KG="$(keep_on)"
NP="$(count 'self-dim-off paused')"
shot "D-paused-let-go"
if [ "$KP" = "1" ] && [ "$G" = "1" ] && [ "$GONE" -ge 20 ] && [ "$KG" = "0" ] && [ "$NP" = "$BP" ]; then
  result D-paused PASS "paused workout: held at first (KEEP_SCREEN_ON), let go only after the idle wait (${GONE} s, self-dim-off idle), never self-dim-off paused"
else
  result D-paused FAIL "paused workout: held at first=$KP, self-dim-off idle=$G after ${GONE} s (want >= 20), keep after=$KG, self-dim-off paused $BP -> $NP"
fi
WHYP="$(count 'self-dim-why resume hold=1 workout=1 front=1 aod=0 saver=0 blacked=0 paused=1')"
if [ "$WHYP" -ge 1 ]; then
  result D-paused-why PASS "the paused wake wrote that the screen is held although paused (hold=1 ... paused=1)"
else
  result D-paused-why FAIL "no self-dim-why hold=1 paused=1 line ($(diag | grep -E 'self-dim-why' | tail -2 | tr '\n' ' '))"
fi
# Resumed on the phone: its next message drops "Paused · " (pushed live): a change, so held again.
B="$(count 'self-dim-on change')"
qa_push "Set 3 of 4"
G="$(wait_for 'self-dim-on change' "$B" 8)"
KR="$(keep_on)"
shot "D-paused-resumed"
if [ "$G" = "1" ] && [ "$KR" = "1" ]; then
  result D-paused-resume PASS "workout resumed on the phone: MettleUp holds the screen again (self-dim-on change, KEEP_SCREEN_ON)"
else
  result D-paused-resume FAIL "resumed on the phone: self-dim-on change=$G, KEEP_SCREEN_ON=$KR"
fi
adb shell am force-stop $PKG
sleep 1
ui_prefs
TO="$(set_timeout 15000)"
result D-change-restore INFO "QA idle key removed; screen timeout: $TO"

# ---- T-draws (R-1163): how many pictures the BRIGHT rest countdown draws in 10 s. The number on the screen changes
# once a second. A rest of 60 s; one tap in the middle of the countdown (no button there) starts the 15 s dim wait
# over; the counter of dumpsys gfxinfo is set to 0 and read again after 10 s. INFO for now: this run writes down the
# number of the app as it is. It says a number only when the watch answered both times and the bright rest was still on
# screen: no answer is never a number. ----
log "T-draws"
gfx_frames() { # file: the largest "Total frames rendered" in a dumpsys gfxinfo answer; "" = no answer
  grep -oE 'Total frames rendered: [0-9]+' "$1" 2>/dev/null | grep -oE '[0-9]+$' | sort -n | tail -1
}
TD_ENDS=$(($(now_ms) + 60000))
fresh_workout "$TD_ENDS" $((TD_ENDS - 120000)) log
adb shell input tap $((228 * WPX / 456)) $((165 * WPX / 456))
adb shell dumpsys gfxinfo $PKG reset 2>/dev/null | tr -d '\r' > "$OUT/T-draws-reset.txt" || true
sleep 10
adb shell dumpsys gfxinfo $PKG 2>/dev/null | tr -d '\r' > "$OUT/T-draws-gfxinfo.txt" || true
TD_LEFT=$(((TD_ENDS - $(now_ms)) / 1000))
TD_DIM="$(dim_brightness)"
TD_FRONT="$(front)"
shot "T-draws-bright"
TD_BEFORE="$(gfx_frames "$OUT/T-draws-reset.txt")"
TD_N="$(gfx_frames "$OUT/T-draws-gfxinfo.txt")"
if [ -z "$TD_BEFORE" ] || [ -z "$TD_N" ]; then
  result T-draws INFO "no answer from the watch (frames before the reset: ${TD_BEFORE:-none}, 10 s later: ${TD_N:-none})"
elif [ "$TD_LEFT" -lt 0 ] || [ "$TD_DIM" != "0" ] || [ "$(rest_saved)" != "1" ] || ! echo "$TD_FRONT" | grep -q "$PKG"; then
  result T-draws INFO "not measured: the bright rest was not on screen for the 10 s (rest left ${TD_LEFT} s, dimmed=$TD_DIM, in front: $TD_FRONT)"
elif [ "$TD_N" -lt 5 ]; then
  result T-draws INFO "too few pictures, the screen may be off ($TD_N in 10 s, rest left ${TD_LEFT} s)"
elif [ "$TD_N" -le 25 ]; then
  result T-draws PASS "the bright rest screen drew $TD_N pictures in 10 s, 25 or less: it counts every new picture, not only those of the seconds (rest left ${TD_LEFT} s)"
else
  result T-draws FAIL "the bright rest screen drew $TD_N pictures in 10 s, more than 25 (rest left ${TD_LEFT} s)"
fi

# ---- D-dim-heart: the owner's case (28 Nov 2026: "not capturing the heart rate when it's dim"). With the
# emulator's heart data (bright screens here read e.g. "♥ 70"), the app's own dim screen still shows
# "♥ <number>", read from the screen's accessibility tree with uiautomator. On the rest timer: with no rest running
# and no paired phone the emulator shows "Phone not connected" (no heart line at all; run 46110307916). The bright
# timer ticks every second, so its tree often cannot be read; the dim one moves once a minute. ----
log "D-dim-heart"
adb shell am broadcast -a whs.USE_SYNTHETIC_PROVIDERS com.google.android.wearable.healthservices >/dev/null 2>&1 || true
adb shell am broadcast -a whs.synthetic.user.START_EXERCISE --ei exercise_options_heart_rate 128 com.google.android.wearable.healthservices >/dev/null 2>&1 || true
TREE=""
ui_tree() { # sets TREE to the screen's tree ("" = could not be read)
  local i x
  TREE=""
  for i in 1 2 3; do
    adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    x="$(adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r')"
    if echo "$x" | grep -q "<hierarchy"; then TREE="$x"; return; fi
    sleep 1
  done
}
NOW="$(now_ms)"
B="$(count 'self-dim-enter timeout')"
fresh_workout $((NOW + 25 * 60 * 1000)) $((NOW - 60000))
HB=""
for i in $(seq 1 4); do # bright: the 15 s screen timeout has not passed yet
  ui_tree
  HB="$(echo "$TREE" | grep -oE '♥ [0-9]+' | head -1)"
  [ -n "$HB" ] && break
done
shot "D-dim-heart-bright"
GD="$(wait_for 'self-dim-enter timeout' "$B" 30)"
HD=""
READ=0
for i in $(seq 1 8); do
  ui_tree
  [ -n "$TREE" ] && READ=1
  HD="$(echo "$TREE" | grep -oE '♥ [0-9]+' | head -1)"
  [ -n "$HD" ] && break
  sleep 2
done
shot "D-dim-heart-dim"
echo "$TREE" > "$OUT/D-dim-heart-tree.xml"
if [ "$GD" = "1" ] && [ -n "$HD" ]; then
  result D-dim-heart PASS "the app's own dim rest screen shows the heart rate (bright: ${HB:-not readable}; dim: $HD)"
elif [ "$GD" = "1" ] && [ "$READ" = "1" ] && [ -n "$HB" ]; then
  result D-dim-heart FAIL "bright showed $HB but the dim screen has no heart number (tree read; see D-dim-heart-dim.png)"
elif [ "$GD" = "1" ] && [ "$READ" = "1" ]; then
  result D-dim-heart FAIL "the dim rest screen's tree has no heart number (bright not readable; see D-dim-heart-dim.png)"
else
  result D-dim-heart INFO "not decided: dimmed=$GD, dim tree read=$READ (see D-dim-heart-dim.png)"
fi
adb shell am broadcast -a whs.synthetic.user.STOP_EXERCISE com.google.android.wearable.healthservices >/dev/null 2>&1 || true

adb shell dumpsys power 2>/dev/null | tr -d '\r' > "$OUT/power-end.txt" || true
adb logcat -d > "$OUT/logcat.txt" || true
diag > "$OUT/diary.txt"
aod 1
echo "---- results ----"
cat "$RES"
if [ "$FAILS" -gt 0 ]; then
  echo "::error::Watch dim UAT (Always-on off): $FAILS required check(s) failed (see results.txt)"
  exit 1
fi
