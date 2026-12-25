# Design: the first Apple Watch test build (R-1275)

Words: **N** = the run number of `ios-release.yml` (GitHub counts it, also for runs of a branch). **X** = `expo.version` in `apps/mobile/app.json`. **Normal build** = a run with `watch` off. [CODE] = read in the code on 25 Dec 2026. [SRC n] = section 11. [NOT KNOWN] = only a run shows it. (e) = estimate.

## 1. One input with three positions
`watch` = `off` (default), `try` or `upload`. One list and not two switches, so that no wrong pair can be picked.

| | off | try | upload |
|---|---|---|---|
| Job `watch-first` (Linux, 1 minute) | skipped | makes the app name when it is missing; prints the other checks as warnings; stops only when the app id of the iPhone app lacks a right that the app asks for | the same, and each check stops the run |
| Job `upload` (Mac) | as today, with the run number as the build number (section 2a), plus one warning (section 6) | app with the watch app inside, signed; nothing is sent | the same, sent with the mark "internal only" |
| Job `watch-after` (Linux) | skipped | skipped | two steps: `mark`, then `give` (the group with only him); it runs also when the Mac job went red |
| **Makes something in his Apple account** | as today | **yes: the app name, and signing papers (profiles, and a certificate if one is missing) for both apps.** Needs his answer A to question 1 | also the group and the build. Needs his answer A to questions 1 and 2 |

`upload` holds all of `try`. With both answers and good pages one start is enough. `try` alone is worth its 35 minutes when the pages are not ready yet.

## 2. What could go wrong with the normal iPhone app, and the guard
| # | Find | Proof | Guard |
|---|---|---|---|
| S1 | **Each normal upload had the build number 1, not the run number** (Mobile confirmed it, 25 Dec 2026, 08:04). Apple wants a higher number for each new build of the same version [SRC 1], so a second build of a version was refused | [CODE] `app.json` has no `ios.buildNumber`; Expo `Version.ts` [SRC 2]; run 47343506797 sent "0.81.0 build 1" | Section 2a, for every upload |
| S2 | `ios-beta-review.yml` takes the NEWEST build of a version and gives it to the public group "Friends test" and to Apple's beta check. With a watch build of the same version that is the watch build | [CODE] `asc_beta.py`, `pick_build` | `pick_build` passes over each build marked `INTERNAL_ONLY` and over each build with the number of a watch run, also without the mark; and the beta review stops while the step `mark` of the newest sent watch build is not green (`watch_app_stays.py --settled`). Both on main before the first watch upload |
| S3 | GitHub keeps one waiting run for each concurrency group. A watch run in the group `ios-release` could throw out a waiting normal upload | [CODE] line 23 | Watch runs have the group `ios-release-watch` |
| S4 | The newest green run of `ios-release.yml` is read as "what is live on iPhone" | [CODE] `CONTEXT.md` line 5 | Watch runs have the title "Apple Watch test build for Aakash, ..."; the line in `CONTEXT.md` says to pass over them |
| S5 | A watch build could take the place of the store build in the days before Apple's check | The days in section 6 | **If the watch build is not in TestFlight when the store build is ready, the store build goes first.** The watch build then follows from a commit that holds it |

**Can the watch build go to Apple's check by mistake?** No, by three guards. (1) It is sent with `testFlightInternalTestingOnly` = true. Apple: such builds "can only" be added to internal groups, "you can't submit them for external testing or to customers" [SRC 3]. (2) In July 2024 developers reported that Apple did not set the mark although the key was there [SRC 4]. So `watch-after` reads the mark, and switches the build off (Apple's word: expired) when it is not there. Then: one line to the main manager, and no second watch upload before the export options are repaired. (3) `asc_beta.py` passes over it, by the mark and by its number. The public release needs a new build without the mark, so test builds can never become the release.

## 2a. The build number, for every upload (Mobile's repair, given to this change on 25 Dec 2026)
**Where each `Info.plist` comes from** [CODE, 25 Dec 2026]
| Part | `Info.plist` | Build number today |
|---|---|---|
| iPhone app | `expo prebuild` makes `apps/mobile/ios/<name>/Info.plist`; it is in no commit | a plain "1", written by Expo |
| Widget, Live Activity, any other extension of the iPhone app | **There is none today.** `app.json` names no such plugin (`expo-sharing` stands there without options), and the Live Activity is still "to do" in `docs/ios/PARITY.yaml` | none |
| Watch app, only with `watch` = `try` or `upload` | `apps/mobile/targets/watch/Info.plist`, in git, without a build number. The package names it in the project as `INFOPLIST_FILE`, with `GENERATE_INFOPLIST_FILE` = YES | `CURRENT_PROJECT_VERSION`, so the run number |

**How the step finds them.** Nobody guesses a path. The project file says it: `build_number.py write <ios folder> <N>` takes the one `*.xcodeproj/project.pbxproj` of that folder (the project `Pods` lies one folder deeper and is not read), collects each different `INFOPLIST_FILE = ...;` (with or without quotes; `$(SRCROOT)/` and `$(PROJECT_DIR)/` in front, also with curly brackets, are taken away) and reads it from the `ios` folder on. In each file it sets `CFBundleVersion` = "N", also where it was missing, reads it back and prints `<file>: 1 -> 57`. A later widget or Live Activity is found by itself. Red: no project or two; no `INFOPLIST_FILE` at all ("No Info.plist is named in <project>"); a named file that is not there (its name); a path with another `$(...)` in it (its name); N is not a whole number over 1.

**Read back after the archive, before the export.** `build_number.py read <xcarchive> <N>` looks at the `Info.plist` of each folder that ends in `.app` or `.appex` under `Products/Applications`, so app, extensions and watch app; frameworks are not asked, Apple does not compare them. Each wrong one gives one line `::error::<file>: build number 1 found, 57 wanted`, then red, before anything is sent. No app at all: `::error::No Info.plist found in <archive>`.

**The numbers of the two kinds of build.** One counter for both: the run number of `ios-release.yml`. GitHub gives each run its own, so a watch build and a normal build can never have the same number. "Re-run" keeps the number, and Apple refuses a number that it has: see the next paragraph. A normal build that starts after a watch build is always higher, so the watch build cannot block it. Two ways are left in which a normal build is lower, and `watch-first` 5 closes both: a normal run of the same version that still waits or runs; and a normal build from an old tag that has not this repair and still sends 1.

**A re-run sends no build** (code review, find 1). The step "A re-run sends no build (R-1275)" stands in the job `upload`, before the checkout: `github.run_attempt` over 1 = red in seconds, with the number to look for in TestFlight and the command for a new run. It stops also a re-run after a red that came before the upload; a new run from the same tag builds the same commit, so that costs nothing. **It belongs to the job `upload` only.** GitHub counts the attempt for the whole run, but a re-run of one job starts only that job and the jobs that need it. No job needs `watch-after`, so "start only `watch-after` again" (sections 3 and 7) does not touch `upload`, and the end of the upload step keeps its first answer. No other job may get such a step. A red `watch-first` is different: `upload` needs it and would start with it, so there the way is always a new run.

**The old builds with number 1 stop nothing.** Apple asks only for a number higher than the last one of the same version. The counter is over 1 since 4 Dec 2026 (run 47331537292 failed before run 47343506797 went through), so 57 comes after 1, and in a new version each number is good.

**Alone on main: yes.** It is `1-build-number.patch`, `scripts/ci/build_number.py` and its test, with nothing of the watch. It must be in the commit of the release tag, because `release.py` starts the upload on the tag. `ios-release.yml` counts as a shipping file (section 8), so it lands before the whole phone run of a release or after its tag, never between.

## 3. The scripts
All in `scripts/ci/`, Python, no new package but `pyjwt` (as `ios-beta-review.yml`). The repository is public, so its logs are too.

**Clean at the outermost point.** `asc_watch.py` has `run(argv)` around the whole `main`: it puts a writer over `sys.stdout` and `sys.stderr` that replaces each address (also with `%40` for `@`) by "(email)", catches each kind of error (`SystemExit`, network, JSON, any other), prints only its cleaned text as `::error::`, and ends red. No traceback leaves the job.

**Reads and tries.** `ask(read)`: each read from Apple or GitHub gets three tries with 10 seconds between (network error, 429, 5xx; another 4xx is an answer). After the third: "not known: <what>", red. Each list is read to its final page (`links.next` at Apple, `page` at GitHub). A `POST` is never sent again blindly: after an error the script reads first if the thing is there. GitHub is read with `phone_gate.api`.

**Words used below.** *Watch run* = a run of `ios-release.yml` whose `display_title` begins with "Apple Watch test build for Aakash"; its `run_number` is its build number. *Normal build* at Apple = `processingState` `VALID`, `buildAudienceType` not `INTERNAL_ONLY`, number not the number of a watch run. *Same app files* = `git diff --name-only <commit> HEAD -- apps/mobile packages package.json package-lock.json ':!apps/mobile/targets/watch-pictures'` is empty.

**`asc_watch.py`**, constants: app `6836681097`, `WATCH_ID` = `com.mettleup.app.watchkitapp`, `APP_ID_NAME` = `MettleUp Watch`, `GROUP` = `Apple Watch test`. His address comes only from the repository secret `TESTFLIGHT_EMAIL`. It is compared inside the job, in small letters; the log says only "matches" or "does not match".

`first --mode try|upload --number N`, in this order. `upload`: a "no" or a "not known" ends the run before the next number. `try`: numbers 1 to 6 print `::warning::` with the same words, also for an error of Apple or GitHub, and go on; only numbers 6a and 7 can make it red.
1. **The real pages.** `apps/mobile/targets/watch/WatchRoot.swift` is there. Else: "This commit has no Apple Watch pages (R-1167)."
2. **Main is inside.** `git merge-base --is-ancestor origin/main HEAD`, or the commits of main that are missing change no app file (`git diff --name-only HEAD...origin/main`, with the paths of *same app files*, is empty: papers of other chats must not start a new round). Else: "Join the newest main first." And part A is on main, because the beta review runs from there: `asc_beta.py` of `origin/main` holds `INTERNAL_ONLY`, `ios-beta-review.yml` of `origin/main` holds `--settled`. Else: "Land part A of R-1275 first".
3. **His iPhone app is inside.** The highest number of a normal build at Apple names the run, and its commit is inside HEAD, also when that run went red after its upload. The newest green normal run counts for the old builds with number 1, and beside the first one when it is newer (Apple may still read its build). That commit is the iPhone app, not the release tag (`CONTEXT.md`, lines 5 and 6). A commit that is not in the clone is fetched by its id. Else: "This commit does not hold <id>, the iPhone app that is out. An older app must not open the workouts that a newer app has saved."
4. **Tested.** A green run for this commit, or for one with the same app files, of each: `ci.yml`; `apple-watch.yml` with the jobs `kit` and `pair` green, and `watch` green or left out by `[app-from`; `ios.yml` with a title that begins "iPhone build (simulator)" (a trial of some flows does not count). The newest 300 runs of each file are read. Else: "No green run of <file> for these app files."
5. **Number and version.** No normal build of X at Apple: "Apple has no normal iPhone build of <X> yet. Send that one first." A normal build with a version higher than X: "Apple has <version> already, this commit is <X>." Any build of X, of any state, with a number of N or more: "Build number <N> is not higher than <number>." A build of a watch run, of any version, that is on, not refused and without the mark: "The Apple Watch test build <number> is on and has no mark ...". A run of `ios-release.yml` that waits or runs and is no watch run: "A normal upload is on its way. Start again when it has ended." Versions and numbers are compared as lists of whole numbers.
6. **Him and nobody else.** The secret is there; it is the `username` of one user of `GET /users` ("matches"). Else: "does not match: the Apple Account of TestFlight on his iPhone is no user of the Apple team" (way: section 7). For each internal group with `hasAccessToAllBuilds` = true: the testers with another address are counted. More than 0: "The group "<name>" gets each new build by itself and has <n> other testers."
6a. **The rights of the iPhone app, the one check that also stops a `try`.** The export runs with `-allowProvisioningUpdates` and may switch a missing right on in the app id of the live app. So `GET /bundleIds/{id}/bundleIdCapabilities` of `com.mettleup.app` is read before anything is made. What the app needs comes from `app.json` of the commit: `usesAppleSignIn` or the plugin `expo-apple-authentication`, `associatedDomains`, `entitlements`, and push when `expo-notifications` has the mode `production`. One is missing = stop. No answer, or a right in `app.json` that the script does not know = stop, also in `try`, because then nobody knows what the export would change. Apple's words `APPLE_ID_AUTH`, `ASSOCIATED_DOMAINS`, `PUSH_NOTIFICATIONS` and, for the time sensitive notifications, any word with `TIMESENSITIVE` (without underlines) are from memory [NOT KNOWN]; the log prints all that Apple gives.
7. **App name.** `GET /bundleIds?filter[identifier]=<WATCH_ID>`, only an exact match counts. Missing: `POST /bundleIds` with `identifier`, `name` = `APP_ID_NAME`, `platform` = `IOS`, no capability; read again. It prints "The app name is there." or "The app name was made."

The job `watch-after` has two steps. `--settled` reads only the end of `mark`, so a group or a tester that Apple does not take never holds the beta review back. Each red end of both says "Build <N> may be at Apple and is not checked." (not when the build is switched off) and gives the exact command that starts only this job again (`watch_app_stays.py --again`); a last step with `if: failure()` says the same when the script never ran.

`mark --number N --upload <end of the upload step>`, numbers 1 and 2; `give --number N --notes FILE`, numbers 3 to 7. `mark` hands on `give=yes` or `give=no`; `give` runs unless the answer is `no`, and is red when the build is not read, on and marked.
1. The upload step was `skipped`, in the first start of the run: "Nothing was sent.", green, at once. Else each 60 seconds `GET /builds` with X and `filter[version]` = N until `processingState` is `VALID`, 45 minutes at most. When the upload was not green and no build shows in the whole 45 minutes: a warning, green; the beta review passes over a late one, and the next `first` stops at it. The build is switched off already: "Build <N> is switched off.", green. `FAILED` or `INVALID`: a warning, green, "Apple refused build <N>, so nobody can install it. The reason is in Apple's mail to the account." Time over: red, "Apple still reads the build."
2. `buildAudienceType` must be exactly `INTERNAL_ONLY`. Anything else, also nothing: `PATCH /builds/{id}` with `expired` = true, read back, red: "Apple did not mark the build as internal only. It is switched off, nobody can install it. No new watch upload before the export options are repaired."
3. First the look of number 7 at who has the build, before anything that Apple can refuse. Then `set_notes` with the file.
4. Group: the internal group with the name `GROUP`. Missing: `POST /betaGroups` with `name`, `isInternalGroup` = true, `hasAccessToAllBuilds` = false and the app. Read back: internal, and not automatic. Else red.
5. Tester: `GET /betaTesters?filter[email]=<him>`, all pages. More than one record: only those of our app (`filter[apps]`); still more than one: red, "<n> tester records for one address". One: `POST /betaGroups/{id}/relationships/betaTesters`. None: `POST /betaTesters` with his address and the group. Already in the group: nothing. Then the group must hold exactly one tester, him. Else red, and the build is not added.
6. `POST /betaGroups/{id}/relationships/builds`.
7. Last proof: for each group of the app, does it hold the build (`in_group`), and how many other testers has it. A group with another tester that holds the build, or that gets each build by itself: switch the build off as in 2, red. When Apple does not say if an internal group is automatic, it counts as automatic. Else the line `RESULT: <X> (<N>): INTERNAL_ONLY; groups with it: Apple Watch test; other testers: 0`, also in the summary.

Pure functions, tested without a network: `number_problems(mine, x, builds, watch_numbers)`, `tested(runs, same)`, `others(testers, email)`, `one_tester(records)`, `is_marked(build)`, `exact_id(rows, app_id)`, `needed_rights(app)`, `missing_rights(need, has)`, `normal_builds(builds, watch_numbers)`, `group_ok(group, testers, email)`, `scrub(text)`.

**`build_number.py`** `write` and `read`: section 2a. Pure: `plists_of(project_text)`, `with_number(plist, n)`, `wrong(found, n)`.

**`watch_archive.py`**
- `archive <xcarchive> <app.json> --mode try|upload`, before the export: one app in `Products/Applications`; the archive's `Info.plist` has `ApplicationProperties` (without it the export fails); one app in its `Watch/`; then the list of `apple-watch.yml` "The watch app inside the iPhone app", with the version X in both apps (the numbers are read by `build_number.py`); `DTPlatformName` `iphoneos` and `watchos`; no key `NSHealth...`, no `WKBackgroundModes`. An icon name and `Assets.car` in the watch app: with `try` a warning, with `upload` red.
- **Rights, in the same step** (`codesign -d --entitlements - --xml` on both apps). Not counted: `application-identifier`, `com.apple.developer.team-identifier`, `get-task-allow`. The watch app has no other right. The iPhone app has exactly those of a normal build: `com.apple.developer.associated-domains` with the two domains of `app.json`, `com.apple.developer.usernotifications.time-sensitive` = true, `com.apple.developer.applesignin` = ["Default"], and `aps-environment` = "production" when the plugin `expo-notifications` in `app.json` has the mode `production` (F444), else no `aps-environment`. One more or one less: red with its name. Task 1.2 compares this list one time with the log of a real upload.
- `export <folder> --summary FILE`: one `.ipa` in the folder; unpack it in a new temporary folder; for both apps print id, version, number, profile name, end date and rights. Red when a profile (`embedded.mobileprovision`, read with `security cms -D -i`) is missing, its `application-identifier` is not `6LR22K4WZ9.<id>`, it has `ProvisionedDevices`, or a right is there that the list above does not have.
- Pure: `archive_problems(phone, watch, version, mode)`, `rights_problems(phone, watch, app_json)`, `export_problems(phone, watch, app_json)`.

**`watch_app_stays.py [--summary FILE] [--stop] [--settled] [--again RUN]`**: section 6.

**`asc_beta.py`**, `pick_build`: `live` = not expired **and** `buildAudienceType` is not `INTERNAL_ONLY` **and** the number is not the run number of a watch run. The list of runs comes from GitHub, after Apple's list; it cannot be read = red. An error text of Apple is cut at a space, so no half address is left.

## 4. The workflows, and the lines of the Mobile chat
Two patches in this folder, in this order: `1-build-number.patch` (every upload, can land alone) and `2-apple-watch.patch` (the input, and one step in `ios-beta-review.yml`, which F444 does not touch). Made from main (c6a066580). Tried on the laptop, 25 Dec 2026: both go on that file and on the version of F444 (7a1c30d70); `git merge-file` joins them with F444 in both orders, and also in the order 1, F444, 2, without a clash and with the same result; each shell part parses; with `watch` empty or `off` the file `ExportOptions.plist` is the same byte for byte; the 15 steps of today keep their names, order and conditions.

| Our lines (numbers of the file on main) | What | Patch | Nearest lines of F444 |
|---|---|---|---|
| after 1, 20, at 23 | title of the run, the input, the group | 2 | none |
| after 26, 27 | job `watch-first`; `needs` and `if` of `upload` | 2 | none |
| after 36 | `METTLEUP_WATCH`, `APPLE_WATCH_MODE` for the whole job: prebuild, pods, archive and export all read them | 2 | none |
| after 40 | a re-run sends no build (section 2a). Patch 2 adds `-f watch=<the same>` to the command that the step prints; without it the command of a watch build would start a normal upload | 1, 2 | none |
| 64, after 64 | the release check only reads for a watch build; the warning of section 6 | 2 | none |
| after 75 | the package | 2 | none |
| after 84 | the build number is written | 1 | 104 to 115, 20 lines lower: the push entitlement |
| after 150 | the build number is read back; the watch app is in the archive | 1, 2 | after 138: the dSYM files, 12 lines higher |
| 158 to 167 | `destination` and the mark | 2 | after 184: "Print the signed app's push entitlement", 17 lines lower |
| after 188 | what Apple signed; job `watch-after` | 2 | after 184, 4 lines higher |

R-1088 (App Store work of Mobile) does not change this file. R-1280 (Mobile: the server address inside the finished app) comes after `1-build-number.patch`. F444's own steps also pass in a watch build: they look for the push right in the iPhone app only.

The release check (`ios_gate.py`) must not stop a watch build: the cards R-1166 and R-1167 have open iPhone points, because only this build can answer them. So a "REFUSED" is printed and the run goes on. For `off` it stops as today.

**The package** is installed with its exact version and `--ignore-scripts`, so none of its scripts runs beside the Apple key. A lock file in an own folder is not taken: it needs one run to make it and a second one on a Mac to prove that Expo finds the package from another folder. What stays open: the packages below it have no fixed version. The step prints them (`npm ls @bacons/apple-targets --all`) only in the try of task 2.7. `apple-watch.yml` gets the same words, so that both ways stay equal.

## 5. Signing: what is known
| Question | Answer |
|---|---|
| Which steps make the profile today? | Only the export (`xcodebuild -exportArchive -allowProvisioningUpdates` with the cloud key). The archive is signed ad hoc and asks Apple nothing [CODE, lines 117 to 137] |
| May the key do it? | Yes for the iPhone app: the key has the Admin role since 4 Dec 2026 (R-900), and run 47343506797 went through |
| Does the same export make the app name and the profile of the second app? | [NOT KNOWN], question P5 of the foundation plan. Apple's own help text of `xcodebuild` says that `-allowProvisioningUpdates` makes profiles and app names for targets with automatic signing; the watch target is automatic [CODE, package] |
| So who makes the app name? | `watch-first`, through Apple's API, before a Mac starts. The name is then ours ("MettleUp Watch"), and a refusal costs 1 minute |
| Does the ad hoc archive work with the watch app inside? | [NOT KNOWN], and it needs no key and no account: task 2.7 proves it **before his yes** |
| Smallest proof for the rest | `watch` = `try`: about 35 Mac minutes (e), nothing sent |

**When it is red** (each is an answer of Apple, not a faulty test; the log words go under "Open from build"):
- `watch-first` 4 is refused: the main chat makes the name in the simpleapps108 window, his answer A to question 1 covers it: developer.apple.com, "Certificates, Identifiers & Profiles", "Identifiers", "+", "App IDs", "App", description `MettleUp Watch`, explicit bundle id `com.mettleup.app.watchkitapp`, no tick in any list, "Continue", "Register". Then `try` again.
- Export: "No profiles for 'com.mettleup.app.watchkitapp'": one more `try` 15 minutes later. The same words again: stop and report the words.
- Export: "The data couldn't be read because it isn't in the correct format" (run 51734105894): the words hide the reason. The step then prints the lines of Xcode's own logs (`watch_archive.py why`, with no address, name or token, because the log is public). A `try` asks a second time with nothing changed, and only that one can make it green; then one time without the mark "internal only" and one time with a plain PATH, to name the cause. An `upload` never asks two times: it could send two times.
- Archive: the watch app wants a team or a profile: stop and report the words. No signing setting is changed by guess: the same lines sign the iPhone app of members.

## 6. The days from 26 December to 12 January
Every upload has its run number as the build number when `1-build-number.patch` is in its commit; below: 1 = a build from before it, N1 < N2 < N3 = run numbers.

| When | What Mobile does | Number | His iPhone | His watch |
|---|---|---|---|---|
| Sat 26 Dec | Release X = 0.87.0 (his "release"), normal build | 0.87.0 (N1), or (1) when the patch is not in the tag | The normal app | Nothing |
| 26 or 27 Dec | Nothing. The watch build comes from a commit that holds the iPhone app that is out | 0.87.0 (N2) | TestFlight offers it to him only | The Apple Watch app |
| 28 or 29 Dec | The build for Apple's check, `watch` off. It goes first when the watch build is not in TestFlight yet (S5) | 0.88.0 (N3), or 0.87.0 (N3): both are good | He must check this one on his iPhone (`ios-store-review`). When he installs it, the normal app stands there | The watch app goes [expected, NOT KNOWN how fast], with the sets that wait there |
| After his check | Nothing | the same version, a higher number | A new watch build from a commit that holds that build | Back again. Sets that went are gone |
| Early January | Apple says yes | | He may also get it from the App Store: the same as two lines above | |
| After that | | Apple takes no more build of an approved version (error "train is closed", [SRC 5]) | Test versions 2 and 3 need a higher version than the approved one: line in R-1168, task 8.1 | |
| 8 to 12 Jan | Public release with the watch app, no mark (R-1168, section 10) | | | |

`watch_app_stays.py` reads the list of runs of `ios-release.yml` through GitHub's API, by title; there is no tag. *Sent* = a watch run with the title "..., upload" whose job `upload` was not skipped.
- In each normal upload, before the Mac builds. None sent: "No Apple Watch test build yet." One was sent: a `::warning::` and a line in the summary: "When Aakash installs this build, MettleUp leaves his Apple Watch, with each set that the iPhone does not have yet. Tell him before: open MettleUp on the iPhone, wait until each set is ticked, then update. The watch app comes back with a new Apple Watch test build from a commit that holds this version." The list cannot be read: the warning "It is not known if Aakash has an Apple Watch test build. If he has one:" and the same words. It ends green, and the step has `continue-on-error` until R-1168, task 10.3.
- `--settled`, in `ios-beta-review.yml`: the newest sent watch build must have a green step `mark` in the newest attempt of its job `watch-after`. Else red: "The Apple Watch test build <N> is not checked yet. Start only its job watch-after again, then this one: <command>". GitHub takes a re-run for 30 days; after that only a new watch upload ends the wait. None sent: green. Not known after three tries: red.
- `--stop` (after the public release): sent, or not known = red.

The warning is read by a chat, not by him. What protects him is in his list: automatic updates for MettleUp are off in TestFlight, so nothing goes before he taps "Update".

**Never an older app over newer workouts.** The way back to the watch is always a new build with a higher number, never "Previous Builds" in TestFlight. `watch-first` 3 keeps the same rule for our side.

## 7. The group with only him
Today the upload chooses no group. A build goes by itself to each internal group with automatic distribution, and to "Friends test" only when `ios-beta-review.yml` is started. Which internal groups his account has, and who is in them, stands in no paper: [NOT KNOWN]. `watch-first` 6 reads it, also in `try`. When a group with other people gets each build by itself, `upload` stops before the Mac, and the main chat asks him one question: take the other testers out of that group, or wait. Group and tester are made by `watch-after` 4 and 5. If Apple refuses that: the main chat does it in the simpleapps108 window (App Store Connect, MettleUp, TestFlight, "+" beside Internal Testing, name `Apple Watch test`, "Enable automatic distribution" off, add him, add build N), then starts only `watch-after` again: it checks all of it.

**His Apple Account.** He says which address TestFlight on his iPhone uses (Gate, question 3). The main chat puts it into the repository secret `TESTFLIGHT_EMAIL` (`gh secret set TESTFLIGHT_EMAIL`, the value typed into its prompt) and nowhere else: no paper, no commit, no log. An internal tester must be a user of the Apple team. When it does not match, he picks one of two: the account is added to the team with the smallest role that may test (my pick), or TestFlight on his iPhone signs in with the account of the team.

## 8. From which commit
**Yes, both can run from a branch, before R-1166 and R-1167 are on main.** GitHub takes the workflow file of the branch that is named at the start, and the input stands there. It saves the wait for the landing, about a day.
- `try`: from `try/apple-watch-first-test`, as soon as the plugin of R-1166 is in it. The pages and the icon do not matter for the signing.
- `upload`: only from a commit that `watch-first` 1 to 4 lets through: the real pages, the newest main, the iPhone app that is out, and green runs of `ci.yml`, `apple-watch.yml` and `ios.yml` for the same app files. Read by a person (a green job does not prove it): the log of `pair` says PASS four times. It opens his real workouts, so no test is left out. What is saved is only the place in the landing line.
- **Where the pages and the icon are** [READ, 25 Dec 2026]: branch `build/apple-watch-live` (folder `wt-watch-plan2`, tip 6ec960556) has `WatchRoot.swift`, `Screens/` and the icon: `icon: '../../assets/images/icon.png'` in `apps/mobile/targets/watch/expo-target.config.js`, commit 90542a035. Built, not yet tested in full. The branch `build/apple-watch-phone` of R-1166 (tip 73a52bd69) has no icon and no pages: good for `try`, stopped for `upload`.
- **On main before the first `upload`:** `asc_beta.py`, `watch_app_stays.py` and the step in `ios-beta-review.yml` (S2). The phone gate counts all three as paper.
- **`ios-release.yml` itself counts as a shipping file** (`phone_gate.py`, `SHIPPING_WORKFLOWS`): when it lands between the whole phone run and the tag of a release, the release needs that run again. So `1-build-number.patch` lands before that run or after the tag, and `2-apple-watch.patch` together with R-1166.

## 9. A way back
| What is bad | What he does | What happens to the sets |
|---|---|---|
| The watch app | iPhone, app "Watch", MettleUp, "Show App on Apple Watch" off. The iPhone app stays and works | First open MettleUp on the iPhone and wait until each set is ticked. A set that still waits on the watch is deleted with the app |
| The iPhone app | He tells it. The main chat sends the newest normal version. He does not take an older build by himself | Saved workouts stay. The tables of the link stay in the database and do nothing |
| The build must not be installed any more | The main chat switches it off in App Store Connect ("Expire Build") | An installed copy goes on, 90 days at most |
| A set was on the watch when the app left | He types it into the workout on the iPhone | There is no other copy |

A set that reached the iPhone but was not yet written into the workout stays in the inbox file of the iPhone app. A normal build does not read that file, the next watch build does. That it survives the update is expected, not proven.

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Aakash, after the upload | Apple's invitation to the group, and MettleUp X (N) in TestFlight with the text of section 10 | Install, train, answer the list |
| Aakash, after a normal update | The normal app; no MettleUp on the watch | Tell it; he gets a new watch build |
| Aakash without MettleUp Plus | "MettleUp Plus" on the watch in place of the workout | Tell it: line 0 of the list |
| Other TestFlight testers ("Friends test") | Nothing new | The same as before |
| Member, gym, staff, trainer, HQ | Nothing new | The same as before |
| Main chat and Mobile chat | The run number as the build number of each iPhone build; a watch run with its own title; a warning in each normal upload | Tell him before a normal build goes to him |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Watch chat starts `upload` | Aakash | The build in TestFlight | Apple's mail and TestFlight | 5 to 45 minutes after the upload |
| Mobile starts a normal upload | Aakash, before he updates | The line of section 6 | The main chat, one line in his list; no pop-up, his TestFlight waits for his tap | Before the upload |
| Aakash logs a set on the watch | His iPhone | The set is ticked | The link of R-1166 | 2 seconds near, else when both are near |
| Aakash answers the list | Watch chat | `real-watch.md` with his words and the date | Chat | The same day |

## Impact map
Made by reading the files named here; the impact scan was not run, because no app file changes.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `ios-release.yml`, a re-run of the job `upload` | The job `watch-after`, when it is started again alone | still works: a re-run of the job `watch-after` alone is not stopped (scenario: somebody presses "Re-run" on an upload) | `test_ios_release_watch.py` |
| `ios-release.yml` with `watch` off: the input | The normal iPhone upload, `release.py` (starts it without an input) | still works: the normal iPhone upload (also when release.py starts it without an input) | `test_ios_release_watch.py` |
| `ios-release.yml`, concurrency and title | A waiting normal upload, the line "What is live" in CONTEXT.md, `replay_release_check.py` | still works: a waiting normal upload; still works: "What is live" (CONTEXT.md, and replay_release_check.py, which looks for the commit of an old release) | `test_ios_release_watch.py` |
| **`ios-release.yml`, the build number, also with `watch` off: this changes the normal App Store build** | The number in each `Info.plist` of the app and its extensions; Apple's order of builds; the archive step, which gets the run number already | still works: a normal build has the run number as its build number (the app, each Info.plist and extension, Apple's order, the archive step), and nothing else is different | `test_build_number.py`, `test_ios_release_watch.py`; the try of task 2.7; the read-back in each upload |
| `ios-beta-review.yml`, one step | The beta review, reading only, the public link limit | still works: the beta review for "Friends test" (reading only and the public link limit do not run the step) | `test_ios_release_watch.py`, `test_watch_app_stays.py` |
| `asc_beta.py`, `pick_build` | The beta review workflow, the public link limit | still works: the beta review for "Friends test" (and the public link limit) | `test_asc_beta.py`, old cases unchanged |
| `ci.yml`, one step gets 5 lines | The other script tests in that step | still works: the other script tests | The step's own run |

## 10. Words
`docs/release/apple-watch-test.txt`, "What to Test" in TestFlight:
"This is the first MettleUp with an Apple Watch app. Only you have it. On an Apple Watch, MettleUp shows the next set, asks how hard it was, and counts the rest. Heart rate, steps and a buzz from the watch come in the next test build. The iPhone app works as before."

The list for his watch is `real-watch.md` in this folder. It takes points 1 to 10 of R-1167 and points 11 and 12 of R-1168, in simple words. Those two papers point to it (task 5.1).

## 11. Sources, read on 25 Dec 2026
1 https://developer.apple.com/library/archive/technotes/tn2420/_index.html ("greater than the last build number you used (for that same version)"; an old page, no newer one found). 2 https://github.com/expo/expo, packages/@expo/config-plugins/src/ios/Version.ts. 3 https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers. 4 https://developer.apple.com/forums/thread/759317. 5 From memory, no page read: it does not touch test version 1. Not confirmed on an Apple page: the exact word `INTERNAL_ONLY` (Apple's page of `BuildAudienceType` lists no values), `hasAccessToAllBuilds` when a group is made (fastlane sends it), and that `xcodebuild` makes the app name at an export. The first run shows each of them, and each has a stop.

## 12. Cloud time
Mac: the try without a key 55 (e; task 2.7: 20 for the normal app, 35 with the watch app), `try` 35 (e; the iPhone app alone took 18.0 in run 51079846552), `upload` 35 (e). Together about 125, and 35 for each repair. Linux: 1 minute before, 5 to 45 after. After a normal update a new watch build is 35 again. No Mac is taken while an iPhone run of Mobile waits.
