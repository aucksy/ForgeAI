# verify-tap-answers: the button "Verify with WhatsApp" answers where she tapped (F580)

## Owner summary

His words, 23 Dec 2026, 22:39: "when the user taps on verify with WhatsApp, the screen scrolls to the top and does not
really tell the user what's going on. And then after a few seconds, the WhatsApp suddenly opens, or that screen briefly
comes, which has a button that says open WhatsApp."

After this change:
- The page stays where it is. The button turns at once into a spinner with "Opening WhatsApp…", until WhatsApp opens.
- No other page comes in between. When she comes back from WhatsApp, the page says "Verifying your number…", as today.
- If the phone gets no answer, the words show right above the button, and the button works again.
- If the gym refuses the join after the check, the reason stays near the top, as today.
- "Open WhatsApp" shows only when WhatsApp did not open within 4 seconds.
- The same on every page that has this button, on Android and iPhone.

Nothing else changes: the terms, the sharing question, the name, the number, the join itself and "Verify later".

## Mentor view

Good ask, and worth doing before many members join: a tap that seems to do nothing makes people tap again or leave, on
the most important page of the app. My limit: only the look between the tap and WhatsApp changes. The code that joins a
gym stays as it is. A faster server answer is a different piece of work: it shortens the wait, it does not explain it.

## Root cause

1. The jump. On 7 Dec 2026 (4d55b4e17) the welcome got "go to the top when the gym of the join is set", for the moment
   when the join form gave way to the verify page. On 12 Dec 2026 (2b1c3881e, R-1023) the join began to set the gym AT
   THE TAP, before the server answers. The page stays, but the old line still goes to the top
   (`WelcomeScreen.tsx` 531-538, `gymFirstApi.ts` 568). The button with its spinner is then below the screen.
2. The silent wait. The page waits for the server (`gymFirstApi.ts` 758, at most 15 s, `findGymApi.ts` 25). The only sign
   is a small spinner in the button, whose words stay "Join and verify with WhatsApp" (`JoinQuiet.tsx` 593-598).
3. The page that flashes. When the server answers, the step is 'waiting' BEFORE WhatsApp opens (`gymFirstApi.ts` 766-781),
   so the whole page gives way to the waiting card (`joinQuiet.ts` 72, `WelcomeScreen.tsx` 1000) for the moment until
   WhatsApp covers the app.
4. The hidden words. The error line is under the number box (`JoinQuiet.tsx` 512), far above the button. The jump happens
   only on the first try (the gym is set already on the second), so a second try that fails shows nothing at the button.

v0.86.0 has the same lines (`WelcomeScreen.tsx` 522-528, `gymFirstApi.ts` 595-618; `waCheckPhase.ts`, `WaCheckWaiting.tsx`
and `PrimaryButton.tsx` are the same files). Android and iPhone share this code.

NOT PROVEN: which card he saw. The code shows "Opening WhatsApp…" with "Start again" in that moment; the card with the
button "Open WhatsApp" needs 4 seconds in front, or a phone that refused to save. No phone run has measured the times.

## How AISD missed it (self-improving protocol, size BIG)

1. First stage that could see it: Plan. `docs/designs/R-1023.md` 3c (12 Dec) goes from the tap straight to "Then the check
   starts (WhatsApp opens with the code message)", and 3e "Loading" names only the look for the gym. F422 (17 Dec, the
   same complaint) had a plan too: its scenario starts when WhatsApp opens, not at the tap (onboarding-signup-fixes,
   design D4). Its phone test `uat-1a-signup.yaml` step 4 even says "The live server answers with a code first (a second
   or two), then the card shows": it waits up to 15 s there, takes no picture and has no check.
2. Why: R-1023: no rule then. F422: wrong judgement: the time list began at the wrong moment.
3. Type: PLAN-STATE-MISSING (in the log on 16, 19 and 23 Dec, so the earlier fix, a list made by hand, did not hold).
4. Fix for the whole type, no new rule line: (a) one shared button part, so a page cannot forget the spinner, the words or
   the place of the error; (b) a unit test that finds every page that starts this check by itself and refuses a page
   without the shared part; (c) one phone test that takes a row of pictures from the tap on, with a slow answer.
5. Proof on the old case: OPEN. It closes when the unit test (b) is red on this code and green after, and when the phone
   test (c) shows the jump on this code (tasks 1.1, 2.4).

## Agreed-behaviour lock

- Join only after the number is verified; "Verify later" never joins (R-1059 D1, D8).
- Back from WhatsApp: "Verifying your number…" at once, "We have not got your message yet" after 20 s (R-658).
- WhatsApp did not open within 4 s: "Open WhatsApp" (F422). The phone refused to save: that card at once (R-972).
- One check per tap (R-972, R-974). A page that she left never opens WhatsApp.
- The verify page opens at its title (TF-032). A kept proof needs no WhatsApp: the button says "Join {gym}" (B2).

## Impact map

| Door | Page file | Jump today | After |
|---|---|---|---|
| Welcome, gym code or QR | WelcomeScreen, JoinQuiet | yes | stays |
| Welcome back, gym known | WelcomeScreen, JoinQuiet | yes | stays |
| Welcome back, no gym code | WelcomeScreen, JoinQuiet | no | stays |
| Join page in the set-up app, remembered gym card | InviteScreen, JoinQuiet | no | same |
| Switch gym | InviteScreen, VerifyMembership | no | same |
| Verify your gym membership, from the Gym tab card | verify-gym, VerifyMembership | no | same |
| Find my gym | find-gym | no | same |
| Sign in with the phone number | WelcomePhone | no | same |
| Settings, backup with the phone number | PhoneBackup | no | same |

All nine: words in the button at once, no card before WhatsApp. The cards on the Gym tab only open a page.
Neighbours that must still work: Back at each step, app closed while in WhatsApp, "Start again", a kept proof, the verified
look after Find my gym, the missing 18+ tick, the offline card, gym colours that redraw the welcome.
Not touched: server, panel, HQ, watch, database. The desk sees and gets the same as today.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test, 23 Dec 2026, 22:39 (F580)
- Critic review: done 23 Dec 2026, NOT READY, 11 points; all answered in design.md D1 to D4 (review.md)
- Preview: no: no new page and no new words; the button uses the spinner and the words that the app has
- No new design: the same button with its spinner
- Owner yes: "So here we need a bit of polish. I just want that do not break what's already working. Okay, so just please fix it accurately and test it properly." (23 Dec 2026, 22:39 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
