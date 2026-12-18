# Review: new-flow-preflight (12a, R-1099)

Fresh goldfish-critic, 18 Dec 2026, given the change folder, docs/system-map, openspec/specs and the code at plan base
52bd83bdd. 6 serious finds, 9 more, and 3 inputs from the chat. Each find below names the plan section that now
fixes it. Every new check names the old check it replaces ("a fix replaces or simplifies an old check").

## Serious

1. **Called workflows ask for more rights than the caller gives, so every round fails at start.** qa-tryout.yml gave
   its callers only `contents: read, actions: read`, but the called qa-device.yml jobs ask `actions: write`
   (device-qa and tell-robot), task 4.4 (e) adds `contents: write` (qa-device.yml report, ios.yml flows), and task
   3.4 (b) adds `actions: write` to ios.yml. GitHub refuses a called job that asks more than its caller grants.
   Fix in plan (done): task 1.2 (b) and (c) (each calling job grants `actions: write, contents: write`; top level stays
   read), new test file scripts/ci/test_called_rights.py (task 1.2 (d)) that reads every `uses:
   ./.github/workflows/<x>.yml` caller in every workflow and fails when a called job asks more than its caller
   grants; design A1.1. Replaces: finding the refusal in the first real round.

2. **A kept app skips "Fingerprint the APK", so every shard's "Same APK" step fails.** Task 3.3 (b) put the kept-app
   condition on every later build step, including the fingerprint, so `sha256` is empty and the shard check exits 1
   in every qa-device run; the permission-list file the shards copy is also missing on a kept app. Fix in plan (done): task
   3.3 (b) (the fingerprint and the permission list run on every path, after the APK is found, restored or built;
   both files travel in the qa-apk artifact) and (c); test_kept_app.py pins "the hash step has no kept-app
   condition"; task 3.7 now expects the device-qa job green. Replaces: nothing (the shard check stays unchanged).

3. **A shared step or phone-test tool change is held forever.** Task 1.4 set `whole_android`, but task 1.16 (b) never
   passed it on, no task started stage 2, the report job could not start runs, nothing wrote the "whole-android"
   record the gate needs, and task 4.8 (c) removed the robot's strict whole run. Fix in plan (done): task 1.4 (whole_android
   also for a changed Android shared sub-flow; new output `whole_files`), new task 1.18 (jobs `stage1`,
   `android-whole-owner`, `android-whole-default` in the same round: an empty `only` with `tryout: true` after stage 1
   reads clean; the report writes the `whole-android` record keyed on the blobs of `whole_files`), task 1.6 (d)
   (artifact names apart for the whole calls), task 4.3 (`ids_of` for whole-android), task 4.8 test case (the record
   releases the hold); design A1.2 step 3. iPhone stage 2 runs in the one ios.yml call of the round (task 1.16 (b)).
   Replaces: the robot's strict whole Android run for a tool edit (task 4.8 (c)).

4. **The gate's app key cannot be worked out off a runner.** The Android key uses `$ImageOS`, `$ImageVersion` and the
   Java line, which exist only on a GitHub machine, and "latest" image files flip during GitHub's image rollouts.
   Fix in plan (done): task 4.2 (b) (`matches(rec, file_ids, change_key, maestro)` = equal file ids, a non-empty
   equal change_key and the Maestro pin; app key, image and runtime stay on the record for information; `lookup`
   takes `--change-key` and `--maestro`; its cases rewritten), task 4.3 (`missing(entries, records, ids_of,
   change_key, maestro)`; `ids_of` written out for every kind through `tryout_results.file_ids`; `versions(head)`
   = the Maestro pin only), task 4.4 (e) (the "latest" copy kept for information only), tasks 1.13 and 2.4 (one
   `file_ids` function both sides call; a journey keyed on run-journeys.sh and the changed apps/ files); design
   A4.1, A1.8 and A3 risks; spec "Try-out results are kept by exact versions" and "Maestro is pinned" (a moved
   image keeps the round counting), the A4 scenarios say "change key"; proposal A3 and A4 lines. Replaces: the
   app-key and image comparison in the gate.

5. **Two new pushes in every shared report job can turn shared runs red.** Task 4.4 (e) pushes to tryout-results from
   every qa-device report and the ios.yml label step with no guard; a race, a missing versions.json or a shallow
   merge-base fails the job. Fix in plan (done): task 4.4 (e) (`continue-on-error: true`, a `::warning::` line, an explicit
   unshallow and fetch of main first) and a new case in test_tryout_workflow.py pinning all three on both steps.

6. **Rounds and the daily cap count records, not rounds.** Each round writes 2 records per test (owner and default,
   big and small), so the cap stops after 2 rounds, rounds read 1, 3, 5 and the goal measure doubles; the cap keyed on
   the test file alone locks an unchanged, correct flow out for the day after 3 app fixes while the gate refuses
   land/ (deadlock); the report's `if: always()` writes records for cancelled rounds. Fix in plan (done): task 1.4
   (`refusal` counts distinct run ids with a fault verdict for the same test, file ids and change key), task 1.13
   (`day_records`), task 1.14 (d) (round = 1 + distinct earlier run ids), task 1.2 (b) (report `if: ${{ !cancelled()
   }}`); design A1.9; spec scenario "a fourth round of the same version". Replaces: the record-count rule.

## Other finds

7. **The start guard refuses `gh workflow run qa-device...`.** Tasks 1.1 (e) and 3.7 would stop there. Fix in plan (done):
   both use `python scripts/ci/qa_dispatch.py --ref lab/<x> --only uh --profile default`; the iPhone dispatch in 3.7
   keeps `gh workflow run ios.yml` (the iPhone guard is off until task 9.1), said in the task.

8. **Every app change and Preview build waits for a lab/ round; `ids_of` was undefined for the type check.** Fix in
   plan (done): proposal owner summary "Expected minutes" (two new rows: an app change touching old phone tests
   waits about 10 to 45 minutes for a lab/ round and the robot reruns those parts, about 25 Android and 18 iPhone
   machine minutes; a preview/ push waits only for its code tests, about 5 to 10 minutes), task 4.3 (`ids_of` for
   typecheck = the tree id of the app folder; a typecheck entry is never in `missing`, because the push's own ci.yml
   type check is its record; a test case), design A4.1 and A4.4. Replaces: the try-out wait for type checks.

9. **(suspected) land/release-* could be held by the gate** when app.json counts as broad. Fix in plan (done): task
   4.3 (`prepush` returns [] for refs/heads/land/release-*, a test case), task 4.8 (a) (no hold when
   `land.is_release_branch(branch)`, a test case); design A4.3 "Release branches". Same rule as land.py
   `needs_phones` today.

10. **Maestro in ci.yml makes get.maestro.mobile.dev a single point of failure for every build check.** Fix in plan
    (done): task 5.9 (b) and (c) (ci.yml always uses `flow_syntax.py --engine python`, no Maestro and no Java; the
    step is named "Phone-test files check (flow syntax)"; a case pins no install-maestro in ci.yml), task 5.10 (a)
    (`maestro check-syntax` runs only in the try-out `checks` job, when proven at the pin); design A5.2; spec
    requirement text.

11. **(suspected) The selector check knows only `testID=` literals.** Other id forms, system ids and the planted bad
    samples would fail `--all`. Fix in plan (done): task 6.1 (d) (the flow's `id:` read with PyYAML; the id forms
    that count: `testID="x"`, `testID='x'`, `testID={"x"}`, `` testID={`x`} ``, a template's fixed start as a prefix;
    system ids `^(android:id/|com\.android\.|com\.google\.android\.|android\.)` or holding `:id/` skipped; an id
    built from a variable goes on the allow list's new `"ids"` map, task 6.1 (h)) and new (i) (`SKIP_PATH =
    "/tryout-samples/"`, one rule, pinned in a test), with test cases; design A6.1.

12. **The tap-lint exemption is app-wide.** A common word such as "Save" in any choice label anywhere loosened R-874
    for every named control. Fix in plan (done): task 6.3 (a) (exempt only when the choice label sits in one of the
    matched control's files; button_names.named_labels gains a `files` set, additive) and cases: "Save" on a named
    control still refused when its choice label is in another file, named_labels keeps `ids` and `unnamed`; design
    A6.3.

13. **"Runs first in the try-out" was printed for pushes that get no round.** Fix in plan (done): task 5.4 (b) rule
    (1) (that line only on a refs/heads/lab/ push; every other push prints "<step>: over 60 s here; land CI runs
    it") and its cases; design A5.1; spec requirement text, scenario "a step still slow on the changed files" (lab/)
    and new scenario "a step still slow on a land/ push".

14. **Nits on the try-out workflow.** Fix in plan (done): The `workflow_dispatch` input `ref` was unused, and a dispatch on main gave a red
    "Try-out" run on main: the trigger is dropped (task 1.2 (b), design A1.1). `ios-tryout` is NOT in ios.yml's
    TRIAL_NAMES; the name check accepts it only in a try-out call, pinned in test_tryout_ios.py (task 1.10 (c)).

15. **The pre-push time rule ran unchanged-input steps.** Fix in plan (done): rule (2) of task 5.4 is dropped
    (simpler): a step whose READS the push does not touch is not run and prints its "land CI runs it" line; HEAVY_S,
    SLOW_S and READS_CAP_S go; `pick_steps` stops reading the times file, the runner still records times; the old
    time-rule tests in test_prepush_fast.py are deleted in the same commit (task 5.4 (a)); design A5.1. Spec
    requirement text and scenario "still works: a push that changes nothing a step reads" updated.

## Inputs from the chat

a. **card_check reads every R-<n> in a subject that touches apps/.** Fix in plan (done): the tasks.md header
   "Commit" paragraph and task 0.1 (subjects name R-1099 only, other ids in the body; the card docs/changes/R-1099.json
   does not exist on main on 18 Dec, so new task 0.2 creates it from _TEMPLATE.json, lane full, approved_by "Yes,
   go" 2026-12-18 13:36 UTC, and runs card_check.py locally) and new task 0.3 (`commits_needing_cards` passes when
   at least one named id has a card; test_card_check.py updated in the same commit; replaces the every-id rule).

b. **scripts/ci/test_tap_lint.py does not exist at base.** Fix in plan (done): task 6.3 and design A6.4 (a NEW file
   with its own ci.yml line; the R-874 still-refused case and the "Save" case are new cases there;
   test_r874_test_guards.py stays unchanged and green, run once locally after the change).

c. **features.json gives F-server-623 to two rows.** Fix in plan (done): task 7.5 (a) (checked on main 18 Dec: the
   highest F-server id is 623 and 624 is free, so the store-read row becomes F-server-624 unless landing-train fixed
   it first; the files naming the store read are listed, history notes in docs/TIME-LOST kept; system_map.py `main`
   refuses a duplicate id through new `duplicate_ids()` with a case in test_system_map.py; replaces finding it by
   hand in a merge). Also found: gym-links-open-the-app task 7.3 names "row F-server-623 (its switch line)" for
   JOIN_LINK_PLAY, which matches neither row (both have switch "none"); left for that change.

d. **Chat reports: help-article words and the What's new stability flag were found in CI.** Fix in plan (done): new
   task 5.11 (a) and (b) and design A5.1 (`node --test deploy/panel/helpArticles.test.mjs` and release_notes_check.py
   before the push, and after a merge of main through the new post-merge hook, task 5.11 (d); replaces finding them
   in land CI, F438 runs 50310099753 and 50330925246).

f. **Chat report (3rd of its kind, F438 CI run 50334907888, about 15 min): a test pinned an exact app line, the app
   line changed in the same branch, and the stale-test / changed-words guard (R-895 / R-1050 family, plain Python,
   no packages) caught it only in CI.** Fix in plan (done): new task 5.11 (c) also runs that guard on the pushed diff before
   the push (and after a merge of main), and task 5.3 gives its step a READS list holding apps/mobile/src/ and the
   test folders, so task 5.4 rule (1) runs it whenever a push changes an app line. Replaces: finding a pinned stale
   line in CI.

e. **Database tests (supabase/tests) have no try-out path** (no local database). Fix in plan (done): not in 12a's
   scope; added under tasks.md "## Open from build" (item 6) as a question for 12b.
