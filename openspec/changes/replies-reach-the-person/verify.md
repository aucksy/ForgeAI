# Verify: replies-reach-the-person (R-1320)

Who and when: a fresh agent that built none of this, 27 Dec 2026, 00:20 to 00:30 IST. Live commit: d76034db1 (gym panel 26 Dec 2026, 22:21 IST; HQ 21:48 IST).
In it: all code of this plan, also the repairs 12aaf49b1 and 3f9eb36e8.
Run: 51978057883 on d76034db1, all test jobs green. The card names the older run 51879995802 on 84c74adf7 (also green); I used the newer one, because it is the live commit.
PASS = I read what the test asserts, and I saw its pass line in the log. The browser tests use a pretend help box; the server tests use the real server code. I opened no picture.

Short names: **screen** = `apps/dashboard/e2e/r1320-replies-uat.spec.mjs` (15 tests green, phone 360 and computer 1280); **server** = `deploy/panel/help.test.mjs`; **panel** = `apps/dashboard/test/crm/feedback.test.ts` (34 tests green); **list** = `apps/dashboard/test/crm/helpHistory.test.ts` (9 tests green).

| # | Scenario (exact title) | Proof | Result |
|---|---|---|---|
| 1 | second device | screen, "R-1320 second device; ...": question, quick answer and reply on the second device; server, "R-1320 second device ..." | PASS |
| 2 | sign out and in again | screen, "R-1320 sign out and in again; ...": empty for the next person, complete for the first | PASS |
| 3 | questions from before the update | screen, "R-1320 questions from before the update"; server, "... and show on the second device" | PASS |
| 4 | another person of the gym | `r1123-help-person-uat.spec.mjs` (both ask, one computer, phone and computer size); server, "R-1320 another person, another branch ..." | PASS |
| 5 | another gym or branch | server, the same test; panel, "Branch switch: each branch has its own list ..." | PASS |
| 6 | a stranger asks for the list | server, "R-1320 a stranger: ...": no key, ended key, old number without the secret: nothing comes, nothing moves | PASS |
| 7 | a question on its way | panel, "a question on its way: ..." | PASS |
| 8 | the server does not answer | panel, "the server does not answer: the list and the numbers stay ..."; server, "R-1320 the gym server does not answer ..." and "R-1320 any database error ..." | PASS |
| 9 | person signs out while the list is read | screen, "R-1320 person signs out while the list is read"; panel, "the answer comes after "Sign out" ..." | PASS |
| 10 | a list costs nothing | server, "R-1320 a list costs nothing: no AI, no credit ..." | PASS |
| 11 | a question sent while the list is read | panel, "a question sent while the list is read for the first time ..." (it stays, and the next look moves it); server, the tests of rows 1 and 3 (a moved question is in the list, and the list brings the replies). No one test does all of it. | PASS |
| 12 | the answer was lost and the person taps "Send" again | panel, ""Send" again after a lost answer keeps the number of the first try ..." and "R-946: a retry ... keeps the once id ..."; `deploy/panel/helpOnce.test.mjs`, "the same once id twice: one saved question, one AI call ..." | PASS |
| 13 | a staff member's number goes to another person | server, "R-1320 a staff record gets another phone number ..." | PASS |
| 14 | two replies to one question | screen, "R-1320 two replies to one question": both, oldest first, each with its day | PASS |
| 15 | reply while the panel is open | screen, "R-1320 second device; reply while the panel is open; ...": dot, line and button after 15 minutes | PASS |
| 16 | reply while gym alerts wait | screen, "R-1320 reply while gym alerts wait; ...": the number stays 2, the dot stands left of it | PASS |
| 17 | read before, signed out, signed in again | screen, "...; read before, signed out, signed in again": quiet bell, no "New"; panel, "read at the desk, signed out ..." | PASS |
| 18 | read the reply | screen, "...; read the reply" and "R-1320 read the reply while the page is open already": the reply is on the screen with no scroll by hand, "New", then no dot and no line | PASS |
| 19 | the reply is not on the screen | screen, "R-1320 the reply is not on the screen ..." (it reads the dot; the line comes from the same list) | PASS |
| 20 | more questions than the list holds | list, "newest first, at most 30 ..." and "a full list at the desk never hides ..."; server, "R-1320 at most 30 questions ..." | PASS |
| 21 | only the bell was opened | screen, "...; only the bell was opened; ...": closed and opened again, the line is there | PASS |
| 22 | old replies on a new device | screen, "R-1320 old replies on a new device" | PASS |
| 23 | gym without sign-in, or the demo gym | screen, "R-1320 gym without sign-in: the list stays in this browser" and "R-1320 the demo gym: the list stays in this browser, and the bell says nothing of a reply": 3 of 3 green in run 51994825440 | PASS |
| 24 | question from a signed-in gym | screen, "R-1320 HQ: a question from a signed-in gym shows the code of the gym; a question of the member app shows none": 3 of 3 green in run 51994825440 | PASS |
| 25 | still works: a member's phone gets its replies | server, "still works: R-1320: a member phone gets its replies and rates its answer ..." | PASS |
| 26 | still works: the bell's number is the gym's number | screen, the same test as row 16 | PASS |
| 27 | still works: "Delete our gym" arrives in HQ | server, "still works: R-1320: "Delete our gym" arrives in HQ, and only the owner who sent it sees it under "Your questions"" (`deploy/panel/help.test.mjs`): green in run 51994825440 | PASS |
| 28 | still works: the next person at a shared computer sees nothing | screen, "R-1320 sign out and in again; ..." and `r1123-help-person-uat.spec.mjs`: after "Sign out" the browser has no question and no number of the person; panel, "Sign out: forgetHelpCopy empties every help key ..." | PASS |
| 29 | still works: AI matching of an import | `deploy/panel/aiMatch.test.mjs`, "only an owner: ..." (owner yes, front desk no, demo gym no) and "R-1320 who is asking ..." | PASS |

Count: 29 PASS. (27 December: rows 23, 24 and 27 got a new test each; the tests land with the small test repairs, R-1075.)

## Live

27 Dec 2026, 00:25 IST, public pages, read only:
- The live gym panel code holds "The MettleUp team replied to your question" and the address of the new list.
- The live privacy notice has the part "Help and feedback in the admin app".

These reads show that the code is there, not that it works for a signed-in person.

## Not proven / not seen

- The live answer 401 without a sign-in was not asked: a guard on this computer stops every such call. In the cloud it is green (server, "R-1320: the Worker sends /api/help/mine ... without a sign-in it answers 401").
- Task 3.6 is open: one question asked in the test gym, answered in HQ, and read on a second browser.

No sentence of the spec was found false.
