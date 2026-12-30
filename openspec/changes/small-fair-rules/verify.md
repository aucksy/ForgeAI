# Verify: small-fair-rules (R-1421)

Cloud run 52655150237 (30 Dec 2026, on the main code with this change): types and unit tests 4,910 of 4,910; the database test of this file 33 of 33 checks, and every older database test green; the browser tests of the trainer pages and the AI Assistant green. The one red test of that run belongs to more-rows-stay (a fault of the test, TF-606). NOT live: the file waits for its own yes.

| Scenario | Proof | Result |
| --- | --- | --- |
| S1 a new gym | 0232_small_fair_rules.sql, "1new stays new" (paused two times) and "1word in log" | PASS |
| S1b a second press | 0232_small_fair_rules.sql, "1second press": status "trial", no line in the log | PASS |
| S2 a checked gym | 0232_small_fair_rules.sql, "1checked stays" | PASS |
| S3 no line in the log | 0232_small_fair_rules.sql, "1no log" | PASS |
| S4 two desks, one class | 0232_small_fair_rules.sql, "2second desk", "2one row"; trainers-uat.spec.mjs, "R-1421: the last class goes to one desk"; picture r1421-phone-last-class read: the red box says why, the member line says "1 class already booked" | PASS |
| S5 the class is free again | 0232_small_fair_rules.sql, "2free again" | PASS |
| S6 no class left at all | 0232_small_fair_rules.sql, "2none left", "2none left again" | PASS |
| S7 the work was saved | 0232_small_fair_rules.sql, "3payment saved", "3sale saved", "3days saved", "3message sent"; planExecute.test.ts, "This was saved." | PASS |
| S8 not saved, or a part | 0232_small_fair_rules.sql, "3payment not saved", "3half", "3other days", "3days not saved", "3old panel" | PASS |

Neighbours (still works): 0065_trainer_schedule.sql 38 of 38; 0071_ai_assistant.sql 77 of 77; 0027_hq_actions.sql 64 of 64; planExecute.test.ts green.

Not proven here: the undo file was read, not run. One known gap stays (not new): a class that is marked as done while it runs still counts as booked until it ends.
