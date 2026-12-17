# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Start only when
proposal.md's Gate holds "Owner yes:" and "Preview key:", and task 0.0 below is ticked by the planning chat. Work in a
fresh git worktree of origin/main on a local branch named work/preview-phone-builds. Do NOT edit scripts/ci/land.py,
phone_gate.py, release_preflight.py, fix_me.py, qa_label.py, qa_shards.py, release_scope.py,
.github/workflows/ci.yml, qa-device.yml, ios.yml or apps/mobile/qa/run-device-qa.sh (the testing-framework chat owns
them). Nothing heavy on the laptop: at most the one small Python test file below runs locally; vitest and the build
run in GitHub Actions. Commit with `git commit -F <file>`; every commit subject starts with the card id of task 0.2;
end each message with the Co-Authored-By line. Words in design.md are exact: copy them.
ORDER RULE (design D13, review A1): land/preview-phone-builds is pushed ONCE, in task 4.4, and its head commit is a
commit that was never pushed to a preview/ branch.

## 0. Before the build, the change folder and the card (app areas: openspec, docs)

- [x] 0.0 openspec (DONE BY THE PLANNING CHAT, not the builder): (a) "Preview key: private": he ran
  make-preview-key.ps1 (design Appendix F), both GitHub secrets say OK, and the two fingerprints are written into
  design D4 (and PREVIEW_SHA256 in Appendix B is then the SHA-256 in lower-case hex without colons); "Preview key:
  test key": nothing to run, PREVIEW_SHA256 = DEBUG_SHA256. (b) The Firebase step of design D9 is done in his Chrome
  with that key's SHA-1 and SHA-256, and the new google-services.json is saved at the path written on this line.
  (c) His answer to Question 2 is written in openspec/config.yaml and the project rules. The builder checks this line
  says "done" and stops otherwise.
  **0.0 done (17 Dec 2026):** (a) both secrets OK, fingerprints in D4 and Appendix B. (b) Firebase app
  com.mettleup.app.preview added in project forgeai-d7eea (App ID 1:301992813103:android:ef4559a547b4a438091cda) with
  the SHA-1 and SHA-256 of D4; the new file is `openspec/changes/preview-phone-builds/google-services.json` (both
  clients: com.mettleup.app unchanged, plus com.mettleup.app.preview). (c) done: rule on land/preview-rule-config and
  in CLAUDE.md step 5.
- [ ] 0.1 openspec: the first commit on work/preview-phone-builds adds
  `openspec/changes/preview-phone-builds/.openspec.yaml` with the two lines `schema: spec-driven` and
  `created: 2026-12-17`. Proof: `git show --stat HEAD` lists it.
- [ ] 0.2 docs: add `docs/changes/R-<n>.json` copied from `docs/changes/_TEMPLATE.json`, n = the lowest number above
  1070 that no file in `git ls-tree --name-only origin/main docs/changes/` and no `origin/land/*` branch holds. Fields:
  title "MettleUp Preview test app for the owner's test phones"; lane "standard"; family "PREVIEW-BEFORE-LONG-TESTS
  (F408)"; findings ["openspec/changes/preview-phone-builds", "F408"]; status "active"; session_id = your chat id;
  file_boundary = every file your commits change; screens []; "iphone": {"machine_tag": "", "tag": "none", "why":
  "Android test tool only; the two app guards never fire on iPhone", "parity": "", "real_iphone": []}; G0_family done
  "proposal.md Mentor view"; G1_design done "openspec/changes/preview-phone-builds/design.md"; G2_goldfish done
  "openspec/changes/preview-phone-builds/review.md"; G3 to G7 false with "" until tasks 3.x and 4.x give proof.
  Proof: the card check step of the land/ CI run in task 4.4 passes.

## 1. Android build files and app guards (app area: apps/mobile)

- [ ] 1.1 apps/mobile: new test `apps/mobile/test/build/previewApp.test.ts` (vitest, read files with node:fs like
  test/cloud/mettleupRebrand.test.ts does) and new test `apps/mobile/test/lib/previewBuild.test.ts` (design Appendix E
  item 4), in ONE commit right after the 0.1 commit and before any other change. previewApp.test.ts checks:
  (a) build.gradle holds `applicationId 'com.mettleup.app'` and
  `def mettleupPreview = (findProperty('mettleupPreview') ?: 'false').toBoolean()`, and the only
  `applicationIdSuffix` line sits inside `if (mettleupPreview) {`;
  (b) main res strings.xml app_name is "MettleUp" and the preview one is "MettleUp Preview";
  (c) the main AndroidManifest has `android:allowBackup="true"` and the preview one has `android:allowBackup="false"`
  with `tools:replace="android:allowBackup"`;
  (d) the preview colors.xml holds `#1D4ED8`; the preview ic_launcher.xml and ic_launcher_round.xml reference
  `@color/mettleup_preview_icon_background` and contain no `<monochrome`; the MAIN ic_launcher.xml still contains
  `<monochrome`;
  (e) both google-services.json copies parse, are equal, keep the com.mettleup.app client with mobilesdk_app_id
  `1:301992813103:android:81598cb259caec49091cda`, API key `AIzaSyAqikr3bvwYrukZMTkBWK8GsT-grvgQGHw` and web client
  `301992813103-a5m1pqvut8oobo5b6lpljn7al3o4u2be.apps.googleusercontent.com`, and hold a com.mettleup.app.preview
  client with an oauth_client of client_type 1 whose android_info.certificate_hash is the D4 SHA-1 in lower-case hex
  without colons;
  (f) `.github/workflows/preview.yml` triggers on `preview/**`, passes `-PmettleupPreview=true`, runs
  `preview_build.py mark` before the Gradle step, has `--prerelease`, and its only `secrets.` names are
  PREVIEW_KEYSTORE_B64 and PREVIEW_KEY_PASSWORD ("Preview key: test key": no `secrets.` at all);
  (g) no other file in `.github/workflows` contains `mettleupPreview` or `PREVIEW_KEY`.
  Proof: push that commit (with 0.1's) to `preview/f408-red` once; the CI run on it shows these tests failing (paste
  the failing test names), then delete that branch (`git push origin --delete preview/f408-red`). No preview build
  runs on that push (the workflow file does not exist yet).
- [ ] 1.2 apps/mobile: copy the google-services.json named in task 0.0 over BOTH
  `apps/mobile/android/app/google-services.json` and `apps/mobile/google-services.json`. Proof: the two files are
  byte-equal (`git diff --no-index --quiet` exit 0). Serves "Google sign-in in the preview", "still works: real app
  push and sign-in".
- [ ] 1.3 apps/mobile: make the three build.gradle edits of design.md Appendix D exactly. Proof: `git diff` shows only
  those insertions; `applicationId 'com.mettleup.app'` is unchanged. Serves "the preview sits beside the real app",
  "still works: the real release build".
- [ ] 1.4 apps/mobile: add the five new files of Appendix D (src/preview/AndroidManifest.xml,
  src/preview/res/values/strings.xml, src/preview/res/values/colors.xml,
  src/preview/res/mipmap-anydpi-v26/ic_launcher.xml, src/preview/res/mipmap-anydpi-v26/ic_launcher_round.xml) exactly.
- [ ] 1.5 apps/mobile: make the app edits of design.md Appendix E items 1 to 3 exactly (installSource.ts,
  updateStore.ts, drive.ts). Serves "the preview never offers the real app as an update", "preview backups stay in
  their own folder", "still works: real members' update card", "still works: real Drive backups".

## 2. The workflow and its helper (app areas: .github, scripts)

- [ ] 2.1 scripts: add `scripts/ci/preview_build.py` (Appendix B) with PREVIEW_SHA256 set to the value task 0.0 wrote
  in design D4, and `scripts/ci/test_preview_build.py` (Appendix C), both exactly. Proof: from `scripts/ci` run
  `python -m unittest test_preview_build` and paste its last two lines ("Ran 12 tests", "OK").
- [ ] 2.2 .github: add `.github/workflows/preview.yml` exactly as design.md Appendix A ("Preview key: test key": with
  the edit written under Appendix A). Proof: task 1.1 (f) and (g) pass in CI and task 3.1's run.

## 3. Proof in the cloud on a throwaway preview branch (app areas: .github, docs)

- [ ] 3.1 .github: push work/preview-phone-builds (tasks 0.1 to 2.2) to the branch `preview/f408-proof` ONLY (never to
  land/ here). Wait for the "MettleUp Preview" run on it (a background shell watch; never a helper that only waits).
  Proof (paste in the build notes): the run id; its log lines "MettleUp Preview check (badging): ok", "MettleUp
  Preview check (cert): ok", "MettleUp Preview check (config): ok" and "PREVIEW LINK:
  https://github.com/aucksy/ForgeAI/releases/download/preview/mettleup-preview-f408-proof.apk";
  `gh release view preview --json isPrerelease` shows true; `gh api repos/aucksy/ForgeAI/releases/latest --jq .tag_name`
  still prints a v-tag. The CI run on the same push is green (vitest includes previewApp.test.ts, previewBuild.test.ts,
  the rebrand, watch-install, update and Drive tests). If the config check says the file is missing, find the bundled
  config's path in the run with `unzip -l "$APK" | grep -i config`, put that path in preview.yml's `unzip -p` line,
  and write it under "Open from build". Serves "a preview push gives a download link", "the preview sits beside the
  real app", "members are never offered the preview", "the preview never offers the real app as an update".
- [ ] 3.2 .github: push one more empty commit to preview/f408-proof (`git commit --allow-empty`), wait for its run.
  Proof: its versionName line in the job summary ends with the new run number and is higher than 3.1's; the release
  still has one file named mettleup-preview-f408-proof.apk. Serves "a newer preview installs over an older one",
  "a second push replaces the first build".
- [ ] 3.3 .github: negative proofs, in the scratchpad only: (a) save a copy of 3.1's apksigner lines with the digest
  changed to 64 "a" characters and run `python scripts/ci/preview_build.py cert <file>`; (b) save `{"name":"MettleUp",
  "extra":{}}` to a file and run `python scripts/ci/preview_build.py config <file>`. Proof: each prints its
  "::error::" line and exits 1. Serves "only the preview key is accepted", "an unmarked build is refused".
- [ ] 3.4 .github: delete the proof branch (`git push origin --delete preview/f408-proof`) and its file
  (`gh release delete-asset preview mettleup-preview-f408-proof.apk -y`). Proof: `gh release view preview` lists no
  f408-proof file.
- [ ] 3.5 docs: the land robot never sees preview/ branches: paste the `on:` block of `.github/workflows/land.yml`
  and the line of scripts/ci/land.py that lists branches (search "land/" in it), and
  `gh run list --workflow preview.yml --branch main --limit 1` (prints nothing before task 4.5). Serves "still
  works: the land robot ignores preview branches", "a push to land or main builds no preview".

## 4. Docs, map, landing and first link (app areas: docs, .github, openspec)

- [ ] 4.1 docs: new `docs/qa/PREVIEW-BUILDS.md` for the owner, plain English, these sections and lines exactly:
  "## How to install (first time)": "1. Open the link on the test phone in Chrome. 2. Tap Download, then open the
  file. 3. If Android asks, allow Chrome to install apps (one time). 4. If Google Play Protect warns about an unknown
  app, tap Install anyway. The app is called MettleUp Preview and has a blue icon."
  "## Next builds": "Open the newest link and tap Update. Your test data stays. Only the newest link installs: if
  Android says the app is not installed, uninstall MettleUp Preview first, then install. To start fresh, press and
  hold the app's icon, tap App info, then Storage, and tap Clear storage. Links stay for 60 days after their last
  build."
  "## Use test accounts only": "Sign in with a Google account made for testing, not one used with the real MettleUp
  app. The preview uses the real servers, so the same account would mix test workouts into your real ones. Its Google
  Drive backups go to their own folder, MettleUp Preview."
  "## What a preview can and cannot do": the paragraph from proposal.md "What a preview app can and cannot do on the
  live servers" word for word.
  Proof: the file exists with the four headings.
- [ ] 4.2 docs: add to `docs/system-map/features.json`, as a new line before the closing `]` (same shape as its other
  lines, with a comma on the line before it):
  `{"kind":"feature","id":"F-phone-preview-1","surface":"phone","area":"phone/preview","name":"MettleUp Preview: a separate Android test app (com.mettleup.app.preview, blue icon, no update card, own Drive folder) built from a preview/ branch for the owner's test phones; download on the GitHub pre-release 'preview'","roles":["owner"],"switch":"app.json extra.preview (set only by preview.yml in its runner)","tier":"free","entry":[".github/workflows/preview.yml","scripts/ci/preview_build.py","apps/mobile/android/app/build.gradle","apps/mobile/android/app/src/preview/AndroidManifest.xml","apps/mobile/src/lib/installSource.ts","apps/mobile/src/lib/updateStore.ts","apps/mobile/src/cloud/drive.ts","apps/mobile/android/app/google-services.json"],"status":"live","sources":["openspec/changes/preview-phone-builds"],"wi":"F408"}`
  Proof: `python -c "import json; d=json.load(open('docs/system-map/features.json',encoding='utf-8')); print(sum(1 for x in d if x.get('wi')=='F408'))"` prints 1.
- [ ] 4.3 openspec: commit 4.1 and 4.2 (this commit is new: it was never on a preview/ branch). Proof:
  `git branch -r --contains HEAD` prints nothing.
- [ ] 4.4 .github: push work/preview-phone-builds to land/preview-phone-builds (its head is 4.3's commit) and let the
  landing robot land it. Phone runs may start, because app code changed (Appendix E); wait for the robot's result
  with a background shell watch. Proof: the robot's "landed" line and a green ci.yml run on main for the landed
  commit. Serves "still works: the app id tests", "still works: real members' update card", "still works: real Drive
  backups".
- [ ] 4.5 .github: after landing, start the first link: `gh workflow run preview.yml --ref main -f name=main`, wait.
  Proof: run id and "PREVIEW LINK: .../mettleup-preview-main.apk". Report that link to the planning chat in one
  line; the planning chat sends it to the owner with the onboarding "what to try" list. Serves "main can be built by
  hand".
- [ ] 4.6 .github: read HQ's release list once (hq.mettleup.fit, Releases area, his Chrome window that shows his
  personal account): the real rows keep their numbers and at most one "preview" row shows. Proof: one screenshot
  pasted in the build notes. Serves "still works: HQ release list".

## 5. Checks (app area: openspec)

- [ ] 5.1 openspec: a fresh agent (not the builder) runs openspec-verify-change for preview-phone-builds and writes
  verify.md: one row per scenario title in specs/preview-builds/spec.md with built, proof (run id, test name or
  picture) and PASS. Scenarios proven only by the owner on a real phone ("Google sign-in in the preview", "clear
  storage gives the first screen", "the preview sits beside the real app" on a phone) are marked "owner UAT" with the
  link and stay open until he replies. Proof: verify.md exists with every title.

## Open from build

## Owner speed decision (17 Dec 2026)
His words: "this feature that you're building is not user-facing. It's part of a testing phase that I'll be doing,
so it doesn't have to be top-notch. It just needs to get its job done... Just get it out as soon as possible." and
"you have my explicit permission to skip any steps you like in the framework just to get it out with the required
functionality." For this change only: the builder may skip the verify, archive, screen reviews, extra UAT and polish.
Keep: the preview key signing (never the release keystore), the separate package name, the update-card and Drive
guards, one green CI run, and the first preview link.
