# Tasks: one-pop-up-at-a-time
Read design.md first; every new text stands there, copy it. Lane Standard. Work in a fresh work folder of origin/main. On the laptop at most the one small test file of 1.1. Before the first edit, compare the 3 changed source files with origin/main: if a line named in design.md has moved, use the code, not the number. All paths are under `apps/mobile/`.

## 1. Commit 1: the tests that are red on the old code
- [ ] 1.1 (Built, waits for the run) New file `test/plan/planNoticeTurn.test.ts`: design.md 8, word for word. Proof: red on the old code (the rule's file does not exist), green after 2.3.
- [ ] 1.2 (Built, waits for the run) `test/shop/gymIconOffer.test.ts`, in "looks again on app-to-front": change `}, [linkCode, workoutsDone, toFront]);` to `}, [linkCode, workoutsDone, toFront, quiet]);`. Proof: red on the old code. After that `it(...)`, add:
  ```ts
  it('R-801: never in a workout or on its summary; the "first seen" time is still saved first', () => {
    expect(offer).toContain('const quiet = onTabs && !workout;');
    expect(offer).toMatch(/const seen = await linkSeenAt\(linkCode\);\s*if \(!live \|\| !quiet\) return;/);
    expect(offer).toContain('if (!queued || opening || !quiet) return undefined;');
    expect(offer).toContain('}, [queued, opening, quiet]);');
  });
  ```
- [ ] 1.3 (Built, waits for the run) New file `qa/uat-rel-r801-one-popup.yaml`: design.md 9, word for word. Proof: on the old code pass 1 is red (the pop-up never comes after the new start) and pass 3 is red (the pop-up is on the summary); pass 2 can be green there and is no proof.
- [ ] 1.4 (Built, waits for the run) `qa/uat-lab-1b-icon.yaml`: the lines of design.md 10. Proof: on the old code red at the new `assertNotVisible` (the offer is on the summary).
- [ ] 1.5 (Built, waits for the run) `qa/run-device-qa.sh`, `part_u461`. Proof: `only=u461` runs both flows and its result holds the 5 pictures `rel-r801-*`. After the line `uat_flow uatr461 ...` add:
  ```sh
  # R-801: the free month's pop-up waits for its turn. A fresh start with the demo.
  gate_flow u801_seed gate-demo.yaml && uat_flow uatr801 uat-rel-r801-one-popup.yaml || rc=1
  ```
  In the `find` line below it: change `-o -name "rel-r461-*.png" -print` to `-o \( -name "rel-r461-*.png" -o -name "rel-r801-*.png" \) -print`, and `-maxdepth 1 -name "rel-r461-*.png"` to `-maxdepth 1 \( -name "rel-r461-*.png" -o -name "rel-r801-*.png" \)`.
- [ ] 1.6 (Built, waits for the run) `qa/uat-rel-r461-plus.yaml:57-59`: put the block below in the place of `waitForAnimationToEnd` and its `timeout: 5000`. Proof: `only=u461` stays green. This is no proof of the change: it stops the old 5-second look from being too early for a pop-up that now waits 4 seconds.
  ```yaml
  - extendedWaitUntil:
      visible: "^Your free month has 5 days left$"
      timeout: 12000
      optional: true
  ```
- [ ] 1.7 One round on the old code (commit 1 only), qa-device.yml, `profile=owner`. Proof: the 3 red places of design.md 11, each with its picture. Branch `lab/r801-old-a`: commit 1 as it is, two runs, `only=u461` (stops in pass 1) and `only=ulab1b` (stops at 1.4). Branch `lab/r801-old-b`: the same, with everything from the "PASS 1" line up to the line above "PASS 3" cut out, `only=u461` (stops in pass 3). A stop at any other place is a fault in the test: repair the test first.

## 2. Commit 2: the code
- [ ] 2.1 (Built, waits for the run) New file `src/plan/planNoticeTurn.ts`: design.md 2, word for word. Proof: the 8 rule cases of 1.1 are green.
- [ ] 2.2 (Built, waits for the run) New file `src/lib/watchPopupUp.ts`, and the import and the effect in `src/components/WatchUpdatePrompt.tsx`: design.md 3. Proof: the watch line of 1.1, `watchUpdateCard.test.ts` and `r723WatchNews.test.ts` are green.
- [ ] 2.3 (Built, waits for the run) `src/plan/PlanNotice.tsx`: design.md 4, the whole file. Proof: 1.1 and 1.3 are green.
- [ ] 2.4 (Built, waits for the run) `src/shop/GymIconOffer.tsx`: design.md 5. Proof: 1.2, 1.4 and `r1103NotifyAsk.test.ts` are green.

## 3. Proof and papers
- [ ] 3.1 Phone round with the code: branch `lab/r801-new`, qa-device.yml, `profile=owner` and `profile=default`, `only=u461,ulab1b,u673` and any other part that `scripts/ci/flows_to_check.py` names. Proof: green, and a look at `rel-r801-01` to `05` and `rel-1b-5-00`: one pop-up at most on each, none on `rel-r801-04` and `rel-1b-5-00`. Then `land/`: the unit tests and the type check run there (ci.yml does not run on `lab/` or `try/`). The iPhone needs only these and its build: none of these pop-ups opens there.
- [ ] 3.2 A fresh helper goes through spec.md. Proof: one line for each scenario with its evidence. P1, P3, P4: 1.3. G1 and "the first workout on the phone": 1.4. P2, P5 and the "still works" lines: the unit tests and a read of the code; a join page is held back by the same check as the summary of P3 ("not on a main tab").
- [x] 3.3 (the file reads as JSON, 25 Dec 2026) `docs/system-map/features.json`: in row `F-phone-1702` change "(once each, never during a workout)" to "(once each; on a main tab, 4 seconds after other pop-ups and any workout have gone)"; in row `F-phone-937` change "(checked on link change, finished workout and app-to-front)" to "(checked on link change, finished workout and app-to-front; only on a main tab with no workout open)". Proof: the file still reads as JSON in the `land/` check.
- [ ] 3.4 `docs/changes/R-1271.json` gets the stage of the landing and the proof run ids, and one line on what stays on purpose: the watch update waits for the phone update, and the phone update can open over an open question (P4). Proof: `test_card_check.py` green in the `land/` run. What's new: no line, since nothing new is there to use.

## Open from build
- Is the plan built on main? Answer: it is built on e41d90831 (the Saturday batch), as the main manager said on 25 Dec 2026, 06:12; it lands only after that batch, on main.
- Does another old test read the changed line of the gym icon offer? Answer: yes, `test/shop/r77GymTab.test.ts` ("a join lands on Workout") reads `if (!queued || opening) return undefined`; it now reads the line with `|| !quiet`, in commit 1.
- Does another phone flow meet the free month's pop-up on a summary? Answer: yes, the watch lock test: `qa/watchlock-p4.yaml` starts on "Workout complete", where the pop-up no longer comes, and it would then open over the start of the next workout. P4 now taps "Done" first, and `qa/watchlock-popup.yaml` waits 12 seconds, not 6. Proof: watch-lock.yml, one run with the code.
- Does `qa/uat-rel-r729-import-limit.yaml` also wait for "Your free month has ended"? Answer: yes, up to 30 seconds and on a main tab, so it needs no change; design.md 7 did not name it.
- Did a fresh reviewer read the code? Answer: yes, 25 Dec 2026, six points; four are repaired and two are left on purpose (design.md 12). Proof: `test/plan/planNoticeTurn.test.ts` ("openAfterQuiet", four cases), the phone round of 3.1 with u673, and the watch-lock run.
