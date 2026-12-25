# Tasks (F598, R-1295: exercise clips from our own site)

Build at medium effort. No decision is open. Order: 1, then 2; 3 needs 2.1; the site is live (1.6) before part 4.

## 1. The clips site (deploy/clips, scripts)
- [ ] 1.1 `deploy/clips/list-1.json` (`v`, `rev`, `clips`) with every film in `D:/Brain/Projects/mettleup-exercise-clips/READY` on that day (23 files on 25 Dec 2026; T-bar row comes from `lab/tbar-machine`), `lateral_raise` as number 7. Proof: 1.4.
- [ ] 1.2 `scripts/clips_site.py`: `add <file.mp4> <key> <n>` (checks the film as in design decision 14, makes `<key>.v<n>.still.webp` from the first frame with ffmpeg, writes the row, `rev` + 1), `upload` (both files to the release `exercise-films`), `build` (decision 2, writes `_headers`), `app` (writes `apps/mobile/src/tracker/clips/clipList.generated.ts`), `check` (the two lists agree). `add` and `upload`: laptop. `build`: Actions.
- [ ] 1.3 `deploy/clips/wrangler.jsonc`: decision 1, plus `compatibility_date` and `preview_urls: false`; `.gitignore` gets `deploy/clips/public/`; `deploy/clips/README.md` in 10 lines (who, from where, way back).
- [ ] 1.4 Tests `scripts/ci/test_clips_site.py`: a wrong sha, a missing file, a key that is not in the exercise library, a number that goes down, a `rev` that does not go up, a film over 1 MB, with sound, or not H.264 yuv420p: each is refused; an older number of a listed key is in the build.
- [ ] 1.5 Workflow `clips-site.yml` (by hand): runs `build`, keeps the folder as an artifact.
- [ ] 1.6 The site goes live with his yes for that step (Websites). Read `list-1.json` and one film from outside; the panel's call count does not move.

## 2. The app: list and folder (apps/mobile/src/tracker/clips)
- [ ] 2.1 `clipManifest.ts`: `clipFor(key)` reads the one current list; new names; `CLIP_BASE_URL = 'https://clips.mettleup.fit/'`; the two old keys go out. `useClipList()` for `ExerciseClip.tsx`, `ExercisePictures.tsx`, `ExerciseDemoSheet.tsx`; `catalog/pictureChoice.ts` asks the same `clipFor`. Tests first, in the same commit: `exerciseClips.test.ts` (lines 16-20: `list-1.json` takes the place of `QUEUE.md`; line 202: expo-video is allowed now), `exercisePictures.test.ts` (line 15).
- [ ] 2.2 New `clipList.ts`: `pickList(own, kept, site)` (PURE, rules in the design), `listIsOld(at, now)` (24 hours), kept as `_list.json`. Tests: valid, broken, other `v`, one bad row, under half, unknown key, taken away, newer number, app list with a higher `rev`, clock set back.
- [ ] 2.3 `clipCache.ts`: `R947_PHONE_CLIPS = true` with the card move of decision 13; names; size check before `.part` gets its name; old film stays until the new film is complete, and plays until then; `dropGone(list)`; error = remove and one more try. Update `r947PhoneOff.test.ts`, `clipCacheCap.test.ts`, `clipIphoneAndRoutine.test.ts` in the same commit. New tests: newer number, taken away, folder full, damaged file, iPhone folder is not in the backup.
- [ ] 2.4 `onboarding/eraseList.ts`: `_opened.json` goes on both platforms, the iPhone caches folder stands in the same row. Test: after the erase the file is gone and a clip is still there.

## 3. The app: the film
- [ ] 3.1 `components/ExerciseClip.tsx`: still picture under the film, expo-video with decision 5, `onFirstFrameRender`, `status === 'error'`, `paused`, the drawings after 2 seconds with no still picture. `testID="exercise-clip"` stays; the film gets `testID="exercise-clip-film"`. `src/app/exercise/[id].tsx` gives `paused={demo}`.
- [ ] 3.2 `ExerciseDemoSheet.tsx` `LoopingVideo` (the member's own video): the same sound and screen settings (a real fault on the iPhone: its film stops the music).
- [ ] 3.3 `services/workoutSounds.ts`: decision 12. Test: the mode is set again before the second sound.
- [ ] 3.4 Search each other use of `useVideoPlayer` in the app: only `LoopingVideo` on 25 Dec 2026.

## 4. Tests on phones (the site is live)
- [ ] 4.1 Android `apps/mobile/qa/gate-clip.yaml`: Lateral Raise and Deadlift with a clip (still picture, film, flight mode, "Remove animations"), one exercise outside the list as "no clip" (today's lines 71-92 and 104-117 use Incline Dumbbell Press and Dumbbell Front Raise: change them).
- [ ] 4.2 iPhone: the same in the exercise trial group.
- [ ] 4.3 Sound: Android `dumpsys media.audio_focus` before and during a clip shows the same owner. iPhone: a clip plays, then the rest ends: the test of 3.3 plus the log line of the sound mode. His silent iPhone is one point of the "what to try" list.
- [ ] 4.4 Speed: tap to still picture and to film on a 4G profile, 5 clips, in `verify.md`. More than 3 seconds: say it to MAIN (then loading ahead becomes its own change).
- [ ] 4.5 Neighbours: own photo, exercise without a clip, how-to sheet in a workout with the rest that ends, sheet over the page (one film), an old app version still finds its two clips on GitHub.

## 5. Papers
- [ ] 5.1 `docs/legal/data-flows.json` (row `exercise-clips-download`: Cloudflare, host `clips.mettleup.fit`, and its `switch` field as in decision 11), `privacy.body.html` in English and Hindi, date and fingerprint. Words through the member-words skill.
- [ ] 5.2 What's new line for the release that carries it; the help article about how to do an exercise says that a clip shows.
- [ ] 5.3 System map rows of the exercise page; audit rows FN-L14-phone-tracker-engine-01, FN-L8-phone-tracker-engine-01, FN-L12-phone-tracker-services-1-01 with the commit.

## 6. Preview and proof
- [ ] 6.1 Preview build with all ready clips and a list of what to try (with "silent iPhone, clip, rest ends").
- [ ] 6.2 Fresh check of each scenario (Android and iPhone), then land.

## Open from build
