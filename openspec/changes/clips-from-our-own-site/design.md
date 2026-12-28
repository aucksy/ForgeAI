# Design: exercise clips from our own site (F598, R-1295)

## Context
Today: `clipManifest.ts` holds two keys (`incline_dumbbell_press: 6`, `lateral_raise: 6`, the old red look) and the address of a GitHub release. `clipCache.ts` downloads a poster and an animated WebP, keeps them for ever, and never plays half a file. `ExerciseClip.tsx` shows them with expo-image. 24 new clips are ready as MP4, 960 px, average about 240 KB.

## Goals / Non-Goals
Goals: a still picture in under 1 second and a film in under 3 seconds on 4G; no app update for a new clip; Rs 0; no server calls. Non-goals: sound, full screen, controls, clips of the member's own exercises.

## Impact map
| Touched part | Also used by | Check |
|---|---|---|
| The clip at the top of the exercise page (`ExerciseClip`, `ExercisePictures`) | own photo or video, exercise without a clip | still works: own photo or video shows and our clip is not downloaded; exercise without a clip has the same page as today |
| The clip in the how-to sheet (`ExerciseDemoSheet`) | how-to sheet in a workout, rest timer, set sounds | still works: how-to sheet in a workout opens at once, also with no internet; rest timer and set sounds come as today while a clip plays |
| The sound mode of the iPhone (`workoutSounds.ts`) | the member's music, silent iPhone | still works: the member's music goes on at the same loudness; silent iPhone stays silent after a clip |
| The clips folder (`clipCache.ts`, `eraseList.ts`) | erase this phone, backup and restore | still works: erase this phone takes everything of the member; backup and restore never hold a clip |
| The notice and the data-flow list | privacy notice in English and Hindi | still works: privacy notice in English and Hindi agrees with the data-flow list (legal tests) |
| The address of the clips | old app version | still works: old app version loads its two clips from the old place |

## Who sees what
| State | What shows |
|---|---|
| First visit, internet | calm empty frame, then the still picture, then the film |
| Later visit, no internet | the film from the phone |
| First visit, no internet | the start and end drawings, as today; no error text |
| Slow line | the still picture stays until the film is complete; never a half film |
| "Reduce motion" on | only the still picture; the film is not downloaded |
| Any connection | a clip loads only when the member opens the exercise |
| Internet that does not answer (hotel Wi-Fi) | the drawings after 2 seconds with no still picture |
| Page and how-to sheet open together | one film plays: the one in the sheet |
| Exercise without a clip | as today |
| "Body figure" is Female | the film and the still picture of the woman; an exercise that has only the man's film shows that one |
| "Body figure" changed | the next exercise that opens (also the same one, opened again) shows the other person; with no internet and no kept film of that person: the kept film of the other person |
| Clip taken away from the list | after the next list read the page is as without a clip; the file goes |
| A newer version of a clip | the old film plays until the new one is complete; then the old file goes |
| Member's own photo or video | that one; the clip is not downloaded |

## Other side
| Act | What the other side sees | How fast |
|---|---|---|
| A member opens an exercise with a clip | nothing: nobody in a gym and nobody in HQ sees it, and no message goes out | - |
| We put a clip on the site or take it away | the member sees it when the phone reads the list again | 24 hours at the latest that the app is used |

## Sources of truth and refresh
- `deploy/clips/list-1.json` in the repo: `{"v":1,"rev":1,"clips":{"deadlift":{"n":1,"mp4":<bytes>,"still":<bytes>,"sha":"<first 16 of the mp4's sha256>","stillSha":"<the same for the still picture>"}}}`. `rev` goes up by 1 with each change. The site serves the same file.
- The app holds a copy of that list from its own build (`clipList.generated.ts`, written by `scripts/clips_site.py app`). A test fails when the two differ.
- The app asks for the site's list when an exercise page or a workout opens and the last good read is older than 24 hours. A failed read is quiet; the last good list stays. A row with no whole `n` of 1 or more, or with no positive sizes, is dropped. A list that is not valid JSON, has another `v`, or has (after that) fewer than half of the clips of the app's own list is refused. The same check runs when the kept list is read.
- Of the kept list and the app's own list, the one with the higher `rev` counts (after an app update the own list can be newer). A key that is not in our exercise library is ignored.
- One current list in memory for the whole app: `clipFor(key)` keeps its one argument and reads it. `useClipList()` draws `ExerciseClip`, `ExercisePictures` and `ExerciseDemoSheet` again when the list changes. `pictureChoice.ts` asks the same `clipFor`, so a page never shows film and drawings together, and never nothing.

## Android and iPhone
Same rules. iPhone keeps the clips in the caches folder (`clipDirFor`, already written), so they never go to iCloud. Android keeps the documents folder.

## Decisions
1. **A separate site, files only.** `deploy/clips/wrangler.jsonc`: name `mettleup-clips`, no `main`, `assets.directory` = `./public`, route `clips.mettleup.fit` as a custom domain, `workers_dev` false. With no program, no request counts. A panel deploy can never lose a clip, and a clip deploy can never break the panel.
2. **The films are not in git.** They would add 100 MB to each copy of the code. They go on a NEW GitHub release, `exercise-films` (the old release `exercise-clips` stays as it is for old app versions, and the old workflow can never overwrite a new file). `scripts/clips_site.py build` downloads into `deploy/clips/public/` each file of the list and each older number of a key that is still in the list, checks size and sha, and refuses to go on when one is missing or different. So a phone with an older list still finds its file. Only a clip that is taken away disappears. `public/` is in `.gitignore`.
3. **A name never changes its content.** `<key>.v<N>.mp4`. A change = a new number. `_headers`: `/*.mp4` and `/*.still.webp` get `Cache-Control: public, max-age=31536000, immutable`; `/list-1.json` gets `public, max-age=3600`. All get `X-Content-Type-Options: nosniff`. The rule for a film goes by the address, so the answer "not there" (404) of a film address can carry "keep for one year" too. So the app's download never takes an answer from the phone's web cache: each try adds `?t=<time in ms>` to the address (the site ignores it), and a film that comes later loads at the next try.
4. **Numbers go up for old keys.** `lateral_raise` had v6 in the old look, so its new clip is v7; `incline_dumbbell_press` leaves the app's list until its new clip is ready (v7).
5. **Film player: expo-video, already in the app.** Settings: `loop = true`, `muted = true`, `audioMixingMode = 'mixWithOthers'`, `keepScreenOnWhilePlaying = false`, `showNowPlayingNotification = false`, `staysActiveInBackground = false`; `VideoView` with `nativeControls={false}`, `allowsPictureInPicture={false}`, `contentFit="contain"`, white behind it. `audioMixingMode` is set before `play()`. The film pauses when the page is not in front (`useIsFocused`), when the sheet is closed, and on the page while the sheet is open (`paused={demo}`).
6. **The still picture stays under the film** until `onFirstFrameRender`, so there is no black or white flash.
7. **When the film cannot play** (`status === 'error'`), the still picture stays, the error is logged, the film file goes, and the phone tries one time more after 5 minutes; a second error for the same number: no more tries in this app start. No text. A file is kept only when its size is the size in the list (checked before `.part` gets its name).
8. **No loading before it is needed** in this change (owner summary, NOT in this plan). A list read: when an exercise page or a workout opens.
9. **Folder:** `R947_PHONE_CLIPS = true`. The limit is 200 MB. `dropGone` removes each file whose key and number are not in the list and not an older number that still plays; so the old look goes by itself. `_opened.json` (when a clip was opened) is the member's: "Erase this phone" deletes it on both platforms, the clips stay.
10. **Folder tools:** `clipCache.ts` keeps the `.part` file, one try in 5 minutes and oldest first. Two rules change: old files of a key go only when the NEW FILM is complete (today the small still picture already removes the old film), and while the new film is missing, the newest older film on the phone plays.
11. **Notice:** the clip sentence in the row "GitHub" stays, with "in older versions of the app"; a new sentence in the row "Cloudflare" says: "When you open an exercise or start a workout, the app gets the list of how-to clips from our own site. When you open an exercise that has a clip, it also downloads the clip. Cloudflare sees your phone's internet address and the name of the file." The Hindi text says the same. It is not a new purpose and not new data, so nobody agrees again; the date and fingerprint of the notice change as the legal tests ask.
12. **The app's own sounds (iPhone):** `services/workoutSounds.ts` sets its sound mode before EACH sound, not one time in an app start. So the silent switch works as today after a clip has played.
13. **The switch in R-947:** `docs/changes/R-947.json` promises the release check that `R947_PHONE_CLIPS` is `false`. In the commit that turns it on, the clip part moves from that card to R-1295, and its two phone rows of `switch_proof` go. Proof: `python scripts/ci/card_check.py` for both cards.
14. **Who publishes:** `add` and `upload` run on the laptop (small file copies, no build). `build` runs in GitHub Actions (`clips-site.yml`, by hand) and keeps the folder as an artifact. The build runs on main only. The Websites chat downloads that artifact and runs `wrangler deploy` for `deploy/clips`, as for each site today; that runs `clips_site.py verify` first, which stops when the folder is not exactly the site of the commit. `add` refuses a film that is not H.264, yuv420p, 960 x 960 px, whole to its last frame, without a sound track, or over 1 MB.
15. **Man or woman (MAIN, 28 Dec 2026, 18:45).** The film follows the setting that the app has: "Body figure" (Profile, `bodyFigure` in `src/tracker/store/trackerPrefsStore.ts`: `male` or `female`; no pick yet = `male`), the same as the muscle picture. No new question and no new switch. The woman's film is a row of its own in the list, with the key `<key>__w` and its own number: `bench_press__w.v1.mp4` and `bench_press__w.v1.still.webp`. So the folder, the size check, `dropGone` and the "half of the list" rule work with no change. The limit of 200 MB reads the exercise of a file, so the film of the woman in the workout of now is protected too. No library key ends with `__w` (a test reads that). `clipFor(key, figure)`: `female` and a row `<key>__w` -> that film; else the row `<key>`. Only the film of the picked person is downloaded. The other person's film stays in the folder after a change of the setting, until the folder is full. An exercise with no row at all keeps its drawings.
16. **One look (28 Dec 2026).** The owner's rule since 14 Nov 2026 (R-491) is one look everywhere. So the small pictures in lists, in a workout and without internet come from the same films. They show the man: they lie inside the app, and both people would double their size (about 4 MB for one). The film itself follows "Body figure".

## Risks / Trade-offs
- The video part takes the sound away from the music player on some phones -> decision 5 plus a test on both platforms with sound playing.
- Two video players at once -> own media wins over the clip, and the page film pauses while the sheet is open.
- On the iPhone expo-video sets the sound mode of the whole app to `.playback`, also for a film with no sound (`expo-video` 56.1.4, `ios/VideoManager.swift`). Then the rest bell rings aloud on a silent iPhone -> decision 12.
- Somebody else uses our files on their site -> only free transfer is used; no harm. Not blocked.
- Cloudflare changes "static files are free" -> the address is ours, so the files can move without an app update.
- A wrong clip goes live -> take the key out of the list, deploy the clips site: gone on each phone 24 hours later at the latest.

## Migration Plan
1. Clips site live (his yes for the new address). 2. App build with the new code. 3. Notice with the panel before the app release. Way back: the app without a list shows the drawings; the old app does not know the new site.

## Open Questions
None.
