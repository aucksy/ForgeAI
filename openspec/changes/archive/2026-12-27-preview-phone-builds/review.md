# Review: preview-phone-builds (goldfish-critic, 17 Dec 2026)

Reviewer: goldfish-critic helper (fresh, no chat context), given this folder, docs/system-map, openspec/specs and the
code at origin/main 58d2dffe1. Read-only. Its report, condensed; then what the plan changed.

## Findings

SERIOUS A1. The same commit on preview/ and land/ can land half-checked: land.py judges CI by commit, not branch, and
counts any one green run; a preview/ run skips the land-only checks (whole-branch range checks, Razorpay job). D13
and task 3.1 pushed the same commit to both.
A2. A preview installed from Chrome counts as a GitHub copy, so after each real release it offers "Update now", which
installs the real app as a second app (different id) and interrupts tests.
A3. Google Drive drive.file access is shared by every client of the Google project: the preview finds the real
"MettleUp" backup folder, becomes the newest backup and pruning can delete older real backups. A real account in the
preview also mixes test workouts into the real cloud history.
A4. The preview was to be signed with the public Android debug key. With that key registered for Google sign-in,
anyone could build a look-alike app that gets real MettleUp Google sign-ins and Drive access, or push an "update" over
the installed preview.
A5. Task order needed decisions: 3.1 pushed land/ before the proofs and docs; task 0.1 and task 1.4 both claimed the
first commit.
B1. Amber behind the orange logo has low contrast; with themed icons (Android 13+) the monochrome layer makes the
preview look identical to the real app.
B2. Preview crash reports carry the live version number. B3. HQ's downloads table shows a "preview" row whose count
resets on every rebuild. B4. One app id for every change: an older link after a newer one fails (lower version code);
the 14-day clean-up deletes links still listed on the Release approval tab.
B5. `echo "asset=$(...)"` hides a helper failure from `set -e`. B6. Two weak proofs (system map test reads only sample
files; land.py can never show preview/ names). B7. Phone-number sign-in is off in store-style builds (F203), so the
preview signs in with Google only; the guide must say Plus buying does not work in the preview.
C1. Two first runs at once both try `gh release create`. C2. Each preview push also runs full CI.
Checked and fine: the Gradle overlay, app_name override, adaptive icon override, allowBackup replace, google-services
client pick, no provider clash, the id tests, every member path reads /releases/latest or v-tags only.

## What the plan changed (every A finding and every B under 10 minutes)

| Finding | Change |
|---|---|
| SERIOUS A1 | D13: land/ never gets a commit that went to preview/: its head is always the new commit that writes `Preview yes:` or `Preview skipped:`. Tasks reordered so the land/ push is last and its head is new. Asked the testing-framework chat to filter runs by branch (note f408-preview-needs.md) |
| A2 | D15: the workflow marks the build (app.json extra.preview = true, in the runner only); the update card skips a preview build; checked in the APK by the workflow |
| A3 | D15: a preview build keeps Drive backups in its own folder "MettleUp Preview"; guide and spec: test accounts only |
| A4 | D4 and Question 1 rewritten: a private preview key he makes with one click (stored straight into GitHub secrets, never shown); Firebase gets that key's fingerprint, never the public debug key's. Option "test key" kept for his choice |
| A5 | Tasks reordered; the first-commit clash removed |
| B1 | Icon: blue #1D4ED8 background and no monochrome layer (preview copies of ic_launcher.xml and ic_launcher_round.xml) |
| B2 | Out of scope, said in the guide (crash reports from the preview show the live version) |
| B3 | Said in design D11 (one "preview" row; its count is not a real download count) |
| B4 | Guide: install only the newest link; an older one needs an uninstall. Clean-up moved from 14 to 60 days |
| B5 | Names step assigns to variables first, then writes outputs |
| B6 | System map proof is a JSON read of the new line; the land.py log proof is replaced by the land.yml trigger lines |
| B7 | Proposal and guide: Google sign-in only (as the store app); Plus buying does not work in the preview |
| C1 | Release create tolerates a race (create, else view) |
| C2 | In the note to the testing-framework chat (request 3) |
