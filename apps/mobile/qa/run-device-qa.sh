#!/usr/bin/env bash
# Phase 1 device QA on a cloud Android emulator. Called by .github/workflows/qa-device.yml
# from inside the emulator runner. Everything it sees lands in qa-out/ (uploaded as an
# artifact): Maestro screenshots, the notification list after the rest, logcat, timings.
#
# Usage: run-device-qa.sh <path-to-apk>
set -u
APK="$1"
QA_DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="${QA_OUT:-$PWD/qa-out}"
PKG=com.mettleup.app
mkdir -p "$OUT"
export PATH="$PATH:$HOME/.maestro/bin"
status=0

# R-1049 (owner, 13 Dec 2026: "app should stay vertical"). The app is upright-only (app.json, AndroidManifest), and
# a phone keeps it upright when turned. So a turn step turns the phone the way a member does and never forces the
# app sideways: the two test-phone switches that forced it are skipped here, for every part. feel_shot then fails the
# run when a "*sideways*" picture is wider than tall (the app turned). Only Android's big-screen mode (part u705 and
# the info-only R-688 L1F step: tablets and fold phones on Android 16 may turn an upright app) still forces the turn:
# those two call `command adb`, which skips this wrapper.
adb() {
  if [ "${1:-}" = shell ] && [ "${2:-}" = wm ] && { [ "${3:-} ${4:-}" = "set-ignore-orientation-request true" ] \
      || [ "${3:-} ${4:-}" = "set-fix-to-user-rotation enabled" ]; }; then
    return 0
  fi
  command adb "$@"
}
log() {
  case "$*" in "part "*" start"*|"gate part "*" begins"*) qa_failfast ;; esac
  echo "[qa] $*" | tee -a "$OUT/timeline.txt"
}
# R-1069 (critic round 3): bash runs this when it cannot find a command or function (a part or helper function moved
# below its call, renamed or deleted). It runs in a subshell, so it cannot set status: it leaves a line in
# not-found.txt, and the run's end turns red on it (the last lines of this file).
rm -f "$OUT/not-found.txt"
command_not_found_handle() {
  echo "[qa] COMMAND NOT FOUND: $1" | tee -a "$OUT/timeline.txt" >&2
  echo "$1" >> "$OUT/not-found.txt"
  return 127
}
# 12 Nov 2026 (owner, 11 Nov: "fail fast"): with QA_FAILFAST=1 (every piece of a whole run, qa-device.yml) the
# emulator stops before the NEXT part once a part failed, instead of running the rest for hours; the matrix
# then cancels the other shards of the round. The failed part still finishes (its screenshot, hierarchy and
# FAILED line), and the evidence so far is uploaded. Checked where every part starts (its "part X start" line).
qa_failfast() {
  [ "${QA_FAILFAST:-}" = 1 ] || return 0
  # R-884 (T-03): inside a u-part that may still run again whole (upart below), fail fast waits for its end.
  # R-1099: the same inside an old part (oldpart_begin checks before it starts).
  [ -z "${UPART:-}${OLDPART:-}" ] || return 0
  # R-1069: a red u-part keeps status as it was and goes on UPART_REDS (upart below)
  [ -z "${UPART_REDS:-}" ] || status=1
  [ "${status:-0}" != 0 ] || return 0
  echo "[qa] FAIL FAST: a part failed (the FAILED line above); this emulator stops here, before the next part." | tee -a "$OUT/timeline.txt"
  if [ -n "${QA_SHARD_LIST:-}" ]; then
    printf 'parts=%s\nextra=%s\nstatus=%s\nstopped=fail-fast\n' "$QA_SHARD_LIST" "${QA_EXTRA_LIST:-}" "$status" > "$OUT/shard-done.txt"
  fi
  # The same end-of-run evidence as a run that went to its end: the device log, Android's crash and ANR
  # reports, the crash scan and the skipped steps.
  adb logcat -d > "$OUT/logcat.txt" 2>/dev/null || true
  : > "$OUT/dropbox.txt"
  for tag in data_app_crash data_app_native_crash data_app_anr; do
    adb shell dumpsys dropbox --print "$tag" >> "$OUT/dropbox.txt" 2>/dev/null || true
  done
  python3 "$QA_DIR/qa_report.py" scan "$OUT" 2>&1 | tee -a "$OUT/timeline.txt" || true
  python3 "$QA_DIR/qa_report.py" skipped "$OUT" > /dev/null 2>&1 || true
  exit 1
}
# R-1099 (D2, 23 Dec 2026): the parts that upart() (below) does not run (A ... M, UH ... UK, UAT, UATC, UGYM, U15, LBL,
# W, FEEL, MK) get an end line of their own too, so the release check counts each part, never the whole piece:
# oldpart_begin X saves `status` and clears it; oldpart_end X writes "PART X PASSED on its first try", or "PART X FAILED"
# when ANY step of the part was red, puts a red X on UPART_REDS and the saved status back. No second try is added here.
# A part skipped for a missing server function (qa_server_missing, partial run) gets no end line: it proves nothing.
UPART_REDS=""  # R-1069: the parts that ended red (upart and oldpart_end); the run ends red when any did (its last lines)
OLDPART=""
# R-1281 (TF-318, run 51687092379): part D typed a weigh-in at 23:59:50 and saved it at 00:00:03. "Today" was then
# yesterday, the app rightly asked one question more, and the flow failed. So a part that would start less than 10 minutes
# before midnight ON THE PHONE waits for the new day. A part that moves the phone's clock itself puts it back at its end.
midnight_wait_secs() {  # $1 = "HH MM SS" of the phone; prints the seconds to wait (0 = start now)
  local h m s left
  read -r h m s <<< "$1"
  case "$h$m$s" in ""|*[!0-9]*) echo 0; return 0 ;; esac
  [ -n "$m" ] || { echo "the phone's clock gave only '$1', so there is no wait for the new day" >&2; echo 0; return 0; }
  left=$(( 86400 - (10#$h * 3600 + 10#$m * 60 + 10#${s:-0}) ))
  if [ "$left" -lt 600 ]; then echo $(( left + 20 )); else echo 0; fi
}
qa_midnight_wait() {
  local w
  # TF-513 (run 52110924921): the quotes must reach the phone. Without them it answered only the hour ("18").
  w=$(midnight_wait_secs "$(adb shell "date '+%H %M %S'" 2>/dev/null | tr -d '\r')")
  [ "$w" = 0 ] || { log "the phone's day ends in less than 10 minutes: the next part waits $w s for the new day (R-1281)"; sleep "$w"; }
}
oldpart_begin() {  # $1 = part name
  qa_failfast
  qa_midnight_wait
  OLDPART=$1; OLDPART_SAVED=$status; OLDPART_SKIPPED=""; status=0
  OLDPART_MISSING=$(cat "$OUT/not-found.txt" 2>/dev/null | wc -l)
}
oldpart_end() {  # $1 = the same part name
  local up
  up=$(echo "$1" | tr '[:lower:]' '[:upper:]')
  if [ "$OLDPART" != "$1" ]; then
    status=1; log "OLD PART FAILED: oldpart_end $1 has no oldpart_begin (open: ${OLDPART:-none})"; return 0
  fi
  # a command the shell could not find inside this part (command_not_found_handle): the part did not do all its steps
  [ "$(cat "$OUT/not-found.txt" 2>/dev/null | wc -l)" = "$OLDPART_MISSING" ] || status=1
  if [ "$status" != 0 ]; then
    log "PART $up FAILED"; UPART_REDS="$UPART_REDS $1"
  elif [ -z "$OLDPART_SKIPPED" ]; then
    log "PART $up PASSED on its first try"
  fi
  status=$OLDPART_SAVED; OLDPART=""
}
# ---------------------------------------------------------------- the run's OWN gyms (9 Nov 2026)
# The fixed test gyms FORGE1 ("ForgeAI Test Gym") and RAMS01 ("RAM'S FITNESS CLUB IMPACT") are gone
# (deleted with every other test gym, 9 Nov 2026). A part that needs a gym asks qa_gym for one: made
# ONCE per run on the live server by qa/qa_gyms.py (the sample shop, as FORGE1 had; the brand gym is
# also yellow on black with a logo, as RAMS01 was) and shared by the parts after it. The flows get
# its code and name as TCODE/TGYM (shop gym) and BCODE/BGYM (brand gym). At the end, pass or fail
# (the EXIT trap), qa_gyms.py cleanup ends every session the run opened and lists every gym it made
# in qa-gyms-left.txt: the server has no delete path a test may use (only HQ's hq_delete_gym), so the
# gyms are named "QA ..." and HQ hides them as test gyms. Keys stay in $XJ_STATE_DIR only.
export XJ_STATE_DIR="${XJ_STATE_DIR:-$(mktemp -d "${RUNNER_TEMP:-/tmp}/qa-gyms.XXXXXX")}"
mkdir -p "$XJ_STATE_DIR"
chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
TCODE=""; TGYM=""; BCODE=""; BGYM=""
qa_gym() {  # $1 = shop | brand: sets TCODE/TGYM or BCODE/BGYM (made the first time only)
  local said code name
  case "$1" in
    shop) [ -n "$TCODE" ] && return 0; name="QA Test Gym" ;;
    brand) [ -n "$BCODE" ] && return 0; name="QA BRAND GYM" ;;
    *) return 1 ;;
  esac
  said=$(python3 "$QA_DIR/qa_gyms.py" make "$1" "$1" "$name" 2>&1)
  # Never a "::add-mask::" line into the timeline: it carries the key (run 42588121791).
  echo "$said" | grep -vE '^(CODE=|NAME=|::add-mask::)' | sed 's/^/[qa gyms] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$said" | sed -n 's/^CODE=//p' | tail -1)
  name=$(echo "$said" | sed -n 's/^NAME=//p' | tail -1)
  if [ -z "$code" ] || [ -z "$name" ]; then
    status=1
    log "QA GYM FAILED: the run's own $1 gym could not be made on the server (qa_gyms.py make)"
    return 1
  fi
  if [ "$1" = shop ]; then TCODE=$code; TGYM=$name; else BCODE=$code; BGYM=$name; fi
  return 0
}
qa_gyms_cleanup() {
  python3 "$QA_DIR/qa_gyms.py" cleanup "$OUT" 2>&1 | sed 's/^/[qa gyms] /' | tee -a "$OUT/timeline.txt"
}
trap qa_gyms_cleanup EXIT
trap 'status=1; exit 143' TERM INT HUP
now_ms() { adb shell date +%s%3N | tr -d '\r'; }
# A part's Maestro driver can still hold its port right after the part ends; the next session
# then fails "Failed to bind to address" before its first step. Stop it and let it go.
free_maestro() {
  adb shell am force-stop dev.mobile.maestro >/dev/null 2>&1 || true
  adb shell am force-stop dev.mobile.maestro.test >/dev/null 2>&1 || true
  sleep 10
}
# A fixture that did not reach the phone fails the run here, by name, instead of failing the
# part that needs it somewhere confusing later (audit QA-30).
push_fixture() {
  if ! adb push "$1" "$2" >/dev/null 2>&1; then log "FIXTURE PUSH FAILED: $1 -> $2"; status=1; fi
}
# Runs 39968481110 (part UN) and 39985380714 (part W1): Maestro's driver on the phone died before
# the flow's first step ("DeviceServerDiedException ... during 'deviceInfo'", under 300 ms), and
# that alone made the release check red. Every `maestro test` below goes through this: when the run
# fails and its junit report shows only that death, the driver is freed and the part runs once more.
# A real failed step is never retried.
maestro() {
  local out="" prev="" a rc tod="" flow=""
  for a in "$@"; do
    [ "$prev" = "--output" ] && out="$a"
    [ "$prev" = "--test-output-dir" ] && tod="$a"
    case "$a" in *.yaml) flow=$(basename "$a" .yaml) ;; esac
    prev="$a"
  done
  local said
  said=$(mktemp)
  exact_on
  # R-375 (6 Nov 2026, owner chose A): the driver can also fail to START ("MaestroDriverStartupException ...
  # did not start up in time", run 42099510423 part UAT12) and then leaves no junit report, so the console
  # words are checked too. A real failed step (an assertion, a missing element) is still never retried.
  # Only `maestro test` is copied: `maestro hierarchy > file 2> file.err` must keep its JSON clean.
  if [ "$1" = test ]; then
    command maestro "$@" 2>&1 | tee "$said"; rc=${PIPESTATUS[0]}
  else
    command maestro "$@"; rc=$?
  fi
  # machine-wait (F406 change 10): newer Maestro says "Device server died" (run 50126116294, 17 Dec 2026), and
  # "Failed to bind to address" is a busy driver port; both are driver deaths. part_u731 and part_u775 (R-1069: they
  # never run twice) declare QA_ONE_TRY_PART as a local, so in them the flow runs again only when it took no step:
  # no commands*.json under --test-output-dir holds a COMPLETED or WARNED step. A call with no --test-output-dir
  # there has no proof, so it does not run again.
  if [ "$rc" -ne 0 ] \
     && { grep -q "DeviceServerDiedException\|MaestroDriverStartupException\|Device server died\|Failed to bind to address" "$said" 2>/dev/null \
          || { [ -n "$out" ] && grep -q "DeviceServerDiedException\|Device server died" "$out" 2>/dev/null; }; } \
     && ! grep -q "Assertion is false\|Element not found\|No visible element" "$said" 2>/dev/null \
     && ! { [ -n "$out" ] && grep -q "Assertion is false\|Element not found" "$out" 2>/dev/null; }; then
    if [ -n "${QA_ONE_TRY_PART:-}" ] \
       && { [ -z "$tod" ] || grep -rqsE '"status" *: *"(COMPLETED|WARNED)"' --include='commands*.json' "$tod"; }; then
      log "Maestro's phone driver died in one-try part $QA_ONE_TRY_PART after the flow took a step, or with no step record to read ($(basename "${out:-maestro}")); it is not run again"
    else
      if [ -n "${QA_ONE_TRY_PART:-}" ]; then
        log "Maestro's phone driver died before the flow took a step ($(basename "${out:-maestro}")); this one-try part runs the flow once more because nothing on the phone changed"
      else
        log "Maestro's phone driver died or did not start before the flow ran ($(basename "${out:-maestro}")); freeing it and running the part once more"
      fi
      free_maestro
      command maestro "$@"; rc=$?
    fi
  fi
  # R-884 (T-01, T-02): a red flow says why, next to its FAILED line; a part that did not even start on the
  # home tabs gets the app opened again and one more go (counted: START-STATE RESET).
  if [ "$rc" -ne 0 ] && [ "$1" = test ] && [ -n "$tod" ]; then
    qa_why "$tod" "${flow:-flow}" "$said"
    if [ "$WHY_START" = 1 ] && [ "${QA_NO_RESET:-}" != 1 ]; then
      RESETS=$((RESETS + 1))
      log "START-STATE RESET $RESETS: ${flow:-flow} did not begin on the home tabs; the app is opened again and the flow runs once more"
      mkdir -p "$OUT/try1"
      mv "$tod" "$OUT/try1/$(basename "$tod")-reset$RESETS" 2>/dev/null || true
      [ -n "$out" ] && mv "$out" "$OUT/try1/$(basename "$out" .xml)-reset$RESETS.xml" 2>/dev/null || true
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
      sleep 8
      free_maestro
      command maestro "$@" 2>&1 | tee "$said"; rc=${PIPESTATUS[0]}
      if [ "$rc" -eq 0 ]; then
        log "START-STATE RESET $RESETS: ${flow:-flow} passed after the app was opened again"
      else
        qa_why "$tod" "${flow:-flow}" "$said"
      fi
      if [ "$RESETS" -gt 2 ]; then
        status=1
        log "START-STATE RESETS FAILED: $RESETS resets on this emulator (more than 2): parts keep starting away from the home tabs"
      fi
    fi
  fi
  rm -f "$said"
  return "$rc"
}
# ---------------------------------------------------------------- R-884: why a red flow failed (T-01, T-02)
# The labeller (scripts/ci/qa_label.py) reads Maestro's own step record and the failing step's screen tree.
# Android trees hold only what is drawn, so first the after-failure LOOK: our app's texts and ids while the
# screen is swiped 3 screens down and 6 up (from the middle, never the top edge: the notification shade
# can hold the same words), then back. A picture of the failure screen is taken BEFORE the look
# (<test-output-dir>/at-failure.png). Then one line: "[qa] WHY <flow>: <LABEL>: <proof>".
QA_LABEL="$QA_DIR/../../../scripts/ci/qa_label.py"
WHY_LABEL=""; WHY_START=0; RESETS=0
UPART=""; UPART_APPBUG=0; UPART_FLOWS=""
qa_look() {  # $1 = test-output dir: writes $1/probe.txt (only when at least one screen could be read)
  # Down until the list stops moving (at most 10 swipes: run 47260655676 on the owner phone, font 1.3,
  # needed more than 3 to reach the end of Settings), up as far again plus 3 (rows above the start),
  # then back down to where the failure was.
  local d="$1" w h x ya yb n=0 downs=0 ups=0 i xmls="" last=""
  read -r w h < <(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
  [ -n "${h:-}" ] || { w=1080; h=2400; }
  x=$((w / 2)); ya=$((h * 65 / 100)); yb=$((h * 35 / 100))
  qa_look_dump() {  # 0 = read a new screen, 1 = could not read it, 2 = the same screen as the last one
    adb shell rm -f /sdcard/qa-look.xml >/dev/null 2>&1
    timeout 15 adb shell uiautomator dump /sdcard/qa-look.xml >/dev/null 2>&1       && adb pull /sdcard/qa-look.xml "$d/look-$n.xml" >/dev/null 2>&1 && [ -s "$d/look-$n.xml" ] || return 1
    if [ -n "$last" ] && cmp -s "$last" "$d/look-$n.xml"; then rm -f "$d/look-$n.xml"; return 2; fi
    xmls="$xmls $d/look-$n.xml"; last="$d/look-$n.xml"; n=$((n + 1)); return 0
  }
  qa_look_dump || true
  while [ "$downs" -lt 10 ]; do
    adb shell input swipe "$x" "$ya" "$x" "$yb" 300 >/dev/null 2>&1; downs=$((downs + 1)); sleep 1
    qa_look_dump; [ $? = 2 ] && break
  done
  last=""
  while [ "$ups" -lt $((downs + 3)) ]; do
    adb shell input swipe "$x" "$yb" "$x" "$ya" 300 >/dev/null 2>&1; ups=$((ups + 1)); sleep 1
    qa_look_dump; [ $? = 2 ] && [ "$ups" -gt "$downs" ] && break  # the top of the list
  done
  i=$((ups - downs)); while [ "$i" -gt 0 ]; do
    adb shell input swipe "$x" "$ya" "$x" "$yb" 300 >/dev/null 2>&1; i=$((i - 1))
  done
  # shellcheck disable=SC2086
  [ -n "$xmls" ] && python3 "$QA_LABEL" probe "$d/probe.txt" "${QA_PROBE_PKG:-$PKG}" $xmls >/dev/null 2>&1
  # shellcheck disable=SC2086
  rm -f $xmls
}
qa_why() {  # $1 = test-output dir, $2 = flow name, $3 = Maestro's console words: sets WHY_LABEL, WHY_START
  local d="$1" said
  mkdir -p "$d"
  adb exec-out screencap -p > "$d/at-failure.png" 2>/dev/null || true
  [ "${QA_NO_LOOK:-}" = 1 ] || qa_look "$d"
  said=$(python3 "$QA_LABEL" flow "$d" --console "$3" 2>/dev/null | tail -1)
  WHY_LABEL=$(printf '%s' "$said" | cut -f1)
  WHY_START=$(printf '%s' "$said" | cut -f3)
  [ -n "$WHY_LABEL" ] || { WHY_LABEL="UNKNOWN"; said="UNKNOWN	the labeller did not answer	0"; }
  log "WHY $2: $WHY_LABEL: $(printf '%s' "$said" | cut -f2)"
  [ "$WHY_LABEL" = "APP BUG" ] && UPART_APPBUG=1
  return 0
}
# Print how many media-store rows (content://media/external/$4) have $1 in their name, waiting
# up to $3 s for at least $2 of them. Replaces a fixed sleep before the picker steps.
wait_media() {
  local n=0 i
  for i in $(seq 1 "$3"); do
    n=$(adb shell content query --uri "content://media/external/$4" --projection _display_name 2>/dev/null | grep -c "$1")
    [ "$n" -ge "$2" ] && break
    sleep 1
  done
  echo "$n"
}

# Rest-alert audit: Doze for the screen-off rest. A plain `force-idle` on the emulator answered
# "Unable to go deep idle; stopped at INACTIVE" (run 38144864717): deep Doze is switched off on an
# emulator image, so it never got past INACTIVE and the rest was never tested in Doze. Switch deep
# Doze on, force it, and when it still is not IDLE, step it (INACTIVE -> IDLE_PENDING -> SENSING
# -> LOCATING -> IDLE) until it is. The final state is logged either way.
force_deep_idle() {
  DOZE_WAS=$(adb shell dumpsys deviceidle enabled deep 2>/dev/null | tr -d '\r\n ')
  adb shell dumpsys deviceidle enable deep >/dev/null 2>&1 || true
  adb shell dumpsys deviceidle enable all >/dev/null 2>&1 || true
  log "doze: deep was enabled=${DOZE_WAS:-?}; force-idle deep: $(adb shell dumpsys deviceidle force-idle deep 2>&1 | tr -d '\r' | tr '\n' ' ' | cut -c1-120)"
  local state i
  state=$(adb shell dumpsys deviceidle get deep 2>/dev/null | tr -d '\r\n ')
  for i in $(seq 1 10); do
    [ "$state" = "IDLE" ] && break
    adb shell dumpsys deviceidle step deep >/dev/null 2>&1 || true
    state=$(adb shell dumpsys deviceidle get deep 2>/dev/null | tr -d '\r\n ')
  done
  if [ "$state" = "IDLE" ]; then
    log "doze: deep state IDLE"
  elif adb shell dumpsys alarm 2>/dev/null | tr -d '\r' | grep -A1 'Next wake from idle' | grep -q "$PKG"; then
    # Android will not enter deep Doze while a wake-from-idle alarm is under an hour away
    # (DeviceIdleController: "there is an upcoming alarm"). The rest's alarm-clock alarm is that
    # alarm (run 38150955406), so Doze cannot hold it back: this is the fix working, not a gap.
    log "doze: held off by the rest alarm (next wake from idle = $PKG, state ${state:-unknown}); Doze cannot delay it"
  else
    log "DOZE NOT REACHED: deep state ${state:-unknown} after stepping (the rest was not tested in Doze)"
  fi
}

log "device: $(adb shell getprop ro.build.version.release | tr -d '\r') (API $(adb shell getprop ro.build.version.sdk | tr -d '\r'))"
adb install -r "$APK" || { log "INSTALL FAILED"; exit 1; }
# A freshly booted emulator can still be busy; its launcher sometimes throws an
# "isn't responding" box over the app. Let it settle, then clear system dialogs.
sleep 30
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
adb logcat -c
# 0.56.1 (Google Play policy): the app no longer declares USE_EXACT_ALARM (Play allows it only for
# alarm-clock and calendar apps), so on Android 14+ "Alarms & reminders" is OFF after a fresh install
# and the first rest ASKS for it ("Hear "Rest is over" on time"). This run plays a member who said
# yes: the SCHEDULE_EXACT_ALARM app-op is allowed here and again before every Maestro flow
# (exact_on, in the maestro() wrapper above), so rests are exact and no flow meets the ask. The ask
# itself, and the alert with it denied, are tested by the phone conditions (qa-conditions.yml, 6).
exact_on() { adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow >/dev/null 2>&1 || true; }
exact_on
log "exact alarms: USE_EXACT_ALARM $(adb shell dumpsys package $PKG | tr -d '\r' | grep -m1 -oE 'android.permission.USE_EXACT_ALARM: granted=(true|false)' || echo 'not listed (as it must be since 0.56.1)'); SCHEDULE_EXACT_ALARM appop (allowed for this run) $(adb shell appops get $PKG SCHEDULE_EXACT_ALARM | tr -d '\r' | tr '\n' ' ')"

# Which parts run (qa-device.yml inputs, audit v2 phase B).
#   QA_ONLY  (`only`):  empty = the whole phone test (A ... M, the UAT-M parts, then W). Otherwise ONLY
#                       the parts named, comma or space separated, from the whole run's parts (OLD_PARTS
#                       and UAT_PARTS below, in their usual order) and w, dnd, longrest, anim, mk, clip, uat. Such a run is
#                       named "(partial ...)" and never opens the release gate. A part leans on
#                       what the parts before it left (part A's workout for b, h, h3; part J's
#                       routines for j2, j3), so name those too; when `a` is not named, the demo
#                       data is loaded first (gate-demo.yaml) so the other parts have data.
#   QA_EXTRA (`extra`): parts added to a WHOLE run (dnd, longrest, anim, mk, clip, uat): dnd, clip, longrest
#                       and anim run after part M, mk after part W. R-932: a split whole run (qa_shards.py) always
#                       passes every u-part, uatc, u701, dnd, longrest, anim and clip; only mk stays opt-in.
#   QA_PROFILE (`profile`): default = the emulator as it boots (411 dp, font 1.0, UTC). owner = the
#                       owner's phone for EVERY part: ~360 dp wide (density 480), font 1.3,
#                       Asia/Kolkata. Part W always sets these itself.
# b = B0 + B; h = H1, H1D, H2; h3 = H3A..C; link = the two widget links; inv = INV-a..e; invf = INV-f1..f3.
OLD_PARTS="a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r br inv invf p0 m"
# UAT work package 4 (17 Oct 2026, U-M3 / U-M4): the member app's risky, never-pressed actions,
# pressed and checked on the screen. Part of every whole run, after part M (they delete and erase,
# so nothing after them leans on their state; each starts from a fresh install + demo or from the
# UAT part before it). uh = a past workout logged, edited, deleted; ur = start while open, untick,
# remove set + Undo, Update routine; un = "Rest alerts are off"; ud = remove demo, load demo, import
# Replace + Undo, Save my history; ue = erase (solo, gym member) + the welcome's "From Hevy".
# UAT WP4b (17 Oct 2026): ub = start-up error screen (database damaged as root), uf = Finish refused
# (write lock held) and on a full phone, ua = auto-pause + "Count it" + "Ended at" (clock moved),
# uv = edit while a workout is open, ug = merge an exercise, uk = real widget + app-icon shortcuts
# (qa/uat-wp4b.sh). Part M also turns on "Include photos in my backup" and checks the photos return.
# R-123: ubk = a fresh install restores a backup FILE from the welcome screen (routines in order,
# settings, profile), then saves a new one from Settings -> Back up and restore (qa/uat-bk.yaml).
UAT_PARTS="uh ur un ud ue ubk ub uf ua uv ug uk"
GATE_PARTS="w dnd longrest anim mk clip uat uatc u701 u355 u344 u358 u366 usel ugym u15 u76 u198 u194 u401 u199 u404 u438 u444 uf438a uf438b ulook uage u439 u436 u336 u61 upic u452 u501 uf510 u456 u458 u454 u576 u673 u858 u638 u461 u702 u721 u420 u727 u951 u957 u952 u729 u731 u792 u698 u750 u781 u782 u782b u891 u917 u1014 u795 u878 u788 u862 u862m u775 u763 u482 u484 u1300 u517 u203 u239 u630 u637 u690 u705 u725 u728 u634 u632 u704 u709 u942 u1011 u1023 u1131 u1132 u1330 u1131g u1131c u1140 u580 u1136a u1136b u1145w u_boardkg u791 feel lbl"
qa_list() { echo "$1" | tr ',;' '  ' | tr '[:upper:]' '[:lower:]' | xargs; }
QA_ONLY_LIST=$(qa_list "${QA_ONLY:-}")
QA_EXTRA_LIST=$(qa_list "${QA_EXTRA:-}")
# Owner decision 17 Oct 2026 (docs/OWNER-INBOX.md #14): a WHOLE run is split into shards that run at
# the same time on their own emulators (scripts/ci/qa_shards.py, qa-device.yml). QA_SHARD = this
# shard's parts. Unlike `only` it is still part of a whole run: every whole-run rule holds (a
# missing server function FAILS, no "partial"), and qa_shards.py check proves the shards together
# ran every part. Ends with shard-done.txt (parts + status) for that check.
QA_SHARD_LIST=$(qa_list "${QA_SHARD:-}")
if [ -n "$QA_SHARD_LIST" ] && [ -n "$QA_ONLY_LIST" ]; then
  log "SHARD FAILED: QA_SHARD and QA_ONLY together (a shard is part of a whole run; only is a partial run)"; status=1
fi
for p in $QA_SHARD_LIST; do
  case " $OLD_PARTS $UAT_PARTS w none " in
    *" $p "*) ;;
    *) log "UNKNOWN PART '$p' in QA_SHARD (known: $OLD_PARTS $UAT_PARTS w, or none = this shard's extras only)"; status=1 ;;
  esac
done
# R-1051: parts that run only alone (`only=`), never in a whole run: a regression guard too slow or too narrow for
# every round. u1051 = 30 cold starts (the "MettleUp could not start" bug, F346).
ALONE_PARTS="u1051 unight ulab1b ulab1bt ulabtab u1208d uf649 uf649look u1405look u1405 u1405logo u1405real u1414 u1410look u1422real u1438real"
for p in $QA_ONLY_LIST; do
  case " $OLD_PARTS $UAT_PARTS $GATE_PARTS $ALONE_PARTS " in
    *" $p "*) ;;
    *) log "UNKNOWN PART '$p' in only (known: $OLD_PARTS $UAT_PARTS $GATE_PARTS $ALONE_PARTS)"; status=1 ;;
  esac
done
# 14 Nov 2026 (run 43562670140, only=r,u199): part R alone started from the demo, so part L's "Jaipur (6)"
# folder was never there and R failed in 47 s at its first Jaipur check. A part of the A..R chain that
# leans on the parts before it (forgeai-qa-lessons trap 27; the same lists as scripts/ci/flows_to_check.py
# CHAIN / ALONE, checked by scripts/ci/test_flow_tools.py) now brings them in: only=r runs A..R, then r.
# 6 Dec 2026 (runs 47650645899 / 47650648131, only=d,ubk,ugym, TF-027): part D checks the Treadmill Run
# part C logs today ("Previous · ..."), so D alone from the demo always failed there; d left ALONE.
QA_CHAIN="a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r"
QA_ALONE="a c e f g p1 p2"
if [ -n "$QA_ONLY_LIST" ]; then
  qa_need=""
  for p in $QA_ONLY_LIST; do
    case " $QA_ALONE " in *" $p "*) continue ;; esac
    case " $QA_CHAIN " in *" $p "*) ;; *) continue ;; esac
    for c in $QA_CHAIN; do
      [ "$c" = "$p" ] && break
      case " $QA_ONLY_LIST $qa_need " in *" $c "*) ;; *) qa_need="$qa_need $c" ;; esac
    done
  done
  if [ -n "$qa_need" ]; then
    log "only: the parts named lean on the parts before them, so these run first too:$qa_need"
    QA_ONLY_LIST=$(qa_list "$QA_ONLY_LIST $qa_need")
  fi
fi
for p in $QA_EXTRA_LIST; do
  case " $GATE_PARTS " in
    *" $p "*) ;;
    *) log "UNKNOWN PART '$p' in extra (known: $GATE_PARTS)"; status=1 ;;
  esac
done
# Does part $1 run in this run?
qa_runs() {
  if [ -n "$QA_ONLY_LIST" ]; then
    case " $QA_ONLY_LIST " in *" $1 "*) return 0 ;; esac
    return 1
  fi
  if [ -n "$QA_SHARD_LIST" ]; then
    case " $QA_SHARD_LIST " in *" $1 "*) return 0 ;; esac
    case " $QA_EXTRA_LIST " in *" $1 "*) return 0 ;; esac
    return 1
  fi
  case " $OLD_PARTS $UAT_PARTS w " in *" $1 "*) return 0 ;; esac
  case " $QA_EXTRA_LIST " in *" $1 "*) return 0 ;; esac
  return 1
}
# Is any part of the whole run (A ... M) named in `only`?
qa_any_old() {
  local p
  for p in $QA_ONLY_LIST $QA_SHARD_LIST; do
    case " $OLD_PARTS " in *" $p "*) return 0 ;; esac
  done
  return 1
}
# UAT U-G4: a part whose server function is missing. A whole run (the one the release gate reads)
# FAILS on it: a gate must never pass a part it did not run. A partial run may still skip it.
qa_server_missing() {
  if [ -z "$QA_ONLY_LIST" ]; then
    status=1
    log "PART $1 FAILED: $2"
  else
    OLDPART_SKIPPED=1
    log "PART $1 SKIPPED (partial run): $2"
  fi
}
QA_PROFILE=${QA_PROFILE:-default}
BASE_FONT=1.0
if [ "$QA_PROFILE" = "owner" ]; then
  BASE_FONT=${W_FONT:-1.3}
  adb shell wm density "${W_DENSITY:-480}" >/dev/null 2>&1 || true
  adb shell settings put system font_scale "$BASE_FONT" >/dev/null 2>&1 || true
  adb shell settings put global auto_time_zone 0 >/dev/null 2>&1 || true
  adb shell cmd alarm set-timezone Asia/Kolkata >/dev/null 2>&1 || adb shell setprop persist.sys.timezone Asia/Kolkata >/dev/null 2>&1 || true
  sleep 3
  log "PROFILE owner: screen $(adb shell wm size | tr -d '\r' | tail -1), density $(adb shell wm density | tr -d '\r' | tail -1), font scale $(adb shell settings get system font_scale | tr -d '\r'), time $(adb shell "date '+%a %d %b %Y %H:%M %Z'" | tr -d '\r')"
  [ "$(adb shell settings get system font_scale | tr -d '\r')" = "$BASE_FONT" ] || { log "PROFILE owner FAILED: font scale not set"; status=1; }
elif [ "$QA_PROFILE" != "default" ]; then
  log "UNKNOWN PROFILE '$QA_PROFILE' (default | owner)"
  status=1
fi
# UAT WP14 (17 Oct 2026): QA_ENV (`env`) = one row of the pairwise phone-setting matrix
# (scripts/ci/pairwise.py, docs/uat/ENV-MATRIX.md), e.g. "font=1.3,width=360,net=flaky,tz=ist,
# saver=on", set for EVERY part, on top of the profile. Only with `only` (a partial run: it never
# opens the release gate). font = font_scale; width 360 = density 480 (411 = the emulator's own);
# net offline = Wi-Fi and data off, flaky = the emulator's slowest link (GPRS speed and delay);
# tz ist / utc; saver on = Battery Saver.
QA_ENV=${QA_ENV:-}
ENV_SAVER=""
# Battery Saver cannot be on while the phone charges, and the emulator starts "on AC": take it off
# the charger first (runs 38997271281...: low_power stayed 0). Part A puts the battery back after
# its screen-off rest, so it calls this again.
env_saver_on() {
  adb shell dumpsys battery unplug >/dev/null 2>&1 || true
  adb shell settings put global low_power 1 >/dev/null 2>&1 || true
  adb shell cmd power set-mode 1 >/dev/null 2>&1 || true
}
if [ -n "$QA_ENV" ]; then
  [ -n "$QA_ONLY_LIST" ] || { log "ENV FAILED: env '$QA_ENV' needs only (a partial run)"; status=1; }
  for env_kv in $(echo "$QA_ENV" | tr ',;' '  '); do
    env_v=${env_kv#*=}
    case "$env_kv" in
      font=1.0|font=1.3)
        BASE_FONT=$env_v; adb shell settings put system font_scale "$env_v" >/dev/null 2>&1 || true ;;
      width=360) adb shell wm density 480 >/dev/null 2>&1 || true ;;
      width=411) adb shell wm density reset >/dev/null 2>&1 || true ;;
      net=online) ;;
      net=offline)
        adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
        adb shell svc wifi disable >/dev/null 2>&1 || true
        adb shell svc data disable >/dev/null 2>&1 || true ;;
      net=flaky)
        adb emu network speed gprs >/dev/null 2>&1 || true
        adb emu network delay gprs >/dev/null 2>&1 || true ;;
      tz=utc|tz=ist)
        [ "$env_v" = ist ] && env_z=Asia/Kolkata || env_z=UTC
        adb shell settings put global auto_time_zone 0 >/dev/null 2>&1 || true
        adb shell cmd alarm set-timezone "$env_z" >/dev/null 2>&1 || adb shell setprop persist.sys.timezone "$env_z" >/dev/null 2>&1 || true ;;
      saver=off) adb shell settings put global low_power 0 >/dev/null 2>&1 || true ;;
      saver=on) ENV_SAVER=on; env_saver_on ;;
      *) log "ENV FAILED: unknown setting '$env_kv' (font=1.0|1.3 width=360|411 net=online|offline|flaky tz=utc|ist saver=off|on)"; status=1 ;;
    esac
  done
  sleep 3
  log "ENV $QA_ENV: screen $(adb shell wm size | tr -d '\r' | tail -1), density $(adb shell wm density | tr -d '\r' | tail -1), font scale $(adb shell settings get system font_scale | tr -d '\r'), time $(adb shell "date '+%a %d %b %Y %H:%M %Z'" | tr -d '\r'), battery saver $(adb shell settings get global low_power | tr -d '\r') ($(adb shell dumpsys power | tr -d '\r' | grep -m1 -oE 'mIsPowered=[a-z]+')), airplane $(adb shell settings get global airplane_mode_on | tr -d '\r')"
fi
# R-917 G6 (6 Dec 2026): the app is portrait-only, so turned sideways Android shows it in a box with its own
# "See and do more" tip on top, and the tip swallows a flow's swipes (run 47583684453: uatr917l2 could not scroll
# to the second switch, twice). Off once for the whole run, so every sideways step of every part sees the app
# (four turn helpers below did not switch it off). A test-phone setting only; the app does not change.
adb shell wm set-letterbox-style --isEducationEnabled false >/dev/null 2>&1 || true
log "parts: only='${QA_ONLY_LIST}' shard='${QA_SHARD_LIST}' extra='${QA_EXTRA_LIST}' profile=$QA_PROFILE env='${QA_ENV}'"

if [ -n "$QA_ONLY_LIST" ]; then
  log "QA_ONLY=$QA_ONLY_LIST: only these parts run (a partial run: it cannot release)"
  if qa_any_old && ! qa_runs a; then
    log "part seed start (demo data for the named parts, part A not named)"
    maestro test --format junit --output "$OUT/part-seed.xml" --test-output-dir "$OUT/part-seed" "$QA_DIR/gate-demo.yaml" \
      > "$OUT/part-seed.log" 2>&1 || { status=1; log "PART SEED FAILED"; }
    free_maestro
  fi
fi
# A shard without part A that holds parts of A ... M starts from the demo, as a partial run does.
if [ -n "$QA_SHARD_LIST" ] && qa_any_old && ! qa_runs a; then
  log "part seed start (shard '$QA_SHARD_LIST': demo data, part A is in another shard)"
  maestro test --format junit --output "$OUT/part-seed.xml" --test-output-dir "$OUT/part-seed" "$QA_DIR/gate-demo.yaml" \
    > "$OUT/part-seed.log" 2>&1 || { status=1; log "PART SEED FAILED"; }
  free_maestro
fi
# ---------------------------------------------------------------- part A
if qa_runs a; then
oldpart_begin a
log "part A start"
maestro test --format junit --output "$OUT/part-a.xml" --test-output-dir "$OUT/part-a" "$QA_DIR/phase1-a.yaml" \
  > "$OUT/part-a.log" 2>&1 || { status=1; log "PART A FAILED"; }
TICK_MS=$(now_ms)
log "rest (30s) started at about device ms $TICK_MS"
adb shell dumpsys notification --noredact > "$OUT/notifications-during-rest.txt"
# The rest's alarm as Android holds it (the audit: an alarm-clock alarm, which Doze never delays).
adb shell dumpsys alarm > "$OUT/alarms-during-rest.txt" 2>/dev/null || true
log "rest alarm during the rest: $(grep -c "$PKG" "$OUT/alarms-during-rest.txt" 2>/dev/null || echo 0) alarm lines for the app; next alarm clock: $(grep -iA2 'next alarm clock' "$OUT/alarms-during-rest.txt" 2>/dev/null | tr -d '\r' | tr '\n' ' ' | cut -c1-200)"
adb exec-out screencap -p > "$OUT/a-end.png"

# Phone goes to sleep for the rest, like a phone on the gym floor: screen off, off the charger,
# and (rest-alert audit) forced into Doze — the deep sleep where a non-alarm-clock alarm can be held
# back for many minutes. The alert must still come on time, with sound and vibration.
adb shell input keyevent KEYCODE_SLEEP
log "screen off"
adb shell dumpsys battery unplug >/dev/null 2>&1 || true
force_deep_idle
sleep 50
adb shell dumpsys notification --noredact > "$OUT/notifications-after-rest.txt"
adb shell dumpsys deviceidle unforce >/dev/null 2>&1 || true
# Put the emulator's deep-Doze switch back as it was, so no later part can fall asleep mid-flow.
if [ "${DOZE_WAS:-}" = "false" ] || [ "${DOZE_WAS:-}" = "0" ]; then
  adb shell dumpsys deviceidle disable deep >/dev/null 2>&1 || true
fi
adb shell dumpsys battery reset >/dev/null 2>&1 || true
[ "$ENV_SAVER" = on ] && env_saver_on
# Rest-alert audit: Android's own record of what last made a SOUND and a BUZZ must be "Rest is
# over" (id 41002) — a posted but silent alert (the bug the owner heard) fails here.
for kind in Sound Vibrate; do
  key=$(grep -oE "m${kind}NotificationKey=[^ ]*" "$OUT/notifications-after-rest.txt" | head -1 | tr -d '\r')
  if echo "$key" | grep -q "|41002|"; then
    log "REST ALERT ${kind}: Rest is over ($key)"
  else
    status=1
    log "REST ALERT ${kind}: NOT from Rest is over (${key:-none})"
  fi
done
# Why a notification left the list: Android's events log keeps every enqueue/cancel with its
# reason (4 = error, 8 = app cancel, 19 = timeout, 10/22 = listener/assistant); logcat -c does
# not clear this buffer. Saved for part A's "Rest is over" (id 41002).
adb logcat -b events -d 2>/dev/null | grep -E "notification_(enqueue|canceled|cancel)" | grep -i forgeai > "$OUT/a-notif-events.txt" || true
adb logcat -d 2>/dev/null | grep -iE "bad notification|NotifInflat|onNotificationError|ForgeRest" > "$OUT/a-notif-errors.txt" || true
log "rest alert events: $(grep -c '41002' "$OUT/a-notif-events.txt" 2>/dev/null || echo 0) lines for id 41002 (a-notif-events.txt)"
adb shell dumpsys alarm | grep -i -A3 "$PKG" > "$OUT/alarms.txt" || true
# Which way the end of the rest went (RestCard.kt logs it under the tag ForgeRest): run 38081757903
# had the alarm on time but no "Rest is over" 50 s later, and no log of that window. Saved now,
# before part B's Maestro clears logcat.
adb logcat -d -v time > "$OUT/a-rest-logcat.txt" 2>/dev/null || true
log "rest end path (ForgeRest lines): $(grep 'ForgeRest' "$OUT/a-rest-logcat.txt" 2>/dev/null | sed 's/^.*ForgeRest[^:]*: //' | tr '\n' ';' | cut -c1-600)"
# R-590 (15 Nov 2026): the app rings "Rest is over" itself only where the phone took the channel's
# sound (OPPO / ColorOS). The emulator keeps it, so the app must answer "channel-rings" and never
# ring a second time ("rang" here = two sounds on a Pixel or Samsung).
if grep -q 'Rest is over app ring: rang' "$OUT/a-rest-logcat.txt" 2>/dev/null; then
  status=1
  log "REST APP RING FAILED: the app rang too although the channel keeps its sound (two sounds)"
elif grep -q 'Rest is over app ring: channel-rings' "$OUT/a-rest-logcat.txt" 2>/dev/null; then
  log "REST APP RING: OK (channel-rings: the channel's sound only, no second ring)"
else
  status=1
  log "REST APP RING FAILED: no 'channel-rings' answer ($(grep -o 'Rest is over app ring: [^ ]*' "$OUT/a-rest-logcat.txt" 2>/dev/null | head -1))"
fi
adb shell input keyevent KEYCODE_WAKEUP
sleep 1
adb shell wm dismiss-keyguard || true
log "screen on"

# When did "Rest is over" post, compared with when it was due (the rest card's end time, read
# from the dump taken during the rest)? Fails when more than REST_LATE_BUDGET_S (5 s) late.
python3 "$QA_DIR/notif.py" over-locked "$OUT/notifications-after-rest.txt" "$TICK_MS" "$OUT/notifications-during-rest.txt" >> "$OUT/timeline.txt" || status=1
# 15 Oct 2026 (owner: "the sound should not change"): the screen-off "Rest is over" channel plays
# the app's own rest-done sound (a raw resource of the app), not the phone's default tone, and the
# old default-tone channel "rest-timer" is gone.
REST_SOUND_CH=$(grep -o "NotificationChannel{mId='rest-over-sound'[^}]*" "$OUT/notifications-after-rest.txt" 2>/dev/null | head -1)
if printf '%s' "$REST_SOUND_CH" | grep -q "mSound=android.resource://com.mettleup.app/raw/forge_rest_done" \
   && ! grep -q "NotificationChannel{mId='rest-timer'.*mDeleted=false" "$OUT/notifications-after-rest.txt"; then
  log "REST SOUND: OK (rest-over-sound plays the app's own rest sound; old rest-timer channel gone)"
else
  status=1
  log "REST SOUND FAILED: $(printf '%s' "$REST_SOUND_CH" | grep -o 'mSound=[^,]*' || echo 'no rest-over-sound channel')"
fi
# 13 Oct 2026: ONE workout notification at a time — after the rest "Rest is over" shows ALONE (the
# live workout card is down until it goes), and during the rest the rest card was alone.
python3 "$QA_DIR/notif.py" alone "$OUT/notifications-after-rest.txt" >> "$OUT/timeline.txt" || status=1
python3 "$QA_DIR/notif.py" alone "$OUT/notifications-during-rest.txt" >> "$OUT/timeline.txt" || status=1
# v0.26.1: the rest card was showing during the rest (what a paired watch would show); Phase 6:
# with its three buttons in the order Done, +15 s, Skip (the next set exists, so Done shows).
python3 "$QA_DIR/notif.py" card "$OUT/notifications-during-rest.txt" "Rest 0:30" >> "$OUT/timeline.txt" || status=1
oldpart_end a
fi  # part a

# ---------------------------------------------------------------- part B
if qa_runs b; then
oldpart_begin b
adb shell cmd statusbar expand-notifications
sleep 2
adb exec-out screencap -p > "$OUT/b-shade.png"
log "part B0 start"
maestro test --format junit --output "$OUT/part-b0.xml" --test-output-dir "$OUT/part-b0" "$QA_DIR/phase1-b0.yaml" \
  > "$OUT/part-b0.log" 2>&1 || { status=1; log "PART B0 FAILED"; }
# v0.37.1 (audit C4): the notification was tapped and the app is back on the workout: "Rest is
# over" has gone and the live workout card is BACK. ("alone" cannot tell a live card that never
# returned from one that did.)
sleep 3
adb shell dumpsys notification --noredact > "$OUT/b-after-tap.txt"
python3 "$QA_DIR/notif.py" live-back "$OUT/b-after-tap.txt" >> "$OUT/timeline.txt" || status=1
free_maestro
log "part B start"
maestro test --format junit --output "$OUT/part-b.xml" --test-output-dir "$OUT/part-b" "$QA_DIR/phase1-b.yaml" \
  > "$OUT/part-b.log" 2>&1 || { status=1; log "PART B FAILED"; }
oldpart_end b
fi  # part b

# ---------------------------------------------------------------- part C (Phase 2 exercises)
if qa_runs c; then
oldpart_begin c
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
# Part B's Maestro driver can still hold its port right after B ends; a third session then
# fails "Failed to bind to address :36609" before its first step. Stop it and let it go.
free_maestro
log "part C start"
maestro test --format junit --output "$OUT/part-c.xml" --test-output-dir "$OUT/part-c" "$QA_DIR/phase2-c.yaml" \
  > "$OUT/part-c.log" 2>&1 || { status=1; log "PART C FAILED"; }
oldpart_end c
fi  # part c

# ---------------------------------------------------------------- part D (Phase 3 progress)
if qa_runs d; then
oldpart_begin d
# Two SAMPLE pictures in the phone's gallery for the progress-photo steps (they say "Sample
# photo" on them). Media scan so Android's photo picker lists them.
push_fixture "$QA_DIR/fixtures/sample-progress-1.png" /sdcard/Pictures/forgeai-sample-1.png
push_fixture "$QA_DIR/fixtures/sample-progress-2.png" /sdcard/Pictures/forgeai-sample-2.png
for f in forgeai-sample-1.png forgeai-sample-2.png; do
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Pictures/$f" >/dev/null 2>&1 || true
done
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
log "media store: $(wait_media forgeai-sample 2 20 images/media) sample pictures"
free_maestro
log "part D start"
maestro test --format junit --output "$OUT/part-d.xml" --test-output-dir "$OUT/part-d" "$QA_DIR/phase3-d.yaml" \
  > "$OUT/part-d.log" 2>&1 || { status=1; log "PART D FAILED"; }
oldpart_end d
fi  # part d

# ---------------------------------------------------------------- part E (records live + share)
if qa_runs e; then
oldpart_begin e
free_maestro
log "part E start"
maestro test --format junit --output "$OUT/part-e.xml" --test-output-dir "$OUT/part-e" "$QA_DIR/phase3-e.yaml" \
  > "$OUT/part-e.log" 2>&1 || { status=1; log "PART E FAILED"; }
oldpart_end e
fi  # part e

# ---------------------------------------------------------------- part F (v0.25.1: figure + best pace)
if qa_runs f; then
oldpart_begin f
free_maestro
log "part F start"
maestro test --format junit --output "$OUT/part-f.xml" --test-output-dir "$OUT/part-f" "$QA_DIR/v0251-f.yaml" \
  > "$OUT/part-f.log" 2>&1 || { status=1; log "PART F FAILED"; }
oldpart_end f
fi  # part f

# ---------------------------------------------------------------- part G (v0.26.0: routines and plans)
if qa_runs g; then
oldpart_begin g
# A routine file "someone shared", in Downloads, for the import steps.
push_fixture "$QA_DIR/fixtures/qa-shared.forgeai.json" /sdcard/Download/qa-shared.forgeai.json
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/qa-shared.forgeai.json" >/dev/null 2>&1 || true
# The broadcast is a no-op on newer Android; a volume scan makes the file picker list it (as for part D's photos).
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
log "downloads: $(wait_media qa-shared 1 20 downloads) routine file"
free_maestro
log "part G start"
maestro test --format junit --output "$OUT/part-g.xml" --test-output-dir "$OUT/part-g" "$QA_DIR/v0260-g.yaml"   > "$OUT/part-g.log" 2>&1 || { status=1; log "PART G FAILED"; }
oldpart_end g
fi  # part g

# ---------------------------------------------------------------- part H (v0.26.1: the watch's rest card)
if qa_runs h; then
oldpart_begin h
# The cloud phone cannot pair a watch. A watch shows exactly the phone's swipe-away alerts and
# runs their buttons on the phone, so the card, its buttons and the end alert are proven here.
free_maestro
log "part H1 start"
maestro test --format junit --output "$OUT/part-h1.xml" --test-output-dir "$OUT/part-h1" "$QA_DIR/v0261-h.yaml" \
  > "$OUT/part-h1.log" 2>&1 || { status=1; log "PART H1 FAILED"; }
adb shell dumpsys notification --noredact > "$OUT/h-card-after-plus15.txt"
# The card must be swipe-away (no ongoing / no-clear flag), on its Phase 2 channel (rest-card-v2,
# no sound), with its three buttons in the order −15 s, +15 s, Skip (owner, 5 Dec 2026: no
# "Complete set"). Its shade view counts down; notif.py reads the title it still sets.
python3 "$QA_DIR/notif.py" card "$OUT/h-card-after-plus15.txt" "Rest 3:15" "Barbell Bench Press, set 2" >> "$OUT/timeline.txt" || status=1
# R-910 G6 life events on the lock-screen rest card (6 Dec 2026), while this rest (3:15) still runs:
# L1 the screen off 20 s and on again; L2 the phone offline 15 s. After each, the same card must still show,
# alone, with the same title, set and buttons (notif.py card + alone), and a picture of the shade is kept.
# (App killed during a rest is H2 below: the card's buttons work with the process stopped. Left open
# 10 minutes is at the end of part H3.)
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_SLEEP; sleep 20
adb shell input keyevent KEYCODE_WAKEUP; sleep 1; adb shell wm dismiss-keyguard >/dev/null 2>&1 || true; sleep 2
adb shell dumpsys notification --noredact > "$OUT/h-r910-l1-screen-on.txt"
python3 "$QA_DIR/notif.py" card "$OUT/h-r910-l1-screen-on.txt" "Rest 3:15" "Barbell Bench Press, set 2" >> "$OUT/timeline.txt" || { status=1; log "R910 L1 FAILED: the rest card changed or went after the screen was off"; }
python3 "$QA_DIR/notif.py" alone "$OUT/h-r910-l1-screen-on.txt" >> "$OUT/timeline.txt" || status=1
adb shell cmd statusbar expand-notifications; sleep 2
adb exec-out screencap -p > "$OUT/h-r910-l1-shade-after-screen-off.png"
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
adb shell svc wifi disable >/dev/null 2>&1 || true
adb shell svc data disable >/dev/null 2>&1 || true
sleep 15
adb shell dumpsys notification --noredact > "$OUT/h-r910-l2-offline.txt"
python3 "$QA_DIR/notif.py" card "$OUT/h-r910-l2-offline.txt" "Rest 3:15" "Barbell Bench Press, set 2" >> "$OUT/timeline.txt" || { status=1; log "R910 L2 FAILED: the rest card changed or went while offline"; }
python3 "$QA_DIR/notif.py" alone "$OUT/h-r910-l2-offline.txt" >> "$OUT/timeline.txt" || status=1
adb shell cmd statusbar expand-notifications; sleep 2
adb exec-out screencap -p > "$OUT/h-r910-l2-shade-offline.png"
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
adb shell svc wifi enable >/dev/null 2>&1 || true
adb shell svc data enable >/dev/null 2>&1 || true
sleep 3
# Owner decision (5 Dec 2026): "−15 s" on that card from the shade (back to "Rest 3:00", set 2),
# then a tap on the card opens the app, where set 2 is ticked by hand: its rest starts, so the card
# names set 3. H2 then uses THIS card's Skip.
free_maestro
log "part H1D start"
maestro test --format junit --output "$OUT/part-h1d.xml" --test-output-dir "$OUT/part-h1d" "$QA_DIR/v0261-h1d.yaml"   > "$OUT/part-h1d.log" 2>&1 || { status=1; log "PART H1D FAILED"; }
adb shell dumpsys notification --noredact > "$OUT/h-card-after-done.txt"
python3 "$QA_DIR/notif.py" card "$OUT/h-card-after-done.txt" "Rest 3:00" "Barbell Bench Press, set 3" >> "$OUT/timeline.txt" || status=1
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_HOME
sleep 3
# Android stops a background app to save memory; the card's buttons must still work.
adb shell am kill "$PKG"
sleep 3
log "app process after kill: '$(adb shell pidof $PKG | tr -d '\r')' (empty = stopped)"
free_maestro
log "part H2 start"
maestro test --format junit --output "$OUT/part-h2.xml" --test-output-dir "$OUT/part-h2" "$QA_DIR/v0261-h2.yaml" \
  > "$OUT/part-h2.log" 2>&1 || { status=1; log "PART H2 FAILED"; }
adb shell dumpsys notification --noredact > "$OUT/h-after-rest-app-open.txt"
adb logcat -d -v time > "$OUT/h2-rest-logcat.txt" 2>/dev/null || true
log "H2 rest end path (ForgeRest lines): $(grep 'ForgeRest' "$OUT/h2-rest-logcat.txt" 2>/dev/null | sed 's/^.*ForgeRest[^:]*: //' | tr '\n' ';' | cut -c1-600)"
adb shell cmd statusbar expand-notifications
sleep 2
adb exec-out screencap -p > "$OUT/h-117-shade-rest-over.png"
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
python3 "$QA_DIR/notif.py" over-open "$OUT/h-after-rest-app-open.txt" >> "$OUT/timeline.txt" || status=1
# v0.37.1: "Rest is over" names the set that is next (set 4 of 4 is still to do here). The last
# set's "All sets done" is checked in part H3, after that set.
python3 "$QA_DIR/notif.py" over-text "$OUT/h-after-rest-app-open.txt" "Bench Press, set 4" >> "$OUT/timeline.txt" || status=1
# v0.37.1 (audit C4): the app-open "Rest is over" goes by itself after 60 s, and the live workout
# card comes BACK (its timeout's delete intent, and the app's own re-post).
sleep 65
adb shell dumpsys notification --noredact > "$OUT/h-after-over-timeout.txt"
python3 "$QA_DIR/notif.py" live-back "$OUT/h-after-over-timeout.txt" >> "$OUT/timeline.txt" || status=1
oldpart_end h
fi  # part h

# ---------------------------------------------------------------- part H3 (v0.37.1, audit C1)
if qa_runs h3; then
oldpart_begin h3
# The live workout card with ForgeAI CLOSED (Android stopped it in the background). Owner decision
# (5 Dec 2026): the card has NO button ("Complete set" saved the suggested numbers in one tap).
# H3A leaves the app on set 4 (the last) and goes home; the script stops the app's process and
# checks the card is back with no button; H3B taps the card, which opens the app, ticks set 4
# there and goes home: set 4's rest runs (the rest card alone, "All sets done"). The rest runs out
# ("Rest is over", alone, no button); H3C opens the app: set 4 is ticked and no second rest
# starts; the app in front clears "Rest is over" and the live card is back.
# (A "Complete set" from the WATCH with the app closed still takes the phone's OfflineTick road;
# the cloud phone cannot pair a watch, so unit tests hold that road.)
free_maestro
log "part H3A start"
maestro test --format junit --output "$OUT/part-h3a.xml" --test-output-dir "$OUT/part-h3a" "$QA_DIR/v0371-h3a.yaml" \
  > "$OUT/part-h3a.log" 2>&1 || { status=1; log "PART H3A FAILED"; }
sleep 3
adb shell am kill "$PKG"
sleep 3
log "H3: app process after kill: '$(adb shell pidof $PKG | tr -d '\r')' (empty = stopped)"
adb shell dumpsys notification --noredact > "$OUT/h3-before-tap.txt"
python3 "$QA_DIR/notif.py" live-back "$OUT/h3-before-tap.txt" "-" >> "$OUT/timeline.txt" || status=1
free_maestro
log "part H3B start"
maestro test --format junit --output "$OUT/part-h3b.xml" --test-output-dir "$OUT/part-h3b" "$QA_DIR/v0371-h3b.yaml" \
  > "$OUT/part-h3b.log" 2>&1 || { status=1; log "PART H3B FAILED"; }
adb shell dumpsys notification --noredact > "$OUT/h3-after-tap.txt"
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
python3 "$QA_DIR/notif.py" rest-up "$OUT/h3-after-tap.txt" "Rest 0:30" "All sets done" >> "$OUT/timeline.txt" || status=1
python3 "$QA_DIR/notif.py" alone "$OUT/h3-after-tap.txt" >> "$OUT/timeline.txt" || status=1
sleep 40
adb shell dumpsys notification --noredact > "$OUT/h3-after-rest.txt"
adb logcat -d -v time > "$OUT/h3-logcat.txt" 2>/dev/null || true
log "H3 tap and rest path (ForgeRest lines): $(grep 'ForgeRest' "$OUT/h3-logcat.txt" 2>/dev/null | sed 's/^.*ForgeRest[^:]*: //' | tr '\n' ';' | cut -c1-600)"
python3 "$QA_DIR/notif.py" over-text "$OUT/h3-after-rest.txt" "All sets done" >> "$OUT/timeline.txt" || status=1
python3 "$QA_DIR/notif.py" alone "$OUT/h3-after-rest.txt" >> "$OUT/timeline.txt" || status=1
free_maestro
log "part H3C start"
maestro test --format junit --output "$OUT/part-h3c.xml" --test-output-dir "$OUT/part-h3c" "$QA_DIR/v0371-h3c.yaml" \
  > "$OUT/part-h3c.log" 2>&1 || { status=1; log "PART H3C FAILED"; }
sleep 3
adb shell dumpsys notification --noredact > "$OUT/h3-app-open.txt"
python3 "$QA_DIR/notif.py" live-back "$OUT/h3-app-open.txt" >> "$OUT/timeline.txt" || status=1
# R-910 G6 life event L3 (6 Dec 2026): the workout left open in front for 10 minutes, the screen kept on. The live
# card must still be the one workout notification (no rest card or "Rest is over" coming back by itself), the app
# still running, and the app's notification lines in the log are counted per minute (printed: a card re-posted in
# a loop shows here). Pictures before and after.
adb shell svc power stayon true >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb exec-out screencap -p > "$OUT/h3-r910-l3-before-10-min.png"
sleep 600
adb exec-out screencap -p > "$OUT/h3-r910-l3-after-10-min.png"
adb shell dumpsys notification --noredact > "$OUT/h3-r910-l3-after-10-min.txt"
python3 "$QA_DIR/notif.py" live-back "$OUT/h3-r910-l3-after-10-min.txt" >> "$OUT/timeline.txt" || { status=1; log "R910 L3 FAILED: after 10 minutes open, the live card is not the one workout notification"; }
python3 "$QA_DIR/notif.py" alone "$OUT/h3-r910-l3-after-10-min.txt" >> "$OUT/timeline.txt" || status=1
adb logcat -d -v time > "$OUT/h3-r910-l3-logcat.txt" 2>/dev/null || true
r910_pid=$(adb shell pidof "$PKG" | tr -d '\r')
r910_lines=$(grep -c 'ForgeRest' "$OUT/h3-r910-l3-logcat.txt" 2>/dev/null || true)
log "R910 L3: after 10 minutes open, app process '$r910_pid' (empty = stopped), ForgeRest log lines ${r910_lines:-0} (about $(( ${r910_lines:-0} / 10 )) a minute)"
[ -n "$r910_pid" ] || { status=1; log "R910 L3 FAILED: the app stopped while left open"; }
adb shell svc power stayon false >/dev/null 2>&1 || true
oldpart_end h3
fi  # part h3

# ---------------------------------------------------------------- part P1 (15 Oct 2026: plates and bars)
if qa_runs p1; then
oldpart_begin p1
free_maestro
log "part P1 start"
maestro test --format junit --output "$OUT/part-p1.xml" --test-output-dir "$OUT/part-p1" "$QA_DIR/p1-plates.yaml" > "$OUT/part-p1.log" 2>&1 || { status=1; log "PART P1 FAILED"; }
adb shell input keyevent KEYCODE_HOME
oldpart_end p1
fi  # part p1

# ---------------------------------------------------------------- part P2 (15 Oct 2026: pause the workout)
if qa_runs p2; then
oldpart_begin p2
# Paused, the duration must not move: its accessibility label is read twice, 70 s apart.
# The 70 s wait reads the SCREEN: keep it awake (review).
adb shell svc power stayon true >/dev/null 2>&1 || true
free_maestro
log "part P2 start"
if maestro test --format junit --output "$OUT/part-p2a.xml" --test-output-dir "$OUT/part-p2a" "$QA_DIR/p2-pause-a.yaml" > "$OUT/part-p2a.log" 2>&1; then
  p2_label() { adb shell uiautomator dump /sdcard/p2.xml >/dev/null 2>&1; adb pull /sdcard/p2.xml "$OUT/$1" >/dev/null 2>&1; grep -o 'content-desc="Workout duration[^"]*"' "$OUT/$1" | head -1; }
  first=$(p2_label p2-first.xml)
  sleep 70
  second=$(p2_label p2-second.xml)
  log "P2 paused label: $first / 70 s later: $second"
  if [ -n "$first" ] && [ "$first" = "$second" ]; then
    log "P2 PAUSE OK: the duration did not move in 70 s"
  else
    status=1
    log "P2 PAUSE FAILED: the paused duration moved or was not found"
  fi
  free_maestro
  maestro test --format junit --output "$OUT/part-p2b.xml" --test-output-dir "$OUT/part-p2b" "$QA_DIR/p2-pause-b.yaml" > "$OUT/part-p2b.log" 2>&1 || { status=1; log "PART P2B FAILED"; }
else
  status=1
  log "PART P2A FAILED"
fi
adb shell input keyevent KEYCODE_HOME
oldpart_end p2
fi  # part p2

# ---------------------------------------------------------------- part I (v0.27.0: the rest of Phase 5)
if qa_runs i; then
oldpart_begin i
# A Strong export "someone made" (older layout, pounds and miles), in Downloads, for the import.
push_fixture "$QA_DIR/fixtures/qa-strong.csv" /sdcard/Download/qa-strong.csv
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
# v0.39.0: take Health Connect access away first (the install grants every permission), so part I
# presses "Connect" for real and must see the system's permission screen open. Logcat is read
# after: the app logs "permission screen did not open" when Android refuses the request.
for perm in android.permission.health.WRITE_EXERCISE android.permission.health.WRITE_ACTIVE_CALORIES_BURNED; do
  adb shell pm revoke "$PKG" "$perm" > "$OUT/i-hc-revoke.txt" 2>&1 || log "HEALTH CONNECT: could not revoke $perm ($(tr -d '\r' < "$OUT/i-hc-revoke.txt"))"
done
adb logcat -c 2>/dev/null || true
free_maestro
log "part I start"
maestro test --format junit --output "$OUT/part-i.xml" --test-output-dir "$OUT/part-i" "$QA_DIR/v0270-i.yaml"   > "$OUT/part-i.log" 2>&1 || { status=1; log "PART I FAILED"; }
adb logcat -d -s ForgeHealth > "$OUT/i-health-logcat.txt" 2>/dev/null || true
if grep -q "did not open" "$OUT/i-health-logcat.txt"; then
  status=1
  log "HEALTH CONNECT: the permission screen did not open (see i-health-logcat.txt)"
fi
# The reminders the app set (expo keeps them as alarms) and the widget the home screen holds.
# NB: a count of dumpsys LINES that mention the app, not a count of alarms (audit QA-27).
adb shell dumpsys alarm | grep -c "com.mettleup.app" > "$OUT/i-alarm-count.txt" 2>/dev/null || true
log "dumpsys alarm lines mentioning the app after part I (not an alarm count): $(cat "$OUT/i-alarm-count.txt" 2>/dev/null)"
adb shell dumpsys appwidget > "$OUT/i-appwidget.txt" 2>/dev/null || true
log "home-screen widget list saved (i-appwidget.txt); ForgeAI widget lines: $(grep -c 'com.forgeai.phone.TodayWidget' "$OUT/i-appwidget.txt" 2>/dev/null)"
oldpart_end i
fi  # part i

# ---------------------------------------------------------------- widget link (audit Phase 6, PH-09)
# The Today widget's Start / Resume opens forgeai://workout/start?routine=<id> (plus the widget's
# own secret token). A link WITHOUT that token never starts a workout by itself, and one with no
# routine, or a routine that does not exist, lands on the Workout tab. Here: the app idle (part I
# finished its workout, none is open), the link opened with adb, then a short Maestro part
# (phase6-link.yaml) reads the screen: "Start empty workout", and no open workout's texts. Also
# no "Workout in progress" notification may appear (notif.py no-ongoing, dumps before and after).
# Part I2 starts the app afresh after this, so the screen it leaves does not matter.
# F438 10.12 (TF-181): right after the row opens, before anything scrolls, both buttons must be WHOLE on screen.
# A button cut at the list's edge reports a shorter box, so each must be at least 44 dp tall (both are 48-50 dp).
lab_buttons_whole() {  # $1 = tag
  local dump="$OUT/lab-buttons-$1.xml" dens
  timeout 15 adb shell uiautomator dump /sdcard/lab-buttons.xml >/dev/null 2>&1; adb pull /sdcard/lab-buttons.xml "$dump" >/dev/null 2>&1
  dens=$(adb shell wm density | tr -d '\r' | grep -oE '[0-9]+' | tail -1)
  if python3 - "$dump" "${dens:-420}" <<'PYEOF'
import re, sys
xml = open(sys.argv[1], encoding='utf-8', errors='replace').read()
dp = int(sys.argv[2]) / 160
bad = []
for rid in ('body-part-start-empty', 'body-part-next'):
  m = re.search(r'resource-id="' + rid + r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml)
  if not m:
      bad.append(rid + ' not on screen')
      continue
  h = (int(m.group(4)) - int(m.group(2))) / dp
  print(f'{rid}: {h:.0f} dp tall')
  if h < 44:
      bad.append(f'{rid} cut at the edge ({h:.0f} dp of about 50)')
if bad:
  print('; '.join(bad))
  sys.exit(1)
PYEOF
  then log "BUTTONS $1: both buttons whole after the row opened"
  else log "BUTTONS $1 FAILED: the opened card's buttons are not whole on screen (F438 10.12, TF-181; $dump)"; return 1; fi
}
widget_link() {
  local name="$1" url="$2" before="$OUT/link-$1-notif-before.txt" after="$OUT/link-$1-notif-after.txt" res bad=""
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  adb shell dumpsys notification --noredact > "$before"
  free_maestro
  res=$(adb shell am start -W -a android.intent.action.VIEW -d "\"$url\"" "$PKG" 2>&1 | tr -d '\r')
  echo "$res" > "$OUT/link-$name-am.txt"
  log "WIDGET LINK $name: am start -W $url -> $(echo "$res" | grep -E '^(Status|Error|Warning)' | tr '\n' ' ')"
  sleep 5
  log "part link$name start"
  maestro test --format junit --output "$OUT/part-link$name.xml" --test-output-dir "$OUT/part-link$name" "$QA_DIR/phase6-link.yaml" \
    > "$OUT/part-link$name.log" 2>&1 || { status=1; log "PART LINK$(echo "$name" | tr '[:lower:]' '[:upper:]') FAILED"; bad="the Workout tab did not show, or an open workout did (part-link$name.log, link-$name.png)"; }
  # F438 10.12 (TF-181, run 50578950882): the row was opened in place (no scroll by the test): both buttons whole.
  # Measure only after a pass: after a failure the after-failure look has scrolled, so the measure proves nothing
  # (run 50606559596 said "whole" while the flow had failed on the cut buttons).
  if [ -z "$bad" ]; then
    lab_buttons_whole "link$name" || bad="the opened body-part card's buttons are cut at the edge (TF-181)"
  else
    log "BUTTONS link$name: not measured (the flow failed; the after-failure look scrolled the page)"
  fi
  adb exec-out screencap -p > "$OUT/link-$name.png"
  adb shell dumpsys notification --noredact > "$after"
  if echo "$res" | grep -qiE "^Error|unable to resolve"; then
    bad="${bad:+$bad; }the link did not open ForgeAI ($(echo "$res" | grep -iE '^Error|unable to resolve' | head -1))"
  fi
  # A "Workout in progress" card that was not there before the link = a workout was started.
  if python3 "$QA_DIR/notif.py" no-ongoing "$before" > /dev/null; then
    python3 "$QA_DIR/notif.py" no-ongoing "$after" > /dev/null || bad="${bad:+$bad; }a live workout notification appeared after the link"
  else
    log "WIDGET LINK $name: note, a \"Workout in progress\" notification was already showing before the link (none should be after part I)"
  fi
  if [ -n "$bad" ]; then
    log "WIDGET LINK $name FAILED: $url: $bad"
    status=1
  else
    log "WIDGET LINK $name: $url opened the Workout tab and started nothing"
  fi
}
if qa_runs link; then
oldpart_begin link
widget_link 1 "forgeai://workout/start"
widget_link 2 "forgeai://workout/start?routine=not-a-routine"
free_maestro
adb shell input keyevent KEYCODE_HOME
oldpart_end link
fi  # part link

# ---------------------------------------------------------------- part I2 (audit Phase 6, PH-01: notifications off)
# Notifications blocked for ForgeAI: Settings → Notifications (redesign R6) says so and offers
# "Turn on notifications". Blocked here by taking the notification permission away (Android stops the app);
# given back right after, for the parts that follow.
if qa_runs i2; then
oldpart_begin i2
adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/i2-revoke.txt" 2>&1 || log "NOTIFICATIONS OFF: could not revoke the permission ($(tr -d '\r' < "$OUT/i2-revoke.txt"))"
sleep 2
free_maestro
log "NOTIFICATIONS OFF: permission now: $(adb shell dumpsys package "$PKG" | tr -d '\r' | grep -o 'android.permission.POST_NOTIFICATIONS: granted=[a-z]*' | head -1)"
log "part I2 start"
maestro test --format junit --output "$OUT/part-i2.xml" --test-output-dir "$OUT/part-i2" "$QA_DIR/phase6-i2.yaml"   > "$OUT/part-i2.log" 2>&1 || { status=1; log "PART I2 FAILED"; }
adb shell pm clear-permission-flags "$PKG" android.permission.POST_NOTIFICATIONS user-set user-fixed >/dev/null 2>&1 || true
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/i2-grant.txt" 2>&1 || true
if adb shell dumpsys package "$PKG" | tr -d '\r' | grep -q "android.permission.POST_NOTIFICATIONS: granted=true"; then
  log "NOTIFICATIONS OFF: permission given back after part I2"
else
  log "NOTIFICATIONS OFF FAILED: the notification permission could not be given back ($(tr -d '\r' < "$OUT/i2-grant.txt"))"
  status=1
fi
adb shell input keyevent KEYCODE_HOME
oldpart_end i2
fi  # part i2

# ---------------------------------------------------------------- part J (v0.28.0: the member's own Hevy routines)
# A real-format Hevy .csv (text dates) with two routines, free workouts and an old name.
if qa_runs j; then
oldpart_begin j
push_fixture "$QA_DIR/fixtures/qa-hevy.csv" /sdcard/Download/qa-hevy.csv
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
free_maestro
log "part J start"
maestro test --format junit --output "$OUT/part-j.xml" --test-output-dir "$OUT/part-j" "$QA_DIR/v0280-j.yaml"   > "$OUT/part-j.log" 2>&1 || { status=1; log "PART J FAILED"; }
oldpart_end j
fi  # part j

# ---------------------------------------------------------------- part J2 (v0.40.0: press, hold, drag a routine)
# The flow brings Push A and Pull A on screen; then a real finger's touch events (down, hold, move, up)
# moves Push A below Pull A, the screen is read back, and the same drag puts it back.
if qa_runs j2; then
oldpart_begin j2
free_maestro
log "part J2 start"
if maestro test --format junit --output "$OUT/part-j2.xml" --test-output-dir "$OUT/part-j2" "$QA_DIR/v0400-j2.yaml" > "$OUT/part-j2.log" 2>&1; then
  j2_dump() { adb shell uiautomator dump /sdcard/j2.xml >/dev/null 2>&1; adb pull /sdcard/j2.xml "$OUT/$1" >/dev/null 2>&1; }
  # A finger: down, hold 0.8 s (past the 350 ms lift, with room for a slow emulator), then move in
  # ten small steps and lift. `input draganddrop` held only ~400 ms and jumped a quarter of the way
  # at once, which a slow UI thread could read as a scroll (review).
  j2_drag() {
    adb shell input motionevent DOWN "$1" "$2"
    sleep 0.8
    for k in 1 2 3 4 5 6 7 8 9 10; do
      adb shell input motionevent MOVE "$1" $(( $2 + ($4 - $2) * k / 10 ))
      sleep 0.05
    done
    adb shell input motionevent UP "$3" "$4"
  }
  j2_dump j2-before.xml
  before=$(python3 "$QA_DIR/drag_check.py" order "$OUT/j2-before.xml" "Push A" "Pull A")
  coords=$(python3 "$QA_DIR/drag_check.py" drag "$OUT/j2-before.xml" "Push A" "Pull A")
  log "J2 before: $before; drag $coords"
  if [ "$before" = "A-first" ] && [ "$coords" != "missing" ]; then
    j2_drag $coords
    sleep 2
    j2_dump j2-after.xml
    adb exec-out screencap -p > "$OUT/j2-after-drag.png" 2>/dev/null || true
    after=$(python3 "$QA_DIR/drag_check.py" order "$OUT/j2-after.xml" "Push A" "Pull A")
    if [ "$after" = "B-first" ]; then
      log "J2 DRAG OK: Pull A is now above Push A"
      # UAT work package 4 (item 14): the new order is SAVED, not only drawn: the app stopped and
      # opened again (the same flow brings both cards on screen) still shows Pull A first.
      back_from="$OUT/j2-after.xml"
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      free_maestro
      log "part J2R start"
      if maestro test --format junit --output "$OUT/part-j2r.xml" --test-output-dir "$OUT/part-j2r" "$QA_DIR/v0400-j2.yaml" > "$OUT/part-j2r.log" 2>&1; then
        j2_dump j2-restart.xml
        kept=$(python3 "$QA_DIR/drag_check.py" order "$OUT/j2-restart.xml" "Push A" "Pull A")
        if [ "$kept" = "B-first" ]; then
          log "J2 ORDER KEPT: after a restart Pull A is still above Push A"
          back_from="$OUT/j2-restart.xml"
        else
          status=1
          log "J2 ORDER NOT KEPT: after a restart the order is '$kept' (want B-first; j2-restart.xml)"
        fi
      else
        status=1
        log "PART J2R FAILED (the routines after a restart: part-j2r.log)"
      fi
      back=$(python3 "$QA_DIR/drag_check.py" drag "$back_from" "Push A" "Pull A")
      j2_drag $back
      sleep 2
      j2_dump j2-back.xml
      again=$(python3 "$QA_DIR/drag_check.py" order "$OUT/j2-back.xml" "Push A" "Pull A")
      [ "$again" = "A-first" ] && log "J2 DRAG BACK OK" || { status=1; log "J2 DRAG BACK FAILED ($again)"; }
    else
      status=1
      log "J2 DRAG FAILED: the order did not change after press-hold-drag ($after)"
    fi
  else
    status=1
    log "J2 DRAG FAILED: cards not found as expected ($before / $coords)"
  fi
else
  status=1
  log "PART J2 FAILED"
fi
adb shell input keyevent KEYCODE_HOME
oldpart_end j2
fi  # part j2

# ---------------------------------------------------------------- part J3 (15 Oct 2026: drag an exercise mid-workout)
# Owner, in the gym: press and hold an exercise in the LIVE workout, every card shrinks to its name
# row, drag it, a buzz as it passes one. j3-workout-drag.yaml opens Push A; the same real finger
# as J2 holds the 2nd exercise's name row and drags it above the 1st; the order is read back
# (drag_check.py ex-names) and j3-end.yaml discards the workout.
if qa_runs j3; then
oldpart_begin j3
free_maestro
log "part J3 start"
# The live workout's clock ticks every second, so `uiautomator dump` can fail to find an idle
# screen (the first v0.44 run got no file at all). Try it a few times, logging why; then fall back
# to Maestro's own view tree (JSON), which drag_check.py also reads.
j3_dump() {
  rm -f "$OUT/$1"
  for t in 1 2 3 4; do
    adb shell rm -f /sdcard/j3.xml >/dev/null 2>&1
    why=$(adb shell uiautomator dump /sdcard/j3.xml 2>&1)
    adb pull /sdcard/j3.xml "$OUT/$1" >/dev/null 2>&1 && [ -s "$OUT/$1" ] && return 0
    log "J3 screen read $t failed: $why"
    sleep 1
  done
  maestro hierarchy > "$OUT/$1" 2> "$OUT/$1.err" && [ -s "$OUT/$1" ] && { log "J3 screen read: Maestro view tree used"; return 0; }
  log "J3 screen read: Maestro view tree failed too ($OUT/$1.err)"
}
# Run 39041035175 (owner phone): after the drop the list sat scrolled so the name rows were just
# above the screen (Lateral Raise's sets on top, its name row off it): the order read "missing".
# Read the order; if no name rows are on screen, bring the list back to its top and read again.
# Still exactly the same check of the order.
j3_names() {  # $1 = dump file name. Prints ONLY the order (its log lines go to stderr + timeline).
  j3_dump "$1" >&2
  local n
  n=$(python3 "$QA_DIR/drag_check.py" ex-names "$OUT/$1")
  if [ "$n" = "missing" ]; then
    log "J3 no name rows on screen in $1: back to the top of the list, read again" >&2
    for _ in 1 2 3; do adb shell input swipe 540 700 540 1900 300 >/dev/null 2>&1; sleep 0.5; done
    sleep 1
    j3_dump "$1" >&2
    n=$(python3 "$QA_DIR/drag_check.py" ex-names "$OUT/$1")
  fi
  if [ "$n" = "missing" ]; then
    # Owner phone, v0.48.0: one card can be taller than the list, so the 2nd name row is never on
    # screen with the 1st. Take the top name, then scroll down to the next one (j3_next).
    local first
    first=$(python3 "$QA_DIR/drag_check.py" ex-first "$OUT/$1")
    if [ "$first" != "missing" ] && j3_next "$1" "$first" >&2; then n="$first|${j3_nx%%|*}"; fi
  fi
  echo "$n"
}
# Scroll the list down from its left edge (the set boxes swallow a drag that starts on them, U-Q1)
# until a name row other than $2 is on screen. Sets j3_nx = "name|x y" (its centre). $1 = dump name.
j3_next() {
  local k
  for k in 1 2 3 4; do
    adb shell input swipe 90 1700 90 1350 600 >/dev/null 2>&1
    sleep 1
    j3_dump "$1.next$k.xml"
    j3_nx=$(python3 "$QA_DIR/drag_check.py" ex-next "$OUT/$1.next$k.xml" "$2")
    if [ "$j3_nx" != "missing" ]; then log "J3 next name row found after $k scroll(s): ${j3_nx%%|*}"; return 0; fi
  done
  log "J3 no second name row after 4 scrolls ($1.next*.xml)"
  return 1
}
if maestro test --format junit --output "$OUT/part-j3.xml" --test-output-dir "$OUT/part-j3" "$QA_DIR/j3-workout-drag.yaml" > "$OUT/part-j3.log" 2>&1; then
  j3_dump j3-before.xml
  j3_before=$(python3 "$QA_DIR/drag_check.py" ex-names "$OUT/j3-before.xml")
  j3_coords=$(python3 "$QA_DIR/drag_check.py" ex-drag "$OUT/j3-before.xml")
  # R-602: also when the 2nd name row is in the dump but not on screen (no place to hold it: ex-drag
  # "missing"), scroll it into view first.
  if [ "$j3_before" = "missing" ] || [ "$j3_coords" = "missing" ]; then
    # The 1st card is taller than the list (owner phone): hold the 2nd name row once it is scrolled
    # into view; every card shrinks to its name row, so dragging to the list's top puts it first.
    j3_top=$(python3 "$QA_DIR/drag_check.py" ex-first "$OUT/j3-before.xml")
    if [ "$j3_top" != "missing" ] && j3_next j3-before.xml "$j3_top"; then
      read -r j3nx j3ny <<< "${j3_nx##*|}"
      j3_before="$j3_top|${j3_nx%%|*}"
      j3_coords="$j3nx $j3ny $j3nx 300"
    fi
  fi
  log "J3 before: $j3_before; drag $j3_coords"
  if [ "$j3_coords" != "missing" ] && [ "$j3_before" != "missing" ]; then
    read -r j3x1 j3y1 j3x2 j3y2 <<< "$j3_coords"
    adb shell input motionevent DOWN "$j3x1" "$j3y1"
    sleep 0.8
    # The cards shrink as the hold lifts the card: photograph that (shrunk list, held card lifted).
    adb exec-out screencap -p > "$OUT/j3-held.png" 2>/dev/null || true
    for k in 1 2 3 4 5 6 7 8 9 10; do
      adb shell input motionevent MOVE "$j3x1" $(( j3y1 + (j3y2 - j3y1) * k / 10 ))
      sleep 0.05
    done
    adb shell input motionevent UP "$j3x2" "$j3y2"
    sleep 2
    j3_after=$(j3_names j3-after.xml)
    j3_first=${j3_before%%|*}; j3_second=${j3_before##*|}
    if [ "$j3_after" = "$j3_second|$j3_first" ]; then
      log "J3 DRAG OK: $j3_second is now above $j3_first"
      # UAT work package 4 (item 14): the order is SAVED: the app stopped, opened again, back into
      # the open workout (uat-j3-resume.yaml): the dragged order still.
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      free_maestro
      log "part J3R start"
      if maestro test --format junit --output "$OUT/part-j3r.xml" --test-output-dir "$OUT/part-j3r" "$QA_DIR/uat-j3-resume.yaml" > "$OUT/part-j3r.log" 2>&1; then
        j3_kept=$(j3_names j3-restart.xml)
        if [ "$j3_kept" = "$j3_second|$j3_first" ]; then
          log "J3 ORDER KEPT: after a restart $j3_second is still above $j3_first"
        else
          status=1
          log "J3 ORDER NOT KEPT: after a restart the order is '$j3_kept' (want '$j3_second|$j3_first'; j3-restart.xml)"
        fi
      else
        status=1
        log "PART J3R FAILED (the open workout after a restart: part-j3r.log)"
      fi
    else
      status=1
      log "J3 DRAG FAILED: order after the drag is '$j3_after' (want '$j3_second|$j3_first')"
    fi
  else
    status=1
    log "J3 DRAG FAILED: two exercises not found on screen ($j3_before / $j3_coords)"
  fi
else
  status=1
  log "PART J3 FAILED"
fi
# Review: always discard (a setup that failed after Push A started would leave it open for later parts).
free_maestro
maestro test --format junit --output "$OUT/j3-end.xml" --test-output-dir "$OUT/j3-end" "$QA_DIR/j3-end.yaml" > "$OUT/j3-end.log" 2>&1 \
  || log "J3 end: no workout to discard, or the discard flow failed (j3-end.log)"
adb shell input keyevent KEYCODE_HOME
oldpart_end j3
fi  # part j3

# ---------------------------------------------------------------- part K (v0.28.0: an export shared to ForgeAI)
# The Files app, as a person shares a file (qa-hevy.csv was pushed to Downloads for part J).
if qa_runs k; then
oldpart_begin k
qa_runs j || push_fixture "$QA_DIR/fixtures/qa-hevy.csv" /sdcard/Download/qa-hevy.csv
adb shell am force-stop dev.mobile.maestro >/dev/null 2>&1 || true
adb shell am force-stop dev.mobile.maestro.test >/dev/null 2>&1 || true
adb shell am start -n com.google.android.documentsui/com.android.documentsui.files.FilesActivity > "$OUT/k-files.txt" 2>&1   || adb shell am start -a android.intent.action.VIEW -d "content://com.android.externalstorage.documents/root/primary" >> "$OUT/k-files.txt" 2>&1   || log "FILES APP DID NOT OPEN"
sleep 8
log "part K start"
maestro test --format junit --output "$OUT/part-k.xml" --test-output-dir "$OUT/part-k" "$QA_DIR/v0280-k.yaml"   > "$OUT/part-k.log" 2>&1 || { status=1; log "PART K FAILED"; }
adb logcat -d -s ForgeShare:W > "$OUT/k-share-log.txt" 2>/dev/null || true
log "share errors logged: $(grep -c 'ForgeShare' "$OUT/k-share-log.txt" 2>/dev/null)"
oldpart_end k
fi  # part k

# ---------------------------------------------------------------- part L (v0.29.0: Import routines from a Hevy link)
# Reads the owner's public Hevy folder on hevy.com in the app's hidden in-app browser (needs the internet).
# Audit Phase 4: first his Hevy HISTORY of those routines (two rounds of Push 1 → … → Leg 2), so
# the folder takes his real rotation and Today after Push 1 is Pull 1, as on his phone.
if qa_runs l; then
oldpart_begin l
push_fixture "$QA_DIR/fixtures/qa-jaipur.csv" /sdcard/Download/qa-jaipur.csv
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
log "downloads: $(wait_media qa-jaipur 1 20 downloads) Jaipur history file"
adb shell am force-stop dev.mobile.maestro >/dev/null 2>&1 || true
adb shell am force-stop dev.mobile.maestro.test >/dev/null 2>&1 || true
log "part L start"
maestro test --format junit --output "$OUT/part-l.xml" --test-output-dir "$OUT/part-l" "$QA_DIR/v0290-l.yaml"   > "$OUT/part-l.log" 2>&1 || { status=1; log "PART L FAILED"; }
oldpart_end l
fi  # part l

# ---------------------------------------------------------------- part N (audit Phase 3: History holds everything)
# Redesign: the Profile feed / Calendar (its search across years: part J's March 2024 Hevy
# workouts), an old workout's edit (⋯ → Edit workout) asks before Back throws it away, Log a past
# workout. Saves nothing, so part M's count holds.
if qa_runs n; then
oldpart_begin n
free_maestro
log "part N start"
maestro test --format junit --output "$OUT/part-n.xml" --test-output-dir "$OUT/part-n" "$QA_DIR/audit3-n.yaml" \
  > "$OUT/part-n.log" 2>&1 || { status=1; log "PART N FAILED"; }
oldpart_end n
fi  # part n

# ---------------------------------------------------------------- part P9 (audit Phase 9: beyond Hevy)
# Weekly goal on the Workout tab's Up next card, the entry bar's step and "Copy to sets below", "Share as text" to Android's
# share menu, "Start records fresh" and back (phase9-p.yaml). Saves one workout (part M reads its
# count afresh). Then the app icon's long-press shortcuts must be in Android's shortcut list:
# "Log body weight", and "Start …" / "Resume workout" (Shortcuts.kt, from the Today widget's answer).
if qa_runs p9; then
oldpart_begin p9
free_maestro
log "part P9 start"
maestro test --format junit --output "$OUT/part-p9.xml" --test-output-dir "$OUT/part-p9" "$QA_DIR/phase9-p.yaml" \
  > "$OUT/part-p9.log" 2>&1 || { status=1; adb exec-out screencap -p > "$OUT/p9-failed.png"; log "PART P9 FAILED (part-p9.log, p9-failed.png)"; }
adb shell dumpsys shortcut > "$OUT/p9-shortcuts.txt" 2>/dev/null || true
# Labels may be redacted in the dump on some images; the ids ("today", "weight") never are.
if grep -qE "Log body weight|id=weight" "$OUT/p9-shortcuts.txt" && grep -qE "Start workout|Start [A-Za-z0-9]|Resume workout|id=today" "$OUT/p9-shortcuts.txt"; then
  log "APP ICON SHORTCUTS: present ($(grep -oE 'longLabel=[^,}]*' "$OUT/p9-shortcuts.txt" | grep -iE 'Start|Resume|body weight' | sort -u | tr '\n' ';' | cut -c1-200))"
else
  status=1
  log "APP ICON SHORTCUTS: MISSING from dumpsys shortcut (p9-shortcuts.txt)"
fi
oldpart_end p9
fi  # part p9

# ---------------------------------------------------------------- part R (the 3-tab redesign, photographed)
# Workout tab (Up next, folders, a routine's and a folder's ⋯, Explore), Profile (header, the
# chart in each chip and range, a bar tapped, the 4 tiles' screens, a feed card and its ⋯, a
# workout page, an exercise page's 3 tabs), Settings and 3 of its pages, Edit profile, and the
# gym's real shop on the LIVE server: join the run's own shop gym (qa_gym shop, "QA Test Gym") from
# the Gym tab (R-77: in no gym there is no third tab), order the shaker, see it Ordered, cancel it, leave; the sample
# shop is gone (R-77) (redesign-r.yaml). Saves no workout. Its screenshots
# (r-*.png) are gathered in qa-out/redesign/ (Maestro writes them into the part's output folder,
# or on an older Maestro the working folder).
if qa_runs r; then
oldpart_begin r
free_maestro
qa_gym shop || true
log "part R start (shop gym $TCODE)"
maestro test -e "TCODE=$TCODE" -e "TGYM=$TGYM" --format junit --output "$OUT/part-r.xml" --test-output-dir "$OUT/part-r" "$QA_DIR/redesign-r.yaml" \
  > "$OUT/part-r.log" 2>&1 || { status=1; adb exec-out screencap -p > "$OUT/r-failed.png"; log "PART R FAILED (part-r.log, r-failed.png)"; }
mkdir -p "$OUT/redesign"
{ find "$OUT/part-r" -name "r-*.png" 2>/dev/null; find "$PWD" -maxdepth 1 -name "r-*.png" 2>/dev/null; } \
  | while read -r f; do cp "$f" "$OUT/redesign/" 2>/dev/null; done
log "REDESIGN TOUR: $(find "$OUT/redesign" -name "r-*.png" 2>/dev/null | wc -l | tr -d ' ') screenshots in qa-out/redesign/"
oldpart_end r
fi  # part r

# ---------------------------------------------------------------- part BR (gym branding, Level 1)
# R-77 first (brand-welcome.yaml): the brand gym's invite link opened at the app, join it, its "Welcome to"
# opening, the home-screen icon pop-up (checked and closed with "Not now" when the gym has a logo),
# Workout, Settings → Your gym's "Leave <gym>" row, and Leave from there. Then brand-theme.yaml:
# join the run's own brand gym (qa_gym brand, "QA BRAND GYM"; was RAMS01 until 9 Nov 2026) on the
# LIVE server from the Gym tab, photograph Workout, Profile, Shop and a product in the gym's colours, relaunch (the
# opening again), leave (ForgeAI's look back). brand-welcome runs first: the pop-up shows once per
# gym, and the start-up screen check below reads brand-theme's join + relaunch as the last two
# "plain" lines before its Leave. Needs supabase/migrations/0005_gym_theme.sql on
# the server: probed first with a harmless call (a made-up owner key): 404 = the function is not
# there yet, so the part is skipped and says so, instead of failing on "That code didn't match".
br_probe() {
  local url key
  url=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabaseUrl'])" "$QA_DIR/../app.json" 2>/dev/null)
  key=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabasePublishableKey'])" "$QA_DIR/../app.json" 2>/dev/null)
  [ -n "$url" ] && [ -n "$key" ] || { echo "no-config"; return; }
  curl -s -o /dev/null -w '%{http_code}' -X POST "$url/rest/v1/rpc/owner_set_brand" \
    -H "apikey: $key" -H "Authorization: Bearer $key" -H "Content-Type: application/json" \
    -d '{"p_key":"qa-probe","p_accent":null,"p_bg":null,"p_logo_url":null,"p_heading":null}' 2>/dev/null || echo "000"
}
BR_PROBE=$(qa_runs br && br_probe)
qa_runs br && oldpart_begin br
if ! qa_runs br; then
  :
elif [ "$BR_PROBE" = "404" ] || [ "$BR_PROBE" = "no-config" ]; then
  qa_server_missing BR "gym branding is not on the server yet (owner_set_brand probe: $BR_PROBE) — apply 0005_gym_theme.sql"
else
  # The run's own brand gym (qa_gym brand: "QA BRAND GYM", yellow on black, a logo, the sample shop).
  qa_gym brand || true
  # R-77: the gym's link, opened at the app as Android does once the link is verified (as part INV).
  adb shell am start -W -a android.intent.action.VIEW -d "https://forgeai.aakashpahuja.in/j/$BCODE" -p "$PKG" >/dev/null 2>&1 || true
  sleep 3
  free_maestro
  log "part BR-welcome start (owner_set_brand probe: $BR_PROBE, brand gym $BCODE)"
  maestro test -e "BCODE=$BCODE" -e "BGYM=$BGYM" --format junit --output "$OUT/part-br-welcome.xml" --test-output-dir "$OUT/part-br-welcome" "$QA_DIR/brand-welcome.yaml" \
    > "$OUT/part-br-welcome.log" 2>&1 || { status=1; adb exec-out screencap -p > "$OUT/br-welcome-failed.png"; log "PART BR-WELCOME FAILED (part-br-welcome.log, br-welcome-failed.png)"; }
  free_maestro
  log "part BR start (owner_set_brand probe: $BR_PROBE, brand gym $BCODE)"
  maestro test -e "BCODE=$BCODE" -e "BGYM=$BGYM" --format junit --output "$OUT/part-br.xml" --test-output-dir "$OUT/part-br" "$QA_DIR/brand-theme.yaml" \
    > "$OUT/part-br.log" 2>&1 || { status=1; adb exec-out screencap -p > "$OUT/br-failed.png"; log "PART BR FAILED (part-br.log, br-failed.png)"; }
  mkdir -p "$OUT/brand"
  { find "$OUT/part-br" "$OUT/part-br-welcome" -name "br-*.png" 2>/dev/null; find "$PWD" -maxdepth 1 -name "br-*.png" 2>/dev/null; } \
    | while read -r f; do cp "$f" "$OUT/brand/" 2>/dev/null; done
  log "BRAND TOUR: $(find "$OUT/brand" -name "br-*.png" 2>/dev/null | wc -l | tr -d ' ') screenshots in qa-out/brand/"
  # Start-up screen (15 Oct 2026): joining the brand gym must ask Android 13+ for the plain start-up screen
  # (no ForgeAI logo before the gym's), and Leave must give ForgeAI's back — in that order.
  BR_SDK=$(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')
  adb logcat -d -s ForgeSplash:I > "$OUT/br-splash-log.txt" 2>/dev/null
  # Order (review): the join AND the relaunch inside the gym each ask for the plain screen (2+ "plain"
  # lines after the last earlier "ForgeAI" line), then Leave asks for ForgeAI's (the last line).
  # The relaunch alone would not prove the join's own call.
  br_splash_order() {
    python3 -c "
import sys
ls = [l for l in open(sys.argv[1], encoding='utf-8', errors='replace') if 'start-up screen set' in l]
kinds = ['plain' if 'plain start-up' in l else 'forge' for l in ls]
if not kinds or kinds[-1] != 'forge': sys.exit(1)
body = kinds[:-1]
plain_run = 0
for k in reversed(body):
    if k != 'plain': break
    plain_run += 1
sys.exit(0 if plain_run >= 2 else 1)
" "$OUT/br-splash-log.txt"
  }
  if [ -z "$BR_SDK" ]; then
    status=1
    log "PART BR FAILED: could not read the emulator's Android version for the start-up screen check"
  elif [ "$BR_SDK" -lt 33 ]; then
    log "BR start-up screen: SKIPPED (Android API $BR_SDK; needs 33+)"
  elif br_splash_order; then
    log "BR start-up screen: OK (plain while in the brand gym $BCODE, ForgeAI's after Leave; br-splash-log.txt)"
  else
    status=1
    log "PART BR FAILED: the start-up screen was not switched (br-splash-log.txt)"
  fi
fi
qa_runs br && oldpart_end br

# ---------------------------------------------------------------- part INV (v0.38.0: invite link)
# The gym's invite link opens the app on "Join <gym>" (invite-a..d.yaml): join the run's shop gym
# (qa_gym shop) from its link; the same link again says "already in"; the run's brand gym's link
# (qa_gym brand, the "second gym") switches gyms (then Leave); a code no gym has
# says so and offers "Type a gym code" (Settings → Your gym). R-77: a join lands on the Workout tab
# and the third tab ("Shop" / "Gym") shows only while in a gym; Leave takes it away.
# Each link is opened at the app by adb with the package named, as Android does once the
# link is verified (a QA build is not signed with the release key, so it is never verified here).
# Needs supabase/migrations/0007_invite_link.sql live: probed first (404 = skipped and said so).
inv_probe() {
  local url key
  url=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabaseUrl'])" "$QA_DIR/../app.json" 2>/dev/null)
  key=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabasePublishableKey'])" "$QA_DIR/../app.json" 2>/dev/null)
  [ -n "$url" ] && [ -n "$key" ] || { echo "no-config"; return; }
  # Any code: gym_preview answers 200 (null for a code no gym has) once 0007 is live.
  curl -s -o /dev/null -w '%{http_code}' -X POST "$url/rest/v1/rpc/gym_preview"     -H "apikey: $key" -H "Content-Type: application/json" -d '{"p_code":"ZZZZZ9"}' 2>/dev/null || true
}
inv_open() {
  adb shell am start -W -a android.intent.action.VIEW -d "$1" -p "$PKG" >/dev/null 2>&1 || true
  sleep 3
}
INV_PROBE=$(qa_runs inv && inv_probe)
qa_runs inv && oldpart_begin inv
if ! qa_runs inv; then
  :
elif [ "$INV_PROBE" != "200" ]; then
  qa_server_missing INV "the invite link is not on the server yet (gym_preview probe: $INV_PROBE) — apply 0007_invite_link.sql"
else
  # Step E (gym messages): a fresh demo gym (anyone can start one; its key lives only in this run)
  # gets one announcement, then its invite link opens the app.
  inv_url=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabaseUrl'])" "$QA_DIR/../app.json" 2>/dev/null)
  inv_key=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabasePublishableKey'])" "$QA_DIR/../app.json" 2>/dev/null)
  inv_rpc() { curl -s -X POST "$inv_url/rest/v1/rpc/$1" -H "apikey: $inv_key" -H "Content-Type: application/json" -d "$2"; }
  # The run's own two gyms: A/B join the shop gym, C switches to the brand gym (the "other gym").
  qa_gym shop || true
  qa_gym brand || true
  for step in a b c d e; do
    case $step in
      a|b) inv_open "https://forgeai.aakashpahuja.in/j/$TCODE" ;;
      c) inv_open "https://forgeai.aakashpahuja.in/j/$BCODE" ;;
      d) inv_open "forgeai://j/ZZZZZ9" ;;
      e)
        demo=$(inv_rpc demo_start_gym '{"p_name":"QA Inbox Gym"}')
        demo_key=$(printf '%s' "$demo" | python3 -c "import json,sys;print(json.load(sys.stdin).get('ownerKey',''))" 2>/dev/null)
        demo_code=$(printf '%s' "$demo" | python3 -c "import json,sys;print(json.load(sys.stdin).get('joinCode',''))" 2>/dev/null)
        [ -n "$demo_code" ] && python3 "$QA_DIR/qa_gyms.py" register INVE "$demo_code" "QA Inbox Gym" 2>&1 | sed 's/^/[qa gyms] /' | tee -a "$OUT/timeline.txt"
        sent=$(inv_rpc owner_send_message "{\"p_key\":\"$demo_key\",\"p_kind\":\"timing\",\"p_title\":\"QA: sent before you joined\",\"p_body\":\"Sent by the phone test before the join (0106: it comes already read).\"}")
        # The after-join message is sent by the flow itself (js/gym-message.js) with this key: masked in the log.
        [ -n "${GITHUB_ACTIONS:-}" ] && [ -n "$demo_key" ] && echo "::add-mask::$demo_key"
        log "INV-e: demo gym $demo_code, message: $(printf '%s' "$sent" | head -c 80)"
        inv_open "https://forgeai.aakashpahuja.in/j/$demo_code"
        ;;
    esac
    free_maestro
    log "part INV-$step start (gym_preview probe: $INV_PROBE)"
    maestro test -e "TCODE=$TCODE" -e "TGYM=$TGYM" -e "BCODE=$BCODE" -e "BGYM=$BGYM" -e "MSG_URL=$inv_url" -e "MSG_APIKEY=$inv_key" -e "MSG_KEY=${demo_key:-none}" -e "DCODE=${demo_code:-none}" --format junit --output "$OUT/part-inv-$step.xml" --test-output-dir "$OUT/part-inv-$step" "$QA_DIR/invite-$step.yaml"       > "$OUT/part-inv-$step.log" 2>&1 || { status=1; adb exec-out screencap -p > "$OUT/inv-$step-failed.png"; log "PART INV-$step FAILED (part-inv-$step.log, inv-$step-failed.png)"; }
  done
  mkdir -p "$OUT/invite"
  { find "$OUT"/part-inv-* -name "inv-*.png" 2>/dev/null; find "$PWD" -maxdepth 1 -name "inv-*.png" 2>/dev/null; }     | while read -r f; do cp "$f" "$OUT/invite/" 2>/dev/null; done
  log "INVITE TOUR: $(find "$OUT/invite" -name "inv-*.png" 2>/dev/null | wc -l | tr -d ' ') screenshots in qa-out/invite/"
fi
qa_runs inv && oldpart_end inv

# ---------------------------------------------------------------- part INV-f (QR self check-in, 15 Oct 2026)
# The gym's check-in poster link /c/<CODE> opens "Check in at <gym>" (checkin-f1..f3.yaml). A fresh
# ONLINE gym is made on the live server (gym_create_online; at most 5 an hour from one address)
# with ONE roster member, mobile +91 98765 00002 (crm_push). F1 joins it from its invite link;
# F2 opens the check-in link: one tap, the number is asked once, a wrong one gets the desk words, the
# roster's one checks in; F3 opens it again: "already checked in", then Leave.
# Needs supabase/migrations/0015_qr_checkin.sql and 0016_checkin_fixes.sql live: probed first with a made-up member key
# (404 = member_check_in is not there yet: skipped and said so).
ci_probe() {
  [ -n "$inv_url" ] && [ -n "$inv_key" ] || { echo "no-config"; return; }
  curl -s -o /dev/null -w '%{http_code}' -X POST "$inv_url/rest/v1/rpc/member_check_in" \
    -H "apikey: $inv_key" -H "Content-Type: application/json" -d '{"p_key":"qa-probe"}' 2>/dev/null || echo "000"
}
inv_url=${inv_url:-$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabaseUrl'])" "$QA_DIR/../app.json" 2>/dev/null)}
inv_key=${inv_key:-$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['expo']['extra']['supabasePublishableKey'])" "$QA_DIR/../app.json" 2>/dev/null)}
CI_PROBE=$(qa_runs invf && ci_probe)
qa_runs invf && oldpart_begin invf
if ! qa_runs invf; then
  :
elif [ "$CI_PROBE" = "404" ] || [ "$CI_PROBE" = "no-config" ]; then
  qa_server_missing INV-f "QR check-in is not on the server yet (member_check_in probe: $CI_PROBE) — apply 0015_qr_checkin.sql"
else
  ci_rpc() { curl -s -X POST "$inv_url/rest/v1/rpc/$1" -H "apikey: $inv_key" -H "Content-Type: application/json" -d "$2"; }
  ci_gym=$(ci_rpc gym_create_online '{"p_gym_name":"QA Check-in Gym","p_name":"QA Owner","p_phone":"9876500001"}')
  ci_session=$(printf '%s' "$ci_gym" | python3 -c "import json,sys;print(json.load(sys.stdin).get('sessionKey',''))" 2>/dev/null)
  ci_code=$(printf '%s' "$ci_gym" | python3 -c "import json,sys;print(json.load(sys.stdin).get('joinCode',''))" 2>/dev/null)
  ci_gym_id=$(printf '%s' "$ci_gym" | python3 -c "import json,sys;print(json.load(sys.stdin).get('gymId',''))" 2>/dev/null)
  ci_body=$(python3 -c "
import json, sys, uuid
key, gym = sys.argv[1], sys.argv[2]
m = {'id': 'qa-roster-1', 'gymId': gym, 'fullName': 'QA Roster Member', 'phone': '+919876500002', 'email': None,
     'gender': None, 'dateOfBirth': None, 'address': None, 'emergencyName': None, 'emergencyPhone': None,
     'joinedOn': '2026-10-01', 'photoUri': None, 'notes': None, 'batch': None, 'archived': False,
     'appUserId': None, 'createdAt': 1, 'updatedAt': 1}
print(json.dumps({'p_key': key, 'p_base': 0, 'p_records': [{'k': 'member', 'id': m['id'], 'd': m}], 'p_push_id': str(uuid.uuid4())}))
" "$ci_session" "$ci_gym_id" 2>/dev/null)
  ci_pushed=$(ci_rpc crm_push "$ci_body")
  log "INV-f: online gym $ci_code (roster push answered: $(printf '%s' "$ci_pushed" | head -c 60))"
  if [ -z "$ci_code" ] || [ -z "$ci_session" ]; then
    status=1
    log "PART INV-f FAILED: could not make the online test gym ($(printf '%s' "$ci_gym" | head -c 120))"
  else
    # The test gym's owner key goes to Maestro (F2's desk yes): masked in the Actions log.
    [ -n "${GITHUB_ACTIONS:-}" ] && echo "::add-mask::$ci_session"
    # 9 Nov 2026: listed for the end-of-run clean-up, which also ends this owner session.
    printf '%s' "$ci_session" | python3 "$QA_DIR/qa_gyms.py" register INVF "$ci_code" "QA Check-in Gym" session 2>&1 | sed 's/^/[qa gyms] /' | tee -a "$OUT/timeline.txt"
    # R-781: f2b = a forwarded ?go=1 link (no tap on this phone) must not check in; f2c = the join QR's
    # "Check in now" checks in with one tap. Quoted for the phone's shell (the ? in the link).
    # R-782 review: f1v = Find my gym (from the verify pop-up) answers with this gym; the Join screen must not
    # offer "Check in now". The QA stand-in answer is set first and cleared after.
    # TF-129: INV-e's gym message pops up (R-501) and can stay over the screen top for minutes: open and close the
    # notification shade, which turns a pop-up into a plain notification, before the check-in parts start.
    adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true; sleep 2
    adb shell cmd statusbar collapse >/dev/null 2>&1 || true
    for step in f1 f1v f2 f2b f2c f3; do
      case $step in
        f1|f2c) inv_open "https://forgeai.aakashpahuja.in/j/$ci_code" ;;
        f1v) inv_open "'mettleup://qa-plan?find=found&findGym=QA%20Check-in%20Gym&findCode=$ci_code'"
             inv_open "'mettleup://find-gym?from=verify'" ;;
        f2b) inv_open "'https://forgeai.aakashpahuja.in/c/$ci_code?go=1'" ;;
        f2|f3) inv_open "https://forgeai.aakashpahuja.in/c/$ci_code" ;;
      esac
      free_maestro
      log "part INV-$step start (member_check_in probe: $CI_PROBE)"
      # 0048: F2 gives the desk's yes to the typed number as the test gym's owner (js/desk-approve.js).
      # TF-129: CODE too, so checkin-f1.yaml can open this gym's link again after it leaves a left-over gym.
      maestro test -e CI_URL="$inv_url" -e CI_APIKEY="$inv_key" -e CI_OWNER_KEY="$ci_session" -e CODE="$ci_code" \
        --format junit --output "$OUT/part-inv-$step.xml" --test-output-dir "$OUT/part-inv-$step" "$QA_DIR/checkin-$step.yaml" \
        > "$OUT/part-inv-$step.log" 2>&1 || { status=1; adb exec-out screencap -p > "$OUT/inv-$step-failed.png"; log "PART INV-$step FAILED (part-inv-$step.log, inv-$step-failed.png)"; }
      [ "$step" = f1v ] && inv_open "'mettleup://qa-plan?find=off'"
    done
    mkdir -p "$OUT/invite"
    { find "$OUT"/part-inv-f* -name "inv-f*.png" 2>/dev/null; find "$PWD" -maxdepth 1 -name "inv-f*.png" 2>/dev/null; } \
      | while read -r f; do cp "$f" "$OUT/invite/" 2>/dev/null; done
  fi
fi
qa_runs invf && oldpart_end invf

# ---------------------------------------------------------------- part P0 (audit toolkit: permission off)
# The camera permission is taken away in the flow's own launchApp; Android's camera question must
# appear and the app must explain a refusal. Runs before part M, whose reinstall could leave the
# app on its welcome screen; part M reinstalls anyway, and later launches allow every permission.
if qa_runs p0; then
oldpart_begin p0
free_maestro
log "part P0 start"
maestro test --format junit --output "$OUT/part-p0.xml" --test-output-dir "$OUT/part-p0" "$QA_DIR/p0-permissions-off.yaml" > "$OUT/part-p0.log" 2>&1 || { status=1; log "PART P0 FAILED"; }
adb shell input keyevent KEYCODE_HOME
oldpart_end p0
fi  # part p0

# ---------------------------------------------------------------- part M (backup survives a reinstall)
# Android's own backup (the app's backup rules: the workout database, AsyncStorage, settings) into
# the emulator's LOCAL backup store, then uninstall + reinstall the SAME APK. The member's workouts
# must come back and the welcome screen must not show. Runs LAST: it wipes and reinstalls the app.
# Evidence: m-before-ui.xml, m-backupnow.txt, m-reinstall.txt, m-restore-events.txt, part-m*/.
m_fail() { log "PART M FAILED (backup survives a reinstall): $*"; status=1; }
# The database files as root sees them (google_apis images have su; empty when they don't).
m_files() { adb shell "su 0 ls /data/data/$PKG/files/SQLite/" 2>/dev/null | tr -d '\r' | tr '\n' ' '; }
part_m() {
  local out t res pkgline line restored="" ev i
  # 1. Backup on, and the local transport (so no Google account is needed).
  out=$(adb shell bmgr enabled 2>&1 | tr -d '\r')
  log "bmgr enabled: $out"
  if echo "$out" | grep -qiE "not activ|inactive"; then
    log "bmgr activate: $(adb shell bmgr activate true 2>&1 | tr -d '\r')"
    out=$(adb shell bmgr enabled 2>&1 | tr -d '\r')
  fi
  if ! echo "$out" | grep -q "currently enabled"; then
    log "bmgr enable: $(adb shell bmgr enable true 2>&1 | tr -d '\r')"
    sleep 2
    out=$(adb shell bmgr enabled 2>&1 | tr -d '\r')
    log "bmgr enabled: $out"
    echo "$out" | grep -q "currently enabled" || { m_fail "Android backup could not be switched on ($out)"; return 1; }
  fi
  out=$(adb shell bmgr list transports 2>&1 | tr -d '\r')
  log "backup transports (* = selected): $(echo "$out" | tr -s ' ' | tr '\n' ';')"
  # API 34 names it com.android.localtransport/.LocalTransport; old images android/com.android.internal.backup.LocalTransport.
  t=$(echo "$out" | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]*LocalTransport' | head -1)
  [ -n "$t" ] || { m_fail "this phone lists no local backup transport"; return 1; }
  for i in 1 2 3; do
    res=$(adb shell bmgr transport "$t" 2>&1 | tr -d '\r')
    echo "$res" | grep -q "Selected transport" && break
    sleep 3
  done
  log "bmgr transport: $res"
  echo "$res" | grep -q "Selected transport" || { m_fail "could not select $t ($res)"; return 1; }
  # "Automatic restore" (on by default on a phone) is what brings data back at install.
  res=$(adb shell settings get secure backup_auto_restore 2>/dev/null | tr -d '\r')
  if [ "$res" != "1" ]; then
    adb shell settings put secure backup_auto_restore 1 >/dev/null 2>&1 || true
    log "automatic restore was '$res'; set to 1 (a phone's default)"
  fi

  # 2a. UAT work package 4 (item 12): more than the workout count must come back. backup-m-prep.yaml
  # sets the profile name "QA Restore", a Body fat 17.5 % entry and units lb, and ends on the Workout
  # tab with a routine card on screen, whose name is read here (backup-m-check.yaml looks for it).
  free_maestro
  maestro test --format junit --output "$OUT/part-m-prep.xml" --test-output-dir "$OUT/part-m-prep" "$QA_DIR/backup-m-prep.yaml"     > "$OUT/part-m-prep.log" 2>&1 || { adb exec-out screencap -p > "$OUT/m-prep-failed.png"; m_fail "could not set the name, measurement, units and routine to check after the restore (part-m-prep.log, m-prep-failed.png)"; return 1; }
  free_maestro
  adb shell uiautomator dump /sdcard/qa-m-routine.xml >/dev/null 2>&1 || true
  adb pull /sdcard/qa-m-routine.xml "$OUT/m-routine-ui.xml" >/dev/null 2>&1 || true
  m_routine=$(grep -oE 'Start routine [^"]+' "$OUT/m-routine-ui.xml" 2>/dev/null | head -1 | sed 's/^Start routine //')
  if [ -z "$m_routine" ]; then
    maestro hierarchy > "$OUT/m-routine-hierarchy.json" 2>/dev/null || true
    m_routine=$(grep -oE 'Start routine [^"]+' "$OUT/m-routine-hierarchy.json" 2>/dev/null | head -1 | sed 's/^Start routine //')
    free_maestro
  fi
  [ -n "$m_routine" ] || { m_fail "could not read a routine's name off the Workout tab (m-routine-ui.xml)"; return 1; }
  log "BACKUP M: before the backup: name 'QA Restore', Body fat 17.5 %, units lb, routine '$m_routine'"

  # 2b. What must come back: Settings -> Backup's first line, e.g. "12 workouts".
  free_maestro
  maestro test --format junit --output "$OUT/part-m-record.xml" --test-output-dir "$OUT/part-m-record" "$QA_DIR/backup-m-record.yaml" \
    > "$OUT/part-m-record.log" 2>&1 || { m_fail "could not reach Settings -> Backup's workout count before the backup (part-m-record.log)"; return 1; }
  free_maestro
  adb shell uiautomator dump /sdcard/qa-m-before.xml >/dev/null 2>&1 || true
  adb pull /sdcard/qa-m-before.xml "$OUT/m-before-ui.xml" >/dev/null 2>&1 || true
  line=$(grep -oE '"[0-9]+ workouts?"' "$OUT/m-before-ui.xml" 2>/dev/null | head -1 | tr -d '"')
  if [ -z "$line" ]; then
    maestro hierarchy > "$OUT/m-before-hierarchy.json" 2>/dev/null || true
    line=$(grep -oE '"[0-9]+ workouts?"' "$OUT/m-before-hierarchy.json" 2>/dev/null | head -1 | tr -d '"')
    free_maestro
  fi
  [ -n "$line" ] || { m_fail "could not read the 'N workouts' line off Settings -> Backup (m-before-ui.xml)"; return 1; }
  log "BACKUP M: before the backup Settings -> Backup shows '$line'"

  # 2c. UAT WP4b (M-157): "Include photos in my backup" ON, with at least one progress photo (one is
  # added from the gallery when there is none: the two SAMPLE pictures, as part D pushes them). The
  # copies Android's backup will carry (files/photo-backup/) are listed as root and counted.
  push_fixture "$QA_DIR/fixtures/sample-progress-1.png" /sdcard/Pictures/forgeai-sample-1.png
  push_fixture "$QA_DIR/fixtures/sample-progress-2.png" /sdcard/Pictures/forgeai-sample-2.png
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "media store: $(wait_media forgeai-sample 2 20 images/media) sample pictures for part M's photo"
  free_maestro
  maestro test --format junit --output "$OUT/part-m-photos.xml" --test-output-dir "$OUT/part-m-photos" "$QA_DIR/backup-m-photos.yaml" \
    > "$OUT/part-m-photos.log" 2>&1 || { adb exec-out screencap -p > "$OUT/m-photos-failed.png"; m_fail "could not add a progress photo and turn on 'Include photos in my backup' (part-m-photos.log, m-photos-failed.png)"; return 1; }
  free_maestro
  sleep 3
  adb shell "su 0 ls -l /data/data/$PKG/files/photo-backup/" 2>/dev/null | tr -d '\r' > "$OUT/m-photo-backup-before.txt"
  m_photos=$(grep -cE '\.(jpg|jpeg|png|webp)$' "$OUT/m-photo-backup-before.txt")
  if [ -z "$(adb shell "su 0 ls /data/data/$PKG/" 2>/dev/null | tr -d '\r')" ]; then
    m_photos=""
    log "BACKUP M: photos: the backup folder cannot be read on this image (no root); the screens alone are checked"
  elif [ "$m_photos" -ge 1 ]; then
    log "BACKUP M: 'Include photos in my backup' is on: $m_photos photo copies in files/photo-backup/ (m-photo-backup-before.txt)"
  else
    m_fail "'Include photos in my backup' is on but files/photo-backup/ holds no photo (m-photo-backup-before.txt)"
    return 1
  fi

  # 3. Back up now. The app goes to the background first (a foreground app can be skipped);
  # never force-stop it here: Android does not back up a stopped app.
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  log "root probe before uninstall, files/SQLite: '$(m_files)' (empty = no root on this image)"
  for i in 1 2; do
    res=$(timeout 180 adb shell bmgr backupnow "$PKG" 2>&1 | tr -d '\r')
    printf '%s\n' "--- attempt $i" "$res" >> "$OUT/m-backupnow.txt"
    log "bmgr backupnow (attempt $i): $(echo "$res" | tr '\n' '|')"
    pkgline=$(echo "$res" | grep -E "Package $PKG with result" | head -1)
    if echo "$res" | grep -q "Backup finished with result: Success" && echo "$pkgline" | grep -q "result: Success"; then
      break
    fi
    pkgline="${pkgline:-$(echo "$res" | grep -v '^$' | tail -1)}"
    [ "$i" -eq 2 ] && { m_fail "backup did not succeed: ${pkgline:-no output from bmgr backupnow}"; return 1; }
    sleep 5
  done
  log "BACKUP M: backup finished: $pkgline"

  # 4. Uninstall, reinstall the same APK; Android restores at install.
  adb logcat -b events -c >/dev/null 2>&1 || true
  res=$(adb uninstall "$PKG" 2>&1 | tr -d '\r')
  log "uninstall: $res"
  echo "$res" | grep -q "Success" || { m_fail "uninstall failed ($res)"; return 1; }
  adb install "$APK" > "$OUT/m-reinstall.txt" 2>&1 || { m_fail "reinstall of $APK failed: $(tail -1 "$OUT/m-reinstall.txt" | tr -d '\r')"; return 1; }
  log "reinstalled $APK: $(tail -1 "$OUT/m-reinstall.txt" | tr -d '\r')"
  # Nothing has opened the app since, so a database on disk can only have come from the restore.
  for i in $(seq 1 15); do
    if m_files | grep -q "forgeai.db"; then restored="root probe sees: $(m_files)"; break; fi
    ev=$(adb logcat -b events -d 2>/dev/null | tr -d '\r' | grep -E "restore_|full_restore" | grep "$PKG" | head -1)
    if [ -n "$ev" ]; then restored="event log: $ev"; break; fi
    sleep 2
  done
  adb logcat -b events -d 2>/dev/null | grep -iE "restore|backup" > "$OUT/m-restore-events.txt" || true
  if [ -n "$restored" ]; then
    log "BACKUP M: restored at install ($restored)"
  else
    log "BACKUP M: restore at install NOT SEEN (no root probe hit, no restore event); fallback: bmgr restore $PKG"
    res=$(timeout 120 adb shell bmgr restore "$PKG" 2>&1 | tr -d '\r')
    log "bmgr restore: $(echo "$res" | tr '\n' '|')"
  fi

  # 5. Open the app: no welcome screen, the same workout count.
  free_maestro
  maestro test -e WORKOUTS_LINE="$line" --format junit --output "$OUT/part-m.xml" --test-output-dir "$OUT/part-m" "$QA_DIR/backup-m-after.yaml" \
    > "$OUT/part-m.log" 2>&1 || { adb exec-out screencap -p > "$OUT/m-after-failed.png"; m_fail "after the reinstall the app did not open on '$line' without the welcome screen (part-m.log, m-after-failed.png)"; return 1; }
  log "BACKUP M: '$line' came back after uninstall + reinstall"
  # 6. UAT work package 4 (item 12): and the rest of what was set before the backup.
  free_maestro
  local m_re
  m_re=$(python3 -c "import re,sys;print(re.escape(sys.argv[1]))" "$m_routine")
  maestro test -e ROUTINE="$m_re" --format junit --output "$OUT/part-m-check.xml" --test-output-dir "$OUT/part-m-check" "$QA_DIR/backup-m-check.yaml"     > "$OUT/part-m-check.log" 2>&1 || { adb exec-out screencap -p > "$OUT/m-check-failed.png"; m_fail "after the reinstall the name 'QA Restore', the Body fat 17.5 % entry, units lb or routine '$m_routine' did not come back (part-m-check.log, m-check-failed.png)"; return 1; }
  log "BACKUP M: the name 'QA Restore', the Body fat 17.5 % entry, units lb and routine '$m_routine' came back too"
  # 7. UAT WP4b (M-157): the progress photos came back: on screen (Measures, the viewer, the backup
  # switch still on), and as picture FILES in files/progress-photos/ (not only their rows).
  free_maestro
  maestro test --format junit --output "$OUT/part-m-photos-check.xml" --test-output-dir "$OUT/part-m-photos-check" "$QA_DIR/backup-m-photos-check.yaml" \
    > "$OUT/part-m-photos-check.log" 2>&1 || { adb exec-out screencap -p > "$OUT/m-photos-check-failed.png"; m_fail "after the reinstall the progress photos or the photo backup switch did not come back (part-m-photos-check.log, m-photos-check-failed.png)"; return 1; }
  free_maestro
  if [ -n "${m_photos:-}" ]; then
    adb shell "su 0 ls -l /data/data/$PKG/files/progress-photos/" 2>/dev/null | tr -d '\r' > "$OUT/m-photos-after.txt"
    local m_back m_empty
    m_back=$(grep -cE '\.(jpg|jpeg|png|webp)$' "$OUT/m-photos-after.txt")
    m_empty=$(awk '/\.(jpg|jpeg|png|webp)$/ && $5 == 0' "$OUT/m-photos-after.txt" | wc -l | tr -d ' ')
    if [ "$m_back" -ge "$m_photos" ] && [ "$m_empty" = "0" ]; then
      log "BACKUP M: $m_back progress photo files back in files/progress-photos/ after the reinstall ($m_photos were in the backup; m-photos-after.txt)"
    else
      m_fail "after the reinstall files/progress-photos/ holds $m_back photo files ($m_empty empty); the backup held $m_photos (m-photos-after.txt)"
      return 1
    fi
  fi
}
if qa_runs m; then
oldpart_begin m
log "part M start"
part_m
oldpart_end m
fi  # part m

# Picture + screen tree helpers for the feel parts and the gate parts that photograph a state (R-654,
# R-632, R-634). Defined here, before any part runs: bash reads a function only when it reaches it.
feel_shot() {  # $1 = name -> qa-out/feel/<name>.png + <name>.tree.xml (or .tree.json)
  # Never keep an older tree under a reused name (run 46234405462: a stale _probe.tree.json said
  # "still on the workout" while the phone sat on its home screen).
  rm -f "$OUT/feel/$1".tree.* "$OUT/feel/$1.err"
  adb exec-out screencap -p > "$OUT/feel/$1.png" 2>/dev/null
  case "$1" in *forced*) ;; *sideways*) feel_upright "$1" ;; esac
  adb shell rm -f /sdcard/feel.xml >/dev/null 2>&1
  if adb shell uiautomator dump /sdcard/feel.xml >/dev/null 2>&1 \
    && adb pull /sdcard/feel.xml "$OUT/feel/$1.tree.xml" >/dev/null 2>&1 && [ -s "$OUT/feel/$1.tree.xml" ]; then
    return 0
  fi
  rm -f "$OUT/feel/$1.tree.xml"
  maestro hierarchy > "$OUT/feel/$1.tree.json" 2> "$OUT/feel/$1.err" || true
}
feel_tree() { ls "$OUT/feel/$1".tree.* 2>/dev/null | head -1; }
# R-1049: a "*sideways*" picture must show the app upright (taller than wide): the app is upright-only.
feel_upright() {  # $1 = picture name in qa-out/feel
  local wh
  wh=$(python3 -c 'import struct,sys;b=open(sys.argv[1],"rb").read(24);print(*struct.unpack(">II",b[16:24]))' "$OUT/feel/$1.png" 2>/dev/null)
  set -- "$1" $wh
  if [ -z "${2:-}" ]; then log "TURN: $1 picture not read (no size): not checked"
  elif [ "$2" -gt "$3" ]; then status=1; log "TURN FAILED: $1 is $2 x $3 (wide): the upright-only app turned sideways"
  else log "TURN OK: $1 is $2 x $3: the app stayed upright"; fi
}
# ---------------------------------------------------------------- audit v2 gate parts (opt-in)
# Each starts from a fresh install's state with the demo data (gate-demo.yaml), so it runs alone
# (`only`) or after the whole run (`extra`). Evidence: part-<name>/, <name>-*.txt, timeline.
GATE_RAN=""
gate_flow() {  # $1 = part name, $2 = flow file, then extra maestro args (-e NAME=value ...)
  local name="$1" flow="$2"
  shift 2
  if [ -n "$UPART" ] && [ "$status" != 0 ]; then
    log "skip $name: part $UPART already failed on this try (it runs again whole)"
    return 1
  fi
  [ -n "$UPART" ] && UPART_FLOWS="$UPART_FLOWS $name"
  free_maestro
  log "part $name start"
  maestro test "$@" --format junit --output "$OUT/part-$name.xml" --test-output-dir "$OUT/part-$name" "$QA_DIR/$flow" \
    > "$OUT/part-$name.log" 2>&1 || {
      status=1
      adb exec-out screencap -p > "$OUT/$name-failed.png"
      log "PART $(echo "$name" | tr '[:lower:]' '[:upper:]') FAILED ($flow: part-$name.log, $name-failed.png)"
      return 1
    }
  GATE_RAN="$GATE_RAN $name"
  return 0
}
gate_wake() {
  adb shell input keyevent KEYCODE_WAKEUP
  sleep 1
  adb shell wm dismiss-keyguard || true
}
gate_dump() { adb shell dumpsys notification --noredact > "$OUT/$1"; }
# Do Not Disturb as a person sets it from Quick Settings: "priority only" (zen_mode 1), where
# alarms get through. NB `set_dnd on` is TOTAL SILENCE (zen_mode 2), which blocks alarms too
# (first API 36 run, 38866492454).
gate_dnd() {  # $1 = priority | off
  adb shell cmd notification set_dnd "$1" > "$OUT/dnd-set-$1.txt" 2>&1 || true
  sleep 2
  echo "$(adb shell settings get global zen_mode | tr -d '\r')"
}

# ---------------------------------------------------------------- UAT-M parts (UAT work package 4)
# The member app's risky actions no phone test had pressed (Audit/uat FINDINGS U-M3, U-M4), pressed for
# real and checked on the screen after each press. Part of the whole run, after part M: they delete,
# replace and erase, so they run where nothing after them leans on their state (W starts afresh).
# Each part starts from a fresh install + the demo (gate-demo.yaml), or from the UAT part before it
# when that part passed. Evidence: part-u*/ (screenshots u?-*.png), part-u*.log, ud-history.csv.
UAT_OK=""
uat_part() {  # $1 = part name, $2 = flow file, then extra maestro args
  if gate_flow "$@"; then UAT_OK="$UAT_OK $1"; return 0; fi
  return 1
}
uat_passed() { case " $UAT_OK " in *" $1 "*) return 0 ;; esac; return 1; }
uat_notif() {  # granted=true|false of ForgeAI's notification permission
  adb shell dumpsys package "$PKG" | tr -d '\r' | grep -o 'android.permission.POST_NOTIFICATIONS: granted=[a-z]*' | head -1 | cut -d= -f2
}

# UH: a past workout logged from Calendar and saved, edited and saved, deleted (uat-h.yaml).
if qa_runs uh; then
  oldpart_begin uh
  uat_part uh uat-h.yaml && log "UAT UH: a past workout logged + saved, edited + saved (kept after a restart) and deleted, each checked on screen"
  oldpart_end uh
fi

# UR: start while one is open (Resume / Discard and start new), untick keeps the numbers, Remove set
# and swipe Delete each undone, Finish with a set fewer -> Update routine (uat-r.yaml).
if qa_runs ur; then
  oldpart_begin ur
  uat_part ur uat-r.yaml && log "UAT UR: Resume / Discard and start new, untick kept, Remove set + Undo, swipe + Undo, Update routine, each checked on screen"
  oldpart_end ur
fi

# UN: "Rest alerts are off" during a workout, notifications taken away as a member would (pm revoke).
# Given back after, as part I2 does.
if qa_runs un; then
  oldpart_begin un
  uat_passed ur || gate_flow un_seed gate-demo.yaml || true
  adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/un-revoke.txt" 2>&1 || log "UAT UN: could not revoke the notification permission ($(tr -d '\r' < "$OUT/un-revoke.txt"))"
  sleep 2
  if [ "$(uat_notif)" = "false" ]; then
    log "UAT UN: notification permission taken away (granted=false)"
    uat_part un uat-n.yaml && log "UAT UN: the rest bar said 'Rest alerts are off' and offered to turn them on"
  else
    status=1
    log "UAT UN FAILED: the notification permission could not be taken away (granted=$(uat_notif)); the part was not run"
  fi
  adb shell pm clear-permission-flags "$PKG" android.permission.POST_NOTIFICATIONS user-set user-fixed >/dev/null 2>&1 || true
  adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/un-grant.txt" 2>&1 || true
  if [ "$(uat_notif)" = "true" ]; then
    log "UAT UN: notification permission given back"
  else
    status=1
    log "UAT UN FAILED: the notification permission could not be given back ($(tr -d '\r' < "$OUT/un-grant.txt"))"
  fi
  oldpart_end un
fi

# UD: remove the demo with an own workout, load-demo questions, import Replace + Undo, Save my
# history (uat-d.yaml). The flow ends with Android's share sheet up: here it must be in front, and
# the file it shares (the app's cache, read as root on this google_apis image) must hold the 12
# workouts the Profile counted.
if qa_runs ud; then
  oldpart_begin ud
  push_fixture "$QA_DIR/fixtures/qa-hevy.csv" /sdcard/Download/qa-hevy.csv
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "downloads: $(wait_media qa-hevy 1 20 downloads) Hevy file for UD"
  if uat_part ud uat-d.yaml; then
    sleep 2
    ud_top=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity' | sed 's/^ *//')
    if echo "$ud_top" | grep -qiE 'chooser|intentresolver|ResolverActivity'; then
      log "UAT UD SAVE MY HISTORY: Android's share sheet is open ($ud_top)"
    else
      status=1
      log "UAT UD SAVE MY HISTORY FAILED: no share sheet in front after 'Save my history' ($ud_top)"
    fi
    ud_file=$(adb shell "su 0 ls /data/data/$PKG/cache/" 2>/dev/null | tr -d '\r' | grep -m1 -E '^mettleup-history-.*\.csv$')
    if [ -z "$ud_file" ]; then
      if [ -z "$(adb shell "su 0 ls /data/data/$PKG/" 2>/dev/null | tr -d '\r')" ]; then
        log "UAT UD SAVE MY HISTORY: the file cannot be read through adb on this image (no root); the share sheet check above stands alone"
      else
        status=1
        log "UAT UD SAVE MY HISTORY FAILED: no mettleup-history-*.csv in the app's cache (the file is named mettleup-history-<date>.csv since R-105) after 'Save my history'"
      fi
    else
      adb exec-out "su 0 cat /data/data/$PKG/cache/$ud_file" > "$OUT/ud-history.csv" 2>/dev/null || true
      ud_n=$(python3 -c "
import csv, sys
rows = list(csv.DictReader(open(sys.argv[1], encoding='utf-8-sig', errors='replace', newline='')))
print(len({(r.get('title'), r.get('start_time'), r.get('end_time')) for r in rows}))
" "$OUT/ud-history.csv" 2>/dev/null)
      if [ "$ud_n" = "12" ]; then
        log "UAT UD SAVE MY HISTORY: $ud_file holds 12 workouts, as the Profile counted ($(wc -l < "$OUT/ud-history.csv" | tr -d ' ') lines, ud-history.csv)"
      else
        status=1
        log "UAT UD SAVE MY HISTORY FAILED: $ud_file holds '${ud_n:-unreadable}' workouts, the Profile counted 12 (ud-history.csv)"
      fi
    fi
    adb exec-out screencap -p > "$OUT/ud-share-sheet.png" 2>/dev/null || true
    adb shell input keyevent KEYCODE_BACK
    sleep 2
  fi
  oldpart_end ud
fi

# UE: Erase all data as a solo member (and the app reopens on the welcome), the welcome's "From Hevy"
# opening the import by itself (U-M2), Erase as a member of the run's own shop gym (qa_gym shop) (uat-e.yaml).
if qa_runs ue; then
  oldpart_begin ue
  uat_passed ud || gate_flow ue_seed gate-demo.yaml || true
  qa_gym shop || true
  uat_part ue uat-e.yaml -e "TCODE=$TCODE" -e "TGYM=$TGYM" && log "UAT UE: erase (solo, then as a member of $TGYM $TCODE) and the Hevy import opening by itself, each checked on screen"
  oldpart_end ue
fi
# UBK (R-123): restore qa-backup.zip (qa/tools/make_backup_zip.py, as ForgeAI 0.55.2 writes one)
# from a fresh install's welcome screen, check the routines' order and the settings, then "Save a
# backup": the share sheet is in front and the app's cache holds mettleup-backup-<date>.zip.
if qa_runs ubk; then
  oldpart_begin ubk
  # 1 Nov 2026: first, the welcome's gym code is checked with the live gym at once: ZZZZZ9 -> "No gym
  # has the code", the run's shop gym's code -> "<its name> found" (welcome-gym.yaml). uat-bk.yaml starts afresh.
  qa_gym shop || true
  gate_flow ubk_gym welcome-gym.yaml -e "TCODE=$TCODE" -e "TGYM=$TGYM" && log "UAT UBK GYM: welcome gym code ZZZZZ9 -> 'No gym has the code', $TCODE -> '$TGYM found', 'Scan the poster' shown"
  push_fixture "$QA_DIR/fixtures/qa-backup.zip" /sdcard/Download/qa-backup.zip
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "downloads: $(wait_media qa-backup 1 20 downloads) backup file for UBK"
  if uat_part ubk uat-bk.yaml; then
    bk_file=$(adb shell "su 0 ls -l /data/data/$PKG/cache/" 2>/dev/null | tr -d '\r' | grep -m1 -oE 'mettleup-backup-[0-9-]+\.zip')
    if [ -n "$bk_file" ]; then
      adb exec-out "su 0 cat /data/data/$PKG/cache/$bk_file" > "$OUT/ubk-backup.zip" 2>/dev/null || true
      bk_check=$(python3 -c "
import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
b = json.loads(z.read('backup.json'))
names = [i[3] for f in b['items'] if f[0] == 'r' for i in sorted(f[2][2], key=lambda d: d[2])]
print(z.testzip() is None, b['app'], b['counts']['workouts'], ','.join(names), len(b['photos']))
" "$OUT/ubk-backup.zip" 2>&1)
      case "$bk_check" in
        "True MettleUp 3 "*"QA Push,QA Pull,QA Legs"*" 1") log "UAT UBK SAVE: $bk_file opens as a ZIP, made by MettleUp: 3 workouts, routines in order, 1 photo ($bk_check)" ;;
        *) status=1; log "UAT UBK SAVE FAILED: $bk_file does not hold the restored data ($bk_check; ubk-backup.zip)" ;;
      esac
    elif [ -z "$(adb shell "su 0 ls /data/data/$PKG/" 2>/dev/null | tr -d '\r')" ]; then
      log "UAT UBK SAVE: the file cannot be read through adb on this image (no root); the on-screen checks stand alone"
    else
      status=1
      log "UAT UBK SAVE FAILED: no mettleup-backup-*.zip in the app's cache after 'Save the backup file'"
    fi
    log "UAT UBK: welcome -> Restore from a backup -> summary -> Restore; routines in order, name, lb, weekly goal 5, Large step + Strength; Save a backup -> share sheet"
  fi
  oldpart_end ubk
fi
# UAT WP4b: ub uf ua uv ug uk (qa/uat-wp4b.sh).
# shellcheck source=uat-wp4b.sh
. "$QA_DIR/uat-wp4b.sh"
uat_wp4b
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true

# ---------------------------------------------------------------- part DND (audit v2 B: Do Not Disturb)
# RestCard.postOver (RT-12) with the screen off and Do Not Disturb ON:
#   "Ring through Do Not Disturb" OFF (the app's default): "Rest is over" on the normal channel
#     rest-over-sound as a REMINDER, so Do Not Disturb holds it back: no sound.
#   "Ring through Do Not Disturb" ON: on rest-over-alarm-sound (alarm sound usage) as an ALARM,
#     which Do Not Disturb lets through: it makes a sound.
# The alert must come on time in both. Do Not Disturb is switched off again after each case.
part_dnd() {
  local ring zen want_ch want_cat want_sound t
  for ring in off on; do
    zen=$(gate_dnd priority)
    log "DND ($ring): Do Not Disturb on, zen_mode=$zen (want 1 = priority only)"
    if [ "$zen" != "1" ]; then
      gate_dnd off >/dev/null
      log "DND FAILED: Do Not Disturb could not be switched to priority only, zen_mode=$zen ($(tr -d '\r' < "$OUT/dnd-set-priority.txt" | head -c 200))"
      status=1
      return 1
    fi
    if gate_flow "dnd_$ring" gate-rest.yaml -e REST="Rest 0:30" -e RING="$ring"; then
      t=$(now_ms)
      gate_dump "dnd-$ring-during.txt"
      adb shell input keyevent KEYCODE_SLEEP
      sleep 45
      gate_dump "dnd-$ring-after.txt"
      adb logcat -d -v time 2>/dev/null | grep 'ForgeRest' > "$OUT/dnd-$ring-forgerest.txt" || true
      log "DND ($ring) rest end path: $(sed 's/^.*ForgeRest[^:]*: //' "$OUT/dnd-$ring-forgerest.txt" | tail -4 | tr '\n' ';' | cut -c1-300)"
      # R-590: the emulator keeps the channel sound, so the app itself must never ring here.
      if grep -q 'Rest is over app ring: rang' "$OUT/dnd-$ring-forgerest.txt"; then
        status=1; log "DND ($ring) FAILED: the app rang too (R-590 app ring on a channel that keeps its sound)"
      fi
      gate_wake
      if [ "$ring" = "off" ]; then want_ch=rest-over-sound; want_cat=reminder; want_sound=silent
      else want_ch=rest-over-alarm-sound; want_cat=alarm; want_sound=sound; fi
      python3 "$QA_DIR/notif.py" over-locked "$OUT/dnd-$ring-after.txt" "$t" "$OUT/dnd-$ring-during.txt" >> "$OUT/timeline.txt" || status=1
      if python3 "$QA_DIR/notif.py" over-is "$OUT/dnd-$ring-after.txt" "$want_ch" "$want_cat" "$want_sound" >> "$OUT/timeline.txt"; then
        log "DND ($ring ring-through): OK, Rest is over on $want_ch as $want_cat ($want_sound)"
      else
        status=1
        log "DND ($ring ring-through) FAILED: want $want_ch / $want_cat / $want_sound (see the REST IS OVER line above; dnd-$ring-after.txt)"
      fi
    fi
    zen=$(gate_dnd off)
    log "DND ($ring): Do Not Disturb off, zen_mode=$zen"
    [ "$zen" = "0" ] || { log "DND FAILED: Do Not Disturb could not be switched off (zen_mode=$zen)"; status=1; }
  done
}

# ---------------------------------------------------------------- part LONGREST (audit v2 B: a real rest asleep)
# A 2:00 rest with the screen OFF the whole time: "Rest is over" must post AFTER the rest's end
# (never early, at most 5 s late) on rest-over-sound as an alarm, and make a sound. Then, woken,
# a second rest of 0:30 right away, asleep again: its alert comes within ~2 minutes of the first,
# where Android 15+ "notification cooldown" mutes a second alert from one app unless it is an
# alarm (gap report rank 1; API 34 has no cooldown, 35/36 do). It too must post and sound. Last,
# left asleep past the alert's 2-minute timeout (OVER_TIMEOUT_MS): it goes, the live card is back.
part_longrest() {
  local t1 t2 c1 c2
  gate_flow longrest_1 gate-rest.yaml -e REST="Rest 2:00" -e RING=off || return 1
  t1=$(now_ms)
  gate_dump longrest-1-during.txt
  adb shell input keyevent KEYCODE_SLEEP
  log "LONGREST: 2:00 rest, screen off"
  sleep 135
  gate_dump longrest-1-after.txt
  python3 "$QA_DIR/notif.py" over-locked "$OUT/longrest-1-after.txt" "$t1" "$OUT/longrest-1-during.txt" >> "$OUT/timeline.txt" || status=1
  python3 "$QA_DIR/notif.py" over-is "$OUT/longrest-1-after.txt" rest-over-sound alarm sound >> "$OUT/timeline.txt" \
    || { status=1; log "LONGREST FAILED: the 2:00 rest's alert (longrest-1-after.txt)"; }
  gate_wake
  gate_flow longrest_2 gate-rest-again.yaml -e REST="Rest 0:30" || return 1
  t2=$(now_ms)
  gate_dump longrest-2-during.txt
  adb shell input keyevent KEYCODE_SLEEP
  sleep 45
  gate_dump longrest-2-after.txt
  python3 "$QA_DIR/notif.py" over-locked "$OUT/longrest-2-after.txt" "$t2" "$OUT/longrest-2-during.txt" >> "$OUT/timeline.txt" || status=1
  python3 "$QA_DIR/notif.py" over-is "$OUT/longrest-2-after.txt" rest-over-sound alarm sound >> "$OUT/timeline.txt" \
    || { status=1; log "LONGREST FAILED: the second rest's alert (longrest-2-after.txt)"; }
  c1=$(grep -A120 'tag=over-' "$OUT/longrest-1-after.txt" | grep -m1 -o 'mCreationTimeMs=[0-9]*' | cut -d= -f2)
  c2=$(grep -A120 'tag=over-' "$OUT/longrest-2-after.txt" | grep -m1 -o 'mCreationTimeMs=[0-9]*' | cut -d= -f2)
  if [ -n "$c1" ] && [ -n "$c2" ]; then
    log "LONGREST: the two alerts posted $(( (c2 - c1) / 1000 )) s apart (under 120 s = inside Android 15+'s cooldown window; API $(adb shell getprop ro.build.version.sdk | tr -d '\r'))"
  fi
  # Still asleep: past the alert's 120 s timeout, the live workout card must be back.
  sleep 115
  gate_dump longrest-timeout.txt
  python3 "$QA_DIR/notif.py" live-back "$OUT/longrest-timeout.txt" >> "$OUT/timeline.txt" \
    || { status=1; log "LONGREST FAILED: after Rest is over timed out (2 min, phone asleep) the live workout card did not come back (longrest-timeout.txt)"; }
  adb logcat -d -v time 2>/dev/null | grep 'ForgeRest' > "$OUT/longrest-forgerest.txt" || true
  # R-590: the emulator keeps the channel sound, so the app itself must never ring here.
  if grep -q 'Rest is over app ring: rang' "$OUT/longrest-forgerest.txt"; then
    status=1; log "LONGREST FAILED: the app rang too (R-590 app ring on a channel that keeps its sound)"
  fi
  gate_wake
}

# ---------------------------------------------------------------- part ANIM (audit v2 B: animations on)
# Every other part runs with animations OFF (the emulator runner's disable-animations), which also
# turns the app's "reduce motion" ON, so the animated branches never ran (gap report rank 5). Here
# the three scales are 1 (a normal phone) for one short flow; put back to 0 after.
part_anim() {
  local k
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb shell settings put global "$k" 1 >/dev/null 2>&1 || true
  done
  log "ANIM: animation scales window/transition/animator = $(adb shell settings get global window_animation_scale | tr -d '\r')/$(adb shell settings get global transition_animation_scale | tr -d '\r')/$(adb shell settings get global animator_duration_scale | tr -d '\r') (reduce motion off)"
  gate_flow anim gate-anim.yaml
  log "ANIM: app process after the flow: '$(adb shell pidof $PKG | tr -d '\r')' (empty = not running)"
  mkdir -p "$OUT/anim"
  { find "$OUT/part-anim" -name "anim-*.png" 2>/dev/null; find "$PWD" -maxdepth 1 -name "anim-*.png" 2>/dev/null; } \
    | while read -r f; do cp "$f" "$OUT/anim/" 2>/dev/null; done
  log "ANIM: $(find "$OUT/anim" -name "anim-*.png" 2>/dev/null | wc -l | tr -d ' ') screenshots in qa-out/anim/"
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb shell settings put global "$k" 0 >/dev/null 2>&1 || true
  done
}

# ---------------------------------------------------------------- part CLIP (R-170: exercise demo clips)
# The owner-approved clips (src/tracker/clips/clipManifest.ts) on Lateral Raise and Incline Dumbbell
# Press, downloaded from the exercise-clips release on first open: (1) animations off = the app's
# "reduce motion" on: the still frame only; (2) animations on: the moving clip; (3) airplane mode:
# the clip still plays from the phone. An exercise without a clip shows no clip frame.
# Evidence: qa-out/clip/clip-*.png and the timeline.
part_clip() {
  local k a b
  gate_flow clip_seed gate-demo.yaml || return 1
  gate_flow clip_reduced gate-clip.yaml -e REDUCED=on -e "WANT=Picture of"
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb shell settings put global "$k" 1 >/dev/null 2>&1 || true
  done
  gate_flow clip_moving gate-clip.yaml -e REDUCED=off -e "WANT=Moving demo of"
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  sleep 5
  log "CLIP: airplane mode on (airplane_mode_on=$(adb shell settings get global airplane_mode_on | tr -d '\r'))"
  gate_flow clip_offline gate-clip.yaml -e REDUCED=offline -e "WANT=Moving demo of"
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
  for k in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb shell settings put global "$k" 0 >/dev/null 2>&1 || true
  done
  log "CLIP: files on the phone: $(adb shell run-as $PKG ls files/exercise-clips 2>&1 | tr -d '\r' | tr '\n' ' ')"
  mkdir -p "$OUT/clip"
  { find "$OUT" -path "$OUT/clip" -prune -o -name "clip-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "clip-*.png" 2>/dev/null; } \
    | while read -r f; do cp "$f" "$OUT/clip/" 2>/dev/null; done
  log "CLIP: $(find "$OUT/clip" -name "clip-*.png" 2>/dev/null | wc -l | tr -d ' ') screenshots in qa-out/clip/"
  # A moving clip gives different pixels a moment later; a still frame gives the same.
  for k in off offline; do
    a="$OUT/clip/clip-$k-01-summary.png"; b="$OUT/clip/clip-$k-02-summary-later.png"
    if [ -f "$a" ] && [ -f "$b" ]; then
      if cmp -s "$a" "$b"; then log "CLIP FAILED: the $k clip did not move (two screenshots are the same)"; status=1
      else log "CLIP: the $k clip moves (two screenshots differ)"; fi
    else
      log "CLIP FAILED: the $k screenshots are missing"; status=1
    fi
  done
  adb logcat -d -v time 2>/dev/null | grep -i 'exercise clip' > "$OUT/clip-errors.txt" || true
  log "CLIP: $(wc -l < "$OUT/clip-errors.txt" | tr -d ' ') clip errors in the log (clip-errors.txt; the offline run may log none: it reads from the phone)"
}

# ---------------------------------------------------------------- part UAT (release UAT, opt-in)
# The features waiting for release (PROGRESS.md, 3 Nov 2026), pressed and read as a member on a
# fresh install with a small Hevy history made for them (tools/make_uat_hevy.py, dated from the
# phone's own today): R-300..R-308 per-set goals by "Weight step", the step-back card (Try / Stay)
# and "When I'm stuck at a weight"; R-310 machine weights on the 5 kg grid (35, never 38); R-298/
# R-299/R-304/R-305/R-307 the rest bar and "In use" (by equipment, never after a last set, "Tap: In
# use", the beat line, no over-count); R-311 the finish line and the chart label open that workout.
# Flows qa/uat-rel-1..5.yaml in order; a failed flow stops the part (the next leans on it). Launch polish
# (3 Nov 2026): 6 (backup card, feedback page, a gym link no gym has), 7-8 (a fresh test gym: check-in
# words and "Your plan ends on ..."), 10 before them (R-319: the line chart and "See these workouts", the one
# import flow, the erase question), then 9 on its own (demo + own first workout: no "Last time").
# Evidence: qa-out/uat-release/rel-*.png, plus uat-<flow>-failed.png / -hierarchy.json on a failure.
uat_flow() {  # $1 = name, $2 = flow file, then -e NAME=value pairs
  local n=$1 f=$2
  shift 2
  if [ -n "$UPART" ] && [ "$status" != 0 ]; then
    log "skip $n: part $UPART already failed on this try (it runs again whole)"
    return 1
  fi
  [ -n "$UPART" ] && UPART_FLOWS="$UPART_FLOWS $n"
  free_maestro
  log "part $n start"
  if ! maestro test --format junit --output "$OUT/part-$n.xml" --test-output-dir "$OUT/part-$n" "$@" "$QA_DIR/$f" \
    > "$OUT/part-$n.log" 2>&1; then
    status=1
    adb exec-out screencap -p > "$OUT/$n-failed.png" 2>/dev/null || true
    timeout 60 maestro hierarchy > "$OUT/$n-hierarchy.json" 2>/dev/null || true
    log "PART $(echo "$n" | tr '[:lower:]' '[:upper:]') FAILED ($f: part-$n.log, $n-failed.png, $n-hierarchy.json)"
    return 1
  fi
  return 0
}
# F146 (4 Nov 2026): every share picture carries the gym's logo and name; a before/after picture of two
# progress photos. The run's fresh "QA UAT Gym" gets a sample 2:1 logo (qa/uat_logo.py, as the admin app's
# Branding page saves one), the two SAMPLE pictures go into the gallery, and flow uat-rel-f146 shares a
# workout picture (Your gym: Hide, then Show) and a before/after picture (Post, then Story). Android's
# share menu hides the picture itself, so the PNGs the app saved (cache/share/) are pulled as root into
# qa-out/uat-release/rel-f146-picture-*.png for reading.
part_uat_f146() {
  local out rc=0 f n=0
  out=$(python3 "$QA_DIR/uat_logo.py" logo U 2>&1)
  echo "$out" | sed 's/^/[uat logo] /' | tee -a "$OUT/timeline.txt"
  if ! echo "$out" | grep -q '^LOGO='; then
    log "PART UATF146 FAILED: the test gym's logo could not be set (uat_logo.py)"
    status=1
    return 1
  fi
  push_fixture "$QA_DIR/fixtures/sample-progress-1.png" /sdcard/Pictures/forgeai-sample-1.png
  push_fixture "$QA_DIR/fixtures/sample-progress-2.png" /sdcard/Pictures/forgeai-sample-2.png
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "media store: $(wait_media forgeai-sample 2 20 images/media) sample pictures for F146's before/after"
  adb shell "su 0 rm -rf /data/data/$PKG/cache/share" >/dev/null 2>&1 || true
  uat_flow uatf146 uat-rel-f146-share-gym.yaml -e "GYM=QA UAT Gym" || rc=1
  mkdir -p "$OUT/uat-release"
  for f in $(adb shell "su 0 ls /data/data/$PKG/cache/share/" 2>/dev/null | tr -d '\r' | grep '\.png$'); do
    adb exec-out "su 0 cat /data/data/$PKG/cache/share/$f" > "$OUT/uat-release/rel-f146-picture-$f" 2>/dev/null && n=$((n + 1))
  done
  log "UAT F146: $n saved share picture(s) pulled into qa-out/uat-release/rel-f146-picture-*.png"
  [ "$n" -ge 1 ] || { log "PART UATF146: no saved share picture could be pulled (cache/share/)"; rc=1; }
  return $rc
}
# T74 (R-356, 5 Nov 2026): the gym's logo as a home-screen icon (after F146 gave the test gym its logo).
# Flow uat-rel-t74 pins it through Android's own question and photographs the home screen; then
# `dumpsys shortcut` must hold a pinned "gym" shortcut, and the icon picture Android saved for it
# (system shortcut_service bitmaps, read as root) is pulled into qa-out/uat-release/rel-t74-icon-*.png.
part_uat_t74() {
  local rc=0 f n=0 dir=/data/system_ce/0/shortcut_service/bitmaps/$PKG
  uat_flow uatt74 uat-rel-t74-gym-icon.yaml -e "GYM=QA UAT Gym" || rc=1
  mkdir -p "$OUT/uat-release"
  adb shell dumpsys shortcut > "$OUT/uat-release/t74-dumpsys-shortcut.txt" 2>/dev/null || true
  if grep -A1 -E "ShortcutInfo \{id=gym, .*Pin" "$OUT/uat-release/t74-dumpsys-shortcut.txt" | grep -q "packageName=$PKG"; then
    log "UAT T74: Android holds the pinned \"gym\" shortcut"
  else
    log "PART UATT74: no pinned \"gym\" shortcut in dumpsys shortcut (uat-release/t74-dumpsys-shortcut.txt)"
    rc=1
  fi
  for f in $(adb shell "su 0 ls $dir" 2>/dev/null | tr -d '\r' | grep -E '\.(png|webp)$'); do
    adb exec-out "su 0 cat $dir/$f" > "$OUT/uat-release/rel-t74-icon-$f" 2>/dev/null && n=$((n + 1))
  done
  log "UAT T74: $n icon picture(s) Android saved pulled into qa-out/uat-release/rel-t74-icon-*"
  # R-364 state change: the gym swaps its logo for the owner's reported case (a black badge on a white
  # square); the app redraws the icon already on the home screen by itself (flow b, no question).
  local before after out
  before=$(adb shell "su 0 ls $dir" 2>/dev/null | tr -d '\r' | sort | tr '\n' ' ')
  out=$(python3 "$QA_DIR/uat_logo.py" square U 2>&1)
  echo "$out" | sed 's/^/[uat logo] /' | tee -a "$OUT/timeline.txt"
  if echo "$out" | grep -q '^LOGO='; then
    uat_flow uatt74b uat-rel-t74-b-new-logo.yaml -e "GYM=QA UAT Gym" || rc=1
    adb shell dumpsys shortcut > "$OUT/uat-release/t74-b-dumpsys-shortcut.txt" 2>/dev/null || true
    after=$(adb shell "su 0 ls $dir" 2>/dev/null | tr -d '\r' | sort | tr '\n' ' ')
    for f in $after; do
      case " $before " in *" $f "*) continue ;; esac
      adb exec-out "su 0 cat $dir/$f" > "$OUT/uat-release/rel-t74-b-icon-$f" 2>/dev/null
    done
    if [ "$before" = "$after" ]; then
      log "PART UATT74B: the icon on the home screen was not redrawn after the logo changed (bitmaps: $after)"
      rc=1
    else
      log "UAT T74 b: the icon was redrawn with the new logo (rel-t74-b-icon-*; before: $before; after: $after)"
    fi
  else
    log "PART UATT74B FAILED: the test gym's logo could not be swapped (uat_logo.py square)"
    rc=1
  fi
  return $rc
}
# R-586 (owner, 15 Nov 2026; 0096 APPLIED LIVE 15 Nov 2026, R-591): "Who should read it?" on "Message your gym", on
# the run's fresh "QA UAT Gym" (slot U; never FORGE1 / RAMS01), after flow 12 saw it with no trainers. Two made-up
# trainers are added (uat_gym.py trainers: "Tara Singh", Uma's own trainer, and "Vikram Rao"), then:
#  12b  a question to Tara (the picker, each readers line, "To: Tara Singh"); the server must hold it to Tara by name
#       and staff id, Vikram must see nothing, Tara only it, and Tara replies;
#  12c  the red count, "Tara from your gym", the count gone;
#  gt   a question to "Gym owner", a complaint to "Gym admin" (no trainer offered), feedback to "Gym owner" without
#       the name; each checked on the server, and Tara still sees only her question;
#  r586a/b  Vikram is unticked while his question is typed: Send says he is no longer listed, his chip goes.
# 4 new messages in all (the server allows 5 a day per member). Any server check that fails fails the part.
uat_r586_check() {  # $@ = uat_gym.py arguments
  local out
  out=$(python3 "$QA_DIR/uat_gym.py" "$@" 2>&1)
  echo "$out" | sed 's/^/[uat r586] /' | tee -a "$OUT/timeline.txt"
  echo "$out" | grep -qE '^(CHECK OK|TRAINERS OK|UNTICKED)' && return 0
  log "PART UATR586 FAILED: uat_gym.py $1 ($(echo "$out" | tail -1))"
  status=1
  return 1
}
part_uat_r586() {
  local rc=0
  uat_r586_check trainers U "Uma Desk" || return 1
  uat_flow uat12b uat-rel-12b-ask-open.yaml -e "GYM=QA UAT Gym" || rc=1
  if [ $rc = 0 ]; then
    uat_r586_check talk-to U question trainer "Tara Singh" || rc=1
    uat_r586_check trainer U "Vikram Rao" 0 || rc=1
    uat_r586_check trainer U "Tara Singh" 1 "QA reply: one rest day is fine, two if your legs still ache." || rc=1
    [ $rc = 0 ] && { uat_flow uat12c uat-rel-12c-ask-reply.yaml -e "GYM=QA UAT Gym" || rc=1; }
  fi
  uat_flow uatgt uat-rel-gym-talk.yaml -e "GYM=QA UAT Gym" || rc=1
  uat_r586_check talk-to U question owner || rc=1
  uat_r586_check talk-to U complaint desk || rc=1
  uat_r586_check talk-to U feedback owner anon || rc=1
  uat_r586_check trainer U "Tara Singh" 1 || rc=1
  if uat_flow uatr586a uat-rel-r586-gone-a.yaml -e "GYM=QA UAT Gym"; then
    uat_r586_check untick U "Vikram Rao" && { uat_flow uatr586b uat-rel-r586-gone-b.yaml -e "GYM=QA UAT Gym" || rc=1; } || rc=1
  else
    rc=1
    # Later flows expect Vikram unticked (flow 14).
    uat_r586_check untick U "Vikram Rao" || true
  fi
  [ $rc = 0 ] || status=1
  return $rc
}
# R-783 G6 life events (3 Dec 2026): the three pages whose cards R-783 made solid white (Your gym, What my gym can
# see, this month's report), each turned sideways and back, then sent to the background (Home) and brought back.
# Uma is in the run's "QA UAT Gym" here (flow 7). Each page must still be open after each event (its title in the
# screen tree). Pictures qa-out/feel/r783-<page>-{open,sideways,upright,home-back}.png; checks in r783-life.txt.
part_r783_life() {
  local rc=0 rot pg link want s
  mkdir -p "$OUT/feel"
  : > "$OUT/r783-life.txt"
  rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  for pg in gym:settings/gym:"Your gym" sees:settings/gym-sees:"What my gym can see" report:report/this-month:"Monthly report"; do
    link=$(echo "$pg" | cut -d: -f2); want=$(echo "$pg" | cut -d: -f3); pg=$(echo "$pg" | cut -d: -f1)
    adb shell am start -W -a android.intent.action.VIEW -d "forgeai://$link" com.mettleup.app >/dev/null 2>&1 || true
    sleep 6; feel_shot "r783-$pg-open"
    adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot "r783-$pg-sideways"
    adb shell settings put system user_rotation 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
    sleep 5; feel_shot "r783-$pg-upright"
    adb shell input keyevent 3 >/dev/null 2>&1; sleep 5
    adb shell monkey -p com.mettleup.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
    sleep 6; feel_shot "r783-$pg-home-back"
    for s in open sideways upright home-back; do
      if grep -q "$want" "$(feel_tree "r783-$pg-$s")" 2>/dev/null; then
        echo "OK $pg $s: '$want' on screen" >> "$OUT/r783-life.txt"
      else
        echo "FAIL $pg $s: '$want' not on screen" >> "$OUT/r783-life.txt"; rc=1
      fi
    done
    grep -qi "IN SHORT" "$(feel_tree "r783-$pg-home-back")" 2>/dev/null && echo "INFO $pg: the In short card is on screen after Home and back" >> "$OUT/r783-life.txt"
  done
  adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
  adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  # The next flow (12b) taps the Gym tab: leave the phone on the Workout tab, whose tab bar shows.
  adb shell am start -W -a android.intent.action.VIEW -d "forgeai://workout" com.mettleup.app >/dev/null 2>&1 || true
  sleep 4
  sed 's/^/[r783] /' "$OUT/r783-life.txt" | tee -a "$OUT/timeline.txt"
  [ $rc = 0 ] || { log "PART R783 FAILED: a page did not stay open through a life event (r783-life.txt)"; status=1; }
  return $rc
}
# Launch polish (3 Nov 2026), the gym half: a FRESH online test gym (qa/uat_gym.py on the xj/xc helpers,
# as qa-journeys does every run; never FORGE1 / RAMS01) with "Uma Desk" (98765 00031) on its desk list
# and a plan ending 4 days after the phone's today. Flow 7 joins it and checks in by its poster link;
# the desk's yes to the typed number (0048); flow 8 reads "You're checked in at ...", the Gym tab's
# plan, and the Workout tab's "Your plan ends on <day>. Renew at the front desk.". Signed out after.
part_uat_gym() {  # $1 = the phone's today (YYYY-MM-DD)
  local setup code ends rc=0
  export XJ_STATE_DIR="${XJ_STATE_DIR:-${RUNNER_TEMP:-/tmp}/xj-state}"
  mkdir -p "$XJ_STATE_DIR"
  chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
  setup=$(python3 "$QA_DIR/uat_gym.py" setup U "$1" 4 "Uma Desk" 9876500031 2>&1)
  # The session key's mask line goes to the Actions log only (it hides the key there), never into the
  # timeline file that is uploaded as evidence.
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|::add-mask::)' | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  ends=$(echo "$setup" | sed -n 's/^ENDS=//p' | tail -1)
  if [ -z "$code" ] || [ -z "$ends" ]; then
    log "PART UAT7 FAILED: the test gym could not be made (uat_gym.py setup)"
    status=1
    return 1
  fi
  log "UAT gym: plan ends $ends"
  uat_flow uat7 uat-rel-7-gym-checkin.yaml -e "CODE=$code" -e "GYM=QA UAT Gym" || rc=1
  if [ $rc = 0 ]; then
    python3 "$QA_DIR/uat_gym.py" confirm U +919876500031 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
    uat_flow uat8 uat-rel-8-gym-plan.yaml -e "GYM=QA UAT Gym" -e "ENDS=$ends" || rc=1
    # R-586 (owner, 15 Nov 2026; 0096 live): "Message your gym" -> "Who should read it?". Flow 12: the gym has no
    # trainer yet ("Gym owner" only, the trainers-not-added line); nothing is sent.
    uat_flow uat12 uat-rel-12-ask-trainer.yaml -e "GYM=QA UAT Gym" || rc=1
    # R-551 (0.78.0 round): Settings -> What my gym can see, the approved 12-month sharing caption (no flow opened it before).
    uat_flow uatr551 uat-rel-r551-gym-sees.yaml || rc=1
    # R-872 (6 Dec 2026): the round Help button rests in a clear strip at the bottom of every screen, never on the
    # trainer switch above or a Gym tab card (pictures rel-r872-01..04).
    uat_flow uatr872 uat-rel-r872-strip.yaml || rc=1
    # R-934 (6 Dec 2026): on a long page with no round button (no strip) the last row ends above the phone's bottom
    # bar; the row's bottom is measured against the bar's top from dumpsys (r934-end.txt, picture rel-r934-01).
    if uat_flow uatr934 uat-rel-r934-end-room.yaml; then
      mkdir -p "$OUT/feel"
      feel_shot rel-r934-01-feedback-end
      adb shell dumpsys window > "$OUT/feel/rel-r934-01-dumpsys.txt" 2>/dev/null || true
      if python3 "$QA_DIR/r934_end.py" "$(feel_tree rel-r934-01-feedback-end)" "$OUT/feel/rel-r934-01-dumpsys.txt"         'Show the feedback button on every screen' > "$OUT/r934-end.txt" 2>&1; then
        log "UAT R-934: $(cat "$OUT/r934-end.txt")"
      else
        log "UAT R-934: $(cat "$OUT/r934-end.txt")"
        rc=1
      fi
      adb shell input keyevent KEYCODE_BACK
    else
      rc=1
    fi
    # R-910 G6 (7 Dec 2026): the three What my gym can see switches no flow switched (leaderboard name, gym mates,
    # Busy machines). The gym's Busy machines go on first (the machines switch shows only then), the app is stopped
    # so the page asks the gym afresh (it keeps the answer 30 minutes in memory); off again after, app restarted.
    if python3 "$QA_DIR/uat_gym.py" machines U on 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt" | grep -q 'MACHINES OK'; then
      adb shell am force-stop com.mettleup.app >/dev/null 2>&1 || true
      uat_flow uatr910s uat-rel-r910-sees-switches.yaml || rc=1
    else
      log "PART UATR910S FAILED: the test gym's Busy machines could not be switched on (uat_gym.py machines)"; rc=1; status=1
    fi
    python3 "$QA_DIR/uat_gym.py" machines U off 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
    # R-1277 (D-32, A-26): the same page and "Backup and restore" with no internet, after a new start of the app; then the
    # internet is back, and the next flow puts the trainers switch on again.
    adb shell am force-stop com.mettleup.app >/dev/null 2>&1 || true
    adb shell svc wifi disable >/dev/null 2>&1 || true
    adb shell svc data disable >/dev/null 2>&1 || true
    sleep 5
    # Offline on purpose: the app's "our server address ... failed" line is expected in this flow's own log only.
    printf '%s\t%s\n' UATR1277 'our server address .* failed' >> "$OUT/expected-errors.txt"
    uat_flow uatr1277 uat-rel-r1277-offline.yaml || rc=1
    adb shell svc wifi enable >/dev/null 2>&1 || true
    adb shell svc data enable >/dev/null 2>&1 || true
    sleep 15
    adb shell am force-stop com.mettleup.app >/dev/null 2>&1 || true
    uat_flow uatr1277b uat-rel-r1277-online.yaml || rc=1
    adb shell am force-stop com.mettleup.app >/dev/null 2>&1 || true
    adb shell am start -W -a android.intent.action.VIEW -d "forgeai://workout" com.mettleup.app >/dev/null 2>&1 || true
    sleep 4
    # R-783 G6: the solid-card pages turned sideways and back, and sent to Home and back.
    part_r783_life || rc=1
    part_uat_r586 || rc=1
    # F147: "Bring a friend" on the Gym tab (a QA-build stand-in until 0056 is live; the flow checks either way).
    uat_flow uatf147 uat-rel-f147-bring-friend.yaml -e "GYM=QA UAT Gym" || rc=1
    # F79: "Pay your gym" on the plan card (hidden until online payments are live; the flow checks either way).
    uat_flow uatf79 uat-rel-f79-pay.yaml -e "GYM=QA UAT Gym" || rc=1
    # F123: Uma becomes a FITPASS pass member (her plan cancelled, plus a "QA pass stand-in: FITPASS" plan that this
    # QA build reads as the pass until 0055 is live); the poster check-in lets her through and My membership shows the pass.
    python3 "$QA_DIR/uat_gym.py" make-pass U "Uma Desk" FITPASS 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
    uat_flow uat14 uat-rel-14-pass-member.yaml -e "CODE=$code" -e "GYM=QA UAT Gym" || rc=1
    # F146: the gym's logo and name on share pictures, and the before/after picture.
    part_uat_f146 || rc=1
    # T74 (R-356): the gym's logo pinned as a home-screen icon; Android's own copy of the icon pulled.
    part_uat_t74 || rc=1
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out U 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
  return $rc
}
# T76 (owner's full test round, 5 Nov 2026): negative checks found by the round. Flow a: kg history,
# Units switched to lb, the same weight typed as shown -> no "New record" (it said so before the fix),
# one more rep -> a record. Runs alone with only=u76 (a fresh install with the demo). Pictures rel-t76-*.png.
# R-932: defined here, above part_uat, because the chain now calls it (a later definition is "command not found").
part_u76() {
  uat_flow uatt76a uat-rel-t76-a-units.yaml || { status=1; return 1; }
}
# 12 Nov 2026: the chain itself (u15 .. R-336 offline) is part_uat_core, extra "uatc" in a split whole run
# (scripts/ci/qa_shards.py UAT_SPLIT); its u-parts then run in shards 1-6 (R-932: every whole run, asked for or
# not). `only=uat` / `extra=uat` on one emulator still runs everything below, in this order.
part_uat() {
  part_uat_core
  part_u344
  part_u355
  part_u358
  part_u366
  part_usel
  part_u198
  part_u194
  part_u401
  part_u199
  part_u404
  part_upic
  part_u452
  part_u501
  part_uf510
  part_u456
  part_u637
  part_u690
  part_u705
  part_u725
  part_u728
  part_u634
  part_u632
  part_u704
  part_u709
  part_u942
  part_u1011
  part_u1023
  part_u1131
  part_u1132
  part_u1330
  part_u1131g
  part_u_boardkg
  part_u1131c
  part_u1140
  part_u580
  part_u1136a
  part_u1136b
  part_u1145w
  part_u791
  part_u438
  part_u444
  part_uf438a
  part_u439
  part_u436
  part_u454
  part_u576
  part_u638
  part_uage
  # part_u458: out of the chain while the staff card is hidden (R-493, owner 14 Nov 2026: "I did not want this").
  part_u461
  part_u482
  part_u484
  part_u1300
  part_u517
  part_u203
  part_u239
  part_u630
  part_ulook
  # R-932 (6 Dec 2026): the u-parts that were built but never put in the chain (run 47626599069 left them out).
  # u701 stays out: a whole run runs it in shard 1 (qa_shards.GATE_SPLIT); it seeds its own demo since TF-031.
  part_u702
  part_u721
  part_u420
  part_u727
  part_u951
  part_u957
  part_u952
  part_u729
  part_u731
  part_u750
  part_u763
  part_u775
  part_u781
  part_u782
  part_u782b
  part_u788
  part_u792
  part_u795
  part_u858
  part_u862
  part_u862m
  part_u878
  part_u891
  part_u917
  part_u1014
  part_u673
  part_u698
  part_u76
  uat_gather
}
# Every rel-*.png the UAT flows took, in qa-out/uat-release/ for reading.
uat_gather() {
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-*.png" 2>/dev/null; } \
    | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT: $(find "$OUT/uat-release" -name "rel-*.png" 2>/dev/null | wc -l | tr -d ' ') screenshots in qa-out/uat-release/"
}
part_uat_core() {
  local today lastday
  today=$(adb shell date +%Y-%m-%d | tr -d '\r')
  lastday=$(python3 "$QA_DIR/tools/make_uat_hevy.py" "$OUT/qa-uat-hevy.csv" --today "$today")
  log "UAT: phone date $today; history to $lastday ($(wc -l < "$OUT/qa-uat-hevy.csv" | tr -d ' ') lines)"
  adb shell rm -f /sdcard/Download/qa-uat-hevy.csv >/dev/null 2>&1 || true
  push_fixture "$OUT/qa-uat-hevy.csv" /sdcard/Download/qa-uat-hevy.csv
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "downloads: $(wait_media qa-uat-hevy 1 20 downloads) UAT Hevy history file"
  # R-345 (5 Nov 2026): the In use journey (a tap closes it, the tick never does, the rest bar keeps its
  # hint and says what the tick changed). Starts afresh (demo), so it goes first. Pictures rel-345-*.png.
  uat_flow uat15 uat-rel-15-inuse-journey.yaml || true
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  uat_flow uat1 uat-rel-1-seed.yaml \
    && uat_flow uat2 uat-rel-2-settings.yaml \
    && uat_flow uat3 uat-rel-3-goals.yaml \
    && uat_flow uat4 uat-rel-4-workout.yaml \
    && uat_flow uat5 uat-rel-5-finish.yaml -e "LASTDAY=$lastday"     && uat_flow uat6 uat-rel-6-member.yaml     && uat_flow uat10 uat-rel-10-r319.yaml     && uat_flow uat11 uat-rel-11-backup.yaml     && uat_flow uat13 uat-rel-13-help-questions.yaml     && part_uat_gym "$today"
  # Launch audit #6 (3 Nov 2026): starts afresh (demo, then the member's own first workout), so it runs
  # whatever happened above.
  uat_flow uat9 uat-rel-9-demo-first.yaml
  # F59 / F60 / F61 (4 Nov 2026): on flow 9's data (the demo plus today's own workout, so something is
  # still resting): the Workout tab's "Muscles ready today" card, the Ready today page, Quick workout (20,
  # 60 min, dumbbells only, Start, thrown away), then Settings -> "Ask an AI about your workouts" and its
  # share sheet. Run with profile=owner for the owner's 360 dp / font 1.3.
  # uatf59 (Muscles ready / Quick workout) removed: the owner switched the feature off (R-372, 5 Nov 2026).
  uat_flow uatf61 uat-rel-f61-ask-ai.yaml
  # R-336 (5 Nov 2026): the full-screen update and the Workout tab's orange line, on a made-up update
  # (the QA build's 'updateOffer' stand-in, mettleup://qa-update?behind=N). Pictures rel-r336-*.png.
  uat_flow uatr336 uat-rel-r336-update.yaml
  # R-364 interruption: no internet. Airplane mode on for one flow, then always back off.
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  log "R336 offline: airplane_mode_on=$(adb shell settings get global airplane_mode_on | tr -d '\r')"
  uat_flow uatr336b uat-rel-r336-b-offline.yaml
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
}
# Owner bug (5 Nov 2026, u358 flow b saved 10 x 183): every tap on a weight or reps box selects the whole
# number, ticked or not, with the keyboard closed or open, after the app went to the background, and in
# the plate calculator's Target box. Also runs alone with only=usel (a fresh install with the demo).
# Pictures rel-usel-*.png.
part_usel() {
  uat_flow uatusel uat-rel-usel-tap-selects.yaml || return 1
}
# F198 (owner R-389/R-390, 7 Nov 2026): new-feature dots. Flow a walks the Sleep and workouts trail (Profile tab,
# Settings button, Health apps row, beside the switch), clears it, keeps Ask an AI's parents, restarts, and
# checks India midnight on day 30 (the QA build's 'newDots' stand-in, mettleup://qa-dots). R-1050: the old flow b
# (the same trail at the largest text) is gone (owner hard rule 13 Dec 2026: no large-text tests). Also runs alone
# with only=u198 (a fresh install with the demo). Pictures rel-f198-*.png.
part_u198() {
  local rc=0
  uat_flow uatf198 uat-rel-f198-dots.yaml || rc=1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-401 + R-402 (owner, 8 Nov 2026), each from a fresh install with the demo: (a) the Workout tab's older
# "New in this version" card stays away while a newer version waits (full screen, then the orange line),
# also after a restart, and comes back when up to date (QA links qa-update?oldnews=1 / behind=N); (b) the
# Profile chart's picked-week box is a button that opens that week's workouts. Also runs alone with only=u401.
# Pictures rel-r401-*.png, rel-r402-*.png.
part_u401() {
  local rc=0
  gate_flow u401_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr401 uat-rel-r401-whats-new.yaml || rc=1
  gate_flow u402_seed gate-demo.yaml || rc=1
  uat_flow uatr402 uat-rel-r402-profile-chart.yaml || rc=1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-336 alone (0.77.0 gate, round 4 run 43062165154: UATR336 failed on the owner phone once the update
# screen's buttons were pinned): the full-screen update and its offline case, from a fresh install with
# the demo, so a fix can be proven without the ~3 h "uat" chain. Runs only with only=u336.
part_u336() {
  local rc=0
  gate_flow u336_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr336 uat-rel-r336-update.yaml || rc=1
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  uat_flow uatr336b uat-rel-r336-b-offline.yaml || rc=1
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F61 "Ask an AI" alone (0.77.0 gate round 5, run 43106093184): from a fresh install with the demo, so a fix
# to the flow can be proven without the ~3 h "uat" chain. Runs only with only=u61.
# R-1277 (D-68): the text holds the member's own workouts only, so the seed is flow 9 (the demo, then one own workout), as in
# the chain. With the demo alone the page says "No workouts in the last 4 weeks".
part_u61() {
  local rc=0
  uat_flow uat9 uat-rel-9-demo-first.yaml || { status=1; return 1; }
  uat_flow uatf61 uat-rel-f61-ask-ai.yaml || rc=1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F199 (owner R-403, 8 Nov 2026): the Progress tab moved into Profile. From a fresh install with the demo:
# no Progress tab; Profile's chart, Today line and "Your progress" rows (each opens its page, Back returns);
# a picked week's box and a Last 12 months month's box open their workouts (one workout: that workout);
# the Duration and Reps chips keep the chart tappable (no Today line on Reps); mettleup://progress lands
# on Profile, also after a restart. Also runs alone with only=u199. Pictures rel-f199-*.png.
part_u199() {
  local rc=0
  gate_flow u199_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatf199 uat-rel-f199-profile-progress.yaml || rc=1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# Light mode (owner, 9 Nov 2026: "it should be system default"): the main screens photographed in
# both looks, and "Automatic" shown following the phone LIVE. The phone is set to light (cmd uimode
# night no): the welcome screens of a fresh install, then the demo, the main screens (uat-rel-look.yaml,
# LOOK=light) and the member's own choice beating the phone (uat-rel-look-chips.yaml). Then the phone
# turns dark with the app open (cmd uimode night yes) and the same screens are photographed again
# (LOOK=dark; its first picture is taken before any tap). The phone's own setting is put back after.
# Runs alone with only=ulook (not part of the whole run). Pictures rel-look-*.png.
part_ulook() {
  local rc=0 was
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '
' | sed 's/.*: //')
  log "UAT LOOK: phone night mode was '$was'; setting it to light"
  adb shell cmd uimode night no >/dev/null 2>&1 || true
  uat_flow ulookw1 uat-rel-look-welcome.yaml -e LOOK=light || rc=1
  gate_flow ulook_seed gate-demo.yaml || { status=1; adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1; return 1; }
  uat_flow ulookl uat-rel-look.yaml -e LOOK=light || rc=1
  uat_flow ulookc uat-rel-look-chips.yaml || rc=1
  log "UAT LOOK: phone set to dark with the app open"
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  sleep 4
  uat_flow ulookd uat-rel-look.yaml -e LOOK=dark || rc=1
  uat_flow ulookw2 uat-rel-look-welcome.yaml -e LOOK=dark || rc=1
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-look-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-look-*.png" 2>/dev/null; }     | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-404 (owner rule, 8 Nov 2026: every chart behaves the same): the two bar charts a member sees (Charts ->
# "Sets per muscle group"; Year in review -> "Workouts each month") pick a bar with one tap, show the box,
# and the box opens that week's or month's workouts (one workout: that workout); an empty month's box has
# no arrow and opens nothing; the app killed and opened again still taps. From a fresh install with the
# demo. Also runs alone with only=u404. Pictures rel-r404-*.png.
part_u404() {
  local rc=0
  gate_flow u404_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr404 uat-rel-r404-bar-charts.yaml || rc=1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# Exercise pictures (12 Nov 2026): our own start/end pictures on the exercise page, a hold with one picture, an
# exercise with none, a RepDB one unchanged. From a fresh install with the demo. Also runs alone with only=upic.
# Pictures rel-pics-*.png.
part_upic() {
  local rc=0
  gate_flow upic_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatpics uat-rel-pics-own.yaml || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-pics-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-pics-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-452 (owner, 12 Nov 2026): replies from the MettleUp team. The QA build's made-up answered question
# (mettleup://qa-help?reply=1): the red dot with "2" on the round button, the sheet opens on the conversation
# (question, Quick answer, the team's replies in order), read = dot gone, also after a restart, the same in
# Settings -> Help and feedback, and the button switched off still shows while a reply is unread. From a fresh
# install with the demo. Also runs alone with only=u452. Pictures rel-r452-*.png.
part_u452() {
  local rc=0
  gate_flow u452_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr452 uat-rel-r452-help-replies.yaml || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r452-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r452-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-501 (owner, 14 Nov 2026): his gym's Chhath Puja message reached the notification list but did not pop up.
# A made-up gym push is delivered the way Firebase delivers one: a data-only message broadcast, as root, to the
# app's Firebase receiver, so it runs the real path (FirebaseMessagingService -> expo-notifications builder ->
# Android), with the same keys deploy/hq/push.js sends. The gym channels are made first, as on a member's phone
# that joined a gym (mettleup://qa-push?ready=1, QA stand-in 'gymPush'). Moments (each its own tag):
#  a. app in the background (Home), the usual case;  k. app process killed (not force-stopped): Firebase starts it;
#  b. app open in front, no workout;  c. app open DURING a workout (no sound over a workout: the quiet channel).
# Gate (notif.py gym-pop): the record is on the right channel, importance 4 (HIGH, the only one that pops up),
# NOT in the "silent" group (expo's setSilent, which Android never pops up: c before R-501), no only-alert-once,
# and a/k/b made a sound while c did not; AND System UI logged "HeadsUpManager: show notification" for that tag
# (a real pop-up). Any of these missing FAILS the part (until 14 Nov a NOT POSTED only logged); a picture
# rel-r501-*.png is taken 1.5 s after each push. Also runs alone with only=u501.
u501_push() {  # $1 = tag, $2 = the message line
  local f="$OUT/u501-$1.sh"
  cat > "$f" <<EOF
am broadcast --include-stopped-packages -n com.mettleup.app/com.google.firebase.iid.FirebaseInstanceIdReceiver -a com.google.android.c2dm.intent.RECEIVE --es google.message_id 'qa-$1-$(date +%s)' --es google.delivered_priority high --es google.original_priority high --es from qa --es title 'QA Gym' --es message '$2' --es channelId gym-messages --es tag '$1' --es push message --es noticeId '$1' --es gymId '' --es body '{"kind":"gym-message","route":"/shop/inbox","push":"message","noticeId":"$1","gymId":""}'
EOF
  adb push "$f" /data/local/tmp/u501.sh > /dev/null 2>&1
  adb shell su 0 sh /data/local/tmp/u501.sh 2>&1 | tr -d '\r' | tee -a "$OUT/u501-broadcasts.txt" | sed 's/^/[u501 broadcast] /' | head -4
}
u501_check() {  # $1 = moment letter, $2 = tag, $3 = channel, $4 = sound|quiet
  local rc=0
  sleep 1.5
  adb exec-out screencap -p > "$OUT/uat-release/rel-r501-$1.png" 2>/dev/null || true
  sleep 4
  gate_dump "notif-u501-$1.txt"
  # Only THIS tag's heads-up lines (System UI keeps the earlier ones too: "head" alone printed moment a's 4 times).
  adb shell dumpsys activity service com.android.systemui 2>/dev/null | tr -d '\r' | grep -i -E "heads.?up|HUN" | grep -F "|com.mettleup.app|" | grep -F "|$2|" | head -8 > "$OUT/u501-$1-systemui.txt" || true
  # The check's own answer decides, not tee's: a "NOT POSTED" passed the part in run 43564951323.
  python3 "$QA_DIR/notif.py" gym-pop "$OUT/notif-u501-$1.txt" "$2" "$3" "$4" > "$OUT/u501-$1-pop.txt" 2>&1 || rc=1
  tee -a "$OUT/timeline.txt" < "$OUT/u501-$1-pop.txt"
  sed 's/^/[u501 system ui] /' "$OUT/u501-$1-systemui.txt" | tee -a "$OUT/timeline.txt"
  # A pop-up = System UI really showed it on screen: HeadsUpManager "show notification" for this tag.
  if grep -q -F "HeadsUpManager: show notification" "$OUT/u501-$1-systemui.txt"; then
    log "GYM POP $2: heads-up shown on screen: ok"
  else
    log "GYM POP $2: NO HEADS-UP (System UI never showed it on screen): FAILED"
    rc=1
  fi
  [ "$rc" = 0 ] || log "GYM POP $2 (moment $1): FAILED"
  return $rc
}
part_u501() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  gate_flow u501_seed gate-demo.yaml || { status=1; return 1; }
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://qa-push?ready=1" com.mettleup.app > "$OUT/u501-ready.txt" 2>&1 || true
  sleep 5
  log "UAT R501 a: the app in the background, a gym push arrives"
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  gate_wake
  u501_push gym-notice-qa501a "QA R501 a: Happy Chhath Puja from your gym"
  u501_check a gym-notice-qa501a gym-messages sound || rc=1
  log "UAT R501 k: the app process killed, a gym push arrives"
  adb shell am kill com.mettleup.app > /dev/null 2>&1 || true
  sleep 3
  u501_push gym-notice-qa501k "QA R501 k: the gym is closed on Sunday"
  u501_check k gym-notice-qa501k gym-messages sound || rc=1
  log "UAT R501 b: the app open in front, no workout, a gym push arrives"
  adb shell monkey -p com.mettleup.app -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1 || true
  sleep 6
  u501_push gym-notice-qa501b "QA R501 b: new timings from Monday"
  u501_check b gym-notice-qa501b gym-messages sound || rc=1
  log "UAT R501 c: the app open during a workout, a gym push arrives (no sound over a workout)"
  if uat_flow uatr501 uat-rel-r501-workout.yaml; then
    u501_push gym-notice-qa501c "QA R501 c: an offer on protein this week"
    u501_check c gym-notice-qa501c gym-messages-quiet quiet || rc=1
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r501-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r501-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  [ "$rc" = 0 ] || log "PART U501 FAILED (notif-u501-*.txt, rel-r501-*.png, u501-broadcasts.txt)"
  return $rc
}
# R-1164 (openspec watch-first-sets, design.md section 8 list K): sets logged on the watch with the phone app closed.
# The cloud phone cannot pair a watch, so watch_done.py plays it: it reads the item that waits for the watch and sends
# the watch's Done to the phone's own receiver. Flow a makes a workout with 4 empty sets of a new exercise, the app is
# ended, 7 Dones go out (2 corrections, 1 that must not count) while the clock moves more than 4 hours, and flow b
# opens the app: exactly 57.5 x 8, 62.5 x 8, 62.5 x 7 and 65 x 5. Then R-1172 (set 5 changes set 6) and R-1175 (the app
# is ended right after a Done that came with it open: sets 6 and 7 are not lost and not doubled, flow d). Every line of a red step says whose fault it is:
# "APP: expected ..., got ..." (then the part does not run again: a lost set that comes back on a second try is still
# a lost set) or "TEST FAULT: ...". The clock is set back in every case. Runs in the whole run (shard 3-uat-a), or alone with only=uf510.
UF510_OFF=""; UF510_AUTO=""
uf510_fault() {  # $1 = the words, "APP: ..." or "TEST FAULT: ..."
  case "$1" in "APP: "*) UPART_APPBUG=1 ;; esac
  uat_fail UF510 "$1"
  return 1
}
uf510_watch() {  # the arguments of watch_done.py; its last line goes to the timeline
  local said rc=0
  said=$(timeout 240 python3 "$QA_DIR/watch_done.py" "$@" --out "$OUT" 2>&1) || rc=$?
  printf '%s\n' "$said" | sed "s/^/[uf510 $1] /" >> "$OUT/uf510-steps.txt"
  if [ "$rc" = 0 ]; then
    log "UAT UF510 $1: $(printf '%s' "$said" | tr '\n' ' ')"
    return 0
  fi
  said=$(printf '%s\n' "$said" | tail -1)
  case "$rc:$said" in
    "1:APP: "*|"2:TEST FAULT: "*) uf510_fault "$said" ;;
    *) uf510_fault "TEST FAULT: watch_done.py $1 ended with $rc: $said" ;;
  esac
}
uf510_notif() {  # $1 = dump name, then a check of notif.py and its arguments
  local dump="$1" check="$2" said rc=0
  shift 2
  sleep 2  # the notification is posted a moment after the Done was handled
  gate_dump "$dump"
  grep -q "NotificationRecord(" "$OUT/$dump" || { uf510_fault "TEST FAULT: the list of notifications could not be read ($dump)"; return 1; }
  said=$(python3 "$QA_DIR/notif.py" "$check" "$OUT/$dump" "$@" 2>&1) || rc=$?
  printf '%s\n' "$said" | tee -a "$OUT/timeline.txt"
  [ "$rc" = 0 ] && return 0
  case "$said" in
    *Traceback*|"") uf510_fault "TEST FAULT: notif.py $check did not answer ($dump)" ;;
    *) uf510_fault "APP: expected notif.py $check $* to be right, got $(printf '%s' "$said" | tail -1 | cut -c1-300)" ;;
  esac
}
uf510_end_app() {  # as kill_app in run-conditions.sh: Home, am kill, and SIGKILL as root when a service holds the app
  local left
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  adb shell am kill "$PKG" >/dev/null 2>&1 || true
  sleep 3
  left=$(adb shell pidof "$PKG" | tr -d '\r')
  if [ -n "$left" ]; then
    adb shell "su 0 kill -9 $left" >/dev/null 2>&1 || true
    sleep 3
    left=$(adb shell pidof "$PKG" | tr -d '\r')
  fi
  [ -z "$left" ] || { uf510_fault "TEST FAULT: the app could not be ended (pid $left)"; return 1; }
  log "UAT UF510: the app is ended"
}
uf510_open_app() {  # opens the app and waits until the new process told the watch its next set (WearSync's log line)
  local pid i
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  for i in $(seq 1 45); do
    sleep 2
    pid=$(adb shell pidof "$PKG" | tr -d '\r')
    [ -n "$pid" ] || continue
    if adb logcat -d --pid="${pid%% *}" -s ForgeWear 2>/dev/null | grep -q "watch next: Dumbbell Preacher Curl"; then
      sleep 3
      log "UAT UF510: the app is open again and sent the workout to the watch (look $i)"
      return 0
    fi
  done
  uf510_fault "TEST FAULT: the app was opened, but it named no next set for the watch in 90 s"
}
uf510_clock_on() {  # $1 = minutes
  uat_clock_set $(( $(uat_clock_now) + $1 * 60 )) || { uf510_fault "TEST FAULT: the phone's clock could not be moved $1 min (uat-clock-set.txt)"; return 1; }
  log "UAT UF510: the phone's clock moved $1 min on: $(adb shell date | tr -d '\r')"
}
uf510_clock_back() {  # safe to call twice; the app is stopped first, so it never sees the clock go back
  [ -n "$UF510_OFF" ] || return 0
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  uat_clock_set $(( $(date +%s) + UF510_OFF )) || uf510_fault "TEST FAULT: the phone's clock could not be put back (uat-clock-set.txt)"
  [ -n "$UF510_AUTO" ] && [ "$UF510_AUTO" != "null" ] && adb shell settings put global auto_time "$UF510_AUTO" >/dev/null 2>&1
  log "UAT UF510: the phone's clock is back: $(adb shell date | tr -d '\r')"
  UF510_OFF=""
}
uf510_shade() {  # $1 = picture name: the open notification shade
  gate_wake
  adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
  sleep 2
  adb exec-out screencap -p > "$OUT/uat-release/$1.png" 2>/dev/null || true
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
}
uf510_quick_starts() {  # R-1175 (T6): the app is ended before it has read the waiting sets, and again right after it has saved them
  local kind i pid line early="NOT PROVEN" late="NOT PROVEN"
  for kind in early early late; do
    [ "$kind" = early ] && [ "$early" = "PROVEN" ] && continue
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
    pid=""; line=""
    for i in $(seq 1 180); do
      [ -n "$pid" ] || pid=$(adb shell pidof "$PKG" | tr -d '\r')
      [ -n "$pid" ] && [ "$kind" = early ] && break
      [ -n "$pid" ] && line=$(adb logcat -d --pid="${pid%% *}" -s ForgeRest 2>/dev/null | grep -oE "waiting sets: [0-9]+ saved by the app, [0-9]+ left" | tail -1)
      [ -n "$line" ] && break
      sleep 0.5
    done
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 1
    [ -z "$pid" ] || line=$(adb logcat -d --pid="${pid%% *}" -s ForgeRest 2>/dev/null | grep -oE "waiting sets: [0-9]+ saved by the app, [0-9]+ left" | tail -1)
    if [ -n "$pid" ] && [ "$kind" = early ] && [ -z "$line" ]; then early="PROVEN"; fi
    if [ "$kind" = late ] && [ -n "$line" ]; then late="PROVEN"; fi
    echo "[uf510 quick start $kind] ended; the app's line before it: ${line:-none}" >> "$OUT/uf510-steps.txt"
  done
  # Only the flow after this can make the part red: it reads the 4 sets, each once. "NOT PROVEN" = a round did not hit its moment.
  echo "[uf510 quick starts] ended before the read: $early; ended right after the save: $late" >> "$OUT/uf510-steps.txt"
  sleep 2
}
uf510_flow_b() {
  local said
  gate_wake
  uat_flow uatf510b uat-rel-f510-b.yaml && return 0
  # The flow writes "APP: set N ...: expected ..., got ..." on Maestro's console before each check of a box.
  said=$(grep -rhoE "APP: set [1-4] (tick|weight|reps): expected .*" "$OUT/part-uatf510b" "$OUT/part-uatf510b.log" 2>/dev/null | head -1 | cut -c1-200)
  [ -z "$said" ] || uf510_fault "$said"
  return 1
}
uf510_flow_d() {  # R-1175: sets 6 and 7, each one time with their numbers
  local said
  gate_wake
  uat_flow uatf510d uat-rel-f510-d.yaml && return 0
  said=$(grep -rhoE "APP: set [67] (tick|weight|reps): expected .*" "$OUT/part-uatf510d" "$OUT/part-uatf510d.log" 2>/dev/null | head -1 | cut -c1-200)
  [ -z "$said" ] || uf510_fault "$said"
  return 1
}
uf510_ended_app() {  # R-1175 (S7, S2): a Done with the app OPEN, and the app is ended before its own save. The app is open.
  # S7: set 6. The app ends at once, the watch says "Not saved", and the same Done comes again with the app closed.
  uf510_watch cut s6 --item item6b --w 60 --r 6 || return 1
  uf510_end_app || return 1
  uf510_watch send s6b --item item6b --w 60 --r 6 || return 1
  uf510_end_app || return 1  # the Done started a process of its own; the next look must see the opened app
  uf510_open_app || return 1
  uf510_watch item item7 --set 7 --of 7 --filled --w 60 --r 6 --row-not item6b || return 1
  # S2: set 7, the last one. The app ends at once, and no second Done comes.
  uf510_watch cut s7 --item item7 --w 57.5 --r 7 || return 1
  uf510_end_app || return 1
  uf510_flow_d || return 1
  echo "[uf510 ended app] set 6 (Done, app ended, the same Done again) and set 7 (Done, app ended) are each saved one time with their numbers. Before the save or after it: see the lines 'cut s6' and 'cut s7' (PROVEN = before the save)" >> "$OUT/uf510-steps.txt"
}
uf510_play() {
  local n="Dumbbell Preacher Curl"
  uf510_end_app || return 1
  gate_wake
  [ "$(uat_notif)" = true ] || { uf510_fault "TEST FAULT: the app has no permission to show notifications"; return 1; }
  # Item 1: an open row with empty boxes; the live card has no button (N10). The same item after the app was open again (L28).
  uf510_watch item item1 --set 1 || return 1
  uf510_notif notif-uf510-0.txt live-back "-" || return 1
  uf510_open_app || return 1
  uf510_end_app || return 1
  uf510_watch item item1b --set 1 --same item1 || return 1
  # Set 1; the next set takes its numbers (F11), and the rest card has no "Complete set" (N17).
  uf510_watch send s1 --item item1 --w 60 --r 8 || return 1
  uf510_watch item item2 --set 2 --w 60 --r 8 --row-not item1 || return 1
  uf510_notif notif-uf510-1.txt card "Rest " "$n, set 2" || return 1
  # Set 1 again, 15 seconds after the first Done: a corrected number (F16). The phone allows 45 s, this script 40.
  uf510_watch send s1b --item item1 --w 57.5 --r 8 --since s1 --min 15 --max 40 || return 1
  uf510_watch item item2b --set 2 --w 57.5 --r 8 --row-as item2 || return 1
  uf510_shade rel-f510-1-rest-card
  uf510_watch send s2 --item item2b --w 62.5 --r 8 || return 1
  uf510_watch item item3 --set 3 --w 62.5 --r 8 --row-not item2 || return 1
  # The end of a rest that began with the app closed rings one time (N17): Android itself says which alert made the last
  # sound. One minute on, so that the part waits for the end of the rest only and not for all of it.
  uf510_watch ring start || return 1
  uf510_clock_on 1 || return 1
  uf510_watch ring end || return 1
  uf510_notif notif-uf510-2.txt over-is rest-over-sound alarm sound || return 1
  # More than an hour later (F13): the phone still names the next set, and shows its rest card and no note.
  uf510_clock_on 62 || return 1
  uf510_watch send s3 --item item3 --w 62.5 --r 7 --since s2 --min 3600 --max 9000 || return 1
  uf510_watch item item4 --set 4 --w 62.5 --r 7 --row-not item3 || return 1
  uf510_notif notif-uf510-3.txt rest-up "Rest " "$n, set 4" || return 1
  uf510_watch note none --item item4 || return 1
  # More than 3 hours later (F12, F14): the phone keeps set 4 with its note and names no next set.
  uf510_clock_on 185 || return 1
  uf510_watch send s4 --item item4 --w 65 --r 6 --since s3 --min 10860 || return 1
  uf510_watch note up --item item4 || return 1
  uf510_watch item item4b --set 4 --w 62.5 --r 7 --same item4 || return 1
  uf510_watch send s4b --item item4 --w 65 --r 5 --since s4 --min 20 --max 40 || return 1
  # 2 minutes later: not a correction, so it must not count.
  uf510_clock_on 2 || return 1
  uf510_watch send s4c --item item4 --w 70 --r 5 --since s4 --min 90 || return 1
  uf510_watch note up --item item4 || return 1
  uf510_shade rel-f510-2-note
  uf510_watch kept || return 1
  # The app opens more than 10 minutes after the last Done (K1) and holds the 4 sets (F10).
  uf510_clock_on 10 || return 1
  uf510_end_app || return 1  # the last Done started a process of its own: the first quick start must see the app's
  uf510_quick_starts || true
  uf510_flow_b || return 1
  # R-1172: sets 5 and 6 have numbers from the app (65 x 5, as set 4). Set 5 is done with 62.5 kg while the app is closed:
  # set 6 takes 62.5 (N1), also on the rest card, and the open app shows the same numbers (N10).
  gate_wake
  uat_flow uatf510c uat-rel-f510-c.yaml || return 1
  uf510_end_app || return 1
  uf510_watch item item5 --set 5 --of 7 --filled --w 65 --r 5 || return 1
  uf510_watch send s5 --item item5 --w 62.5 --r 5 || return 1
  uf510_watch item item6 --set 6 --of 7 --w 62.5 --r 5 --row-not item5 || return 1
  uf510_notif notif-uf510-6.txt rest-up "Rest " "$n, set 6" || return 1
  uf510_watch button b6 --item item6 --w 62.5 --r 5 || return 1
  uf510_end_app || return 1  # the Done started a process of its own; the next look must see the opened app
  uf510_open_app || return 1
  # The app is open in that rest: "Complete set" means the app's own numbers now, and the rest runs on (N12).
  uf510_watch button b6app --item item6 --w 62.5 --r 5 --by-app b6 || return 1
  uf510_watch item item6b --set 6 --of 7 --filled --w 62.5 --r 5 --row-as item6 || return 1
  uf510_ended_app || return 1
}
part_uf510() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  rm -f "$OUT"/uf510-*.json "$OUT"/uf510-*.xml  # a second try never reads the first one's steps
  gate_flow uf510_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatf510a uat-rel-f510-a.yaml || { status=1; return 1; }
  UF510_AUTO=$(adb shell settings get global auto_time 2>/dev/null | tr -d '\r')
  UF510_OFF=$(uat_clock_now)
  case "$UF510_OFF" in ''|*[!0-9]*) UF510_OFF=""; uf510_fault "TEST FAULT: the phone's clock could not be read"; return 1 ;; esac
  UF510_OFF=$(( UF510_OFF - $(date +%s) ))
  # Also when the run is stopped in the middle: the clock first, then the run's own clean-up (the trap at the top).
  trap 'uf510_clock_back; qa_gyms_cleanup' EXIT
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  uf510_play || rc=1
  uf510_clock_back
  trap qa_gyms_cleanup EXIT
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-f510-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-f510-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  [ "$rc" = 0 ] || log "PART UF510 FAILED (uf510-steps.txt, uf510-*.json, notif-uf510-*.txt, rel-f510-*.png)"
  return $rc
}
# R-456 + R-457 (owner, 12 Nov 2026): the In use screen closes only on "I'm back" (taps on its middle, its sign
# and the tick strip leave it open; Android Back and the end of the rest still close it), and its sign names the
# kit: BENCH IN USE on Incline Dumbbell Press, MACHINE IN USE on Leg Extension, "Tap to show Bench in use" on the
# rest bar. Starts afresh itself (demo). Also runs alone with only=u456. Pictures rel-456-*.png.
part_u456() {
  local rc=0
  uat_flow uatr456 uat-rel-r456-inuse-kit.yaml || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-456-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-456-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-632 slice 1 and R-680 (No Gaps cards, 29 Nov 2026): "Erase all data" puts the look back to "Automatic"; a part
# it cannot clear (after its own quiet retry) shows only "Something went wrong." and "Try again".
# The QA build's 'readFail' stand-in fails the progress-photo step on purpose (mettleup://qa-fail?at=
# erase/progress-photos*4, then *2), so the line, Home and back, "Try again" failing too (the welcome anyway),
# the light welcome after a Dark choice, and "Try again" working are photographed; then a restart. The phone is set
# to light for the flow and put back after. The '[ForgeErr] erase step "progress-photos" failed' line it makes is
# expected here only. Starts afresh itself (demo). Also runs alone with only=u632. Pictures rel-r632-*.png.
# R-791 (OWNER-INBOX F254, his list 27 Nov 2026: "high ranges like 15 are often wrong" for isolation exercises).
# From a fresh install with the demo: flow a logs Dumbbell Curl 12 x 12, 12, 12 and Lateral Raise 8 x 12, 11, 10,
# saves them as a routine and photographs its screen (curl 8–12, raise 10–15). The phone clock moves 3 days on;
# flow b starts the routine: the curl moves up a weight with its reason, the raise adds a rep. Life events with the
# workout open (turned sideways and back, Home and back, the app killed and opened again), each photographed and
# checked for the curl card; flow c checks the curl Target again and discards. Also runs alone with only=u791.
# Pictures rel-r791-*.png and qa-out/feel/r791-life-*.png; checks in r791-life.txt.
part_u791() {
  local rc=0 now rot s
  mkdir -p "$OUT/feel"
  gate_flow u791_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr791a uat-rel-r791-a-history.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '
')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 3 * 86400))" >/dev/null 2>&1 || true
  log "UAT R791 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '
') (3 days on)"
  u576_plan 2
  uat_flow uatr791b uat-rel-r791-b-target.yaml || rc=1
  : > "$OUT/r791-life.txt"
  rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '
')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot r791-life-sideways
  adb shell settings put system user_rotation 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  sleep 5; feel_shot r791-life-upright
  adb shell input keyevent 3 >/dev/null 2>&1; sleep 5
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 6; feel_shot r791-life-home-back
  adb shell am force-stop "$PKG" >/dev/null 2>&1; sleep 2
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 12
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://workout" "$PKG" >/dev/null 2>&1 || true
  sleep 6; feel_shot r791-life-reopened
  # Killed and reopened, the app opens on the Workout tab with "Workout in progress" and "Resume workout" (the
  # workout is kept; flow c taps Resume and checks the curl Target again), so "reopened" accepts that card too.
  for s in sideways upright home-back reopened; do
    if grep -q "Dumbbell Curl" "$(feel_tree "r791-life-$s")" 2>/dev/null; then
      echo "OK $s: the open workout's curl card is on screen" >> "$OUT/r791-life.txt"
    elif [ "$s" = reopened ] && grep -q "Resume workout" "$(feel_tree "r791-life-$s")" 2>/dev/null; then
      echo "OK $s: the workout is kept (Workout in progress, Resume workout)" >> "$OUT/r791-life.txt"
    else
      echo "FAIL $s: the curl card is not on screen" >> "$OUT/r791-life.txt"; rc=1
    fi
  done
  adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  uat_flow uatr791c uat-rel-r791-c-after-life.yaml || rc=1
  now=$(adb shell date +%s | tr -d '
')
  adb shell "su 0 date @$((now - 3 * 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  u576_plan 1
  sed 's/^/[r791] /' "$OUT/r791-life.txt" | tee -a "$OUT/timeline.txt"
  [ $rc = 0 ] || { log "PART U791 FAILED (flows uatr791b/c or a life event, r791-life.txt)"; status=1; }
  return $rc
}

# R-942 (owner, 9 Dec 2026): the Home card "Your workouts are not being backed up", its Not now and Sign in
# again, on a lost sign-in made by the 'backupStopped' stand-in. Starts afresh itself (demo). Also runs alone
# with only=u942. Pictures rel-r942-*.png.
part_u942() {
  local rc=0
  mkdir -p "$OUT/feel"
  uat_flow uatr942 uat-rel-r942-backup-stopped.yaml && feel_shot r942-backup-screen || rc=1
  part_u942_life || rc=1
  # R-1054 part B: a phone restored from Android's backup (stored account, no sign-in, no install mark) shows the
  # restore screen "Welcome back" before Home; Use without an account -> Home; next launch Home. Pictures rel-r1054-b-*.
  uat_flow uatr1054b uat-rel-r1054-restore.yaml || rc=1
  # The same restore screens with the phone in dark (G5 pictures in light and dark); the phone's setting is put back.
  local was
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  sleep 4
  uat_flow uatr1054bd uat-rel-r1054-restore-dark.yaml || rc=1
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  return $rc
}

# R-1011 (ledger ON-A, 12 Dec 2026): the Android first screen "Sign in to join <gym>" / "Get stronger every week" with
# Continue with Google (the 'googleSignIn' stand-in answers it: mettleup://qa-google?answer=ok|cancel|error), the
# phone button, the closed and failed lines, the 18+ box, and the offline card (airplane mode on for that one flow).
# Also runs alone with only=u1011. Pictures rel-r1011-*.png.
part_u1011() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow uatr1011a uat-rel-r1011-a-gym.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e SHOT=rel-r1011-a || rc=1
    # (f) life events (G6, 12 Dec 2026) on SignFirst: turned sideways and back, Home and back, killed and opened
    # (uat-rel-r1011-f-life.yaml in stages; pictures rel-r1011-f-*). Portrait-only app: Android is told to ignore
    # that while turned, as part u917's life events.
    local rot1011 life1011=(-e TCODE="$TCODE" -e TGYM="$TGYM" -e SHOT=rel-r1011-f)
    rot1011=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    r1011_turn() {  # $1 = 1 sideways, 0 upright
      if [ "$1" = 1 ]; then
        adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
        adb shell settings put system user_rotation 1 >/dev/null 2>&1
      else
        adb shell settings put system user_rotation 0 >/dev/null 2>&1
        adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
      fi
      sleep 5
    }
    uat_flow uatr1011f1 uat-rel-r1011-f-life.yaml "${life1011[@]}" -e STAGE=open || rc=1
    r1011_turn 1
    uat_flow uatr1011f2 uat-rel-r1011-f-life.yaml "${life1011[@]}" -e STAGE=turned -e TURN=sideways || rc=1
    r1011_turn 0
    uat_flow uatr1011f3 uat-rel-r1011-f-life.yaml "${life1011[@]}" -e STAGE=turned -e TURN=upright || rc=1
    uat_flow uatr1011f4 uat-rel-r1011-f-life.yaml "${life1011[@]}" -e STAGE=home || rc=1
    adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
    adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
    [ -n "$rot1011" ] && adb shell settings put system accelerometer_rotation "$rot1011" >/dev/null 2>&1 || true
  else
    log "u1011: no shop gym, flow a skipped"; rc=1
  fi
  uat_flow uatr1011b uat-rel-r1011-b-cancel.yaml -e SHOT=rel-r1011-b || rc=1
  uat_flow uatr1011c uat-rel-r1011-c-plain.yaml -e SHOT=rel-r1011-c || rc=1
  uat_flow uatr1011e uat-rel-r1011-e-u18.yaml -e SHOT=rel-r1011-e || rc=1
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
  adb shell svc wifi disable >/dev/null 2>&1 || true
  adb shell svc data disable >/dev/null 2>&1 || true
  sleep 3
  uat_flow uatr1011d uat-rel-r1011-d-offline.yaml -e SHOT=rel-r1011-d || rc=1
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
  sleep 5
  [ $rc = 0 ] || log "PART U1011 FAILED (flows uatr1011a-e)"
  return $rc
}

# R-1023 (ledger ON-B, 12 Dec 2026): the Quiet list join on Android once signed in ("Join <gym>", Name and Phone rows,
# one benefits switch, "Join and verify with WhatsApp"), its refusals, the made-up WhatsApp answers found and not on
# the list, and the offline card after sign-in (airplane mode on between flow c's steps). Also runs alone with
# only=u1023. Pictures rel-r1023-*.png.
part_u1023() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow uatr1023a uat-rel-r1023-a-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=found -e SHOT=rel-r1023-a || rc=1
    # R-1278: what the join page saved is still there after the set-up (same phone, before flow b starts afresh).
    uat_flow uatr1278 uat-rel-r1278-choices.yaml || rc=1
    uat_flow uatr1023b uat-rel-r1023-a-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=none -e SHOT=rel-r1023-b || rc=1
    # onboarding-signup-fixes task 5.1 (R-1081 "1a"): the late Google name fills the join screen, its Android heading,
    # "Opening WhatsApp…" first, Back to the Gym tab door, the Gym part shown all at once, the restore screen's phone
    # button. Same shop gym; its own fresh install. Pictures uat-1a-*.png (copied below into uat-release).
    # Its own made-up phone number for each try: the live server allows one number only a few tries a day, and a
    # fixed number shared by every run went red (run 50473860743). F551: 98765001 + 2 digits from the clock = the robots' list (deploy/panel/robotPhones.mjs), which
    # the WhatsApp alarm leaves out: this flow starts a real try on the live server and never sends the message.
    local p1a; p1a=$(printf '98765001%02d' $(( $(date +%s) % 100 )))
    log "uat1a phone number: $p1a"
    uat_flow uat1a uat-1a-signup.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e P1A="$p1a" || rc=1
    { find "$OUT" -path "$OUT/uat-release" -prune -o -name "uat-1a-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "uat-1a-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
    # onboarding-signup-fixes task 5.3: the app killed on the join screen and opened again (its own fresh install).
    uat_flow uat1akill uat-1a-more.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e STAGE=kill || rc=1
    { find "$OUT" -path "$OUT/uat-release" -prune -o -name "uat-1a-2*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "uat-1a-2*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
    uat_flow uatr1023c1 uat-rel-r1023-c-offline.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e STEP=sign -e SHOT=rel-r1023-c || rc=1
    adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
    adb shell svc wifi disable >/dev/null 2>&1 || true
    adb shell svc data disable >/dev/null 2>&1 || true
    sleep 3
    uat_flow uatr1023c2 uat-rel-r1023-c-offline.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e STEP=offline -e SHOT=rel-r1023-c || rc=1
    adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
    adb shell svc wifi enable >/dev/null 2>&1 || true
    adb shell svc data enable >/dev/null 2>&1 || true
    sleep 5
    uat_flow uatr1023c3 uat-rel-r1023-c-offline.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e STEP=back -e SHOT=rel-r1023-c || rc=1
  else
    log "u1023: no shop gym, flows skipped"; rc=1
  fi
  [ $rc = 0 ] || log "PART U1023 FAILED (flows uatr1023a-c3, uatr1278, uat1a, uat1akill)"
  return $rc
}

# R-1131 (join-one-journey, tasks 3.2; design A5): the starts of a join from OUTSIDE the app. (play) Play's answer slow,
# failed for a whole start, or old, each with the app opened from its icon; "Erase and start fresh" keeps the gym; the
# gym's link into an account with a profile and no gym; the welcome closed while WhatsApp is open. (kill) the set-up app
# closed while WhatsApp is open. Each starts from a new phone. Runs alone with only=u1131. Pictures rel-r1131*.png.
part_u1131() {
  local rc=0 ps pk
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    # Their own made-up numbers for each try, as uat1a's (part u1023), from the robots' list too (F551): the live server takes
    # one number a few times a day, and the WhatsApp alarm does not count this list. TF-306: the default and the owner phone
    # run at the same time and the server takes one ask a minute for a number, so each of the four has its own 25 numbers:
    # ps 00-24 (default) or 25-49 (owner), pk 50-74 (default) or 75-99 (owner).
    local own=0; [ "$QA_PROFILE" = owner ] && own=25
    ps=$(printf '98765001%02d' $(( $(date +%s) % 25 + own )))
    pk=$(printf '98765001%02d' $(( $(date +%s) % 25 + own + 50 )))
    log "u1131 phone numbers: $ps $pk"
    uat_flow uatr1131p uat-join-start-play.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e PS="$ps" || rc=1
    uat_flow uatr1131k uat-join-start-killed.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e PK="$pk" || rc=1
  else
    log "u1131: no shop gym, flows skipped"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1131*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1131*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1131: $(find "$OUT/uat-release" -name 'rel-r1131*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1132 (saved-data-safe, D7b): a running workout the phone could not read at the start is kept: the Workout tab's card
# "Your earlier workout is saved", its "Try again", and "Open earlier workout" after a new workout was finished. The QA
# build's 'readFail' stand-in fails the reads (mettleup://qa-draft?reads=fail). Runs alone with only=u1132. Pictures
# rel-r1132*.png.
part_u1132() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  # The reads fail on purpose here, so their '[ForgeErr]' lines are expected in this part only (run 51665857278).
  printf '%s\t%s\n' UATR1132 'QA stand-in: this read of the running workout failed on purpose' >> "$OUT/expected-errors.txt"
  uat_flow uatr1132 uat-saved-workout.yaml || rc=1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1132*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1132*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1132: $(find "$OUT/uat-release" -name 'rel-r1132*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1330 (library-counting-restored, task 5.2): a workout that comes back on a new phone keeps its total: 240 kg, not 480 kg.
# The QA build's 'backupStopped' stand-in switches the link on (mettleup://qa-backup?count=1); a member without demo data.
# Runs alone with only=u1330. Pictures rel-r1330*.png.
part_u1330() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  uat_flow uatr1330 uat-rel-r1330-counting.yaml || rc=1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1330*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1330*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1330: $(find "$OUT/uat-release" -name 'rel-r1330*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1131 (join-one-journey, task 5.1; design B1, B2, B4, B5): a join from the Gym tab with a number on no list: Find my
# gym, the gym's code, "Join <gym>" with no second WhatsApp message, "Your number is not on the list", the Gym tab's
# card; then the same over a remembered gym. Two new phones. The number is made up and no server is asked about it.
# Runs alone with only=u1131g. Pictures rel-r1131g-*.png.
part_u1131g() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow uatr1131g uat-gym-tab-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" || rc=1
  else
    log "u1131g: no shop gym, flow skipped"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1131g*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1131g*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1131G: $(find "$OUT/uat-release" -name 'rel-r1131g*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1157 (leaderboard-kg-you-lift, task 5.1): the leaderboard shows the kg you lift. A new phone joins the run's shop gym from
# the Gym tab, logs Weighted Dip 3 x 8 with 10 kg added, and "Ranking" shows 240 kg under "Kg lifted" and 1 workout under
# "Workouts". The number is made up and no server is asked about it. Runs alone with only=u_boardkg. Pictures
# rel-boardkg-*.png.
part_u_boardkg() {
  local rc=0 QA_ONE_TRY_PART=u_boardkg  # one try (NO_RETRY): maestro() reads it (R-1069)
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow uatboardkg uat-leaderboard-kg.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" || rc=1
  else
    log "u_boardkg: no shop gym, flow skipped"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-boardkg*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-boardkg*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT BOARDKG: $(find "$OUT/uat-release" -name 'rel-boardkg*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1131 (join-one-journey, task 6.7; design D1, D2; F475, F477): a member who waits for her gym's desk: added, still waiting,
# removed, no answer, no internet; also with the app closed and opened from its icon or by the QR; and the check-in poster.
# Two new phones, 9 real joins at the run's shop gym; only the desk's answer is made up. Runs alone with only=u1131c.
# Pictures rel-r1131c-*.png.
part_u1131c() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow uatr1131c uat-join-answer.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" || rc=1
  else
    log "u1131c: no shop gym, flow skipped"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1131c*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1131c*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1131C: $(find "$OUT/uat-release" -name 'rel-r1131c*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1140 (found-member-gets-linked, tasks 3.1 and 3.2; D-69, F348): the gym does not answer the link and a later try links
# her by itself; then, on its own new phone, a second gym's link waits for the terms page. Real joins at the run's own test
# gyms; only the lost answer is made up. Runs alone with only=u1140. Pictures rel-r1140-*.png.
part_u1140() {
  local rc=0 was=$status
  mkdir -p "$OUT/uat-release"
  if qa_gym shop && qa_gym brand; then
    uat_flow uatr1140a uat-r1140-link-late.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" || rc=1
    # uat_flow skips what comes after a red flow. These two need nothing from each other, so one round shows both; the
    # red one is kept in rc and set again below.
    status=0
    uat_flow uatr1140b uat-r1140-terms-first.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e TCODE2="$BCODE" -e TGYM2="$BGYM" || rc=1
    # R-1298 (F370, J1, J3): what comes right after the sign-in, one new phone for each case.
    local s
    for s in back fail other noname pounds; do
      status=0
      uat_flow "uatr1298$s" uat-join-signin-order.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e STEP="$s" || rc=1
    done
    status=$was
  else
    log "u1140: no test gyms, flows skipped"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o \( -name "rel-r1140*.png" -o -name "rel-r1298*.png" \) -print 2>/dev/null; find "$PWD" -maxdepth 1 \( -name "rel-r1140*.png" -o -name "rel-r1298*.png" \) 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1140: $(find "$OUT/uat-release" \( -name 'rel-r1140*.png' -o -name 'rel-r1298*.png' \) | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1134 (verify-tap-answers, tasks 2.2 and 2.8; F580): pictures from the tap on "Join and verify with WhatsApp" until the
# member is back from WhatsApp, then one try whose internet goes off during the wait. One new phone, five calls of one flow
# (STEP). JUDGE=1: right after the tap the button must still be there and answer. Runs alone with only=u580. Pictures rel-r1134-*.png.
part_u580() {
  local rc=0 p1a
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    # Its own made-up number for each try, as uat1a's (part u1023): the live server takes one number a few times a day.
    p1a=$(printf '98765001%02d' $(( ($(date +%s) + 50) % 100 )))
    log "u580 phone number: $p1a"
    if uat_flow uatf580a uat-verify-tap-answers.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e P1A="$p1a" -e JUDGE=1 -e STEP=main \
      && uat_flow uatf580b uat-verify-tap-answers.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e P1A="$p1a" -e JUDGE=1 -e STEP=tap; then
      # At once, no sleep: the app waits only 15 s before it asks the server.
      adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
      adb shell svc wifi disable >/dev/null 2>&1 || true
      adb shell svc data disable >/dev/null 2>&1 || true
      uat_flow uatf580c uat-verify-tap-answers.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e P1A="$p1a" -e JUDGE=1 -e STEP=offline || rc=1
      # Back on, also when the call above failed: the next part needs the internet.
      adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
      adb shell svc wifi enable >/dev/null 2>&1 || true
      adb shell svc data enable >/dev/null 2>&1 || true
      sleep 5
      uat_flow uatf580d uat-verify-tap-answers.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e P1A="$p1a" -e JUDGE=1 -e STEP=online || rc=1
      # F590 (R-1138): the message came from another number.
      uat_flow uatf580e uat-verify-tap-answers.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e P1A="$p1a" -e JUDGE=1 -e STEP=other || rc=1
    else
      rc=1
    fi
  else
    log "u580: no shop gym, flows skipped"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1134*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1134*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT F580: $(find "$OUT/uat-release" -name 'rel-r1134*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1136 (alerts-and-changes-in-time, task 3.1; D15 flow 1): the gym changes a workout plan, a tap on its pop-up shows the
# change at once; a deleted plan comes back only with a tap; a message or an answer read in the app takes its pop-up away.
# A FRESH "QA UAT Gym" (slot N; never FORGE1 / RAMS01) with the member on its list, and a new phone. The number is used by
# no other flow. Runs alone with only=u1136a. Pictures rel-r1136-0*.png.
part_u1136a() {
  local rc=0 setup code
  mkdir -p "$OUT/uat-release"
  setup=$(python3 "$QA_DIR/uat_gym.py" setup N "$(adb shell date +%Y-%m-%d | tr -d '\r')" 30 "Priya Sharma" 9876500136 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u1136a gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  if [ -n "$code" ]; then
    uat_flow uatr1136a uat-r1136-gym-change.yaml -e "CODE=$code" -e "GYM=QA UAT Gym" -e "PHONE=9876500136" || rc=1
  else
    log "PART U1136A FAILED: the test gym could not be made (uat_gym.py setup)"; rc=1
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out N 2>&1 | sed 's/^/[u1136a gym] /' | tee -a "$OUT/timeline.txt"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1136-0*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1136-0*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1136A: $(find "$OUT/uat-release" -name 'rel-r1136-0*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1136 (alerts-and-changes-in-time, task 5.1; D15 flow 2): what the phone allows. Four flows on one phone, in this order:
#   a  a member of a fresh "QA UAT Gym" (slot N; the number is used by no other flow), reminders on, one gym pop-up
#   b  "Messages from your gym" switched off on the phone's own page of that kind: the Reminders page says so; on again
#   c  all alerts off (pm revoke): Settings says "Reminders on, but your phone blocks them"
#   d  "Set removed" waits for the finger, Undo brings the set back
# No adb command switches ONE kind of alert off (`cmd notification` has none), so the phone's page is opened here and the
# flow taps its switch. Whatever happens, the permission is given back; a red b also clears the app's data, which makes
# every kind new again. Runs alone with only=u1136b. Pictures rel-r1136-b*.png.
part_u1136b() {
  local QA_ONE_TRY_PART=u1136b rc=0 bred=0 setup code opened
  mkdir -p "$OUT/uat-release"
  setup=$(python3 "$QA_DIR/uat_gym.py" setup N "$(adb shell date +%Y-%m-%d | tr -d '\r')" 30 "Priya Sharma" 9876500138 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u1136b gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  if [ -z "$code" ]; then
    log "PART U1136B FAILED: the test gym could not be made (uat_gym.py setup)"; rc=1
  elif ! uat_flow uatr1136ba uat-r1136-alerts-a.yaml -e "CODE=$code" -e "PHONE=9876500138"; then
    rc=1
  else
    adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
    opened=$(adb shell am start -W -a android.settings.CHANNEL_NOTIFICATION_SETTINGS --es android.provider.extra.APP_PACKAGE "$PKG" --es android.provider.extra.CHANNEL_ID gym-messages 2>&1 | tr -d '\r')
    log "u1136b: the phone's page of gym-messages: $(echo "$opened" | tr '\n' ' ' | cut -c1-240)"
    uat_flow uatr1136bb uat-r1136-alerts-b.yaml || { rc=1; bred=1; }
    adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
    if [ "$rc" = 0 ]; then
      adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/u1136b-revoke.txt" 2>&1 || true
      sleep 2
      if [ "$(uat_notif)" = "false" ]; then
        uat_flow uatr1136bc uat-r1136-alerts-c.yaml || rc=1
      else
        log "PART U1136B FAILED: the notification permission could not be taken away ($(tr -d '\r' < "$OUT/u1136b-revoke.txt"))"; rc=1
      fi
      adb shell pm clear-permission-flags "$PKG" android.permission.POST_NOTIFICATIONS user-set user-fixed >/dev/null 2>&1 || true
      adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/u1136b-grant.txt" 2>&1 || true
      [ "$(uat_notif)" = "true" ] || { log "PART U1136B FAILED: the notification permission could not be given back ($(tr -d '\r' < "$OUT/u1136b-grant.txt"))"; rc=1; }
    fi
    uat_flow uatr1136bd uat-r1136-alerts-d.yaml || rc=1
    [ "$bred" = 0 ] || { adb shell pm clear "$PKG" >/dev/null 2>&1 || true; log "u1136b: flow b was red, so the app's data is cleared (the kind of alert may still be off)"; }
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out N 2>&1 | sed 's/^/[u1136b gym] /' | tee -a "$OUT/timeline.txt"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1136-b*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1136-b*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1136B: $(find "$OUT/uat-release" -name 'rel-r1136-b*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1145 (words-match-what-happened, tasks 4.2 and 4.3): the lines that must match what happened, read on one new phone, then
# a message to the gym with no internet and once more with it. One flow file, three calls (STEP); airplane mode is switched
# between them. A FRESH "QA UAT Gym" (slot N; the number is used by no other flow). Runs alone with only=u1145w.
# Pictures rel-r1145-*.png.
part_u1145w() {
  local rc=0 setup code
  mkdir -p "$OUT/uat-release"
  setup=$(python3 "$QA_DIR/uat_gym.py" setup N "$(adb shell date +%Y-%m-%d | tr -d '\r')" 30 "Priya Sharma" 9876500139 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u1145w gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  if [ -z "$code" ]; then
    log "PART U1145W FAILED: the test gym could not be made (uat_gym.py setup)"; rc=1
  elif ! uat_flow uatr1145w uat-r1145-words.yaml -e "CODE=$code" -e "PHONE=9876500139" -e STEP=main; then
    rc=1
  else
    adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
    adb shell svc wifi disable >/dev/null 2>&1 || true
    adb shell svc data disable >/dev/null 2>&1 || true
    sleep 3
    uat_flow uatr1145woff uat-r1145-words.yaml -e "CODE=$code" -e "PHONE=9876500139" -e STEP=offline || rc=1
    # Back on, also when the call above failed: the next part needs the internet.
    adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
    adb shell svc wifi enable >/dev/null 2>&1 || true
    adb shell svc data enable >/dev/null 2>&1 || true
    sleep 5
    [ "$rc" != 0 ] || uat_flow uatr1145won uat-r1145-words.yaml -e "CODE=$code" -e "PHONE=9876500139" -e STEP=online || rc=1
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out N 2>&1 | sed 's/^/[u1145w gym] /' | tee -a "$OUT/timeline.txt"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1145-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1145-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1145: $(find "$OUT/uat-release" -name 'rel-r1145-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-942 G6 life events (9 Dec 2026) on the Home card "Your workouts are not being backed up": the sign-in marked
# lost again, then the Workout tab turned sideways and back, sent Home and brought back, the screen off and on, and
# the app closed fully and opened again. The card must still be on screen after each one (its title in the screen
# tree). Pictures qa-out/feel/r942-life-<event>.png; checks in r942-life.txt. Ends with the sign-in cleared.
part_u942_life() {
  local rc=0 rot s want="Your workouts are not being backed up"
  : > "$OUT/r942-life.txt"
  rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://qa-backup?lost=1" com.mettleup.app >/dev/null 2>&1 || true
  sleep 4
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://workout" com.mettleup.app >/dev/null 2>&1 || true
  sleep 6; feel_shot r942-life-open
  adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot r942-life-sideways
  adb shell settings put system user_rotation 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  sleep 5; feel_shot r942-life-upright
  adb shell input keyevent 3 >/dev/null 2>&1; sleep 5
  adb shell monkey -p com.mettleup.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 6; feel_shot r942-life-home-back
  adb shell input keyevent 26 >/dev/null 2>&1; sleep 4
  adb shell input keyevent 224 >/dev/null 2>&1; sleep 1
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || adb shell input keyevent 82 >/dev/null 2>&1 || true
  sleep 5; feel_shot r942-life-screen-on
  adb shell am force-stop com.mettleup.app >/dev/null 2>&1; sleep 2
  adb shell monkey -p com.mettleup.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 12; feel_shot r942-life-reopened
  for s in open sideways upright home-back screen-on reopened; do
    if grep -q "$want" "$(feel_tree "r942-life-$s")" 2>/dev/null; then
      echo "OK $s: the backup card is on screen" >> "$OUT/r942-life.txt"
    else
      echo "FAIL $s: the backup card is not on screen" >> "$OUT/r942-life.txt"; rc=1
    fi
  done
  adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
  adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://qa-backup?lost=0" com.mettleup.app >/dev/null 2>&1 || true
  sleep 4
  sed 's/^/[r942] /' "$OUT/r942-life.txt" | tee -a "$OUT/timeline.txt"
  [ $rc = 0 ] || { log "PART U942 FAILED: the backup card did not stay through a life event (r942-life.txt)"; status=1; }
  return $rc
}

part_u632() {
  local rc=0 was
  printf '%s\t%s\n' UATR632 'QA stand-in: .* failed on purpose|erase step "progress-photos" failed|pop-up address not dropped' >> "$OUT/expected-errors.txt"
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  adb shell cmd uimode night no >/dev/null 2>&1 || true
  mkdir -p "$OUT/feel" "$OUT/feel-r632"
  uat_flow uatr632 uat-rel-r632-erase.yaml && feel_shot r632-reopened-welcome || rc=1
  # The deliberate progress-photo error is excused only in this part's own log (qa_report.py); clear the
  # phone log so the run's final logcat does not list it again as a new error (runs 46266595592, 46266617145).
  adb logcat -c 2>/dev/null || true
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  cp "$OUT"/feel/r632-* "$OUT/feel-r632/" 2>/dev/null || true
  python3 "$QA_DIR/feel_facts.py" facts "$OUT/feel-r632" > "$OUT/feel-r632/screen-facts.md" 2>> "$OUT/feel-r632/facts.err" || true
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r632-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r632-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-704 (approval item 16, "Erase and start over: later fixes", 30 Nov 2026). Three flows from a fresh install with
# the demo: uat-rel-r704-later-fixes (P6 the whole round button on Workout, Profile, Routines and Add measures, a tap
# opens the sheet; P5 Light or dark words), uat-rel-r704-b-erase (P3 the plain "Remove demo data" link and its
# question; P1 the "Everything erased." bar on the intro, Home and back, gone by itself) and uat-rel-r704-c-welcome
# (P4 the welcome words). Between them the shell reads screen trees (qa/r704_checks.py): the three look choices on
# one row before and after the phone turns sideways, the whole round button 16 dp from the right edge, and the bar
# gone and staying gone after a turn. Also runs alone with only=u704 (profile owner).
# Pictures rel-704-*.png (qa-out/uat-release/), trees in qa-out/feel/r704-*.
part_u704() {
  local rc=0 dpi rot t
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  [ -n "$dpi" ] || dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Physical density: //p')
  rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  if uat_flow uatr704a uat-rel-r704-later-fixes.yaml; then
    feel_shot r704-look
    # Life event: Light or dark turned sideways (forced: the app asks for upright) and back.
    adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r704-look-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
    sleep 5; feel_shot r704-look-after
    u704_font=$(adb shell settings get system font_scale 2>/dev/null | tr -d '\r'); case "$u704_font" in ''|null) u704_font=1.0 ;; esac
    python3 "$QA_DIR/r704_checks.py" row "$u704_font" "$(feel_tree r704-look)" "$(feel_tree r704-look-after)" > "$OUT/u704-checks.txt" 2>&1 || rc=1
    python3 "$QA_DIR/r704_checks.py" bubble "${dpi:-unread}" "$(feel_tree r704-look)" "$(feel_tree r704-look-after)" >> "$OUT/u704-checks.txt" 2>&1 || rc=1
    # G5 code review 5: on a screen with a main button pinned at the bottom (New exercise: "Type a name" until
    # a name is typed) the round button lies clear of that button.
    adb shell am start -W -a android.intent.action.VIEW -d "mettleup://library/new" com.mettleup.app >/dev/null 2>&1 || true
    sleep 5; feel_shot r704-pinned
    python3 "$QA_DIR/r704_checks.py" clear "$(feel_tree r704-pinned)" "Type a name|Save exercise" >> "$OUT/u704-checks.txt" 2>&1 || rc=1
    adb shell input keyevent 4 >/dev/null 2>&1 || true; sleep 2
    # Phone run 46349278259: the button is placed in the space it really draws in (it sat 72 dp too high). On
    # the Workout tab, with the demo loaded, it must stay clear of the tab bar and the demo strip.
    adb shell am start -W -a android.intent.action.VIEW -d "mettleup://workout" com.mettleup.app >/dev/null 2>&1 || true
    sleep 5; feel_shot r704-tab
    python3 "$QA_DIR/r704_checks.py" bubble "${dpi:-unread}" "$(feel_tree r704-tab)" >> "$OUT/u704-checks.txt" 2>&1 || rc=1
    python3 "$QA_DIR/r704_checks.py" clear "$(feel_tree r704-tab)" "Workout|Gym|Profile|Demo data|Remove" >> "$OUT/u704-checks.txt" 2>&1 || rc=1
  else
    rc=1
  fi
  if [ "$rc" = 0 ] && uat_flow uatr704b uat-rel-r704-b-erase.yaml; then
    feel_shot r704-intro
    # Life event: the first screen turned sideways after the bar has gone; it must not come back.
    adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r704-intro-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
    sleep 5; feel_shot r704-intro-after
    python3 "$QA_DIR/r704_checks.py" nobar "$(feel_tree r704-intro)" "$(feel_tree r704-intro-sideways)" \
      "$(feel_tree r704-intro-after)" >> "$OUT/u704-checks.txt" 2>&1 || rc=1
    uat_flow uatr704c uat-rel-r704-c-welcome.yaml || rc=1
  else
    rc=1
  fi
  adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
  adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  sed 's/^/[u704] /' "$OUT/u704-checks.txt" 2>/dev/null | tee -a "$OUT/timeline.txt"
  for t in look look-sideways look-after pinned tab intro intro-sideways intro-after; do
    cp "$OUT/feel/r704-$t.png" "$OUT/uat-release/rel-704-shell-$t.png" 2>/dev/null || true
  done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-704-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-704-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || { status=1; log "PART U704 FAILED (part-uatr704*.log, u704-checks.txt)"; }
  return $rc
}
# R-634 slice 1 (No Gaps card, 29 Nov 2026): a read that fails shows "Couldn't load ..." with Try again, never an
# empty or blank page. The QA build's 'readFail' stand-in (mettleup://qa-fail?at=<place>, lib/qaFault.ts) fails one
# named read on purpose. Flows a-f: Calendar day sheet, Your profile (and Home + back while it failed), the details
# card under it, Body's photos, and Add measures refusing a save it cannot check, each with its Try again working.
# Each failure state is photographed with its screen tree (feel_shot) for the screen-facts report
# (qa-out/feel-r634/screen-facts.md). The '[ForgeErr] ... QA stand-in ... failed on purpose' lines these flows make
# are expected in their own parts only. Starts afresh itself (demo). Also runs alone with only=u634.
# Pictures rel-r634-*.png.
# R-691 G5: flow d also fails the mobile number's read (G5 4) and checks one photos hiccup stays hidden; after
# it the phone log must hold no '[ForgeErr] body/photos-read' line (G5 2: a quiet retry that worked is never
# reported; its '[ForgeRetry]' lines go to r634-d-retry-log.txt). Flow d2 is every photo try failing. Flow g
# (G5 14) is a member WITH a progress photo (the two SAMPLE gallery pictures are pushed first): Body and the
# Progress photos page with every read failing, and Try again bringing the photo back.
part_u634() {
  local rc=0 p n
  for p in UATR634A UATR634B UATR634C UATR634D UATR634D2 UATR634E UATR634F UATR634G; do
    printf '%s\t%s\n' "$p" 'QA stand-in: .* failed on purpose' >> "$OUT/expected-errors.txt"
  done
  mkdir -p "$OUT/feel" "$OUT/feel-r634"
  uat_flow uatr634a uat-rel-r634-a-calendar.yaml && feel_shot r634-a-calendar-day-failed || rc=1
  [ "$rc" = 0 ] && { uat_flow uatr634b uat-rel-r634-b-profile.yaml && feel_shot r634-b-profile-failed || rc=1; }
  [ "$rc" = 0 ] && { uat_flow uatr634c uat-rel-r634-c-details.yaml && feel_shot r634-c-details-failed || rc=1; }
  if [ "$rc" = 0 ]; then
    adb logcat -c 2>/dev/null || true
    if uat_flow uatr634d uat-rel-r634-d-photos.yaml; then
      adb logcat -d 2>/dev/null | tr -d '\r' | grep -E '\[Forge(Retry|Err)\] (body|profile)/(photos|phone)-read' > "$OUT/r634-d-retry-log.txt" || true
      n=$(grep -c '\[ForgeErr\] body/photos-read' "$OUT/r634-d-retry-log.txt" 2>/dev/null) || n=0
      log "U634 photos hiccup: $(grep -c '\[ForgeRetry\] body/photos-read' "$OUT/r634-d-retry-log.txt" 2>/dev/null) quiet retry line(s), $n report line(s)"
      if [ "$n" != 0 ]; then
        rc=1
        log "PART UATR634D FAILED: one photos hiccup was reported ([ForgeErr] body/photos-read; r634-d-retry-log.txt)"
      fi
    else
      rc=1
    fi
  fi
  [ "$rc" = 0 ] && { uat_flow uatr634d2 uat-rel-r634-d2-photos-failed.yaml && feel_shot r634-d-photos-failed || rc=1; }
  [ "$rc" = 0 ] && { uat_flow uatr634e uat-rel-r634-e-save.yaml && feel_shot r634-e-save-refused || rc=1; }
  [ "$rc" = 0 ] && { uat_flow uatr634f uat-rel-r634-f-saved.yaml && feel_shot r634-f-saved || rc=1; }
  if [ "$rc" = 0 ]; then
    push_fixture "$QA_DIR/fixtures/sample-progress-1.png" /sdcard/Pictures/forgeai-sample-1.png
    push_fixture "$QA_DIR/fixtures/sample-progress-2.png" /sdcard/Pictures/forgeai-sample-2.png
    adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
    log "media store: $(wait_media forgeai-sample 2 20 images/media) sample pictures (U634 flow g)"
    uat_flow uatr634g uat-rel-r634-g-photos-kept.yaml && feel_shot r634-g-photos-kept || rc=1
  fi
  # The deliberate errors are excused only in each part's own log (qa_report.py); clear the phone log so the
  # run's final logcat does not list the last part's ones again as new errors (R-691, run 46312356383).
  adb logcat -c 2>/dev/null || true
  cp "$OUT"/feel/r634-* "$OUT/feel-r634/" 2>/dev/null || true
  python3 "$QA_DIR/feel_facts.py" facts "$OUT/feel-r634" > "$OUT/feel-r634/screen-facts.md" 2>> "$OUT/feel-r634/facts.err" || true
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r634-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r634-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-637 (owner, 28 Nov 2026, approved design v5): the row under an exercise's name in a live workout,
# "Previous: <day> · <workout>" on the left and the rest button ("Rest 2:00") on the right; the rest button opens
# the rest picker; the ••• menu has no "Body part" line (G5) and no "Rest timer" row. Starts afresh itself (demo).
# Also runs alone with only=u637 (his phone: profile owner). Pictures rel-637-*.png.
# Round 3 (C5, 30 Nov 2026): the card flow ends on a superset; its screen tree (feel/r637-targets) is measured by
# qa/r637_targets.py: the name link, the "Superset A" chip and the rest button must each be 48 dp or more both
# ways on the real screen (r637-targets.txt). Then the routine flow (uat-rel-r637-routine-row) starts afresh.
# Round 4 (30 Nov 2026): a view the list's lower edge slices (above "Finish workout") is skipped by r637_targets.py.
# Item 19d: uat-rel-r637-keyboard opens the custom rest entry and stops the moment it opens, keyboard up, nothing
# typed (where the old sheet cut the button); its screen and tree (feel/r637-keyboard) and the keyboard's state
# (r637-keyboard-ime.txt) go to qa/r637_keyboard.py: the pinned "Use" button must be whole, 48 dp tall and above
# the keyboard (r637-keyboard.txt). Then uat-rel-r637-keyboard-use types 2:45, taps it as it stands and sees
# "Rest 2:45 saved".
part_u637() {
  local rc=0 dpi
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  [ -n "$dpi" ] || dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Physical density: //p')
  if uat_flow uatr637 uat-rel-r637-card-row.yaml; then
    feel_shot r637-targets
    python3 "$QA_DIR/r637_targets.py" "$dpi" "$(feel_tree r637-targets)" > "$OUT/r637-targets.txt" 2>&1 \
      || { rc=1; log "PART UATR637 FAILED: a card tap target is under 48 dp (r637-targets.txt)"; }
  else
    rc=1
  fi
  uat_flow uatr637b uat-rel-r637-routine-row.yaml || rc=1
  # R-700 (C-83): the routine editor's rest picker marks the exercise's own rest "Usual" (pictures rel-700-*.png).
  if uat_flow uatr700 uat-rel-r700-routine-rest.yaml; then
    # R-700 G6 (3 Dec 2026): with "Rest in this routine" open on Leg Extension (2:30 marked "Usual"): turned
    # sideways and back, Home 10 s and back, the screen off 20 s and on (pictures feel/r700-l*); flow b checks the
    # sheet, picks 2:00, and starts the routine: its workout rests Leg Extension 2:00. Pictures rel-700-l*/-n*.png.
    if uat_flow uatr700la uat-rel-r700-life-a.yaml; then
      local rot
      rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
      adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
      adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
      adb shell settings put system user_rotation 1; sleep 5; feel_shot r700-l1-sideways
      adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
      sleep 5; feel_shot r700-l1-upright
      adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
      adb shell input keyevent KEYCODE_HOME; sleep 10
      adb exec-out screencap -p > "$OUT/feel/r700-l2-home.png" 2>/dev/null
      adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
      sleep 3; feel_shot r700-l2-back
      adb shell input keyevent KEYCODE_SLEEP; sleep 20
      gate_wake; sleep 3; feel_shot r700-l3-wake
      for f in l1-sideways l1-upright l2-home l2-back l3-wake; do cp "$OUT/feel/r700-$f.png" "$OUT/uat-release/rel-700-feel-$f.png" 2>/dev/null || true; done
      uat_flow uatr700lb uat-rel-r700-life-b.yaml || rc=1
    else
      rc=1
    fi
  else
    rc=1
  fi
  # Round 4 (19d): the custom entry with the keyboard up, measured, then its button tapped as it stands, at the
  # run's own font (R-1050: no longer forced to the largest text; owner hard rule 13 Dec 2026).
  if uat_flow uatr637k uat-rel-r637-keyboard.yaml; then
    feel_shot r637-keyboard
    { adb shell dumpsys input_method; adb shell dumpsys window InputMethod; } 2>/dev/null | tr -d '\r' > "$OUT/r637-keyboard-ime.txt"
    python3 "$QA_DIR/r637_keyboard.py" "$dpi" "$(feel_tree r637-keyboard)" "$OUT/r637-keyboard-ime.txt" > "$OUT/r637-keyboard.txt" 2>&1 \
      || { rc=1; log "PART UATR637K FAILED: the Use button is not whole above the keyboard (r637-keyboard.txt)"; }
    uat_flow uatr637k2 uat-rel-r637-keyboard-use.yaml || rc=1
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o \( -name "rel-637-*.png" -o -name "rel-700-*.png" \) -print 2>/dev/null; find "$PWD" -maxdepth 1 \( -name "rel-637-*.png" -o -name "rel-700-*.png" \) 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-709 (30 Nov 2026): every number box keeps each key typed slowly: one key, a pause (~1.5 s, sub-r709-pause),
# the next, the box read after the last. Before, Android's select-on-focus selected the first key again at the
# box's next layout and the second key replaced it (3, then 7, saved 7). Flows: a set's weight and reps (a), a
# treadmill's speed and incline (b), the plate calculator's Target and the 1-rep max boxes (c), logging a past
# workout and its editor's start time and minutes (d), the welcome's gym code (e). The set rows once at the run's
# own font (pictures renamed rel-709-own-*), then life events between two keys at that font (life-a, life-b:
# Home and back, turned sideways and back, screen off and on; 64.5 typed one key at a time), then the other four
# at the same font (R-1050: the largest-text round is gone). Also runs alone with only=u709. Pictures rel-709-*.png.
part_u709() {
  local rc=0 f
  mkdir -p "$OUT/uat-release"
  uat_flow uatr709n uat-rel-r709-set-row.yaml || rc=1
  # Maestro may save the pictures under the part's output folder or the working folder: rename them in both
  # (run 46371756988 kept only one set when two rounds shared the names).
  { find "$PWD" -maxdepth 1 -name 'rel-709-a*.png'; find "$OUT/part-uatr709n" -name 'rel-709-a*.png'; } 2>/dev/null | while read -r f; do
    mv "$f" "$(dirname "$f")/rel-709-own-$(basename "$f" | sed 's/^rel-709-//')"
  done
  # G6 life events between two keys (run font): flow a types 6, goes Home 10 s and back, types 4 (64); here the
  # phone turns sideways and back, then the screen goes off 20 s and on; flow b types . and 5 (64.5).
  if uat_flow uatr709la uat-rel-r709-life-a.yaml; then
    mkdir -p "$OUT/feel"
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r709-l-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r709-l-upright
    adb shell input keyevent KEYCODE_SLEEP; sleep 20
    gate_wake; sleep 3; feel_shot r709-l-wake
    adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
    for f in sideways upright wake; do cp "$OUT/feel/r709-l-$f.png" "$OUT/uat-release/rel-709-l-$f.png" 2>/dev/null || true; done
    uat_flow uatr709lb uat-rel-r709-life-b.yaml || rc=1
  else
    rc=1
  fi
  uat_flow uatr709b uat-rel-r709-machine.yaml || rc=1
  uat_flow uatr709c uat-rel-r709-plates.yaml || rc=1
  uat_flow uatr709d uat-rel-r709-past.yaml || rc=1
  uat_flow uatr709e uat-rel-r709-gym-code.yaml || rc=1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-709-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-709-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-690 (F284, the owner's gym note, 28 Nov 2026): after he came back from an app held sideways, the KG and
# REPS boxes were thin strips ("20" as 2 over 0). Flow uat-rel-r690-boxes sets the scene (demo, an empty
# workout + Leg Extension, 20 kg x 12 typed); then three turns, each photographed with its screen tree:
# T1 the screen held sideways whatever the app asks (wm set-fix-to-user-rotation) and upright again,
# T2 a landscape-shaped screen (wm size 2400x1080) and back, T3 back from Settings held sideways, then
# upright. qa/r690_boxes.py fails the part when a KG / REPS box changes width or height in ANY of the 7 trees
# (the ones during the turns too) or is under 44 dp wide.
# Also runs alone with only=u690 (his phone: profile owner). Pictures
# feel/r690-*.png (+ tree) and uat-release/rel-690-*.png. The turn commands are written out here: the
# feel part's feel_rotate is read only after the gate parts have run.
part_u690() {
  local rc=0 wsize dpi t
  uat_flow uatr690 uat-rel-r690-boxes.yaml || { status=1; return 1; }
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  wsize=$(adb shell wm size | tr -d '\r' | sed -n 's/^Override size: //p')
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  [ -n "$dpi" ] || dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Physical density: //p')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  feel_shot r690-before
  # T1: the screen turned sideways and held there, then upright again.
  adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot r690-t1-sideways
  adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
  sleep 5; feel_shot r690-t1-after
  # T2: a landscape-shaped screen and back.
  adb shell wm size 2400x1080 >/dev/null 2>&1; sleep 5; feel_shot r690-t2-landscape
  if [ -n "$wsize" ]; then adb shell wm size "$wsize" >/dev/null 2>&1; else adb shell wm size reset >/dev/null 2>&1; fi
  sleep 5; feel_shot r690-t2-after
  # T3: Settings held sideways, back to the workout while the screen is still sideways, then upright.
  adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 2
  adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 3
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 5; feel_shot r690-t3-back-sideways
  adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
  sleep 5; feel_shot r690-t3-after
  for t in r690-t1-sideways r690-t2-landscape r690-t3-back-sideways; do
    log "U690: $t picture $(python3 "$QA_DIR/feel_facts.py" size "$OUT/feel/$t.png" 2>/dev/null | tr '\n' ' ')"
  done
  # Every tree, the ones taken during the turns too: the broken build changed only in t2-landscape.
  python3 "$QA_DIR/r690_boxes.py" "${dpi:-unread}" "$(feel_tree r690-before)" "$(feel_tree r690-t1-sideways)" \
    "$(feel_tree r690-t1-after)" "$(feel_tree r690-t2-landscape)" "$(feel_tree r690-t2-after)" \
    "$(feel_tree r690-t3-back-sideways)" "$(feel_tree r690-t3-after)" > "$OUT/u690-boxes.txt" 2>&1 || rc=1
  sed 's/^/[u690] /' "$OUT/u690-boxes.txt" | tee -a "$OUT/timeline.txt"
  for t in before t1-sideways t1-after t2-landscape t2-after t3-back-sideways t3-after; do
    cp "$OUT/feel/r690-$t.png" "$OUT/uat-release/rel-690-$t.png" 2>/dev/null || true
  done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-690-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-690-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || { status=1; log "PART U690 FAILED (u690-boxes.txt: a KG / REPS box changed size during or after a turn)"; }
  return $rc
}
# R-705 (approval item 19, 30 Nov 2026): the workout screen in a narrow window and at large text. Also runs alone
# with only=u705 (profile owner). The flow sets the scene and checks 19b (no total
# line before the first tick) and 19c (the caption goes once the line shows). Then the shell forces the screen
# sideways (Android's big-screen mode turns an app that asks for upright: a 252 dp window on a 360 dp phone) and
# takes a picture and tree of the workout, the Finish sheet and the exercise picker, then upright again.
# qa/r705_narrow.py fails on a view cut at the window's edge, a KG / REPS box under 40 dp or a wrapped Finish.
# Pictures rel-705-*.png.
part_u705() {
  local rc=0 dpi rot t sw
  uat_flow uatr705 uat-rel-r705-narrow.yaml || { status=1; return 1; }
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  [ -n "$dpi" ] || dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Physical density: //p')
  rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  feel_shot r705-upright
  # Forced sideways: the app asks for upright, Android turns it anyway.
  command adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  adb shell wm set-letterbox-style --isEducationEnabled false >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 6
  # The moment right after the turn. At a large text size the list may show the card's top with the sets one swipe below
  # (run 46362059347: nothing pulled the ticked row into view once its box lost the cursor). A member swipes the
  # list to the sets, so the check does too (inside the list, up to 3 swipes), then measures the boxes.
  feel_shot r705-side-turned
  t=r705-side-turned
  for _ in 1 2 3; do
    python3 "$QA_DIR/r705_narrow.py" --box-in-view "${dpi:-0}" "$(feel_tree $t)" && break
    sw=$(python3 "$QA_DIR/r705_narrow.py" --list-swipe "${dpi:-0}" "$(feel_tree $t)") || break
    adb shell input swipe $sw 800; sleep 2
    t=r705-side-probe; feel_shot $t
  done
  feel_shot r705-side-workout
  # The Finish sheet. At large text sideways only Finish is pinned and "Keep going" ends the part that scrolls
  # (main chat, 30 Nov: never hide it). A member scrolls the sheet to it, so the check does (up to 3 swipes inside
  # the sheet), measures it whole and clear of the system bar, then TAPS it and proves the sheet closed.
  # Back closes the sheet only when it is still open (else Back would minimise the workout and fail the later steps).
  if uat_flow uatr705b uat-rel-r705-finish.yaml; then
    sleep 1; feel_shot r705-side-finish-open
    t=r705-side-finish-open
    for _ in 1 2 3; do
      python3 "$QA_DIR/r705_narrow.py" --keep-going-in-view "${dpi:-0}" "$(feel_tree $t)" >/dev/null && break
      sw=$(python3 "$QA_DIR/r705_narrow.py" --list-swipe "${dpi:-0}" "$(feel_tree $t)") || break
      adb shell input swipe $sw 800; sleep 2
      t=r705-side-finish-probe; feel_shot $t
    done
    feel_shot r705-side-finish-sheet
    if kg=$(python3 "$QA_DIR/r705_narrow.py" --keep-going-in-view "${dpi:-0}" "$(feel_tree r705-side-finish-sheet)") && [ -n "$kg" ]; then
      adb shell input tap $kg; sleep 2; feel_shot r705-side-finish-closed
      if python3 "$QA_DIR/r705_narrow.py" --keep-going-in-view "${dpi:-0}" "$(feel_tree r705-side-finish-closed)" >/dev/null; then
        log "U705 FAIL: tapping Keep going left the Finish sheet open"; rc=1; adb shell input keyevent 4; sleep 2
      else
        log "U705 Keep going: tapped at $kg, the sheet closed"
      fi
    else
      log "U705 FAIL: no whole Keep going button in the Finish sheet"; rc=1; adb shell input keyevent 4; sleep 2
    fi
  else
    rc=1
  fi
  uat_flow uatr705c uat-rel-r705-picker.yaml && { sleep 1; feel_shot r705-side-picker; adb shell input keyevent 4; sleep 2; } || rc=1
  # TF-030 (run 47690488006): back from the picker the list is still at its end (the flow scrolled down to "Add
  # exercise"), so no set row was in the window. A member swipes back up to the sets; so does the check (up to 3).
  feel_shot r705-side-back
  t=r705-side-back
  for _ in 1 2 3; do
    python3 "$QA_DIR/r705_narrow.py" --box-in-view "${dpi:-0}" "$(feel_tree $t)" && break
    sw=$(python3 "$QA_DIR/r705_narrow.py" --list-swipe-back "${dpi:-0}" "$(feel_tree $t)") || break
    adb shell input swipe $sw 800; sleep 2
    t=r705-side-back-probe; feel_shot $t
  done
  feel_shot r705-side-workout-again
  adb shell settings put system user_rotation 0
  adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  sleep 6
  feel_shot r705-upright-again
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  for t in r705-side-turned r705-side-workout r705-side-finish-open r705-side-finish-sheet r705-side-picker; do
    log "U705: $t picture $(python3 "$QA_DIR/feel_facts.py" size "$OUT/feel/$t.png" 2>/dev/null | tr '\n' ' ')"
  done
  python3 "$QA_DIR/r705_narrow.py" "${dpi:-unread}" "$(feel_tree r705-upright)" "$(feel_tree r705-side-turned)" "$(feel_tree r705-side-workout)" \
    "$(feel_tree r705-side-finish-sheet)" "$(feel_tree r705-side-picker)" "$(feel_tree r705-side-workout-again)" \
    "$(feel_tree r705-upright-again)" > "$OUT/u705-narrow.txt" 2>&1 || rc=1
  sed 's/^/[u705] /' "$OUT/u705-narrow.txt" | tee -a "$OUT/timeline.txt"
  for t in upright side-turned side-workout side-finish-open side-finish-sheet side-finish-closed side-picker side-workout-again upright-again; do
    cp "$OUT/feel/r705-$t.png" "$OUT/uat-release/rel-705-$t.png" 2>/dev/null || true
  done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-705-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-705-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || { status=1; log "PART U705 FAILED (u705-narrow.txt: cut, squashed or wrapped in a narrow window, or a step's flow failed)"; }
  return $rc
}
# R-725 (F283 + A-64, 30 Nov 2026): drag in a LONG live workout. Also runs alone with only=u725 (profile owner:
# 360 dp, text 1.3, where A-64 was seen). uat-rel-r725-long.yaml opens an empty workout with 12 exercises (the
# list ends scrolled to the last). Then a real finger (adb motionevent), as a member's:
#   A (F283, up): hold the lowest name row, drag to the top edge and keep holding: the list scrolls by itself;
#     let go: that exercise is FIRST.
#   B (F283, down): hold the top name row, drag to the bottom edge and keep holding; let go: it is LAST.
#   C (A-64): hold the name row nearest the middle, read the folded list while it is held, move exactly onto the
#     middle of the row above it and let go: it lands exactly one place up (where it was shown).
#   D (life event): hold a row, move it, press Home mid-drag, let go, come back: the cards are whole again and no
#     exercise is lost.
# After each, the whole order is read top to bottom (qa/r725_drag.py order): all 12 still there.
# Pictures rel-725-*.png (00 from the flow; 02-04 and 07 are taken while the finger is down).
part_u725() {
  local rc=0 w h ytop ybot row name x y k ord first last above aname ax ay
  uat_flow uatr725 uat-rel-r725-long.yaml || { status=1; return 1; }
  mkdir -p "$OUT/feel" "$OUT/uat-release" "$OUT/u725"
  read -r w h <<< "$(adb shell wm size | tr -d '\r' | sed -n 's/^.*size: \([0-9]*\)x\([0-9]*\)$/\1 \2/p' | tail -1)"
  [ -n "$h" ] || { w=1080; h=2400; }
  # Past the list's top edge (over the clock) and past its bottom edge (over the Finish bar): fastest scroll.
  ytop=$(( h * 8 / 100 )); ybot=$(( h * 92 / 100 ))
  log "U725 screen ${w}x${h}; top edge drag to $ytop, bottom edge drag to $ybot"
  u725_cap() { adb exec-out screencap -p > "$OUT/feel/r725-$1.png" 2>/dev/null || true; }
  u725_tree() {  # $1 = name -> prints the tree file (uiautomator, or Maestro's tree when the ticking clock stops it)
    local t f="$OUT/u725/$1"
    for t in 1 2 3; do
      adb shell rm -f /sdcard/u725.xml >/dev/null 2>&1
      if adb shell uiautomator dump /sdcard/u725.xml >/dev/null 2>&1 \
        && adb pull /sdcard/u725.xml "$f.xml" >/dev/null 2>&1 && [ -s "$f.xml" ]; then echo "$f.xml"; return 0; fi
      sleep 1
    done
    timeout 60 maestro hierarchy > "$f.json" 2>/dev/null || true
    echo "$f.json"
  }
  # 25 flings: from the bottom of 12 whole cards (after B) 10 were not enough to reach the top (run 46456857770).
  u725_top() { for k in $(seq 1 25); do adb shell input swipe 90 $(( h * 30 / 100 )) 90 $(( h * 80 / 100 )) 150 >/dev/null 2>&1; done; sleep 1.5; }
  # The whole order: from the top, read, scroll down about half a screen (slowly, from the left edge: the set
  # boxes swallow a drag that starts on them), read again, until the bottom (a swipe moved nothing: the top and
  # bottom name rows sit at the same places). R-932 (owner run 47705509835 U725; logged under TF-033): at 360 dp / text 1.3 the 12 full cards are ~6
  # screens tall; a third of a screen per read (~640 px moved) and 20 reads ended at Air Squat, so the 12th
  # name was never read and A-D all said "11 exercises read". The list's window is ~2000 px, so a ~1300 px move
  # still overlaps by more than a name row, and up to 36 reads reach the end.
  u725_order() {  # $1 = tag -> prints "name|name|..."
    local trees="" t prev="" cur
    u725_top
    for k in $(seq 0 35); do
      t=$(u725_tree "$1-read$k")
      trees="$trees $t"
      cur="$(python3 "$QA_DIR/r725_drag.py" first "$t") / $(python3 "$QA_DIR/r725_drag.py" last "$t")"
      [ "$cur" = "$prev" ] && break
      prev=$cur
      adb shell input swipe 90 $(( h * 80 / 100 )) 90 $(( h * 25 / 100 )) 1400 >/dev/null 2>&1
      sleep 1
    done
    # shellcheck disable=SC2086
    python3 "$QA_DIR/r725_drag.py" order $trees
  }
  u725_count() { echo "$1" | tr '|' '\n' | grep -c .; }
  u725_drag() {  # $1 x, $2 y from, $3 y to: down, hold to lift, move in 10 steps (no let go)
    adb shell input motionevent DOWN "$1" "$2"; sleep 1
    for k in 1 2 3 4 5 6 7 8 9 10; do
      adb shell input motionevent MOVE "$1" $(( $2 + ($3 - $2) * k / 10 )); sleep 0.05
    done
  }

  # A (F283, up).
  feel_shot r725-01-bottom
  row=$(python3 "$QA_DIR/r725_drag.py" last "$(feel_tree r725-01-bottom)")
  if [ "$row" = "missing" ]; then
    log "U725 A FAIL: no name row to hold at the bottom of the long list (r725-01-bottom)"; rc=1
  else
    name=${row%%|*}; read -r x y <<< "${row##*|}"
    log "U725 A: hold $name at $x $y, drag to the top edge and keep holding"
    adb shell input motionevent DOWN "$x" "$y"; sleep 1
    u725_cap 02-held
    for k in 1 2 3 4 5 6 7 8 9 10; do
      adb shell input motionevent MOVE "$x" $(( y + (ytop - y) * k / 10 )); sleep 0.05
    done
    sleep 1; u725_cap 03-scrolling-up
    sleep 5; u725_cap 04-held-at-top
    adb shell input motionevent UP "$x" "$ytop"; sleep 3
    feel_shot r725-05-dropped-top
    ord=$(u725_order a)
    log "U725 A order: $ord"
    first=${ord%%|*}
    if [ "$first" = "$name" ]; then
      log "U725 A OK: $name dragged from the bottom is now first (the list scrolled while it was held)"
    else
      log "U725 A FAIL (F283): $name was dragged from the bottom to the top edge and held, but the first is '$first'"; rc=1
    fi
    [ "$(u725_count "$ord")" = 12 ] || { log "U725 A FAIL: $(u725_count "$ord") exercises read, want 12"; rc=1; }
  fi

  # B (F283, down).
  u725_top
  feel_shot r725-06-top
  row=$(python3 "$QA_DIR/r725_drag.py" first "$(feel_tree r725-06-top)")
  if [ "$row" = "missing" ]; then
    log "U725 B FAIL: no name row to hold at the top of the list (r725-06-top)"; rc=1
  else
    name=${row%%|*}; read -r x y <<< "${row##*|}"
    log "U725 B: hold $name at $x $y, drag to the bottom edge and keep holding"
    u725_drag "$x" "$y" "$ybot"
    sleep 1; u725_cap 07-scrolling-down
    sleep 5
    adb shell input motionevent UP "$x" "$ybot"; sleep 3
    feel_shot r725-08-dropped-bottom
    ord=$(u725_order b)
    log "U725 B order: $ord"
    last=${ord##*|}
    if [ "$last" = "$name" ]; then
      log "U725 B OK: $name dragged from the top is now last"
    else
      log "U725 B FAIL (F283): $name was dragged from the top to the bottom edge and held, but the last is '$last'"; rc=1
    fi
    [ "$(u725_count "$ord")" = 12 ] || { log "U725 B FAIL: $(u725_count "$ord") exercises read, want 12"; rc=1; }
  fi

  # C (A-64): one place up, exactly where it is shown, in a list scrolled to its middle.
  u725_top
  for k in 1 2 3; do adb shell input swipe 90 $(( h * 70 / 100 )) 90 $(( h * 40 / 100 )) 700 >/dev/null 2>&1; sleep 0.5; done
  sleep 1
  feel_shot r725-09-middle
  # The row nearest two thirds down: a held card stays under the finger, and the folded card above it (name, muscle,
  # rest: about a quarter of the screen) must still show its name below the header (run 46456857770 held one too high).
  row=$(python3 "$QA_DIR/r725_drag.py" mid "$(feel_tree r725-09-middle)" "$h" 0.66)
  # Too high (only one name on screen): bring it down to about 60% with one slow drag on the left edge, then pick again.
  if [ "$row" != "missing" ]; then
    read -r _x _y <<< "${row##*|}"
    if [ "$_y" -lt $(( h * 45 / 100 )) ]; then
      adb shell input swipe 90 $(( h * 30 / 100 )) 90 $(( h * 30 / 100 + h * 60 / 100 - _y )) 900 >/dev/null 2>&1; sleep 1.5
      feel_shot r725-09-middle
      row=$(python3 "$QA_DIR/r725_drag.py" mid "$(feel_tree r725-09-middle)" "$h" 0.66)
    fi
  fi
  if [ "$row" = "missing" ]; then
    log "U725 C FAIL: no name row near the middle (r725-09-middle)"; rc=1
  else
    name=${row%%|*}; read -r x y <<< "${row##*|}"
    adb shell input motionevent DOWN "$x" "$y"; sleep 1.5
    feel_shot r725-10-held-middle
    above=$(python3 "$QA_DIR/r725_drag.py" above "$(feel_tree r725-10-held-middle)" "$name")
    if [ "$above" = "missing" ]; then
      adb shell input motionevent UP "$x" "$y"; sleep 2
      log "U725 C FAIL (A-64): while $name was held no row showed above it (r725-10-held-middle)"; rc=1
    else
      aname=${above%%|*}; read -r ax ay <<< "${above##*|}"
      log "U725 C: $name held at $x $y; the row above is $aname at $ay: move onto its middle and let go"
      for k in 1 2 3 4 5 6 7 8 9 10; do
        adb shell input motionevent MOVE "$x" $(( y + (ay - y) * k / 10 )); sleep 0.05
      done
      sleep 0.8
      adb shell input motionevent UP "$x" "$ay"; sleep 3
      feel_shot r725-11-dropped-one-up
      ord=$(u725_order c)
      log "U725 C order: $ord"
      case "|$ord|" in
        *"|$name|$aname|"*) log "U725 C OK: $name landed exactly one place up, above $aname" ;;
        *) log "U725 C FAIL (A-64): $name was let go on $aname's middle (one place up) but the order is '$ord'"; rc=1 ;;
      esac
      [ "$(u725_count "$ord")" = 12 ] || { log "U725 C FAIL: $(u725_count "$ord") exercises read, want 12"; rc=1; }
    fi
  fi

  # D (life event): Home in the middle of a drag.
  feel_shot r725-12-before-home
  row=$(python3 "$QA_DIR/r725_drag.py" mid "$(feel_tree r725-12-before-home)" "$h")
  if [ "$row" != "missing" ]; then
    name=${row%%|*}; read -r x y <<< "${row##*|}"
    u725_drag "$x" "$y" $(( y - 150 ))
    adb shell input keyevent KEYCODE_HOME; sleep 2
    adb shell input motionevent UP "$x" $(( y - 150 )) >/dev/null 2>&1 || true
    sleep 1
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 5
    feel_shot r725-13-back-after-home
    if [ "$(python3 "$QA_DIR/r725_drag.py" full "$(feel_tree r725-13-back-after-home)")" = "full" ]; then
      log "U725 D OK: back after Home mid-drag, the cards are whole again"
    else
      log "U725 D FAIL: back after Home mid-drag, the cards are still folded (or the workout is not on screen)"; rc=1
    fi
    ord=$(u725_order d)
    log "U725 D order: $ord"
    [ "$(u725_count "$ord")" = 12 ] || { log "U725 D FAIL: $(u725_count "$ord") exercises after Home mid-drag, want 12"; rc=1; }
  else
    log "U725 D FAIL: no name row near the middle (r725-12-before-home)"; rc=1
  fi

  for f in "$OUT"/feel/r725-*.png; do
    [ -f "$f" ] && cp "$f" "$OUT/uat-release/rel-${f##*/r}" 2>/dev/null
  done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-725-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-725-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || { status=1; log "PART U725 FAILED (timeline: U725 lines; pictures rel-725-*; trees in u725/)"; }
  return $rc
}
# R-438 (owner, 10 Nov 2026, design 2 "Watch in hand"): the phone's "Your watch app has an update" pop-up, on
# the QA build's made-up watch (a cloud phone has none; mettleup://qa-update?watch=old). From a fresh install
# with the demo. Flow a: an up-to-date watch shows nothing, an older watch out of reach shows nothing (R-596), the pop-up, "Later", back, a restart within 24 hours
# shows nothing. The phone clock then moves 25 hours on; flow b: it asks again, then each answer to "Update on
# watch" (opened, did not start + Try again, not connected) and never in a workout. Flow c: the other look
# (dark mode flipped). Also runs alone with only=u438. Pictures rel-r438-*.png.
part_u438() {
  local rc=0 now was
  gate_flow u438_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr438a uat-rel-r438-a-watch-update.yaml || rc=1
  now=$(adb shell date +%s | tr -d '
')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 90000))" >/dev/null 2>&1 || true
  log "UAT R438 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '
') (25 hours on)"
  uat_flow uatr438b uat-rel-r438-b-watch-update.yaml || rc=1
  now=$(adb shell date +%s | tr -d '
')
  adb shell "su 0 date @$((now - 90000))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT R438: phone clock back to $(adb shell date '+%F %T' | tr -d '
')"
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '
' | sed 's/.*: //')
  if [ "$was" = "yes" ]; then adb shell cmd uimode night no >/dev/null 2>&1 || true; else adb shell cmd uimode night yes >/dev/null 2>&1 || true; fi
  log "UAT R438 c: phone night mode was '$was'; flipped for the other look"
  sleep 4
  uat_flow uatr438c uat-rel-r438-c-look.yaml || rc=1
  # R-723: after "Update on watch" the pop-up finds the updated watch by itself ("Your watch is updated").
  uat_flow uatr723 uat-rel-r723-watch-updated.yaml || rc=1
  # R-440: the status-bar icons over both full-page pop-ups (phone update, watch card), in this look and
  # then, with the phone's dark mode put back, in the other; ForgeBars lines say what the pop-up window
  # had before the app set it. Run after flow c so they never change what flows a-c start from.
  local look1=dark look2=light
  [ "$was" = "yes" ] && { look1=light; look2=dark; }
  adb logcat -c 2>/dev/null || true
  uat_flow uatr440x uat-rel-r440-popup-bars.yaml -e LOOK=$look1 -e BEHIND=1 || rc=1
  adb logcat -d -s ForgeBars:I 2>/dev/null | tr -d '
' | grep ForgeBars | sed "s/^.*ForgeBars[^:]*: /UAT R440 ForgeBars $look1: /" | head -12 | while read -r l; do log "$l"; done
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  sleep 4
  adb logcat -c 2>/dev/null || true
  uat_flow uatr440y uat-rel-r440-popup-bars.yaml -e LOOK=$look2 -e BEHIND=2 || rc=1
  adb logcat -d -s ForgeBars:I 2>/dev/null | tr -d '
' | grep ForgeBars | sed "s/^.*ForgeBars[^:]*: /UAT R440 ForgeBars $look2: /" | head -12 | while read -r l; do log "$l"; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-436 + R-444 (10 Nov 2026): Start empty workout brings back the last empty workout's exercises, the screen
# opening at once and the cards following; "Start blank" removes them. Also runs alone with only=u444.
# Pictures rel-r444-1x-*.png.
part_u444() {
  gate_flow u444_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr444 uat-rel-r444-empty-workout.yaml || { status=1; return 1; }
}
# F438 part A (OpenSpec pick-exercises-by-body-part, tasks 6.1 and 6.5): a new member picks body parts on the
# Workout tab, then exercises on "Pick exercises" (order, untick, chips, search, Back, start, the first-set hint),
# the card after routine workouts (Up next on top, the slim row) and back, the remembered empty workout, create
# from search, an open workout, the female figure; then offline (airplane mode) and the light look with a blue gym.
# From a fresh install with the demo, removed in the flow. Also runs alone with only=uf438a. Pictures rel-f438a-*.png.
part_uf438a() {
  local rc=0 was
  gate_flow uf438a_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatf438a uat-rel-f438a-pick.yaml -e STEP=main || { status=1; return 1; }
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  log "UAT F438A offline: airplane_mode_on=$(adb shell settings get global airplane_mode_on | tr -d '\r')"
  uat_flow uatf438ar uat-rel-f438a-pick.yaml -e STEP=offline || rc=1
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  log "UAT F438A look: phone night mode was '$was'; setting it to light"
  adb shell cmd uimode night no >/dev/null 2>&1 || true
  uat_flow uatf438al uat-rel-f438a-pick.yaml -e STEP=look || rc=1
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1103 lab (run 50469019191, u203): does the phone sign-in 18+ box tick? Its own fresh install; one try. Runs
# alone with only=ulab1bt, on profile owner and profile default. Pictures rel-1b-t*.png (uat-release).
part_ulab1bt() {
  local rc=0 QA_ONE_TRY_PART=ulab1bt  # one try (NO_RETRY)
  mkdir -p "$OUT/uat-release"
  uat_flow ulab1b_tick uat-lab-1b-tick.yaml || rc=1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-1b-t*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-1b-t*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1103 lab try-out round (lab/r1103-proof): change 1b rows 2b + 3a (desk ask "Request sent" with Refresh, Android's
# notification question right after it), 5 (#12 F457: the gym icon pop-up closes once added) and 7c (the exercise list
# before any search). Two fresh installs; one try. Runs alone with only=ulab1b. Pictures rel-1b-*.png (uat-release).
part_ulab1b() {
  local rc=0 QA_ONE_TRY_PART=ulab1b  # one try (NO_RETRY): maestro() reads it (R-1069)
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow ulab1b_desk uat-lab-1b-desk.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" || rc=1
    # Round 2b: phone sign-in straight in after a join link lands on the Workout tab (the join-link family).
    uat_flow ulab1b_phone uat-lab-1b-phone.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" || rc=1
  else
    log "ulab1b: no shop gym"; rc=1
  fi
  if qa_gym brand; then
    uat_flow ulab1b_icon uat-lab-1b-icon.yaml -e BCODE="$BCODE" -e BGYM="$BGYM" || rc=1
    adb shell dumpsys shortcut > "$OUT/uat-release/rel-1b-dumpsys-shortcut.txt" 2>/dev/null || true
    if grep -A1 -E "ShortcutInfo \{id=gym, .*Pin" "$OUT/uat-release/rel-1b-dumpsys-shortcut.txt" | grep -q "packageName=$PKG"; then
      log "ulab1b: Android holds the pinned \"gym\" shortcut"
    else
      log "PART ULAB1B: no pinned \"gym\" shortcut in dumpsys shortcut (uat-release/rel-1b-dumpsys-shortcut.txt)"; rc=1
    fi
  else
    log "ulab1b: no brand gym"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-1b-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-1b-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "ulab1b: $(find "$OUT/uat-release" -name 'rel-1b-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F438 part B (OpenSpec first-workout-to-routine, task 6.1): a first workout becomes a routine. The Finish sheet's
# "Save as routine and finish" and "Just finish", the saved card and Rename, the tab's routine with its line, a
# routine's workout and the same exercises with no choice, then after "Erase all data" the summary's offer, "Not
# now", the not-saved card ("Do it again", "Save as routine") and no guide card; then offline (airplane mode).
# From a fresh install with the demo, removed in the flow. Runs alone with only=uf438b. Pictures rel-f438b-*.png.
part_uf438b() {
  local rc=0
  gate_flow uf438b_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatf438b uat-rel-f438b-routine.yaml -e STEP=main || { status=1; return 1; }
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  log "UAT F438B offline: airplane_mode_on=$(adb shell settings get global airplane_mode_on | tr -d '\r')"
  uat_flow uatf438bo uat-rel-f438b-routine.yaml -e STEP=offline || rc=1
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
  # (h) Basic (day 31) with 4 own routines and (h2) the free month: no save choice, no pop-up.
  uat_flow uatf438bl uat-rel-f438b-routine.yaml -e STEP=limit || rc=1
  # (j) "Download my data" writes mettleup-backup-<date>.zip into the app's cache (the share sheet is closed);
  # it is copied into Downloads as qa-f438b-backup.zip, then the flow erases and restores it from the welcome.
  uat_flow uatf438bk uat-rel-f438b-routine.yaml -e STEP=backup || rc=1
  local bk
  rm -f "$OUT/uf438b-backup.zip"
  bk=$(adb shell "su 0 ls /data/data/$PKG/cache/" 2>/dev/null | tr -d '\r' | grep -m1 -oE 'mettleup-backup-[0-9-]+\.zip')
  [ -n "$bk" ] && adb exec-out "su 0 cat /data/data/$PKG/cache/$bk" > "$OUT/uf438b-backup.zip" 2>/dev/null
  if [ ! -s "$OUT/uf438b-backup.zip" ]; then
    bk=$(adb shell run-as "$PKG" ls cache/ 2>/dev/null | tr -d '\r' | grep -m1 -oE 'mettleup-backup-[0-9-]+\.zip')
    [ -n "$bk" ] && adb exec-out run-as "$PKG" cat "cache/$bk" > "$OUT/uf438b-backup.zip" 2>/dev/null
  fi
  if [ -s "$OUT/uf438b-backup.zip" ]; then
    log "UAT F438B backup: $bk ($(wc -c < "$OUT/uf438b-backup.zip") bytes) copied to Downloads as qa-f438b-backup.zip"
    push_fixture "$OUT/uf438b-backup.zip" /sdcard/Download/qa-f438b-backup.zip
    adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
    log "downloads: $(wait_media qa-f438b-backup 1 20 downloads) backup file for F438B (j)"
    uat_flow uatf438br uat-rel-f438b-routine.yaml -e STEP=restore || rc=1
  else
    rc=1
    log "UAT F438B FAILED: no mettleup-backup-*.zip readable in the app's cache after 'Save the backup file' (su and run-as)"
  fi
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F649 (R-1406, OpenSpec make-my-plan, task 4.2): "We make your workout plan" on a new member's Workout tab, its 2
# questions, the finished plan, "Start workout 1", "Save, start later", "Change my answers" and Basic's 3 day rows.
# From a fresh install with the demo, removed in the flow. Runs alone with only=uf649. Pictures rel-f649-*.png.
part_uf649() {
  local rc=0
  gate_flow uf649_seed gate-demo.yaml || { status=1; return 1; }
  # Each STEP starts from its own erase, so a red one does not stop the next: all faults come out in one run.
  uat_flow uatf649 uat-rel-f649-make-my-plan.yaml -e STEP=main || { rc=1; status=0; }
  uat_flow uatf649l uat-rel-f649-make-my-plan.yaml -e STEP=later || { rc=1; status=0; }
  uat_flow uatf649c uat-rel-f649-make-my-plan.yaml -e STEP=change || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-f649-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-f649-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT F649: $(find "$OUT/uat-release" -name 'rel-f649-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1406 (make-my-plan): "Make my plan" as the owner sees it: dark, 360 x 800 dp, once at text 1.0 and once at text 1.3 (his phone),
# for the design board and his own phone settings. The same flow as part uf649, so each step is checked again at his size.
# Runs alone with only=uf649look (one try). Pictures f649look-<text size>-<name>.png.
part_uf649look() {
  local rc=0 was dpi font s t f n QA_ONE_TRY_PART=uf649look  # one try (NO_RETRY): maestro() reads it (R-1069)
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  font=$(adb shell settings get system font_scale 2>/dev/null | tr -d '\r'); case "$font" in ''|null) font=1.0 ;; esac
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  adb shell wm density 480 >/dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 >/dev/null 2>&1 || true
  sleep 3
  mkdir -p "$OUT/uat-release"
  for t in 1.0 1.3; do
    # The demo again for each text size: STEP=main removes it, and STEP=change leaves the member on Basic (run 52414355565).
    if gate_flow "uf649look_seed_${t#1.}" gate-demo.yaml; then
      for s in main later change; do
        adb shell settings put system font_scale $t >/dev/null 2>&1 || true; sleep 3
        rm -f "$PWD"/rel-f649-*.png
        uat_flow "uf649look_${s}_${t#1.}" uat-rel-f649-make-my-plan.yaml -e STEP="$s" || { rc=1; status=0; }  # each STEP starts from its own erase
        { find "$OUT/part-uf649look_${s}_${t#1.}" -name "rel-f649-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-f649-*.png" 2>/dev/null; } | while read -r f; do
          n=$(basename "$f"); cp "$f" "$OUT/uat-release/f649look-$t-${n#rel-f649-}" 2>/dev/null
        done
      done
    else
      rc=1; status=0
    fi
  done
  n=$(find "$OUT/uat-release" -name 'f649look-*.png' | wc -l | tr -d ' ')
  if [ "$n" -lt 42 ]; then log "UF649LOOK: only $n of 42 pictures"; rc=1; else log "UF649LOOK: all $n pictures"; fi
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  if [ -n "$dpi" ]; then adb shell wm density "$dpi" >/dev/null 2>&1; else adb shell wm density reset >/dev/null 2>&1; fi
  adb shell settings put system font_scale "$font" >/dev/null 2>&1 || true
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1208 (checkin-by-location, tasks 0.2 and 3.18): 13 pictures of check-in by location for the owner's yes, dark, 360 x 800 dp, text
# size 1.0: u1208d-01 .. 13 (copied into uat-release), one flow for each group of states (u1208d-near.yaml), so a red one
# does not stop the others; the last lines name every picture that is missing. The gym is a real test gym; the member's
# sign-in, the spot, the answers and the phone's settings are stand-ins of the QA build. The links never ask for the
# location, so it is allowed here. Runs alone with only=u1208d (one try).
U1208D_PICS="01-sheet 02-tab-no-check-in 03-saving 04-checked-in 05-plan-ended 06-no-internet 07-not-found 08-refused 09-allowed 10-rough 11-location-off 12-not-asked 13-tab-gym-with-no-spot"
part_u1208d() {
  local rc=0 was dpi font s missing="" QA_ONE_TRY_PART=u1208d  # one try (NO_RETRY): maestro() reads it (R-1069)
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  font=$(adb shell settings get system font_scale 2>/dev/null | tr -d '\r'); case "$font" in ''|null) font=1.0 ;; esac
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  adb shell wm density 480 >/dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 >/dev/null 2>&1 || true
  sleep 3
  mkdir -p "$OUT/uat-release"
  if qa_gym shop && uat_flow u1208d_join uat-rel-r917-a-welcome-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=found -e SHOT=u1208dj; then
    adb shell cmd location set-location-enabled true >/dev/null 2>&1 || true
    adb shell pm grant "$PKG" android.permission.ACCESS_COARSE_LOCATION >/dev/null 2>&1 || true
    adb shell pm grant "$PKG" android.permission.ACCESS_FINE_LOCATION >/dev/null 2>&1 || log "U1208D: the location could not be allowed"
    # Longitude first. The emulator repeats it to every app that asks.
    adb emu geo fix 72.8777 19.0760 >/dev/null 2>&1 || log "U1208D: the emulator took no place"
    # A stand-in member is signed in: a made-up Google answer leaves no account on the phone.
    inv_open "mettleup://qa-backup?member=1"
    for s in before sheet lost rough off saved ended offline; do
      uat_flow "u1208d_$s" u1208d-near.yaml -e STAGE="$s" || rc=1
    done
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "u1208d-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "u1208d-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  for s in $U1208D_PICS; do
    [ -s "$OUT/uat-release/u1208d-$s.png" ] || missing="$missing $s"
  done
  if [ -n "$missing" ]; then log "U1208D MISSING PICTURES:$missing"; rc=1; else log "U1208D: all $(echo "$U1208D_PICS" | wc -w | tr -d ' ') pictures"; fi
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  if [ -n "$dpi" ]; then adb shell wm density "$dpi" >/dev/null 2>&1; else adb shell wm density reset >/dev/null 2>&1; fi
  adb shell settings put system font_scale "$font" >/dev/null 2>&1 || true
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1405 (plus-for-life, task 1.10): the pictures of "MettleUp Plus free for life" for the owner's yes: dark, 360 x 800 dp, once at
# text 1.0 and once at text 1.3 (his phone), one flow for each group of pictures (u1405-look.yaml), so a red one does not stop
# the others; the last line names every picture that is missing. The server's answers are made up (qa-plan?life=). Runs alone
# with only=u1405look (one try). The order counts: "one" needs fewer than 4 finished workouts.
U1405_PICS="01-promise 02-taken 03-finish-four 04-celebration 05-what-you-get 06-workout-pill 07-settings 08-plan-page 09-celebration-gym 10-plan-page-gym"
part_u1405look() {
  local rc=0 was dpi font s t p missing="" QA_ONE_TRY_PART=u1405look  # one try (NO_RETRY): maestro() reads it (R-1069)
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  font=$(adb shell settings get system font_scale 2>/dev/null | tr -d '\r'); case "$font" in ''|null) font=1.0 ;; esac
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  adb shell wm density 480 >/dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 >/dev/null 2>&1 || true
  sleep 3
  mkdir -p "$OUT/uat-release"
  if gate_flow u1405look_seed gate-demo.yaml; then
    for s in one taken; do
      for t in 1.0 1.3; do
        adb shell settings put system font_scale $t >/dev/null 2>&1 || true; sleep 3
        uat_flow "u1405look_${s}_${t#1.}" u1405-look.yaml -e STAGE="$s" -e TAG="$t" || rc=1
      done
    done
    for t in 1.0 1.3; do
      for s in four gym; do
        adb shell settings put system font_scale $t >/dev/null 2>&1 || true; sleep 3
        uat_flow "u1405look_${s}_${t#1.}" u1405-look.yaml -e STAGE="$s" -e TAG="$t" || rc=1
      done
    done
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "u1405-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "u1405-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  for p in $U1405_PICS; do
    for t in 1.0 1.3; do
      [ -s "$OUT/uat-release/u1405-$p-$t.png" ] || missing="$missing $p-$t"
    done
  done
  if [ -n "$missing" ]; then log "U1405LOOK MISSING PICTURES:$missing"; rc=1; else log "U1405LOOK: all 20 pictures"; fi
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  if [ -n "$dpi" ]; then adb shell wm density "$dpi" >/dev/null 2>&1; else adb shell wm density reset >/dev/null 2>&1; fi
  adb shell settings put system font_scale "$font" >/dev/null 2>&1 || true
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1410 (29 Dec 2026): the pictures of the pages without the black bar above the tabs, for the owner: dark, 360 x 800 dp, at text
# 1.0 and 1.3 (u1410-look.yaml). Runs alone with only=u1410look (one try); the last line names every picture that is missing.
U1410_PICS="01-workout-rest 02-workout-down 03-workout-end 04-profile-rest 05-profile-down 06-profile-up 07-gym-rest 08-gym-end 09-settings-rest 10-settings-down 11-settings-end 12-new-exercise"
part_u1410look() {
  local rc=0 was dpi font t p missing="" QA_ONE_TRY_PART=u1410look  # one try (NO_RETRY): maestro() reads it (R-1069)
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^Override density: //p')
  font=$(adb shell settings get system font_scale 2>/dev/null | tr -d '\r'); case "$font" in ''|null) font=1.0 ;; esac
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  adb shell wm density 480 >/dev/null 2>&1 || true
  adb shell settings put system font_scale 1.0 >/dev/null 2>&1 || true
  sleep 3
  mkdir -p "$OUT/uat-release"
  if gate_flow u1410look_seed gate-demo.yaml; then
    for t in 1.0 1.3; do
      adb shell settings put system font_scale $t >/dev/null 2>&1 || true; sleep 3
      uat_flow "u1410look_${t#1.}" u1410-look.yaml -e TAG="$t" || rc=1
    done
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "u1410-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "u1410-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  for p in $U1410_PICS; do
    for t in 1.0 1.3; do
      [ -s "$OUT/uat-release/u1410-$p-$t.png" ] || missing="$missing $p-$t"
    done
  done
  if [ -n "$missing" ]; then log "U1410LOOK MISSING PICTURES:$missing"; rc=1; else log "U1410LOOK: all 24 pictures"; fi
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  if [ -n "$dpi" ]; then adb shell wm density "$dpi" >/dev/null 2>&1; else adb shell wm density reset >/dev/null 2>&1; fi
  adb shell settings put system font_scale "$font" >/dev/null 2>&1 || true
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1405 (plus-for-life, task 6.2): 4 workouts with the line 3, 2, 1 and then the celebration; no internet at the finish; all
# places taken, once, told by an answer that comes while the finish page is open; "View history" (uat-rel-r1405-life.yaml, one run for each stage, in this order: each workout counts).
# In the fence (ALONE_PARTS, only=u1405) until 2 clean runs in a row; then it moves to GATE_PARTS and a shard. Pictures rel-r1405-*.png.
part_u1405() {
  local rc=0 s line more="and MettleUp Plus is yours, free for life[.] 200 places[.]$"
  gate_flow u1405_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release"
  for s in w1 w2 w3 w4 offline taken after full history; do
    case "$s" in
      w1) line="^3 more workouts $more" ;;
      w2) line="^2 more workouts $more" ;;
      w3) line="^1 more workout $more" ;;
      taken) line="^All 200 places for MettleUp Plus for life are taken[.]$" ;;
      *) line="none" ;;
    esac
    uat_flow "u1405_$s" uat-rel-r1405-life.yaml -e STAGE="$s" -e LINE="$line" || { rc=1; break; }
  done
  # A gym (u1405-gym.yaml): a join with the gift. The gym logo offer after the celebration is part u1405logo (live server).
  if [ "$rc" = 0 ] && qa_gym shop && gate_flow u1405_seed2 gate-demo.yaml; then uat_flow u1405_join u1405-gym.yaml -e STAGE=join -e CODE="$TCODE" -e GYM="$TGYM" || rc=1; else rc=1; fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "u1405-g*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "u1405-g*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1405-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1405-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}

# R-1405 (tasks 2.3, 6.2): the gym logo offer comes after the celebration. A part of its own on the LIVE test server
# (own_server.py LIVE_ONLY): the app takes a gym's logo only from an https address, and the phone's own small server has none
# (run 52364235949). In the fence with only=u1405logo until 2 clean runs in a row. Pictures u1405-g01 to g03.
part_u1405logo() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  if gate_flow u1405logo_seed gate-demo.yaml && qa_gym brand; then
    uat_flow u1405logo_gym u1405-gym.yaml -e STAGE=logo -e CODE="$BCODE" -e GYM="$BGYM" || rc=1
  else
    log "u1405logo: no brand gym"; rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "u1405-g*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "u1405-g*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1405: the app and the REAL function member_plus_life_ask together, with no made-up answer. ONLY on the phone's own small
# server (start it with own_server=true): life_server.py refuses every other one, so the live offer is never touched. Robot 1:
# the offer is on, 4 workouts with the line 3, 2, 1, then the celebration; one gift row and one place taken; the same number
# on a fresh phone has the gift, no second celebration and no second place. Robot 2: the offer is off, 4 workouts, no line,
# no page, no gift. In the fence (only=u1405real) until 2 clean runs in a row. Pictures rel-r1405-*.png.
life_server() {
  local out rc=0
  out=$(python3 "$QA_DIR/life_server.py" "$@" 2>&1) || rc=1
  echo "$out" | sed 's/^TOKEN=.*/TOKEN=(hidden)/;s/^/[u1405real server] /' | tee -a "$OUT/timeline.txt"
  LIFE_TOKEN=$(echo "$out" | sed -n 's/^TOKEN=//p' | tail -1)
  [ "$rc" = 0 ] || log "U1405REAL: the server step failed: $1"
  return $rc
}
life_real_in() {  # $1 = flow name, $2 = STAGE, $3 = the robot's number: a fresh phone, signed in with this number
  life_server sign-in "$3" "QA" || return 1
  uat_flow "$1" u1405-real.yaml -e STAGE="$2" -e TOKEN="$LIFE_TOKEN" -e END="${3#98765001}" || return 1
  life_server signed-in "$3"
}
part_u1405real() {
  local rc=0 one=9876500141 two=9876500142 more="and MettleUp Plus is yours, free for life[.] 200 places[.]$"
  mkdir -p "$OUT/uat-release"
  { life_server ready && life_server reset && life_server offer on \
    && life_real_in u1405real_in1 setup "$one" \
    && uat_flow u1405real_r1 uat-rel-r1405-life.yaml -e STAGE=r1 -e LINE="^3 more workouts $more" \
    && uat_flow u1405real_r2 uat-rel-r1405-life.yaml -e STAGE=r2 -e LINE="^2 more workouts $more" \
    && uat_flow u1405real_r3 uat-rel-r1405-life.yaml -e STAGE=r3 -e LINE="^1 more workout $more" \
    && uat_flow u1405real_r4 uat-rel-r1405-life.yaml -e STAGE=r4 -e LINE=none \
    && life_server gift "$one" count 1 \
    && life_real_in u1405real_back back "$one" \
    && life_server gift "$one" count 1 \
    && life_server offer off \
    && life_real_in u1405real_in2 setup "$two" \
    && uat_flow u1405real_off1 uat-rel-r1405-life.yaml -e STAGE=roff -e LINE=none \
    && uat_flow u1405real_off2 uat-rel-r1405-life.yaml -e STAGE=roff -e LINE=none \
    && uat_flow u1405real_off3 uat-rel-r1405-life.yaml -e STAGE=roff -e LINE=none \
    && uat_flow u1405real_off4 uat-rel-r1405-life.yaml -e STAGE=roff -e LINE=none \
    && life_server gift "$two" none 1; } || rc=1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1405-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1405-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1422 (offer-numbers-free): the member app's Workout offer card with the owner's own numbers and the REAL functions, ONLY on the
# phone's own small server (own_server=true; offer_server.py refuses every other one). Offer 20 workouts / 60 days / 10 extra days:
# card, join, "0 of 20", a workout of 6 sets on a day with a desk visit, "1 of 20"; leave. Then the biggest offer 60 / 90 / 30:
# card, join, and this day's workout counts at once, "1 of 60". The phone's clock moves 5 minutes after each of the first 5 sets.
# In the fence (only=u1422real) until 2 clean runs in a row. Pictures u1422-*.png.
offer_server() {
  local out rc=0
  out=$(python3 "$QA_DIR/offer_server.py" "$@" 2>&1) || rc=1
  echo "$out" | sed 's/^/[u1422real server] /' | tee -a "$OUT/timeline.txt"
  OFFER_UNTIL=$(echo "$out" | sed -n 's/^UNTIL=//p' | tail -1)
  [ "$rc" = 0 ] || log "U1422REAL: the server step failed: $1"
  return $rc
}
OFFER_OFF=""; OFFER_AUTO=""
offer_clock_back() {  # safe to call twice; the app is stopped first, so it never sees the clock go back
  [ -n "$OFFER_OFF" ] || return 0
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  uat_clock_set $(( $(date +%s) + OFFER_OFF )) || log "TEST FAULT U1422REAL: the phone's clock could not be put back (uat-clock-set.txt)"
  [ -n "$OFFER_AUTO" ] && [ "$OFFER_AUTO" != "null" ] && adb shell settings put global auto_time "$OFFER_AUTO" >/dev/null 2>&1
  OFFER_OFF=""
}
offer_workout() {  # 6 sets of one exercise; 5 minutes on the phone's clock after each of the first 5
  local s
  uat_flow u1422real_start u1422-offer.yaml -e STAGE=start || return 1
  for s in 2 3 4 5 6; do
    uat_clock_set $(( $(uat_clock_now) + 300 )) || { log "TEST FAULT U1422REAL: the phone's clock could not be moved (uat-clock-set.txt)"; return 1; }
    uat_flow "u1422real_set$s" u1422-offer.yaml -e STAGE=set -e S="$s" || return 1
  done
  uat_flow u1422real_end u1422-offer.yaml -e STAGE=end
}
part_u1422real() {
  local rc=0 hour QA_ONE_TRY_PART=u1422real  # one try (NO_RETRY): maestro() reads it (R-1069)
  mkdir -p "$OUT/uat-release"
  # The offer counts India days: the phone, its moved clock and the server must stay in one of them.
  hour=$(TZ=Asia/Kolkata date +%H%M)
  if [ "$hour" -lt 0005 ] || [ "$hour" -gt 2245 ]; then log "TEST FAULT U1422REAL: start it between 00:05 and 22:45 India time"; status=1; return 1; fi
  OFFER_AUTO=$(adb shell settings get global auto_time 2>/dev/null | tr -d '\r')
  OFFER_OFF=$(uat_clock_now)
  case "$OFFER_OFF" in ''|*[!0-9]*) OFFER_OFF=""; log "TEST FAULT U1422REAL: the phone's clock could not be read"; status=1; return 1 ;; esac
  OFFER_OFF=$(( OFFER_OFF - $(date +%s) ))
  trap 'offer_clock_back; qa_gyms_cleanup' EXIT
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  { offer_server ready && qa_gym shop \
    && uat_flow u1422real_join u1422-offer.yaml -e STAGE=join -e GYM="$TGYM" -e CODE="$TCODE" \
    && offer_server desk "Priya Sharma" 9876500102 \
    && offer_server offer 20 60 10 \
    && uat_flow u1422real_see20 u1422-offer.yaml -e STAGE=see -e N=20 -e W=60 -e D=10 -e C=0 -e UNTIL="$OFFER_UNTIL" \
    && offer_server count 20 0 \
    && offer_server visit \
    && offer_workout \
    && uat_flow u1422real_count20 u1422-offer.yaml -e STAGE=count -e N=20 -e C=1 \
    && offer_server count 20 1 \
    && uat_flow u1422real_leave u1422-offer.yaml -e STAGE=leave \
    && offer_server offer 60 90 30 \
    && uat_flow u1422real_see60 u1422-offer.yaml -e STAGE=see -e N=60 -e W=90 -e D=30 -e C=1 -e UNTIL="$OFFER_UNTIL" \
    && offer_server count 60 1; } || rc=1
  offer_clock_back
  trap qa_gyms_cleanup EXIT
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "u1422-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "u1422-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1438 (F687, app-first-messages, task 4.5): the desk sends a fee message in the app, with the REAL functions, ONLY on the phone's
# own small server (own_server=true; fee_server.py refuses every other one). The phone is locked when the push comes, and the push
# is made by deploy/hq/push.js from the saved message. The pop-up has the title and no amount (picture 01 and the phone's own
# list); the inbox of the app has the amount (picture 02). In the fence (only=u1438real) until 2 clean runs in a row.
fee_server() {
  local rc=0
  python3 "$QA_DIR/fee_server.py" "$@" 2>&1 | sed 's/^/[u1438real server] /' | tee -a "$OUT/timeline.txt"
  rc=${PIPESTATUS[0]}
  [ "$rc" = 0 ] || log "U1438REAL: the server step failed: $1"
  return "$rc"
}
fee_locked() {  # $1 = the push for this phone, written by fee_server send
  local rc=0
  # The kinds of alert exist on a member's phone that joined a gym (as part_u501).
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://qa-push?ready=1" "$PKG" > "$OUT/u1438-ready.txt" 2>&1 || true
  sleep 5
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  # A real lock page, as in part u731 (a throwaway PIN of this cloud phone; r731_unlock takes it away). Without it the phone
  # wakes on the home page, and the picture shows no pop-up at all (try-out 53261615259).
  adb shell locksettings set-pin 1111 > "$OUT/u1438-lock.txt" 2>&1 || true
  adb shell input keyevent KEYCODE_SLEEP
  sleep 3
  adb push "$1" /data/local/tmp/u1438.sh > /dev/null 2>&1
  adb shell su 0 sh /data/local/tmp/u1438.sh 2>&1 | tr -d '\r' | tee "$OUT/u1438-broadcast.txt" | sed 's/^/[u1438 broadcast] /' | head -4
  sleep 5
  adb shell input keyevent KEYCODE_WAKEUP
  sleep 2
  if r731_locked; then log "U1438REAL: the phone is locked"; else log "U1438REAL: the phone is NOT locked ($(tr -d '\r' < "$OUT/u1438-lock.txt" | head -1))"; rc=1; fi
  adb exec-out screencap -p > "$OUT/uat-release/u1438-01-locked-phone.png" 2>/dev/null || true
  gate_dump notif-u1438.txt
  r731_unlock || rc=1
  fee_server locked "$OUT/notif-u1438.txt" || rc=1
  return $rc
}
# The member taps the pop-up with the app closed: the inbox opens with the amount (scenario "inside the app"). The app is taken
# out of memory first, so a page that was still open can not make this green.
fee_tapped() {  # $1 = the same push again; the phone is unlocked
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  adb shell am kill "$PKG" >/dev/null 2>&1 || true
  adb push "$1" /data/local/tmp/u1438.sh > /dev/null 2>&1
  adb shell su 0 sh /data/local/tmp/u1438.sh > /dev/null 2>&1 || true
  sleep 5
  adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
  sleep 2
  uat_flow u1438real_tap u1438-tap.yaml
}
# Pop-ups switched off in the phone's settings after the app was open (scenario "pop-ups switched off after the last opening of
# the app"): the same push that rang before shows nothing, and the inbox still has the message. The permission comes back after.
fee_off() {  # $1 = the same push again
  local rc=0
  adb shell input keyevent KEYCODE_HOME
  adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/u1438-revoke.txt" 2>&1 || true
  sleep 2
  free_maestro
  if adb shell dumpsys package "$PKG" | tr -d '\r' | grep -q "android.permission.POST_NOTIFICATIONS: granted=false"; then
    log "U1438REAL: pop-ups are off in the phone's settings"
  else
    log "U1438REAL: pop-ups could NOT be switched off ($(tr -d '\r' < "$OUT/u1438-revoke.txt" | head -1))"; rc=1
  fi
  adb push "$1" /data/local/tmp/u1438.sh > /dev/null 2>&1
  adb shell su 0 sh /data/local/tmp/u1438.sh 2>&1 | tr -d '\r' | sed 's/^/[u1438 broadcast, pop-ups off] /' | head -4
  sleep 5
  gate_dump notif-u1438-off.txt
  fee_server off "$OUT/notif-u1438-off.txt" || rc=1
  uat_flow u1438real_off u1438-fee.yaml -e PIC=u1438-04-inbox-with-pop-ups-off || rc=1
  adb shell pm clear-permission-flags "$PKG" android.permission.POST_NOTIFICATIONS user-set user-fixed >/dev/null 2>&1 || true
  adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/u1438-grant.txt" 2>&1 || true
  return $rc
}
part_u1438real() {
  local rc=0 QA_ONE_TRY_PART=u1438real  # one try (NO_RETRY): maestro() reads it (R-1069)
  mkdir -p "$OUT/uat-release"
  { fee_server ready && qa_gym shop \
    && uat_flow u1438real_join u1422-offer.yaml -e STAGE=join -e GYM="$TGYM" -e CODE="$TCODE" \
    && fee_server desk "Priya Sharma" 9876500102 1500 \
    && fee_server send "$OUT/u1438-push.sh" \
    && fee_locked "$OUT/u1438-push.sh" \
    && uat_flow u1438real_inbox u1438-fee.yaml -e PIC=u1438-02-inbox-with-the-amount \
    && fee_tapped "$OUT/u1438-push.sh" \
    && fee_off "$OUT/u1438-push.sh"; } || rc=1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "u1438-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "u1438-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F438 lab try-out (R-1103 #13): real dark pictures of the routines-first Workout tab at his settings and at
# 360 x 640, with 1, 2 and 4 routines (Basic keeps 4 routines at most), closed and after a tap on "Train by body
# part". Runs alone with only=ulabtab (one try). Pictures lab-tab-*.png (copied into uat-release).
part_ulabtab() {
  local rc=0 was QA_ONE_TRY_PART=ulabtab  # one try (NO_RETRY): maestro() reads it (R-1069)
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  log "LAB TAB: phone night mode was '$was'; set to dark: $(adb shell cmd uimode night | tr -d '\r')"
  gate_flow ulabtab_seed gate-demo.yaml || { adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1; status=1; return 1; }
  uat_flow ulabtab_setup uat-lab-f438-tab.yaml -e STEP=setup || rc=1
  lab_tab_shots() {  # $1 = tag; pictures at his size, then at 360 x 640
    uat_flow ulabtab_$1 uat-lab-f438-tab.yaml -e STEP=shot -e TAG=$1-800 || rc=1
    [ "${2:-}" = open ] && { uat_flow ulabtab_$1o uat-lab-f438-tab.yaml -e STEP=open -e TAG=$1-800 || rc=1; lab_buttons_whole $1-800 || rc=1; uat_flow ulabtab_$1oc uat-lab-f438-tab.yaml -e STEP=close || rc=1; }
    adb shell wm size 1080x1920 >/dev/null 2>&1 || true
    log "LAB TAB $1 small: screen $(adb shell wm size | tr -d '\r' | tail -1), density $(adb shell wm density | tr -d '\r' | tail -1)"
    sleep 3
    uat_flow ulabtab_$1s uat-lab-f438-tab.yaml -e STEP=shot -e TAG=$1-640 || rc=1
    [ "${2:-}" = open ] && { uat_flow ulabtab_$1so uat-lab-f438-tab.yaml -e STEP=open -e TAG=$1-640 || rc=1; lab_buttons_whole $1-640 || rc=1; uat_flow ulabtab_$1soc uat-lab-f438-tab.yaml -e STEP=close || rc=1; }
    adb shell wm size reset >/dev/null 2>&1 || true
    sleep 3
  }
  if [ "$rc" = 0 ]; then
    # Owner, 19 Dec 2026 ("why its not symmetrical"): a new member's full card, nothing ticked, then Chest ticked.
    # Owner, 19 Dec 2026 21:03 IST, plan B ("its the plan we finalized"): 1 routine -> "Train by body part" closed on
    # top, then the whole Routines section; 2 or more -> the whole section, then the closed row. Opened at 1 and 4.
    uat_flow ulabtab_full uat-lab-f438-tab.yaml -e STEP=fullcard -e TAG=800 || rc=1
    uat_flow ulabtab_add1 uat-lab-f438-tab.yaml -e STEP=add -e N=1 -e FROM=0 || rc=1
    lab_tab_shots one open
    uat_flow ulabtab_onef uat-lab-f438-tab.yaml -e STEP=folders -e TAG=one-800 || rc=1  # R-1082 combined app: "See folders" / "See all 4" tapped
    uat_flow ulabtab_add2 uat-lab-f438-tab.yaml -e STEP=add -e N=1 -e FROM=1 || rc=1
    lab_tab_shots two
    uat_flow ulabtab_add4 uat-lab-f438-tab.yaml -e STEP=add -e N=2 -e FROM=2 || rc=1
    lab_tab_shots four open
    uat_flow ulabtab_fourf uat-lab-f438-tab.yaml -e STEP=folders -e TAG=four-800 || rc=1  # R-1082 combined app: "See folders" / "See all 4" tapped
    # F438 10.12 (TF-181, run 50578950882): with 7 routines the opened card is the page's last box, and its scroll
    # stopped at the page's old end. 3 more (Full Body, then Push Day and Pull Day again) make 7; both buttons measured.
    uat_flow ulabtab_add5 uat-lab-f438-tab.yaml -e STEP=add -e N=1 -e FROM=4 || rc=1
    uat_flow ulabtab_add7 uat-lab-f438-tab.yaml -e STEP=add -e N=2 -e FROM=0 || rc=1
    lab_tab_shots seven open
    # Owner, 19 Dec 2026 ("two rows of pills"): the tiles, then "Pick exercises" with both rows, Dumbbell, then Back.
    uat_flow ulabtab_ptiles uat-lab-f438-tab.yaml -e STEP=picktiles -e TAG=800 || rc=1
    uat_flow ulabtab_pgear uat-lab-f438-tab.yaml -e STEP=pickgear -e TAG=800 || rc=1
    uat_flow ulabtab_ppart uat-lab-f438-tab.yaml -e STEP=pickpart -e TAG=800 || rc=1
  fi
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "lab-tab-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "lab-tab-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-439 (owner, 10 Nov 2026: Air Squat set 2 suggested 66 after 66, last time 65 then 40). From a fresh install
# with the demo: flow a turns effort (RPE) on and logs yesterday's Air Squat 65, 40 and Goblet Squat 20 x 8,
# 20 x 5, saved as a routine. The phone clock then moves one day on (the Target reads only workouts before
# today) and flow b checks the set hints: set 2 = 41 after 66 at RPE 8.5 (never 66), the extra set 3 = the row
# above, RPE 10 -> 40, and the weighted Goblet Squat keeps its Target rule. The watch's copy of the hint needs a
# paired watch (not in the cloud). Also runs alone with only=u439. Pictures rel-r439-*.png.
part_u439() {
  local rc=0 now
  gate_flow u439_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr439a uat-rel-r439-a-history.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || true
  log "UAT R439 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (one day on)"
  uat_flow uatr439b uat-rel-r439-b-same-set.yaml || rc=1
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT R439: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-454 (owner, 12 Nov 2026: "Never suggesting less than before", and one finished line for every case). From
# a fresh install with the demo: flow a turns effort (RPE) on and logs "last time" exactly as his screenshots:
# Incline Dumbbell Press 40 x 13, 12, 10, 8; Lateral Raise 20 x 20, 17, 15, 19; Chest Dip 16, 15, 8; saved as a
# routine, plus Dumbbell Pullover (never done). The phone clock then moves one day on (the Target reads only
# workouts before today); flow b: Incline aims 13, 12, 11, 9 and "+80 kg", Lateral Raise after set 1 at 20 kg
# aims 20 x 17, 15, 19, equal -> "same as last time", edited after the tick; flow c: Chest Dip after 17 @8.5,
# 14 @9.5 (no "keep the same weight", "31 reps done · 9 to go"), then the first-time card. Also runs alone with
# only=u454. Pictures rel-r454-*.png.
part_u454() {
  local rc=0 now
  gate_flow u454_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr454a uat-rel-r454-a-history.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || true
  log "UAT R454 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (one day on)"
  uat_flow uatr454b uat-rel-r454-b-incline-lateral.yaml || rc=1
  # Flow c carries on in flow b's open workout: only after flow b passed.
  if [ "$rc" = 0 ]; then uat_flow uatr454c uat-rel-r454-c-dip-first.yaml || rc=1; fi
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT R454: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-576 (owner, 15 Nov 2026: the target box always beats the previous total, except after a break of 6+ weeks,
# and "if there's an unusual calculation, there is a reason behind it, and we take them to the reason"). From
# a fresh install with the demo: flow a logs his Hip Thrust Machine 10 x 10, 10 x 11, 15 x 10 and Lateral Raise
# 20 x 20, 17, 15, 19 and saves them as a routine. The phone clock moves 29 days on; flow b: Hip Thrust reads
# "Previous set volume: 360 kg · Today's target: 380 kg" (before: 310) with no reason and the plain "i", rows
# 10 x 11, 10 x 12, 15 x 10; Lateral Raise steps to 22.5 kg with its reason (R-1052: never an "i" on a set number);
# discarded. 20 more days (7 weeks); flow c: the break, lower on purpose and said. Then 20 days back (day 29):
# R-673 flow b's day finished with every target met ("Every target met."). Also runs alone with
# only=u576. Pictures rel-r576-*.png.
# R-732: make today day $1 of the free month (QA builds only, mettleup://qa-plan), wherever the phone clock is.
u576_plan() {
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://qa-plan?day=$1" "$PKG" >/dev/null 2>&1 || true
  sleep 3
}
part_u576() {
  local rc=0 now
  gate_flow u576_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr576a uat-rel-r576-a-history.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 29 * 86400))" >/dev/null 2>&1 || true
  log "UAT R576 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (29 days on)"
  # R-732 (1 Dec 2026): since R-721 the free month counts on the phone clock, so 29 days on the "Your free month
  # ends today" sheet covered the Workout tab (flow b's last check failed, then flows c and r673 never started),
  # and at day 49 Plus (the target box) would be off. Each clock move pins the free month at day 2, as the box is
  # what this part tests; day 1 again with the clock back.
  u576_plan 2
  uat_flow uatr576b uat-rel-r576-b-normal-and-step.yaml || rc=1
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now + 20 * 86400))" >/dev/null 2>&1 || true
  log "UAT R576 c: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (49 days on)"
  u576_plan 2
  uat_flow uatr576c uat-rel-r576-c-break.yaml || rc=1
  # R-673 (7h): the clock back at day 29 (flows b and c discarded theirs); flow b's day finished with every
  # target box met, lighter than flow a: the finish screen says "Every target met.". Picture rel-r673-*.png.
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 20 * 86400))" >/dev/null 2>&1 || true
  log "UAT R673: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (29 days on)"
  u576_plan 2
  uat_flow uatr673 uat-rel-r673-every-target-met.yaml || rc=1
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 29 * 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT R576: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  u576_plan 1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-673 G6 proof (30 Nov 2026): the finish line "Every target met." beyond its happy path, on one phone in one go.
# From a fresh install with the demo: flow a (R-576's 3,200 kg day), the clock 29 days on (30 days of history),
# flow b types a lighter day that meets every target box and STAYS on the finish screen. Life events on that
# screen: turned sideways and back, Home and back (a tree right after it returns, to catch a flash), the
# screen off 20 s and on; r673_life.py holds every tree to the line (u673-life.txt). Flow c reads the line again
# and uses every control on the finish screen once (See / Hide each exercise, the Previous line's workout, Add
# photo, Share as a picture, Share as text, View history); flow d is a lighter day with one target missed (never
# "Every target met.") and leaves by the header's Go back; flow e reads the Profile feed's totals and opens flow
# b's workout; flow f is an easy week on the demo plan ("Easy week: lighter on purpose.", never "Every target
# met."). The paired before run is this part on a kept qa-apk built before R-673's code: U673_LINE /
# U673_NOTLINE / U673_LINE_WORDS / U673_NOT_WORDS set there. Pictures rel-r673-*.png.
part_u673() {
  local rc=0 now t
  local line="${U673_LINE:-.*Every target met[.].*}" notline="${U673_NOTLINE:-.*Lighter than previous.*}"
  local words="${U673_LINE_WORDS:-Every target met.}" notwords="${U673_NOT_WORDS:-Lighter than previous}"
  gate_flow u673_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr673h uat-rel-r576-a-history.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 29 * 86400))" >/dev/null 2>&1 || true
  log "U673 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (29 days on)"
  # 28 Dec 2026: as u576. A run that started before midnight in India had day 31 of the free month in flow f, so Plus
  # (the target box) was off: red on the first try, green on the second (seen in run 52141482745).
  u576_plan 2
  if uat_flow uatr673b uat-rel-r673-b-met-typed.yaml -e LINE="$line" -e NOTLINE="$notline"; then
    mkdir -p "$OUT/feel" "$OUT/uat-release"
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    feel_shot r673-l0-before
    # L1: turned sideways and held there, then upright again.
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r673-l1-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r673-l1-after
    # L2: Home, 10 s away, back from the launcher: a tree at once (a flash of the other line shows there), then settled.
    adb shell input keyevent KEYCODE_HOME; sleep 10
    adb exec-out screencap -p > "$OUT/feel/r673-l2-home.png" 2>/dev/null
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    feel_shot r673-l2-back-at-once
    sleep 4; feel_shot r673-l2-back
    # L3: the screen off 20 s and on again.
    adb shell input keyevent KEYCODE_SLEEP; sleep 20
    gate_wake; feel_shot r673-l3-wake-at-once
    sleep 4; feel_shot r673-l3-wake
    python3 "$QA_DIR/r673_life.py" "$words" "$notwords" "$(feel_tree r673-l0-before)" "$(feel_tree r673-l1-sideways)" \
      "$(feel_tree r673-l1-after)" "$(feel_tree r673-l2-back-at-once)" "$(feel_tree r673-l2-back)" \
      "$(feel_tree r673-l3-wake-at-once)" "$(feel_tree r673-l3-wake)" > "$OUT/u673-life.txt" 2>&1 || rc=1
    sed 's/^/[u673] /' "$OUT/u673-life.txt" | tee -a "$OUT/timeline.txt"
    for t in l0-before l1-sideways l1-after l2-home l2-back-at-once l2-back l3-wake-at-once l3-wake; do
      cp "$OUT/feel/r673-$t.png" "$OUT/uat-release/rel-r673-$t.png" 2>/dev/null || true
    done
    adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
    [ "$rc" = 0 ] || log "PART U673 LIFE FAILED (u673-life.txt: the finish line changed, moved or was missing)"
    uat_flow uatr673c uat-rel-r673-c-after-life.yaml -e LINE="$line" -e NOTLINE="$notline" || rc=1
    uat_flow uatr673d uat-rel-r673-d-one-missed.yaml || rc=1
    uat_flow uatr673e uat-rel-r673-e-history.yaml || rc=1
    uat_flow uatr673f uat-rel-r673-f-easy-week.yaml || rc=1
  else
    rc=1
  fi
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 29 * 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "U673: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  u576_plan 1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r673-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r673-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-858 G6 proof (2 Dec 2026): the share picture's "+N more than previous" line counts reps on a Dips workout
# and never kilos built from body weight, and it survives life events. From a fresh install with the demo
# (body weight about 77.6 kg): flow a logs Dips 16, 15, 8; the clock one day on; flow b logs Dips 17, 15, 8,
# finishes and opens Share as a picture (the line must read "+1 rep more than previous"). With the sheet open:
# turned sideways and back, Home and back (a picture right after it returns, then settled), the screen off
# 20 s and on. Flow c uses the sheet and the finish screen's shares again and pictures flow a's workout's own
# picture; then the app is stopped and opened, and flow d pictures the feed card's and the month report's
# share pictures (the neighbours). The picture's words are drawn, not in the screen tree: the evidence is the
# pictures rel-r858-*.png. Runs alone with only=u858.
part_u858() {
  local rc=0 now t
  gate_flow u858_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr858a uat-rel-r858-a-dips.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || true
  log "U858 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (one day on)"
  if uat_flow uatr858b uat-rel-r858-b-more-reps.yaml; then
    mkdir -p "$OUT/feel" "$OUT/uat-release"
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    feel_shot r858-l0-before
    # L1: turned sideways and held there, then upright again.
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r858-l1-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r858-l1-after
    # L2: Home, 10 s away, back from the launcher: at once (a flash of another line shows there), then settled.
    adb shell input keyevent KEYCODE_HOME; sleep 10
    adb exec-out screencap -p > "$OUT/feel/r858-l2-home.png" 2>/dev/null
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    feel_shot r858-l2-back-at-once
    sleep 4; feel_shot r858-l2-back
    # L3: the screen off 20 s and on again.
    adb shell input keyevent KEYCODE_SLEEP; sleep 20
    gate_wake; feel_shot r858-l3-wake-at-once
    sleep 4; feel_shot r858-l3-wake
    for t in l0-before l1-sideways l1-after l2-home l2-back-at-once l2-back l3-wake-at-once l3-wake; do
      cp "$OUT/feel/r858-$t.png" "$OUT/uat-release/rel-r858-$t.png" 2>/dev/null || true
    done
    adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
    uat_flow uatr858c uat-rel-r858-c-after-life.yaml || rc=1
    # L4: the app stopped in the background, then opened from the launcher.
    adb shell input keyevent KEYCODE_HOME; sleep 2
    adb shell am force-stop "$PKG"; sleep 2
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 8
    mkdir -p "$OUT/feel"; feel_shot r858-l4-reopened
    cp "$OUT/feel/r858-l4-reopened.png" "$OUT/uat-release/rel-r858-l4-reopened.png" 2>/dev/null || true
    uat_flow uatr858d uat-rel-r858-d-neighbours.yaml || rc=1
  else
    rc=1
  fi
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "U858: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r858-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r858-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-638 (owner, approval item 4b, 29 Nov 2026): "Add drop set" in an exercise's menu, and no rest before a
# drop set ("Drop set next · no rest" where the rest would show). From a fresh install with the demo: flow a
# (menu, one tap = one drop row, set 1 ticked: no rest and no In use, Home and back, the app stopped and
# opened, the drop set's own rest, untick, "Add set" rests as before, Remove set + Undo, the longest name).
# The watch: the phone's own log of what it tells the watch after set 1 ("watch next: Hip Thrust Machine |
# Set 2 of 2"). The app is stopped; flow b taps the live card (no button since 5 Dec 2026), which opens the
# app, and ticks the long-name exercise's two rows there (no rest after set 1, the rest card alone after its
# drop set); flow c opens the app (both ticked, no line);
# flow d: in a superset the app stays on A's own drop set, then goes to B (approval item 8c, built 29 Nov
# 2026); flow e finishes. Also runs alone with
# only=u638. Pictures rel-r638-*.png.
part_u638() {
  local rc=0 w
  adb logcat -c >/dev/null 2>&1 || true
  uat_flow uatr638a uat-rel-r638-a-drop.yaml || { status=1; return 1; }
  adb logcat -d -s ForgeWear:I > "$OUT/r638-a-logcat.txt" 2>/dev/null || true
  w=$(grep -o 'watch next: Hip Thrust Machine | Set 2 of 2.*' "$OUT/r638-a-logcat.txt" | head -n 1)
  log "UAT R-638 a: after set 1 the watch was told: ${w:-nothing}"
  if [ -n "$w" ]; then
    log "UAT R-638 a PASSED (watch): after set 1 the watch names Hip Thrust Machine, Set 2 of 2 (its drop set)"
  else
    log "UAT R-638 a FAILED (watch): no 'watch next: Hip Thrust Machine | Set 2 of 2' line after set 1"; rc=1
  fi
  # 8a (owner yes 29 Nov 2026 20:16 IST): the watch and the notification name a drop set "Set N of M · drop".
  if grep -q 'watch next: Hip Thrust Machine | Set 2 of 2 · drop |' "$OUT/r638-a-logcat.txt"; then
    log "UAT R-638 8a PASSED (watch): the drop set is named 'Set 2 of 2 · drop'"
  else
    log "UAT R-638 8a FAILED (watch): no 'Set 2 of 2 · drop' for Hip Thrust Machine's drop set"; rc=1
  fi
  sleep 3
  adb shell am kill "$PKG"
  sleep 3
  log "UAT R-638: app process after kill: '$(adb shell pidof $PKG | tr -d '\r')' (empty = stopped)"
  adb shell dumpsys notification --noredact > "$OUT/r638-before-shade.txt" 2>/dev/null || true
  python3 "$QA_DIR/notif.py" live-back "$OUT/r638-before-shade.txt" "-" >> "$OUT/timeline.txt" || rc=1
  adb logcat -c >/dev/null 2>&1 || true
  if uat_flow uatr638b uat-rel-r638-b-shade.yaml; then
    adb shell dumpsys notification --noredact > "$OUT/r638-after-shade.txt" 2>/dev/null || true
    adb shell cmd statusbar collapse >/dev/null 2>&1 || true
    python3 "$QA_DIR/notif.py" rest-up "$OUT/r638-after-shade.txt" "Rest 0:30" "All sets done" >> "$OUT/timeline.txt" || rc=1
    python3 "$QA_DIR/notif.py" alone "$OUT/r638-after-shade.txt" >> "$OUT/timeline.txt" || rc=1
    adb logcat -d -s ForgeWear:I > "$OUT/r638-b-logcat.txt" 2>/dev/null || true
    log "UAT R-638 b: the watch was told (app closed): $(grep -o 'watch next: .*' "$OUT/r638-b-logcat.txt" | tr '\n' ';' | cut -c1-400)"
    # 8a after the app was opened from the card (it names the drop set the same way).
    if grep -q 'watch next: Single-Arm Overhead Dumbbell Extension | Set 2 of 2 · drop |' "$OUT/r638-b-logcat.txt"; then
      log "UAT R-638 8a PASSED (app closed): the drop set is named 'Set 2 of 2 · drop'"
    else
      log "UAT R-638 8a FAILED (app closed): no 'Set 2 of 2 · drop' for the long-name exercise's drop set"; rc=1
    fi
  else
    rc=1
  fi
  uat_flow uatr638c uat-rel-r638-c-open.yaml || rc=1
  adb logcat -c >/dev/null 2>&1 || true
  uat_flow uatr638d uat-rel-r638-d-superset.yaml || rc=1
  adb logcat -d -s ForgeWear:I > "$OUT/r638-d-logcat.txt" 2>/dev/null || true
  log "UAT R-638 d: the watch was told (superset): $(grep -o 'watch next: .*' "$OUT/r638-d-logcat.txt" | tr '\n' ';' | cut -c1-400)"
  # 8c: after Lateral Raise set 3 the app stays on Lateral Raise's own drop set (8a words), then goes on to B.
  w=$(grep -o 'watch next: [^|]* | [^|]*' "$OUT/r638-d-logcat.txt" | grep -n 'Lateral Raise | Set 4 of 4 · drop' | head -n 1 | cut -d: -f1)
  if [ -n "$w" ] && grep -o 'watch next: [^|]* | [^|]*' "$OUT/r638-d-logcat.txt" | tail -n +"$w" | grep -q 'watch next: Triceps Pushdown | '; then
    log "UAT R-638 8c PASSED (watch): after Lateral Raise set 3 the next set is 'Lateral Raise | Set 4 of 4 · drop', then Triceps Pushdown"
  else
    log "UAT R-638 8c FAILED (watch): no 'Lateral Raise | Set 4 of 4 · drop' followed by Triceps Pushdown"; rc=1
  fi
  uat_flow uatr638e uat-rel-r638-e-finish.yaml || rc=1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-429 (start-up splash follows the phone's light/dark): the app is stopped, opened cold, and the screen is
# photographed a few moments after the launch, with the phone in light mode, then in dark mode; the phone's own
# setting is put back after. Pictures only (rel-r429-splash-<look>-<seconds>s.png), read by a person: light =
# #F6F4F0 with the gunmetal name, dark = #1B1F26. Never fails the part (the splash may be gone too soon).
r429_splash() {
  local was act look name d
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  act=$(adb shell cmd package resolve-activity --brief -c android.intent.category.LAUNCHER "$PKG" 2>/dev/null | tr -d '\r' | tail -1)
  mkdir -p "$OUT/uat-release"
  log "UAT R429: phone night mode was '$was'; launcher activity '$act'"
  for look in no yes; do
    name=light; [ "$look" = yes ] && name=dark
    adb shell cmd uimode night "$look" >/dev/null 2>&1 || true
    sleep 3
    for d in 0.1 0.3 0.6 1.0; do
      adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
      sleep 2
      adb shell "am start -n $act >/dev/null 2>&1; sleep $d; screencap -p /sdcard/r429.png" >/dev/null 2>&1 || true
      adb pull /sdcard/r429.png "$OUT/uat-release/rel-r429-splash-$name-${d}s.png" >/dev/null 2>&1 || true
      log "UAT R429: $name look, picture ${d} s after the launch: $(ls -l "$OUT/uat-release/rel-r429-splash-$name-${d}s.png" 2>/dev/null | awk '{print $5}') bytes"
    done
  done
  adb shell rm -f /sdcard/r429.png >/dev/null 2>&1 || true
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  log "UAT R429: phone night mode back to '$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')'"
}
# R-436 (owner, 10 Nov 2026: remember the last empty workout), the types part u444 does not cover. From a fresh
# install with the demo, flow a: a discarded empty workout and a finished Repeat workout never change the
# remembered list; the "We added..." line goes at the first tick; background and app killed mid-workout keep the
# pre-filled workout. Flow b with airplane mode on: still pre-filled offline. Then the R-429 splash pictures.
# Also runs alone with only=u436. Pictures rel-r436-*.png, rel-r429-*.png.
part_u436() {
  local rc=0
  gate_flow u436_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr436a uat-rel-r436-a-memory.yaml || rc=1
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  log "UAT R436 b offline: airplane_mode_on=$(adb shell settings get global airplane_mode_on | tr -d '\r')"
  uat_flow uatr436b uat-rel-r436-b-offline.yaml || rc=1
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
  log "UAT R436: airplane_mode_on=$(adb shell settings get global airplane_mode_on | tr -d '\r') (back on line)"
  r429_splash
  [ "$rc" = 0 ] || status=1
  return $rc
}
# D7 (owner, 10 Nov 2026, privacy audit, "all as recommended"): the "I'm 18 or older, and I agree to MettleUp's
# terms and privacy notice" box before "Continue with Google" on the welcome screen and in Settings -> "Backup and
# restore": the message without it, tick/untick, remembered after the app is killed, asked again after the demo
# starts the phone afresh. Its own fresh install (clearState). Also runs alone with only=uage. Pictures rel-d7-*.png.
part_uage() {
  uat_flow uatd7 uat-rel-d7-age-tick.yaml || return 1
}
# R-458 (owner, 12 Nov 2026): the gym's owner opens his own gym in the member app with his admin sign-in. A FRESH
# "QA UAT Gym" (qa/uat_gym.py slot S; never FORGE1 / RAMS01), a one-time sign-in code its owner (98765 00001, the
# made-up QA owner) makes for himself; flow r458: wrong PIN (nothing opens), then the code opens "Join QA UAT
# Gym", Back, the card closed. Starts from the demo (gate-demo, no gym). Also runs alone with only=u458.
# Pictures rel-r458-*.png. The code is masked in the log and never written to the timeline.
# R-493 (owner, 14 Nov 2026): the card is hidden (src/shop/staffDoor.ts STAFF_DOOR_ON = false) and the part is out of
# the "uat" chain; while the switch is off, `only=u458` (or an affected-flows run) skips it instead of failing. The
# Gym tab's no-card check lives in sub-gym-none.yaml (every no-gym Gym tab visit) and u482 flow e.
part_u458() {
  local setup code own rc=0
  if ! grep -q '^export const STAFF_DOOR_ON = true' "$QA_DIR/../src/shop/staffDoor.ts" 2>/dev/null; then
    log "UAT U458 SKIPPED: the staff card is hidden (STAFF_DOOR_ON is false, owner R-493, 14 Nov 2026)"
    return 0
  fi
  export XJ_STATE_DIR="${XJ_STATE_DIR:-${RUNNER_TEMP:-/tmp}/xj-state}"
  mkdir -p "$XJ_STATE_DIR"
  chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
  gate_flow u458_seed gate-demo.yaml || { status=1; return 1; }
  setup=$(python3 "$QA_DIR/uat_gym.py" setup S "$(adb shell date +%Y-%m-%d | tr -d '\r')" 30 "Sam Staffdoor" 9876500458 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u458 gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  own=$(python3 "$QA_DIR/uat_gym.py" own-code S 2>&1)
  echo "$own" | grep '^::add-mask::' || true
  own=$(echo "$own" | sed -n 's/^OWNCODE=//p' | tail -1)
  if [ -z "$code" ] || [ -z "$own" ]; then
    log "PART U458 FAILED: the test gym or its owner's sign-in code could not be made (uat_gym.py setup / own-code)"
    python3 "$QA_DIR/uat_gym.py" sign-out S >/dev/null 2>&1 || true
    status=1
    return 1
  fi
  uat_flow uatr458 uat-rel-r458-staff-door.yaml -e "PHONE=98765 00001" -e "PIN=$own" -e "CODE=$code" -e "GYM=QA UAT Gym" || rc=1
  python3 "$QA_DIR/uat_gym.py" sign-out S 2>&1 | sed 's/^/[u458 gym] /' | tee -a "$OUT/timeline.txt"
  [ $rc = 0 ] || status=1
  return $rc
}
# R-517 (owner, 14 Nov 2026: "let the logo of the gym and the name of the gym be bigger, and the logo can be
# tappable"): the Gym tab's header. A FRESH "QA UAT Gym" (slot L; never FORGE1 / RAMS01) with no logo: (a) joined,
# its name is the page title, no logo to tap; then its owner gives it a 2:1 logo (uat_logo.py logo L): (b) the big
# logo and name, a tap opens the logo full size, closed by the X, by Back and by a tap on the dark area. R-1050:
# the old (c), the same at the largest text, is gone. Starts from the demo. Also runs alone with only=u517.
# Pictures rel-r517-*.png.
part_u517() {
  local setup code out rc=0
  export XJ_STATE_DIR="${XJ_STATE_DIR:-${RUNNER_TEMP:-/tmp}/xj-state}"
  mkdir -p "$XJ_STATE_DIR"
  chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
  gate_flow u517_seed gate-demo.yaml || { status=1; return 1; }
  setup=$(python3 "$QA_DIR/uat_gym.py" setup L "$(adb shell date +%Y-%m-%d | tr -d '\r')" 30 "Lata Logo" 9876500517 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u517 gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  if [ -z "$code" ]; then
    log "PART U517 FAILED: the test gym could not be made (uat_gym.py setup)"
    status=1
    return 1
  fi
  if uat_flow uatr517a uat-rel-r517-a-no-logo.yaml -e "CODE=$code" -e "GYM=QA UAT Gym"; then
    out=$(python3 "$QA_DIR/uat_logo.py" logo L 2>&1)
    echo "$out" | sed 's/^/[u517 logo] /' | tee -a "$OUT/timeline.txt"
    if echo "$out" | grep -q '^LOGO='; then
      uat_flow uatr517b uat-rel-r517-b-logo.yaml -e "GYM=QA UAT Gym" || rc=1
    else
      log "PART U517 FAILED: the test gym's logo could not be set (uat_logo.py logo L)"
      rc=1
    fi
  else
    rc=1
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out L 2>&1 | sed 's/^/[u517 gym] /' | tee -a "$OUT/timeline.txt"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F203 (owner, 14 Nov 2026, R-493): "Continue with phone number" on the welcome screen. Store builds ship it OFF;
# the QA build's 'phoneSignIn' stand-in switches it on for this run (mettleup://qa-signin) and answers with a made-up
# result instead of WhatsApp (said on screen). A FRESH "QA UAT Gym" (qa/uat_gym.py slot P; never FORGE1 / RAMS01) is
# the found trainer's gym, so the join screen after setup is the live one. Flow: switched off first, on, Skip, no
# number, not found, found at 2 gyms (trainer + member), Join -> setup -> the gym's join screen -> the Gym tab.
# Its own fresh install (clearState). Also runs alone with only=u203. Pictures rel-f203-*.png.
part_u203() {
  local setup code rc=0
  export XJ_STATE_DIR="${XJ_STATE_DIR:-${RUNNER_TEMP:-/tmp}/xj-state}"
  mkdir -p "$XJ_STATE_DIR"
  chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
  # R-658 (29 Nov 2026): back from WhatsApp the phone sign-in says "Verifying your number…" at once, and 20 s later
  # "We have not got your message yet" with "Open WhatsApp again". A made-up check (qa-signin &wait=1), no server and
  # no test gym, its own fresh install: first, so a failed gym setup below never skips it. Pictures rel-r658-*.png.
  uat_flow uatr658 uat-r658-wa-check.yaml || rc=1
  setup=$(python3 "$QA_DIR/uat_gym.py" setup P "$(adb shell date +%Y-%m-%d | tr -d '\r')" 30 "Pia Phone" 9000000293 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u203 gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  if [ -z "$code" ]; then
    log "PART U203 FAILED: the test gym could not be made (uat_gym.py setup)"
    status=1
    return 1
  fi
  uat_flow uatf203 uat-rel-f203-phone-sign-in.yaml -e "CODE=$code" -e "GYM=QA UAT Gym" || rc=1
  python3 "$QA_DIR/uat_gym.py" sign-out P 2>&1 | sed 's/^/[u203 gym] /' | tee -a "$OUT/timeline.txt"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F239 / R-629 "A gym added you" (owner, 26 Nov 2026): a gym adds a signed-in member's number; the Workout tab says so
# with Join (or Switch) and Not now. The QA build's 'gymAddedYou' stand-in answers mettleup://qa-gymadded without the
# gym server (0100 is tested by supabase/tests/0100). Two FRESH test gyms (qa/uat_gym.py slots G and H, never FORGE1 /
# RAMS01): "QA UAT Gym" to join and "QA Second Gym" to be offered as a switch. Starts from the demo (no gym). Flows:
# e none found = no card; c lapsed + trainer words (Workout and Gym tab); b Not now twice (14 days, then for good);
# a the happy join; d in a gym, the switch screen opens and Back keeps the old gym. Also runs alone with only=u239.
# Pictures rel-f239-*.png.
part_u239() {
  local setup code code2 day rc=0
  export XJ_STATE_DIR="${XJ_STATE_DIR:-${RUNNER_TEMP:-/tmp}/xj-state}"
  mkdir -p "$XJ_STATE_DIR"
  chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
  gate_flow u239_seed gate-demo.yaml || { status=1; return 1; }
  day=$(adb shell date +%Y-%m-%d | tr -d '\r')
  setup=$(python3 "$QA_DIR/uat_gym.py" setup G "$day" 30 "Gia Added" 9000000239 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u239 gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  setup=$(python3 "$QA_DIR/uat_gym.py" setup H "$day" 30 "Gia Added" 9000000240 "QA Second Gym" 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u239 gym 2] /' | tee -a "$OUT/timeline.txt"
  code2=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  if [ -z "$code" ] || [ -z "$code2" ]; then
    log "PART U239 FAILED: the test gyms could not be made (uat_gym.py setup G / H)"
    python3 "$QA_DIR/uat_gym.py" sign-out G >/dev/null 2>&1 || true
    python3 "$QA_DIR/uat_gym.py" sign-out H >/dev/null 2>&1 || true
    status=1
    return 1
  fi
  uat_flow uatf239e uat-rel-f239-e-none.yaml || rc=1
  uat_flow uatf239c uat-rel-f239-c-words.yaml -e "CODE=$code" || rc=1
  uat_flow uatf239b uat-rel-f239-b-not-now.yaml -e "CODE=$code" || rc=1
  if uat_flow uatf239a uat-rel-f239-a-join.yaml -e "CODE=$code"; then
    uat_flow uatf239d uat-rel-f239-d-switch.yaml -e "CODE2=$code2" || rc=1
  else
    rc=1
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out G 2>&1 | sed 's/^/[u239 gym] /' | tee -a "$OUT/timeline.txt"
  python3 "$QA_DIR/uat_gym.py" sign-out H 2>&1 | sed 's/^/[u239 gym 2] /' | tee -a "$OUT/timeline.txt"
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-f239-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-f239-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-630 (29 Nov 2026, privacy: the notice matches what the app really sends). a: the join screen's sharing box starts
# empty, its "i" and "Choose one by one", then a join with all shared. b: the "terms changed" sheet, twice: at the
# run's own font size, then on a SHORT phone (1080x1920 at density 480 = 360x640 dp) at the same font, so its bottom
# buttons are photographed scrolled into view (R-1050: no longer at the largest text). Screen size is put back after.
# A fresh test gym (qa/uat_gym.py slot R). Starts from the demo (no gym). Also runs alone with only=u630.
# Pictures rel-r630-*.png.
part_u630() {
  local setup code day rc=0
  export XJ_STATE_DIR="${XJ_STATE_DIR:-${RUNNER_TEMP:-/tmp}/xj-state}"
  mkdir -p "$XJ_STATE_DIR"
  chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
  gate_flow u630_seed gate-demo.yaml || { status=1; return 1; }
  day=$(adb shell date +%Y-%m-%d | tr -d '\r')
  setup=$(python3 "$QA_DIR/uat_gym.py" setup R "$day" 30 "Rita Share" 9000000630 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|ENDS=|::add-mask::)' | sed 's/^/[u630 gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  if [ -z "$code" ]; then
    log "PART U630 FAILED: the test gym could not be made (uat_gym.py setup R)"
    python3 "$QA_DIR/uat_gym.py" sign-out R >/dev/null 2>&1 || true
    status=1
    return 1
  fi
  if uat_flow uatr630a uat-rel-r630-a-join-box.yaml -e "CODE=$code"; then
    # R-893 G6 (4 Dec 2026): life events on the changed terms sheet (its new fee reminder line): turned sideways and
    # back, Home 10 s and back, the screen off 20 s and on, with the sheet open (pictures feel/r893-l*); flow b checks
    # it is still whole and "Not now" still closes it. Pictures rel-r893-*.png.
    if uat_flow uatr893la uat-rel-r893-life-a.yaml; then
      local rot
      mkdir -p "$OUT/feel" # run 47364148093: part u630 alone had no feel folder, so the mid-event pictures were lost
      rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
      adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
      adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
      adb shell settings put system user_rotation 1; sleep 5; feel_shot r893-l1-sideways
      adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
      sleep 5; feel_shot r893-l1-upright
      adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
      adb shell input keyevent KEYCODE_HOME; sleep 10
      adb exec-out screencap -p > "$OUT/feel/r893-l2-home.png" 2>/dev/null
      adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
      sleep 3; feel_shot r893-l2-back
      adb shell input keyevent KEYCODE_SLEEP; sleep 20
      gate_wake; sleep 3; feel_shot r893-l3-wake
      mkdir -p "$OUT/uat-release"
      for f in l1-sideways l1-upright l2-home l2-back l3-wake; do cp "$OUT/feel/r893-$f.png" "$OUT/uat-release/rel-r893-feel-$f.png" 2>/dev/null || true; done
      uat_flow uatr893lb uat-rel-r893-life-b.yaml || rc=1
    else
      rc=1
    fi
    uat_flow uatr630b uat-rel-r630-b-terms-sheet.yaml -e "BIG=base" || rc=1
    adb shell wm size 1080x1920 >/dev/null 2>&1 || true
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    log "u630 short phone: screen $(adb shell wm size | tr -d '\r' | tail -1), font scale $(adb shell settings get system font_scale | tr -d '\r')"
    uat_flow uatr630short uat-rel-r630-b-terms-sheet.yaml -e "BIG=short" || rc=1
    adb shell wm size reset >/dev/null 2>&1 || true
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  else
    rc=1
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out R 2>&1 | sed 's/^/[u630 gym] /' | tee -a "$OUT/timeline.txt"
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o \( -name "rel-r630-*.png" -o -name "rel-r893-*.png" \) -print 2>/dev/null; find "$PWD" -maxdepth 1 \( -name "rel-r630-*.png" -o -name "rel-r893-*.png" \) 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F56 MettleUp Plus (owner R-461, 12 Nov 2026), remade for R-721 (30 Nov 2026: Plus only from a gym, nothing sold,
# Basic after the free month): the free month's "5 days left" and "has ended" pop-ups (once each, also after the app
# is killed), the Plan page (no price, the active plan marked), the locked charts, Settings "Plan", a gym plan's 7
# extra days and the gym's switch, the PLUS pill (Workout tab only), staff, reset, then the Gym tab's "Connect your
# gym membership" -> Find my gym (made-up answers). Day and facts set by mettleup://qa-plan. Starts from the demo.
# Also runs alone with only=u461. Pictures rel-r461-*.png.
part_u461() {
  local rc=0
  # R-1060: the found answer names the run's shop gym (TCODE); make it first, or a part run alone sends an empty code.
  qa_gym shop || true
  gate_flow u461_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr461 uat-rel-r461-plus.yaml -e TCODE="$TCODE" || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r461-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r461-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-728 (30 Nov 2026): the progress screens say where their numbers come from (D-77, D-79, D-80, C-54). One backup
# made from the phone's day (qa/tools/make_r728_backup.py) is restored on a fresh install; flow a checks Charts (the
# side shoulder note, the Strength score's "Down from ..." line) and Share before and after (older photo always
# Before, the other slot's photo greyed out); flow b opens Ready today by its link (switched off for members since
# R-372). Then a finger taps the biceps and a front shoulder cap on Ready today's drawing (qa/r728_map.py works out
# the place from the drawing's box and the screen density): the line must name the workout the sets came from,
# "Your workout yesterday gave it 6 sets." / "Side shoulders: ... Your workout today gave it 4 sets." (D-79, D-77).
# Also runs alone with only=u728. Pictures rel-r728-*.png and feel/r728-ready-*.png.
part_u728() {
  local rc=0 today now tz dpi w h m t xy want line
  # The phone's own day, clock and offset: today's workout ends two minutes before now (Ready today counts only
  # workouts that have ended), whatever the hour or the profile's time zone (review fix, R-728 G5).
  today=$(adb shell date +%Y-%m-%d | tr -d '\r')
  now=$(adb shell date +%s | tr -d '\r')
  tz=$(adb shell date +%z | tr -d '\r')
  python3 "$QA_DIR/tools/make_r728_backup.py" "$OUT/r728" --today "$today" --now-ms "${now:-0}000" --tz "${tz:-+0000}" > /dev/null || { log "UAT R728 FAILED: the backup file could not be made"; status=1; return 1; }
  adb shell rm -f "/sdcard/Download/qa-r728-progress.zip" >/dev/null 2>&1 || true
  push_fixture "$OUT/r728/qa-r728-progress.zip" "/sdcard/Download/qa-r728-progress.zip"
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R728: phone date $today; downloads: $(wait_media qa-r728 1 20 downloads) of 1 backup file"
  uat_flow uatr728a uat-rel-r728-a-progress.yaml || rc=1
  if uat_flow uatr728b uat-rel-r728-b-ready.yaml; then
    mkdir -p "$OUT/feel"
    dpi=$(adb shell wm density | tr -d '\r' | sed -n 's/^.*density: \([0-9]*\)$/\1/p' | tail -1)
    [ -n "$dpi" ] || dpi=420
    read -r w h <<< "$(adb shell wm size | tr -d '\r' | sed -n 's/^.*size: \([0-9]*\)x\([0-9]*\)$/\1 \2/p' | tail -1)"
    [ -n "$h" ] || { w=1080; h=2400; }
    # The drawing at the top of the page (a check that scrolled may have moved it).
    adb shell input swipe $(( w / 2 )) $(( h * 35 / 100 )) $(( w / 2 )) $(( h * 85 / 100 )) 300 >/dev/null 2>&1 || true
    sleep 1
    for m in biceps front_shoulder; do
      feel_shot "r728-ready-$m-before"
      t=$(feel_tree "r728-ready-$m-before")
      xy=$(python3 "$QA_DIR/r728_map.py" tap "$t" "Body map of which muscles are ready" "$dpi" "$m")
      if [ -z "$xy" ] || [ "$xy" = missing ]; then
        log "UAT R728 FAILED: Ready today's drawing was not in the screen tree (feel/r728-ready-$m-before)"; rc=1; continue
      fi
      adb shell input tap $xy
      sleep 2
      feel_shot "r728-ready-$m"
      if [ "$m" = biceps ]; then want='Biceps: .*Your workout yesterday gave it 6 sets\.'; else want='Side shoulders: .*Your workout today gave it 4 sets\.'; fi
      line=$(python3 "$QA_DIR/r728_map.py" says "$(feel_tree "r728-ready-$m")" "$want")
      log "UAT R728 Ready today, finger on $m at $xy (density $dpi): $line"
      [ "$(adb shell date +%Y-%m-%d | tr -d '\r')" = "$today" ] || log "UAT R728: the phone's day turned during the part (today/yesterday words moved by one day)"
      [ "$line" = missing ] && { log "UAT R728 FAILED: Ready today did not say '$want' (feel/r728-ready-$m.png)"; rc=1; }
    done
  else
    rc=1
  fi
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r728-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r728-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  cp "$OUT"/feel/r728-ready-*.png "$OUT/uat-release/" 2>/dev/null || true
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-702 (C-63, 30 Nov 2026): Save on New exercise after the own-exercise limit pop-up. The free month first (day 5:
# an own exercise saves), then Basic (mettleup://qa-plan?day=31), own exercises until the pop-up, "Not now" -> Save
# works again, Save again -> the pop-up again, "See your plan" and back, "Already in your library", a merge to get
# under the limit, MettleUp Plus from a gym (the QA link; R-721 sells nothing) then back to the form, reset=1.
# Starts from the demo.
# R-721 (owner, 30 Nov 2026): Basic keeps up to 4 routines of the member's own. The demo folder renamed (the
# untouched demo is the app's sample and never counts), so its 6 routines are the member's own, then the
# free month ends (all 6 stay), New routine -> the pop-up, "Not now" makes nothing, "See your plan" -> the Plan
# page, MettleUp Plus through a gym (the QA link) -> New routine opens the editor and the PLUS pill shows, reset.
# Starts from the demo. Runs alone with only=u721. Pictures rel-r721-*.png.
part_u721() {
  local rc=0
  gate_flow u721_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr721 uat-rel-r721-routines.yaml || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r721-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r721-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1133 (F420, 23 Dec 2026): a new routine shows "Save routine" first, with "Start routine" under it. Both are off
# with no exercise; after one exercise "Save routine" goes back to the Workout tab and the routine is there. An existing
# routine (Push Day A) still shows only "Start routine". The flow starts from the demo itself. Runs alone with
# only=u420. Pictures f420-*.png.
part_u420() {
  local rc=0
  uat_flow uatf420 uat-f420-save-routine.yaml || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "f420-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "f420-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-727 (F285, 30 Nov 2026): with "Same routine", an exercise new to a routine reads the latest time anywhere and
# names it. A routine file puts "R727 Arms" (Barbell Curl, done in the demo's Pull Day A) on a fresh demo.
# Also runs alone with only=u727. Pictures rel-r727-*.png.
part_u727() {
  local rc=0
  gate_flow u727_seed gate-demo.yaml || { status=1; return 1; }
  adb shell rm -f /sdcard/Download/qa-r727.forgeai.json >/dev/null 2>&1 || true
  push_fixture "$QA_DIR/fixtures/qa-r727.forgeai.json" /sdcard/Download/qa-r727.forgeai.json
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R727: downloads: $(wait_media qa-r727 1 20 downloads) routine file"
  # G6 life events on the card: flow a finds the curl's "Previous:" line, goes Home 10 s and back; here the phone
  # turns sideways and back, the screen goes off 20 s and on, and the app is killed in the background and opened
  # again by its icon; flow b finds the line again, then discards the workout and runs the Any workout regression.
  mkdir -p "$OUT/uat-release" "$OUT/feel"
  if uat_flow uatr727 uat-rel-r727-previous.yaml; then
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r727-l-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r727-l-upright
    adb shell input keyevent KEYCODE_SLEEP; sleep 20
    gate_wake; sleep 3; feel_shot r727-l-wake
    adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_HOME; sleep 3
    adb shell am kill "$PKG" >/dev/null 2>&1 || true
    sleep 2
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 6
    feel_shot r727-l-reopened
    for f in sideways upright wake reopened; do cp "$OUT/feel/r727-l-$f.png" "$OUT/uat-release/rel-r727-l-$f.png" 2>/dev/null || true; done
    uat_flow uatr727lb uat-rel-r727-life-b.yaml || rc=1
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r727-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r727-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1043 (13 Dec 2026): a hand-written Hevy fixture dated from the PHONE's day ($1 = fixture name, $2 = the day its
# gaps were meant for; tools/shift_hevy_dates.py). qa-r951.csv's fixed 1 Nov 2026 turned 42 days old on 13 Dec: the
# 6-week break rule (R-576) set a lighter start and the box u951/u957 check was gone (owner runs 49051912514,
# 49051917125). Writes $OUT/<name>; R951DAY = the app's short date of the moved 1 Nov workout ("29.Nov"), for the flows.
R951DAY=""
dated_hevy() {
  local today
  today=$(adb shell date +%Y-%m-%d 2>/dev/null | tr -d '\r')
  echo "$today" | grep -q -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' || today=$(date +%Y-%m-%d)
  R951DAY=$(python3 "$QA_DIR/tools/shift_hevy_dates.py" "$QA_DIR/fixtures/$1" "$OUT/$1" --ref "$2" --today "$today" --say 2026-11-01) \
    || { log "FIXTURE DATES FAILED: $1"; cp "$QA_DIR/fixtures/$1" "$OUT/$1"; R951DAY="1.Nov"; }
  log "fixture $1 dated from the phone's day $today (gaps as on $2; 1 Nov 2026 -> ${R951DAY})"
}
# Part UAT, R-951 (9 Dec 2026): F350 (the routine's own number for 8 weeks, then the newest; flow c: a machine
# added during the workout), F349 (the live box on one line, its own name target-box-<exercise>), F230 (the exercise you are doing now is
# marked, and the mark moves on after its last set). Flow a imports qa-r951.csv (Hevy) and the R727 routine file;
# here the phone turns sideways and back, the screen goes off 20 s and on, and the app is killed in the background
# and opened by its icon (G6 life events); flow b checks the workout came back the same, then the Any workout
# regression and clean up. Pictures rel-r951-*.png. Runs alone with only=u951.
part_u951() {
  local rc=0
  gate_flow u951_seed gate-demo.yaml || { status=1; return 1; }
  adb shell rm -f /sdcard/Download/qa-r727.forgeai.json /sdcard/Download/qa-r951.csv >/dev/null 2>&1 || true
  push_fixture "$QA_DIR/fixtures/qa-r727.forgeai.json" /sdcard/Download/qa-r727.forgeai.json
  dated_hevy qa-r951.csv 2026-11-15
  push_fixture "$OUT/qa-r951.csv" /sdcard/Download/qa-r951.csv
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R951: downloads: $(wait_media qa-r951 1 20 downloads) history file, $(wait_media qa-r727 1 20 downloads) routine file"
  mkdir -p "$OUT/uat-release" "$OUT/feel"
  if uat_flow uatr951 uat-rel-r951.yaml -e R951DAY="$R951DAY"; then
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r951-l-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r951-l-upright
    adb shell input keyevent KEYCODE_SLEEP; sleep 20
    gate_wake; sleep 3; feel_shot r951-l-wake
    adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_HOME; sleep 3
    adb shell am kill "$PKG" >/dev/null 2>&1 || true
    sleep 2
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 6
    feel_shot r951-l-reopened
    for f in sideways upright wake reopened; do cp "$OUT/feel/r951-l-$f.png" "$OUT/uat-release/rel-r951-l-$f.png" 2>/dev/null || true; done
    uat_flow uatr951b uat-rel-r951-b.yaml -e R951DAY="$R951DAY" || rc=1
    uat_flow uatr951c uat-rel-r951-c-machine.yaml -e R951DAY="$R951DAY" || rc=1
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r951-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r951-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# Part UAT, R-957 (10 Dec 2026, owner on item 96: "applied everywhere"): the heading "TOTAL OF ALL SETS" on every
# exercise total: the first welcome screen's example card (uat-rel-r957-intro.yaml), See exercises (demo), the workout card's box after the last set and the finish screen's exercise
# list (qa-r951.csv + the R727 routine file, as part u951). Pictures rel-r957-*.png. Runs alone with only=u957.
part_u957() {
  local rc=0
  uat_flow uatr957i uat-rel-r957-intro.yaml || rc=1
  gate_flow u957_seed gate-demo.yaml || { status=1; return 1; }
  adb shell rm -f /sdcard/Download/qa-r727.forgeai.json /sdcard/Download/qa-r951.csv >/dev/null 2>&1 || true
  push_fixture "$QA_DIR/fixtures/qa-r727.forgeai.json" /sdcard/Download/qa-r727.forgeai.json
  dated_hevy qa-r951.csv 2026-11-15
  push_fixture "$OUT/qa-r951.csv" /sdcard/Download/qa-r951.csv
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R957: downloads: $(wait_media qa-r951 1 20 downloads) history file, $(wait_media qa-r727 1 20 downloads) routine file"
  mkdir -p "$OUT/uat-release"
  uat_flow uatr957 uat-rel-r957.yaml || rc=1
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r957-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r957-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-955 + R-1024 (12 Dec 2026): when a lift moves up a weight, and what its box says then. From the demo, a Hevy file
# (qa-r952.csv: Dumbbell Curl 20 kg x 18, 13, 11 and Barbell Curl 30 kg x 12, 12, 12) and the routine file
# qa-r952.forgeai.json; the routine is started and both curls' boxes are photographed, then checked
# (sub-uat-r952-after-target.yaml): the fading Dumbbell Curl holds 20 kg (the owner dropped R-952's fading-sets move
# up, 12 Dec 2026), the Barbell Curl moves up with R-955's words. G6 life events on the open workout (R-955 / R-1024):
# turned sideways and back, Home and back, screen off 20 s and on, the app killed and opened again, each photographed
# and checked for the curl boxes; flow c checks both boxes again and discards. Also runs alone with only=u952.
# Pictures rel-r952-*.png and qa-out/feel/r952-life-*.png; checks in r952-life.txt.
# R-955 / R-1024 G6 life events on the open workout with both curl boxes (part u952, between flows b and c).
part_u952_life() {
  local rc=0 rot s
  mkdir -p "$OUT/feel"
  : > "$OUT/r952-life.txt"
  rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  case "$rot" in 0|1) ;; *) rot=1 ;; esac
  adb shell settings put system user_rotation 1 >/dev/null 2>&1; sleep 5; feel_shot r952-life-sideways
  adb shell settings put system user_rotation 0 >/dev/null 2>&1; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  sleep 5; feel_shot r952-life-upright
  adb shell input keyevent 3 >/dev/null 2>&1; sleep 5
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 6; feel_shot r952-life-home-back
  adb shell input keyevent KEYCODE_SLEEP >/dev/null 2>&1; sleep 20
  gate_wake >/dev/null 2>&1
  sleep 4; feel_shot r952-life-screen-on
  adb shell am force-stop "$PKG" >/dev/null 2>&1; sleep 2
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 12
  adb shell am start -W -a android.intent.action.VIEW -d "mettleup://workout" "$PKG" >/dev/null 2>&1 || true
  sleep 6; feel_shot r952-life-reopened
  # Killed and reopened, the app may open on "Workout in progress" with "Resume workout" (the workout is kept; flow c
  # taps Resume and checks both boxes again), so "reopened" accepts that card too.
  for s in sideways upright home-back screen-on reopened; do
    # The curl CARD itself (its menu button or the held box), never just a "Curl" word: Home's Up next list also
    # names the curl, so a lost workout must not pass.
    if grep -Eq "More for (Dumbbell|Barbell) Curl|Target 860" "$(feel_tree "r952-life-$s")" 2>/dev/null; then
      echo "OK $s: the open workout's curl cards are on screen" >> "$OUT/r952-life.txt"
    elif [ "$s" = reopened ] && grep -q "Resume workout" "$(feel_tree "r952-life-$s")" 2>/dev/null; then
      echo "OK $s: the workout is kept (Workout in progress, Resume workout)" >> "$OUT/r952-life.txt"
    else
      echo "FAIL $s: the curl cards are not on screen" >> "$OUT/r952-life.txt"; rc=1
    fi
  done
  adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  sed 's/^/[r952] /' "$OUT/r952-life.txt" | tee -a "$OUT/timeline.txt"
  [ $rc = 0 ] || log "PART U952 FAILED: a life event lost the open workout (r952-life.txt)"
  return $rc
}
part_u952() {
  local rc=0
  gate_flow u952_seed gate-demo.yaml || { status=1; return 1; }
  adb shell rm -f /sdcard/Download/qa-r952.forgeai.json /sdcard/Download/qa-r952.xlsx >/dev/null 2>&1 || true
  push_fixture "$QA_DIR/fixtures/qa-r952.forgeai.json" /sdcard/Download/qa-r952.forgeai.json
  dated_hevy qa-r952.csv 2026-12-12
  # R-1158: this one import is a real spreadsheet, so a phone run reads one through the app's spreadsheet library.
  python3 "$QA_DIR/tools/csv_to_xlsx.py" "$OUT/qa-r952.csv" "$OUT/qa-r952.xlsx" || log "FIXTURE XLSX FAILED: qa-r952"
  push_fixture "$OUT/qa-r952.xlsx" /sdcard/Download/qa-r952.xlsx
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R952: downloads: $(wait_media qa-r952 2 20 downloads) files"
  mkdir -p "$OUT/uat-release"
  if uat_flow uatr952 uat-rel-r952-b-target.yaml; then
    part_u952_life || rc=1
    uat_flow uatr952c uat-rel-r952-c-after-life.yaml || rc=1
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r952-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r952-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-729 (F293, 30 Nov 2026): a routine file on Basic at 7 exercises of your own asks first, then adds the routines
# without the new ones (named); "Not now" adds nothing; Plus from a gym is never asked.
# Also runs alone with only=u729. Pictures rel-r729-*.png.
part_u729() {
  local rc=0
  gate_flow u729_seed gate-demo.yaml || { status=1; return 1; }
  adb shell rm -f /sdcard/Download/qa-r729.forgeai.json >/dev/null 2>&1 || true
  push_fixture "$QA_DIR/fixtures/qa-r729.forgeai.json" /sdcard/Download/qa-r729.forgeai.json
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R729: downloads: $(wait_media qa-r729 1 20 downloads) routine file"
  uat_flow uatr729 uat-rel-r729-import-limit.yaml || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r729-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r729-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-750 (F249, 30 Nov 2026): a swap during a workout offers "Use my <old exercise> numbers" (ON). Lateral Raise ->
# Seated Lateral Raise shows the old numbers and grey starting weights; the switch off leaves a blank card; Bench
# Press -> Dumbbell Bench Press names the reps only (R-1043/R-1050: no largest-text pass). Also runs alone with
# only=u750. Pictures rel-r750-*.png.
part_u750() {
  local rc=0
  gate_flow u750_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr750 uat-rel-r750-swap.yaml || rc=1
  # G6 life events on a carried card: flow a swaps with the switch on and goes Home 10 s and back; here the phone
  # turns sideways and back, the screen goes off 20 s and on, it stays offline 10 minutes and the app is killed in
  # the background and opened again; flow b checks the line and discards the workout.
  mkdir -p "$OUT/uat-release"
  if uat_flow uatr750la uat-rel-r750-life-a.yaml; then
    mkdir -p "$OUT/feel"
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r750-l-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r750-l-upright
    adb shell input keyevent KEYCODE_SLEEP; sleep 20
    gate_wake; sleep 3; feel_shot r750-l-wake
    adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
    # Offline and left open 10 minutes (the carried line and hints live in the phone's own workout draft, never
    # online), then the app killed in the background the way Android does it and opened again from the launcher.
    adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
    sleep 600; gate_wake; sleep 3; feel_shot r750-l-offline-10min
    adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
    adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am kill "$PKG"; sleep 3
    log "UAT R750: app process after the kill: '$(adb shell pidof "$PKG" | tr -d '\r')' (empty = stopped)"
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 10; feel_shot r750-l-after-kill
    for f in sideways upright wake offline-10min after-kill; do cp "$OUT/feel/r750-l-$f.png" "$OUT/uat-release/rel-r750-l-$f.png" 2>/dev/null || true; done
    uat_flow uatr750lb uat-rel-r750-life-b.yaml || rc=1
  else
    rc=1
  fi
  # Largest-text pass removed (owner hard rule 13 Dec 2026: no large-text tests; no-large-text-tests).
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r750-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r750-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-781 / R-782 G6 (2 Dec 2026): the life events and the items the first G6 runs left open, on both cards' screens.
# Shared life-event steps (as part_u750): r78_turn turns the phone sideways and back (a picture each way); r78_home
# goes Home 10 s and opens the app again from the launcher; r78_sleep turns the screen off 20 s and on again.
r78_turn() {  # $1 = picture prefix
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot "$1-sideways"
  adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
  sleep 5; feel_shot "$1-upright"
  adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
}
r78_home() {
  adb shell input keyevent KEYCODE_HOME; sleep 10
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 5
}
r78_sleep() {
  adb shell input keyevent KEYCODE_SLEEP; sleep 20
  gate_wake; sleep 3
}
r78_offline() {  # $1 = picture name: offline and left open 10 minutes, then a picture, then online again
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  sleep 600; gate_wake; sleep 3; feel_shot "$1"
}
r78_online() {
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
  sleep 5
}
r78_kill() {  # killed in the background the way Android does it, then opened again from the launcher
  adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am kill "$PKG"; sleep 3
  log "UAT R78x: app process after the kill: '$(adb shell pidof "$PKG" | tr -d '\r')' (empty = stopped)"
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 10
}
r78_rpc() { curl -s -X POST "$inv_url/rest/v1/rpc/$1" -H "apikey: $inv_key" -H "Content-Type: application/json" -d "$2"; }
# R-781 (one gate QR): a fresh ONLINE gym with one roster member (+91 98765 00002), as part INV-f. The member joins it
# (checkin-f1.yaml), opens the gate's Join link again: the "already in" card must not check in by itself, through the
# feedback sheet, a turn, Home and back and the screen off. Then "Check in now" is the FIRST check-in of the day (the
# number question, the desk's yes) and the back arrow leaves the page; the link again: "already checked in", no number
# box. The answer stays through a turn, the screen off, 10 minutes offline; killed and reopened, the app opens
# normally. Runs alone with only=u781. Pictures rel-r781-*.png and feel/r781-*.png in qa-out/uat-release/.
part_u781() {
  local rc=0 g sess code gid body pushed
  gate_flow u781_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release" "$OUT/feel"
  g=$(r78_rpc gym_create_online '{"p_gym_name":"QA Check-in Gym","p_name":"QA Owner","p_phone":"9876500001"}')
  sess=$(printf '%s' "$g" | python3 -c "import json,sys;print(json.load(sys.stdin).get('sessionKey',''))" 2>/dev/null)
  code=$(printf '%s' "$g" | python3 -c "import json,sys;print(json.load(sys.stdin).get('joinCode',''))" 2>/dev/null)
  gid=$(printf '%s' "$g" | python3 -c "import json,sys;print(json.load(sys.stdin).get('gymId',''))" 2>/dev/null)
  if [ -z "$code" ] || [ -z "$sess" ]; then
    status=1
    log "PART U781 FAILED: could not make the online test gym ($(printf '%s' "$g" | head -c 120))"
    return 1
  fi
  [ -n "${GITHUB_ACTIONS:-}" ] && echo "::add-mask::$sess"
  printf '%s' "$sess" | python3 "$QA_DIR/qa_gyms.py" register U781 "$code" "QA Check-in Gym" session 2>&1 | sed 's/^/[qa gyms] /' | tee -a "$OUT/timeline.txt"
  body=$(python3 -c "
import json, sys, uuid
key, gym = sys.argv[1], sys.argv[2]
m = {'id': 'qa-roster-1', 'gymId': gym, 'fullName': 'QA Roster Member', 'phone': '+919876500002', 'email': None,
     'gender': None, 'dateOfBirth': None, 'address': None, 'emergencyName': None, 'emergencyPhone': None,
     'joinedOn': '2026-10-01', 'photoUri': None, 'notes': None, 'batch': None, 'archived': False,
     'appUserId': None, 'createdAt': 1, 'updatedAt': 1}
print(json.dumps({'p_key': key, 'p_base': 0, 'p_records': [{'k': 'member', 'id': m['id'], 'd': m}], 'p_push_id': str(uuid.uuid4())}))
" "$sess" "$gid" 2>/dev/null)
  pushed=$(r78_rpc crm_push "$body")
  log "UAT R781: online gym $code (roster push answered: $(printf '%s' "$pushed" | head -c 60))"
  inv_open "https://forgeai.aakashpahuja.in/j/$code"
  uat_flow uatr781j checkin-f1.yaml -e CODE="$code" || { status=1; return 1; }
  # The card, the feedback sheet, then the card after each life event: still there, nothing checked in.
  inv_open "https://forgeai.aakashpahuja.in/j/$code"
  uat_flow uatr781a uat-rel-r781-a-card.yaml -e SHOT=rel-r781-a1-card -e FEEDBACK=yes || rc=1
  r78_turn r781-card
  uat_flow uatr781b1 uat-rel-r781-a-card.yaml -e SHOT=rel-r781-b1-card-after-turn -e FEEDBACK=no || rc=1
  r78_home
  uat_flow uatr781b2 uat-rel-r781-a-card.yaml -e SHOT=rel-r781-b2-card-after-home -e FEEDBACK=no || rc=1
  r78_sleep
  uat_flow uatr781b3 uat-rel-r781-a-card.yaml -e SHOT=rel-r781-b3-card-after-screen-off -e FEEDBACK=no || rc=1
  # The first check-in of the day through "Check in now", then the back arrow.
  uat_flow uatr781c uat-rel-r781-c-first.yaml -e CI_URL="$inv_url" -e CI_APIKEY="$inv_key" -e CI_OWNER_KEY="$sess" || rc=1
  # The link again: no second check-in.
  inv_open "https://forgeai.aakashpahuja.in/j/$code"
  uat_flow uatr781d uat-rel-r781-d-again.yaml || rc=1
  r78_turn r781-result
  uat_flow uatr781e1 uat-rel-r781-e-result.yaml -e SHOT=rel-r781-e1-result-after-turn || rc=1
  r78_sleep
  uat_flow uatr781e2 uat-rel-r781-e-result.yaml -e SHOT=rel-r781-e2-result-after-screen-off || rc=1
  # Offline on purpose: the app's "our server address ... failed" line is expected in these parts' own logs only.
  for f in UATR781E3 UATR781F; do printf '%s\t%s\n' "$f" 'our server address .* failed|Chain validation failed|SSLHandshakeException' >> "$OUT/expected-errors.txt"; done
  r78_offline r781-result-offline-10min
  uat_flow uatr781e3 uat-rel-r781-e-result.yaml -e SHOT=rel-r781-e3-result-offline-10min || rc=1
  r78_online
  r78_kill
  uat_flow uatr781f uat-rel-r781-f-reopened.yaml || rc=1
  for f in card-sideways card-upright result-sideways result-upright result-offline-10min; do cp "$OUT/feel/r781-$f.png" "$OUT/uat-release/rel-r781-l-$f.png" 2>/dev/null || true; done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r781-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r781-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R781: $(find "$OUT/uat-release" -name 'rel-r781-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-788 (OWNER-INBOX F306): a new member types the body area into the workout's exercise search ("back", the
# Hindi "peeth", "legs", "core") and sees that area's exercises; an exact name stays first. Runs alone with
# only=u788. Then G6 life events on the "back" list (turn, Home, screen off, offline 10 minutes, killed and
# reopened). Pictures rel-r788-*.png.
part_u788() {
  local rc=0
  gate_flow u788_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release"
  uat_flow uatr788 uat-rel-r788-search.yaml || rc=1
  # G6 life events on the "back" list: turned, Home and back, screen off, offline 10 minutes, killed and reopened.
  if [ "$rc" = 0 ] && uat_flow uatr788b uat-rel-r788-b-back.yaml; then
    mkdir -p "$OUT/feel"
    r78_turn r788-back
    uat_flow uatr788c1 uat-rel-r788-c-still.yaml -e SHOT=rel-r788-c1-after-turn || rc=1
    r78_home
    uat_flow uatr788c2 uat-rel-r788-c-still.yaml -e SHOT=rel-r788-c2-after-home || rc=1
    r78_sleep
    uat_flow uatr788c3 uat-rel-r788-c-still.yaml -e SHOT=rel-r788-c3-after-screen-off || rc=1
    r78_offline r788-back-offline-10min
    uat_flow uatr788c4 uat-rel-r788-c-still.yaml -e SHOT=rel-r788-c4-offline-10min || rc=1
    r78_online
    r78_kill
    uat_flow uatr788d uat-rel-r788-d-reopened.yaml -e SHOT=rel-r788-d-reopened-after-kill || rc=1
    for f in back-sideways back-upright back-offline-10min; do cp "$OUT/feel/r788-$f.png" "$OUT/uat-release/rel-r788-l-$f.png" 2>/dev/null || true; done
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r788-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r788-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R788: $(find "$OUT/uat-release" -name 'rel-r788-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-782 (gate QR to unlocked app). R-1060 (D24) removed the "Connect your gym" page and its flows (code box, life
# events); its old link now lands on the Gym tab door (part u891). Killed and reopened, no connect page. Then the
# run's shop gym is joined from its invite link: the verify pop-up stays through Home and back, the screen off and a
# turn; its "Verify with WhatsApp" with the QA stand-in "not on the list" answer shows the pop-up's own words; killed
# and reopened, the app opens normally with no pop-up. Runs alone with only=u782. Pictures rel-r782-*.png.
part_u782() {
  local rc=0 f
  gate_flow u782_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release" "$OUT/feel"
  r78_kill
  uat_flow uatr782c1 uat-rel-r782-c-reopened.yaml -e SHOT=rel-r782-c1-reopened-after-kill || rc=1
  # The verify pop-up after a join.
  if qa_gym shop; then
    inv_open "'mettleup://qa-plan?find=none'"
    inv_open "https://forgeai.aakashpahuja.in/j/$TCODE"
    if uat_flow uatr782d uat-rel-r782-d-join.yaml; then
      r78_home
      uat_flow uatr782e1 uat-rel-r782-e-popup.yaml -e SHOT=rel-r782-e1-popup-after-home || rc=1
      r78_sleep
      uat_flow uatr782e2 uat-rel-r782-e-popup.yaml -e SHOT=rel-r782-e2-popup-after-screen-off || rc=1
      r78_turn r782-popup
      uat_flow uatr782e3 uat-rel-r782-e-popup.yaml -e SHOT=rel-r782-e3-popup-after-turn || rc=1
      uat_flow uatr782f uat-rel-r782-f-result.yaml || rc=1
    else
      rc=1
    fi
    inv_open "'mettleup://qa-plan?find=off'"
    r78_kill
    uat_flow uatr782g uat-rel-r782-c-reopened.yaml -e SHOT=rel-r782-g1-reopened-no-popup || rc=1
  else
    rc=1
  fi
  for f in popup-sideways popup-upright; do cp "$OUT/feel/r782-$f.png" "$OUT/uat-release/rel-r782-l-$f.png" 2>/dev/null || true; done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r782-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r782-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R782: $(find "$OUT/uat-release" -name 'rel-r782-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-782 G6 (3 Dec 2026): the controls and answers part u782 does not drive. (R-1060 removed the "Connect your gym"
# page, so its scan check (h) went with it: the Gym tab door's scan button is part u878's.) After a join with the stand-in "not on the list": the pop-up's answer, Try
# again, Skip; then the stand-in "found" answer and its Join button (i). Then the brand gym's link: the switch shows
# the pop-up again and its close X closes it (j). Runs alone with only=u782b. Pictures rel-r782-h*, i*, j*.
part_u782b() {
  local rc=0
  gate_flow u782b_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release"
  if qa_gym shop && qa_gym brand; then
    inv_open "'mettleup://qa-plan?find=none'"
    inv_open "https://forgeai.aakashpahuja.in/j/$TCODE"
    if uat_flow uatr782bd uat-rel-r782-d-join.yaml; then
      uat_flow uatr782i uat-rel-r782-i-results.yaml -e TCODE="$TCODE" || rc=1
    else
      rc=1
    fi
    inv_open "'mettleup://qa-plan?find=off'"
    inv_open "https://forgeai.aakashpahuja.in/j/$BCODE"
    uat_flow uatr782j uat-rel-r782-j-close-x.yaml -e BCODE="$BCODE" || rc=1
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r782-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r782-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R782b: $(find "$OUT/uat-release" -name 'rel-r782-[ij]*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1060 (approved onboarding prototype; D16, D24). This part used to photograph R-891's "Connect with my phone
# number" on the Connect your gym page; that page is gone (its link redirects to the Gym tab), so the part now shows
# its replacement: the Gym tab door for a member with no gym and "Verify with my phone number" -> Find my gym (the
# number box, no gym found with Recommend / Try another number / Not now, and a found gym's join screen straight
# away). Light and dark at normal text (R-1050: no largest text). The old link lands on the door. Runs alone with
# only=u891 (the part keeps its name so the whole run's shards stay as they are). Pictures rel-r1060-*.png.
part_u891() {
  local rc=0 was look
  gate_flow u891_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release"
  if ! qa_gym shop; then status=1; return 1; fi
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  adb shell settings put system font_scale 1.0 >/dev/null 2>&1 || true
  for look in light dark; do
    if [ "$look" = dark ]; then adb shell cmd uimode night yes >/dev/null 2>&1 || true; else adb shell cmd uimode night no >/dev/null 2>&1 || true; fi
    sleep 3
    log "UAT R1060 door: look $look"
    uat_flow "uatr1060_$look" uat-rel-r1060-door.yaml -e SHOT="rel-r1060-$look" -e TCODE="$TCODE" || rc=1
  done
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1060-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1060-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1060 door: $(find "$OUT/uat-release" -name 'rel-r1060-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-917 (owner-approved prototype, 5 Dec 2026): a NEW phone with the gym's code waiting. (a) scenario A: the welcome
# opens on the gym's join screen first, "Join gym", "Verify your gym membership", the made-up answer "found" ->
# "Opening <gym>…" -> the Gym tab; (d) scenario D: the same with "not on the list" -> (R-950) Change, Skip for now,
# Skip backup?, the setup questions, the Workout tab, the Gym tab's verify button. Each starts from a fresh
# install (the flow clears the app); (l) life events on both screens. Runs alone with only=u917. Pictures rel-r917-*.png.
part_u917() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow uatr917a uat-rel-r917-a-welcome-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=found -e SHOT=rel-r917-a || rc=1
    # R-966 (F360): the number proven on that made-up WhatsApp check is now in Profile's "Mobile number" box.
    uat_flow uatr966c uat-rel-r966-profile-number.yaml -e SHOT=rel-r917-r966-c || rc=1
    # R-966 (F358, F361): Play's gym code from an OLD tap (500 h before the install) -> the normal welcome; from a
    # fresh tap (1 h) -> the gym's join screen. The QA launch link stands in for Play (qaReferrerFromUrl).
    uat_flow uatr966a uat-rel-r966-referrer.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e AGO=500 -e EXPECT=welcome -e SHOT=rel-r917-r966-stale || rc=1
    uat_flow uatr966b uat-rel-r966-referrer.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e AGO=1 -e EXPECT=join -e SHOT=rel-r917-r966-fresh || rc=1
    uat_flow uatr917d uat-rel-r917-a-welcome-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=none -e SHOT=rel-r917-d || rc=1
    # (c) G6 regression (7 Dec 2026): the verify screen's controls from the Gym tab card (empty number, back arrow,
    # Verify later), still on scenario D's phone and made-up answer (pictures rel-r917-c-*).
    uat_flow uatr917c uat-rel-r917-controls.yaml || rc=1
    # (k) G5 design match (7 Dec 2026): scenario D again with the phone in dark mode (the app follows it), for the
    # dark half of the prototype comparison (pictures rel-r917-dk-*). The phone's light mode is put back after.
    adb shell cmd uimode night yes >/dev/null 2>&1 || true
    sleep 2
    uat_flow uatr917dk uat-rel-r917-a-welcome-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=none -e SHOT=rel-r917-dk || rc=1
    adb shell cmd uimode night no >/dev/null 2>&1 || true
    sleep 2
    inv_open "'mettleup://qa-plan?find=off'"
    # (l) life events (G6, 6 Dec 2026; R-1059 on the Quiet join): the Quiet join turned sideways and back, Home and
    # back, the app killed on it, Android Back on it = Verify later, the Gym tab door turned (uat-rel-r917-life.yaml,
    # in stages; pictures rel-r917-life-*). The app is portrait-only: Android is told to ignore that while turned (as part_r783_life).
    local rot life=(-e TCODE="$TCODE" -e TGYM="$TGYM" -e SHOT=rel-r917-life)
    rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    r917_turn() {  # $1 = 1 sideways, 0 upright
      if [ "$1" = 1 ]; then
        adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
        adb shell settings put system user_rotation 1 >/dev/null 2>&1
      else
        adb shell settings put system user_rotation 0 >/dev/null 2>&1
        adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
      fi
      sleep 5
    }
    uat_flow uatr917l1 uat-rel-r917-life.yaml "${life[@]}" -e STAGE=join || rc=1
    r917_turn 1
    uat_flow uatr917l2 uat-rel-r917-life.yaml "${life[@]}" -e STAGE=join-turned -e TURN=sideways || rc=1
    r917_turn 0
    uat_flow uatr917l3 uat-rel-r917-life.yaml "${life[@]}" -e STAGE=join-turned -e TURN=upright || rc=1
    uat_flow uatr917l4 uat-rel-r917-life.yaml "${life[@]}" -e STAGE=home-verify || rc=1
    r917_turn 1
    uat_flow uatr917l5 uat-rel-r917-life.yaml "${life[@]}" -e STAGE=verify-turned -e TURN=sideways || rc=1
    r917_turn 0
    uat_flow uatr917l6 uat-rel-r917-life.yaml "${life[@]}" -e STAGE=verify-turned -e TURN=upright || rc=1
    adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
    adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
    adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r917-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r917-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R917: $(find "$OUT/uat-release" -name 'rel-r917-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1014 (ledger ON-C): the Gym tab card for a person whose join request the desk declined. From a fresh install
# linked by the made-up "found" answer (uat-rel-r917-a-welcome-join.yaml), then the QA link's made-up Gym tab answer
# (mettleup://qa-plan?mship=..., QA builds only): (1) declined, the app opened from the home screen; (2) the desk
# reopened it: waiting again; (3) declined again, then offline: the kept card with "No internet"; (4) online, no plan
# yet: "Become a member" opens the app's plan choice. Runs alone with only=u1014. Pictures rel-r1014-*.png.
part_u1014() {
  local rc=0
  mkdir -p "$OUT/uat-release"
  if qa_gym shop; then
    uat_flow uatr1014j uat-rel-r917-a-welcome-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=found -e SHOT=rel-r1014-0 || rc=1
    uat_flow uatr1014d uat-r1014-declined.yaml -e TGYM="$TGYM" -e STAGE=declined -e SHOT=rel-r1014-1 || rc=1
    uat_flow uatr1014w uat-r1014-declined.yaml -e TGYM="$TGYM" -e STAGE=reopened -e SHOT=rel-r1014-2 || rc=1
    uat_flow uatr1014d2 uat-r1014-declined.yaml -e TGYM="$TGYM" -e STAGE=declined -e SHOT=rel-r1014-3 || rc=1
    # onboarding-signup-fixes task 5.3: online, a cold start answers the stand-in's once-only sign-in ask (uat1aoff below).
    uat_flow uat1aprep uat-1a-more.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e STAGE=prep || rc=1
    # TF-230: the cold start above drops the made-up answer (membershipQa.ts keeps it in memory only), so its online read
    # kept the real server answer and nothing was left for the offline stage. Say "declined" again, so the phone keeps it.
    uat_flow uatr1014d3 uat-r1014-declined.yaml -e TGYM="$TGYM" -e STAGE=declined -e SHOT=rel-r1014-3b || rc=1
    # Offline on purpose: the app's "our server address ... failed" line is expected in this flow's own log only.
    printf '%s\t%s\n' UATR1014O 'our server address .* failed' >> "$OUT/expected-errors.txt"
    adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
    adb shell svc wifi disable >/dev/null 2>&1 || true
    adb shell svc data disable >/dev/null 2>&1 || true
    # R-1043: a come-back re-reads the card at most once a minute (membershipRecheck.ts FOREGROUND_RECHECK_MS). The
    # offline stage's come-back came 40 s after the second declined stage's, so no read ran and the kept line never
    # showed (owner run 49051917125: a pull in the after-failure look brought it at once). Wait past that minute.
    sleep 65
    # onboarding-signup-fixes task 5.3: offline, the app started afresh shows the kept card at once (D9). Before uatr1014o:
    # a red flow ends the part's try, and uatr1014o carries the app bug TF-121 (try-out 50751425813).
    printf '%s\t%s\n' UAT1AOFF 'our server address .* failed' >> "$OUT/expected-errors.txt"
    uat_flow uat1aoff uat-1a-more.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e STAGE=offline || rc=1
    { find "$OUT" -path "$OUT/uat-release" -prune -o -name "uat-1a-2*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "uat-1a-2*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
    uat_flow uatr1014o uat-r1014-declined.yaml -e TGYM="$TGYM" -e STAGE=offline -e SHOT=rel-r1014-4 || rc=1
    adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
    adb shell svc wifi enable >/dev/null 2>&1 || true
    adb shell svc data enable >/dev/null 2>&1 || true
    # Run 48945088545: 8 s was not enough; part N's first server calls went out before the emulator's internet was
    # back and timed out ("our server address ... failed (no answer)"). Wait until Android has a default network
    # again (up to 60 s), then let it settle, so part N runs online as a member would after the signal returns.
    local net_i net_now=""
    for net_i in $(seq 1 30); do
      net_now=$(adb shell dumpsys connectivity 2>/dev/null | tr -d '\r' | grep -m1 -E '^ *Active default network:' || true)
      echo "$net_now" | grep -q -E 'Active default network: *[0-9]' && break
      sleep 2
    done
    log "UAT R1014: back online after offline part: '${net_now:-no answer}' (try $net_i)"
    sleep 10
    uat_flow uatr1014n uat-r1014-declined.yaml -e TGYM="$TGYM" -e STAGE=noplan -e SHOT=rel-r1014-5 || rc=1
    inv_open "'mettleup://qa-plan?mship=off&find=off'"
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1014-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1014-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R1014: $(find "$OUT/uat-release" -name 'rel-r1014-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-795 G5 (5 Dec 2026): the coach's "Delete this?" card on the QA build (the coach is off for members; the link
# mettleup://qa-plan?coach=cards opens it here only, src/ai/qaCoach.ts). From the demo data: the card waiting, after
# Delete, Remove on a card whose routine is gone ("Already deleted"), after Keep, a long name written like an order,
# a meal gone before the card opened. Then life events on the open chat: sideways and back, Home and back (the coach
# line must stay). Runs alone with only=u795 (owner profile). Pictures rel-r795-*
# and qa-out/feel/r795-* (with screen trees for the screen facts pass).
part_u795() {
  local rc=0 s
  mkdir -p "$OUT/uat-release" "$OUT/feel"
  gate_flow u795_seed gate-demo.yaml || { status=1; return 1; }
  uat_flow uatr795 uat-rel-r795-coach-delete-card.yaml || rc=1
  feel_shot r795-end
  # Life events: the chat must still show the coach's line after each.
  : > "$OUT/r795-life.txt"
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot r795-sideways
  adb shell settings put system user_rotation 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  sleep 5; feel_shot r795-upright
  adb shell input keyevent 3 >/dev/null 2>&1; sleep 5
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 6; feel_shot r795-home-back
  for s in sideways upright home-back; do
    if grep -q "Nothing is deleted until\|Already deleted\|Kept your workout\|Tap Delete below\|Deleted routine\|Removed " "$(feel_tree "r795-$s")" 2>/dev/null; then
      echo "OK $s: the coach chat and its cards are still on screen" >> "$OUT/r795-life.txt"
    elif [ "$s" = sideways ] && grep -q "Ask your coach anything" "$(feel_tree "r795-$s")" 2>/dev/null; then
      # Sideways the chat list is a strip and the emulator's own "See and do more" tip covers it (runs 47559715149,
      # 47568866617): the coach screen is still open; upright and home-back check the cards themselves.
      echo "OK $s: the coach screen is still open (the list is a strip sideways; the cards are checked upright)" >> "$OUT/r795-life.txt"
    else
      echo "FAIL $s: the coach chat is not on screen" >> "$OUT/r795-life.txt"; rc=1
    fi
  done
  sed 's/^/[r795] /' "$OUT/r795-life.txt" | tee -a "$OUT/timeline.txt"
  # Dark look (G5, 6 Dec 2026): the phone turns dark, the link writes fresh cards, and the ask state is photographed
  # (the red Delete button's words must read on the dark red). The phone's own setting is put back after.
  local was
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  adb shell cmd uimode night yes >/dev/null 2>&1 || true
  sleep 4
  adb shell am start -a android.intent.action.VIEW -d "mettleup://qa-plan?coach=cards" "$PKG" >/dev/null 2>&1 || true
  sleep 8; feel_shot r795-dark-ask
  adb shell input swipe 540 1600 540 700 400 >/dev/null 2>&1; sleep 2; feel_shot r795-dark-lower
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  cp "$OUT/feel/r795-"*.png "$OUT/uat-release/" 2>/dev/null || true
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r795-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r795-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R795: $(find "$OUT/uat-release" -name 'rel-r795-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-878 G6 (3 Dec 2026): the gym scanner's other doors and the photo screens on this emulator, which has NO camera
# (-camera-back none, no front camera). (b) the Gym tab's "Join your gym" card -> scanner -> no-camera line -> Close
# back to the card; (c) Progress photos and the profile photo, camera ALLOWED, "Take a photo" -> "This phone has no
# camera MettleUp can use..." (never "try again"); (d) a gym joined (the run's shop gym, verify pop-up off) -> Gym
# tab "Check in" -> no-camera line -> Close back; (e, last: it wipes the app) the welcome step's "Scan the poster" ->
# its no-camera line with the code box. u782b covers the "Connect your gym" door. Runs alone with only=u878.
# Pictures rel-r878-[bcde]*.png.
# R-878 G6 life events (3 Dec 2026): on a no-camera screen, turn the phone sideways and back, then Home and back.
# The line `$2` (a piece of it with no apostrophe: the screen tree writes those as entities) must still be on screen
# after each event. Pictures qa-out/feel/r878-<name>-{open,sideways,upright,home-back}.png; checks in r878-life.txt.
r878_life() {  # $1 = name, $2 = text that must stay on screen
  local rc=0 rot s
  mkdir -p "$OUT/feel"
  rot=$(adb shell settings get system accelerometer_rotation 2>/dev/null | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  sleep 2; feel_shot "r878-$1-open"
  adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot "r878-$1-sideways"
  adb shell settings put system user_rotation 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  sleep 5; feel_shot "r878-$1-upright"
  adb shell input keyevent 3 >/dev/null 2>&1; sleep 5
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  sleep 6; feel_shot "r878-$1-home-back"
  for s in open sideways upright home-back; do
    if grep -qF "$2" "$(feel_tree "r878-$1-$s")" 2>/dev/null; then
      echo "OK $1 $s: '$2' on screen" >> "$OUT/r878-life.txt"
    else
      echo "FAIL $1 $s: '$2' not on screen" >> "$OUT/r878-life.txt"; rc=1
    fi
  done
  adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  cp "$OUT/feel/r878-$1-"*.png "$OUT/uat-release/" 2>/dev/null || true
  return $rc
}
part_u878() {
  local rc=0
  gate_flow u878_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release"
  : > "$OUT/r878-life.txt"
  uat_flow uatr878b uat-rel-r878-b-gym-tab.yaml || rc=1
  # The join scanner (no gym yet) by its link, then its life events; Back closes it.
  inv_open "forgeai://scan"
  r878_life scan "to enter your gym" || rc=1
  adb shell input keyevent 4 >/dev/null 2>&1; sleep 2
  inv_open "forgeai://photos"
  uat_flow uatr878c uat-rel-r878-c-photos.yaml || rc=1
  # The flow ends on Progress photos with the no-camera line and its gallery button.
  r878_life photos "does not have a working camera" || rc=1
  if qa_gym shop; then
    inv_open "'mettleup://qa-plan?find=off'"
    uat_flow uatr878d uat-rel-r878-d-checkin.yaml -e "CODE=$TCODE" -e "GYM=$TGYM" || rc=1
    # The check-in scanner (a gym joined) by its link, then its life events; Back closes it.
    inv_open "forgeai://scan"
    r878_life checkin "Ask the front desk to check you in instead" || rc=1
    adb shell input keyevent 4 >/dev/null 2>&1; sleep 2
  else
    log "UAT R878: the shop gym could not be made, so the Check in door was not driven"
    rc=1
  fi
  uat_flow uatr878e uat-rel-r878-e-welcome.yaml || rc=1
  # The flow ends on the welcome step's no-camera card.
  r878_life welcome "so type your gym" || rc=1
  sed 's/^/[r878] /' "$OUT/r878-life.txt" | tee -a "$OUT/timeline.txt"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r878-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r878-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R878: $(find "$OUT/uat-release" -name 'rel-r878-[bcde]*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-862 G5/G6 (3 Dec 2026, Apple rule 5.1.2(i)): the AI line on both help boxes, right above Send (finding A: with the
# keyboard up the sheet used to show only Speak, the box and Send). The round button's sheet, then with the keyboard
# up (the line and Send must both be on screen), then G6 life events with the sheet open: turned sideways and back,
# Home 10 s and back (each time the sheet must still be open and, keyboard up again, show the line and Send), then
# Settings -> "Help and feedback" with the keyboard up and at Send. Nothing is sent. Runs alone with only=u862.
# Pictures rel-r862-*.png (sideways/upright as rel-r862-l-*.png).
part_u862() {
  local rc=0 f
  gate_flow u862_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release" "$OUT/feel"
  if uat_flow uatr862 uat-rel-r862-help.yaml; then
    r78_turn r862-sheet
    uat_flow uatr862c1 uat-rel-r862-still.yaml -e SHOT=rel-r862-c1-sheet-after-turn || rc=1
    r78_home
    uat_flow uatr862c2 uat-rel-r862-still.yaml -e SHOT=rel-r862-c2-sheet-after-home || rc=1
  else
    rc=1
  fi
  uat_flow uatr862s uat-rel-r862-settings.yaml || rc=1
  for f in sheet-sideways sheet-upright; do cp "$OUT/feel/r862-$f.png" "$OUT/uat-release/rel-r862-l-$f.png" 2>/dev/null || true; done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r862-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r862-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R862: $(find "$OUT/uat-release" -name 'rel-r862-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-862 G5 mate_no_bio (3 Dec 2026, Apple rule 1.2): the real gym mate page, pictured. No test gym has a second
# member who shares, so the QA build's 'mateSample' stand-in (src/shop/mateQaSample.ts) answers ONE made-up mate id
# with a bio, photos, body weight, workout notes and a phone number in the data, read by the live parser. The phone
# joins the run's own shop gym (the page opens only with a gym joined), then at the run's own font (R-1050: no longer
# the largest text) flow uat-rel-r862-mate opens the page, checks it is the made-up mate, scrolls to the very bottom
# and FAILS if any of those private fields shows. Runs alone with only=u862m (profile owner: the small phone).
# Pictures rel-r862-m*.png.
part_u862m() {
  local rc=0
  gate_flow u862m_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/uat-release"
  if qa_gym shop && uat_flow uatr862m0 sub-join-gym.yaml -e "CODE=$TCODE" -e "NAME=QA Member" -e "GYM=$TGYM"; then
    log "UAT R862 mate: font scale $(adb shell settings get system font_scale | tr -d '\r'), density $(adb shell wm density | tr -d '\r' | tail -1)"
    uat_flow uatr862m uat-rel-r862-mate.yaml || rc=1
  else
    rc=1
  fi
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r862-m*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r862-m*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT R862 mate: $(find "$OUT/uat-release" -name 'rel-r862-m*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-775 (D-66, tracker T125, 1 Dec 2026): a plank countdown rings "Time's up" at zero with MettleUp in the background,
# and the set is saved with its full time on return. Flow a starts a 20 s countdown and goes Home; here the phone
# waits past zero, Android's own notification list must hold "Time's up" (only the system alert can ring with the app
# away), the shade is photographed, and flow b opens the app again: Plank set 1 complete, no countdown left open.
# Also runs alone with only=u775. Pictures rel-r775-*.png, feel/r775-*.png, r775-notifications.txt.
# Showing notifications only: the dump's archive of taken-off ones (mArchive) is cut away first.
r775_count() { sed '/mArchive=/,$d' "$OUT/$1" 2>/dev/null | grep "android.title" | grep -c "Time's up" || true; }
# One round: $1 = round name (home | lock), $2 = the key that sends the app away mid-hold. Round "lock" turns the
# screen off with the app open: its screen timer may still reach zero there, so the alert must ring then too (G5-A1).
r775_round() {
  local tag=$1 key=$2 rc=0 n f
  uat_flow "uatr775a$tag" uat-rel-r775-hold-a.yaml || return 1
  adb shell input keyevent "$key"
  sleep 35
  gate_dump "r775-notifications-$tag.txt"
  n=$(r775_count "r775-notifications-$tag.txt")
  if [ "${n:-0}" -ge 1 ]; then
    log "UAT R775 ($tag): \"Time's up\" posted with the app away (${n} record(s) in r775-notifications-$tag.txt)"
  else
    rc=1
    log "UAT R775 FAILED ($tag): no \"Time's up\" in Android's notification list 35 s after $key (r775-notifications-$tag.txt)"
  fi
  if [ "$tag" = lock ]; then
    adb shell input keyevent KEYCODE_WAKEUP; sleep 2; feel_shot r775-lockscreen
    cp "$OUT/feel/r775-lockscreen.png" "$OUT/uat-release/rel-r775-4-lockscreen-lock.png" 2>/dev/null || true
    adb shell wm dismiss-keyguard >/dev/null 2>&1 || true; sleep 2
  else
    adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
    sleep 2; feel_shot r775-shade
    adb shell cmd statusbar collapse >/dev/null 2>&1 || true
    cp "$OUT/feel/r775-shade.png" "$OUT/uat-release/rel-r775-4-shade-home.png" 2>/dev/null || true
  fi
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 8
  uat_flow "uatr775b$tag" uat-rel-r775-hold-b.yaml || rc=1
  # Saved = the alert is taken off (G2 B11): none may be left in the list for the member to tap later.
  gate_dump "r775-after-$tag.txt"
  n=$(r775_count "r775-after-$tag.txt")
  if [ "${n:-0}" -eq 0 ]; then
    log "UAT R775 ($tag): no \"Time's up\" left once the set is saved"
  else
    rc=1
    log "UAT R775 FAILED ($tag): \"Time's up\" still in the list after the save (r775-after-$tag.txt)"
  fi
  find "$OUT/part-uatr775a$tag" "$OUT/part-uatr775b$tag" -name "rel-r775-*.png" 2>/dev/null | while read -r f; do
    cp "$f" "$OUT/uat-release/$(basename "$f" .png)-$tag.png" 2>/dev/null
  done
  return $rc
}
part_u775() {
  local rc=0 QA_ONE_TRY_PART=u775  # machine-wait: maestro() reads it (one-try rule, R-1069)
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  gate_flow u775_seed gate-demo.yaml || { status=1; return 1; }
  # Android 13+: a fresh install has no notification permission until asked; a member who said Allow is the case here.
  adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
  r775_round home KEYCODE_HOME || rc=1
  r775_round lock KEYCODE_SLEEP || rc=1
  r775_turn || rc=1
  r775_kill || rc=1
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-775 G6 (3 Dec 2026), the life events the first rounds left open. Round "turn": the countdown running, the phone
# turned sideways and back with the app in front; it reaches zero in front of the member (pictures feel/r775-t*),
# flow b sees the set saved at 0:20 and no "Time's up" may be left in Android's list. Round "kill": the countdown
# running, Home, the app's process killed as Android does it; "Time's up" must still be posted (the alert is the
# system's), and on reopen the app opens normally (design note: the hold itself is lost then, accepted); the open
# workout is thrown away. Pictures rel-r775-t*/-k*.png, r775-notifications-kill.txt, r775-after-turn.txt.
r775_turn() {
  local rc=0 rot n
  uat_flow uatr775aturn uat-rel-r775-hold-a.yaml || return 1
  rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 3; feel_shot r775-t1-sideways
  adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
  sleep 3; feel_shot r775-t2-upright
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  sleep 25; feel_shot r775-t3-after-zero
  uat_flow uatr775bturn uat-rel-r775-hold-b.yaml || rc=1
  gate_dump "r775-after-turn.txt"
  n=$(r775_count "r775-after-turn.txt")
  if [ "${n:-0}" -eq 0 ]; then
    log "UAT R775 (turn): the countdown reached zero in front of the member; no \"Time's up\" left in the list"
  else
    rc=1; log "UAT R775 FAILED (turn): \"Time's up\" left in the list after a countdown that ended in the app (r775-after-turn.txt)"
  fi
  for f in t1-sideways t2-upright t3-after-zero; do cp "$OUT/feel/r775-$f.png" "$OUT/uat-release/rel-r775-$f.png" 2>/dev/null || true; done
  find "$OUT/part-uatr775bturn" -name "rel-r775-*.png" 2>/dev/null | while read -r f; do cp "$f" "$OUT/uat-release/$(basename "$f" .png)-turn.png" 2>/dev/null; done
  return $rc
}
r775_kill() {
  local rc=0 n
  uat_flow uatr775akill uat-rel-r775-hold-a.yaml || return 1
  adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am kill "$PKG"; sleep 2
  log "UAT R775 (kill): app process after the kill: '$(adb shell pidof "$PKG" | tr -d '\r')' (empty = stopped)"
  sleep 30
  gate_dump "r775-notifications-kill.txt"
  n=$(r775_count "r775-notifications-kill.txt")
  if [ "${n:-0}" -ge 1 ]; then
    log "UAT R775 (kill): \"Time's up\" posted with the app's process gone (${n} record(s))"
  else
    rc=1; log "UAT R775 FAILED (kill): no \"Time's up\" 30 s after the app's process was killed mid-hold (r775-notifications-kill.txt)"
  fi
  adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
  sleep 2; feel_shot r775-k1-shade
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 10
  feel_shot r775-k2-reopened
  gate_dump "r775-after-kill.txt"
  log "UAT R775 (kill): after reopening, \"Time's up\" records still showing: $(r775_count r775-after-kill.txt) (information)"
  uat_flow uatr775kz sub-workout-fresh.yaml || rc=1
  for f in k1-shade k2-reopened; do cp "$OUT/feel/r775-$f.png" "$OUT/uat-release/rel-r775-$f.png" 2>/dev/null || true; done
  return $rc
}
# R-731 (C-64, 30 Nov 2026): a workout left open with the APP CLOSED pauses itself. uat-a1.yaml ticks a set; then
# Home, the app's process killed (as Android does), the phone's clock 75 minutes on: the live card must say
# "Paused · ..." with no "Complete set" and its time must stand still (read twice, 10 s apart). Opened again,
# the app shows the same pause and "Count it" (uat-rel-r731-idle-closed.yaml runs uat-a2.yaml).
# Also runs alone with only=u731. Pictures rel-r731-*.png, feel/r731-*.png.
r731_clock() { grep -oE 'text="[0-9]{1,2}:[0-9]{2}(:[0-9]{2})?"' "$1" 2>/dev/null | head -1 | cut -d'"' -f2; }
# R-919: the paused card's time in words ("stopped after 2 min") as the shade shows it, and where its title sits.
r919_words() { grep -oE 'workout timer stopped after [0-9]+( h)?( [0-9]+ min| min)?' "$1" 2>/dev/null | head -1; }
r919_title_at() { grep -oE 'text="Workout paused"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' "$1" 2>/dev/null | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '[],' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
# TF-657 (1 Jan 2027): one "clear" of the PIN did nothing, the PIN page stayed on top, and U731 and the six parts after
# it were red on a green app. The lock goes away for sure: clear it, then type the PIN, then sleep and wake, and look.
r731_locked() { [ -n "$(adb shell dumpsys window 2>/dev/null | grep -m1 -o 'isKeyguardShowing=true')" ]; }
r731_unlock() {
  local i
  for i in 1 2 3 4 5 6; do
    echo "try $i: $(adb shell locksettings clear --old 1111 2>&1 | tr -d '\r' | head -1)" >> "$OUT/u731-unlock.txt"
    adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
    sleep 2
    r731_locked || { log "UAT R731: the phone is unlocked (try $i)"; return 0; }
    adb shell input text 1111 >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_ENTER >/dev/null 2>&1 || true
    sleep 3
    r731_locked || continue  # the PIN opened it: the next round takes the PIN itself away
    adb shell input keyevent KEYCODE_SLEEP >/dev/null 2>&1 || true
    sleep 1
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    sleep 2
  done
  log "UAT R731: the phone is still locked after 6 tries (u731-unlock.txt)"
  return 1
}
part_u731() {
  local rc=0 auto t0 h0 off i c1 c2 f QA_ONE_TRY_PART=u731  # machine-wait: maestro() reads it (one-try rule, R-1069)
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  gate_flow u731_a1 uat-a1.yaml || { status=1; return 1; }
  adb shell input keyevent KEYCODE_HOME
  sleep 3
  # R-731 G6 (5 Dec 2026): the phone also goes in the pocket: off the charger, screen off, then Android's deep
  # sleep (Doze) forced, so the card's alarm must come through Doze, as on a real phone between sets.
  adb shell dumpsys battery unplug >/dev/null 2>&1 || true
  # R-731 G5 (coordinator, 5 Dec 2026): a real lock screen, so the picture shows what the member sees at a glance.
  # 1111 is a throwaway PIN on this cloud emulator only; cleared again below and at the end.
  adb shell locksettings set-pin 1111 > "$OUT/u731-lock.txt" 2>&1 || true
  log "UAT R731: lock screen PIN set on the test emulator: $(tr -d '
' < "$OUT/u731-lock.txt" | head -1)"
  adb shell input keyevent KEYCODE_SLEEP
  sleep 2
  adb shell dumpsys deviceidle force-idle > "$OUT/u731-doze.txt" 2>&1 || true
  log "UAT R731: screen off and Doze: $(adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -m1 -oE 'mWakefulness=[A-Za-z]+'), deviceidle: $(tr -d '\r' < "$OUT/u731-doze.txt" | head -1)"
  # R-890: keep the app's alarms (the card's idle alarm is com.forgeai.rest.LIVE_IDLE) before the kill and after
  # the clock jump, so a card that does not pause shows whether its alarm was ever set. Evidence only.
  # R-896: a member who just ticked a set has the app in the "active" standby bucket; a fresh emulator install may
  # sit lower, where Android holds alarms back past their window. Put it where a real member's app is.
  adb shell am set-standby-bucket "$PKG" active >/dev/null 2>&1 || true
  adb shell dumpsys alarm > "$OUT/u731-alarm-before.txt" 2>/dev/null || true
  log "UAT R731: app alarms before the kill: $(grep -c "$PKG" "$OUT/u731-alarm-before.txt" 2>/dev/null) line(s) name the app; app process: $(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true)"
  adb shell am kill "$PKG" >/dev/null 2>&1 || true
  sleep 2
  log "UAT R731: app process after am kill: '$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r' || true)' (empty = gone)"
  adb logcat -c 2>/dev/null || true
  auto=$(adb shell settings get global auto_time 2>/dev/null | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  t0=$(uat_clock_now); h0=$(date +%s); off=$(( t0 - h0 ))
  if uat_clock_set $(( t0 + 75 * 60 )); then
    log "UAT R731: app closed, the phone's clock moved 75 min on: $(adb shell date | tr -d '\r')"
    # The card's alarm is inexact (setAndAllowWhileIdle, WorkoutCard.armIdle). R-896: Android may deliver an inexact
    # alarm up to 0.75 x (trigger - when set), at most 1 h, after its trigger. armIdle sets it at the last set for
    # IDLE_MS (60 min) later, so up to 45 min late; the clock is 75 min on, the trigger 15 min past, so it may still
    # come up to 30 min (1800 s) after the jump (the green rerun paused at ~110 s, red runs not within 180 s).
    # Wait for the pause itself, checked every 10 s, up to 1860 s; scripts/ci/alarm_wait_lint.py refuses less.
    for i in $(seq 1 186); do
      adb shell dumpsys notification --noredact > "$OUT/u731-notif.txt" 2>/dev/null
      # R-919: the card says why it paused ("No sets for an hour, ..."), no button.
      python3 "$QA_DIR/notif.py" live-paused "$OUT/u731-notif.txt" "No sets for an hour, so your workout timer stopped after " "Complete set" > "$OUT/u731-check.txt" 2>&1 && break
      sleep 10
    done
    log "UAT R731: $(cat "$OUT/u731-check.txt") (after ~$(( i * 10 )) s)"
    adb shell dumpsys alarm > "$OUT/u731-alarm-after.txt" 2>/dev/null || true
    log "UAT R731: app alarms after the jump: $(grep -c "$PKG" "$OUT/u731-alarm-after.txt" 2>/dev/null) line(s) name the app (u731-alarm-before/after.txt)"
    grep -q ': ok$' "$OUT/u731-check.txt" || { uat_fail U731 "the live card did not pause itself with the app closed (u731-notif.txt)"; rc=1; }
    log "UAT R731: still asleep when the card was read: $(adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -m1 -oE 'mWakefulness=[A-Za-z]+'), $(adb shell dumpsys deviceidle get deep 2>/dev/null | tr -d '\r' | head -1)"
    # Out of the pocket: Doze ends, the screen wakes on the lock screen (picture), then the lock is put away.
    adb shell dumpsys deviceidle unforce >/dev/null 2>&1 || true
    adb shell dumpsys battery reset >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_WAKEUP
    sleep 3
    feel_shot r731-lock-paused
    log "UAT R731: lock screen showing for the picture: $(adb shell dumpsys window 2>/dev/null | tr -d '
' | grep -m1 -oE 'mShowingLockscreen=[a-z]+|isKeyguardShowing=[a-z]+|mDreamingLockscreen=[a-z]+')"
    r731_unlock || true
    adb shell cmd statusbar expand-notifications
    sleep 3
    feel_shot r731-shade-paused-1
    sleep 10
    feel_shot r731-shade-paused-2
    # R-919: paused, the card shows no ticking clock; the time trained is in its sentence, the same 10 s later.
    c1=$(r919_words "$(feel_tree r731-shade-paused-1)"); c2=$(r919_words "$(feel_tree r731-shade-paused-2)")
    if [ -n "$c1" ] && [ "$c1" = "$c2" ]; then
      log "UAT R731: the paused card says '$c1', the same 10 s later"
    else
      uat_fail U731 "the paused card's words were missing or changed: '$c1' then '$c2' (feel/r731-shade-paused-*)"; rc=1
    fi
    # Review B3: the card's own clock (forge_live_time) is hidden while paused: no such view in the shade.
    if grep -q 'forge_live_time' "$(feel_tree r731-shade-paused-2)" 2>/dev/null; then
      uat_fail U731 "the paused card still shows its clock (forge_live_time in feel/r731-shade-paused-2)"; rc=1
    else
      log "UAT R731: the paused card shows no clock (no forge_live_time view in the shade)"
    fi
    # R-919: opened (a swipe down on its title), the whole sentence shows. Picture for the eye check.
    f=$(r919_title_at "$(feel_tree r731-shade-paused-2)")
    if [ -n "$f" ]; then
      set -- $f
      adb shell input swipe "$1" "$2" "$1" $(( $2 + 400 )) 300
      sleep 2
    else
      log "UAT R731: the paused card's title was not found to open it (picture taken as is)"
    fi
    feel_shot r731-shade-paused-open
    adb shell cmd statusbar collapse >/dev/null 2>&1 || true
    adb logcat -d -s ForgeRest:I > "$OUT/u731-logcat.txt" 2>/dev/null || true
    log "UAT R731: card log: $(grep -c 'paused itself' "$OUT/u731-logcat.txt") 'paused itself' line(s)"
    uat_flow uatr731 uat-rel-r731-idle-closed.yaml || rc=1
  else
    uat_fail U731 "the phone's clock could not be moved (uat-clock-set.txt)"; rc=1
  fi
  adb shell dumpsys deviceidle unforce >/dev/null 2>&1 || true
  adb shell dumpsys battery reset >/dev/null 2>&1 || true
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  r731_unlock || { uat_fail U731 "the test's own PIN is still on the phone (u731-unlock.txt)"; rc=1; }
  uat_clock_set $(( $(date +%s) + off )) || uat_fail U731 "the phone's clock could not be put back (uat-clock-set.txt)"
  [ -n "$auto" ] && [ "$auto" != "null" ] && adb shell settings put global auto_time "$auto" >/dev/null 2>&1
  { find "$OUT" -path "$OUT/uat-release" -prune -o \( -name "rel-r731-*.png" -o -name "ua-0*.png" \) -print 2>/dev/null; find "$PWD" -maxdepth 1 \( -name "rel-r731-*.png" -o -name "ua-0*.png" \) 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-763 (D-24, 30 Nov 2026): gym reminders and the plan-ends card act only on a FRESH copy of the plan (48 hours).
# Before, the phone set reminders up to 60 days ahead from the plan it kept, so a member who renewed at the desk still
# got "Your plan ends tomorrow" and "Your plan ended". A fresh member joins the test gym (plan ends in 4 days) and the
# Workout tab says so (flows 1, 7, 8, as part ugym). Then, reading the app's "[Forge] gym reminders set:" log line:
#  1. no plan reminder is set past 48 hours of the read: no plan_ends_today (4 days away), no plan_ended;
#  2. life events with a fresh copy: Home 10 s and back, sideways and back, the app killed and opened: the card stays;
#  3. the phone offline and its clock 49 hours on: the copy is too old and the gym cannot be asked, so no card;
#  4. clock back, online, the desk renews the plan (uat_gym.py renew, 30 days): opened again, the card goes and the
#     reminders set again hold no plan reminder at all.
# Also runs alone with only=u763. Pictures rel-r763-*.png (uat-release/), feel/r763-*.png.
r763_set() { adb logcat -d -s ReactNativeJS:V 2>/dev/null | tr -d '\r' | grep -o 'gym reminders set: [^'"'"']*' | tail -n 1; }
part_u763() {
  local rc=0 today lastday setup code ends auto t0 h0 off set1 set2 set3
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  today=$(adb shell date +%Y-%m-%d | tr -d '\r')
  lastday=$(python3 "$QA_DIR/tools/make_uat_hevy.py" "$OUT/qa-uat-hevy.csv" --today "$today")
  adb shell rm -f /sdcard/Download/qa-uat-hevy.csv >/dev/null 2>&1 || true
  push_fixture "$OUT/qa-uat-hevy.csv" /sdcard/Download/qa-uat-hevy.csv
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "downloads: $(wait_media qa-uat-hevy 1 20 downloads) UAT Hevy history file (last day $lastday)"
  uat_flow uatr763_seed uat-rel-1-seed.yaml || { status=1; return 1; }
  export XJ_STATE_DIR="${XJ_STATE_DIR:-${RUNNER_TEMP:-/tmp}/xj-state}"
  mkdir -p "$XJ_STATE_DIR"
  chmod 700 "$XJ_STATE_DIR" 2>/dev/null || true
  setup=$(python3 "$QA_DIR/uat_gym.py" setup U "$today" 4 "Uma Desk" 9876500031 2>&1)
  echo "$setup" | grep '^::add-mask::' || true
  echo "$setup" | grep -vE '^(CODE=|::add-mask::)' | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
  code=$(echo "$setup" | sed -n 's/^CODE=//p' | tail -1)
  ends=$(echo "$setup" | sed -n 's/^ENDS=//p' | tail -1)
  if [ -z "$code" ] || [ -z "$ends" ]; then
    uat_fail U763 "the test gym could not be made (uat_gym.py setup)"
    return 1
  fi
  adb logcat -c >/dev/null 2>&1 || true
  uat_flow uatr763_join uat-rel-7-gym-checkin.yaml -e "CODE=$code" -e "GYM=QA UAT Gym" || { status=1; return 1; }
  python3 "$QA_DIR/uat_gym.py" confirm U +919876500031 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
  uat_flow uatr763_plan uat-rel-8-gym-plan.yaml -e "GYM=QA UAT Gym" -e "ENDS=$ends" || { status=1; return 1; }
  sleep 5
  # 1. Fresh copy: what the phone set.
  set1=$(r763_set)
  log "UAT R763 1: plan ends $ends; the phone set: ${set1:-no reminders line}"
  if [ -z "$set1" ]; then
    uat_fail U763 "1: the gym reminders were never set after the plan was read (no 'gym reminders set' line)"; rc=1
  elif echo "$set1" | grep -qE 'plan_ends_today|plan_ended'; then
    uat_fail U763 "1: a plan reminder is set more than 48 hours past the read: $set1"; rc=1
  else
    log "UAT R763 1 PASSED: no plan reminder past 48 hours of the read"
  fi
  # 2. Life events with a fresh copy: the card stays.
  adb shell input keyevent KEYCODE_HOME; sleep 10
  uat_flow uatr763_home uat-rel-r763-card.yaml -e "ENDS=$ends" -e "SHOT=rel-r763-1-back-from-home" || rc=1
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot r763-sideways
  adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
  sleep 5; feel_shot r763-upright
  adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
  adb shell input keyevent KEYCODE_HOME; sleep 3
  adb shell am kill "$PKG" >/dev/null 2>&1 || true
  sleep 2
  uat_flow uatr763_kill uat-rel-r763-card.yaml -e "ENDS=$ends" -e "SHOT=rel-r763-2-after-app-killed" || rc=1
  # 3. Old copy, offline: no card. The phone is offline on purpose here, so the app's "[ForgeErr] our server
  # address ... failed (no answer)" line is expected in this part's own logs only (qa_report.py; run 46501693267).
  printf '%s\t%s\n' UATR763 'our server address .* failed' >> "$OUT/expected-errors.txt"
  adb shell input keyevent KEYCODE_HOME; sleep 3
  adb shell am kill "$PKG" >/dev/null 2>&1 || true
  adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 1
  adb shell svc wifi disable >/dev/null 2>&1 || true
  adb shell svc data disable >/dev/null 2>&1 || true
  auto=$(adb shell settings get global auto_time 2>/dev/null | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  t0=$(uat_clock_now); h0=$(date +%s); off=$(( t0 - h0 ))
  if uat_clock_set $(( t0 + 49 * 3600 )); then
    log "UAT R763 3: offline, the phone's clock 49 hours on: $(adb shell date | tr -d '\r')"
    adb logcat -c >/dev/null 2>&1 || true
    uat_flow uatr763_old uat-rel-r763-no-card.yaml -e "SHOT=rel-r763-3-old-copy-offline" || rc=1
    sleep 3
    set2=$(r763_set)
    log "UAT R763 3: the phone set: ${set2:-nothing new}"
    if echo "$set2" | grep -q 'plan_'; then
      uat_fail U763 "3: a plan reminder was set from a copy older than 48 hours: $set2"; rc=1
    fi
  else
    uat_fail U763 "3: the phone's clock could not be moved (uat-clock-set.txt)"; rc=1
  fi
  uat_clock_set $(( $(date +%s) + off )) || uat_fail U763 "the phone's clock could not be put back (uat-clock-set.txt)"
  [ -n "$auto" ] && [ "$auto" != "null" ] && adb shell settings put global auto_time "$auto" >/dev/null 2>&1
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || adb shell settings put global airplane_mode_on 0
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
  sleep 10
  # 4. The desk renews: the card goes and the plan reminders with it.
  if python3 "$QA_DIR/uat_gym.py" renew U "Uma Desk" 30 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt" | grep -q 'RENEWED'; then
    adb shell input keyevent KEYCODE_HOME; sleep 3
    adb shell am kill "$PKG" >/dev/null 2>&1 || true
    adb logcat -c >/dev/null 2>&1 || true
    uat_flow uatr763_renew uat-rel-r763-no-card.yaml -e "SHOT=rel-r763-4-after-desk-renewal" || rc=1
    sleep 5
    set3=$(r763_set)
    log "UAT R763 4: after the desk renewal the phone set: ${set3:-no reminders line}"
    if [ -z "$set3" ]; then
      uat_fail U763 "4: the reminders were not set again after the desk renewal"; rc=1
    elif echo "$set3" | grep -q 'plan_'; then
      uat_fail U763 "4: a plan reminder from the old plan is still set after the desk renewal: $set3"; rc=1
    else
      log "UAT R763 4 PASSED: after the desk renewal no plan reminder is set"
    fi
  else
    uat_fail U763 "4: the desk could not renew the plan (uat_gym.py renew)"; rc=1
  fi
  python3 "$QA_DIR/uat_gym.py" sign-out U 2>&1 | sed 's/^/[uat gym] /' | tee -a "$OUT/timeline.txt"
  for f in sideways upright; do cp "$OUT/feel/r763-$f.png" "$OUT/uat-release/rel-r763-l-$f.png" 2>/dev/null || true; done
  { find "$OUT" -path "$OUT/uat-release" -prune -o \( -name "rel-r763-*.png" -o -name "rel-8*.png" \) -print 2>/dev/null; find "$PWD" -maxdepth 1 \( -name "rel-r763-*.png" -o -name "rel-8*.png" \) 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# Also runs alone with only=u702. Pictures rel-r702-*.png.
# R-708 G6 (3 Dec 2026): the first flow stops with the limit pop-up up; with it up the phone is turned sideways and
# back and goes Home 10 s and back (uat-rel-r708-life.yaml checks the pop-up's words after each, pictures
# rel-r708-l*.png and feel/r708-*), then uat-rel-r702-limit-b.yaml goes on from the pop-up ("Not now" ...).
part_u702() {
  local rc=0 rot
  gate_flow u702_seed gate-demo.yaml || { status=1; return 1; }
  if uat_flow uatr702 uat-rel-r702-limit.yaml; then
    mkdir -p "$OUT/feel"
    rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r708-l1-sideways
    uat_flow uatr708l1a uat-rel-r708-life.yaml -e SHOT=rel-r708-l1-sideways || rc=1
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r708-l1-upright
    uat_flow uatr708l1b uat-rel-r708-life.yaml -e SHOT=rel-r708-l1-upright-again || rc=1
    adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_HOME; sleep 10
    adb exec-out screencap -p > "$OUT/feel/r708-l2-home.png" 2>/dev/null
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 2; feel_shot r708-l2-back-at-once
    uat_flow uatr708l2 uat-rel-r708-life.yaml -e SHOT=rel-r708-l2-back-from-home || rc=1
    uat_flow uatr702b uat-rel-r702-limit-b.yaml || rc=1
  else
    rc=1
  fi
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o \( -name "rel-r702-*.png" -o -name "rel-r708-*.png" \) -print 2>/dev/null; find "$PWD" -maxdepth 1 \( -name "rel-r702-*.png" -o -name "rel-r708-*.png" \) 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  for f in l1-sideways l1-upright l2-home l2-back-at-once; do cp "$OUT/feel/r708-$f.png" "$OUT/uat-release/rel-r708-feel-$f.png" 2>/dev/null || true; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-482 (owner, 13 Nov 2026: "build all 5"): the Up next muscle tips judge the ROUTINES. Five backup files made from
# the phone's day (qa/tools/make_r482_backups.py) are restored on a fresh install, one per flow: (a) tip 1 "None of
# your routines trains your calves..." Add, Undo, Add, the routine, a restart; (b) the owner's own case (calf raise in
# Legs, Up next Pull 2): no tip; (c) "I skip this on purpose", a restart, Settings brings it back; (d) tip 2 "Your
# routines give your hamstrings 3 sets a week and your quads 12..." Swap, Undo, Swap; (e) a plan first done 10 days
# ago: no tip; (f) Settings -> Muscle tips off: no tip, on: back; (g) R-483, shoulders count direct work only: bench +
# incline and one side raise -> "Your routines give your shoulders 3 sets a week and your chest 11..." Swap, Undo, Swap.
# Also runs alone with only=u482. Pictures rel-r482-*.png.
part_u482() {
  local rc=0 today f fl
  today=$(adb shell date +%Y-%m-%d | tr -d '\r')
  python3 "$QA_DIR/tools/make_r482_backups.py" "$OUT/r482" --today "$today" > /dev/null || { log "UAT R482 FAILED: the backup files could not be made"; status=1; return 1; }
  for f in ppl own swap new shoulder; do
    adb shell rm -f "/sdcard/Download/qa-r482-$f.zip" >/dev/null 2>&1 || true
    push_fixture "$OUT/r482/qa-r482-$f.zip" "/sdcard/Download/qa-r482-$f.zip"
  done
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R482: phone date $today; downloads: $(wait_media qa-r482 5 20 downloads) of 5 backup files"
  for fl in a-add b-own-case c-skip d-swap e-new-plan f-setting-off g-shoulder; do
    uat_flow "uatr482${fl%%-*}" "uat-rel-r482-$fl.yaml" || rc=1
  done
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r482-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r482-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-484 (13 Nov 2026): an older backup whose followed plan has no start day saved keeps its place in Up next
# (Pull 2, "Week 3"), also after a restart; it used to restart at the first routine, "Week 1". The backup file
# comes from the same maker as R-482 (qa/tools/make_r482_backups.py). Also runs alone with only=u484.
# Pictures rel-r484-*.png.
part_u484() {
  local rc=0 today f
  today=$(adb shell date +%Y-%m-%d | tr -d '\r')
  python3 "$QA_DIR/tools/make_r482_backups.py" "$OUT/r484" --today "$today" > /dev/null || { log "UAT R484 FAILED: the backup file could not be made"; status=1; return 1; }
  adb shell rm -f "/sdcard/Download/qa-r484-nostart.zip" >/dev/null 2>&1 || true
  push_fixture "$OUT/r484/qa-r484-nostart.zip" "/sdcard/Download/qa-r484-nostart.zip"
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R484: phone date $today; downloads: $(wait_media qa-r484 1 20 downloads) of 1 backup file"
  uat_flow uatr484a uat-rel-r484-a-no-start.yaml || rc=1
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r484-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r484-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1300 (openspec/changes/phone-small-faults-2, point 2): a backup with "Workout reminders" on, brought back on a phone
# where Android's pop-up question is not answered yet. The flow says no to it; the permission is given back here, red or
# green. Settings closes first: the flow taps "Open settings" and goes one Back. The backup file comes from the maker of
# R-482. Also runs alone with only=u1300. Pictures rel-r1300-*.png.
part_u1300() {
  local rc=0 today QA_ONE_TRY_PART=u1300  # one try (NO_RETRY): maestro() reads it (R-1069)
  today=$(adb shell date +%Y-%m-%d | tr -d '\r')
  python3 "$QA_DIR/tools/make_r482_backups.py" "$OUT/r1300" --today "$today" > /dev/null || { log "UAT R1300 FAILED: the backup file could not be made"; status=1; return 1; }
  adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
  adb shell rm -f "/sdcard/Download/qa-r1300-reminders.zip" >/dev/null 2>&1 || true
  push_fixture "$OUT/r1300/qa-r1300-reminders.zip" "/sdcard/Download/qa-r1300-reminders.zip"
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "UAT R1300: downloads: $(wait_media qa-r1300 1 20 downloads) of 1 backup file"
  uat_flow uatr1300 uat-rel-r1300-restore.yaml || rc=1
  adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
  adb shell pm clear-permission-flags "$PKG" android.permission.POST_NOTIFICATIONS user-set user-fixed >/dev/null 2>&1 || true
  adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/u1300-grant.txt" 2>&1 || true
  [ "$(uat_notif)" = "true" ] || { log "PART U1300 FAILED: the notification permission could not be given back ($(tr -d '\r' < "$OUT/u1300-grant.txt"))"; rc=1; }
  # R-1277 (F5b, F5c): the same member shares a routine, and Android holds MettleUp back. Taken away again, red or green.
  if [ "$rc" = 0 ]; then
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    adb shell appops set "$PKG" RUN_ANY_IN_BACKGROUND ignore >/dev/null 2>&1 || true
    uat_flow uatr1300b uat-rel-r1300-b-share-and-battery.yaml || rc=1
    adb shell appops set "$PKG" RUN_ANY_IN_BACKGROUND allow >/dev/null 2>&1 || true
    adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
  fi
  mkdir -p "$OUT/uat-release"
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r1300-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r1300-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# F194 (owner R-352, 5 Nov 2026): Settings -> Plates and bars -> "Machine and cable steps". Flow a: a cable
# lift at the top of its reps (50 kg x 20 x 3), the new line on its default, saved as a routine. The phone
# clock then moves one day on (the Target reads only workouts before today) and flow b checks the Target
# with each choice mid-workout: Learn 52.5 kg, 5 kg 55 kg (never 52.5), 2.5 kg 52.5 kg, Learn again.
# Also runs alone with only=u194 (a fresh install with the demo). Pictures rel-f194-*.png.
part_u194() {
  local rc=0 now
  uat_flow uatf194 uat-rel-f194-a-history.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || true
  log "UAT F194 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (one day on)"
  uat_flow uatf194b uat-rel-f194-b-steps.yaml || rc=1
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT F194: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-1414 (owner, 29 Dec 2026): the small plates are off, so a cable goes from 50 to 55 kg, never 52.5: flow a of F194 (its
# history), the phone clock one day on, then uat-rel-r1414-plates.yaml. In the fence (ALONE_PARTS, only=u1414) until 2 clean
# runs in a row; then it moves to GATE_PARTS and a shard. Pictures rel-r1414-*.png.
part_u1414() {
  local rc=0 now
  uat_flow uatr1414a uat-rel-f194-a-history.yaml || { status=1; return 1; }
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || true
  log "UAT R-1414: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (one day on)"
  uat_flow uatr1414 uat-rel-r1414-plates.yaml || rc=1
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-366 (owner, 5 Nov 2026): a reps-only Pull-Up names last time's total when beaten. Also runs alone
# with only=u366 (a fresh install with the demo). Pictures rel-r366-*.png.
part_u366() {
  local rc=0 now
  uat_flow uatr366 uat-rel-r366-reps.yaml || return 1
  # The Target reads only workouts before today: move the phone clock one day on for today's workout.
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || true
  log "UAT R-366 b: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (one day on)"
  uat_flow uatr366b uat-rel-r366-b-today.yaml || rc=1
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT R-366: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-792 (D-05 slice 1, 5 Dec 2026): one rule for "more, same or less than previous" on the finish screen.
# Flow a (fresh install + demo) finishes bench 100 kg x 10; the phone's date moves ONE day on so flow b's
# first empty workout compares with it, each later one with the one just before it (TF-031): 98 kg reads "About the
# same as previous" (no reason line), 100.5 kg "+25 kg more than previous" with "Mostly Barbell Bench Press: 2.5 kg
# heavier.", 90 kg "Lighter" (10.5 kg lighter than 100.5).
# On a qa-before-* tag (the old app) flow b only takes the pictures (CHECK=0). Date put back afterwards.
# Runs alone with only=u792. Pictures rel-r792-*.png.
part_u792() {
  local now check=1
  case "${GITHUB_REF_NAME:-}" in qa-before-*) check=0 ;; esac
  uat_flow uatr792a uat-rel-r792-a-previous.yaml || return 1
  now=$(adb shell date +%s | tr -d '\r')
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || true
  log "UAT R-792: phone date moved to $(adb shell date +%F | tr -d '\r') for flow b (CHECK=$check)"
  uat_flow uatr792b uat-rel-r792-b-verdict.yaml -e CHECK=$check
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT R-792: phone date back to $(adb shell date +%F | tr -d '\r')"
}
# R-698 (F227, 5 Dec 2026): the suggestion beats last time on cards that used to repeat it. Flow (fresh install +
# demo): an empty workout's remembered bench card shows "60 kg · aim for 9" (H2: no routine row), and Push-Up after
# 25 reps (its top) shows "Bodyweight · aim for 26 · or try a harder version". Runs alone with only=u698 (also on
# the owner profile). Pictures rel-r698-*.png.
part_u698() {
  uat_flow uatr698 uat-rel-r698-repeats.yaml || return 1
  # G6 life events on the open workout with the new suggestion: turned sideways and back (auto-rotate off, the turn
  # set by hand, as R-688 did), then Home for 10 s and back from the launcher. Each time the Push-Up card must still
  # read "aim for 26 · or try a harder version" (uat-rel-r698-life.yaml). Pictures rel-r698-c..e.
  local rot
  mkdir -p "$OUT/feel"
  rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell settings put system user_rotation 1; sleep 5
  feel_shot rel-r698-c-sideways
  adb shell settings put system user_rotation 0; sleep 5
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  uat_flow uatr698t uat-rel-r698-life.yaml -e SHOT=rel-r698-d-upright-again || return 1
  adb shell input keyevent KEYCODE_HOME; sleep 10
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
  uat_flow uatr698h uat-rel-r698-life.yaml -e SHOT=rel-r698-e-back-from-home || return 1
  # G5 feel finding 2 (6 Dec 2026): the Push-Up set row starts above the bottom bar with no scroll (the long coach
  # note pushed it under the bar at the largest text, run 47575692555). r698-row.txt says where it sits.
  feel_shot rel-r698-f-row
  if ! python3 "$QA_DIR/r698_row.py" "$(feel_tree rel-r698-f-row)" Push-Up > "$OUT/r698-row.txt" 2>&1; then
    log "part u698: $(cat "$OUT/r698-row.txt")"
    status=1; return 1
  fi
  log "part u698: $(cat "$OUT/r698-row.txt")"
}
# R-344: also runs alone with only=u344 (flow a starts from a fresh install with the demo, gate-demo.yaml).
part_u344() {
  # R-344 (5 Nov 2026): "Sleep and workouts" in Settings -> Health apps, then the finish screen's one line on
  # a lighter day. Flow a turns the switch on (Health Connect's own Allow) and finishes workout A (bench
  # 40 kg x 10). The phone's date then moves ONE day on (a lighter workout compares with an earlier day of
  # the same kind), flow b finishes four 20 kg workouts, each with R-726's weak-day line and a sleep row
  # from the QA build's 'sleepSample' stand-in: 5 h 10 min, nothing recorded, 8 h, Health Connect not
  # sharing. The date is put back afterwards. Pictures rel-r344-*.png.
  if uat_flow uatr344a uat-rel-r344-a-switch.yaml; then
    local now
    now=$(adb shell date +%s | tr -d '\r')
    adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
    adb shell "su 0 date @$((now + 86400))" >/dev/null 2>&1 || adb shell "su 0 date $(adb shell date -d @$((now + 86400)) +%m%d%H%M%Y.%S | tr -d '\r')" >/dev/null 2>&1 || true
    log "UAT R-344: phone date moved from $(date -u -d @"$now" +%F) to $(adb shell date +%F | tr -d '\r') for flow b"
    uat_flow uatr344b uat-rel-r344-b-line.yaml
    # R-364: switch off/on again, killed on the finish screen, access removed later (flow c, same day).
    uat_flow uatr344c uat-rel-r344-c-states.yaml
    now=$(adb shell date +%s | tr -d '\r')
    adb shell "su 0 date @$((now - 86400))" >/dev/null 2>&1 || adb shell "su 0 date $(adb shell date -d @$((now - 86400)) +%m%d%H%M%Y.%S | tr -d '\r')" >/dev/null 2>&1 || true
    adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
    log "UAT R-344: phone date back to $(adb shell date +%F | tr -d '\r')"
  fi
}
# R-358 / R-362 / R-364 (owner, 5 Nov 2026): no false "New record" after Counting changes. Flow a: a fresh
# install + demo, the preacher curl "Weight as typed" 10 x 15, 10 x 12. Flow b: his workout, Counting "One
# side at a time", 10 x 13 (edited to 18 after the tick), 10 x 18, 10 x 15: NO pop-up (negative). Flow c,
# with the phone's clock 75 s before midnight (the workout crosses it): 10 x 19 pops up (positive), 10 x 20
# does not (one pop-up per exercise per workout), the app killed and opened, set 1 unticked and ticked: none.
# The clock is put back afterwards. Also runs alone with only=u358. Pictures rel-r358-*.png.
part_u358() {
  local rc=0 now secs delta
  uat_flow uatr358a uat-rel-r358-a-history.yaml || return 1
  uat_flow uatr358b uat-rel-r358-b-switch.yaml || return 1
  now=$(adb shell date +%s | tr -d '\r')
  secs=$(adb shell date +%H:%M:%S | tr -d '\r' | awk -F: '{print $1*3600 + $2*60 + $3}')
  delta=$((86400 - secs - 75))
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell "su 0 date @$((now + delta))" >/dev/null 2>&1 || true
  log "UAT R-358 c: phone clock moved to $(adb shell date '+%F %T %z' | tr -d '\r') (75 s before midnight)"
  uat_flow uatr358c uat-rel-r358-c-real.yaml || rc=1
  log "UAT R-358 c: phone clock after the flow $(adb shell date '+%F %T %z' | tr -d '\r')"
  now=$(adb shell date +%s | tr -d '\r')
  adb shell "su 0 date @$((now - delta))" >/dev/null 2>&1 || true
  adb shell settings put global auto_time 1 >/dev/null 2>&1 || true
  log "UAT R-358: phone clock back to $(adb shell date '+%F %T' | tr -d '\r')"
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-355 (owner, 5 Nov 2026): during the rest after an exercise's LAST set the watch names the NEXT
# exercise (its set 1), and after the workout's final set no exercise name goes, only "All sets done".
# No watch in the cloud: the phone's own log of what it tells the watch ("watch next: <exercise> |
# <set> | <text>", WearSync) and the rest card are read. Also runs alone with only=u355. The watch's
# own screen is checked by the watch render pictures (WatchLogRenderTest) and on his watch after release.
# T74 (R-356, 5 Nov 2026): the gym part alone (only=ugym): seed the member (flow 1), then the test gym,
# its check-in and plan flows, F146 and T74 (the round home-screen icon and its redraw after a logo change).
# Inside part UAT it only runs when flows 1-13 all pass, so a failure there hid it.
part_ugym() {
  local today lastday
  today=$(adb shell date +%Y-%m-%d | tr -d '\r')
  lastday=$(python3 "$QA_DIR/tools/make_uat_hevy.py" "$OUT/qa-uat-hevy.csv" --today "$today")
  adb shell rm -f /sdcard/Download/qa-uat-hevy.csv >/dev/null 2>&1 || true
  push_fixture "$OUT/qa-uat-hevy.csv" /sdcard/Download/qa-uat-hevy.csv
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "downloads: $(wait_media qa-uat-hevy 1 20 downloads) UAT Hevy history file"
  uat_flow uat1 uat-rel-1-seed.yaml || return 1
  part_uat_gym "$today"
}

part_u355() {
  local rc=0 a b
  adb logcat -c >/dev/null 2>&1 || true
  if ! uat_flow uatr355a uat-rel-r355-a-last-set.yaml; then
    return 1
  fi
  adb logcat -d -s ForgeWear:I > "$OUT/r355-a-logcat.txt" 2>/dev/null || true
  adb shell dumpsys notification --noredact > "$OUT/r355-a-notif.txt" 2>/dev/null || true
  a=$(grep -o 'watch next: .*' "$OUT/r355-a-logcat.txt" | tail -n 1)
  log "UAT R-355 a: the watch was last told: ${a:-nothing}"
  case "$a" in
    "watch next: Lateral Raise | Set 1 of "*) log "UAT R-355 a PASSED: during the rest after Leg Extension's last set (app in the background) the watch names Lateral Raise, Set 1" ;;
    *) log "UAT R-355 a FAILED: expected 'Lateral Raise | Set 1 of N' for the watch during the rest after Leg Extension's last set"; rc=1 ;;
  esac
  python3 "$QA_DIR/notif.py" rest-up "$OUT/r355-a-notif.txt" "Rest" "Lateral Raise, set 1" >> "$OUT/timeline.txt"     || { log "UAT R-355 a FAILED: the rest card does not say Next: Lateral Raise, set 1"; rc=1; }
  adb logcat -c >/dev/null 2>&1 || true
  if uat_flow uatr355b uat-rel-r355-b-final-set.yaml; then
    adb logcat -d -s ForgeWear:I > "$OUT/r355-b-logcat.txt" 2>/dev/null || true
    grep -q 'watch next: Lateral Raise | Set 2 of ' "$OUT/r355-b-logcat.txt"       || { log "UAT R-355 b FAILED: the rest between the Lateral Raise sets did not name Lateral Raise, Set 2"; rc=1; }
    b=$(grep -o 'watch next: .*' "$OUT/r355-b-logcat.txt" | tail -n 1)
    log "UAT R-355 b: after the final set the watch was last told: ${b:-nothing}"
    case "$b" in
      "watch next:  |  | All sets done"*) log "UAT R-355 b PASSED: after the final set no exercise name, the text 'All sets done'" ;;
      *) log "UAT R-355 b FAILED: expected no exercise name and 'All sets done' after the final set"; rc=1 ;;
    esac
  else
    rc=1
  fi
  [ "$rc" = 0 ] || status=1
  return $rc
}
# R-701 G6 (3 Dec 2026): fixing today's weigh-in on Add measures through the life events. Starts from a fresh install
# with the demo's weigh-ins (TF-031; it used to lean on part D's), so it runs alone: only=u701. Flow a
# keeps a wrong 765 for today and types the right 76.5 on Add measures (not saved); with the form open the phone is
# turned sideways and back, goes Home 10 s and back and the screen goes off 20 s and on (pictures feel/r701-l*);
# flow b sees 76.5 still typed, saves with no "Keep it?" question and sees 76.5 kg listed; the app is stopped and
# opened again and flow c sees 76.5 kg still listed. Pictures rel-r701-*.png in qa-out/uat-release/.
part_u701() {
  local rc=0 rot f
  # TF-031 (whole run 47667618700): leaning on part D's body weights broke in the whole run, where u701 runs after
  # the whole A..R chain (part I switches Units to "lb, miles" and imports over the demo): the form said "Body weight
  # in lb". Like every other u-part it now starts from a fresh install with the demo (13 weeks of weigh-ins, kg).
  gate_flow u701_seed gate-demo.yaml || { status=1; return 1; }
  mkdir -p "$OUT/feel" "$OUT/uat-release"
  if uat_flow uatr701a uat-rel-r701-life-a.yaml; then
    rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
    adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
    adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
    adb shell settings put system user_rotation 1; sleep 5; feel_shot r701-l1-sideways
    adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
    sleep 5; feel_shot r701-l1-upright
    adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
    adb shell input keyevent KEYCODE_HOME; sleep 10
    adb exec-out screencap -p > "$OUT/feel/r701-l2-home.png" 2>/dev/null
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 3; feel_shot r701-l2-back
    adb shell input keyevent KEYCODE_SLEEP; sleep 20
    gate_wake; sleep 3; feel_shot r701-l3-wake
    if uat_flow uatr701b uat-rel-r701-life-b.yaml; then
      adb shell input keyevent KEYCODE_HOME; sleep 2
      adb shell am force-stop "$PKG"; sleep 3
      adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 8
      feel_shot r701-l6-reopened-tabs
      uat_flow uatr701c uat-rel-r701-life-c.yaml || rc=1
    else
      rc=1
    fi
  else
    rc=1
  fi
  for f in l1-sideways l1-upright l2-home l2-back l3-wake l6-reopened-tabs; do cp "$OUT/feel/r701-$f.png" "$OUT/uat-release/rel-r701-feel-$f.png" 2>/dev/null || true; done
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-r701-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-r701-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  [ "$rc" = 0 ] || status=1
  return $rc
}
# ---------------------------------------------------------------- R-884 (T-03): a red u-part runs once more
# Owner, 4 Dec 2026 ("I just don't want time wasted in incorrect test cases"): a split u-part (each starts from a
# fresh install + the demo, proven alone with `only`) that fails runs ONCE more, whole, from its own start,
# after the phone is put back as it was before the first try (clock, the PHONE_KEYS settings, screen size and
# density, dark mode, airplane mode, wifi and data). Pass on the second try = FLAKY: written to the timeline
# and qa-out/flaky.jsonl, the round stays green, and the run's summary lists it (and the 7-day fix list,
# scripts/ci/qa_label.py report). Red twice = red, as before. Never run again: a part whose first try showed
# an APP BUG (a crash, a must-not-show text on screen), and the parts in NO_RETRY (they change the phone in a
# way phone_restore cannot put back; scripts/ci/test_qa_label.py fails when a new such part is not listed).
# The first try's evidence is kept under qa-out/try1/.
NO_RETRY="u775 u731 u1136b u_boardkg ulab1b ulab1bt ulabtab u1208d u1405look uf649look u1410look u1300 u1422real u1438real"  # R-731: u731 unplugs the battery and forces Doze (dumpsys battery, deviceidle); R-1136: u1136b takes a permission away; R-1157: u_boardkg logs a workout that its gym keeps; R-1422: u1422real moves the clock and its gym keeps the person
PHONE_KEYS="system/user_rotation system/accelerometer_rotation system/font_scale global/airplane_mode_on global/auto_time"
PH_OFF=0; PH_VALS=""; PH_SIZE=""; PH_DENS=""; PH_NIGHT=""
phone_snapshot() {
  local k v
  PH_OFF=$(( $(adb shell date +%s 2>/dev/null | tr -d '\r' || date +%s) - $(date +%s) ))
  PH_VALS=""
  for k in $PHONE_KEYS; do
    v=$(adb shell settings get "${k%%/*}" "${k#*/}" 2>/dev/null | tr -d '\r')
    PH_VALS="$PH_VALS $k=${v:-null}"
  done
  PH_SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/^Override size: //p')
  PH_DENS=$(adb shell wm density 2>/dev/null | tr -d '\r' | sed -n 's/^Override density: //p')
  PH_NIGHT=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed -n 's/^Night mode: //p')
}
phone_restore() {
  local kv k v
  for kv in $PH_VALS; do
    k=${kv%%=*}; v=${kv#*=}
    if [ "$v" = null ]; then
      adb shell settings delete "${k%%/*}" "${k#*/}" >/dev/null 2>&1 || true
    else
      adb shell settings put "${k%%/*}" "${k#*/}" "$v" >/dev/null 2>&1 || true
    fi
  done
  case " $PH_VALS " in
    *" global/airplane_mode_on=1 "*) adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true ;;
    *) adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
       adb shell svc wifi enable >/dev/null 2>&1 || true
       adb shell svc data enable >/dev/null 2>&1 || true ;;
  esac
  if [ -n "$PH_SIZE" ]; then adb shell wm size "$PH_SIZE" >/dev/null 2>&1; else adb shell wm size reset >/dev/null 2>&1; fi
  if [ -n "$PH_DENS" ]; then adb shell wm density "$PH_DENS" >/dev/null 2>&1; else adb shell wm density reset >/dev/null 2>&1; fi
  [ -n "$PH_NIGHT" ] && adb shell cmd uimode night "$PH_NIGHT" >/dev/null 2>&1
  if type uat_clock_set >/dev/null 2>&1; then
    uat_clock_set $(( $(date +%s) + PH_OFF )) >/dev/null 2>&1 || true
  else
    adb shell "su 0 date @$(( $(date +%s) + PH_OFF ))" >/dev/null 2>&1 || true
  fi
  log "phone put back for the second try: clock $(adb shell date 2>/dev/null | tr -d '\r'), settings$PH_VALS, size ${PH_SIZE:-default}, density ${PH_DENS:-default}, dark mode ${PH_NIGHT:-?}"
}
upart() {  # $1 = u-part name, $2 = its function (named on the line for flows_to_check.py): runs it, and once
  # more whole when the first try is red (T-03)
  local n="$1" fn="${2:-part_$1}" up prev first f w0 rc
  up=$(echo "$n" | tr '[:lower:]' '[:upper:]')
  qa_midnight_wait
  log "gate part $up begins"
  # R-1069: a NO_RETRY part runs once, with its own status like any u-part, and ends with a line of its own
  case " $NO_RETRY " in *" $n "*)
    prev=$status; status=0
    "$fn"; rc=$?
    [ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not found (exit 127)"; }
    if [ "$status" = 0 ]; then log "PART $up PASSED on its first try (it never runs twice)"; status=$prev; return 0; fi
    log "NO RETRY $up: red on its only try (this part never runs twice)"
    UPART_REDS="$UPART_REDS $n"; status=$prev; return 1 ;;
  esac
  prev=$status; status=0; UPART=$n; UPART_APPBUG=0; UPART_FLOWS=""
  phone_snapshot
  # R-1070: count the WHY lines before the first try, so "first" below is this part's own (or empty: part X)
  w0=$(grep -c "\[qa\] WHY " "$OUT/timeline.txt" 2>/dev/null); w0=${w0:-0}
  "$fn"; rc=$?
  # R-1069 (critic round 2, A3): a part function the runner cannot find (moved below its call, renamed) is red
  [ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not found (exit 127)"; }
  # R-1069: the release gate counts a u-part of a red piece only from this green end line (or FLAKY below)
  if [ "$status" = 0 ]; then log "PART $up PASSED on its first try"; UPART=""; status=$prev; return 0; fi
  if [ "$UPART_APPBUG" = 1 ] || [ "${QA_RETRY:-1}" = 0 ]; then
    [ "$UPART_APPBUG" = 1 ] && log "NO RETRY $up: the first try showed an APP BUG (the WHY line above)"
    UPART=""; UPART_REDS="$UPART_REDS $n"; status=$prev; return 1
  fi
  first=$(grep "\[qa\] WHY " "$OUT/timeline.txt" 2>/dev/null | tail -n +$((w0 + 1)) | tail -1 | sed 's/^\[qa\] WHY //' | cut -c1-300)
  log "RETRY $up: the part failed once (${first:-see the FAILED line above}); the phone is put back and the whole part runs once more from its own start"
  mkdir -p "$OUT/try1"
  for f in $UPART_FLOWS; do
    mv "$OUT/part-$f" "$OUT/part-$f.xml" "$OUT/part-$f.log" "$OUT/$f-failed.png" "$OUT/$f-hierarchy.json" "$OUT/try1/" 2>/dev/null || true
    # the summary reads "PART X FAILED" from the timeline: the first try's line is renamed, never deleted
    sed -i "s/\[qa\] PART $(echo "$f" | tr '[:lower:]' '[:upper:]') FAILED/[qa] PART $(echo "$f" | tr '[:lower:]' '[:upper:]') (try 1) FAILED/" "$OUT/timeline.txt"
  done
  phone_restore
  status=0; UPART_APPBUG=0; UPART_FLOWS=""
  "$fn"; rc=$?
  [ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not found (exit 127)"; }
  UPART=""
  if [ "$status" = 0 ]; then
    log "FLAKY $up: failed on the first try, passed when the whole part ran again; not a blocker (qa-out/flaky.jsonl)"
    python3 -c 'import json,sys; print(json.dumps({"part": sys.argv[1], "first": sys.argv[2]}))' "$n" "${first:-}" >> "$OUT/flaky.jsonl"
    status=$prev
    return 0
  fi
  log "PART $up FAILED TWICE (the first try is kept in try1/)"
  # R-1069 (critic round 2, A1): status stays what it was outside the u-parts; the run ends red through UPART_REDS
  UPART_REDS="$UPART_REDS $n"; status=$prev
  return 1
}
qa_runs u701 && ! qa_runs uat && { upart u701 part_u701; }
qa_runs uat && { log "gate part UAT begins"; oldpart_begin uat; part_uat; oldpart_end uat; }
qa_runs uatc && ! qa_runs uat && { log "gate part UATC begins"; oldpart_begin uatc; part_uat_core; oldpart_end uatc; }
qa_runs u355 && ! qa_runs uat && { upart u355 part_u355; }
qa_runs ugym && ! qa_runs uat && { log "gate part UGYM begins"; oldpart_begin ugym; part_ugym || status=1; oldpart_end ugym; }
qa_runs u344 && ! qa_runs uat && { upart u344 part_u344; }
qa_runs u358 && ! qa_runs uat && { upart u358 part_u358; }
qa_runs u366 && ! qa_runs uat && { upart u366 part_u366; }
qa_runs usel && ! qa_runs uat && { upart usel part_usel; }
qa_runs u198 && ! qa_runs uat && { upart u198 part_u198; }
qa_runs u194 && ! qa_runs uat && { upart u194 part_u194; }
qa_runs u1414 && ! qa_runs uat && { upart u1414 part_u1414; }
qa_runs u401 && ! qa_runs uat && { upart u401 part_u401; }
qa_runs u199 && ! qa_runs uat && { upart u199 part_u199; }
qa_runs u404 && ! qa_runs uat && { upart u404 part_u404; }
qa_runs upic && ! qa_runs uat && { upart upic part_upic; }
qa_runs u452 && ! qa_runs uat && { upart u452 part_u452; }
qa_runs u501 && ! qa_runs uat && { upart u501 part_u501; }
qa_runs uf510 && ! qa_runs uat && { upart uf510 part_uf510; }
qa_runs u456 && ! qa_runs uat && { upart u456 part_u456; }
qa_runs u637 && ! qa_runs uat && { upart u637 part_u637; }
qa_runs u690 && ! qa_runs uat && { upart u690 part_u690; }
qa_runs u705 && ! qa_runs uat && { upart u705 part_u705; }
qa_runs u725 && ! qa_runs uat && { upart u725 part_u725; }
qa_runs u728 && ! qa_runs uat && { upart u728 part_u728; }
qa_runs u634 && ! qa_runs uat && { upart u634 part_u634; }
qa_runs u632 && ! qa_runs uat && { upart u632 part_u632; }
qa_runs u704 && ! qa_runs uat && { upart u704 part_u704; }
qa_runs u709 && ! qa_runs uat && { upart u709 part_u709; }
qa_runs u942 && ! qa_runs uat && { upart u942 part_u942; }
qa_runs u1011 && ! qa_runs uat && { upart u1011 part_u1011; }
qa_runs u1023 && ! qa_runs uat && { upart u1023 part_u1023; }
qa_runs u1131 && ! qa_runs uat && { upart u1131 part_u1131; }
qa_runs u1132 && ! qa_runs uat && { upart u1132 part_u1132; }
qa_runs u1330 && ! qa_runs uat && { upart u1330 part_u1330; }
qa_runs u1131g && ! qa_runs uat && { upart u1131g part_u1131g; }
qa_runs u_boardkg && ! qa_runs uat && { upart u_boardkg part_u_boardkg; }
qa_runs u1131c && ! qa_runs uat && { upart u1131c part_u1131c; }
qa_runs u1140 && ! qa_runs uat && { upart u1140 part_u1140; }
qa_runs u580 && ! qa_runs uat && { upart u580 part_u580; }
qa_runs u1136a && ! qa_runs uat && { upart u1136a part_u1136a; }
qa_runs u1136b && ! qa_runs uat && { upart u1136b part_u1136b; }
qa_runs u1145w && ! qa_runs uat && { upart u1145w part_u1145w; }
qa_runs u791 && ! qa_runs uat && { upart u791 part_u791; }
qa_runs u438 && ! qa_runs uat && { upart u438 part_u438; }
qa_runs u444 && ! qa_runs uat && { upart u444 part_u444; }
qa_runs uf438a && ! qa_runs uat && { upart uf438a part_uf438a; }
qa_runs uf438b && ! qa_runs uat && { upart uf438b part_uf438b; }
qa_runs uf649 && ! qa_runs uat && { upart uf649 part_uf649; }
qa_runs uf649look && ! qa_runs uat && { upart uf649look part_uf649look; }
qa_runs ulabtab && ! qa_runs uat && { upart ulabtab part_ulabtab; }
qa_runs u1208d && ! qa_runs uat && { upart u1208d part_u1208d; }
qa_runs u1405look && ! qa_runs uat && { upart u1405look part_u1405look; }
qa_runs u1410look && ! qa_runs uat && { upart u1410look part_u1410look; }
qa_runs u1405 && ! qa_runs uat && { upart u1405 part_u1405; }
qa_runs u1405logo && ! qa_runs uat && { upart u1405logo part_u1405logo; }
qa_runs u1405real && ! qa_runs uat && { upart u1405real part_u1405real; }
qa_runs u1422real && ! qa_runs uat && { upart u1422real part_u1422real; }
qa_runs u1438real && ! qa_runs uat && { upart u1438real part_u1438real; }
qa_runs u439 && ! qa_runs uat && { upart u439 part_u439; }
qa_runs u436 && ! qa_runs uat && { upart u436 part_u436; }
qa_runs u454 && ! qa_runs uat && { upart u454 part_u454; }
qa_runs u576 && ! qa_runs uat && { upart u576 part_u576; }
qa_runs u673 && ! qa_runs uat && { upart u673 part_u673; }
qa_runs u858 && ! qa_runs uat && { upart u858 part_u858; }
qa_runs u638 && ! qa_runs uat && { upart u638 part_u638; }
qa_runs u336 && ! qa_runs uat && { upart u336 part_u336; }
qa_runs u61 && ! qa_runs uat && { upart u61 part_u61; }
qa_runs ulook && ! qa_runs uat && { upart ulook part_ulook; }
qa_runs uage && ! qa_runs uat && { upart uage part_uage; }
qa_runs u458 && ! qa_runs uat && { upart u458 part_u458; }
qa_runs u461 && ! qa_runs uat && { upart u461 part_u461; }
qa_runs u702 && ! qa_runs uat && { upart u702 part_u702; }
qa_runs u721 && ! qa_runs uat && { upart u721 part_u721; }
qa_runs u420 && ! qa_runs uat && { upart u420 part_u420; }
qa_runs u727 && ! qa_runs uat && { upart u727 part_u727; }
qa_runs u951 && ! qa_runs uat && { upart u951 part_u951; }
qa_runs u957 && ! qa_runs uat && { upart u957 part_u957; }
qa_runs u952 && ! qa_runs uat && { upart u952 part_u952; }
qa_runs u729 && ! qa_runs uat && { upart u729 part_u729; }
qa_runs u731 && ! qa_runs uat && { upart u731 part_u731; }
qa_runs u792 && ! qa_runs uat && { upart u792 part_u792; }
qa_runs u698 && ! qa_runs uat && { upart u698 part_u698; }
qa_runs u750 && ! qa_runs uat && { upart u750 part_u750; }
qa_runs u781 && ! qa_runs uat && { upart u781 part_u781; }
qa_runs u782 && ! qa_runs uat && { upart u782 part_u782; }
qa_runs u782b && ! qa_runs uat && { upart u782b part_u782b; }
qa_runs u891 && ! qa_runs uat && { upart u891 part_u891; }
qa_runs u917 && ! qa_runs uat && { upart u917 part_u917; }
qa_runs u1014 && ! qa_runs uat && { upart u1014 part_u1014; }
qa_runs u795 && ! qa_runs uat && { upart u795 part_u795; }
qa_runs u878 && ! qa_runs uat && { upart u878 part_u878; }
qa_runs u788 && ! qa_runs uat && { upart u788 part_u788; }
qa_runs u862 && ! qa_runs uat && { upart u862 part_u862; }
qa_runs u862m && ! qa_runs uat && { upart u862m part_u862m; }
qa_runs u775 && ! qa_runs uat && { upart u775 part_u775; }
qa_runs u763 && ! qa_runs uat && { upart u763 part_u763; }
qa_runs u482 && ! qa_runs uat && { upart u482 part_u482; }
qa_runs u484 && ! qa_runs uat && { upart u484 part_u484; }
qa_runs u1300 && ! qa_runs uat && { upart u1300 part_u1300; }
qa_runs u517 && ! qa_runs uat && { upart u517 part_u517; }
qa_runs u203 && ! qa_runs uat && { upart u203 part_u203; }
qa_runs u239 && ! qa_runs uat && { upart u239 part_u239; }
qa_runs u630 && ! qa_runs uat && { upart u630 part_u630; }
# R-884: the labeller's own check on this emulator (only=lbl; never in a whole run). Two tiny flows on Android's
# own Settings app (not our app; scripts/ci/qa_label_selftest/) fail ON PURPOSE: one waits, without scrolling,
# for the last row of the Settings list (must be labelled WRONG TEST: found by the after-failure look or past
# the screen edge), one for a line that exists nowhere (must be UNKNOWN). Green only when both labels are right.
part_lbl() {
  local pair name want rc=0
  for pair in "offscreen=WRONG TEST" "missing=UNKNOWN"; do
    name=${pair%%=*}; want=${pair#*=}
    WHY_LABEL=""
    free_maestro
    log "part lbl-$name start"
    if QA_PROBE_PKG=com.android.settings maestro test --format junit --output "$OUT/lbl-$name.xml" --test-output-dir "$OUT/lbl-$name" \
      "$QA_DIR/../../../scripts/ci/qa_label_selftest/lbl-$name.yaml" > "$OUT/lbl-$name.log" 2>&1; then
      log "LBL $name FAILED: the flow passed; it must fail on purpose"; rc=1; continue
    fi
    if [ "$WHY_LABEL" = "$want" ]; then
      log "LBL $name: labelled $WHY_LABEL, as it must be"
    else
      log "LBL $name FAILED: labelled '${WHY_LABEL:-nothing}', must be '$want'"; rc=1
    fi
  done
  adb shell am force-stop com.android.settings >/dev/null 2>&1 || true
  printf '<testsuites><testsuite name="lbl" tests="2" failures="%s"></testsuite></testsuites>\n' "$rc" > "$OUT/part-lbl.xml"
  [ "$rc" = 0 ] || status=1
}
qa_runs lbl && { log "gate part LBL begins"; oldpart_begin lbl; part_lbl; oldpart_end lbl; }
# R-359/R-345 (5 Nov 2026): the In use journey alone (pictures rel-345/357/359), with only=u15.
qa_runs u15 && ! qa_runs uat && { log "gate part U15 begins"; oldpart_begin u15; uat_flow uat15 uat-rel-15-inuse-journey.yaml || status=1; oldpart_end u15; }
qa_runs u76 && ! qa_runs uat && { upart u76 part_u76; }
# R-1051 (F346, 14 Dec 2026): "MettleUp could not start" on a cold start (nightly 49177022695, shard 4: a force stop,
# then a link opened the app and its first database read failed with "doesn't contain valid id"). The app now opens
# its own database link and replaces a stale one once by itself. This part closes and opens the app 30 times (a
# link, the app icon, and Home + a background kill in turn) and fails on the error screen or the start-up error
# lines in the phone log. A regression guard: the stale link is rare (2 in ~3 weeks), so 30 green starts are not
# proof by themselves (the real-SQLite test in startup.test.ts is). Runs alone: only=u1051. Checks in r1051-starts.txt.
part_u1051() {
  local rc=0 i how tree reopened
  mkdir -p "$OUT/feel"
  : > "$OUT/r1051-starts.txt"
  uat_flow u1051seed gate-demo.yaml || { log "PART U1051 FAILED: the demo data did not load"; status=1; return 1; }
  adb logcat -c 2>/dev/null || true
  for i in $(seq 1 30); do
    case $((i % 3)) in
      1) how=link; adb shell am force-stop com.mettleup.app >/dev/null 2>&1
         adb shell am start -W -a android.intent.action.VIEW -d "forgeai://workout" com.mettleup.app >/dev/null 2>&1 || true ;;
      2) how=icon; adb shell am force-stop com.mettleup.app >/dev/null 2>&1
         adb shell monkey -p com.mettleup.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true ;;
      0) how=killed; adb shell input keyevent 3 >/dev/null 2>&1; sleep 2
         adb shell am kill com.mettleup.app >/dev/null 2>&1
         adb shell monkey -p com.mettleup.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true ;;
    esac
    sleep 8
    feel_shot "r1051-start-$i"
    tree=$(feel_tree "r1051-start-$i")
    if grep -q "MettleUp could not start" "$tree" 2>/dev/null; then
      echo "FAIL start $i ($how): the 'MettleUp could not start' screen" >> "$OUT/r1051-starts.txt"; rc=1
    elif grep -q "Workout" "$tree" 2>/dev/null; then
      echo "OK start $i ($how): the app opened" >> "$OUT/r1051-starts.txt"
      [ $((i % 10)) = 0 ] || rm -f "$OUT/feel/r1051-start-$i".*
    else
      echo "FAIL start $i ($how): neither the app nor the error screen after 8 s" >> "$OUT/r1051-starts.txt"; rc=1
    fi
  done
  adb logcat -d > "$OUT/r1051-logcat.txt" 2>/dev/null || true
  if grep -qE "\[boot\] (reading the database failed|start-up failed)" "$OUT/r1051-logcat.txt"; then
    echo "FAIL the phone log has a start-up error line (r1051-logcat.txt)" >> "$OUT/r1051-starts.txt"; rc=1
  fi
  reopened=$(grep -c "the database link went stale; opening it again" "$OUT/r1051-logcat.txt" 2>/dev/null || true)
  echo "INFO the app replaced a stale database link ${reopened:-0} times by itself" >> "$OUT/r1051-starts.txt"
  sed 's/^/[r1051] /' "$OUT/r1051-starts.txt" | tee -a "$OUT/timeline.txt"
  [ $rc = 0 ] || { log "PART U1051 FAILED: a cold start did not open the app (r1051-starts.txt)"; status=1; }
  return $rc
}
qa_runs u1051 && ! qa_runs uat && { upart u1051 part_u1051; }

# Onboarding night build (15 Dec 2026, R-1057..R-1063, card R-1059 "pictures"): the approved prototype's scenarios
# walked on the new screens, light AND dark at normal text (R-1050: no largest text). Runs alone only (only=unight,
# ALONE_PARTS), never in a whole run (every flow here also runs in its own part). Per look, each from a fresh install:
#   a  scenario A/F  sign-in -> join screen -> verify (made-up found) -> Opening -> Gym tab   uat-rel-r1023-a-join.yaml
#   d  scenario D    not on the list, Become a member and back, Android Back, waiting card   uat-rel-night-d-comeback.yaml
#   g  scenario G    Gym tab door -> Find my gym -> found -> join -> Gym tab                  uat-rel-night-g-found-join.yaml
#   k  scenario K    door -> Find my gym -> no gym (Recommend, Try another, Not now)          uat-rel-r1060-door.yaml
#   u  under 18      the 18+ box, "I am under 18" stop                                        uat-rel-r1011-e-u18.yaml
#   up upgrade       a phone used with no account: sign-in once, "Not now", never again       uat-rel-night-upgrade.yaml
#   n  scenario N    first launch offline: "You're offline", Try again, Start a workout       uat-rel-r1011-d-offline.yaml
# Pictures rel-night-<scenario>-<look>-<step>.png. Not here (card R-1059 says why): C and E (parts u1014 and the
# cross-role journey xj-5), H and M (no QA stand-in reaches them yet), P (iPhone only), L (not tonight, R-1062).
part_unight() {
  local rc=0 was look
  mkdir -p "$OUT/uat-release"
  if ! qa_gym shop; then log "unight: no shop gym"; status=1; return 1; fi
  was=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r' | sed 's/.*: //')
  adb shell settings put system font_scale 1.0 >/dev/null 2>&1 || true
  for look in light dark; do
    if [ "$look" = dark ]; then adb shell cmd uimode night yes >/dev/null 2>&1 || true; else adb shell cmd uimode night no >/dev/null 2>&1 || true; fi
    sleep 3
    log "unight: look $look"
    uat_flow "unight_a_$look" uat-rel-r1023-a-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=found -e SHOT="rel-night-a-$look" || rc=1
    uat_flow "unight_d_$look" uat-rel-night-d-comeback.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e SHOT="rel-night-d-$look" || rc=1
    uat_flow "unight_g_$look" uat-rel-night-g-found-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e SHOT="rel-night-g-$look" || rc=1
    uat_flow "unight_kseed_$look" gate-demo.yaml || rc=1
    uat_flow "unight_k_$look" uat-rel-r1060-door.yaml -e TCODE="$TCODE" -e SHOT="rel-night-k-$look" || rc=1
    uat_flow "unight_u_$look" uat-rel-r1011-e-u18.yaml -e SHOT="rel-night-u-$look" || rc=1
    uat_flow "unight_up_$look" uat-rel-night-upgrade.yaml -e SHOT="rel-night-up-$look" || rc=1
    adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
    adb shell svc wifi disable >/dev/null 2>&1 || true
    adb shell svc data disable >/dev/null 2>&1 || true
    sleep 3
    uat_flow "unight_n_$look" uat-rel-r1011-d-offline.yaml -e SHOT="rel-night-n-$look" || rc=1
    adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
    adb shell svc wifi enable >/dev/null 2>&1 || true
    adb shell svc data enable >/dev/null 2>&1 || true
    sleep 5
  done
  adb shell cmd uimode night "${was:-no}" >/dev/null 2>&1 || true
  { find "$OUT" -path "$OUT/uat-release" -prune -o -name "rel-night-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "rel-night-*.png" 2>/dev/null; } | while read -r f; do cp "$f" "$OUT/uat-release/" 2>/dev/null; done
  log "UAT night: $(find "$OUT/uat-release" -name 'rel-night-*.png' | wc -l | tr -d ' ') pictures"
  [ "$rc" = 0 ] || { log "PART UNIGHT FAILED (flows unight_*)"; status=1; }
  return $rc
}
qa_runs unight && ! qa_runs uat && { upart unight part_unight; }
qa_runs ulab1b && ! qa_runs uat && { upart ulab1b part_ulab1b; }
qa_runs ulab1bt && ! qa_runs uat && { upart ulab1bt part_ulab1bt; }

# The u-parts run alone (a split round's shards 5 and 6, or `only`): their pictures in qa-out/uat-release/ too.
! qa_runs uat && [ -n "$(find "$OUT" -name 'rel-*.png' -print -quit 2>/dev/null)" ] && uat_gather
# R-932: part of every whole run now, so one more whole try when the first is red, as the u-parts get (T-03).
qa_runs dnd && { upart dnd part_dnd; }
qa_runs clip && { upart clip part_clip; }
qa_runs longrest && { upart longrest part_longrest; }
qa_runs anim && { upart anim part_anim; }

# ---------------------------------------------------------------- part W (the "real workout" journey)
# Audit lesson (13 Oct 2026): two audits missed what the owner found in ONE gym session, because
# the test phone was not his phone and nobody did a real workout. Part W: the phone set like his
# (a ~360 dp screen = a Pixel at a large display size, and a larger font), pinned to MONDAY
# 1 MARCH 2027 10:00 IST (a Monday AND the 1st of a month), a real-sized Hevy history (~500
# workouts over 3 years, tools/make_big_hevy.py), then one full workout (real-workout-w1..w4.yaml):
# warm-ups, RPE, a drop set, a lighter set, a record, a superset, rests waited out with the phone
# asleep, the shade after ticks (one notification at a time; what a watch gets), finish, then the
# Profile chart, the workout page and the exercise page read against their labels. Runs LAST: it
# changes the phone's clock, size and font.
W_DENSITY=${W_DENSITY:-480}   # 1080 px / (480/160) = 360 dp wide
W_FONT=${W_FONT:-1.3}
w_part() {  # $1 = part name, $2 = flow file
  free_maestro
  log "part $1 start"
  maestro test --format junit --output "$OUT/part-$1.xml" --test-output-dir "$OUT/part-$1" "$QA_DIR/$2" \
    > "$OUT/part-$1.log" 2>&1 || { status=1; adb exec-out screencap -p > "$OUT/$1-failed.png"; log "PART $(echo "$1" | tr '[:lower:]' '[:upper:]') FAILED ($2: part-$1.log, $1-failed.png)"; return 1; }
  return 0
}
w_gather() {
  mkdir -p "$OUT/real-workout"
  { find "$OUT" -path "$OUT/real-workout" -prune -o -name "w-*.png" -print 2>/dev/null; find "$PWD" -maxdepth 1 -name "w-*.png" 2>/dev/null; } \
    | while read -r f; do cp "$f" "$OUT/real-workout/" 2>/dev/null; done
  log "REAL WORKOUT: $(find "$OUT/real-workout" -name "w-*.png" 2>/dev/null | wc -l | tr -d ' ') screenshots in qa-out/real-workout/"
}
# R-688 G6 (30 Nov 2026): the running total under the workout clock ("<n> kg lifted · <n> sets") through the
# life events, at the point of part W where four working sets of the bench are ticked (real-workout-w3.yaml
# ends there; real-workout-w3b.yaml goes on with the superset). L0 reads the line's exact words from the
# screen; after each event real-workout-w3-line.yaml must find the SAME words in the line (id live-total)
# and takes a picture (w-3L-*.png in qa-out/real-workout/; trees and at-once pictures in qa-out/feel/r688-*).
# Events: L1 the phone turned sideways and back (the app asks for upright, so a real phone keeps it upright);
# L1F the same turn forced on the app (Android's big-screen mode; its sideways check is logged and never
# fails the run, the check back upright does); L2 Home 10 s and back; L3 the screen off 20 s and on; L4 the
# whole list scrolled to its bottom and back up; L5 the app force-stopped and opened again (the workout
# comes back from its draft; w3b then trains on in it). Log: qa-out/w-r688-life.txt and the timeline.
w_line_words() {  # $1 = a feel tree file -> the running total's words, or "missing"
  python3 - "$1" <<'PY'
import re, sys
try:
    s = open(sys.argv[1], encoding="utf-8", errors="replace").read()
except Exception:
    print("missing")
    sys.exit(0)
s = s.replace("\\u00b7", "·").replace("\\u00B7", "·").replace("&#183;", "·").replace("&middot;", "·")
m = re.search("[0-9][0-9,.]* (?:kg|lb) lifted · [0-9]+ sets?", s)
print(m.group(0) if m else "missing")
PY
}
w_line_check() {  # $1 = check name (part-<name>; info-<name> never counts as a part), $2 = picture, $3 = mode (here | reopen | list), $4 = the words
  local d="part-$1"
  free_maestro
  case "$1" in info-*) d="$1" ;; *) log "part $1 start" ;; esac
  maestro test --format junit --output "$OUT/$d.xml" --test-output-dir "$OUT/$d" \
    -e LINE="$4" -e SHOT="$2" -e MODE="$3" "$QA_DIR/real-workout-w3-line.yaml" > "$OUT/$d.log" 2>&1 && return 0
  adb exec-out screencap -p > "$OUT/feel/$2-failed.png" 2>/dev/null
  return 1
}
w_life688() {
  local rc=0 words want rot t
  local life="$OUT/w-r688-life.txt"
  mkdir -p "$OUT/feel"
  : > "$life"
  rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
  want='[0-9][0-9,.]* (kg|lb) lifted · 4 sets'
  feel_shot r688-l0-before
  words=$(w_line_words "$(feel_tree r688-l0-before)")
  echo "L0 before the events: the line reads '$words'" >> "$life"
  if ! echo "$words" | grep -qE "^$want\$"; then
    echo "L0 FAILED: wanted '<n> kg lifted · 4 sets' (set 1, its drop set, set 2, set 3; warm-ups never count)" >> "$life"
    rc=1; words="$want"
  fi
  w_line_check w3l0 w-3L-0-before here "$words" || { rc=1; echo "L0 FAILED: Maestro did not find '$words' in the line (part-w3l0)" >> "$life"; }
  # L1: turned sideways and held, then upright again (auto-rotate off, the turn set by hand, as R-673 did).
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5
  feel_shot r688-l1-sideways
  echo "L1 sideways: screen $(adb shell wm size | tr -d '\r' | tail -1), display rotation $(adb shell dumpsys input | grep -m1 -oE 'SurfaceOrientation: [0-9]+|orientation=[0-9]+' | tr -d '\r')" >> "$life"
  w_line_check w3l1a w-3L-1-sideways here "$words" || { rc=1; echo "L1 FAILED: sideways, the line did not read '$words' (part-w3l1a)" >> "$life"; }
  adb shell settings put system user_rotation 0
  adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
  sleep 5
  w_line_check w3l1b w-3L-1-upright-again here "$words" || { rc=1; echo "L1 FAILED: upright again, the line did not read '$words' (part-w3l1b)" >> "$life"; }
  # L1F: the turn forced on the app (it asks for upright; Android's big-screen mode turns it anyway).
  command adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  adb shell wm set-letterbox-style --isEducationEnabled false >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 6
  feel_shot r688-l1f-forced-sideways
  if w_line_check info-w3l1f w-3L-1F-forced-sideways here "$words"; then
    echo "L1F forced sideways: the line reads '$words'" >> "$life"
  else
    echo "L1F forced sideways (information only, never fails the run): the line was not read as '$words' (info-w3l1f,w-3L-1F-forced-sideways-failed.png)" >> "$life"
  fi
  adb shell settings put system user_rotation 0
  adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true
  sleep 6
  w_line_check w3l1c w-3L-1F-upright-again here "$words" || { rc=1; echo "L1F FAILED: upright again after the forced turn, the line did not read '$words' (part-w3l1c)" >> "$life"; }
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  # L2: Home, 10 s away, back from the launcher (a picture and tree at once, then Maestro's check).
  adb shell input keyevent KEYCODE_HOME; sleep 10
  adb exec-out screencap -p > "$OUT/feel/w-3L-2-home.png" 2>/dev/null
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 2; feel_shot r688-l2-back-at-once
  echo "L2 back from Home, at once: the line reads '$(w_line_words "$(feel_tree r688-l2-back-at-once)")'" >> "$life"
  w_line_check w3l2 w-3L-2-back here "$words" || { rc=1; echo "L2 FAILED: back from Home, the line did not read '$words' (part-w3l2)" >> "$life"; }
  # L3: the screen off 20 s and on again.
  adb shell input keyevent KEYCODE_SLEEP; sleep 20
  gate_wake; sleep 2; feel_shot r688-l3-wake-at-once
  echo "L3 screen on again, at once: the line reads '$(w_line_words "$(feel_tree r688-l3-wake-at-once)")'" >> "$life"
  w_line_check w3l3 w-3L-3-screen-on here "$words" || { rc=1; echo "L3 FAILED: screen on again, the line did not read '$words' (part-w3l3)" >> "$life"; }
  # L4: the whole list, down to its bottom and back up to the bench, the line read at each end.
  w_line_check w3l4 w-3L-4-list list "$words" || { rc=1; echo "L4 FAILED: the long list, the line did not read '$words' at an end (part-w3l4)" >> "$life"; }
  # L5: the app force-stopped, then opened again: the workout comes back from its draft.
  adb shell am force-stop "$PKG"; sleep 3
  adb exec-out screencap -p > "$OUT/feel/w-3L-5-stopped.png" 2>/dev/null
  w_line_check w3l5 w-3L-5-reopened reopen "$words" || { rc=1; echo "L5 FAILED: after the app was stopped and opened again, the line did not read '$words' (part-w3l5)" >> "$life"; }
  feel_shot r688-l5-reopened
  echo "L5 reopened: the line reads '$(w_line_words "$(feel_tree r688-l5-reopened)")'" >> "$life"
  for t in W3L0 W3L1A W3L1B W3L1C W3L2 W3L3 W3L4 W3L5; do
    printf '%s\t%s\n' "$t" 'our server address .* failed|Chain validation failed|SSLHandshakeException' >> "$OUT/expected-errors.txt"
  done
  sed 's/^/[r688] /' "$life" | tee -a "$OUT/timeline.txt"
  if [ "$rc" = 0 ]; then log "R688 LIFE: the line read '$words' after every life event"; else status=1; log "PART W R688 LIFE FAILED (w-r688-life.txt)"; fi
  return 0
}
# R-699 G6 (3 Dec 2026): the finish summary's "See each exercise" link (no count after it) through the light
# lane's life events, at the end of real-workout-w4.yaml (the summary, w-43); real-workout-w4b.yaml goes on after.
# real-workout-w4-link.yaml finds the link, checks it has no count and is not opened, and takes a picture
# (w-43L-*.png in qa-out/real-workout/; at-once pictures and trees in qa-out/feel/r699-*). Events: L1 the phone
# turned sideways and back (the app asks for upright); L2 Home 10 s and back from the launcher.
w699_check() {  # $1 = check name (part-<name>), $2 = picture
  free_maestro
  log "part $1 start"
  maestro test --format junit --output "$OUT/part-$1.xml" --test-output-dir "$OUT/part-$1" \
    -e SHOT="$2" "$QA_DIR/real-workout-w4-link.yaml" > "$OUT/part-$1.log" 2>&1 && return 0
  adb exec-out screencap -p > "$OUT/feel/$2-failed.png" 2>/dev/null
  return 1
}
w_life699() {
  local rc=0 rot t
  mkdir -p "$OUT/feel"
  rot=$(adb shell settings get system accelerometer_rotation | tr -d '\r')
  w699_check w43l0 w-43L-0-before || rc=1
  # L1: turned sideways and held there, then upright again.
  adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1
  adb shell wm set-fix-to-user-rotation enabled >/dev/null 2>&1 || true
  adb shell settings put system user_rotation 1; sleep 5; feel_shot r699-l1-sideways
  w699_check w43l1a w-43L-1-sideways || rc=1
  adb shell settings put system user_rotation 0; adb shell wm set-fix-to-user-rotation default >/dev/null 2>&1 || true
  sleep 5; feel_shot r699-l1-upright
  w699_check w43l1b w-43L-1-upright-again || rc=1
  adb shell settings put system accelerometer_rotation "${rot:-1}" >/dev/null 2>&1 || true
  # L2: Home, 10 s away, back from the launcher (a picture at once, then the check).
  adb shell input keyevent KEYCODE_HOME; sleep 10
  adb exec-out screencap -p > "$OUT/feel/r699-l2-home.png" 2>/dev/null
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 2; feel_shot r699-l2-back-at-once
  w699_check w43l2 w-43L-2-back || rc=1
  for t in W43L0 W43L1A W43L1B W43L2; do
    printf '%s\t%s\n' "$t" 'our server address .* failed|Chain validation failed|SSLHandshakeException' >> "$OUT/expected-errors.txt"
  done
  if [ "$rc" = 0 ]; then log "R699 LIFE: the finish summary's link read 'See each exercise' (no count) after a turn and after Home"; else status=1; log "PART W R699 LIFE FAILED (part-w43l*)"; fi
  return 0
}
part_w() {
  local ms i online=no
  # 0. This part's clock is months ahead, so Android's own internet check fails (it needs a valid certificate). Android
  # repeats that check whenever a Google service reports a failed call: the phone then says "no internet" and the app
  # rightly shows "You're offline" (runs 51234797228 and 51241760469, TF-247). So Android's check is off from here
  # on (the parts after this one keep this clock). The networks connect again: Android reads this switch only then.
  adb shell settings put global captive_portal_mode 0 >/dev/null 2>&1 || true
  adb shell svc wifi disable >/dev/null 2>&1 || true
  adb shell svc data disable >/dev/null 2>&1 || true
  sleep 3
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
  for i in $(seq 1 30); do
    # Only a live network's own line counts; an app's waiting request also holds the words WIFI and VALIDATED.
    adb shell dumpsys connectivity 2>/dev/null | tr -d '\r' > "$OUT/w-network.txt"
    grep -qE '^ *NetworkAgentInfo.*WIFI.*[&: ]VALIDATED' "$OUT/w-network.txt" && { online=yes; break; }
    sleep 2
  done
  log "REAL WORKOUT: the phone is online before the clock moves: $online"
  # 1. The clock: Monday 1 March 2027, 10:00 in India (root on the google_apis image).
  adb root >/dev/null 2>&1 || true
  sleep 3
  adb wait-for-device
  adb shell settings put global auto_time 0 >/dev/null 2>&1 || true
  adb shell settings put global auto_time_zone 0 >/dev/null 2>&1 || true
  adb shell cmd alarm set-timezone Asia/Kolkata >/dev/null 2>&1 || adb shell setprop persist.sys.timezone Asia/Kolkata >/dev/null 2>&1 || true
  ms=$(date -u -d '2027-03-01T04:30:00Z' +%s)000
  adb shell cmd alarm set-time "$ms" >/dev/null 2>&1 || adb shell date 030110002027.00 >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.TIME_SET >/dev/null 2>&1 || true
  W_DATE=$(adb shell "date '+%a %d %b %Y %H:%M %Z'" | tr -d '\r')
  log "REAL WORKOUT: phone clock $W_DATE (want Mon 01 Mar 2027 10:0x IST)"
  # A clock 16 months ahead breaks every HTTPS certificate check ("Chain validation failed"), so the
  # app's server calls fail and it logs that it moved to Supabase's own address. Made by this part's
  # clock, not the app (R-123/R-128: since the build carries a real Google client the account calls
  # run). qa_report.py excuses only those lines, only in these parts.
  for wp in W1 W2 W3 W3B W4 W4B; do
    printf '%s\t%s\n' "$wp" 'our server address .* failed|Chain validation failed|SSLHandshakeException' >> "$OUT/expected-errors.txt"
  done
  case "$W_DATE" in
    "Mon 01 Mar 2027"*) ;;
    *) log "REAL WORKOUT FAILED: the phone clock could not be pinned to Monday 1 March 2027 ($W_DATE)"; status=1 ;;
  esac
  # 2. His phone's size: ~360 dp wide (a large display size) and a larger font.
  adb shell wm density "$W_DENSITY" >/dev/null 2>&1 || true
  adb shell settings put system font_scale "$W_FONT" >/dev/null 2>&1 || true
  sleep 3
  log "REAL WORKOUT: screen $(adb shell wm size | tr -d '\r' | tail -1), density $(adb shell wm density | tr -d '\r' | tail -1), font scale $(adb shell settings get system font_scale | tr -d '\r')"
  # 3. A real-sized Hevy history ending the Saturday before (generated here, never committed).
  python3 "$QA_DIR/tools/make_big_hevy.py" "$OUT/qa-hevy-big.csv" --today 2027-03-01 | tee -a "$OUT/timeline.txt"
  push_fixture "$OUT/qa-hevy-big.csv" /sdcard/Download/qa-hevy-big.csv
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1 || true
  log "downloads: $(wait_media qa-hevy-big 1 20 downloads) big Hevy history file"
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  # 4. The journey.
  w_part w1 real-workout-w1.yaml || { w_gather; return; }
  w_part w2 real-workout-w2.yaml || { w_gather; return; }
  # The warm-up's rest (0:30) is running: the rest card ALONE in the shade, naming the bench.
  adb shell dumpsys notification --noredact > "$OUT/w-notif-warmup-rest.txt"
  python3 "$QA_DIR/notif.py" alone "$OUT/w-notif-warmup-rest.txt" >> "$OUT/timeline.txt" || status=1
  python3 "$QA_DIR/notif.py" card "$OUT/w-notif-warmup-rest.txt" "Rest 0:30" "Bench Press" >> "$OUT/timeline.txt" || status=1
  adb shell cmd statusbar expand-notifications
  sleep 2
  adb exec-out screencap -p > "$OUT/real-workout-shade-during-warmup-rest.png"
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  # Phone in the pocket for the rest: screen off. "Rest is over" must come, alone, as an alarm a
  # watch also gets.
  adb shell input keyevent KEYCODE_SLEEP
  sleep 45
  adb shell dumpsys notification --noredact > "$OUT/w-notif-after-warmup-rest.txt"
  python3 "$QA_DIR/notif.py" alone "$OUT/w-notif-after-warmup-rest.txt" >> "$OUT/timeline.txt" || status=1
  python3 "$QA_DIR/notif.py" watch "$OUT/w-notif-after-warmup-rest.txt" >> "$OUT/timeline.txt" || status=1
  adb shell input keyevent KEYCODE_WAKEUP
  sleep 1
  adb shell wm dismiss-keyguard || true
  adb shell cmd statusbar expand-notifications
  sleep 2
  w_part w3 real-workout-w3.yaml || { adb shell cmd statusbar collapse >/dev/null 2>&1; w_gather; return; }
  # R-688 G6: the running total through the life events (four working sets ticked), then the superset.
  w_life688
  w_part w3b real-workout-w3b.yaml || { w_gather; return; }
  # The superset round's rest: the card alone, naming the next set (Lateral Raise, set 2).
  adb shell dumpsys notification --noredact > "$OUT/w-notif-superset-rest.txt"
  python3 "$QA_DIR/notif.py" alone "$OUT/w-notif-superset-rest.txt" >> "$OUT/timeline.txt" || status=1
  python3 "$QA_DIR/notif.py" card "$OUT/w-notif-superset-rest.txt" "Rest 0:30" "Lateral Raise" >> "$OUT/timeline.txt" || status=1
  sleep 40
  adb shell dumpsys notification --noredact > "$OUT/w-notif-after-superset-rest.txt"
  python3 "$QA_DIR/notif.py" alone "$OUT/w-notif-after-superset-rest.txt" >> "$OUT/timeline.txt" || status=1
  adb shell cmd statusbar expand-notifications
  sleep 2
  w_part w4 real-workout-w4.yaml || { adb shell cmd statusbar collapse >/dev/null 2>&1; w_gather; return; }
  # R-699 G6: the finish summary's "See each exercise" link through a turn and Home, then the rest of step 4.
  w_life699
  w_part w4b real-workout-w4b.yaml
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  w_gather
}

if qa_runs w; then
  log "part W start"
  oldpart_begin w
  part_w
  oldpart_end w
fi

# ---------------------------------------------------------------- part FEEL (R-654, audit v2 pilot)
# Pictures for the feel audit (docs/system-map/AUDIT-METHOD-V2.md P1 + P3): the live workout screen
# as a member sees it, on his phone size (360 dp) at his phone's text size (W_FONT, 1.3; R-1050: no longer
# the largest text), after part W's
# ~500-workout history (run only=w,feel). Every step saves a picture AND its view tree in qa-out/feel/:
# the screen top to bottom; every kind of control tapped once (never Finish, Discard, Delete...);
# the life events (turn the phone and back, back from a sideways app, background and back, screen
# off, app killed in the background, offline, the last exercise dragged to the top edge of a long
# list, the shade after a tick, left open 2 minutes). Then feel_facts.py writes the machine screen
# check (screen-facts.md). A picture part: what it sees is judged by people, so it never fails the run.
# feel_shot and feel_tree are defined above the audit v2 gate parts (the gate parts run before this
# line is read; R-632 part u632 hit "feel_shot: command not found").
feel_on_workout() {  # is the live workout screen showing? (reads a fresh tree into _probe)
  feel_shot _probe
  # R-1047: Finish sits at the end of the list now; the pinned Minimise button says the screen is open.
  grep -qE 'Minimise workout\. It keeps running\.' "$(feel_tree _probe)" 2>/dev/null
}
feel_open_mini() {  # on the tabs with a workout running: tap the workout bar ("... Tap to open the workout")
  local mini
  mini=$(python3 "$QA_DIR/feel_facts.py" taps "$(feel_tree _probe)" | grep -iE 'tap to open the workout|resume workout' | head -1 | cut -f1)
  [ -n "$mini" ] && { adb shell input tap $mini; sleep 3; }
}
feel_back_to_workout() {
  feel_on_workout && return 0
  # Back only closes a sheet or page of OUR app; on its tabs, Back would leave the app.
  if grep -qiE 'tap to open the workout|resume workout' "$(feel_tree _probe)" 2>/dev/null; then
    feel_open_mini
  elif grep -q "$PKG" "$(feel_tree _probe)" 2>/dev/null; then
    adb shell input keyevent KEYCODE_BACK; sleep 2
  fi
  feel_on_workout && return 0
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 6
  feel_on_workout && return 0
  feel_open_mini
  feel_on_workout || log "FEEL: could not get back to the live workout screen ($(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree _probe)" | cut -c1-120))"
}
feel_kbd_shut() {  # R-663 T11: a keyboard left open moves every row up; shut it before reading tap places
  adb shell dumpsys input_method 2>/dev/null | grep -qE 'mInputShown=true|isInputViewShown=true' || return 0
  adb shell input keyevent KEYCODE_BACK; sleep 1
}
feel_rotate() { adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation "$1"; sleep 4; }
feel_scroll_top() { for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do adb shell input swipe 540 700 540 2000 150 >/dev/null 2>&1; done; sleep 1; }
part_feel() {
  local i prev cur n line xy k label t0 row
  mkdir -p "$OUT/feel"
  adb shell wm density "$W_DENSITY" >/dev/null 2>&1 || true
  adb shell settings put system font_scale "$W_FONT" >/dev/null 2>&1 || true
  sleep 3
  log "FEEL: screen $(adb shell wm size | tr -d '\r' | tail -1), density $(adb shell wm density | tr -d '\r' | tail -1), font scale $(adb shell settings get system font_scale | tr -d '\r')"
  free_maestro
  maestro test --format junit --output "$OUT/part-feel.xml" --test-output-dir "$OUT/part-feel" "$QA_DIR/feel-start.yaml" \
    > "$OUT/part-feel.log" 2>&1 || { adb exec-out screencap -p > "$OUT/feel/feel-start-failed.png"; log "FEEL: could not open a workout (part-feel.log)"; return 0; }
  # 1. The screen, top to bottom.
  feel_shot feel-s00-top
  prev=$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree feel-s00-top)")
  for i in 01 02 03 04 05 06 07 08 09 10 11 12 13 14; do
    adb shell input swipe 540 1800 540 800 400 >/dev/null 2>&1; sleep 1
    feel_shot "feel-s$i-scrolled"
    cur=$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree "feel-s$i-scrolled")")
    [ "$cur" = "$prev" ] && { log "FEEL: bottom of the workout screen after $i swipes"; break; }
    prev=$cur
  done
  feel_scroll_top
  # 2. Every kind of control, tapped once, a picture of what it opens, then Back.
  # R-663 T11: round 2 read each page's tap places ONCE, then a keyboard, the rest bar or a sheet moved
  # the rows, and 9 taps hit the control below (RPE of set 1 opened set 2). Now every tap reads a fresh
  # tree after the keyboard is shut, picks the next kind of control by its label, reads again a second
  # later and taps where that label is THEN (a row that is still moving is tapped where it stops).
  n=0; : > "$OUT/feel/taps.txt"; : > "$OUT/feel/taps-done.txt"
  for i in 0 1 2 3 4 5 6 7 8 9; do
    while [ "$n" -lt 60 ]; do
      feel_kbd_shut
      feel_shot "_page$i"
      line=$(python3 "$QA_DIR/feel_facts.py" next "$(feel_tree "_page$i")" "$OUT/feel/taps-done.txt")
      [ -z "$line" ] && break
      k=$(echo "$line" | cut -f2); label=$(echo "$line" | cut -f3)
      echo "$k" >> "$OUT/feel/taps-done.txt"
      sleep 1; feel_shot _settle
      xy=$(python3 "$QA_DIR/feel_facts.py" where "$(feel_tree _settle)" "$label")
      [ -z "$xy" ] && { log "FEEL: T11 '$label' gone from the screen before its tap, not tapped"; continue; }
      [ "$xy" != "$(echo "$line" | cut -f1)" ] && log "FEEL: T11 '$label' moved from $(echo "$line" | cut -f1) to $xy before its tap"
      n=$((n + 1))
      adb shell input tap $xy; sleep 2
      feel_shot "$(printf 'feel-t%02d' "$n")"
      printf 'feel-t%02d	%s	%s
' "$n" "$xy" "$label" >> "$OUT/feel/taps.txt"
      [ "$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree "$(printf 'feel-t%02d' "$n")")")" = "$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree _settle)")" ]         || { adb shell input keyevent KEYCODE_BACK; sleep 2; feel_back_to_workout; }
    done
    [ "$n" -ge 60 ] && break
    feel_kbd_shut
    adb shell input swipe 540 1800 540 800 400 >/dev/null 2>&1; sleep 1
  done
  log "FEEL: $n controls tapped (qa-out/feel/taps.txt)"
  # 2b. R-662 T7: every sheet and menu of the screen opened ON PURPOSE (round 1 reached the "i" text,
  # the rest, RPE, set-type and pause sheets only by luck or never: the clock sits above the tap
  # pass's top line). A picture of it open, then one swipe inside it (a long sheet hides its bottom).
  # sheets.txt names the exact control tapped, for the picture brief (T1).
  : > "$OUT/feel/sheets.txt"; n=0
  for pat in '^Target .*Tap for why' '^More for ' '^Rest timer .*Change$' \
             '^Add RPE for |RPE [0-9.]+\. Change$' 'Change set type$' 'Workout duration .*Tap to pause' \
             '^Show how to do ' '^Note for '; do
    n=$((n + 1)); feel_back_to_workout; feel_scroll_top; row=""
    for i in 0 1 2 3 4 5 6 7; do
      feel_kbd_shut; feel_shot _find
      row=$(python3 "$QA_DIR/feel_facts.py" find "$(feel_tree _find)" "$pat")
      [ -n "$row" ] && break
      adb shell input swipe 540 1800 540 1000 400 >/dev/null 2>&1; sleep 1
    done
    [ -z "$row" ] && { log "FEEL: no control on the workout screen matches /$pat/"; continue; }
    xy=$(echo "$row" | cut -f1); label=$(echo "$row" | cut -f2)
    adb shell input tap $xy; sleep 3
    k=$(printf 'feel-k%02d' "$n")
    feel_shot "$k-open"
    printf '%s-open\t%s\t%s\n' "$k" "$xy" "$label" >> "$OUT/feel/sheets.txt"
    adb shell input swipe 540 1900 540 1100 400 >/dev/null 2>&1; sleep 2
    feel_shot "$k-inside-scrolled"
    if [ "$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree "$k-open")")" = "$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree "$k-inside-scrolled")")" ]; then
      rm -f "$OUT/feel/$k-inside-scrolled".*   # nothing more inside: the first picture shows it all
    else
      printf '%s-inside-scrolled\t%s\t%s, then one swipe up inside what opened\n' "$k" "$xy" "$label" >> "$OUT/feel/sheets.txt"
    fi
    [ "$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree "$k-open")")" = "$(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree _find)")" ] \
      || { adb shell input keyevent KEYCODE_BACK; sleep 2; }
  done
  log "FEEL: $(wc -l < "$OUT/feel/sheets.txt" | tr -d ' ') sheet pictures (qa-out/feel/sheets.txt)"
  feel_back_to_workout; feel_scroll_top
  # 3. Life events, each with a before and an after picture. T8: each before picture must be the
  # live workout screen, or the event tests the wrong screen; the log says so when it is not.
  # L1 (R-662 T10): the app asks for upright, and Android obeys it, so round 1's turn never turned.
  # ignore-orientation-request makes Android turn the app anyway, as a phone with auto-rotate and
  # a big-screen mode does; the log reads the sideways picture's size to prove it turned.
  feel_on_workout || log "FEEL: L1 starts off the live workout screen"
  adb shell wm set-ignore-orientation-request true >/dev/null 2>&1 || true
  # R-663 T12: round 2's sideways picture showed only Android's "See and do more" tip, never the app.
  # Turn that tip off, and if one still shows, close it and take the picture after it goes. The log
  # then says whether the app itself is in the sideways picture.
  adb shell wm set-letterbox-style --isEducationEnabled false >/dev/null 2>&1 || true
  feel_shot feel-L1-before; feel_rotate 1; sleep 2; feel_shot feel-L1-sideways
  for _ in 1 2 3; do
    tip=$(python3 "$QA_DIR/feel_facts.py" tip "$(feel_tree feel-L1-sideways)")
    [ -z "$tip" ] && break
    log "FEEL: T12 Android's tip covers the sideways app ($(echo "$tip" | cut -f2)): closing it"
    adb shell input tap $(echo "$tip" | cut -f1); sleep 3; feel_shot feel-L1-sideways
  done
  if [ -n "$(python3 "$QA_DIR/feel_facts.py" tip "$(feel_tree feel-L1-sideways)")" ]; then
    log "FEEL: T12 the sideways picture still shows Android's tip: L1 sideways shows no app"
  elif grep -q "$PKG" "$(feel_tree feel-L1-sideways)" 2>/dev/null; then
    log "FEEL: T12 the sideways picture shows the app"
  else
    log "FEEL: T12 the sideways picture does not show the app ($(python3 "$QA_DIR/feel_facts.py" sig "$(feel_tree feel-L1-sideways)" | cut -c1-120))"
  fi
  set -- $(python3 "$QA_DIR/feel_facts.py" size "$OUT/feel/feel-L1-sideways.png") \
         $(python3 "$QA_DIR/feel_facts.py" span "$(feel_tree feel-L1-sideways)")
  if [ "${1:-0}" -le "${2:-0}" ]; then log "FEEL: L1 did NOT turn: the sideways picture is ${1:-0} x ${2:-0}"
  elif [ "${3:-0}" -gt "${4:-0}" ]; then log "FEEL: L1 turned: picture $1 x $2, the app itself $3 x $4 (wide)"
  else log "FEEL: L1 turned the phone, but the app stayed upright inside it (app $3 x $4 in a $1 x $2 picture)"; fi
  adb shell input swipe 1200 800 1200 300 400 >/dev/null 2>&1; sleep 1; feel_shot feel-L1-sideways-scrolled
  feel_rotate 0; adb shell wm set-ignore-orientation-request false >/dev/null 2>&1 || true; sleep 2
  feel_scroll_top; feel_shot feel-L1-after
  # L9 (R-662 T10): the app's window made wide and back, as on a phone that turns, a fold phone opened
  # or a split screen. A turn may leave the app upright (L1), so this is the sure way to make the
  # screen measure its rows wide and then narrow again. Same scroll place for before and after.
  local wsize
  wsize=$(adb shell wm size | tr -d '\r' | sed -n 's/^Override size: //p')
  feel_shot feel-L9-before
  adb shell wm size 1800x2400 >/dev/null 2>&1; sleep 4; feel_shot feel-L9-wide
  if [ -n "$wsize" ]; then adb shell wm size "$wsize" >/dev/null 2>&1; else adb shell wm size reset >/dev/null 2>&1; fi
  sleep 4; feel_shot feel-L9-after
  log "FEEL: L9 window made wide ($(python3 "$QA_DIR/feel_facts.py" span "$(feel_tree feel-L9-wide)")) and back ($(python3 "$QA_DIR/feel_facts.py" span "$(feel_tree feel-L9-after)"))"
  feel_back_to_workout; feel_scroll_top
  feel_shot feel-L2-before
  adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 2; feel_rotate 1
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3; feel_rotate 0
  feel_shot feel-L2-after
  feel_shot feel-L3-before; adb shell input keyevent KEYCODE_HOME; sleep 8
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 4; feel_shot feel-L3-after
  feel_shot feel-L4-before; adb shell input keyevent KEYCODE_SLEEP; sleep 25; adb shell input keyevent KEYCODE_WAKEUP; sleep 1
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true; sleep 2; feel_shot feel-L4-after
  feel_shot feel-L5-before; adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am kill "$PKG"; sleep 3
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 10; feel_shot feel-L5-after
  feel_back_to_workout
  feel_shot feel-L6-before; adb shell svc wifi disable; adb shell svc data disable; sleep 5; feel_shot feel-L6-offline
  adb shell svc wifi enable; adb shell svc data enable; sleep 5; feel_shot feel-L6-after
  # L7: the last exercise's name row held and dragged to the top edge; held there 4 s (does the list scroll?).
  # R-662 T10: at the very bottom the last name row is often above the screen (run 46238865199 found
  # none), so step back up a little at a time until a name row shows low enough to drag up.
  feel_back_to_workout
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do adb shell input swipe 540 1800 540 600 150 >/dev/null 2>&1; done; sleep 1
  row=""
  for i in 1 2 3 4 5 6 7 8; do
    feel_shot feel-L7-before
    row=$(python3 "$QA_DIR/feel_facts.py" find "$(feel_tree feel-L7-before)" 'Open its history' 900 | cut -f1)
    [ -n "$row" ] && break
    adb shell input swipe 540 1000 540 1500 400 >/dev/null 2>&1; sleep 1
  done
  if [ -n "$row" ]; then
    log "FEEL: L7 drags the name row at $row"
    set -- $row
    adb shell input motionevent DOWN "$1" "$2"; sleep 1.5
    t0=$2
    while [ "$t0" -gt 260 ]; do t0=$((t0 - 80)); adb shell input motionevent MOVE "$1" "$t0"; done
    sleep 4; adb exec-out screencap -p > "$OUT/feel/feel-L7-held-at-top-edge.png"
    adb shell input motionevent UP "$1" "$t0"; sleep 2
    feel_shot feel-L7-after
  else
    log "FEEL: L7 found no exercise name row to drag"
  fi
  feel_scroll_top
  # L8: the shade after a tick, then the screen left open 2 minutes.
  xy=$(python3 "$QA_DIR/feel_facts.py" taps "$(feel_tree feel-L7-after 2>/dev/null || feel_tree feel-L6-after)" | grep -iE 'mark .*complete' | head -1 | cut -f1)
  feel_shot feel-L8-before
  [ -n "$xy" ] && { adb shell input tap $xy; sleep 2; }
  adb shell cmd statusbar expand-notifications; sleep 2; feel_shot feel-L8-shade-after-tick
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  sleep 120; feel_shot feel-L8-after
  feel_rotate 0; adb shell settings put system accelerometer_rotation 1 >/dev/null 2>&1 || true
  rm -f "$OUT/feel"/_probe.* "$OUT/feel"/_page*
  python3 "$QA_DIR/feel_facts.py" facts "$OUT/feel" > "$OUT/feel/screen-facts.md" 2>> "$OUT/feel/facts.err" || true
  python3 "$QA_DIR/feel_facts.py" brief "$OUT/feel" > "$OUT/feel/picture-brief.md" 2>> "$OUT/feel/facts.err" || true
  log "FEEL: $(ls "$OUT/feel"/*.png 2>/dev/null | wc -l | tr -d ' ') pictures, $(head -4 "$OUT/feel/screen-facts.md" | tail -1)"
  adb shell settings put system font_scale "${BASE_FONT:-1.0}" >/dev/null 2>&1 || true
}
if qa_runs feel; then
  log "part FEEL start"
  oldpart_begin feel
  part_feel
  oldpart_end feel
fi

# ---------------------------------------------------------------- part MK (audit v2 B1: Monkey)
# Random taps, swipes and keys INSIDE the app only (-p), with a fixed seed (the same run can be
# repeated) and no system keys, for ~10 minutes after the scripted parts. Fails on a crash or an
# ANR (Monkey's own report), and on a crash / ANR / JS error / [ForgeErr] line in its logcat
# (qa_report.py scan, the same rules as the whole run's scan). Opt-in: only=mk or extra=mk.
MK_SEED=${MK_SEED:-20261016}
# 3000 events took 155 s on the cloud phone (run 38866490224), so ~12000 for ~10 minutes.
MK_EVENTS=${MK_EVENTS:-12000}
part_mk() {
  local lpid rc
  # Alone (only=mk), the app has no data yet: the demo first, so Monkey has screens to press.
  if [ -n "$QA_ONLY_LIST" ] && [ -z "$GATE_RAN" ] && ! qa_runs w && ! qa_any_old; then
    gate_flow mk_seed gate-demo.yaml || true
  fi
  free_maestro
  mkdir -p "$OUT/part-mk"
  adb logcat -c 2>/dev/null || true
  adb logcat -v threadtime > "$OUT/part-mk/logcat-mk.txt" 2>/dev/null &
  lpid=$!
  adb shell svc power stayon true >/dev/null 2>&1 || true
  gate_wake
  log "MK: monkey seed $MK_SEED, $MK_EVENTS events, throttle 200 ms, app only"
  timeout 1200 adb shell monkey -p "$PKG" --pct-syskeys 0 --throttle 200 --monitor-native-crashes -s "$MK_SEED" -v "$MK_EVENTS" > "$OUT/mk-monkey.txt" 2>&1
  rc=$?
  adb shell pkill -f com.android.commands.monkey >/dev/null 2>&1 || true
  sleep 3
  kill "$lpid" 2>/dev/null || true
  wait "$lpid" 2>/dev/null || true
  log "MK: monkey exit $rc; $(grep -oE 'Events injected: [0-9]+' "$OUT/mk-monkey.txt" | tail -1); $(grep -m1 -oE 'Monkey finished|Monkey aborted[^.]*' "$OUT/mk-monkey.txt" || echo 'no finish line')"
  if grep -qE "// (CRASH|NOT RESPONDING): $PKG" "$OUT/mk-monkey.txt" || grep -q "Monkey aborted" "$OUT/mk-monkey.txt"; then
    status=1
    log "MK FAILED: monkey saw a crash or an ANR: $(grep -m2 -E '// (CRASH|NOT RESPONDING|Long Msg|Short Msg)' "$OUT/mk-monkey.txt" | tr '\n' ' ' | cut -c1-300)"
  elif [ "$rc" -eq 124 ]; then
    log "MK: monkey stopped by the 20-minute time limit (not a failure by itself)"
  fi
  # The same crash / ANR / JS-error / [ForgeErr] rules as the end-of-run scan, on Monkey's logcat alone.
  rm -rf "$OUT/mk-scan"
  mkdir -p "$OUT/mk-scan/part-mk"
  cp "$OUT/part-mk/logcat-mk.txt" "$OUT/mk-scan/part-mk/logcat-mk.txt" 2>/dev/null || true
  if python3 "$QA_DIR/qa_report.py" scan "$OUT/mk-scan" > "$OUT/mk-scan.txt" 2>&1; then
    log "MK: logcat scan clean ($(wc -l < "$OUT/part-mk/logcat-mk.txt" | tr -d ' ') lines)"
  else
    status=1
    log "MK FAILED: logcat scan: $(grep -E 'finding|CRASH|ANR|ERROR' "$OUT/mk-scan.txt" | head -4 | tr '\n' ' ' | cut -c1-400)"
  fi
  rm -rf "$OUT/mk-scan"
  # A result file like Maestro's, so the run summary lists MK as passed / failed.
  printf '<testsuites><testsuite name="mk" tests="1" failures="%s"></testsuite></testsuites>\n' \
    "$(grep -c 'MK FAILED' "$OUT/timeline.txt")" > "$OUT/part-mk.xml"
  adb exec-out screencap -p > "$OUT/mk-end.png" 2>/dev/null || true
  adb shell svc power stayon false >/dev/null 2>&1 || true
  # Whatever Monkey changed outside the app is put back for the checks after it.
  adb shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
  adb shell svc wifi enable >/dev/null 2>&1 || true
  adb shell svc data enable >/dev/null 2>&1 || true
}
if qa_runs mk; then
  log "part MK start"
  oldpart_begin mk
  part_mk
  oldpart_end mk
fi

# ---------------------------------------------------------------- crash / ANR / JS-error check
# Maestro clears logcat when each part starts, so every part's own device log (in its
# test-output folder) is read, plus the final logcat and Android's dropbox, which keeps crash
# and ANR reports across logcat clears. Fails on: the app's Java crash (FATAL EXCEPTION for
# com.mettleup.app), a native crash (Fatal signal ... (com.mettleup.app)), "ANR in com.mettleup.app",
# an error-level React Native / JS line or an unhandled JS rejection, a Maestro crash/ANR report
# (audit QA-07, QA-08). Another app's crash or ANR on the emulator is not ours and is ignored.
adb logcat -d > "$OUT/logcat.txt"
# One tag per call: several search words on one dropbox command must ALL match an entry.
: > "$OUT/dropbox.txt"
for tag in data_app_crash data_app_native_crash data_app_anr; do
  adb shell dumpsys dropbox --print "$tag" >> "$OUT/dropbox.txt" 2>/dev/null || log "could not read dropbox $tag"
done
python3 "$QA_DIR/qa_report.py" scan "$OUT" | tee -a "$OUT/timeline.txt"
[ "${PIPESTATUS[0]}" -eq 0 ] || status=1
# Every step Maestro did not run (a conditional whose condition was false, an optional tap whose
# target was not on screen), as SKIPPED lines in the timeline (audit QA-10).
python3 "$QA_DIR/qa_report.py" skipped "$OUT" | tee -a "$OUT/timeline.txt"
# R-1069 (critic round 2, A1): a red part left status as it was (upart, and since R-1099 oldpart_end), so this line says
# whether anything OUTSIDE the parts failed (start-up, a fixture, the crash scan above): the release gate counts a green
# end line of a red piece only when it says 0. Then the run ends red when any part was red. Critic round 3: a
# command the shell could not find anywhere in the run counts as outside the u-parts (every part of the piece again).
if [ -s "$OUT/not-found.txt" ]; then
  status=1; log "COMMAND NOT FOUND in this run: $(sort -u "$OUT/not-found.txt" | tr '\n' ' ')"
fi
log "status outside the u-parts: $status (red u-parts:${UPART_REDS:- none})"
[ -z "${UPART_REDS:-}" ] || status=1
log "done, status $status"
if [ -n "$QA_SHARD_LIST" ]; then
  printf 'parts=%s\nextra=%s\nstatus=%s\n' "$QA_SHARD_LIST" "$QA_EXTRA_LIST" "$status" > "$OUT/shard-done.txt"
fi
exit $status
