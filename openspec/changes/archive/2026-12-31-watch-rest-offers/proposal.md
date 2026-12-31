# The rest screen of the watch offers heart rate and steps when they are off

## Owner summary
**What you said (29 Dec 2026, 12:11, with a photo of your watch):** "No heart rate showing on watch... Not urgent". Row F655, card R-1412.

**What the photo shows:** the heart rate is there (132, in the middle). The steps are not there. Your phone showed 1,689 steps in the same minutes.

**Why:** the watch asks "Steps: Allow?" only when no workout is open. Who starts and ends each workout on the phone looks at the phone at that moment, and never sees the question. A new member never sees the question about heart rate either, so that rest screen has no number at all.

| Moment | Before | After |
|---|---|---|
| A rest runs, heart rate is on, the watch never got an answer about steps | The heart rate alone, in the middle. Nothing says that steps exist | Heart rate on the left. On the right a small button "Turn on", with the footprints and "steps" under it |
| You tap it | - | The watch's own question opens: Allow or Don't allow. The rest goes on. After Allow the steps stand there in this rest |
| You say no | - | The button is gone for good, the heart rate goes back to the middle |
| A new watch: neither was ever answered | An empty place | One button for heart rate, in the middle. When that is answered: the one for steps |
| You said "Not now" to it before, or you allowed it once and it is off now | no button, only on the page "Start a workout on your phone" | the same as today |
| Dim screen, no MettleUp Plus, a watch that cannot count | as today | as today: no button |

**My view:** build it. It is one small button in a style that the watch has already, at the place where the number will stand. Nobody is asked in the middle of a set.

**Who it reaches:** each member with an Android watch who starts on the phone. **Cost:** 3 small code tasks, cloud runs, no server, no money, nothing removed.

**What you can do today, with no new version:** open MettleUp on the watch when no workout is open, and wait 3 seconds. The question about steps comes, or the button "Turn on steps".

## Mentor view
- **Right problem?** Yes. The question is good, its moment is wrong: it comes when they look at the phone.
- **Simpler way: ask at the end of the workout.** It does that today ("Workout saved", then the question), and it is the moment that gets lost: the finish button is on the phone.
- **Simpler way: ask when the workout starts.** No: that question stood over the first set of new members. R-1171 took it away for that reason.
- **A page in the rest with "Allow" and "Not now"?** No: it would hide the countdown. A button that waits hides nothing.
- **Two buttons at once?** No: one thing at a time, heart rate first. The page stays calm.
- **Who still sees nothing in the rest?** A member who said no before. That is their answer (L3). The calm page has the button for them.
- **Risk:** Done stands at the same place as the button. A double tap on Done could hit it. So a tap counts only one second after the button shows, as for the orange line.

## Root cause
Found by the owner on their own watch.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| Steps never show for who starts on the phone | P2 | R-1173 and R-1171 ask only at a calm moment. For this member the calm moment is never seen | User states: "starts and ends each workout on the phone" was not a state of the question. The cloud checks open the watch app themselves | QUESTION-AT-A-MOMENT-NOBODY-SEES |
| Heart rate never shows on a new watch, same member | P2 | The same rule, since 0.87.0. On Android 14 and later the workout's own service needs this permission too, so MettleUp can leave the screen in the workout | The same | the same |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | "Remove skip button and use that to show heart rate on left and steps on right" | Owner, 23 Dec 2026, F378 | kept: the button stands at the place of its number |
| L2 | No question stands over a set, a rest or the effort question | R-1171 | kept: no page and no box opens by itself. Only their own tap opens the watch's box; a box that they opened stays until they answer it, also when the rest ends under it |
| L3 | "Not now" or "Don't allow" about steps: never asked again | R-1173 | kept: the button shows only when there was no answer yet |
| L4 | The space between the clock and the exercise name | Owner, 23 Dec 2026, option B | not touched |
| L5 | Steps never leave the watch | R-1173 | not touched |
| L6 | No large-text tests | Owner's rule | none here |

## Who and what
- **Roles:** member with a Wear OS watch. **Surfaces:** the watch app.
- **Apple Watch:** its heart rate and steps come with R-1168, which has its own page for them; that app is not in the stores.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full (a screen of the open workout, and a permission)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb, 9590f02e-b3e7-4cf6-b396-f38b60197bd3 (new Watch chat since 30 Dec 2026)
- Source: his words, 29 Dec 2026, 12:11 (F655, card R-1412); the main manager ordered plan, critic and build on 29 Dec 2026, 20:25
- Critic review: done, review.md (15 finds of a fresh critic on 29 Dec 2026, all answered in the plan)
- Preview: no: one small button on a page that exists; the real pictures go to the owner before it lands
- No new design: one button in the outline style that the watch has already (the calm page), at the place of the number
- Owner yes: "Keep working till 99% / Tell all" (29 Dec 2026, 20:24 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). It covers the plan and the build on an own branch. The pictures of the build go to them in the morning, and it lands only after 0.89.0
