# Sourced by the iPhone steps of ios.yml that call the live server: `. ".../ios_wait_trust.sh"`, then `wait_trust <udid>`.
# It never stops a step (always returns 0); what it saw is in the log.
#
# 1. QUIET (F5, runs 47544069286 and 47569207117): on a new simulator iOS's certificate service (trustd) checks thousands
#    of signatures for minutes, and the app's first call gets no answer. So: wait until it made none in the last 20 s.
# 2. ONLINE (TF-457, run 51920182734 try 2, 26 Dec 2026): "0 signature checks" can also mean that trustd is STUCK. All 8
#    secure calls of the app then ended with -1200, the app rightly said "You're offline" and the test went red. So one
#    real secure call must work inside the simulator. If it does not, the simulator starts again, one time.
#    Still no connection = "CLOUD MACHINE" in the log, so the red job is not read as an app bug.
# When the probe itself can not be built or started, only part 1 counts, as before.

NET_PROBE_URL="${NET_PROBE_URL:-https://app.mettleup.fit/robots.txt}"

# $1 seconds, then the command (macOS has no `timeout`).
_limit() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }

# $1 device, $2 rounds of about 10 s.
_trust_quiet() {
  local i n
  for i in $(seq 1 "$2"); do
    n=$(xcrun simctl spawn "$1" log show --last 20s --style compact \
          --predicate 'process == "trustd" AND eventMessage CONTAINS "SecKeyVerifySignature"' 2>/dev/null | grep -c SecKeyVerifySignature || true)
    echo "trustd on $1: ${n:-0} signature checks in the last 20 s"
    [ "${n:-0}" -eq 0 ] && return 0
    sleep 10
  done
  echo "::warning::trustd on $1 still busy after $(($2 / 6)) minutes"
  return 0
}

# Builds the probe one time per job. Returns 1 when there is none.
_net_probe() {
  NET_PROBE="$RUNNER_TEMP/ios_net_probe"
  [ -x "$NET_PROBE" ] && return 0
  [ -e "$NET_PROBE.no" ] && return 1
  if _limit 180 xcrun --sdk iphonesimulator swiftc -target "$(uname -m)-apple-ios16.0-simulator" \
       "$GITHUB_WORKSPACE/scripts/ci/ios_net_probe.swift" -o "$NET_PROBE" > "$NET_PROBE.log" 2>&1 && [ -x "$NET_PROBE" ]; then
    return 0
  fi
  touch "$NET_PROBE.no"
  echo "::warning::the connection probe could not be built; only the wait for trustd counts"
  tail -5 "$NET_PROBE.log" 2>/dev/null || true
  return 1
}

# $1 device, $2 tries. 0 = one secure call worked; 1 = none did; 2 = the probe did not run (says nothing).
_net_works() {
  local i out rc
  for i in $(seq 1 "$2"); do
    rc=0
    out=$(_limit 40 xcrun simctl spawn "$1" "$NET_PROBE" "$NET_PROBE_URL" 2>&1) || rc=$?
    out=$(printf '%s\n' "$out" | tail -1)
    echo "secure call inside $1, try $i: ${out:-no words} (exit $rc)"
    case "$out" in
      "NET OK "*) return 0 ;;
      "NET FAIL "*) ;;
      *) [ "$rc" -eq 142 ] || return 2 ;;   # 142 = stopped after 40 s: the simulator hangs, that counts as a fail
    esac
    sleep 5
  done
  return 1
}

_restart_simulator() {
  xcrun simctl shutdown "$1" 2>/dev/null || true
  xcrun simctl boot "$1" 2>/dev/null || true
  _limit 300 xcrun simctl bootstatus "$1" -b > /dev/null 2>&1 || true
  xcrun simctl status_bar "$1" override --time "9:41" --batteryState charged --batteryLevel 100 2>/dev/null || true
  # The app's own log stream ended with the simulator: start it again, in the same file.
  if [ "$1" = "${UDID:-}" ] && [ -f "$RUNNER_TEMP/log.pid" ]; then
    kill "$(cat "$RUNNER_TEMP/log.pid")" 2>/dev/null || true
    ( xcrun simctl spawn "$1" log stream --level debug --style compact --predicate 'process == "MettleUp" OR subsystem == "com.facebook.react.log"' >> "$OUT/simulator.log" 2>&1 & echo $! > "$RUNNER_TEMP/log.pid" )
  fi
  return 0
}

wait_trust() {
  local rc=0
  _trust_quiet "$1" 48
  _net_probe || return 0
  _net_works "$1" 3 || rc=$?
  [ "$rc" -eq 1 ] || return 0
  # Is it the simulator, or does the Mac itself (or our server) give no answer? Then a restart helps nobody.
  if ! curl -s -o /dev/null --max-time 15 "$NET_PROBE_URL"; then
    echo "::warning::the Mac itself gets no answer from $NET_PROBE_URL; the simulator stays as it is"
    return 0
  fi
  echo "::warning::no secure call works inside $1, but it works on the Mac: the simulator starts again (TF-457)"
  _restart_simulator "$1"
  _trust_quiet "$1" 18
  rc=0
  _net_works "$1" 4 || rc=$?
  if [ "$rc" -eq 1 ]; then
    echo "::error::CLOUD MACHINE: no secure call works inside the simulator, also after a restart (TF-457)"
  fi
  return 0
}
