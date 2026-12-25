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
