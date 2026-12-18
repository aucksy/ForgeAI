# Verify: store-truth-api (card R-1074)

Fresh verifier (not the builder), 18 Dec 2026, on origin/main e4ca12968 (holds the landed build 4bbd36b85, the notes
02bc78739 and the first api-only read 6972b6b85). Every proof below was re-checked by the verifier, not taken from
tasks.md: each test named was read and checks what its scenario says; `python -m unittest -v test_store_truth` from
scripts/ci on e4ca12968: "Ran 62 tests ... OK" (including Claims.test_real_inbox_against_real_truth against the real
docs/OWNER-INBOX.md and the real api-only docs/release/store-truth.json); run logs and annotations were opened with
`gh run view <id> --log` and `gh api .../check-runs/<job>/annotations`.

Live facts read by the verifier:
- store-truth.yml run 50152244764 (workflow_dispatch, 17 Dec 20:38 UTC, head 02bc78739): success; job annotation
  "warning | Store read: api only"; log "##[warning]the public Play page did not show one version ... Play's production
  holds 0.84.0 (api only); the last version proven on members stays 0.81.0. Newer phone rows move to Live by hand.";
  "File updated."; the words "what every member" appear 0 times in the log.
- `git show origin/main:docs/release/store-truth.json`: phone_live 0.81.0, phone_live_source "api only",
  phone_live_proven_at 2026-12-10T03:17:29Z, phone_production_completed 0.84.0, phone_production_waiting 0.84.0,
  public_page {version: null, reason: WHY_PAGE}, wear_production 0.81.0; no page text in the file.
- `git log --oneline origin/main -- docs/release/store-truth.json`: 6972b6b85 "R-667: store read: Play production holds
  phone 0.84.0 (api only; proven on members: 0.81.0)".
- ci.yml run 50135139308 (land/c9-store-truth): success; step "Live claims match the store" success (it printed
  "Store read is 7 days old: the Live claims were not checked": the api-only read did not exist yet).
- land.yml run 50150969456: "land/c9-store-truth: LANDED 02bc7873984a".
- ci.yml on main holding 6972b6b85: run 50153256088 (push e4ca12968) was still queued when this file was written.

## Summary

| Dimension    | Status |
|--------------|--------|
| Completeness | 13/14 tasks ticked after this file (open: 3.6 archive); 5 of 5 requirements built |
| Correctness  | 5/5 requirements implemented; 24/24 scenarios PASS, none failed |
| Coherence    | design.md D1 to D6 followed (checked in scripts/ci/store_truth.py and store-truth.yml on e4ca12968) |

## Scenarios

| # | Scenario (exact title) | Built | Proof | Result |
|---|---|---|---|---|
| R1-1 | still works: a release waiting for Publish is not live | yes | test_store_truth.py LiveVersion.test_waiting_for_publish_is_not_live (page 0.80.0, production 0.81.0 completed: phone_live 0.80.0, phone_production_waiting 0.81.0); ReadRun.test_a_page_with_a_version_keeps_the_page_rule (same inputs through main(--read): phone_live_source "public page and API"); build_state takes min(page, completed) with SOURCE_PAGE | PASS |
| R1-2 | still works: a staged rollout is not live | yes | test_store_truth.py LiveVersion.test_staged_rollout_is_not_live (page 0.81.0, production 0.80.0 completed + 0.81.0 inProgress 20 %: phone_live 0.80.0); _newest(rels, ("completed",)) counts only completed | PASS |
| R2-1 | the real page of 17 Dec 2026 | yes | test_store_truth.py ApiOnly.test_the_real_no_version_page_shape_gives_no_version (PAGE_NO_VERSION holds `"141":[[null,[]],...`: page_version is None) | PASS |
| R2-2 | the page shows no version after a page read of 0.81.0 | yes | test_store_truth.py ApiOnly.test_no_page_version_keeps_the_proven_version_and_writes_the_api_one (prev 0.81.0 read 2026-12-10T03:17:00Z, production 0.85.0: phone_live 0.81.0, proven_at 2026-12-10T03:17:00Z, completed 0.85.0, waiting 0.85.0, source "api only", reason WHY_PAGE); live: store-truth.json on main (0.81.0 proven 2026-12-10, production 0.84.0) | PASS |
| R2-3 | no earlier page read | yes | test_store_truth.py ApiOnly.test_with_no_earlier_page_read_the_phone_version_stays_unknown (phone_live None, source "api only", completed 0.85.0, is_fresh False so the tracker moves nothing) | PASS |
| R2-4 | a carried version never goes above Play's production | yes | test_store_truth.py ApiOnly.test_a_carried_version_never_goes_above_play_production (prev 0.81.0, production 0.80.0: phone_live 0.80.0); build_state: min(carried, completed) | PASS |
| R2-5 | the page could not be fetched | yes | test_store_truth.py ApiOnly.test_a_page_that_could_not_be_fetched_says_so; ReadRun.test_a_page_not_fetched_after_a_page_read_keeps_the_proven_version (fetch_page None through main(--read): rc 0, reason WHY_PAGE_FETCH, phone_live 0.81.0); fetch_page tries 3 times (`for _ in range(3)`) | PASS |
| R2-6 | api only counts only completed releases | yes | test_store_truth.py ApiOnly.test_api_only_counts_only_completed_releases (0.84.0 completed + 0.85.0 inProgress 0.2: completed 0.84.0, waiting 0.85.0, rollout 0.2) | PASS |
| R3-1 | no version on the page, API read | yes | store-truth.yml run 50152244764: success, annotation title "Store read: api only", "File updated."; origin/main store-truth.json phone_live_source "api only"; ReadRun.test_no_version_page_and_a_readable_api_write_an_api_only_read (rc 0, "::warning title=Store read: api only::", no "::error") | PASS |
| R3-2 | the API cannot be read | yes | test_store_truth.py ReadRun.test_an_api_that_cannot_be_read_is_red_and_writes_nothing (read_tracks raises: rc 1, file unchanged, WHY_API "Play's track list could not be read" in the log) | PASS (tests only; not seen live) |
| R3-3 | the API holds no completed production release | yes | test_store_truth.py ReadRun.test_no_completed_production_release_is_red_and_writes_nothing (internal track only: rc 1, nothing written, WHY_NO_PROD in the log); ApiOnly.test_no_completed_production_release_stays_unknown | PASS (tests only; not seen live) |
| R3-4 | still works: a page with a version | yes | test_store_truth.py ReadRun.test_a_page_with_a_version_keeps_the_page_rule (PAGE_141 0.80.0, production 0.81.0: rc 0, phone_live 0.80.0, "public page and API", no "::warning") | PASS |
| R3-5 | page reads hours apart do not commit again | yes | test_store_truth.py ApiOnly.test_page_reads_hours_apart_do_not_commit_again (two page reads 6 h apart: should_commit False); should_commit strips read_at and phone_live_proven_at | PASS |
| R3-6 | the commit says api only | yes | test_store_truth.py ApiOnly.test_the_commit_line (exact subject); store-truth.yml commits with `s.commit_line(json.load(...))`; live commit 6972b6b85 "R-667: store read: Play production holds phone 0.84.0 (api only; proven on members: 0.81.0)" | PASS |
| R4-1 | rows at or below the proven version still flip | yes | test_store_truth.py ApiOnlyTracker.test_rows_at_or_below_the_proven_version_still_flip (api only, phone_live 0.81.0, F1 in v0.81.0: Live; line says "api only" and 0.85.0); the Details text "Released in v0.81.0." comes from the same code path MarkShipped.test_tag_at_live_flips checks word for word; task 3.2 line re-read in tasks.md | PASS |
| R4-2 | a newer phone row waits for a hand move | yes | test_store_truth.py ApiOnlyTracker.test_rows_above_the_proven_version_wait_for_a_hand_move (phone_live 0.80.0, production 0.85.0, F1 in v0.81.0: Next release, nothing flipped, held line holds "by hand" and "Published in v0.81.0 (Play Console Publishing overview, D Mon YYYY)."); a row above production: test_rows_above_play_production_are_held_with_plain_words | PASS |
| R4-3 | a wrong Live row still moves back | yes | test_store_truth.py ApiOnlyTracker.test_wrong_auto_rows_still_move_back (F2 "Released in v0.81.0." with phone_live 0.80.0: back to Next release, back line says "api only") | PASS |
| R4-4 | still works: a page read flips a row to Live | yes | test_store_truth.py ApiOnlyTracker.test_a_page_read_still_flips_rows_to_live; MarkShipped.test_tag_at_live_flips (Details "Released in v0.81.0. Built 25 Nov."); MarkShipped.test_tracker_mark_shipped_uses_the_truth (the tracker builder's mark_shipped) | PASS |
| R4-5 | still works: watch and admin rows are held | yes | test_store_truth.py ApiOnlyTracker.test_watch_and_admin_rows_are_held_as_before (api only); MarkShipped.test_admin_and_watch_rows_held (page read, also with wear_production set) | PASS |
| R4-6 | still works: old copies of the store script | yes | Ran the OLD code (18 Dec 2026): `git worktree add --detach %TEMP%/st-old-r46 4bbd36b85~1` (ca00886f1, the store script before this change: 0 lines with phone_production_completed), origin/main's docs/release/store-truth.json and docs/OWNER-INBOX.md copied in, then from it `python -c "import sys,datetime as t;sys.path.insert(0,'scripts/ci');import store_truth as s;x=s.load_truth('.',fetch=False);now=t.datetime.now(t.timezone.utc);inbox=open('docs/OWNER-INBOX.md',encoding='utf-8').read();txt,r=s.apply_live_truth(inbox,x,lambda f:None,now);print(r['flipped'],r['held'],r['back'],txt!=inbox,r['line'])"`: truth "0.81.0 api only 0.84.0"; flipped [], held [], back [], inbox unchanged, "Store read: phone 0.81.0 live, Wear production 0.81.0, read 1 h ago (local file)." The same run with tag_for = v0.84.0 and v0.81.0 also flipped nothing (the real inbox has 0 "Next release" rows). So the old code was also run on the old test file's BACKLOG fixture (test_store_truth.py BACKLOG, status_of) with the real api-only read: tag v0.84.0 gives F1 "Next release", flipped [], held "F1 Phone number backup: in v0.84.0, Play serves 0.81.0 to me..." (old wording), F5 and F7 held, back []; tag v0.81.0 gives F1 Live ("F1 -> v0.81.0"), F2 ("Released in v0.81.0") not moved back. Temp worktree removed (`git worktree remove`) | PASS: the old copy flips no row above 0.81.0 to Live; it only moves rows up to the page-proven phone_live |
| R5-1 | a hand move above Play's production | yes | test_store_truth.py ApiOnlyTracker.test_a_hand_move_above_play_production_is_a_claim_problem (F8 "Published in v0.86.0", F9 "Published in v0.85.0", production 0.85.0: one problem naming F8 and 0.85.0) | PASS |
| R5-2 | a Released claim above the proven version | yes | test_store_truth.py ApiOnlyTracker.test_a_released_claim_above_the_proven_version_says_how_to_move_it_by_hand (one problem naming F2, "api only", "Published in v0.81.0") | PASS |
| R5-3 | still works: the real tracker against the real read | yes | local: Claims.test_real_inbox_against_real_truth "ok" on e4ca12968; CI: ci.yml run 50153256088 on main (e4ca12968, holds the api-only read 6972b6b85) green, step "Live claims match the store" success, printed "Every 'Released in' Live row is served by Google Play." and no "says Live" problem | PASS |
| R5-4 | still works: the audit fix list reads the phone version | yes | Ran the fix list's own reader (18 Dec 2026) in D:\Apps\ForgeAI\wt-c9, whose docs/release/store-truth.json equals origin/main's (`git diff --quiet origin/main -- docs/release/store-truth.json`: same): `python -c "import sys,json;sys.path.insert(0,'scripts/audit');import fix_queue as q;t=json.load(open('docs/release/store-truth.json',encoding='utf-8'));print('file',t['phone_live'],t['phone_live_source'],t['phone_production_completed'],t['wear_production']);r=q.live_refs('.');print({k:(v[0],len(v[1])) for k,v in r.items()})"` printed "file 0.81.0 api only 0.84.0 0.81.0" and "{'phone': ('v0.81.0', 5646), 'watch': ('v0.81.0', 5646), 'panel': ('deploy-panel-20261216T021930Z', 7143), 'hq': ('deploy-hq-20261213T060459Z', 6835)}": fix_queue.live_refs gives phone v0.81.0 (the proven version), not Play's 0.84.0. scripts/audit/test_fix_queue.py has no live_refs test, so none was used | PASS |

## Issues

CRITICAL: none.

WARNING:
- R5-3 is not yet proven in CI: the real claims check has not run on main against the api-only read. Fill in the
  ci.yml run id under task 3.3 when run 50153256088 (or the next main run) ends green.

SUGGESTION:
- R3-2 and R3-3 (red runs) are proven by tests only; that is expected, as no live run should go red on purpose.
- R4-6 is proven by reading the old code, not by a test that runs the old copy against an api-only file.
- An api-only read carries the 10 Dec page proof forward with a new read_at, so the read stays "fresh" (7-day rule)
  for as long as the page shows no version. It never raises phone_live (capped at production), so no row can move to
  Live on Play's API words alone; noted only so the next plan knows the proof date lives in phone_live_proven_at.

## Final assessment

No critical issues found in the checks that ran. 0 warnings (R5-3 passed on main ci.yml run 50153256088, filled in by the build chat), 3 suggestions.
Task completion is not final: 3.3, 3.5 and 3.6 are open, and 3.4 closes with this file.
