# found-member-gets-linked: a verified member is linked to her gym also after a bad connection, and the terms page stays in front (audit D-69, F348)

## Mentor view

- Right problem: yes. The member did her part: she sent the WhatsApp message. When the gym's answer is lost, the app asks her for the same message again, or says nothing and shows no plan.
- What we should not build: a second system for "try again". The app has one already (it repeats work that could not be sent). This plan gives it one more kind of work.
- What we should not keep: the WhatsApp proof on the phone's storage. It stays in memory only, as today. So after the app is closed she verifies once more. That is rare, and it is the safe side.
- Not in this plan: linking a phone sign-in after every kind of join (R-812, answer Q1). This plan does not change who can be linked. It only repeats a try that failed.
- F348 is small and belongs here: both are "she joined, and the app lost a step".
- Cost: no money, no database change, no server change, no new page.
- My recommendation: build it.

## Owner summary

**Your words (3 Dec 2026, R-812 Q2):** "if it's some temporary unresolved / unidentified issue then we let them retry then and there or later - but if we know the clear reason then we act accordingly".

**My view:** do it now. It is the last step of a join, and a member who fails here sees no plan.

| # | Today | After |
|---|---|---|
| 1 | You verify with WhatsApp, and the connection drops at that moment. The app says "We could not verify your number. Please try again." A tap opens WhatsApp for a second message | The app says "We could not reach your gym. We will keep trying. You can also tap the button to try now." It tries again by itself, and a tap needs no second message (15 minutes long) |
| 2 | The link went through, but the answer was lost. The app may still call it a failure | The app reads your membership first, and lets you in |
| 3 | You join a gym that "Find my gym" found, and the link fails. The app says nothing and never tries again | It tries again by itself. Then the Workout tab shows "Your Iron Paradise membership is verified." |
| 4 | You tap "Join" on the card "Iron Paradise added you", and the link fails. The app never tries again | It tries again by itself while the app is open, for up to 30 days |
| 5 | The number is not on the gym's list | No repeated tries. The page says it and offers the front desk, as now |
| 6 | The new terms page is open, and the page "Join this gym" covers it (your find, 8 Dec) | The terms page stays until you tap Continue or go back. Then the join page opens |

| Who | Sees | Can do |
|---|---|---|
| Member whose link failed for a moment | the new line, then the app opens or the "verified" card comes | wait, or tap to try now |
| Member who is not on the list | the same page as now | ask the front desk |
| Member with new terms and a gym link | the terms page, then the join page | answer both, one after the other |
| Gym desk | the member is linked, some seconds or minutes later than she joined | nothing more |

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| A later try links her | the member | Workout tab | the "verified" card, as now | at once after the try |
| A later try links her | the gym's desk | the members list in the admin app | no message, as for each link today | the next time the list loads |

**Questions for you:** none.

## What changes

Member app only, Android and iPhone, the same code. Goes away for users: nothing. No change: admin app, HQ, gym server, database, watches. An older app version works as it does today, because the server does not change.

## The faults are still there (read on 24 Dec 2026)

Paths under apps/mobile/src. "Join branch" is build/join-answers at 491281aa1, on which this plan is built. "Main" is origin/main on that day.

| Fault | Join branch | Main |
|---|---|---|
| Verify page: the proof is dropped before its one try, so the next tap opens WhatsApp | onboarding/gymFirstApi.ts:1062 | onboarding/gymFirstApi.ts:766 |
| "Find my gym" join: the proof is dropped before its one try, and a failure is only logged | shop/findGymApi.ts:209 | shop/findGymApi.ts:106 |
| "Your gym added you" card: the same | shop/gymAddedYouApi.ts:239 | shop/gymAddedYouApi.ts:239 |
| A join page is opened with no look at the terms page | app/_layout.tsx:135 (from three places) | app/_layout.tsx:129 and 520 |
| A tapped link opens its page over the terms page | app/+native-intent.tsx | the same file |

**F348 can happen, proven by reading.** The terms page opens as soon as its check is done (shop/termsTickRun.ts:212). A gym code from Google Play opens the join page one second after Play's answer (app/_layout.tsx, keepPlayCode, case 'switch'). None of the two asks about the other. An update from Google Play brings both at the same time, which is the owner's case: "Switch to" came over the terms page. "Stay at" then replaces only the join page's own place and goes to the Gym tab (shop/InviteScreen.tsx:332), so the terms page is not in front again. A second way: the terms page is open, she leaves the app, scans the gym's QR code, and the link opens the join page over it; the check on return does nothing because the terms page counts as "showing" (termsTickRun.ts:155).

## What of R-812 is built

Nothing in the app: no kept "link owed" work exists. Built since, and used here: the outbox (src/lib/outbox.ts, R-764) with its tries after 30 seconds, 2, 8 and 32 minutes, then each hour, at each return to the app, when the internet is back, and its end after 30 days.

His answers of 3 Dec 2026 that this plan follows: Q2 (retry a temporary failure, up to 30 days; stop at once at a clear reason), and "no number and no proof are kept". Not in this plan: Q1, Q6 (they belong together), Q4 (the button "Verify gym membership" on the "Check in once" card) and the table of words in section 15.3. They stay on card R-812.

## Not in this plan

| What | Reason |
|---|---|
| D-50 (docs/designs/R-811.md) | waits for the owner's answers Q1 to Q6 |
| R-876, the faint waiting dot and the repeated lines on the phone sign-in page | repaired already on build/next-apps: the wait shows a spinner in the accent colour, and "Your number is verified" and "We only use your number" are gone from the words (onboarding/phoneSignIn.ts, SIGN_IN) |
| The tap on a pop-up while the terms page is open | she asked for that page herself; F348 is about pages that open by themselves or by a gym link |
| A terms check that ends after the join page opened | the terms page then comes on top, and the join page waits under it: the right order already |

## Root cause

- F348, the owner's find of 8 Dec 2026 at the gym. The terms page was pushed away and did not come back. Stage that missed it: the user states of R-917 and R-912 (the gym code from Google Play). Why: each page that opens at the start was planned alone, and no rule asked "what else opens at the same moment?". Type: TWO-START-PAGES-NO-ORDER. Repair of the stage: the plan of a page that opens by itself lists each other page that opens by itself, with the order. Proof: with this question, R-912 has no answer for "an update brings new terms and a gym code", so the stage flags it.
- D-69, our audit of 26 Nov 2026. Stage: the user states of 0068 ("Find my gym"). Why: "slow network" was planned for the search and not for the link after it. Type: PLAN-STATE-MISSING, a known type.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | Retry a temporary failure then and there or later; act on a clear reason | R-812 Q2, 3 Dec 2026 | A lost answer is tried again; A clear answer stops the tries |
| L2 | "Let's just tell the person that we couldn't verify your phone number with this gym. Please contact the front desk." | R-812 OQ1, 3 Dec 2026 | A clear answer stops the tries (the page of today stays) |
| L3 | The proof is never written to the phone | R-812 section 3, step 1 | The proof stays in memory |
| L4 | The "verified" card shows only when this gym was really linked | F445, 18 Dec 2026 | A lost answer is tried again |
| L5 | The terms page closes with all its copies, and never opens twice | R-908, 5 Dec 2026 | The terms page comes first |
| L6 | A gym code from Google Play never opens over a workout | join-one-journey A2 | still works: a gym code during a workout |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test (F348) and my find (audit D-69)
- Critic review: review.md, 24 Dec 2026, 07:35 IST; each of its 11 points is answered there
- Preview: no: one line of words and behaviour with the same layout; his words of 23 Dec 2026 leave these to me
- No new design: no new screen, card or page; one line of words changes in its present place
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
