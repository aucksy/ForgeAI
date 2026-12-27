# Challenges can count visits (change id: visits-count-in-challenges, card R-1380)

Read in the code of 27 Dec 2026 (687415627). Nothing live was read. It takes the place of the old step 0091, which was never live.

## Mentor view

- **Right problem: yes.** The owner asked for it on 15 Nov 2026: "for users to get in the habit of scanning the QR code or in the habit of tracking their workouts". The workout half is live. The visit half was built, but its database step waited for a phone release.
- **Why now:** check-in by location starts. A visit then needs no tap, so a visit goal is easy to follow and honest.
- **Simpler way:** use the old step 0091. Not good: since then a later step (0105) made the rule "which person is this number" more exact. 0091 would put the old rule back.
- **What not to build:** a new screen, a points system, or a leaderboard for visits.
- **My recommendation:** a new step from today's functions with only the marked changes. The screens exist already and wake up by themselves.

## Owner summary

1. Two more ready-made challenges show on Challenges: "Check-in habit" (12 days in 30, 7 free days) and "Regular month" (20 days in 30, 10 free days). Nothing is on until the owner taps "Turn on".
2. An own challenge can also count "Visits".
3. A visit counts the same when it comes by location, by QR code, from the desk or from the door machine. Many visits on one day count as one.
4. Members see "5 of 12 visits" in the app, like the workout challenge today.
5. The owner still says Give or Skip for each winner.
6. Fingerprint doors later: they write in the same register, so they count with no new work.

**Cost.** Rs 0. One database step (0223) and one panel deploy for three changed lines of text, each on your yes. No app release: the app knows visit challenges since 0.79.0.

**Questions for you:** none now. The step itself needs your yes on the day.

Who sees what, and the other side: design.md.

## Root cause

- **What was missed:** a database step that waits gets old, because later steps change the same functions.
- **First stage that could have caught it:** the live-step list: "is a waiting step still made from the newest functions?".
- **Type:** STALE-STEP. 0097 is the same case and gets the same cure when it is wanted.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-561: ready-made challenges, one tap, nothing on by itself | readyChallenges.ts | Kept |
| R-287: the owner decides about each prize (0048) | owner_challenge_confirm | Kept |
| 0105: a shared number counts only for a person who is known for sure | _challenge_checkin_days | Kept, letter by letter |
| Workouts and kg count as before | 0037 | Kept: their sums do not change |
| 27 Dec 2026: "location, QR, desk and door counted as one visit a day" | 0223 | New, tested |

## Impact

supabase/migrations/0223_visit_challenges.sql and its test; supabase/migrations/0091_challenge_checkins.sql (empty now); apps/dashboard/src/crm/logic/{readyChallenges,challenges,whatsNew}.ts; apps/dashboard/src/crm/ui/screens/Challenges.tsx; apps/dashboard/src/crm/lang/hinglish.ts.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel's words, not the Android app
- Critic review: done 27 Dec 2026, 10 points, all answered (review.md)
- No new design: the cards and the form exist (R-561); three lines of text change
- Needs his own yes later: database step 0223 and the panel deploy
