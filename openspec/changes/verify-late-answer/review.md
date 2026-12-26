# Review of the plan verify-late-answer (R-1329)

Fresh critic (goldfish-critic), 26 Dec 2026, 21:07. It read the plan and the code; it ran nothing.
Verdict: REPAIR THE PLAN BEFORE THE BUILD. Status: all 12 answered in the plan, 26 Dec 2026, 22:55 (see "Answers").

## Serious
1. The panel can wait forever at 0:00 (design.md:36, WhatsAppVerify.tsx:281-318). A question leaves at 9:59.9, "waiting" comes back at 10:00.2, no timer is set: the late question is never asked. Repair: stop the timer only after the late question itself was asked. Test a question that crosses the end.
2. A tap on "Verify with WhatsApp" during the late question breaks Forgot PIN (design.md:37, ForgotPin.tsx:161-174, 263, 296; SignInForms.tsx:239). A: the old good answer lands, then the new start answers: PIN boxes with no Save and no Back. B: no internet, the start fails and throws the old id away. Repair: ignore old answers while a start runs; keep the old `begun` when a start fails. Test both on both forms.
3. One late question with no retry leaves the weak-signal fault. Panel: the answer of the late question is lost, no new timer, the proof is gone after 2 minutes; a return or `online` in the 15 seconds is swallowed by `asking` (line 287). Join page: after a lost late answer a return asks nothing (join-online.html:1169, 1225 need `timer`). Repair: after NO answer ask again for 2 minutes while visible; after a REAL answer stop; a return ends the hanging question and asks at once. The same on the join page.

## Medium
4. "Always gone within 30 minutes" is true only when each job runs on time (17+2+10 = 29; one missed run = 39; worker.js:225-228 only logs; hq/cleanupWatch.js:25 looks only for 4 days). Repair: also run `emptyGivenProofs` from start() and status(), an HQ alarm for boxes older than 30 minutes, drop "always".
5. "As before" is wrong: before R-1325 an unfetched number stayed 2 days and the app looks until 60 minutes (gymFirst.ts:159). A member back at minute 40 verifies again. Message in minute 1: R-1325 allows minute 15 to 25, this plan 18. Repair: proposal.md:17 and the owner summary say it.
6. The tests do not prove the repair. 1.1 is green on the old server: put the message in minute 0, run the job at minute 16, then ask; plain numbers, no import of KEEP_MS. 1.5 passes on the old panel; "a new code meanwhile" has no test. "The late case at minute 26": name the reload case (selfjoin-uat:405), not the hidden-page case (:380).
7. The app requirement (spec.md:66-71) belongs to R-1341, else this change cannot be archived alone.
8. A reload of the panel is missing in the owner's table: the panel keeps the id only in memory, so that owner sends a second message. Add the row.
9. Shared desk computer: with 17 minutes, whoever opens the Forgot PIN tab by minute 26 can set the owner's PIN (today dead after minute 10). Write the risk, or give `pin` a shorter time.

## Small
10. "Sent in time" = "arrived in time" (phoneInbound.js:441).
11. The new UPDATE in status() needs `AND proof_at IS NULL`.
12. Left open for the builder: is a late 503 "no answer"; the ADMIN_NEWS text; promises.json lines 50 and 467 ("about 12 minutes"); old "5 minutes" comments (join-online.html:1123, 1216).

## Checked and right
Old worst case 37 minutes, new 29 with jobs on time; verified_at is written with the box, never after `end`; a stranger with only the number gets nothing; HQ backups leave this table out; the app's 15 seconds and 60 minutes; the privacy text says 30 minutes. Not checked: the proof check of the gym server, and what is live now.

## Answers (Websites, 26 Dec 2026)
1. TAKEN: design, late question, rule 7; test "crosses the end" on both forms.
2. TAKEN, one part other than the critic wrote: when the old good answer comes while a new start runs, the good answer WINS (the person sends no second message), and the start is dropped. A failed start keeps the old card. Tests on both forms.
3. TAKEN: rules 2 to 5, the same on the join page.
4. TAKEN: start() empties too; HQ tells us at 60 minutes (one missed job makes 39); "always" is gone. Not in status(): it would add one write question to each poll.
5. TAKEN: owner summary and the table say what was longer before.
6. TAKEN: tasks 1.1, 1.6, 1.7.
7. TAKEN: the app requirement is out of this spec; it belongs to R-1341.
8. TAKEN: a row in the owner's table.
9. TAKEN: a new PIN has 10 minutes after the message, on the server and on the page; the risk is written.
10. TAKEN: "arrived" everywhere in the clock; the message time of WhatsApp is not used.
11. TAKEN.
12. TAKEN: a late 503 is no answer; the news text; the two promises; the comments.

# Second review (short), 26 Dec 2026, 22:55

Fresh critic, plan and code read by hand. Verdict: NOT READY; finds 1 to 5 need text repairs, then no third review. All 11 are TAKEN:
1. `lateFrom = 0` switched the late questions off in the panel: `schedule()` now has a rule for 0, and `wake()` does not set it back within 1 second.
2. Join page: a return with the timer still running asked nothing: the late time is now looked at first.
3. After a good new start the card still said "This code has run out" (live today): `key={begun.start.id}`.
4. `busy` stayed open: `finally` only for the own turn; "Use a different number" frees the buttons.
5. Join page: the green tick and then an answer of the new start: `if (proofOk()) return;`.
6. The 5 seconds start at the first late question, in the rule and in the spec.
7. The 5-second timer does nothing after a final answer.
8. Join page after 17 minutes: "Time ran out" shows.
9. 0 rows changed at minute 17: read again, `sameProof`.
10. The row about a fast clock is right now.
11. "0:00 more minutes" for 5 seconds on a computer: accepted, written.
Right: nobody gets a wrong person's proof; no page asks for ever; the 10 minutes for a PIN fit on both sides.

# Review of the code (26 Dec 2026, 23:35)

Fresh reader of the plan and of the whole diff; it ran nothing. Verdict: nothing blocks the landing; no way to get another person's proof. 8 finds:

| # | Find | Answer |
|---|---|---|
| 1 | No test of the join page asks again without a return of the person, stops after 2 minutes, or gets a server fault in the late time | 2 new tests without any return event (89a979972) |
| 2 | "Time ran out" of the old code can stand above a fresh code on the join page | a new code takes the line away; test (89a979972) |
| 3 | After a reload in the late time the join page can stay silent | the condition is gone; test (89a979972) |
| 4 | "Back after 3 minutes" helps only when the question never reached the server | said in the spec, the design and the test names; the 2 minutes stay |
| 5 | A start that hangs has no time limit (as before) | later, tasks.md: a short end can lead to "too soon" |
| 6 | WhatsApp can open for a start that the person dropped | it stays closed; test (89a979972) |
| 7 | HQ can miss a stopped 10-minute job in a narrow case | later, tasks.md |
| 8 | One line of a test was always true | it is computed from the code and the cron line (b4f3e89da) |

## After the first proof paper (27 Dec 2026)

A fresh reader proved 21 of 24 scenarios and found one small fault: on the join page a start that hangs still put up a code
for the old number, also when the person had typed another one. A person who sent that code never got the green tick.
Repaired, with a test. The 3 rows with a missing part got their tests. One sentence of the spec said too much; repaired.
