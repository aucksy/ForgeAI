#!/usr/bin/env bash
# TF-253 (23 Dec 2026, run 51287304963): the public library server (Maven Central) answered 429 "Too Many Requests" to a
# cloud machine, and the watch tests were red though no test ran. This runs the given command; when it fails AND its own
# output says that a download failed for a server or network reason, it waits and tries again (60 s, then 180 s). Any other
# failure (a red test, a code error, a missing library: 404) ends at once with the command's own exit code.
#   bash scripts/ci/download_retry.sh <command> [args...]
set -u
log=$(mktemp)
for wait in 60 180 0; do
  "$@" 2>&1 | tee "$log"; rc=${PIPESTATUS[0]}
  [ "$rc" = 0 ] && exit 0
  # The test tool (Robolectric) fetches its Android files itself, inside the tests (run 51312135684: 313 tests, each red at
  # MavenArtifactFetcher). Only when EVERY red test stopped there was nothing tested; one other red is a real answer.
  red=$(grep -cE "^[^>]+ > .+ FAILED" "$log"); lib=$(grep -c "at MavenArtifactFetcher.java" "$log")
  if [ "$red" -gt 0 ] && [ "$lib" -ge "$red" ]; then echo "every red test ($red) only missed a download"
  else
  grep -qE "status code (429|5[0-9][0-9]) |[Rr]ead timed out|[Cc]onnect timed out|[Cc]onnection reset|Remote host terminated the handshake" "$log" || exit "$rc"
  # A test that ran and failed is a real answer, whatever else the log says.
  grep -qE "There were failing tests|[0-9]+ tests completed, [0-9]+ failed" "$log" && exit "$rc"
  fi
  [ "$wait" = 0 ] && { echo "::error::CLOUD: the library server refused 3 times; nothing was tested"; exit "$rc"; }
  echo "::warning::CLOUD: a library download was refused (not our code); trying again in $wait s"
  sleep "${RETRY_WAIT:-$wait}"
done
