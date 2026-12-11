# Landing code on main (R-929, 6 Dec 2026)

Main moves only to a commit whose CI already passed with current main inside it.

**Code** (anything that is not paperwork): push it to a land branch, never to main.

    git fetch origin && git rebase origin/main
    git push origin HEAD:land/<short-topic>

CI runs on the branch. The robot (`.github/workflows/land.yml`, rules in `scripts/ci/land.py`) then:
- green and main inside: fast-forwards main to that exact commit and deletes the branch;
- green but main moved on: rebases the branch and runs CI again (main moved only by paperwork: lands at once);
- red: leaves main alone and keeps the branch; fix it and push to the same branch again;
- conflict: stops; rebase it yourself and push with `--force-with-lease`.

Check a branch (plain script, no waiting helper needed): `python scripts/ci/land.py status land/<short-topic>`.
After the robot rebased your branch, `git pull --rebase` before pushing to it again.

**Paperwork** may still go straight to main: `docs/**` (not the docs code reads), `*.md`, cards in `docs/changes/`
(they must pass the card check), and the release bump (only the `"version"` line of `apps/mobile/app.json`).
v* tags are pushed as before.

**Release pause:** after his release approval, the release chat pushes `docs/LAND-PAUSED.md` (one line: which
version) straight to main, so nothing else lands before the tag; it deletes the file after the tag. The version
bump itself goes to `land/release-<version>`, which still lands while paused. A bump that changes only the `"version"`
line and `PROGRESS.md` may go straight to main; one that also changes code (for example the What's new date in
`whatsNew.ts`) lands through `land/release-<version>`, and the robot then starts the phone round (qa-autostart).

**Emergency only:** every code commit of a direct push carries a line `Direct to main because: <reason>`.
The laptop hook (`red_main_guard.py`) refuses any other direct code push to main.

**Before every push (R-993, 11 Dec 2026):** git runs `scripts/githooks/pre-push` (rules: `scripts/ci/prepush_fast.py`).
It refuses code pushed straight to main (the same rule as `land.py direct-check`), runs every quick step of ci.yml's
check job on the pushed commit (read from ci.yml, so a new quick lint runs here the day it is added), and runs each new
or changed test file alone. Turn it on once per clone: `git config core.hooksPath scripts/githooks` (the ForgeAI
checkout on the laptop has it; every worktree of it shares it). Never push with `--no-verify`.

**Owed locks expire (R-993, owner 11 Dec 2026):** every row of `docs/qa/test-faults.jsonl` whose lock is `owed:` is
due 7 days after its date (rows from before 11 Dec: 7 days after 11 Dec). Once one is overdue, the robot holds every
other land branch ("held: ... TF-nnn ...") until a branch builds an overdue lock (the check, plus its commit as the
row's lock). Release branches and a tip that says `Fixes red: <run>` still land. See what is due:
`python scripts/ci/test_faults.py report` (each OWED line shows its due day) or `test_faults.py overdue`.

