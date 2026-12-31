# Code review: section 1, the build number of every iPhone upload (R-1275)

A fresh reviewer, 25 Dec 2026, on branch `watch-health-plan`, tip 97541b5a8. Read: commits fa574d435, 2b126fbfa, fa9f88bff, and the F444 version of `ios-release.yml` (7a1c30d70), because it will meet this change on main. No cloud run was started and no Apple page was read. The two Python tests ran on the laptop: 21 and 4, all green.

**Verdict: nothing blocks. One "should" (number 1) belongs in the same landing**, because each later change of `ios-release.yml` costs a new whole phone run before a release (`phone_gate.py:412`).

## Finds

| # | Weight | Where | What goes wrong and when | Repair |
|---|---|---|---|---|
| 1 | should, before the landing | `.github/workflows/ios-release.yml:91, 140, 161`; `design.md:40` | **"Re-run" of a run that has already sent its build.** GitHub keeps `run_number` in a re-run, so the same version goes out with the same number, and Apple refuses it after a whole Mac build. It can happen in a normal release: F444 puts a step AFTER the upload that may end red (7a1c30d70, `ios-release.yml:200`, "Print the signed app's push entitlement"). Then the build is at Apple, the run is red, and "Re-run failed jobs" is the first thing a person presses. The same after a lost runner or a lost connection at the end of the upload, and after Apple's own refusal while it reads the build [NOT KNOWN if Apple frees the number then]. A re-run of a run that failed before the upload is good: that number was never used. The plan says that the number is kept and refused, but not what to do; the workflow and `docs/ios/APP-STORE-SETUP.md` say nothing. Before this change it was no better (always 1) | One step in the job `upload`, directly after "Stop here until the Apple key exists": `if: env.HAS_KEY == 'true' && github.run_attempt > 1`, which prints `::error::A re-run keeps the build number, and Apple takes each number one time. Look in TestFlight if build ${{ github.run_number }} is there. If not, start a new run: gh workflow run ios-release.yml --ref ${{ github.ref_name }}` and ends with `exit 1`. Seconds instead of a Mac build, and a new run from the same tag builds the same commit with a new number. One test in `test_ios_release_watch.py` (the step stands before "Checkout", has this condition, ends red). Renew `1-build-number.patch`. The same sentence in `APP-STORE-SETUP.md` (task 1.5) |
| 2 | small | the other repair for number 1 | `run_number.run_attempt` as the number (57.2) looks simpler and would break the watch part: `build_number.py:105` refuses a point; `asc_watch.py` takes `--number` as `int` and compares with `run_number`; and when only the job `watch-after` is started again, as the design tells (`design.md:67`), its attempt is 2 while the build at Apple is 57 | Do not take this way |
| 3 | small | `scripts/ci/test_build_number.py` | Faults that stay green (each tried in a temporary copy): the read-back takes a number that only BEGINS with the wanted one (571 for 57); the check after the writing (`build_number.py:74`) is gone; `OSError` is not caught; the check for another `$(...)` is gone (the test then passes for another reason: the file is not there, and its message holds the same path); a setting for one system, `"INFOPLIST_FILE[sdk=...]"`, is not read; the read-back also asks `.bundle` folders, which would be red for a good app; a binary file comes back as XML, and a number stored as a whole number instead of text is taken (both harmless) | Five short cases: a `.bundle` with another number is green; "571" is red for 57; the `[sdk=...]` form gets the number; a binary file stays binary; the case with `$(TARGET_NAME)` asks for the words "has a variable" |
| 4 | small | `scripts/ci/test_ios_release_watch.py:30` | Nobody tests that the archive step still gives `CURRENT_PROJECT_VERSION="${{ github.run_number }}"`. An extension without a number in its own file needs it. The read-back would find it, but only after a Mac build | One line: the text is in the archive step |
| 5 | small | `scripts/ci/build_number.py:20, 29` | A future extension whose plugin writes `${SRCROOT}/...` or `$SRCROOT/...` is red ("a variable that this step does not know"), although the project is good. No plugin of today does. It is red in the first minutes and names the path | Let `ROOT` take `$(X)`, `${X}` and `$X`; or leave it and know it |
| 6 | small | `.github/workflows/ios-release.yml:1` | GitHub counts the runs for each workflow file. If the file gets a new name, the count begins at 1 again. `write` stops only the "1"; 2, 3 ... are refused by Apple for a version that already has 57 | One comment line at the top: "Never rename this file: its run number is the build number" |
| 7 | small | `.github/workflows/try-build-number.yml:7` | No `concurrency`: a second push takes a second Mac. The file also stands on the plan branch, so a landing of the whole branch would bring it to main. Harmless there (its trigger is one branch), but it is meant never to be there | A group with `cancel-in-progress: true`. Land by file name, as task 1.5 says, and delete the file and the branch after the proof |
| 8 | small | `.github/workflows/try-build-number.yml:45` | The try shows the number, not that everything else stayed the same on Expo's REAL file. That is proven only on a made-up one (`test_build_number.py:73`) | Before the write step: copy `Info.plist`; after it: `diff` of both as `plutil -convert xml1 -o -`. Exactly one line may differ. Seconds, in the same run |

**Answers, 25 Dec 2026.** "Repaired" = in the commit "R-1275 A re-run of the iPhone upload sends no build".

| # | Answer |
|---|---|
| 1 | Repaired: the step "A re-run sends no build (R-1275)", only in the job `upload`. A re-run of `watch-after` alone does not come to it (design.md 2a) |
| 2 | Agreed, that way is not taken |
| 3 | Repaired: the five cases. All five were green on the script as it was, so the script had no fault there; each goes red when its fault is planted. No case for the check after the writing and for `OSError`: only a broken disk reaches them, and the read-back of the archive finds a wrong number all the same |
| 4 | Repaired: one test |
| 5 | Repaired for `${SRCROOT}/` and `${PROJECT_DIR}/`. `$SRCROOT/` without brackets stays red with its path: it is not proven that Xcode reads it as the folder |
| 6 | Repaired: line 2 of the workflow |
| 7 | Not changed: the try runs already, and a push to its branch would take one more Mac. The file does not land and goes away after the proof (task 1.5 lands by file name) |
| 8 | Not in this try, for the same reason. It is in the next try with a Mac, task 2.7 |

## The seven questions

**1. Only the number? Yes.**
- `with_number` keeps all keys and their order; `plistlib` writes the same values back. Version, name, rights, icons and languages stand elsewhere or are not touched. The 15 old steps keep names, order and conditions; two steps are new.
- `pod install`: React Native 0.85.3 (the version in our lock file) opens the same `Info.plist` after us, `scripts/cocoapods/new_architecture.rb:166-203`. It reads the whole file, sets only `RCTNewArchEnabled` and writes the whole file back, so the number stays. It did the same with the "1" before.
- The entitlement step opens only `*.entitlements`. Our own plugins write during prebuild, so before us.
- `CURRENT_PROJECT_VERSION` replaces only a `$(CURRENT_PROJECT_VERSION)` in an `Info.plist`; a plain number wins. It goes on giving the number to pods and generated files, as today. Both are now the same number.
- The export has `manageAppVersionAndBuildNumber` = false, so Xcode does not change it on the way to Apple.

**2. Red for a good app, green for a wrong number?**
- Good: a path with spaces, quotes, `$(SRCROOT)/`, `$(PROJECT_DIR)/`, the same path twice, more than one `Info.plist`, `../targets/watch/Info.plist`. `Pods.xcodeproj` lies one folder deeper and is not read. Frameworks and `.bundle` folders (pods, Swift packages) are not asked.
- An extension that has no own file (all generated) gets the number from `CURRENT_PROJECT_VERSION`, and the read-back still asks it.
- Green for a wrong number: no way found in the script. App, `PlugIns`, `Extensions`, `AppClips` and `Watch` are all walked; an `.app` or `.appex` without a file or a number is red.
- A path in escaped quotes (`"\"A/Info.plist\""`) is passed over in silence by `write`; the read-back then ends red before anything is sent.

**3. `env.HAS_KEY == 'true'`: right in each case.** It is set for the whole job, so each step sees it. Without the key: both steps are skipped and the run ends green with its notice, as today. From a tag (`release.py:229`) and by hand it is the same trigger, `workflow_dispatch`. A red read-back skips the upload, and "Remove the key file" still runs.

**4. Over time.** Find 1 for the re-run. Otherwise good: a new run is always higher; the group `ios-release` lets one run go at a time; a new version may begin at any number on iPhone; the old builds with 1 stop nothing. A tag from before this repair still sends 1: the plan names it (`design.md:40`).

**5. The try.** Line by line the same as `ios-release.yml` from checkout to the read-back. The differences:
- no secret and no key step; no conditions; `N` = 1000 + run number in all three places; 60 minutes instead of 120 (the iPhone app took 18);
- without the sample guard and the card check, which build nothing. `EXPO_PUBLIC_STORE_SAMPLE` is rightly NOT copied: `store_sample_guard.py` would end red on it in any other file;
- the archive has no `-allowProvisioningUpdates`, so it asks Apple nothing. No upload or export is there. No other workflow starts on `try/build-number` (`ci.yml:11` leaves `try/**` out).
- The step with 999999 is right: it must be red, and for the wanted reason.
- I expect it to build on the first try, because the same steps go through in the real upload. It does not prove that Apple takes the number: only the first real upload does.
- It runs without F444, so the rights that it prints have no `aps-environment`. Task 2.2 must know that when it copies them.

**6. The tests.** Finds 3 and 4. 11 of 19 planted faults in the script went red; 8 stayed green, of which two cannot do harm.

**7. Who reads the build number today?** Searched one folder at a time: `apps/mobile/src`, `modules`, `targets`, `packages`, `apps/dashboard/src`, `apps/hq`, `deploy`, `supabase`, `scripts`, `.github`.
- `asc_beta.py:42` takes the newest build by upload date and only prints the number: "0.87.0 (57)" where it was "(1)". `ios-beta-review.yml` passes only the version.
- `release.py`, `ios_gate.py`, `card_check.py`, `ios_previous_app.py`: none reads it. The open card R-1275 does not stop the next iPhone upload, because this landing changes nothing under `apps/`, `packages/`, `deploy/` or `supabase/` (`card_check.py:680`).
- The app: no reader. Its version line and its update check use the version, not the build number. No use of StoreKit's "original app version", which on iPhone is the build number.
- F444 branch, not on main yet: Apple crash reports are named `<version>+<build>` (`crashNative.ts:62`), so "0.87.0+57" instead of "+1". That is better: two builds of one version can now be told apart.

## Not checked
- What Apple does with a number whose build it refused while reading it, and its exact words for a repeated number: no Apple page was read, and the design's own source is old ([SRC 1]).
- That Expo's `Info.plist` really holds "1" and is named without a strange variable: Expo's packages are not on this laptop. The try answers it.
- The run numbers and run ids in the papers: no call to GitHub was made.
- The other tests of `scripts/ci`: only the two small ones were allowed.
