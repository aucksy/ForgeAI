# Proposal: the 402 exercise films come into the app, from our own site (F598, R-1295)

## Owner summary
- **You asked:** "host it so that they will be loaded on the user's app fast enough" (25 December) and "will those load fast" (1 January).
- **What a member gets:** each of our 402 exercises shows a short film of the movement, at the place where the picture stands today. 175 of these exercises have no picture at all today.
- **Where the films are:** on our own address, clips.mettleup.fit, as plain files at Cloudflare. They cost Rs 0, and there is no download limit. All films together are 103 MB, so they do not go inside the app.
- **Will they load fast?** One film is about 0.26 MB. Measured on the live site from your internet line (1 January, 15:36): a film takes about 1.5 seconds the first time that somebody in the region asks for it, and about 0.4 seconds after that. The films come from Singapore; the 0.2 seconds of the first version of this page was a test file from Delhi. A workout of 8 films loads in 6 to 18 seconds, before the member opens them. On a weak gym line (1 megabit) one film needs about 2 to 3 seconds. The still picture shows first.
- **Gyms with bad internet:** the phone loads the films before the member needs them. When a workout opens, it loads the films of that workout (about 8 films, 2 MB, one time). On Wi-Fi at home it also loads the films of the "Next" workout of a member who has a routine, so they play in a gym with no internet. A member with no routine gets this only when a workout opens.
- **After the first time** a film plays with no internet. One exception: a full iPhone can delete it to make room, and then it loads again.
- **Better how-to words:** 156 steps of 114 exercises change, so that words and film say the same. 101 of them make the exercise safer.
- **Only checked films:** our tool refuses a film that has no OK from a reader who did not draw it. We can take a wrong film away with no app update. It then goes within a day from each phone that has internet. A phone with no internet keeps it until it is online again.
- **First step after your yes:** a second copy of all 402 films goes to our GitHub page. Today they are only on this laptop. That page is public, as the films will be.
- **When:** Android and iPhone together, in the version after the next one. You see the films on your phone before the release.
- **Nothing goes away:** the member's own photo or video still comes before our film. The member's music goes on.
- **NOT in this plan:** new small pictures in the exercise lists, films on the watches, and the man or woman choice (you stopped that film set on 28 December).

### Who sees what
| Who | What shows |
|---|---|
| Member with internet | the still picture, then the film |
| Member with no internet, film loaded before | the film |
| Member with no internet, film not loaded | the old start and end pictures where we have them; the steps always |
| Member who switched off animations | only the still picture |
| Member with an own photo or video | the own one |
| Gym owner, staff, trainer, HQ | nothing new |

### Other side
| What happens | Who sees it | How fast |
|---|---|---|
| We add, change or take away a film | each member, with no message | at most 24 hours after it, at the next use of the app |
| A member opens a film or a workout | nobody | - |

### The one question
**Shall we build this, and may the film site clips.mettleup.fit go live for it?** One yes covers both, and the public second copy. The release still waits for your word.

## Mentor view
- **Yes, build it.** The films are finished and help a member only inside the app. Beginners need them most, in the gym, where the internet is weak.
- **Loading ahead is the important part.** Without it, the first film comes late exactly where it is needed.
- **What I would not do:** put the films inside the app (103 MB more for everybody), pay for a video service, or add a setting for downloads. A workout costs about 2 MB one time.
- **Recommendation:** one yes now, build after the present package.

## Why
The app on main knows two old clips, fixed in the app, from a GitHub page. Each new clip needs an app update, each file is 400 to 750 KB, and the folder on the phone only grows (audit rows FN-L14-phone-tracker-engine-01, FN-L8-phone-tracker-engine-01, FN-L12-phone-tracker-services-1-01).

## What Changes
- A new Cloudflare site with files only: `clips.mettleup.fit`, with 402 films (`<key>.v<N>.mp4`, 960 px, no sound), 402 still pictures (`<key>.v<N>.still.webp`) and one list, `list-1.json`.
- The tool of the site takes only films with an OK row (`deploy/clips/reviewed.json`).
- The app plays the films with the video part that it already has. This part is BUILT (branch `build/clips-app`, 28 Dec 2026) and joins main in this plan.
- NEW since 25 Dec: loading ahead, a way to stop an old wrong film (`from`), the size limit of 1.5 MB, the 156 steps, two exercises with new start and end pictures, and a frame that stays where no drawing exists.
- The privacy notice names our own site and the loading ahead.

## Capabilities
### New Capabilities
- `exercise-clips`: where a film comes from, when it loads, what shows until then, what the phone keeps.
### Modified Capabilities
None. No spec names the clips today.

## Impact
- App: `apps/mobile/src/tracker/clips/*`, `components/ExerciseClip.tsx`, `ExerciseDemoSheet.tsx`, `ExercisePictures.tsx`, `services/workoutSounds.ts`, `onboarding/eraseList.ts`, `app/exercise/[id].tsx`, `app/session/active.tsx`, `app/(tabs)/workout.tsx`, `catalog/catalogData.ts`. No database change. No new package.
- New: `deploy/clips/`, `scripts/clips_site.py`, `.github/workflows/clips-site.yml`.
- Papers: data-flow list, privacy notice in English and Hindi, help article, What's new.
- Panel, HQ, server: only the notice and the help article.

## Agreed-behaviour lock
1. "I want that work to continue, and we need to keep creating these animations and complete them. We also have to think about where will we host those animations. We can't put them inside the app. The app will become too big. I may be wrong, you tell me. And if we cannot put them inside the app, where do we host it so that they will be loaded on the user's app fast enough?" (25 Dec 2026, about 16:28 IST, main chat)
2. "I reckon all the animations together will be large size, right? Will Supabase store it with the limited storage we have?" (25 Dec 2026, about 20:00 IST, main chat). Answer given: not Supabase, our own site on Cloudflare.
3. "The actual professional animations actually highlight the muscles with a color that will be activated" (24 Dec 2026, main chat). He picked orange.
4. R-947 (clip folder limit, out of iCloud) was on hold since 10 Dec 2026; his start message of 23 Dec 2026, 17:23 IST, is the yes "to plan, build and put into the main code every fix for the audit list". Only the clip part is switched on here.
5. "Someone needs to review all to correct the exercise movements...this is serious because some new comer can do things wrongly...we are responsible here" (27 Dec 2026, about 19:15 IST, main chat). So: no film reaches a member before an independent review of its movement says OK.
6. "Discard everything that is new, like just put it in some folder and forget about it. Continue what you were making ... Let us stick to the previous approach." (28 Dec 2026, 20:59, Exercise Animations chat). So: our own drawn films, one body, no man or woman choice.
7. "don't ask me about these things. You finalize. You're reviewing. ... Just finalize all the exercise animations with best quality and best accuracy" (31 Dec 2026, about 16:00, Exercise Animations chat). So: no question to him about a single film.
8. "Yes to that too / Remind me where are we storing exercise animations and will those load fast" (1 Jan 2027, about 09:20, main chat) = write this plan. It is not a yes to build.

## Gate
- Lane: Standard (no money, no member data, no login; the workout page only starts downloads)
- Source: new work
- Chat: dd039468-544a-4f6f-a0be-2c2e84273264 (Exercise Animations) wrote this version; ad838a12-23d2-4f33-8d21-6577c3d257a3 (Mobile Apps) builds
- Critic review: goldfish-critic, 25 Dec 2026, 15 finds, all answered; 1 Jan 2027, 17 finds, all answered (review.md part 2)
- Owner yes: "yes, build it and make the film site live" (01 Jan 2027 13:35 IST, Exercise Animations chat; his answer to "Shall we build the exercise films into the app, and may the film site go live for it?", which named the build, the live site and the public second copy). The release waits for his own word.
- No new design: the film stands in the same place and frame as today's clip; the look of the films is decided (lock 3, 6, 7)
- Preview: yes: he sees the films on his phone before the app part goes to land/. The site part (card R-1348, section 1) has no app code and no screen; it lands and goes live first, because the Preview build takes its films from the live site. His one yes names the site.
