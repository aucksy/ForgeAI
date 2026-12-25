# Tasks (F598, R-1295: exercise clips from our own site)

Build at medium effort. No decision is open. Order: 1 and 2 can run at the same time; 3 needs 2.1.

## 1. The clips site (deploy/clips, scripts)
- [ ] 1.1 `deploy/clips/list-1.json` with the 24 ready clips (keys from `D:/Brain/Projects/mettleup-exercise-clips/READY`, `lateral_raise` as number 7). Fields: `n`, `mp4` and `webp` (bytes), `sha` (first 16 of the sha256 of the mp4). Proof: test 1.4.
- [ ] 1.2 `scripts/clips_site.py`: `add <file.mp4> <key> <n>` (makes the still picture from the first frame with ffmpeg, writes the list row), `upload` (puts the files on the GitHub release `exercise-clips`), `build` (downloads into `deploy/clips/public/`, checks size and sha, writes `_headers`), `app` (writes `apps/mobile/src/tracker/clips/clipList.generated.ts`), `check` (the two lists agree). `upload` and `build` run in GitHub Actions only.
- [ ] 1.3 `deploy/clips/wrangler.jsonc` as in design decision 1; `.gitignore` gets `deploy/clips/public/`; the deploy note `deploy/clips/README.md` in 10 lines.
- [ ] 1.4 Tests `scripts/ci/test_clips_site.py`: a wrong sha, a missing file, a key that is not in the exercise library, a number that goes down, a file over 1 MB: each is refused.
- [ ] 1.5 Workflow `exercise-clips.yml`: the job that publishes also runs `build` and keeps the folder as an artifact, so the deploy needs no download on the laptop.

## 2. The app: list and folder (apps/mobile/src/tracker/clips)
- [ ] 2.1 `clipManifest.ts`: `clipFor(key, list)` with the new names and `CLIP_BASE_URL = 'https://clips.mettleup.fit/'`; the two old keys go out. Test first: `exerciseClips.test.ts` red, then green.
- [ ] 2.2 New `clipList.ts`: `pickList(own, site)` (PURE; refuses as in the design), `listIsOld(at, now)` (24 hours), read and keep in the clips folder as `_list.json`. Tests: valid, broken, other `v`, under half, unknown key, taken away, newer number, clock set back.
- [ ] 2.3 `clipCache.ts`: `R947_PHONE_CLIPS = true`; names with `.mp4` and `.webp`; `dropGone(keys)`; one-time removal of old `.webp` films and of the old iPhone folder. Update `r947PhoneOff.test.ts`, `clipCacheCap.test.ts`, `clipIphoneAndRoutine.test.ts` in the same commit.
- [ ] 2.4 New `clipAhead.ts`: the Wi-Fi rule and the order (PURE part tested), called when a workout starts and when an exercise is added.
- [ ] 2.5 `eraseList.ts`: the iPhone caches folder in the same row, same reason.

## 3. The app: the film (apps/mobile/src/tracker/components)
- [ ] 3.1 `ExerciseClip.tsx`: still picture under the film, expo-video with the settings of design decision 5, `onFirstFrameRender`, `status === 'error'`, pause when not in front. `testID="exercise-clip"` stays; the film gets `testID="exercise-clip-film"`.
- [ ] 3.2 `ExerciseDemoSheet.tsx` `LoopingVideo` (the member's own video): the same four sound and screen settings, because it has the same fault (family).
- [ ] 3.3 Look at each other use of `useVideoPlayer` in the app: only this one on 25 Dec 2026; search again.

## 4. Tests on phones
- [ ] 4.1 Android: `apps/mobile/qa/gate-clip.yaml` for a new key: still picture, then film; flight mode after that; "Remove animations" on.
- [ ] 4.2 iPhone: the same in the exercise trial group.
- [ ] 4.3 Sound: on Android `dumpsys media.audio_focus` before and during a clip shows the same owner; on iPhone the audio session mixes. Written in `verify.md` with the run.
- [ ] 4.4 Speed: time from tap to still picture and to film on a 4G profile, 5 clips, in `verify.md`.
- [ ] 4.5 Neighbours: own photo, exercise without a clip, how-to sheet in a workout with the rest that ends.

## 5. Papers
- [ ] 5.1 `docs/legal/data-flows.json` (row `exercise-clips-download`: to Cloudflare; host `clips.mettleup.fit`), `privacy.body.html` in English and Hindi, date and fingerprint. Words through the member-words skill.
- [ ] 5.2 What's new line for the release that carries it; the help article about how to do an exercise says that a clip shows.
- [ ] 5.3 System map rows of the exercise page; audit rows FN-L14-phone-tracker-engine-01, FN-L8-phone-tracker-engine-01, FN-L12-phone-tracker-services-1-01 with the commit.

## 6. Live and Preview
- [ ] 6.1 The clips site goes live with his yes for that step (Websites). Read `list-1.json` and one film from outside; the panel's call count does not move.
- [ ] 6.2 Preview build with the first 24 clips and a list of what to try.
- [ ] 6.3 Fresh check of each scenario (Android and iPhone), then land.
