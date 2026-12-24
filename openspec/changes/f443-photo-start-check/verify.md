# Verify: f443-photo-start-check

Fresh verifier, 20 Dec 2026, about 11:10 UTC. I did not build this change. I read the code at origin/main e4841cfaf
(it holds fix 69ae73740), the stock expo-modules-core 56.0.27 library, and the GitHub run logs. I ran nothing heavy.

## Result in one line

9 PASS, 1 PARTLY PROVEN (feedback voice PENDING), 0 FAIL, 0 NOT BUILT. Not ready to archive: a fresh agent re-read the runs (20 Dec 2026) and found no flow that records a feedback voice note. Phone runs 50617042478 (owner phone,
green) and 50617061527 (default phone, red only on an unrelated part) on main f1e1148c72, which holds 69ae73740.
The iPhone row also needs an ios.yml run on main after 69ae73740. None has started.

## Top find (not a member risk yet, but it is a gap in the proof)

- No build has compiled the patched Android library yet. The ci.yml run (50615143630) runs no Gradle step; the
  landing robot needed no phone run before it landed. So the "green" before landing proves the text swap and the
  checker only. It does not prove that the Kotlin compiles or that the app opens. My reading says it compiles (see
  "Patch check" below). The two phone runs above are the first real compile. If either fails at the build step,
  every Android build on main is broken until fixed. A release must not go out before they pass.

## Scenarios

| scenario | built | proof | result |
|---|---|---|---|
| a normal start | yes (start-up code unchanged; one comment added in apps/mobile/src/db/index.ts) | CI 50615143630 "Typecheck (mobile)" and "Unit tests (mobile)" passed: "Tests  8295 passed \| 19 skipped (8314)". Missing: a phone run where the app opens on a build with the patch. | PASS (runs 50617042478, 50617061527): see the note under the table |
| many reads at once right after a quick restart | yes (scripts/patch-native.js, swaps 1 to 3) | Missing: a phone crash scan with no "start check failed", "already released" or "doesn't contain valid id" line on a build that holds 69ae73740. No qa-device.yml run that holds it had finished at 11:08 UTC. | PASS for these 2 rounds (runs 50617042478, 50617061527): 22 phone jobs "[qa] crash / ANR / JS-error scan: clean", 0 F443 phrases, restarts and a reinstall ran. The fault came and went, so the 10-round watch in the design still owes its proof |
| the installed library is patched | yes | CI 50615143630, all 6 jobs that install: "[patch-native] patched node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/sharedobjects/SharedObjectRegistry.kt". Test "the installed library has no read of its live-object list outside a lock" passed in 3 jobs: "✓ test/native/sharedObjectLock.test.ts (5 tests)". | PASS |
| the checker finds the unlocked reads (negative) | yes | Test "negative: the checker finds the 3 unlocked reads in the stock 56.0.27 file" passed (same log line). The fixture is byte-identical to the stock 56.0.27 file (cmp, this check); the lockfile pins 56.0.27. | PASS |
| an upgraded library is not patched blindly (negative) | yes | Test "negative: a changed library file is never patched blindly" passed. Code: applySwaps returns failed, main() then returns 1, so npm ci fails. | PASS |
| still works: database reads and writes at start-up and in a workout | yes (no app code change) | Vitest half done: the test/db/* files passed in CI 50615143630 (for example "✓ test/db/writeQueue.test.ts (14 tests)"). But vitest never runs the Kotlin library, so it cannot prove this. Missing: the robot's phone parts (workout logging, History) on a build with the patch. | PASS (runs 50617042478, 50617061527): see the note under the table |
| still works: file and picker objects, audio, video and the photo shrink | yes (no app code change) | Missing: the phone parts with photos, the feedback voice and the exercise demo video, on a build with the patch. | PARTLY PROVEN, feedback voice PENDING: photos, picker, profile photo (UPIC, U634) and the demo video (CLIP) passed in both runs; no flow on main records a feedback voice note (it uses the same patched library part). Owed: a flow that taps "Start recording your feedback" (apps/mobile/qa, after the hold ends) |
| still works: the profile photo at start (add, change, remove, reinstall, fresh install with no photo) | yes (R-917 code unchanged) | CI 50615143630: "✓ test/tracker/profileBackupR917.test.ts (14 tests)" in both time zones and the mobile job. The phone check (part A fresh install, the photo sheet flow) still comes in the phone runs above. | PASS |
| still works: the expo-task-manager patch and every install | yes | CI 50615143630, every install job: "[patch-native] patched node_modules/expo-task-manager/android/src/main/java/expo/modules/taskManager/TaskService.java" and the install passed. Test "still works: the expo-task-manager patch is still in the list" passed. | PASS |
| iPhone is unchanged | yes (the patch names only the Android file) | Code: PATCHES touches only android/src/main/java/...; iPhone's SharedObjectRegistry.swift reads pairs only inside state.withLock (checked in 56.0.27). The iPhone app key includes scripts/patch-native.js (scripts/ci/ios_app_key.py), so the next iPhone run rebuilds. Missing: any ios.yml run on main after 69ae73740 (the newest, 50607002039 on 1735ad3532, is older and still queued). | PASS: the patch writes only 2 Android files; iPhone run 50621669027 (land/previous-not-last, holds 69ae73740) built ("** BUILD SUCCEEDED **") and every job passed |

Phone proof (rows "a normal start", "many reads at once", "still works" x2): Phone runs on main f1e1148c72 (holds 69ae73740), read 20 Dec 2026: owner phone 50617042478 SUCCESS (every part green; its build compiled the patched Kotlin, "BUILD SUCCESSFUL in 18m 24s"); default phone 50617061527 red only on part 2-gym-backup (uat-r1014-declined waits for "No internet", not this fix; sent to the testing chat to label). Crash scan of the owner round's qa-out: no "start check failed", "already released", "NativeDatabase.prepareAsync has been rejected" or "doesn't contain valid id" line; none in the 2-gym-backup log either.

## Tasks

11 of 11 done: 4.2 (phone run ids 50617042478, 50617061527) and 4.4 (this file). tasks.md says the robot printed "phones: none needed"; its LANDED line in run 50616174907 does not say
that, it reads: "land/f443-photo-check: LANDED c13dd7965f7f (CI passed on abc39af6686d; main had moved only by
paperwork, which no test reads)". Either way no phone run ran before landing.

Land tree check: `git diff abc39af66 69ae73740 -- scripts apps` is empty, so CI 50615143630 tested the landed code.

## Cause check (design.md "Cause")

Confirmed against the stock 56.0.27 library:
- SharedObjectRegistry.kt: `pairs` is a plain `mutableMapOf` (a LinkedHashMap). add() (line 76) and delete() (line
  88) change it under `synchronized(this)`. toNativeObject (line 97), toNativeObjectOrNull(js) (line 113) and
  ensureWasNotRelease (line 129) read it with no lock. These are the only 3 unlocked reads; no other Android file
  reads `.pairs`.
- AsyncFunctionComponent.kt: dispatchOnQueue runs the function body on appContext.modulesQueue; the body calls
  convertArgs, and SharedObjectTypeConverter turns the id into the object through toNativeObject there. So the read
  runs off the JS thread while the JS thread can be in add(). The "received class java.lang.Integer" in the logcat
  fits a failed id-to-object conversion.
- A Java HashMap resize sets the new empty table before it moves the entries, so an unlocked read in that moment can
  miss a live key. Both error texts follow from the two branches the design names.
- Android compiles expo-modules-core from source: its prebuilds folder holds only iPhone xcframeworks.
Doubt: the cause is a sound reading of the code, but no run yet shows the error gone. Only the watch (10 rounds over
3 days) can prove that; one clean run would not.

## Patch check (Kotlin, in principle)

- toNativeObject: `synchronized(this) { pairs[id.ensureWasNotRelease()]?.first }`; `this` is the registry there.
- ensureWasNotRelease: `synchronized(this@SharedObjectRegistry) { if (...) throw ... }` inside `apply`. Inside the
  lambda, bare `this` and `value` still mean the SharedObjectId, as before. An `if` with no `else` is fine as the
  last line of a Unit block. The throw releases the lock.
- Lock order: one lock only, the registry; the nested take from toNativeObject is re-entrant. No deadlock path.
- toNativeObjectOrNull(js): js.hasProperty and js.getProperty stay before the lock; only the map read is locked.
  Nothing under any new lock calls the JS runtime or other code.
- The writers are untouched (the test counts one put and one remove).
I see no compile error, but this is reading, not a compile (see the top find).

## Final assessment

No F443 error in any of the 22 phone jobs. Open: the feedback voice proof (a new flow, after the hold) and the 10-round
watch. Side find (not F443): every phone job logs "[plan] could not tell whether this phone has an account ... DB not
initialised"; a separate row for the main chat.

## Addition by the builder, 22 Dec 2026 (not by the fresh verifier)

The feedback voice row now has a phone proof: run 50972379923 (part u878, lab/f443-voice 026c0bfa819c) is green and took the
"Listening" path, so the recorder started and stopped. Speech to text is not proven there. Details, and the one harmless
"already released" warning on leaving the page while it records, are in docs/changes/R-1110.json (G6).
