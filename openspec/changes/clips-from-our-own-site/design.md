# Design: exercise clips from our own site (F598, R-1295)

## Context
Today: `clipManifest.ts` holds two keys (`incline_dumbbell_press: 6`, `lateral_raise: 6`, the old red look) and the address of a GitHub release. `clipCache.ts` downloads a poster and an animated WebP, keeps them for ever, and never plays half a file. `ExerciseClip.tsx` shows them with expo-image. 24 new clips are ready as MP4, 720 px, average about 240 KB.

## Goals / Non-Goals
Goals: a still picture in under 1 second and a film in under 3 seconds on 4G; no app update for a new clip; Rs 0; no server calls. Non-goals: sound, full screen, controls, clips of the member's own exercises.

## Impact map
| Journey | Touched | What must still work |
|---|---|---|
| Exercise page, Summary and steps | yes | the member's own photo or video wins; the drawings stand in when no clip can be had |
| How-to sheet in a workout | yes | the same; the sheet opens at once also with no internet |
| Workout logging, rest timer, set sounds | neighbour | the rest sound and the member's music go on while a clip plays |
| Erase this phone | neighbour | `exercise-clips/` stays "app files" in `eraseList.ts`; the iPhone folder is added there |
| Backup and restore | neighbour | clips are never in a backup |
| Privacy notice | yes | text and data-flow list agree (the legal tests) |
| Old app versions | neighbour | they go on with GitHub; nobody deletes that release |

## Who sees what
| State | What shows |
|---|---|
| First visit, internet | calm empty frame, then the still picture, then the film |
| Later visit, no internet | the film from the phone |
| First visit, no internet | the start and end drawings, as today; no error text |
| Slow line | the still picture stays until the film is complete; never a half film |
| "Reduce motion" on | only the still picture; the film is not downloaded |
| Mobile data | clips load only when the member opens the exercise |
| Wi-Fi, workout open | the clips of this workout load before they are opened, one after the other |
| Exercise without a clip | as today |
| Clip taken away from the list | after the next list read the page is as without a clip; the file goes |
| A newer version of a clip | the old film plays until the new one is complete; then the old file goes |
| Member's own photo or video | that one; the clip is not downloaded |

## Other side
Nobody in a gym and nobody in HQ sees anything new. No message goes out.

## Sources of truth and refresh
- `deploy/clips/list-1.json` in the repo: `{"v":1,"clips":{"deadlift":{"n":1,"mp4":<bytes>,"webp":<bytes>,"sha":"<first 16 of sha256>"}}}`. The site serves the same file.
- The app holds a copy of that list from its own build (`clipList.generated.ts`, written by `scripts/clips_site.py app`). A test fails when the two differ.
- The app asks for the site's list when an exercise page or a workout opens and the last good read is older than 24 hours. A failed read is quiet; the last good list stays. A list that is not valid JSON, has another `v`, or has fewer than half of the clips of the app's own list is refused.
- The list wins over the app's copy. A key that is not in our exercise library is ignored.

## Android and iPhone
Same rules. iPhone keeps the clips in the caches folder (`clipDirFor`, already written), so they never go to iCloud. Android keeps the documents folder.

## Decisions
1. **A separate site, files only.** `deploy/clips/wrangler.jsonc`: name `mettleup-clips`, no `main`, `assets.directory` = `./public`, route `clips.mettleup.fit` as a custom domain, `workers_dev` false. With no program, no request counts. A panel deploy can never lose a clip, and a clip deploy can never break the panel.
2. **The films are not in git.** They would add 100 MB to each copy of the code. They stay on the GitHub release `exercise-clips` as today; `scripts/clips_site.py build` downloads each file of the list into `deploy/clips/public/`, checks size and sha, and refuses to go on when one is missing or different. `public/` is in `.gitignore`.
3. **A name never changes its content.** `<key>.v<N>.mp4`. A change = a new number. `_headers`: `/*.mp4` and `/*.webp` get `Cache-Control: public, max-age=31536000, immutable`; `/list-1.json` gets `public, max-age=3600`. All get `X-Content-Type-Options: nosniff`.
4. **Numbers go up for old keys.** `lateral_raise` had v6 in the old look, so its new clip is v7; `incline_dumbbell_press` leaves the app's list until its new clip is ready (v7).
5. **Film player: expo-video, already in the app.** Settings: `loop = true`, `muted = true`, `audioMixingMode = 'mixWithOthers'`, `keepScreenOnWhilePlaying = false`, `showNowPlayingNotification = false`, `staysActiveInBackground = false`; `VideoView` with `nativeControls={false}`, `allowsPictureInPicture={false}`, `contentFit="contain"`, white behind it. The film pauses when the page is not in front (`useIsFocused`) and when the sheet is closed.
6. **The still picture stays under the film** until `onFirstFrameRender`, so there is no black or white flash.
7. **When the film cannot play** (`status === 'error'`), the still picture stays and the error is logged. No text.
8. **Load before it is needed:** when a workout is open and the phone is on Wi-Fi (`netinfo`: `type === 'wifi'` and `details.isConnectionExpensive` is not true, so a hotspot of another phone counts as mobile data), load still picture and film for each exercise of the workout, one after the other, 2 seconds after the start. Never on mobile data. With "reduce motion": only the still pictures.
9. **Folder:** `R947_PHONE_CLIPS = true`. The limit is 200 MB. The files of the old folder on iPhone and all `.webp` films of the old look are removed one time.
10. **Folder tools stay:** `clipCache.ts` keeps its rules (a `.part` file, one try in 5 minutes, oldest first). Only the names and the address change.
11. **Notice:** the row "GitHub" keeps only the update check; a new sentence in the row "Cloudflare" says: "When you open an exercise with a how-to clip, the app downloads the clip from our own site. Cloudflare sees your phone's internet address and the name of the file." The Hindi text says the same. It is not a new purpose and not new data, so nobody agrees again; the date and fingerprint of the notice change as the legal tests ask. While old versions are in use, the notice names both ways.

## Risks / Trade-offs
- The video part takes the sound away from the music player on some phones -> decision 5 plus a test on both platforms with sound playing.
- Two video players at once (own video and clip) -> never both: own media wins.
- Somebody else uses our files on their site -> only free transfer is used; no harm. Not blocked.
- Cloudflare changes "static files are free" -> the address is ours, so the files can move without an app update.
- A wrong clip goes live -> take the key out of the list, deploy the clips site: gone within a day.

## Migration Plan
1. Clips site live (his yes for the new address). 2. App build with the new code. 3. Notice with the panel before the app release. Way back: the app without a list shows the drawings; the old app does not know the new site.

## Open Questions
None.
