# Verify: owner-sees-every-look (R-1250)

Fresh verifier (did not build it), 25 Dec 2026, 19:45 to 20:15 IST. Commit c29d09e51, GitHub run 51793409350 (second try, green). The big totals of this run: panel unit tests 4285 of 4285, server tests 775 of 775, HQ tests 535 of 535, browser tests green in all three journeys jobs, database checks "RESULT PASS".

"Page test" = a small throw-away test of tonight on the laptop, in %TEMP%/verify2200. It draws the REAL page code of c29d09e51 on a pretend page with a pretend server. It is not a browser: it proves words, buttons and counts, not the look.

J51a to J51e = forgeaccess.spec.mjs, job "journeys (2 of 3)", all green. Unit tests: hqAccess.test 9, accessWords.test 15, hinglish.test 17, all green. Pictures r1250-01, 02, 04 and 05 were looked at tonight.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | an owner reads what is not listed | PASS | J51c (with entries) and J51d (no support look) read the full sentence; pictures r1250-02, 03, 05: it stands under the list |
| 2 | no support look | PASS | J51d: the exact line first, then "15 Oct, 09:00: MettleUp updated your plan."; picture r1250-05 shows the same |
| 3 | the server also sends direct reads | PASS | hqAccess.test "direct reads that a server sends make no line ..."; the sentence: row 1 |
| 4 | the list is at its limit | PASS | J51d: 100 openings, the last line is the sentence; hqAccess.test "older entries can exist only ...": 100 and 50 yes, 99 and 49 no |
| 5 | the panel is in Hinglish | PASS | hinglish.test holds every word of the card; picture r1250-04: intro, button and last sentence in Hinglish, the lines in English. Page test page.vt.tsx: after a failed read in Hinglish the error is English ("Can’t reach the internet. Check the connection and try again."), the button is "Phir se try karo" |
| 6 | support looks and other actions | PASS | J51c: 16 Oct look, 15 Oct plan, 14 Oct emergency, in this order; picture r1250-02 |
| 7 | another year, and midnight | PASS | hqAccess.test "midnight reads 00:05, and another year is named" |
| 8 | the list loads | PASS | Page test page.vt.tsx: while the server is silent the card says "Loading…" and shows no list; after the answer "Loading…" is gone |
| 9 | the read fails | PASS | J51c; picture r1250-01: "Can’t reach the internet. Check the connection and try again.", "Try again", no line about support. J51e: the same after a second read |
| 10 | still works: support access opens and closes | PASS | J51a: open until 11:00, then "Support access was open 17 Oct, 10:00-10:00" |
| 11 | still works: the emergency alert leads to the card | PASS | r1003-uat.spec "R-1224 pictures ...": "See why" opens the page with the card; J51c: an emergency line with its reason. Two halves, two tests |
| 12 | still works: the free trial line | PASS | trial.spec J97a: 41 days, 7 days, ended, and no line with a plan |
| 13 | still works: a paused gym reads why | PASS | J51b: the pause and "Reason: Unpaid for 3 months" |
| 14 | a demo gym or a desk person | PASS | Real browser, whole run 51794160614 on commit 793c3dbda (the same condition and the same card file as c29d09e51), access-card-states-uat.spec: J51i: the demo gym of the welcome page has no card and the server is not asked; in the sales demo (/demo) the whole page is switched off ("This works in your own gym"); J51h: the front desk has no card. Picture r1250-09-demo, read on 25 Dec 2026: no card |

## Row 14 was first a FAIL

The first reader drew the Help page alone, outside the app, and saw the card for the owner of the sales demo. In the real app that page is switched off in the sales demo, so nobody can open it there. The browser run counts more than the page test.

The finds of review.md: all are answered in the code of c29d09e51, except find 13: the line for the owners (tasks.md 2.1) is not in ADMIN_NEWS of 25 Dec.

LIVE LATER (tasks.md 2.2, not a scenario): after the deploy, open Help and feedback in the test gym and read the card.

Counts: 14 PASS, 0 NOT PROVEN, 0 FAIL, 0 LIVE LATER.

## Live

27 Dec 2026, about 01:07 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): The card "MettleUp access" was read in the live test gym: it says what the list holds, and under it "The person who runs MettleUp’s systems can also read or change records without support access. Those reads and changes are not in this list." The line in the owners' news was forgotten in that deploy; it stands in the next panel change (R-1329, commit cd5dde623).
