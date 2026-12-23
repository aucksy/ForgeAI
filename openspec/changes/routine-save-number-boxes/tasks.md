# Tasks: routine-save-number-boxes

Read design.md first. Tests first: red on main, then green. Nothing heavy on the laptop. Area: apps/mobile.

## 1. Code, apps/mobile
- [x] 1.1 D1: `src/app/routines/[id].tsx`, `src/tracker/lib/routineNew.ts`. Proof: test/tracker/routineNew.test.ts (from the patch) plus "note fails, name saves, page stays" (red with the patch as it is), "Try again saves every failed change", "a newer name replaces a failed older name", "sets A fails, sets B is saved, Try again: the phone still holds B", "a removed row is not saved again".
- [x] 1.2 D2: new `src/tracker/components/boxText.ts`; `src/tracker/components/SetRow.tsx`, `src/tracker/components/MachineDetailsRow.tsx`. Proof: new test/tracker/boxText.test.ts: iPhone 44 high, size 16 gives 10; Android 0; a tall font never gives less than 0; a source check that both boxes use it.
- [x] 1.3 D3: `src/tracker/engine/cardioMachine.ts`, MachineDetailsRow.tsx. Proof: test of `typedMachineText`: 45 keeps 4, "8.5." keeps 8.5, "8," stays, empty stays, level 100 goes and 101 keeps 10; speed 45 goes in km/h and not in miles; "64.4" in km/h can be deleted letter by letter; red on main by the box test. cardioMachineReal.test.ts green.
- [x] 1.4 D4: `src/tracker/engine/measurements.ts`, `src/app/measures/add.tsx`. Proof: the measurements test: 150 is bad, 75 is good, 0.5 is bad, waist 150 is good; body fat 150 with a bad neck shows both sentences.

## 2. Phone tests, apps/mobile/qa
- [ ] 2.1 Flows `uat-f420-save-routine.yaml` and `ios-f420-save-routine.yaml` from the patch. Join them to the runs by hand as D:/Brain/Handoffs/2026-12-23-new-setup/mobile-small-batch.md says ("Patch 0002 does not fit"): u420 in run-device-qa.sh, scripts/ci/qa_shards.py, the iPhone trial names in .github/workflows/ios.yml, flows_to_check.py, the allowlist, and their tests. Proof: the scripts/ci tests of these files.
  State 23 Dec 2026: written and joined (part u420, iPhone trial ios-f420-save-routine, 23 trial names); the scripts/ci tests of these files are green. Not run on a phone yet. "Save routine" opens the folder of the saved routine, so the flows look for the open folder and never tap it (`sub-f420-new-routine-card.yaml`).
- [ ] 2.2 Pictures for F472: `apps/mobile/qa/ios-full-workout.yaml` takes one picture with typed and grey numbers side by side, before (main build) and after. Proof: the 2 pictures.
  State 23 Dec 2026: written, picture `ios-17-typed-and-grey-numbers` (set 1 saved, set 2 grey). No picture taken yet, before or after.
- [ ] 2.2b A refused number leaves the box: at the end of `apps/mobile/qa/uat-rel-r709-machine.yaml` (Android) and in `apps/mobile/qa/ios-f420-save-routine.yaml` (iPhone; add a treadmill to its routine and start it): type 4, then 5 as incline, read 4 in the box, tick, read "incline 4%" in History. Proof: run ids, pictures.
  State 23 Dec 2026: written in both flows. The iPhone flow ticks straight from the Incline box; picture 05b must show the number pad closed. Not run on a phone yet.
- [ ] 2.3 Try-out on `lab/routine-save` (scripts/ci/qa_dispatch.py for Android), then 2 clean runs. Regression: Android u420, u709, u721, f438a (it makes a new routine and starts it), g (v0260-g, a new routine), f438b, r700, redesign-r, uat-f3; iPhone ios-f420-save-routine, ios-full-workout, ios-r791, ios-r899-plus, ios-r951 and the 3 ios-rest-alert flows. Proof: run ids.

## 3. Close
- [x] 3.1 Help article "routines" in deploy/panel/helpArticles.js names "Save routine" at the app release, not before (see O3; patch 0003 of the try branch; read it, under 120 words). What's new draft: "New routine: a Save routine button." features.json: routineNew.ts, boxText.ts. Check: the help and map tests in CI.
- [ ] 3.2 openspec/changes/first-day-fixes/tasks.md: F420 lines point to this change. Proof: the changed lines, named in verify.md.
- [ ] 3.3 Push `land/routine-save`; CI; fresh-eyes review of the pictures; fix; main. Proof: run ids.
- [ ] 3.4 A fresh helper writes verify.md, one row for each scenario with its exact title and PASS. Then archive. No version, no tag.

## Open from build
Built, please confirm:
- Coming back from "Add exercise" the page reads the routine again, which put the old value back under the line "It is still shown here". The failed change is now kept on the page (`keepFailed`). Pick: keep. Answer: keep.
- D4 said that the edit of an entry uses the shared function. It did its own check, so `src/app/measures/index.tsx` changed too. Pick: keep. Answer: keep.
- The patch drew its own grey "Start routine". `GhostButton` can be off since 22 Dec, so it is used. Pick: keep. Answer: keep.

Open, not built:
- O1 (D3): a speed of 65 to 70 km/h shows as 40.4 to 43.5 after a change to miles. That box refuses each deleted letter, and an open page keeps the old number. Option A: the top in km/h is 64.4 (= 40 mph), so both units agree. Option B: leave it; no treadmill runs that fast. Pick: A, one number. Answer: A, built.
- O2 (D1): the line "Couldn't save your last change" is at the top of the page and "Save routine" is at the bottom, so a member with many exercises may see only that nothing happened. Option A: show the same line above "Save routine" too. Option B: leave it. Pick: A. Answer: A, built, with its "Try again".
- O3 (3.1): the help article names "Save routine". A panel deploy before the app release shows members a button that they do not have. Pick: hold the article until the app release that has the button. Answer: the article keeps words that are true for both app versions, so no panel deploy waits; PROGRESS.md says to name the button at the app release.

Open after review 2 (23 Dec 2026):
- O4 (D3): an older set of 68.5 km/h can now be deleted key by key. While its box shows "68." or "68", nothing is saved for the speed, because 68 is above the top. Option A: leave it; the next key gives a number that is saved. Option B: the first delete empties the box. Pick: A. Answer: leave it.
- O5 (D1): "Duplicate routine" saves an open name first, but not an open note, so the copy misses that note (the routine itself gets it when its page closes). Option A: save the notes there too, one line. Option B: leave it. Pick: A. Answer: yes, built.
- O6 (D1): when the save of an open note or name fails, "Start routine" still starts the workout, as it did before for the name; the workout then has the older note. Option A: leave it, a start is never blocked. Option B: Start stays on the page, as "Save routine" does. Pick: A. Answer: leave it.
- O7 (D1): "Try again" is grey for at least 0.4 seconds, so a retry that fails at once is seen. Pick: keep. Answer: keep.

Asked by the phone-test helper (23 Dec 2026):
- Folder (D1): for a member who follows a plan, a new "My routines" folder is shut on the Workout tab, so after "Save routine" she saw only "My routines, 1 routine". Should "Save routine" open the folder of the saved routine? Answer: yes, built. Only that folder opens, with the store that the Workout tab uses (`folderOpenStore`); what she chose for every other folder stays. A folder that the member shut herself earlier opens too: she must see the routine that she saved. Answer: yes.
- Number pad (D3): on iPhone a tick lets go of the set boxes, but not of the Speed, Incline or Level box, so the number pad may stay open. Should the tick let go of these too? Answer: yes, built, on both phones (`machineBoxCursor.ts`). A number is saved with each key, so nothing typed is lost.

After review 3 (23 Dec 2026), 5 points and 2 refusals of the push check:
- 1 (D3): two fast keys in a treadmill box, with no redraw between them, lost the first number (4, then 45, gave an empty box). Answer: built. The box compares each key with the text that it took last (`takeMachineKey`), not with the drawn text. Proof: machineBoxTyping.test.ts, red before.
- 2 (D1): a slow "Start routine" could open the workout over the next page, and after "Add exercise" its button stayed dead. Answer: built (`startRoutine`). When the page is no longer in front it stops: no question, no workout made, nothing opened, and the button works again. The store asks once more just before it makes the workout (`startFromPlanDay(id, wanted)`), so none is left behind. Every other caller works as before. Proof: routineNew.test.ts, red before.
- 3 (D1): a "Move up" or "Move down" that was not saved did not hold "Save routine". Answer: built. A move is the key `order`: the new order stays on the page with the same line and "Try again", which saves the order on the page then; before, the page went back to the old order with no message. Proof: routineNew.test.ts, red before.
- 4 (2.2b): on a small iPhone the open number pad could cover the Incline box. Answer: the flow closes the pad with its "Done" after the distance, then finds and taps Incline. Not run on a phone yet.
- 5 (2.2b): both flows passed when the tick did not close the pad. Answer: on iPhone "Done" of the pad must show before the tick and be gone after it. On Android `uat-f420-save-routine.yaml` now makes its routine with Treadmill Run, starts it, and ticks from the Incline box with the keyboard open; pictures f420-05 and f420-06 must be read, because no flow of this repo has a safe check for this box. Not run on a phone yet.
- 6 (push check): "Incline for set 1" is right on the phone, but is built from parts in the code. Answer: named on scripts/ci/stale-flow-words-allowlist.json.
- 7 (push check): "New routine" is tapped by its hidden name `workout-new-routine` in both f420 flows. Answer: done.
- 8 (D1): she taps "Start routine" during a slow save, opens "Add exercise" and is back before the save ends: the workout opens. Answer: leave it; she tapped Start, and the page is in front.
