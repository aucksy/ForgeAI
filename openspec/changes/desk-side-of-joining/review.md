# Review of desk-side-of-joining

Round 1: goldfish-critic, 23 Dec 2026: 3 A, 7 B, 4 C. Repaired the same night with the Admin chat's decisions. Every line named below was read again in origin/main e49857354 (the same as d97beaea7 for the panel, both Workers and the database files). Nothing was run. A second round has not run.

## Findings and answers

| # | Finding | True in the code? | Answer | Where |
|---|---|---|---|---|
| A1 | A paid request that opens at "Check and save" lets the desk approve money it has not seen | **Yes.** `MemberFormSheet.tsx` 706-707, 870-873; `logic/joinPay.ts` 59-65: a test-mode payment gets no question | A paid request opens at the PLAN step, with "Received now" and "Still due". 1 x Next, then approve | proposal table; design D4, Journey A, states; spec "Paid online", new "Paid in test mode"; tasks 2.1, 3.2, 3.3 |
| A2 | Focus first uses up the right to open a window, so the repair fails in Chrome | **Yes.** Read in Chromium's source on 23 Dec: `focus()` and `openWindow()` share one right, for 10 seconds; `navigate()` needs none | New order: ask without focus (700 ms), then focus; no answer: load new, then focus; that fails: new window; that fails: focus as the last way. Tests check where the desk ends, with a stand-in that has one right | design D1, D2; spec "An old page is open", "The page cannot be moved"; tasks 1.1, 1.2 |
| A3 | A half-typed form on Today is lost without a question | **Yes.** `ui/openRequest.ts` 53-57 leaves Today for `/shop` and others | It asks whenever a form is open, except on Today with the route `/` or `/request/<id>`. The question waits until the page is visible | design D3; two new scenarios; task 1.3 |
| B1 | 8 seconds slow down check-in numbers | **Yes.** `RequestLander.tsx` 118, 149 | 3 s stay for check-in numbers, pause and renew; 8 s only for join and desk requests. Moved to slice 1b | design D6; new scenario; task 1b.2 |
| B2 | A second pop-up on phones | Suspected, as the critic says | Only on a computer (`platformOf(...) === 'computer'`, `install.ts` 95). Moved to slice 1b | design D2b; new scenario; task 1b.1 |
| B3 | "Next request" offers a person who never came | Plausible: `logic/selfJoin.ts` 125, and the rows stand newest first | The newest request of this day only; only this day is counted: "(3 from today)". Moved to slice 1b | design D5, words; scenarios "Several asked today", "Only older requests wait"; task 1b.3 |
| B4 | Tests that prove nothing or go red | **Yes.** `vitest.config.ts` has no page; `support.mjs` 1468 expects the number step; `alerts-uat` 71-81 replaces `window.Notification` | Photo test in the browser (3.2). New helper `requestOpensAt`. Full addresses stay. The pop-up test uses the real worker and Chrome's own push door | tasks 1.1, 3.2, 3.3, 1b.6 |
| B5 | After a sign-in with a one-time code only the row shows | **Yes.** `CrmApp.tsx` 162, `RequestLander.tsx` 95, 171-172 | The PIN question does not count as a form, and taps in it do not count. The request's form opens after it. "Refuted" is now only for a sign-in with a PIN | design cause 4b, D3b; new scenario; tasks 1.4, 3.2 |
| B6 | The owner summary claims too much | **Yes** | It says: "A summary of several updates still opens Today". The count is now 7 ways: slice 1 closes 4, slice 1b closes 1, 2 stay | proposal, design section 1 |
| B7 | 10 minutes is too long | Judgement | 5 minutes in the database rule, the help text and the tests. The settings lines hold no number. The 10 minutes of the busy hour (0175) stay | proposal; design D8, section 6; spec 2; tasks 4.1, 4.5, 4.6 |
| C1 | "They have not paid yet" shows only on the number step | **Yes.** `MemberFormSheet.tsx` 816-818 | It shows on the first step that opens | design D4; spec "Pay at the desk"; task 2.2 |
| C2 | The question says "form" for any open sheet | **Yes.** `kit.tsx` 1015 | Written in the plan as accepted: one more tap, nothing lost | design D3 |
| C3 | A new alert will not read "just now" | **Yes.** `logic/gymAlerts.ts` 143-147 | Written in the plan and in the owner summary: it is the time of the join, "5 min ago". The help article names the wait | design D8; proposal; spec "The time in the bell" |
| C4 | A web form still open from yesterday gives no "joined" alert at the counter | **Yes**, by our own rule D9 | Known limit: the request stands on Today and in the bell | design section 12 |

## Found while repairing

| Find | Answer |
|---|---|
| With A2's order, a load on slow internet can last longer than Chrome's 10 seconds. Then no focus works, and the tap seems dead | After 1 second of loading the open window comes to the front, and the load ends there (D1 step 4). This is more than was decided |
| A page that slept for an hour would jump to an old alert when it wakes | The message carries its time; older than 60 seconds is not taken (D1, D2) |
| "Ask the desk" opened at the plan does not say on a phone who it is for: the title is only "Add member" | One line above the first step, new words (D4, section 6) |
| At the plan the footer would say "Back", not "Cancel"; two old tests need "Cancel" | "Cancel" on the step that opened first (D4, task 2.2) |
| "Open the request now?" is wrong for a shop order or a complaint | "Open the alert now?" |
| `joinpay-uat` 609 looks only for the number step, so it would prove nothing after this change | It looks for any step (task 3.3) |
| `r978OneForm.test.ts` 106 holds the line of `Enquiries.tsx` 1223 word for word | It changes in the same task (2.2) |
| The first version named `r950-join-uat`; that file never opens this form | Taken out |
| Database number 0188 went to the Websites chat | 0189 everywhere |

## Task numbers, old and new

Old 1.4 is 1b.1; old 2.3 is 1b.2; old 2.4 is 1b.3; old 2.5 is 1b.4. New: 1.4 (PIN question), 3.3 (old browser tests), 1b.5 to 1b.7. Old 3.3 and 3.4 are now 3.4 and 3.5.

## Still open

- Real taps on a phone: only the live proof (3.5) shows them.
- A phone page that sleeps loads new after a tap, and something half typed in it is lost without a question (design section 12). Today this happens too, except for a form on Today.
- The copies of 0095, 0098 and 0151 in 0189 need their own review (task 4.6), as the critic says.
- Member-words results (tasks 3.1, 1b.5, 4.5) come here.

## Member-words, slice 1 (task 3.1, 24 Dec 2026)

One batch of 8 lines: the two lines of who asked, the question before a form closes, the two news lines, and three Hinglish twins. Gemini (gemini-4-argon) wanted each line longer, with the MettleUp app, "OK" and "Cancel" named. Result: every English line stays as design section 6 has it, because the specs quote these words. The facts hold. The two new Hinglish lines became active ("unhe member bana lijiye").

Two suggestions for the Admin chat, not built:
- The question: "You have an unfinished form open. Select "OK" to open the alert and lose what you typed, or select "Cancel" to keep your form."
- News line 1: "... It starts at the first step that still needs an answer, mostly the plan or payment."

## Member-words, slice 1b (task 1b.5, 24 Dec 2026)

The words are those of design section 6. One line is new: "You closed this request. They see it in their MettleUp app.", for a person whose app sent no name (the Admin chat approved it: the same line without the name). The facts hold.
## Fresh code review and fresh eyes, 24 Dec 2026 (read only, 40 pictures of run 51427925281)

| Find | What changed |
|---|---|
| Code, MUST: the plan waits on the device, the form closes, the request stays open: a second desk could sell again or decline | Task 3.3e (1) |
| Code: a second press after that message said the opposite; the message waited for the photo | Only "Done" is left; the message stands first |
| Eyes: after the form closed, the outlined row was above the screen | Task 3.3e (2), with a browser check that the whole row is on screen |
| Eyes: a test payment was called "Paid online"; a paid request said "Total to pay" | Task 3.3e (3) |
| Eyes, small: 9 finds on words and order (a number already on the list is said late, "Which plan do they want?" for an existing member, and others) | Backlog rows, not in this change |

Member-words, 24 Dec 2026: Gemini rewrote the 3 new lines (test payment, plan beside the bill, no internet at "Done"); facts read again, one shortened by hand.

## Design check of the finished build, 24 Dec 2026

Skills loaded first: `impeccable` (critique, operate, clarify) and `ui-ux-pro-max` (priorities 1, 2, 5, 6, 8 and its checklist). A fresh reviewer read only the real pictures. Words: the member-words rules.

| Level | Find | What we did |
|---|---|---|
| P2 | "This request is already finished." does not say whose request it was | Repaired: "Ravi's request is already finished."; with no real name, the old line |
| P3 | "Next request: Asha (2 from today)" can be read as "in two days" | Repaired: "(2 asked today)" |
| P2 | "Invite poster" stands on buttons of the page | Already repaired before this check: it stays the small round button while a button of the page is under it (F596); the pictures of this find were older |
| P2 | Asha was just added, but "Latest from your members" still says "You can add them" and counts | Only in the pretend server of the browser test: the real server marks the alert done when the request ends (0167, the done rule). The live look checks it |
| P3 | The Today tile and the round button have two different icons | Open, backlog |
| P3 | The page scrolls so far that the title of the card is hidden, and the text is close to the orange frame | Open, backlog |
| P2 | HQ, call list: "how many members it has" and "what came in last month" are things a stranger can learn at the gym | Repaired: "Ask the day the gym started on MettleUp, and its plan or last payment to MettleUp." |
