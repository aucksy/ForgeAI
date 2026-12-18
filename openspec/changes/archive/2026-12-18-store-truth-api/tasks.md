# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Run every command in Git Bash from the worktree root. Work in a
fresh git worktree on the branch land/store-truth-api, started from origin/main when
`git ls-tree origin/main openspec/changes/store-truth-api/tasks.md` prints a line, and from origin/plan/c9-store-truth
when it prints nothing (the plan then lands with the build). Nothing heavy on the laptop: CI runs in GitHub
Actions; locally only `scripts/ci/test_store_truth.py` (pure Python, under 2 seconds). Run `build/c9_edit.py` from
the worktree root. When it stops with "STOP:", it has written nothing: paste its message under "Open from build" and stop.
Commit with `git commit -F <file>`; every commit subject starts with "R-1074"; end each message with the
Co-Authored-By line. Never use --no-verify. This change does not touch land.py or the fault log, so it can build
beside change 8 (wait-guard).

## 0. Change folder and card (app areas: openspec, docs)

- [x] 0.1 openspec: in the first commit on land/store-truth-api add `openspec/changes/store-truth-api/.openspec.yaml` with the two lines `schema: spec-driven` and `created: 2026-12-17` (the landing lock refuses this file on a direct push to main). Proof: `git show --stat HEAD` lists the file.
- [x] 0.2 docs: add `docs/changes/R-1074.json` copied from `docs/changes/_TEMPLATE.json` with: id "R-1074"; title "The store check reads Play's own release list when the Play page shows no version"; lane "standard"; family "CHECK-ON-ONE-SCRAPED-SOURCE: the store read had no way on when the public page lost its version (F406 change 9)"; findings ["openspec/changes/store-truth-api", "F406"]; status "active"; dark false; approved_by ""; session_id = your chat id; file_boundary = every file your commits change; screens []; neighbour_screens []; escapes []; "touches": []; "iphone": {"machine_tag": "", "tag": "none", "why": "a cloud check of Google Play only; no app code", "parity": "", "real_iphone": []}; G0_family done with evidence "proposal.md Root cause"; G1_design done with "openspec/changes/store-truth-api/design.md"; G2_goldfish done with "openspec/changes/store-truth-api/review.md (goldfish-critic, 17 Dec 2026)"; G3 to G7 done false with evidence "" until tasks 1.1 to 3.3 give real proof. When `git ls-tree --name-only origin/main docs/changes/` or any `origin/land/*` branch already holds R-1074.json, use the next free number in every commit subject and paste the number under "Open from build" (no stop). Proof: the card check step of the CI run on the branch passes.

## 1. Code and tests (app areas: scripts, .github, docs)

- [x] 1.1 scripts: run `python openspec/changes/store-truth-api/build/c9_edit.py . tests`, then from `scripts/ci` run `python -m unittest test_store_truth.ApiOnly test_store_truth.ApiOnlyTracker test_store_truth.ReadRun`. Proof (red before the code): it prints "edited scripts/ci/test_store_truth.py" 3 times and the test run ends with a "FAILED (" line (plan run on main 21702262f: failures=9, errors=11 of 26 tests); paste that line in the build notes.
- [x] 1.2 scripts: run `python openspec/changes/store-truth-api/build/c9_edit.py . code`, then from `scripts/ci` run `python -m unittest test_store_truth`. Proof: it prints "edited scripts/ci/store_truth.py" 14 times and "edited .github/workflows/store-truth.yml" 2 times; the test run ends "OK" (plan run: 62 tests); `git grep -n "phone_production_completed" -- scripts/ci/store_truth.py` prints 5 lines or more; `grep -c "s.commit_line(json.load" .github/workflows/store-truth.yml` prints 1 (the workflow itself parses when task 3.1 starts it).
- [x] 1.3 docs: in `docs/system-map/features.json`, add one line right after the line holding the highest `"id":"F-server-<n>"` (n = 622 on main 21702262f; take the highest number on origin/main and every origin/land/* branch at build time, plus 1, as N). The line, with N and with O, A and B = the numbers `grep -n "^on:" .github/workflows/store-truth.yml`, `grep -n "^def do_read" scripts/ci/store_truth.py` and `grep -n "^def apply_live_truth" scripts/ci/store_truth.py` print: `{"kind":"feature","id":"F-server-N","surface":"server","area":"server/ci-workflows","name":"Store read every 6 hours: what phone version Google Play holds (public page and Play's API, or Play's API alone marked api only), the tracker's Live moves and the Live-claims check","roles":["system"],"switch":"none","tier":"free","entry":[".github/workflows/store-truth.yml:O","scripts/ci/store_truth.py:A","scripts/ci/store_truth.py:B"],"status":"live","sources":["file#.github/workflows/store-truth.yml","file#scripts/ci/store_truth.py"],"wi":"A2-server-ci-workflows"},`. Do not edit docs/system-map/gaps.json (the system-map robot rebuilds it). Proof: `python -c "import json;json.load(open('docs/system-map/features.json',encoding='utf-8'))"` prints nothing (the whole file parses), and `git grep -c "store-truth.yml:" -- docs/system-map/features.json` prints 1 or more.
- [x] 1.4 scripts: commit tasks 0.1 to 1.3 as one commit "R-1074: the store check reads Play's own release list when the Play page shows no version (store-truth-api)" whose body says: "The Play page has shown no single version since 10 Dec (phone and watch both in production), so every 6-hourly read was red. Now such a read is api only: green with a warning, phone_live stays the last version a page read proved, and Play's newest completed production release is written beside it; it is red only when Play's API cannot be read. Newer phone rows move to Live by hand ('Published in vX (Play Console Publishing overview, D Mon YYYY).'), which the Live-claims check holds to Play's production (R-667: Play's completed can come before Publish). F406 change 9, decision 39." Proof: `git log -1 --stat` lists openspec/changes/store-truth-api/.openspec.yaml, docs/changes/R-1074.json, docs/system-map/features.json, scripts/ci/store_truth.py, scripts/ci/test_store_truth.py and .github/workflows/store-truth.yml, and nothing else.
- [x] 1.5 .github: push the branch: `git push origin HEAD:land/store-truth-api`. Proof: the push prints the new branch; the pre-push hook passes (no --no-verify).

## 2. Landing (app area: .github)

- [x] 2.1 .github: let the landing robot test and land land/store-truth-api. No phone runs are expected (no file under PHONE_DIRS). Read the CI run: `gh run list --workflow ci.yml --branch land/store-truth-api --limit 3`; its step that runs `test_store_truth.py` and its step "Live claims match the store" pass. Proof: the robot's "LANDED" line for land/store-truth-api in a land.yml run summary (`gh run list --workflow land.yml --limit 5`, then `gh run view <id> --log | grep -i store-truth-api`). When the robot holds it for an owed fault-log lock, paste the hold line under "Open from build" and wait for change 8 (wait-guard) to land; never push to main by hand.

## 3. Live proof (app areas: .github, docs, scripts)

- [x] 3.1 .github: after it landed, start one read by hand: `gh workflow run store-truth.yml --ref main`, then `gh run list --workflow store-truth.yml --limit 1` and `gh run watch <id>` in the background. Proof: the run is green; `git fetch -q origin && git show origin/main:docs/release/store-truth.json | python -c "import json,sys;d=json.load(sys.stdin);print(d['phone_live_source'],d['phone_live'],d['phone_production_completed'])"` prints "api only 0.81.0" and Play's version while the page shows no version (a page read prints "public page and API": paste it in the build notes, no stop); `git log -1 --format=%s origin/main -- docs/release/store-truth.json` prints the commit_line() subject.
- [x] 3.2 docs: from a fresh checkout of origin/main run `python -c "import sys,datetime as t;sys.path.insert(0,'scripts/ci');import store_truth as s;x=s.load_truth('.',fetch=False);_,r=s.apply_live_truth(open('docs/OWNER-INBOX.md',encoding='utf-8').read(),x,lambda f:None,t.datetime.now(t.timezone.utc));print(r['line'])"` (read-only: it writes nothing). Proof: the line starts "Store read:" and, on an api-only read, holds "api only" and "proven on members" (the tracker builder prints this same line).
- [x] 3.3 scripts: the next ci.yml run on main after 3.1 is green: `gh run list --workflow ci.yml --branch main --limit 3`, then `gh run view <id> --log | grep -A3 "check-claims"`. Proof: the step prints no "says Live" problem and the run is green; `git grep -n "phone_live\|wear_production" -- scripts/audit/fix_queue.py` prints only reads of those two keys (the fix list needs no change).
- [x] 3.4 openspec: a fresh agent at high effort runs openspec-verify-change on this folder and writes `openspec/changes/store-truth-api/verify.md` with one row per scenario of specs/store-truth/spec.md (exact title, built, proof: a test name such as `test_store_truth.py ApiOnly.test_no_page_version_keeps_the_proven_version_and_writes_the_api_one`, a run id or a command line from 3.1 to 3.3, PASS). Proof: verify.md lists every "#### Scenario" title once, all PASS; commit it to main as paperwork ("R-1074 Notes: verify.md").
- [x] 3.5 docs: in `docs/changes/R-1074.json` set G3_tests_first (the 1.1 "FAILED (" line), G4_build (the 1.4 commit id), G5_review ("no screens: review.md and verify.md"), G6_proven (the 3.1 run id and verify.md) and G7_delivered (the main commit that holds the change) to done with that evidence, and status "done". Proof: the card check step of the next CI run on main passes; commit it to main as paperwork ("R-1074 Notes: card done").
- [x] 3.6 openspec: run openspec-archive-change for store-truth-api on the branch `land/store-truth-api-archive` (an archive carries .openspec.yaml, which only a land/ branch may bring). Proof: after the robot lands it, `git grep -c "A page with no version makes an" origin/main -- openspec/specs` prints 1 or more.

## Open from build

- 17 Dec 2026 (build chat f4a10903): branch is `land/c9-store-truth` (the starter session named it), not
  `land/store-truth-api`; read that name in tasks 1.5 to 3.4.
- 1.1 red first: "FAILED (failures=9, errors=11)" (26 tests). 1.2: 14 + 2 edits; "Ran 62 tests ... OK";
  phone_production_completed on 9 lines; commit_line in the workflow 1.
- 1.3: F-server-623 (highest was 622 on main and every land/ branch); entry lines 18, 500, 289.
- 1.4: build commit 64f1eb7aa (before rebase). Card check: 0 problems.
- 1.5: held until change 8 (land/wait-guard) is on main: both edit docs/system-map/features.json.
- 1.5: pushed 17 Dec 19:11 UTC after change 8 landed (22e812d22); rebased commits ca00886f1 (plan), 4bbd36b85 (build),
  02bc78739 (notes). Pre-push: "prepush_fast (R-993): clean".
- 2.1: ci.yml run 50135139308 on land/c9-store-truth green (test_store_truth.py step and "Live claims match the store":
  success); land.yml run 50150969456: "land/c9-store-truth: LANDED 02bc7873984a". No phone runs.
- 3.1: store-truth.yml run 50152244764 (by hand, 17 Dec 20:38 UTC) green with "##[warning]the public Play page did not
  show one version ... Play's production holds 0.84.0 (api only); the last version proven on members stays 0.81.0".
  origin/main store-truth.json: "api only 0.81.0 0.84.0". Commit 6972b6b85 "R-667: store read: Play production holds
  phone 0.84.0 (api only; proven on members: 0.81.0)".
- 3.2: on origin/main: "Store read: phone 0.81.0 proven on members (public Play page read 2026-12-10); Play's
  production holds 0.84.0 (api only: the public Play page shows no single version, so newer phone rows move to Live by
  hand), Wear production 0.81.0, read 0 h ago (local file)."
- 3.3 (part): fix_queue.py lines 476-479 only read phone_live and wear_production; no change needed.
- 3.3: ci.yml run 50153256088 on main (e4ca12968, holds 6972b6b85) green; "Live claims match the store" printed
  "Every 'Released in' Live row is served by Google Play." and no "says Live" problem.
- 3.4: verify.md by a fresh agent (high effort): 24/24 PASS after R5-3 was filled in from run 50153256088. No serious find.
- 3.5: card R-1074 done.
- 3.6: moved to the changes archive on land/store-truth-api-archive; new main spec openspec/specs/store-truth.
