# Proposal: exercise clips come from our own site, as small films (F598, R-1295)

## Owner summary
- **What:** you want a moving clip for each of our 422 exercises. All of them together are about 100 MB. That is too big for the app and too much for Supabase (free: 5 GB of downloads a month).
- **How:** the clips live on our own address, clips.mettleup.fit, as plain files on Cloudflare. That costs Rs 0, has no download limit, and uses none of our 100,000 free server calls a day.
- **What a member sees:** the still picture shows at once, and the film starts after it. One film is about 240 KB: about half a second on 4G. The phone keeps it, so the next time it plays with no internet.
- **New clips appear with no app update.** We put the file on the site, and each phone sees it after 24 hours at the latest that it is used.
- **Sound:** the clip has no sound, and the member's music goes on.
- **What stays:** the place of the clip on the exercise page and in the how-to sheet, the member's own photo or video before our clip, and the still picture for people who switched off animations.
- **Cost:** Rs 0. **Not in the coming release.** It needs one live step: the new address.
- **NOT in this plan:** the making of the clips (goes on by itself), new words on the page, and loading the clips of a workout before the member opens them (it saves half a second for each clip; it comes only if the speed test 4.4 shows more than 3 seconds).

## Why
The app reads a list of two old clips that is fixed in the app, and downloads them from a personal GitHub page. So each new clip needs an app update, each file is 400 to 750 KB, and the notice must name GitHub. The audit already lists the GitHub address as a fault (FN-L14-phone-tracker-engine-01), the space on the phone that only grows (FN-L8-phone-tracker-engine-01), and the clips in the member's iCloud backup (FN-L12-phone-tracker-services-1-01).

## What Changes
- A new, separate Cloudflare site with files only (no program): `clips.mettleup.fit`.
- The files: `<key>.v<N>.mp4` (960 px, no sound), `<key>.v<N>.still.webp` (the first frame), and one list, `list-1.json`.
- The app shows the film with the video part that it already has, and no longer the animated picture.
- The app's own sounds set their sound mode each time on the iPhone, because a film changes that mode for the whole app.
- The app reads the list at most one time a day. A list inside the app is the start and the reserve.
- The clips folder gets its limit (200 MB, oldest first) and stays out of the iCloud backup.
- The privacy notice names our own site for clips.

## Capabilities
### New Capabilities
- `exercise-clips`: where a clip comes from, what shows while it loads, what the phone keeps.
### Modified Capabilities
None. No spec names the clips today.

## Impact
- App: `apps/mobile/src/tracker/clips/*`, `components/ExerciseClip.tsx`, `ExerciseDemoSheet.tsx`, `ExercisePictures.tsx`, `catalog/pictureChoice.ts`, `services/workoutSounds.ts`, `onboarding/eraseList.ts`, `src/app/exercise/[id].tsx`. No database change. No new package.
- New: `deploy/clips/` (settings and list), `scripts/clips_site.py`.
- Papers: `docs/legal/data-flows.json`, `docs/legal/privacy.body.html` (English and Hindi), date and fingerprint.
- Panel, HQ, server: nothing but the notice text, which is a page of the panel.

## Mentor view
- **Good idea, with one change of the way.** Films inside the app would make it about 100 MB bigger for everybody, also for a member who opens five exercises in a month. One download for each opened exercise is cheaper for the member too: 8 exercises are about 2 MB.
- **What I would not do:** a paid video service (Cloudflare Stream, Mux). We have no long films and no need for it.
- **The real risk is the quality of 400 clips, not the hosting.** So the list makes it possible to take a bad clip away within a day, with no app update.
- **How we see that it works:** the still picture shows in under 1 second on a normal 4G line, and the member's music never stops.

## Agreed-behaviour lock
1. "I want that work to continue, and we need to keep creating these animations and complete them. We also have to think about where will we host those animations. We can't put them inside the app. The app will become too big. I may be wrong, you tell me. And if we cannot put them inside the app, where do we host it so that they will be loaded on the user's app fast enough?" (25 Dec 2026, about 16:28 IST, main chat)
2. "I reckon all the animations together will be large size, right? Will Supabase store it with the limited storage we have?" (25 Dec 2026, about 20:00 IST, main chat). Answer given: not Supabase, our own site on Cloudflare.
3. "The actual professional animations actually highlight the muscles with a color that will be activated" (24 Dec 2026, main chat). He picked orange.
4. R-947 (clip folder limit, out of iCloud) was on hold since 10 Dec 2026; his start message of 23 Dec 2026, 17:23 IST, is the yes "to plan, build and put into the main code every fix for the audit list". Only the clip part is switched on here.
5. "Someone needs to review all to correct the exercise movements...this is serious because some new comer can do things wrongly...we are responsible here" (27 Dec 2026, about 19:15 IST, main chat, after "Cable chest press does not look right"). So: no clip reaches a member before an independent review of its movement says OK.

## Gate
- Lane: Standard (no money, no member data, no login)
- Source: new work
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3 (Mobile Apps; the main chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217 planned it and gave tasks 2.1 to 6.2 to this chat on 27 Dec 2026, 19:12)
- Critic review: goldfish-critic, 25 Dec 2026, 15 finds, all answered in review.md
- Owner yes: the words in lock point 1; how we build it is ours since 25 Dec 2026, about 18:35 IST ("for implementation questions, you do not have to ask me"). The new address goes live only with his yes for that live step.
- No new design: the clip stands in the same place and frame as today; the look of the clips has his yes (24 and 25 Dec 2026)
- Preview: yes: he sees the first 24 clips in a Preview build before the release
