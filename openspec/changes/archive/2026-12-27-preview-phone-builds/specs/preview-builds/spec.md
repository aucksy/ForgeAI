# preview-builds

User states: the preview serves one person (the owner) on his test phones. Member states (new, returning, paused,
expired, no gym, second phone) apply inside the app exactly as in the real app and are not changed here. States that
apply to the tool: first install, update over an older preview, an older link after a newer one, phone that also has
the real app, a test account or a real account in the preview, a real release published while the preview is
installed, offline phone (the download waits; nothing else), build failed, preview key missing, owner away.

## ADDED Requirements

### Requirement: A preview branch builds a separate test app

A push to a branch named preview/<name> SHALL build "MettleUp Preview" (Android id com.mettleup.app.preview) from that
commit and publish it as mettleup-preview-<name>.apk on the GitHub pre-release "preview", with no GitHub sign-in needed
to download it.

#### Scenario: a preview push gives a download link
- WHEN a commit is pushed to preview/onb-fix
- THEN the "MettleUp Preview" workflow publishes mettleup-preview-onb-fix.apk on the "preview" pre-release
- AND its job summary shows the link https://github.com/aucksy/ForgeAI/releases/download/preview/mettleup-preview-onb-fix.apk

#### Scenario: the preview sits beside the real app
- WHEN the preview APK is checked after the build
- THEN its package is com.mettleup.app.preview and its label is "MettleUp Preview"
- AND its icon is the logo on a blue (#1D4ED8) background with no monochrome layer

#### Scenario: a newer preview installs over an older one
- WHEN two builds run one after the other
- THEN the later one has the higher Android versionCode (100000000 + run number)

#### Scenario: only the preview key is accepted
- WHEN the preview workflow runs
- THEN it reads only the two preview-key secrets (or none with "Preview key: test key"), never a release secret
- AND an APK whose signer is not the design D4 certificate fails the run and is not published

#### Scenario: a missing preview key stops the build
- WHEN the preview-key secrets are not in GitHub
- THEN the run fails with "The preview key is not in GitHub yet" and nothing is published

#### Scenario: an unmarked build is refused
- WHEN the bundled app config of the APK has no extra.preview = true
- THEN the run fails and nothing is published

#### Scenario: a push to land or main builds no preview
- WHEN a commit is pushed to land/<name> or main
- THEN the preview workflow does not run

#### Scenario: a second push replaces the first build
- WHEN preview/onb-fix gets a new push while its build runs
- THEN the older build is cancelled and the file is replaced by the newer build only

#### Scenario: a failed build keeps the old file
- WHEN a preview build fails
- THEN the run is red and the file on the pre-release is the previous good build

#### Scenario: main can be built by hand
- WHEN the workflow is started by hand with name main
- THEN mettleup-preview-main.apk is published from main

#### Scenario: old files go after 60 days
- WHEN a file on the pre-release was not rebuilt for 60 days
- THEN the next preview run deletes it

### Requirement: The preview never reaches members and never pulls in the real app

#### Scenario: members are never offered the preview
- WHEN a member's GitHub-copy app checks for an update
- THEN it reads only the latest full release (/releases/latest), never the "preview" pre-release

#### Scenario: release tools ignore the preview
- WHEN the release checks look for the previous release or the last release tag
- THEN they skip the "preview" pre-release and its tag

#### Scenario: the preview never offers the real app as an update
- WHEN a real release is newer than the preview's app.json version
- THEN the preview shows no "A new version is ready" card (it would install the real app as a second app)

#### Scenario: preview backups stay in their own folder
- WHEN the preview backs up to Google Drive
- THEN it uses the folder "MettleUp Preview" and never finds, writes or prunes the real "MettleUp" or "ForgeAI" folder

### Requirement: A fresh phone after clear or reinstall

#### Scenario: clear storage gives the first screen
- WHEN the owner clears the preview app's storage or reinstalls it
- THEN the app opens at its first screen with no old test data (Android backup is off for the preview)

### Requirement: Google sign-in and push work in the preview

#### Scenario: Google sign-in in the preview
- WHEN a tester taps Continue with Google in the preview
- THEN sign-in completes (the preview's Firebase entry holds the D4 key's SHA-1)

#### Scenario: a missing Firebase entry stops the build
- WHEN google-services.json has no client for com.mettleup.app.preview
- THEN the build fails with the plugin's "No matching client" error and nothing is published

### Requirement: His looks good starts the long tests

#### Scenario: a change with something to see goes to the preview first
- WHEN a change's Gate says "Preview: yes"
- THEN its build chat pushes to preview/<id>, sends him the link and a "what to try" list, and pushes to land/<id> only
  after a NEW commit writes `Preview yes: "<his words>" (<date time>)` in tasks.md

#### Scenario: land never gets a preview commit as its head
- WHEN a change moves from preview/<id> to land/<id>
- THEN the land/ head commit is one that was never pushed to a preview/ branch, so the robot judges it only by its own
  full land/ checks

#### Scenario: while he is away the change lands as today
- WHEN his away flag is on
- THEN a new commit writes `Preview skipped: away <date>`, the change goes to land/<id> and its preview link is listed
  on the Release approval tab

#### Scenario: a change with nothing to see skips the preview
- WHEN a change's Gate says "Preview: no"
- THEN its build chat pushes straight to land/<id>

### Requirement: Neighbours still work

#### Scenario: still works: the real release build
- WHEN the release build runs without -PmettleupPreview
- THEN the app id is com.mettleup.app, the name is "MettleUp", the icon is unchanged (with its monochrome layer) and
  Android backup is on

#### Scenario: still works: the app id tests
- WHEN the app tests run
- THEN the tests that pin `applicationId 'com.mettleup.app'` pass

#### Scenario: still works: real app push and sign-in
- WHEN the new google-services.json is read
- THEN the com.mettleup.app entry has the same app id, API key and web client as before

#### Scenario: still works: real members' update card
- WHEN the real app (no extra.preview in app.json) checks for an update
- THEN the card works exactly as before

#### Scenario: still works: real Drive backups
- WHEN the real app backs up to Google Drive
- THEN it uses the "MettleUp" (or old "ForgeAI") folder exactly as before

#### Scenario: still works: the land robot ignores preview branches
- WHEN a preview/ push ends its quick checks
- THEN the land robot starts no phone test and lands nothing for that branch

#### Scenario: still works: HQ release list
- WHEN HQ shows member-app releases
- THEN every real release row keeps its numbers; one extra row "preview" may show

#### Scenario: still works: watch pairing of the real app
- WHEN this change lands
- THEN no watch file has changed
