#!/usr/bin/env bash
# R-920 (6 Dec 2026): start the throw-away local Supabase for the CI database job, trying again (3 tries in all)
# ONLY when Docker reports a busy host port ("failed to bind host port 0.0.0.0:54322/tcp: address already in use"),
# which turned main red twice on 5-6 Dec with no code fault. Any other failure (a broken migration, bad SQL) fails at
# once and is never retried. If all 3 tries hit a busy port, the step still fails.
# Usage: bash scripts/ci/supabase_start_retry.sh <args for "supabase start">
# Test knobs (dry runs only): R920_SLEEP=0 skips the waits, R920_DRY=1 skips the port reservation.
set -uo pipefail

TRIES=3
SLEEP=${R920_SLEEP:-1}
log=$(mktemp)

warn() { echo "::warning::R-920: $*"; }

# Keep outgoing connections off the stack's ports (54320-54329), so they cannot grab 54321/54322 first. Best effort.
if [ -z "${R920_DRY:-}" ] && command -v sudo >/dev/null 2>&1; then
  sudo sysctl -w net.ipv4.ip_local_reserved_ports=54320-54329 >/dev/null 2>&1 || warn "could not reserve ports 54320-54329 (carrying on)"
fi

ports_busy() { command -v ss >/dev/null 2>&1 && ss -ltn 2>/dev/null | grep -Eq ':5432[12][[:space:]]'; }

for try in $(seq 1 "$TRIES"); do
  echo "R-920: supabase start, try $try of $TRIES"
  if timeout 480 supabase start "$@" 2>&1 | tee "$log"; then
    exit 0
  fi
  if ! grep -Eq 'address already in use|failed to bind host port' "$log"; then
    echo "::error::R-920: supabase start failed for a reason other than a busy port (see the log above); not retrying"
    exit 1
  fi
  if [ "$try" -eq "$TRIES" ]; then
    break
  fi
  warn "supabase start hit a busy port (try $try of $TRIES); cleaning up and trying again"
  echo "R-920: who holds the ports:"
  (sudo ss -ltnp 2>/dev/null || ss -ltn 2>/dev/null) | grep -E ':5432[0-9]' || echo "  (nothing listening on 5432x now)"
  docker ps -a 2>/dev/null || true
  timeout 60 supabase stop --no-backup || warn "supabase stop failed (carrying on with docker clean-up)"
  docker ps -aq --filter name=supabase | xargs -r docker rm -f >/dev/null || warn "removing supabase containers failed"
  docker volume ls -q --filter name=supabase | xargs -r docker volume rm -f >/dev/null || warn "removing supabase volumes failed"
  docker network ls -q --filter name=supabase | xargs -r docker network rm >/dev/null || warn "removing supabase networks failed"
  waited=0
  while ports_busy && [ "$waited" -lt 30 ]; do sleep "$SLEEP"; waited=$((waited + 1)); done
  [ "$SLEEP" = "0" ] || sleep 5
done

echo "::error::R-920: supabase start failed $TRIES times on a busy port"
exit 1
