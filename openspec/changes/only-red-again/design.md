# Design
- `scripts/ci/only_red.py`: the pure rules. `land.OldRuns`: git and GitHub. `flows_to_check.py --part-flows`: the flow
  files of each part. Results are read by phone_gate.py's readers.
- App key = land.app_key(): the change key's files without flow files, strict (review.md 6) (`.yaml`, `.yml` under apps/mobile/qa/ and .maestro/). Same app key = same app
  and same tools, as far as the BRANCH changed them.
- **Confirmed by MAIN (25 Dec 2026):** tools and app code that a rebase brings in from main do not drop a pass. Today's robot does
  the same (a clean rebase keeps the change key), and the full round on main each night covers it. Flow files from main DO count. On 25 Dec main had changed
  run-device-qa.sh between the two pushes, so the strict reading would have kept nothing on land/help-videos.
- A repair run carries `noaffected` in only=: without it qa-device.yml also runs every part the branch touches.
- A part whose flows the runner names on the fly (br inv invf u482 ua ub uf ug uk uv) runs again at any Android or shared
  flow change.
- A branch flow used outside the parts, or known to no part: nothing is kept.
- More than 40 parts to run again on a whole round: the whole round, as before (the robot finds its runs by name).
- An old run whose app is the same is never cancelled, also when all its parts must run again.
- The red runs are not read again while the repair run goes or is red (GitHub gives 1,000 calls an hour).
- A network fault or limit while reading: wait, start nothing. A log that is gone: the part runs again.

## Impact map of task 1.11 (26 Dec 2026)
| Place | What changes there | Still works |
|---|---|---|
| `scripts/ci/phone_gate.py` gate() in release-apk.yml (Android tag) | The base round may be a landing round | A round of a commit that is no ancestor counts nowhere; a red part stays red; what changed after the round runs again (`release_scope.py`) |
| `scripts/ci/phone_gate.py --ios` before TestFlight | The whole iPhone run and the night trials of a landing count, also with the robot's key in the name | A run whose build failed or that was cancelled proves no green |
| `scripts/ci/release_preflight.py` and `scripts/ci/release_ready.py` | They read the same verdict, so they ask for fewer runs | They start only what the verdict names |
| Journeys (`judge_journeys`) | A journeys run on a land/ branch counts too | Each red one of the last 7 days needs its cause row, as on main |
| `scripts/ci/nightly.py`, `scripts/ci/land.py` | none: they do not read this list | The night round on main goes on |
| `scripts/ci/phone_gate.py` paperwork_heads (task 1.14) | A change of the check's own 4 files on top of a tested commit keeps that commit's runs | Any other script, test, workflow or app file between them drops them, as before; ci.yml must be green on the changed check itself (ci_ancestor keeps the stricter list) |
