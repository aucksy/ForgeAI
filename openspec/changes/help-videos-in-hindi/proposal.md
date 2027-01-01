# help-videos-in-hindi: two Hindi videos, one tap away in the app (R-1334, member app part)

## Owner summary

**Your words:** "We want to create a tutorial video. With voiceover to show the member onboarding journey, explaining the usual paths or the usual tabs, especially the become a member and add me to the list should be explained, Hindi of course, and then this can be one video on how to register, and then another video on how to start exercise and create routine, and then what is the benefit, all in Hindi. I need these 2 videos to get ready, and then in the next release I do want placement of these buttons that will take them to YouTube to watch it, because the new members are struggling big time. They don't understand the concept, so they don't know what to do, and the people here, the receptionist and the owner, they are also not that great with English and anything." (25 Dec 2026, 12:43 IST)

**My view:**
- Right thing to do. The button stands on the screen where a new member stops, in Hindi letters.
- The app can go out before the videos are ready. No link means no button and no empty space.
- We do not build a video player in the app, a pop-up, or a language setting.

| Where | What the member sees (big line, then small line) | When it goes away |
|---|---|---|
| The "Join <gym>" page after a QR scan, under "Verify later" | the join row: "जिम कैसे जॉइन करें" / "How to join your gym. Hindi video, opens YouTube" | when her number is verified and she only goes on |
| The first page of the app (sign-in), under the sign-in button and its small links | the join row. Its place is kept from the first moment, so no button moves when the link comes | when she goes on from the page |
| Gym tab, no gym joined | the join row | when she has joined and has a plan, or her request waits at the desk |
| Find my gym; the verify page; the "My membership" card when she is not verified or has no plan yet | the join row, under the main button | when that step is done |
| Every card titled "Your number is not on the list" (verify page, Find my gym, "My membership"), and the cards that say the desk could not find her membership | "नंबर लिस्ट में नहीं है? वीडियो देखें" / "What to do when your number is not on the list. Hindi video, opens YouTube". The same video | when that step is done |
| Workout tab, before the first finished workout | "वर्कआउट कैसे शुरू करें" / "How to start a workout and make a routine. Hindi video, opens YouTube" | after the first finished workout |
| Settings, then "Help and feedback" | both rows under "हिंदी में वीडियो" ("Videos in Hindi") | never, while the links are live |

| Who | Sees | Can do |
|---|---|---|
| New member after a QR scan, or with no gym | the join video | watch it on YouTube, come back to the same page |
| Member whose number is not on the gym's list | the join video, near "Ask the desk to add me" | the same |
| Member with no finished workout | the workout video on the Workout tab | the same |
| Member with a finished workout, also on a new phone | nothing on the Workout tab | find both videos in "Help and feedback" |
| Under 18 | the same rows. The words promise nothing about the desk | the same |
| Owner, staff, trainer, HQ | no change here. The panel's part is its own plan | - |

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| We put a link in, change it, or take it away | members | the places above | no message: the row appears, changes or goes | the next time she opens that page after the app has the new answer. The app asks again at a start, or 60 minutes after the previous good answer. A page never changes while she reads it, only the first page can (its place is kept, nothing moves) |
| A member taps a video | nobody | - | we do not count or send it | - |

**Cost:** no money, no database change. **Questions for you:** none.

## Mentor view

- Right problem: a member who cannot read the page needs help on that page, not in a help list.
- The words use everyday Hindi with the English words gyms use (जॉइन, वर्कआउट). The small English line helps the front desk point at the row.
- Risk: a video that shows old screens confuses more than it helps. A new link needs no app release.
- New members meet us first inside the app (the web page is not seen on Android), so the row stands on the first page, and again on the first page after a QR scan.
- We cannot see how many people tap. YouTube shows the views. Counting taps would send member data for little gain.
- Recommendation: build it.

## What changes

Member app, Android and iPhone, the same shared code.
What does not change: every button, card, word and order that is there today; the trainer's video on the exercise page; the round Help button; watches; the panel; HQ; the database. Nothing users see goes away. No new permission.
**Handoff to Marketing (the join video):** it says that joining in the app is for people of 18 or older, and that a younger person talks to the front desk. It does not promise "Ask the desk to add me" to them. We check this before the What's new line goes in (task 5.5).
Out of scope: the address `/api/videos`, the web join page and the help article (Websites); the panel's Help (Admin); the videos (Marketing).

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | Buttons take members to YouTube, in the next release | his words, 25 Dec 2026 | A row opens the video on YouTube |
| L2 | Join video where she has not joined; workout video until the first finished workout; both easy to find later | brief R-1334 | Join video, Workout video, Both videos in Help |
| L3 | Under the main button, one quiet row, nothing during a workout | brief R-1334 | the same three |
| L4 | "Coming from Hevy or Strong?" is the last thing on the Workout tab | F438, 18 Dec 2026 | still works: the Workout tab order |
| L5 | The join card is the only way in on the Gym tab | R-782, 2 Dec 2026 | still works: joining from the Gym tab |

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3, f53e6344-7efc-43bd-8093-a9f1de8f4dfd (the new Mobile Apps chat took it over, swap of the chats, 30 Dec 2026)
- Source: new work
- Critic review: done 25 Dec 2026, go after repairs, 11 finds, all taken in (review.md)
- Preview: no: he asked for it in this release and sees real pictures first
- No new design: an existing row on existing screens. Real cloud pictures of the build are shown to him before it ships.
- Owner yes: "We want to create a tutorial video. With voiceover to show the member onboarding journey, explaining the usual paths or the usual tabs, especially the become a member and add me to the list should be explained, Hindi of course, and then this can be one video on how to register, and then another video on how to start exercise and create routine, and then what is the benefit, all in Hindi. I need these 2 videos to get ready, and then in the next release I do want placement of these buttons that will take them to YouTube to watch it, because the new members are struggling big time. They don't understand the concept, so they don't know what to do, and the people here, the receptionist and the owner, they are also not that great with English and anything." (25 Dec 2026, 12:43 IST, chat a7bfc54c-9c43-42bd-bbee-46128a611073)
- Owner yes to the look of the button (R-1428): "B" (31 Dec 2026 08:40:04 IST, chat Needs you, question 96, with real phone pictures of both looks): the small round button with a play sign and a small question mark. The big bar goes from every page; Settings, "Help and feedback" keeps its two rows.
- Owner words for the first page (R-1426): "I think we should remove it from the screen if someone is joining the app without a gym membership." (30 Dec 2026 about 19:55 IST)
