# Design: preview-phone-builds (F408)

Revised 17 Dec 2026 after the goldfish-critic review (review.md): private preview key, land/ head always a new commit,
preview marker (no update offer, own Drive folder), blue icon with no themed layer, task order, 60-day files.

## Decisions (every choice the builder needs)

- D1 Branch: preview/<change id> (the change folder name). The land robot (land.yml) watches only land/**, and the
  phone tests (qa-device.yml) start only by dispatch, so a preview/ push starts no long test. ci.yml runs on every
  branch, so a preview/ push also gets the normal quick checks (free; public repo).
- D2 Workflow: new file .github/workflows/preview.yml, exact text in Appendix A. Triggers: push to preview/**, and
  workflow_dispatch with input `name` (default main) to build any ref (first use: main). It uses `github.token`
  (contents: write) to publish and reads ONLY the two preview-key secrets of D4 (never a release secret).
- D3 Build: `./gradlew assembleRelease -PmettleupPreview=true -PappVersionName=<v>-preview.<run> -PappVersionCode=<code>`.
  Release build type, so the JS is bundled and it behaves like the real app. ABIs: the project default
  (armeabi-v7a, arm64-v8a: every real Android phone). versionCode = 100000000 + run number (always rises, so a newer
  build installs over an older one). versionName shows in Android's App info; the app's own version line stays the
  app.json version (Constants.expoConfig.version), so app logic is unchanged.
- D4 Signing (his choice, proposal Question 1; the Gate line "Preview key:" says which):
  - "Preview key: private" (my pick): the build is first signed with the committed debug key as today, then the
    workflow re-signs it with his private preview key (apksigner, PKCS12, alias `preview`) from the GitHub secrets
    PREVIEW_KEYSTORE_B64 and PREVIEW_KEY_PASSWORD. He makes both with one click (D16); the key and password are never
    shown to anyone, never committed, never printed. The release key and release secrets are never read.
    Preview key fingerprints (public, not secret; written here by the planning chat in task 0.0):
    SHA-1 `A5:F5:5E:A3:40:57:47:FE:D3:5F:F9:3B:1E:32:DC:2A:18:6E:2E:D7`; SHA-256 `05:E8:88:2B:5B:FD:DF:32:35:2E:F6:4E:AB:0B:E4:C2:3D:62:70:9D:C8:75:A3:7A:3A:F3:F8:C3:66:71:CB:6A` (made 17 Dec 2026 05:14 UTC; both secrets OK).
  - "Preview key: test key": no re-sign; the APK keeps the public debug key (SHA-256
    fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c, SHA-1
    5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25). Risk he accepts: anyone could build a look-alike
    app that gets real MettleUp Google sign-ins.
  Each run checks the final certificate against PREVIEW_SHA256 (Appendix B `cert`).
- D5 Identity: `applicationIdSuffix '.preview'` on the release build type only when -PmettleupPreview=true. The line
  `applicationId 'com.mettleup.app'` stays exactly (two tests pin it). The Kotlin namespace stays com.forgeai.app.
- D6 Look: name "MettleUp Preview" (src/preview/res/values/strings.xml overrides app_name). Icon: preview copies of
  mipmap-anydpi-v26/ic_launcher.xml and ic_launcher_round.xml put the same logo on a blue #1D4ED8 background
  (src/preview/res/values/colors.xml) and have NO monochrome layer, so phones with themed icons (Android 13+) also
  show it in colour. Android 7 phones show the normal icon with the new name.
- D7 Fresh phone: src/preview/AndroidManifest.xml sets android:allowBackup="false" (tools:replace), so clearing the
  app or a reinstall always gives a fresh first screen; Android never restores old test data.
- D8 Source set: when the switch is on, the release source set takes src/preview/res and src/preview/AndroidManifest.xml
  (build-type resources and manifest win over main). Without the switch the release source set is unchanged.
- D9 Firebase: the google-services Gradle plugin needs a client for the build's id, and native Google sign-in needs an
  Android OAuth client for (id, SHA-1). One Firebase step (his yes, Question 1) registers Android app
  com.mettleup.app.preview in project forgeai-d7eea with the SHA-1 and SHA-256 of D4's chosen key; Firebase makes the
  OAuth client. The new google-services.json replaces BOTH copies (apps/mobile/android/app/ and apps/mobile/); the
  com.mettleup.app entry must stay the same. Supabase needs no change: the Google ID token's audience is the web
  client, which Supabase already accepts. The planning chat does this step in his Chrome (the window that shows his
  personal account) after his yes and his key click, before the build chat starts.
- D10 Hosting: one GitHub pre-release with tag `preview`, made by the first run (`--prerelease --latest=false`; a
  second run racing it only views it). Each change has one file, mettleup-preview-<name>.apk (name = branch part
  after preview/, lower-case, [a-z0-9-], at most 40 characters), replaced on every rebuild. Files not updated for 60
  days are deleted by the next run. Link:
  https://github.com/aucksy/ForgeAI/releases/download/preview/mettleup-preview-<name>.apk (public: no GitHub login).
- D11 Safety from members: the app's update check reads /releases/latest (appUpdate.ts LATEST_URL), which never returns
  a pre-release. release_checks.previous_release skips pre-releases; release_notes_check reads only v<n>.<n>.<n> tags;
  release-apk.yml and test-lab.yml start only on v* tags or the release workflow. HQ's release list (deploy/hq/outside.js)
  shows the last 15 releases including pre-releases: one row "preview" appears there; its download count resets on
  each rebuild and is not a member count; real rows keep their numbers.
- D12 Self-check per run: aapt2 badging must say package com.mettleup.app.preview and label MettleUp Preview;
  apksigner must show only the D4 certificate; the APK's embedded app config must hold extra.preview = true; else the
  run is red and nothing is published (Appendix B).
- D13 Process (his yes on Question 2 first; the planning chat writes the rule): a proposal Gate gets
  "Preview: yes|no: <reason>"; yes when the change alters what a member sees or does in the Android app. Build tasks
  for a yes change: push the work to preview/<id>; send him the link and a plain "what to try" list (from the specs'
  scenarios); fix his finds on the same preview/ branch; on his "looks good", make a NEW commit that writes
  `Preview yes: "<his words>" (<date time>)` in tasks.md and push the branch to land/<id> with that commit as its head.
  NEVER push to land/ a head commit that was pushed to preview/: the land robot judges CI by commit, and a preview/
  run skips the land-only checks (review A1). Away (his away flag on): a new commit writes `Preview skipped: away
  <date>`, it goes to land/, and the link is listed on the Release approval tab. A change he wants skipped: a new
  commit writes `Preview skipped: "<his words>"`.
- D14 First link: after this change lands, the build chat dispatches preview.yml on main with name `main`.
- D15 Preview marker: the workflow sets `"preview": true` under expo.extra in app.json IN ITS RUNNER ONLY (never
  committed; Appendix B `mark`), so the bundled app knows it is the preview. Two app changes read it (Appendix E):
  the "A new version is ready" card never shows in the preview (it would offer the real app, a different app id, and
  install a second app), and Google Drive backups of the preview go to their own folder "MettleUp Preview", never the
  real "MettleUp" folder (Drive's file access is shared by every app of the Google project). The real app never has
  the marker (a test pins it).
- D16 His one-click key step (only for "Preview key: private"): the planning chat writes
  D:\Brain\tools\keys\make-preview-key.ps1 = Appendix F exactly and gives him one Run line. It makes a new key with
  Git's openssl in a temp folder, sends the key file (base64) and its random password straight into the two GitHub
  secrets through the key box's push_github_secret.py, prints only the two public fingerprints, and deletes the temp
  folder. A lost key only means the preview must be uninstalled and installed again.
- D17 Known limits (in the guide): sign-in is Google only (phone-number sign-in is off, as in the store app); MettleUp
  Plus buying does not work (no Google Play); a preview crash report carries the live version number; an older link
  after a newer one does not install (uninstall first); the cloud copy is shared by account, so use an account nobody trains with in the real app (owner, 17 Dec 2026: the phone owner's own account is fine; "Start as a new member" (F395) resets it).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| app/build.gradle | release-apk.yml (real APK + AAB + watch), qa-device.yml (qa.apk), store-shots.yml, test-lab.yml | still works: the real release build | previewApp.test.ts (no suffix without the switch) + the land/ CI run green |
| app/build.gradle | mettleupRebrand.test.ts, watchInstall.test.ts (pin applicationId) | still works: the app id tests | those two tests green in CI |
| main AndroidManifest and main icons (not edited) | Android backup and icon of the real app (L01-backup-rules.test.ts) | still works: real app backup and icon | L01 test green; previewApp.test.ts (main files unchanged) |
| google-services.json (both copies) | real app push (FCM) and Google sign-in | still works: real app push and sign-in | previewApp.test.ts (real entry unchanged) |
| updateStore.ts (update card) | every GitHub-copy member's "A new version is ready" card | still works: real members' update card | previewBuild.test.ts (the marker is false without extra.preview; app.json has no marker) + existing update tests green |
| drive.ts (backup folder) | every member's Google Drive backup and restore | still works: real Drive backups | previewBuild.test.ts + driveBackup.test.ts and driveUpload.test.ts green |
| GitHub releases list | app update check, release_checks.py, release_notes_check.py, HQ release list | still works: real members' update prompt; still works: release checks; still works: HQ release list | appUpdate tests (latest only), test_release_checks, test_release_notes_check, HQ page read after first run |
| ci.yml on preview/ branches | land.yml wakes on every CI end (sweeps land/ only) | still works: the land robot ignores preview/ | land.yml's trigger and sweep read land/ only; land/ head is never a preview/ commit (D13) |
| Wear app | pairs only with com.mettleup.app | still works: watch pairing of the real app | no wear file changed |

## Who sees what

| Role / state | Sees | Can do |
|---|---|---|
| Owner (his test phones) | A link per change in chat; the app "MettleUp Preview" with a blue icon | Install, update, test, reply "looks good" or the problem |
| Owner (away) | The same link on the Release approval tab next morning | Test before the release |
| Tester in the preview (a test account) | The real app's screens; no update card; Plus cannot be bought | Sign in with Google, join Crispy Curves, verify with WhatsApp, train |
| Member (Play or GitHub copy) | Nothing new; never offered the preview | As today |
| Gym owner / staff / HQ | A preview tester who joins Crispy Curves looks like any member; HQ release list shows one "preview" row | As today |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Build chat pushes preview/<id> | Owner | Chat message: link + what to try | Chat reply | link within 25 min of the push |
| Preview build fails | Owner and build chat | Red preview run; old file stays | Build chat says "the preview build failed, fixing it" | the same turn |
| Owner says "looks good" | Build chat, robot | tasks.md line in a new commit; land/<id> pushed | Chat | robot picks it up within 30 min (its sweep) |
| Tester joins Crispy Curves in the preview | Crispy Curves owner (him) | Join request / alerts as today | Panel bell / WhatsApp as today | as today |

## Sources of truth and refresh

The APK on the pre-release is the truth for "what he tests"; the job summary names branch, commit and build. The phone
updates only when he taps the link again (no auto-update for the preview).

## Android and iPhone

Android only. iPhone has no preview build (TestFlight needs his Apple keys); iPhone changes keep today's path. This is a
test tool, not a member journey, so no PARITY.yaml line is needed. The two app changes (D15) do nothing on iPhone (the
marker is never set there).

## Appendix A: .github/workflows/preview.yml (exact text)

```yaml
name: MettleUp Preview (test app for the owner's test phones)

# F408 (owner, 17 Dec 2026: "Give me the actual apps quicker so I can find the real user experience flaws. And before
# the actual cloud run starts, we fix those first."). A push to preview/<change id> builds a separate test app,
# "MettleUp Preview" (com.mettleup.app.preview), re-signed with the owner's private PREVIEW key (secrets
# PREVIEW_KEYSTORE_B64 and PREVIEW_KEY_PASSWORD; never the release key or any release secret), and puts it on the
# GitHub pre-release "preview" as mettleup-preview-<change id>.apk. The land robot never sees preview/ branches; a
# change goes to land/ only with a NEW head commit after the owner's "looks good". Design:
# openspec/changes/preview-phone-builds.

on:
  push:
    branches: ['preview/**']
  workflow_dispatch:
    inputs:
      name:
        description: 'File name part, e.g. main (gives mettleup-preview-main.apk)'
        required: true
        default: 'main'

permissions:
  contents: write

concurrency:
  group: preview-${{ github.ref }}-${{ inputs.name || 'push' }}
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 45
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Self-tests (preview helpers)
        run: python3 -m unittest discover -s scripts/ci -p 'test_preview_build.py'

      - name: Work out the names
        id: names
        env:
          REF_NAME: ${{ github.ref_name }}
          INPUT_NAME: ${{ inputs.name }}
          RUN: ${{ github.run_number }}
        run: |
          set -euo pipefail
          WHO="${INPUT_NAME:-$REF_NAME}"
          VERSION="$(python3 -c 'import json; print(json.load(open("apps/mobile/app.json"))["expo"]["version"])')"
          ASSET="$(python3 scripts/ci/preview_build.py name "$WHO")"
          CODE="$(python3 scripts/ci/preview_build.py code "$RUN")"
          VNAME="$(python3 scripts/ci/preview_build.py vname "$VERSION" "$RUN")"
          { echo "asset=$ASSET"; echo "code=$CODE"; echo "vname=$VNAME"; } >> "$GITHUB_OUTPUT"

      - name: Set up Node
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
          cache: gradle

      - name: Install JS dependencies
        run: npm ci

      - name: Exercise pictures (RepDB, fetched at build time)
        uses: ./.github/actions/exercise-pictures

      - name: Mark this build as the preview (app.json in this runner only; never committed)
        run: python3 scripts/ci/preview_build.py mark apps/mobile/app.json

      - name: Build the MettleUp Preview APK
        working-directory: apps/mobile/android
        env:
          VNAME: ${{ steps.names.outputs.vname }}
          CODE: ${{ steps.names.outputs.code }}
        run: |
          chmod +x gradlew
          ./gradlew assembleRelease -PmettleupPreview=true -PappVersionName="$VNAME" -PappVersionCode="$CODE" \
            --no-daemon --stacktrace

      - name: Sign with the preview key
        env:
          PREVIEW_KEYSTORE_B64: ${{ secrets.PREVIEW_KEYSTORE_B64 }}
          PREVIEW_KEY_PASSWORD: ${{ secrets.PREVIEW_KEY_PASSWORD }}
        run: |
          set -euo pipefail
          if [ -z "${PREVIEW_KEYSTORE_B64:-}" ] || [ -z "${PREVIEW_KEY_PASSWORD:-}" ]; then
            echo "::error::The preview key is not in GitHub yet (the owner's one-click step, design D16)."
            exit 1
          fi
          APK=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
          BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
          printf '%s' "$PREVIEW_KEYSTORE_B64" | base64 -d > "$RUNNER_TEMP/preview.p12"
          "$BT/apksigner" sign --ks "$RUNNER_TEMP/preview.p12" --ks-type PKCS12 --ks-key-alias preview \
            --ks-pass env:PREVIEW_KEY_PASSWORD --key-pass env:PREVIEW_KEY_PASSWORD \
            --out "$RUNNER_TEMP/signed.apk" "$APK"
          rm -f "$RUNNER_TEMP/preview.p12"
          mv "$RUNNER_TEMP/signed.apk" "$APK"

      - name: Check it is the preview app, signed with the preview key
        env:
          ASSET: ${{ steps.names.outputs.asset }}
        run: |
          set -euo pipefail
          APK=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
          BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
          "$BT/aapt2" dump badging "$APK" > "$RUNNER_TEMP/badging.txt"
          "$BT/apksigner" verify --print-certs "$APK" > "$RUNNER_TEMP/certs.txt"
          unzip -p "$APK" assets/app.config > "$RUNNER_TEMP/app-config.json"
          python3 scripts/ci/preview_build.py badging "$RUNNER_TEMP/badging.txt"
          python3 scripts/ci/preview_build.py cert "$RUNNER_TEMP/certs.txt"
          python3 scripts/ci/preview_build.py config "$RUNNER_TEMP/app-config.json"
          cp "$APK" "$RUNNER_TEMP/$ASSET"

      - name: Put it on the "preview" pre-release
        env:
          GH_TOKEN: ${{ github.token }}
          ASSET: ${{ steps.names.outputs.asset }}
          VNAME: ${{ steps.names.outputs.vname }}
        run: |
          set -euo pipefail
          if ! gh release view preview --repo "$GITHUB_REPOSITORY" > /dev/null 2>&1; then
            gh release create preview --repo "$GITHUB_REPOSITORY" --prerelease --latest=false --target "$GITHUB_SHA" \
              --title "MettleUp Preview (test builds, not for members)" \
              --notes "Test builds of the MettleUp Android app for the owner's test phones. Not a release. One file per change: mettleup-preview-<change>.apk." \
              || gh release view preview --repo "$GITHUB_REPOSITORY" > /dev/null
          fi
          gh release upload preview "$RUNNER_TEMP/$ASSET" --repo "$GITHUB_REPOSITORY" --clobber
          gh api "repos/$GITHUB_REPOSITORY/releases/tags/preview" > "$RUNNER_TEMP/rel.json"
          for id in $(python3 scripts/ci/preview_build.py stale "$RUNNER_TEMP/rel.json"); do
            gh api -X DELETE "repos/$GITHUB_REPOSITORY/releases/assets/$id"
          done
          LINK="$(python3 scripts/ci/preview_build.py link "$GITHUB_REPOSITORY" "$ASSET")"
          echo "PREVIEW LINK: $LINK"
          {
            echo "## MettleUp Preview"
            echo ""
            echo "Download on the test phone: $LINK"
            echo ""
            echo "Branch $GITHUB_REF_NAME, commit $GITHUB_SHA, build $VNAME."
          } >> "$GITHUB_STEP_SUMMARY"
```

For "Preview key: test key": delete the whole step "Sign with the preview key" (from its `- name:` line to the line
`mv "$RUNNER_TEMP/signed.apk" "$APK"`), change the header comment's words "re-signed with the owner's private PREVIEW
key (secrets PREVIEW_KEYSTORE_B64 and PREVIEW_KEY_PASSWORD; never the release key or any release secret)" to "signed
with the public debug key the release build already uses (this workflow reads no secret)", and the step name "Check it
is the preview app, signed with the preview key" stays.

## Appendix B: scripts/ci/preview_build.py (exact text)

```python
"""F408: helpers for .github/workflows/preview.yml, the "MettleUp Preview" test app. Standard library only.

  name <branch or name>     -> mettleup-preview-<slug>.apk   (preview/onb-fix -> mettleup-preview-onb-fix.apk)
  code <run number>         -> 100000000 + run number         (always rises, so a newer build installs over an older one)
  vname <version> <run>     -> <version>-preview.<run>        (Android App info only; the app's own version is app.json)
  mark <app.json>           sets expo.extra.preview = true    (in the runner only; never committed)
  badging <aapt2 output>    exit 1 unless package com.mettleup.app.preview and label "MettleUp Preview"
  cert <apksigner output>   exit 1 unless every signer is the preview key PREVIEW_SHA256 (never the release key)
  config <app.config json>  exit 1 unless the bundled app config holds extra.preview = true
  stale <release json>      ids of files on the pre-release not updated for 60 days, one per line
  link <repo> <file>        the public download link
"""
import datetime
import json
import re
import sys

BASE_CODE = 100_000_000
PACKAGE = "com.mettleup.app.preview"
LABEL = "MettleUp Preview"
DEBUG_SHA256 = "fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c"
# The certificate every preview APK must carry: design D4 (lower-case hex, no colons). "Preview key: test key" ->
# the same value as DEBUG_SHA256.
PREVIEW_SHA256 = "05e8882b5bfddf32352ef64eab0be4c23d62709dc875a37a3af3f8c36671cb6a"
STALE_DAYS = 60


def asset_name(ref_name):
    name = ref_name[len("preview/"):] if ref_name.startswith("preview/") else ref_name
    slug = re.sub(r"[^a-z0-9-]+", "-", name.lower()).strip("-")[:40].strip("-")
    if not slug:
        raise ValueError(f"no usable name in {ref_name!r}")
    return f"mettleup-preview-{slug}.apk"


def version_code(run_number):
    n = int(run_number)
    if n < 1:
        raise ValueError(f"run number must be 1 or more, got {run_number!r}")
    return BASE_CODE + n


def version_name(version, run_number):
    if not re.fullmatch(r"\d+\.\d+\.\d+", version or ""):
        raise ValueError(f"app.json version must look like 1.2.3, got {version!r}")
    return f"{version}-preview.{version_code(run_number) - BASE_CODE}"


def mark(app_json_text):
    data = json.loads(app_json_text)
    data["expo"].setdefault("extra", {})["preview"] = True
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def badging_errors(text):
    errors = []
    m = re.search(r"^package: name='([^']+)'", text, re.M)
    if not m or m.group(1) != PACKAGE:
        errors.append(f"package is {m.group(1) if m else 'missing'}, expected {PACKAGE}")
    m = re.search(r"^application-label:'([^']*)'", text, re.M)
    if not m or m.group(1) != LABEL:
        errors.append(f"label is {m.group(1) if m else 'missing'}, expected {LABEL}")
    return errors


def cert_errors(text):
    found = [h.lower() for h in re.findall(r"certificate SHA-256 digest: ([0-9a-fA-F]{64})", text)]
    if not found:
        return ["no SHA-256 certificate digest in the apksigner output"]
    wrong = [h for h in found if h != PREVIEW_SHA256]
    return [f"signed with {h}, expected the preview key {PREVIEW_SHA256}" for h in wrong]


def config_errors(config):
    cfg = config.get("expo", config) if isinstance(config, dict) else {}
    extra = cfg.get("extra") if isinstance(cfg, dict) else None
    if not isinstance(extra, dict) or extra.get("preview") is not True:
        return ["the bundled app config has no extra.preview = true (the mark step did not reach the build)"]
    return []


def stale_ids(release, now):
    out = []
    for a in release.get("assets", []):
        when = datetime.datetime.fromisoformat(str(a.get("updated_at", "")).replace("Z", "+00:00"))
        if (now - when).days >= STALE_DAYS:
            out.append(a["id"])
    return out


def link(repo, asset):
    return f"https://github.com/{repo}/releases/download/preview/{asset}"


def main(argv):
    cmd, args = argv[1], argv[2:]
    if cmd == "name":
        print(asset_name(args[0]))
    elif cmd == "code":
        print(version_code(args[0]))
    elif cmd == "vname":
        print(version_name(args[0], args[1]))
    elif cmd == "mark":
        with open(args[0], encoding="utf-8") as f:
            text = mark(f.read())
        with open(args[0], "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        print("MettleUp Preview: app.json marked (this runner only)")
    elif cmd in ("badging", "cert", "config"):
        with open(args[0], encoding="utf-8") as f:
            text = f.read()
        if cmd == "badging":
            errors = badging_errors(text)
        elif cmd == "cert":
            errors = cert_errors(text)
        else:
            errors = config_errors(json.loads(text))
        for e in errors:
            print(f"::error::MettleUp Preview check: {e}")
        if errors:
            return 1
        print(f"MettleUp Preview check ({cmd}): ok")
    elif cmd == "stale":
        with open(args[0], encoding="utf-8") as f:
            release = json.load(f)
        for i in stale_ids(release, datetime.datetime.now(datetime.timezone.utc)):
            print(i)
    elif cmd == "link":
        print(link(args[0], args[1]))
    else:
        print(f"unknown command {cmd}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
```

## Appendix C: scripts/ci/test_preview_build.py (exact text; 12 tests)

```python
"""F408: tests for preview_build.py (standard library only; run by preview.yml's first step)."""
import datetime
import json
import unittest

import preview_build as pb

GOOD_BADGING = "package: name='com.mettleup.app.preview' versionCode='100000012' versionName='0.85.0-preview.12'\napplication-label:'MettleUp Preview'\n"


def cert_lines(sha):
    return "Signer #1 certificate DN: CN=MettleUp Preview\nSigner #1 certificate SHA-256 digest: " + sha + "\n"


class PreviewBuildTest(unittest.TestCase):
    def test_names_come_from_the_branch(self):
        self.assertEqual(pb.asset_name("preview/onb-fix"), "mettleup-preview-onb-fix.apk")
        self.assertEqual(pb.asset_name("main"), "mettleup-preview-main.apk")
        self.assertEqual(pb.asset_name("preview/R-1080 Join_Screen"), "mettleup-preview-r-1080-join-screen.apk")
        self.assertEqual(len(pb.asset_name("preview/" + "a" * 90)), len("mettleup-preview-.apk") + 40)

    def test_an_empty_name_is_refused(self):
        with self.assertRaises(ValueError):
            pb.asset_name("preview/___")

    def test_version_code_always_rises(self):
        self.assertEqual(pb.version_code("12"), 100000012)
        self.assertGreater(pb.version_code(13), pb.version_code(12))
        with self.assertRaises(ValueError):
            pb.version_code(0)

    def test_version_name(self):
        self.assertEqual(pb.version_name("0.85.0", "12"), "0.85.0-preview.12")
        with self.assertRaises(ValueError):
            pb.version_name("0.85", "12")

    def test_mark_sets_only_the_preview_flag(self):
        before = {"expo": {"name": "MettleUp", "version": "0.85.0", "extra": {"distribution": "github"}}}
        after = json.loads(pb.mark(json.dumps(before)))
        self.assertIs(after["expo"]["extra"]["preview"], True)
        self.assertEqual(after["expo"]["extra"]["distribution"], "github")
        self.assertEqual(after["expo"]["version"], "0.85.0")
        no_extra = json.loads(pb.mark(json.dumps({"expo": {"name": "MettleUp"}})))
        self.assertIs(no_extra["expo"]["extra"]["preview"], True)

    def test_badging_passes_only_for_the_preview_app(self):
        self.assertEqual(pb.badging_errors(GOOD_BADGING), [])
        real = GOOD_BADGING.replace("com.mettleup.app.preview", "com.mettleup.app").replace("MettleUp Preview", "MettleUp")
        self.assertEqual(len(pb.badging_errors(real)), 2)

    def test_the_preview_key_is_set(self):
        self.assertRegex(pb.PREVIEW_SHA256, r"^[0-9a-f]{64}$")

    def test_only_the_preview_key_passes(self):
        self.assertEqual(pb.cert_errors(cert_lines(pb.PREVIEW_SHA256)), [])
        self.assertEqual(len(pb.cert_errors(cert_lines("ab" * 32))), 1)
        self.assertEqual(len(pb.cert_errors("nothing")), 1)
        if pb.PREVIEW_SHA256 != pb.DEBUG_SHA256:
            self.assertEqual(len(pb.cert_errors(cert_lines(pb.DEBUG_SHA256))), 1)

    def test_the_bundled_config_must_say_preview(self):
        self.assertEqual(pb.config_errors({"name": "MettleUp", "extra": {"preview": True}}), [])
        self.assertEqual(pb.config_errors({"expo": {"extra": {"preview": True}}}), [])
        self.assertEqual(len(pb.config_errors({"name": "MettleUp", "extra": {}})), 1)
        self.assertEqual(len(pb.config_errors({"name": "MettleUp"})), 1)

    def test_old_files_go_after_60_days(self):
        now = datetime.datetime(2026, 12, 31, tzinfo=datetime.timezone.utc)
        rel = {"assets": [{"id": 1, "updated_at": "2026-10-31T10:00:00Z"}, {"id": 2, "updated_at": "2026-12-16T10:00:00Z"}]}
        self.assertEqual(pb.stale_ids(rel, now), [1])

    def test_link(self):
        self.assertEqual(pb.link("aucksy/ForgeAI", "mettleup-preview-main.apk"),
                         "https://github.com/aucksy/ForgeAI/releases/download/preview/mettleup-preview-main.apk")

    def test_unknown_command(self):
        self.assertEqual(pb.main(["preview_build.py", "nope"]), 2)


if __name__ == "__main__":
    unittest.main()
```

## Appendix D: Android files (exact text)

build.gradle edit 1: after the line `def jscFlavor = 'io.github.react-native-community:jsc-android:2026004.+'` insert:

```groovy

/**
 * F408 (17 Dec 2026): -PmettleupPreview=true builds "MettleUp Preview" (com.mettleup.app.preview), the owner's test app
 * for his test phones (.github/workflows/preview.yml only). Same code; its own id, name, blue icon and no Android
 * backup; preview.yml re-signs it with the preview key. Without the property nothing here changes.
 */
def mettleupPreview = (findProperty('mettleupPreview') ?: 'false').toBoolean()
```

build.gradle edit 2: replace the two lines

```groovy
            signingConfig signingConfigs.debug
            def enableShrinkResources = findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'false'
```

with

```groovy
            signingConfig signingConfigs.debug
            if (mettleupPreview) {
                applicationIdSuffix '.preview'
            }
            def enableShrinkResources = findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'false'
```

build.gradle edit 3: replace the line `    packagingOptions {` with

```groovy
    if (mettleupPreview) {
        sourceSets.release.res.srcDir 'src/preview/res'
        sourceSets.release.manifest.srcFile 'src/preview/AndroidManifest.xml'
    }
    packagingOptions {
```

New file apps/mobile/android/app/src/preview/AndroidManifest.xml:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <!-- F408: the MettleUp Preview test app never restores old test data, so a reinstall or a cleared app is a fresh phone. -->
  <application android:allowBackup="false" tools:replace="android:allowBackup"/>
</manifest>
```

New file apps/mobile/android/app/src/preview/res/values/strings.xml:

```xml
<resources>
  <string name="app_name">MettleUp Preview</string>
</resources>
```

New file apps/mobile/android/app/src/preview/res/values/colors.xml:

```xml
<resources>
  <!-- F408: the MettleUp Preview icon background (blue), so it never looks like the real app. -->
  <color name="mettleup_preview_icon_background">#1D4ED8</color>
</resources>
```

New files apps/mobile/android/app/src/preview/res/mipmap-anydpi-v26/ic_launcher.xml and
apps/mobile/android/app/src/preview/res/mipmap-anydpi-v26/ic_launcher_round.xml (the same text in both):

```xml
<?xml version="1.0" encoding="utf-8"?>
<!-- F408: MettleUp Preview icon: the same logo on a blue background, with no monochrome layer, so themed icons
     (Android 13+) also show it in colour and it never looks like the real app. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/mettleup_preview_icon_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
```

## Appendix E: app code (exact edits; app area apps/mobile)

1. `apps/mobile/src/lib/installSource.ts`: add at the end of the file:

```ts

/**
 * F408: true in the "MettleUp Preview" test app (com.mettleup.app.preview) only. .github/workflows/preview.yml writes
 * app.json `extra.preview: true` in its runner (never committed), so the real app never has it. PURE.
 */
export function isPreviewBuild(extra: unknown): boolean {
  return typeof extra === 'object' && extra !== null && (extra as { preview?: unknown }).preview === true;
}
```

2. `apps/mobile/src/lib/updateStore.ts`:
   - replace `import { offersGithubUpdate, readInstaller } from '@/lib/installSource';` with
     `import { isPreviewBuild, offersGithubUpdate, readInstaller } from '@/lib/installSource';`
   - replace the lines
     ```ts
        } else {
          const u = await findLatest(current, now);
     ```
     with
     ```ts
        } else if (!isPreviewBuild(Constants.expoConfig?.extra)) {
          // F408: the MettleUp Preview test app never offers the real app as an update (another app id: it would
          // install a second app). With no update found the card stays off below.
          const u = await findLatest(current, now);
     ```

3. `apps/mobile/src/cloud/drive.ts`:
   - add `import { isPreviewBuild } from '@/lib/installSource';` after the line `import { onIphone } from '@/lib/onIphone';`
   - after the line `const OLD_FOLDER_NAME = 'ForgeAI';` add:
     ```ts
     /** F408: the MettleUp Preview test app keeps its backups in its own folder, never in the real app's. */
     const PREVIEW_FOLDER_NAME = 'MettleUp Preview';
     function inPreview(): boolean {
       try {
         return isPreviewBuild(Constants.expoConfig?.extra);
       } catch {
         return false;
       }
     }
     ```
   - replace `body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),` with
     `body: JSON.stringify({ name: inPreview() ? PREVIEW_FOLDER_NAME : FOLDER_NAME, mimeType: FOLDER_MIME }),`
   - in findFolderId replace the line
     `` `(name = '${FOLDER_NAME}' or name = '${OLD_FOLDER_NAME}') and mimeType = '${FOLDER_MIME}' and trashed = false`, ``
     with
     ```ts
        inPreview()
          ? `name = '${PREVIEW_FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`
          : `(name = '${FOLDER_NAME}' or name = '${OLD_FOLDER_NAME}') and mimeType = '${FOLDER_MIME}' and trashed = false`,
     ```

4. New test `apps/mobile/test/lib/previewBuild.test.ts` (vitest; read files with node:fs like
   test/cloud/mettleupRebrand.test.ts): isPreviewBuild is true only for `{ preview: true }` (false for undefined,
   null, {}, { preview: 'true' }, { preview: 1 }); apps/mobile/app.json's expo.extra has no `preview` key; updateStore.ts
   holds `} else if (!isPreviewBuild(Constants.expoConfig?.extra)) {`; drive.ts holds
   `const PREVIEW_FOLDER_NAME = 'MettleUp Preview';` and `inPreview() ? PREVIEW_FOLDER_NAME : FOLDER_NAME`.

## Appendix F: D:\Brain\tools\keys\make-preview-key.ps1 (DONE 17 Dec 2026; the live script there is the truth: it also has -DryRun, $ErrorActionPreference Continue and 3 tries per secret)

```powershell
# F408 (17 Dec 2026): makes the private key that signs the "MettleUp Preview" test app, and stores it straight into
# GitHub secrets PREVIEW_KEYSTORE_B64 and PREVIEW_KEY_PASSWORD of aucksy/ForgeAI. The key and its password are never
# shown or saved anywhere else; the temp folder is deleted. Prints only the two PUBLIC fingerprints (for Firebase).
# Not the release key. Run once. Running it again replaces the preview key (then uninstall the preview app once).
$ErrorActionPreference = 'Stop'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$OpenSsl = @('C:\Program Files\Git\usr\bin\openssl.exe', 'C:\Program Files\Git\mingw64\bin\openssl.exe') |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $OpenSsl) { throw 'openssl not found (Git for Windows has it)' }
$Python = (Get-Command python -ErrorAction Stop).Source
$Tmp = Join-Path $env:TEMP ('mettleup-preview-key-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
  $bytes = New-Object byte[] 24
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $pw = [Convert]::ToBase64String($bytes) -replace '[+/=]', 'x'
  $env:MU_PREVIEW_PW = $pw
  & $OpenSsl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes -subj '/CN=MettleUp Preview/O=MettleUp' `
    -keyout (Join-Path $Tmp 'key.pem') -out (Join-Path $Tmp 'cert.pem') 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'openssl could not make the key' }
  & $OpenSsl pkcs12 -export -inkey (Join-Path $Tmp 'key.pem') -in (Join-Path $Tmp 'cert.pem') -name preview `
    -keypbe AES-256-CBC -certpbe AES-256-CBC -macalg sha256 -passout env:MU_PREVIEW_PW -out (Join-Path $Tmp 'preview.p12')
  if ($LASTEXITCODE -ne 0) { throw 'openssl could not pack the key' }
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $Tmp 'preview.p12')))
  foreach ($pair in @(@('PREVIEW_KEYSTORE_B64', $b64), @('PREVIEW_KEY_PASSWORD', $pw))) {
    # The value goes on stdin with no added newline (push_github_secret.py stores stdin exactly).
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $Python; $psi.WorkingDirectory = $Here
    $psi.Arguments = '"' + (Join-Path $Here 'push_github_secret.py') + '" aucksy/ForgeAI ' + $pair[0]
    $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
    $psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
    $p = [System.Diagnostics.Process]::Start($psi)
    $p.StandardInput.Write($pair[1]); $p.StandardInput.Close()
    $null = $p.StandardOutput.ReadToEnd(); $null = $p.StandardError.ReadToEnd(); $p.WaitForExit()
    if ($p.ExitCode -ne 0) { throw ('GitHub secret ' + $pair[0] + ' failed') }
    Write-Host ('GitHub secret ' + $pair[0] + ': OK')
  }
  Write-Host 'Public fingerprints of the preview key (safe to share; give these to Claude):'
  & $OpenSsl x509 -in (Join-Path $Tmp 'cert.pem') -noout -fingerprint -sha1
  & $OpenSsl x509 -in (Join-Path $Tmp 'cert.pem') -noout -fingerprint -sha256
} finally {
  Remove-Item Env:\MU_PREVIEW_PW -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}
```
