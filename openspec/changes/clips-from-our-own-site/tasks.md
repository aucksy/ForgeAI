# Tasks (F598, R-1295: exercise clips from our own site)

Build at medium effort. No decision is open. Order: 1, then 2; 3 needs 2.1; the site is live (1.6) before part 4.

## 1. The clips site (deploy/clips, scripts)
- [x] 1.1 `deploy/clips/list-1.json` (`v`, `rev`, `clips`) with every film in `D:/Brain/Projects/mettleup-exercise-clips/READY` on that day (23 files on 25 Dec 2026; T-bar row comes from `lab/tbar-machine`), `lateral_raise` as number 7. Proof: 1.4.
- [x] 1.2 `scripts/clips_site.py`: `add <file.mp4> <key> <n>` (checks the film as in design decision 14, and that its four corners are white in every frame, makes `<key>.v<n>.still.webp` from the first frame with ffmpeg, writes the row, `rev` + 1), `upload` (both files to the release `exercise-films`), `build` (decision 2, writes `_headers`), `app` (writes `apps/mobile/src/tracker/clips/clipList.generated.ts`), `verify` (the folder is exactly the site of this commit; each deploy runs it), `check` (the two lists agree). `add` and `upload`: laptop. `build`: Actions.
- [x] 1.3 `deploy/clips/wrangler.jsonc`: decision 1, plus `compatibility_date` and `preview_urls: false`; `.gitignore` gets `deploy/clips/public/`; `deploy/clips/README.md` in 10 lines (who, from where, way back).
- [x] 1.4 Tests `scripts/ci/test_clips_site.py`: a wrong sha, a missing file, a key that is not in the exercise library, a number that goes down, a `rev` that does not go up, a film over 1 MB, with sound, or not H.264 yuv420p: each is refused; an older number of a listed key is in the build.
- [x] 1.5 Workflow `.github/workflows/clips-site.yml` (by hand): runs `build`, keeps the folder as an artifact. `.github/workflows/ci.yml` runs the test of 1.4 in its card check step.
- [ ] 1.7 (27 Dec 2026, before 1.6) `scripts/clips_site.py`: `add` and `build` refuse a film that has no row `OK` with the same sha-256 in `deploy/clips/reviewed.json` (`key`, `n`, `sha256`, `verdict`, `date`). The rows come from the independent movement review (`D:/Brain/Projects/mettleup-exercise-clips/REVIEW-2026-12-27`). The films that are on the list now go through it again; one that does not pass goes off the list. Tests in 1.4: no row, `FIX`, other sha: each is refused.
- [ ] 1.6 The site goes live with his yes for that step (Websites). Proof, dated in `verify.md`: a read of `list-1.json` and one film from outside with their headers, the headers of a wrong `.mp4` address (404: does it carry the one-year rule?), and the panel's call count before and after (it does not move).

## 2. The app: list and folder (apps/mobile/src/tracker/clips)
- [ ] 2.1 `clipManifest.ts`: `clipFor(key)` reads the one current list; new names; `CLIP_BASE_URL = 'https://clips.mettleup.fit/'`; the two old keys go out. `useClipList()` for `ExerciseClip.tsx`, `ExercisePictures.tsx`, `ExerciseDemoSheet.tsx`; `catalog/pictureChoice.ts` asks the same `clipFor`. Tests first, in the same commit: `exerciseClips.test.ts` (lines 16-20: `list-1.json` takes the place of `QUEUE.md`; line 202: expo-video is allowed now), `exercisePictures.test.ts` (line 15).
- [ ] 2.2 New `clipList.ts`: `pickList(own, kept, site)` (PURE, rules in the design), `listIsOld(at, now)` (24 hours), kept as `_list.json`. Tests: valid, broken, other `v`, one bad row, under half, unknown key, taken away, newer number, app list with a higher `rev`, clock set back.
- [ ] 2.3 `clipCache.ts`: `R947_PHONE_CLIPS = true` with the card move of decision 13; names; size check before `.part` gets its name; old film stays until the new film is complete, and plays until then; `dropGone(list)`; each download asks past the phone's web cache (`?t=<time in ms>`, design decision 3); error = remove and one more try. Update `r947PhoneOff.test.ts`, `clipCacheCap.test.ts`, `clipIphoneAndRoutine.test.ts` in the same commit. New tests: two tries for one film ask two different addresses that both end in `?t=` and a time, and the file name on the phone has no `?t=`; newer number, taken away, folder full, damaged file, iPhone folder is not in the backup.
- [ ] 2.4 `onboarding/eraseList.ts`: `_opened.json` goes on both platforms, the iPhone caches folder stands in the same row. Test: after the erase the file is gone and a clip is still there.

## 3. The app: the film
- [ ] 3.1 `components/ExerciseClip.tsx`: still picture under the film, expo-video with decision 5, `onFirstFrameRender`, `status === 'error'`, `paused`, the drawings after 2 seconds with no still picture. `testID="exercise-clip"` stays; the film gets `testID="exercise-clip-film"`. `src/app/exercise/[id].tsx` gives `paused={demo}`.
- [ ] 3.2 `ExerciseDemoSheet.tsx` `LoopingVideo` (the member's own video): the same sound and screen settings (a real fault on the iPhone: its film stops the music). Test: `exerciseClips.test.ts` reads that both players use the same settings object.
- [ ] 3.3 `services/workoutSounds.ts`: decision 12. Test: the mode is set again before the second sound.
- [ ] 3.4 Each other use of `useVideoPlayer` under `apps/mobile/src` gets the settings of 3.2 (on 25 Dec 2026 there is only `LoopingVideo` in `ExerciseDemoSheet.tsx`). Test: `exerciseClips.test.ts` fails when a file outside these two calls `useVideoPlayer`.

## 4. Tests on phones (the site is live)
- [ ] 4.1 Android `apps/mobile/qa/gate-clip.yaml`: Lateral Raise and Deadlift with a clip (still picture, film, flight mode, "Remove animations"), one exercise outside the list as "no clip" (today's lines 71-92 and 104-117 use Incline Dumbbell Press and Dumbbell Front Raise: change them).
- [ ] 4.2 iPhone: new flow `apps/mobile/qa/ios-r1295-clips.yaml` with the same steps as 4.1, called in the workout group of `.github/workflows/ios.yml`; its pictures are read.
- [ ] 4.3 Sound, in the flows of 4.1 and 4.2: Android `dumpsys media.audio_focus` (called in `.github/workflows/qa-device.yml`) before and during a clip shows the same owner. iPhone: a clip plays, then the rest ends: the test of 3.3 plus the log line of the sound mode. His silent iPhone is one point of the "what to try" list.
- [ ] 4.4 Speed: tap to still picture and to film on a 4G profile, 5 clips, in `verify.md`. More than 3 seconds: say it to MAIN (then loading ahead becomes its own change).
- [ ] 4.5 Neighbours, one picture each, from `apps/mobile/qa/gate-clip.yaml` and the row in `verify.md`: own photo, exercise without a clip, how-to sheet in a workout with the rest that ends, sheet over the page (one film), an old app version still finds its two clips on GitHub.

## 5. Papers
- [ ] 5.1 `docs/legal/data-flows.json` (row `exercise-clips-download`: Cloudflare, host `clips.mettleup.fit`, and its `switch` field as in decision 11), `privacy.body.html` in English and Hindi, date and fingerprint. Words through the member-words skill.
- [ ] 5.2 The What's new line of the release that carries it (in `apps/mobile/src/lib/whatsNew.ts`); the help article `exercises-and-your-own` in `deploy/panel/helpArticles.js` says that "How to" shows a clip. Proof: the words test of the help articles and one picture of the What's new page.
- [ ] 5.3 `docs/system-map/LIVE-STATE.md`: the rows of the exercise page; `docs/system-map/findings.jsonl`: rows FN-L14-phone-tracker-engine-01, FN-L8-phone-tracker-engine-01, FN-L12-phone-tracker-services-1-01 with the commit. Proof: the system map check in CI.

## 6. Preview and proof
- [ ] 6.1 Preview build from `preview/clips` with all ready clips and a list of what to try (with "silent iPhone, clip, rest ends"). Proof: the run id of the build in `verify.md`.
- [ ] 6.2 Fresh check of each scenario (Android and iPhone), one PASS row with its picture or run id in `verify.md`, then `land/clips`.

## Open from build
1. **Solved (MAIN, 25 Dec 2026): the site has its own card, R-1296** (tasks 1.1 to 1.6). Its commits name R-1296, so the site can go live before the phone tests of R-1295, which need the live site.
2. **The app's copy of the list is not made yet.** `clips_site.py app` works, but `clipList.generated.ts` is app code, so task 2.1 runs it and commits it. Until then `check` is red and its test is skipped; after that the test runs on each push.
3. **Older numbers come from the git history of `list-1.json`** (the plan did not say from where). `build` needs the full history and refuses a cut copy. A copy that is cut before 24 Dec 2026 (the laptop's) has every list, so it counts as whole; one that is cut later is refused with the way to get the rest. A number that reached main must have its two files on the release, or `build` stops; `upload` takes the older numbers from the same history, so it finds this first.
4. **`rev` starts at 23,** because `add` ran one time for each film. Harmless: only "higher than before" counts.
5. **`add` keeps its copies in `deploy/clips/ready/`** (not in git) until `upload`. `upload` never replaces a file; other content under the same name is refused.
6. **To read from outside at 1.6:** that Cloudflare gives a film the header `immutable` and the list `max-age=3600`.
7. **Solved (MAIN, 25 Dec 2026): the films had dark corners** (the film job painted the round card on a dark page). The 23 films are white to the edge now (inside 99.9% the same, measured; darkest corner or edge point over all frames 248 of 255), the list is made again, and `add` refuses a film with a corner under 240. The film job itself is repaired by Watch in `encode.py`.
