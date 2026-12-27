# One join journey: the gym is never lost, and every start ends right (F481, F482, F483, F474, F475, F477, F465 words, F394, I22, G27)

**Split on 25 Dec 2026, by the order of the main manager:** "Welcome back" (F474, tasks 7.1 to 7.4) is not built and is now card R-1291, openspec/changes/welcome-back-true. This plan now stands only for code that is on main. The split proves nothing.

## Owner summary

**What you asked (gym launch, 23 Dec 2026):** the iPhone "did not follow the onboarding journey". The Gym tab must always hold the newest verify journey, "the biggest change we need to make". The Oppo phone "somehow lost the QR journey completely" when the member opened the app from the home screen.

**My view:** all three are one fault. The app can only show the right journey while it knows the gym, and it forgets the gym too easily. So the plan does two things: keep the gym for as long as it takes, and when the gym is really not known, ask for it and then go on with the same journey.

**What changes**

| Tracker | Before | After |
|---|---|---|
| F483 | Android asks Google Play for the gym one time, for 3 seconds. A slow or failed answer loses the gym for good. | The app asks again, now and at each start for 7 days. The join opens as soon as the answer comes. |
| F481 | On an iPhone, a person whose account already had a profile went straight to the Workout tab. | After sign-in the app asks for the gym one time: phone number, scan, or gym code. It asks again if the phone closed the app. "Skip" opens the Workout tab. |
| F482 | Gym tab, number not on a list: "Your gym is not on MettleUp yet". No way to join, and the desk hears nothing. | The app asks which gym it is (scan the QR or type the code). Then the newest journey opens with "Become a member" and "Ask the desk to add me". No second WhatsApp message. |
| Found on the way | If the phone closes the app while WhatsApp is open, the join is lost. | The join opens again by itself. |
| F475 | "You are offline" on working Wi-Fi. | The true reason, and "Join again" when the gym removed the join. |
| F477 | After the desk adds the member, the app can stay on "You're already in". | The Workout tab opens with "Your {gym} membership is verified." |
| F474 | After a test reset, a new install can show "Welcome back". | An account that you reset opens the new member screens. The app never deletes anything of a real person. |
| F465 | Too many people on the gym Wi-Fi: "That did not work. Try again." | The app says why, and says to switch to mobile data. |
| F394, I22, G27 | A start screen can spin for ever; the iPhone number pad has no "Done"; "Skip for now" asks setup questions. | A way out after 15 seconds; "Done" on each number pad; "Skip for now" opens the Workout tab. |

**Who sees what**

| Who | What they see |
|---|---|
| New member who came by the QR, on any phone | The join screen of that gym, also when Play answers late |
| New member whose gym is not known | "Find your gym", then the same join screen |
| Member whose number is not on the list | "Become a member" and "Ask the desk to add me", from every start |
| Member who already is in a gym | No change |
| Desk | An instant alert "{name} joined your gym", which says if the number is on the list |

**Other side**

| Action | Who must know | How and how fast |
|---|---|---|
| A member joins in the app, from any start | Desk | Bell and push, in about 2 minutes (the Admin chat builds it) |
| A member asks to be added | Desk | The same alert as now, in about 1 minute |
| The desk adds the member | Member | Workout tab with the verified card, within 10 seconds of opening the app |

**One default changes (my decision, you can say no):** sometimes Google Play gives the gym but not the time of the scan. Today the app then drops the gym. After this change, a phone that is just set up opens "Join {gym}", with "Not your gym? Other ways to start". A phone that is already set up only gets a card on the Gym tab. A scan that we know is old is still ignored, as you asked on 10 Dec.

**No new screen.** Three known cards get buttons that we already have, and new words.

**Not proven yet:** what really happened on the Oppo phone and on that iPhone. The fix closes every way in the code that can lose the gym. Only a real install from the store proves the last part, so each phone gets one 2-minute check for you. Nobody waits for it.

**Questions for you:** none.

## Mentor view

- Right problem: yes. A member at the desk who cannot join is the worst first minute that we can have.
- Root of all three: the gym code is treated as "nice to have". It must be kept until it is used or refused.
- Better than more screens: one engine for every join. Today a join from "Find my gym" takes an older side path that hides a refused link. This plan sends it through the same engine, so every start gets the same cards and the desk gets the same alert.
- Do not build: a search for gyms by name. It shows strangers which gyms use MettleUp, it needs a new screen, and the code and the QR do the same work.
- Do not build: a sign on the Workout tab that asks to verify. On 19 Dec you decided that every way out of the welcome opens the Workout tab with no verify ask. That stays.
- Risk: "Find your gym" shows one time to an iPhone member who has no gym. Its words are true for them too, and "Skip" is one tap.
- Recommendation: land it in four parts, A to D, in this order. Each part is safe alone.

## Root cause

**F481: iPhone skipped the journey.** What he saw: after Apple sign-in the Workout tab opened, with no onboarding. Stage: plan, the proof of the journey. Why: the plan gym-links-open-the-app (tasks.md:320) named two iPhone tests as proof of "the code is lost after a TestFlight install". Both tests start with "Use without an account" and open the end screen by a link inside the app (ios-gate-qr.yaml:115, ios-r1060-door-light.yaml:152). No iPhone test signs in with no gym code. The task that asked for the right walk (onboarding-signup-fixes 2.2) was never done. Type: JOURNEY-NOT-WALKED (repeat, 22 Dec). The TRIP-FAKED fix of 16 Dec did not catch it, because that fix is a sentence for the reader of a plan, and no machine reads the test itself. Stage fix: one data file of all starts, and the flow lint refuses a start whose proof begins inside the app. Re-run: the lint refuses both old tests by name.

**F482: the Gym tab holds an older journey.** What he saw: number only, no "Become a member", no "Ask the desk", and no alert at the desk. Stage: plan, connected journeys. Why: desk-adds-missing-member built the new cards for a member who is already joined, and never listed the starts that know no gym. Type: JOURNEY-NOT-WALKED (same type, same fix). The late alert is OTHER-SIDE-NOT-ASKED: the plan wrote "as today", and nobody looked how fast today is. Re-run: the start table has a row "Gym tab, number on no list", and its old end has no desk column, so it is flagged.

**F483: Android lost the gym.** What he saw: opened from the home screen, the app started as if there was no QR. Stage: plan of R-966 ("the read mark is written as before") and build of R-917 (planned: a late code waits; built: it is dropped). Why: a failed or empty answer was counted as "read", and the tests' fake Play never fails. Type: FAILURE-MARKED-AS-DONE (new). Stage fix: the same start table; the row "opened from the icon" needs a flow with a late and a failed answer. Re-run: uat-rel-r966-referrer.yaml opens the app with a link, so it is refused for that row.

**F474, F475, F477 and the "Welcome back" journey.** The root causes of 22 Dec stand: join-answer-fixes, proposal.md, "Root cause" (types TEST-APP-DIFFERS-FROM-REAL-APP, ERROR-STATE-MISNAMED, JOURNEY-END-NOT-PLANNED, JOURNEY-NOT-WALKED). Their stage fix is the same start table, now a data file that a machine reads.

## Agreed-behaviour lock

- "the iPhone journey started with QR scan... After the Apple sign-in, it just landed directly in the workout tab" (23 Dec 2026, F481): a start that knows no gym asks for it.
- Gym tab: always the newest verification journey, also when a member did not come through the QR (his title of F482, 23 Dec 2026).
- "the admin app did not receive any sort of notification about anyone joining the app" (23 Dec 2026, F482).
- "launched the app from the app drawer or from the home screen... lost the QR journey completely" (23 Dec 2026, F483).
- "After Sign in process or skipping the sign in process still landing to GYM section and not workout section" (19 Dec 2026, R-1103 #1): every way out of the welcome opens the Workout tab, with no verify ask. "Find your gym" on iPhone is not a verify ask after a skip: it is the lost start of the journey, shown once.
- F358 (his test, 10 Dec 2026): a gym link tapped long before the install never opens "Join {gym}".
- "I still don't understand the purpose of the gym code. On this screen at least." (5 Dec 2026): the code is an option under a button, never a headline.
- "keep it one QR" (1 Dec 2026, R-781): "You're already in" keeps "Check in now".
- A finished verify opens the Workout tab with the verified card (F445). A verify from the Gym tab ends on the Gym tab.
- A waiting request says "Refresh", never "Try again" (R-1103 #5).
- "Maybe it just directly opens the add a member screen." (22 Dec 2026, F478): built by the Admin chat.
- A member VERIFIES with WhatsApp (words rule); "check" is never used for it.

## Scope

Roles: member, desk staff, owner. Trainer and HQ: no change. Surfaces: Android app, iPhone app, the web join page (2 lines of words). The gym panel and the database part of the alert, F476, F478 and F479: the Admin chat (migration 0175). The Android QR page (F480): the Websites chat, change phone-in-computer-mode. Watches: a join never starts there.

Out of scope: a search by gym name; the look of the join screen; push for members.

Removals: none. "Recommend MettleUp to my gym", "Try another number" and "Not now" stay.

Changed default: a gym link with no known tap time, on an install that is less than 7 days old, now opens the join on the welcome, and gives a card on the Gym tab in a set-up app (before: ignored). A known old tap is still ignored (F358).

Groups, each lands alone, in this order: **A** never lose the gym (tasks 1 to 3). **B** one journey (tasks 4 and 5). **C** true answers and landing (task 6). **D** welcome back and first-day wave 2 (tasks 7 and 8). This change replaces groups B and C of join-answer-fixes and section 5 of first-day-fixes; do not build those there.

## Gate

- Lane: Full
- Chat: local sub-manager chat Mobile Apps, ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test and new members at the gym launch (23 Dec 2026)
- Critic review: goldfish-critic, 23 Dec 2026, 19 findings (3 serious, 9 must fix, 6 should fix, 1 small): all 19 fixed in the plan (review.md)
- Preview: no: his message of 23 Dec 2026, 17:23 IST puts these fixes into the main code; the evening Preview build of main shows them to him, and nothing waits for it
- No new design: no new screen, card or pop-up; three known cards get buttons that the Gym tab already has, and new words
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
