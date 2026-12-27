# The watch asks its questions when no workout is open

## Owner summary
**What you asked (8 Dec 2026, F353):** refine the watch journey from the moment we find a watch until the member has started. This is change 1 of that journey, the repair of its weakest moment (card R-1171).

| Moment | Before | After |
|---|---|---|
| You start your first workout, and you never opened MettleUp on the watch | "Rest alerts, 2 of 2" covers your first set. You never saw "1 of 2" | Your first set shows at once. No question |
| You finish that workout | A question takes the place of "Workout saved" | "Workout saved" for 4 seconds, then the first question |
| You open MettleUp on the watch with no workout open | The questions, with a number that can be wrong ("2 of 2" two times) | The same questions, with a true number: "1 of 3", "2 of 3", "3 of 3" on a new watch |
| A workout starts while you are at question 2 | The question stays over your set | The set shows at once. Question 2 comes back after the workout, still as "2 of 3" |
| Your arm is down in a workout and rest alerts are not allowed (not asked yet, or "Not now") | With "Always-on screen" on, the watch can go back to the watch face (read in the code, not measured yet) | MettleUp stays in front and dims, as it does today with "Always-on screen" off |

**My view:** build it. It is no longer one small build but two, because the watch face problem belongs to it. It repairs the moment that most new watch members meet, and it needs no new look and no new word.

**Why MettleUp now holds the screen:** your rule of 3 Nov 2026 says that the watch never goes back to the watch face during a workout. Without the alerts permission nothing in the app keeps that promise on a newer watch. So MettleUp holds its own screen until alerts are allowed or the workout ends. That also brings the questions: with the watch face in front at Finish, no question would ever show.

**What it costs the member, until he answers the questions** (not only in the first workout):
- No heart rate.
- More battery in a workout, because the watch keeps its screen on, dimmed. How much is not measured.
- When he closes MettleUp himself, two buzzes at the end of a rest are normal on Wear OS 5 and newer: the watch's own and the copy of the phone's alert. With MettleUp in front it is one.
- MettleUp lets the screen go after 12 minutes with no use and no new set, and in Battery Saver. This is the same as today.

A member who said "Not now" to alerts gets the held screen too, in every workout.

**Cost:** two builds after each other, 11 build tasks, 6 to 8 watch rounds in the cloud, no phone round, no database, no money. Build 1 = the questions wait, and MettleUp holds the screen. Build 2 = the smaller faults around them.

### Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| New member, never opened the watch app, starts on the phone | His first set, no question. After "Workout saved": question 1 | Log sets at once; answer later |
| New member who opens the watch app himself, no workout open | Question 1 at once, with a true number | Allow or Not now |
| Member who answered one question, then a workout starts | The set at once; after the workout the next question, with the next number | Log sets; answer later |
| Member who allowed all | No question again | The same as today |
| Member who said "Not now" to alerts | No question again; MettleUp stays in front in a workout, dimmed | Close it himself, as today |
| Member without MettleUp Plus on the watch | The MettleUp Plus screen in the workout, and no question after it | The same as today |
| Member with an older phone app | The same rule, because it lives in the watch app; nothing else changes | The same as today |
| Member with an older watch app | The questions as today, until he updates the watch | Update the watch app |
| Member with no watch, iPhone member, gym, HQ | Nothing new | The same as today |

### Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member starts a workout on the phone | His watch | The first set, never a question | The messages of today | 5 seconds, as today |
| Member taps Finish on the phone | His watch | "Workout saved" for 4 seconds, then the question that is left | The message of today | 2 seconds |
| Member answers on the watch | Nobody: the answer stays on the watch | The phone shows nothing new | Not told | 0 seconds |
| A rest ends, no permission yet, MettleUp in front | The member | "Rest over" on the watch | One buzz from the watch | 2 seconds |
| A rest ends, no permission yet, MettleUp closed, phone near | The member | The phone's own "Rest is over", copied to the watch | A buzz from the watch, and one from the copy | 2 seconds |

**Questions for you:** none. The steps question (F378) waits for the next time he opens the app, so "3 of 3" is the end.

## Mentor view
- **Right problem?** Yes. At the start of a set he has a weight in his hands. A question there costs him the set, and "2 of 2" without "1 of 2" looks broken.
- **How often?** One time for each member with a Wear OS watch who does not open the watch app first. We do not count them, so this is P2 and not P1.
- **Simpler way?** Only turning the order of the pages around. It would leave three faults: the wrong number, a question that flashes up before the workout arrives, and an answer that is saved although he gave none. They are in the same few lines, so they go in the same change. Only letting the questions wait would leave a new member without the alerts permission in his whole first workout, so the held screen belongs to it.
- **What we do not build:** a welcome tour, a new page, a reminder for a member who never answers, a question on the phone.
- **Risk:** a member who never looks at the watch after a workout is not asked that day. He is asked after the next one, or when he opens the app.

## Root cause
- **What a member meets:** a question over his first set, the wrong number, and no "Workout saved". Found on 24 Dec 2026 while the start journey was mapped (journey.md of `f353-watch-start-journey`). No member has reported it.
- **Why it is so:** "questions first" is from 29 Oct 2026, when the watch showed only a rest timer. On 3 Nov 2026 the watch got its set screens, and only the heart rate question was held back. The alerts question, the page after it and "Workout saved" were not looked at.
- **Stage that missed it:** the impact map of 3 Nov 2026 (a repair for one question, not for its family), and the tests: every cloud watch gets all permissions and "already asked" before it starts, so no test ever saw a first opening.
- **Gap type:** FIX-NOT-APPLIED-TO-THE-FAMILY, a repeat. The register has the row.
- **Second stage that missed it:** this plan's own first version. It wrote the watch face down as a known limit, although his rule stands against it. The critic found it (review.md, finds 1 and 2).
- **Repair of the stage:** a cloud watch check on a watch where the app was never opened and has no permission (task 1.1). Run on the app of today, it is red.

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | No question while a workout is open, none in place of "Workout saved"; then heart rate, rest alerts, Alarms & reminders if needed, with a true number | Main manager, 24 Dec 2026, on F353 change 1 | Requirements 2, 3 and 4 |
| L2 | Each question is asked one time. "Not now" stays "Not now", and on "Rest alerts" it closes the page after it too | R-207, 29 Oct 2026; review of 0.61.0 | Requirement 5 |
| L3 | The steps question has its own moment: no workout, never in place of these questions | F378, D9, 23 Dec 2026 | still works: the steps question; now also never directly after them |
| L4 | The lock stands first | R-730 | still works: the lock screen |
| L5 | "During a workout the watch must never go back to the watch face" (his words, 3 Nov 2026) | R-297 | Requirement 7: MettleUp holds the screen while alerts are not allowed |
| L6 | The screen is let go after 12 minutes with no use, and in Battery Saver | R-442, R-636 | Kept; Requirement 7 |

## Scope
- **Role:** member only. **Surface:** the Wear OS watch app. Gym, staff, trainer, HQ, the phone app and the website do not change.
- **iPhone:** there is no Apple Watch app yet (docs/ios/PARITY.yaml watch-app). Its screen plan has no permission question at all; the rule goes to its later step for heart rate and steps, as one line for that plan.
- **Removed or hidden:** nothing.
- **Out of scope:** the other five changes of F353; the steps question; the words of the pages; how a watch with alerts allowed keeps MettleUp up (as today).

## Gate
- Lane: Full (watch, alerts)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: his words, 8 Dec 2026 (R-941, F353); the main manager let this repair be planned with its own card, 24 Dec 2026, 02:32, and said yes to build 1 on 24 Dec 2026, 03:11, with two conditions (tasks 1.4 and 1.5)
- Critic review: goldfish-critic, 24 Dec 2026: 2 P1, 5 P2, 6 P3, 1 P4, all answered in review.md
- Preview: no: the preview build has no watch app
- No new design: the three question pages keep their look and their words; only the moment and the number change. The held screen uses the dim pages that MettleUp draws today with "Always-on screen" off. A watch that has one question only shows no number, as the steps page does since F378
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
