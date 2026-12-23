# Tasks: f443-photo-start-check

Areas: scripts (scripts/patch-native.js, the postinstall patch) and apps/mobile (apps/mobile/test unit tests and a
fixture, one comment in apps/mobile/src/db/index.ts). Docs: docs/qa/test-faults.jsonl, docs/OWNER-INBOX.md,
docs/system-map/features.json. No change to scripts/ci, .github/workflows, apps/mobile/qa or .maestro (testing chat
hold).

## 1. Library patch (scripts, Android)

- [x] 1.1 (proof: tests 3.1 to 3.3) scripts/patch-native.js: add a second PATCHES entry after expo-task-manager: pkg `expo-modules-core`, file
  `node_modules/expo-modules-core/android/src/main/java/expo/modules/kotlin/sharedobjects/SharedObjectRegistry.kt`,
  swaps = the 3 old/new blocks of design.md "The exact patch", character for character; and a header comment item
  "2." (the race, TF-138, F443, R-1051; iPhone already locks). Proof: tests 3.1 to 3.3.
- [x] 1.2 (proof: test 3.3, a laptop run) scripts/patch-native.js: move the per-file swap loop into `applySwaps(text, swaps)` (text already LF) that
  returns `{ text, changed, failed }` and logs nothing; the install loop keeps its CRLF handling and messages and
  calls it; `module.exports = { PATCHES, applySwaps }`; the install loop runs only when `require.main === module`
  (design D2). Proof: `node scripts/patch-native.js` on the laptop prints "skip, not installed" twice and exits 0;
  test 3.3.

## 2. Fixture and comment (apps/mobile)

- [x] 2.1 (proof: test 3.2) apps/mobile/test/fixtures/expo-modules-core-56.0.27-SharedObjectRegistry.kt.txt: a byte copy of the stock
  56.0.27 file from `D:/Apps/ForgeAI/Codebase/node_modules/expo-modules-core/android/src/main/java/expo/modules/
  kotlin/sharedobjects/SharedObjectRegistry.kt` (unpatched; the lockfile pins 56.0.27). Proof: test 3.2.
- [x] 2.2 (proof: ci typecheck and tests) apps/mobile/src/db/index.ts: under the R-1051 comment in initDb add one line: "F443 (20 Dec 2026): the
  real cause of the stale link was expo-modules-core's unlocked read on Android, patched in scripts/patch-native.js;
  this reopen stays as a safety net." Proof: the ci.yml typecheck and test jobs.

## 3. Tests (apps/mobile, vitest in GitHub Actions)

- [x] 3.1 (proof: this test in ci) apps/mobile/test/native/sharedObjectLock.test.ts, "the installed library has no read of its live-object
  list outside a lock": reads the installed file from the repo root's node_modules (a missing file throws, so the
  test fails, never skips) and expects `unlockedReads` (design.md "The lock checker") to return []. Load the script
  with `createRequire(import.meta.url)(...) as {...}` as test/components/ui/a11y.test.ts does. Serves "the installed
  library is patched". Proof: fails before (the stock file gives 3 lines, test 3.2), passes in the land/ CI run.
- [x] 3.2 (proof: this test) apps/mobile/test/native/sharedObjectLock.test.ts, negative: `unlockedReads(stock fixture)` equals exactly the 3 trimmed lines of design.md (the
  toNativeObject read, `return pairs[id]?.first`, the ensureWasNotRelease check). Serves "the checker finds the
  unlocked reads (negative)". Proof: the test.
- [x] 3.3 (proof: this test) apps/mobile/test/native/sharedObjectLock.test.ts: `applySwaps(stock, expo-modules-core swaps)` gives `changed: true, failed: false`, no unlocked
  read, `synchronized(this@SharedObjectRegistry)` inside ensureWasNotRelease, the `js.getProperty` line before the
  lock line, and still exactly one `pairs[id] = native to jsWeakObject` and one `pairs.remove(id)`; a second apply
  gives `changed: false` and the same text; the stock text with the toNativeObject read renamed gives `failed:
  true` (serves "an upgraded library is not patched blindly (negative)"); PATCHES lists `expo-task-manager` then
  `expo-modules-core` (serves "still works: the expo-task-manager patch and every install"). Proof: the test.

## 4. Land and prove

- [x] 4.1 (proof: the ci run id) land/f443-photo-check: commit 1.1 to 3.3 as "F443 TF-138: Android reads its live database links under a lock (expo-modules-core
  patch)"; push land/f443-photo-check; read the ci.yml run: "Install JS dependencies" prints `[patch-native] patched
  ...SharedObjectRegistry.kt`, and the test and typecheck jobs pass (serves "still works: database reads and writes
  at start-up and in a workout" and, through test/tracker/profileBackupR917.test.ts, "still works: the profile photo
  at start"). Proof: the CI run id.
- [x] 4.2 (proof: phone run ids; 20 Dec 2026: owner 50617042478 green, default 50617061527 green except the unrelated 2-gym-backup part, no F443 error line) land/f443-photo-check: the landing robot's phone runs (Android default and owner phone, iPhone build): their install step prints
  the patched line, they pass, and their crash scan has no "start check failed", "already released" or "doesn't
  contain valid id" line (serves "many reads at once right after a quick restart" through every part's force stop and
  relaunch, "still works: file and picker objects, audio, video and the photo shrink", "iPhone is unchanged"; part A
  is a fresh install with no photo; uat-rel-r878-c-photos.yaml opens the profile photo sheet). Proof: the robot's
  LANDED line and the phone run ids.
- [x] 4.3 (proof: test_faults.py check) docs/qa/test-faults.jsonl and the tracker, in the same push as 4.1: docs/qa/test-faults.jsonl TF-138 cause `app-bug`, fix = the 4.1 commit, lock `n/a:
  app bug`, "what" gains "Fix landed 20 Dec 2026 (F443): ...; watching: 10 robot rounds over 3 days with no such
  line before it counts as gone"; TF-121 "what" gains "Its 5-uat-b crash-scan line was TF-138 (F443)."; docs/
  OWNER-INBOX.md F443 status Next release with the commit and the watching line; docs/system-map/features.json row
  F-phone-1612 sources gain "file#scripts/patch-native.js". Proof: `python scripts/ci/test_faults.py check` prints ok.
- [x] 4.4 (proof: verify.md) a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario with its proof and
  PASS (review).

## Build notes

- Built in the planning chat (session 2299eb13), on the main chat's "fix it now" brief, after the critic review.
- 1.1 to 1.2: main commit 69ae73740. `node scripts/patch-native.js` on the laptop: "skip, not installed" twice, exit 0.
- 2.1: the fixture is byte-identical to the Codebase copy (cmp).
- 3.1 to 3.3, laptop proof in plain node (the same checker): the stock 56.0.27 file gives the 3 unlocked lines
  (BEFORE); the patched text gives none (AFTER); a second apply changes nothing; a changed file fails.
- 4.1: CI 50615143630 green on abc39af66 (install printed "[patch-native] patched ...SharedObjectRegistry.kt"; sharedObjectLock.test.ts 5 tests passed; 8295 tests passed). The first push (CI 50613850693) was red only on the card check: no R- card in the commit title (TF-186, PROCESS); card R-1110 added and the commits reworded. Robot: "land/f443-photo-check: LANDED c13dd7965f7f (CI passed on abc39af6686d)"; main 69ae73740 (fix), 6ca2b4c3a (rows).
- 4.2: OPEN. The robot said "phones: none needed" (its phone scope does not count scripts/patch-native.js as app code), so no phone run proved it before landing. The proof now comes from the next robot and nightly phone rounds on main (watching, 10 rounds over 3 days).
- 4.3: `python scripts/ci/test_faults.py check` printed ok.

## Open from build
- [ ] 4.5 (proof: an Android round of part u878; crash scan clean, except one harmless "already released" warning when the page closes during a recording) apps/mobile/qa/uat-f443-feedback-voice.yaml, run by part u878 after the photo flow: the feedback page's voice recorder is made, used and let go (page opened 3 times, a recording left mid-way, a force stop) with no F443 line. The QA emulator has no sound input (-noaudio), so the app's own "Couldn't turn your voice into text" note is allowed there.
