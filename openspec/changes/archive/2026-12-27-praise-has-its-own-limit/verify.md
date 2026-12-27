# Verify: praise-has-its-own-limit (R-1251)

Fresh verifier (did not build it), 25 Dec 2026, 19:45 to 20:15 IST. Commit c29d09e51, GitHub run 51793409350 (second try, green). The big totals of this run: panel unit tests 4285 of 4285, server tests 775 of 775, HQ tests 535 of 535, browser tests green in all three journeys jobs, database checks "RESULT PASS".

"Page test" = a small throw-away test of tonight on the laptop, in %TEMP%/verify2200. It draws the REAL page code of c29d09e51 on a pretend page with a pretend server. It is not a browser: it proves words, buttons and counts, not the look.

"DB" = supabase/tests/0198_praise_own_limit.sql, job "database" of this run: RESULT PASS (41 checks). Its labels are in brackets. 0025, 0038, 0042, 0047, 0048, 0106, 0140 and 0196 are green too. These rows hold only when the file 0198 is live.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | the gym is closed after ten times "Well done" | PASS | DB (1praised, 1closed): the message goes, not quiet, pop-up job due; messages.test R-1251: the panel does not refuse it |
| 2 | praise after the gym's ten messages | PASS | DB (2full, 2eleventh, 2praiseAfter); planExecute.test "R-1251: after 10 messages ..." |
| 3 | the third and fourth challenge winner | PASS | DB (7winners: four pop-up jobs due; 7tenth: the 8th message to everyone after the 2 still goes) |
| 4 | a third personal message to one member | PASS | DB (3third, 3takenBack: ordinary; 2sameThird: TOO_MANY); messages.test: the words of TOO_MANY as before |
| 5 | the fifty-first personal message of a gym | PASS | DB (6fiftieth apart, 6next ordinary) |
| 6 | the next day | PASS | DB (3nextDay, 6bBefore, 6bAt: the India midnight to the second) |
| 7 | a member who left the gym | PASS | DB (4left, 2left: NO_ONE, also after the 10); r534-training-progress-uat.spec: "This member is not on the MettleUp app any more.", nothing sent |
| 8 | the panel is new and the server is old | PASS | messages.test R-1251 (no mark: the old count and line); planExecute.test: refused before 0198; messages.spec J35c: the old line on the page |
| 9 | the list of sent messages | PASS | "To one member" on praise: picture assistant-r1253-04. DB (6list): the timed message stays after 100 marked ones. Page test msg.vt.tsx: a message with the mark "prize" says "Challenge prize", one with the mark "person" says "To one member" |
| 10 | still works: messages to all members | PASS | DB (2second with, 2third and 2full without a pop-up, 2eleventh refused) |
| 11 | still works: offers, timed and group messages | PASS | DB (4group, 4timed, 4offer, 4reminder count; 4offerTwo: OFFER_TODAY) |
| 12 | still works: giving challenge prizes | PASS | 0048_security_fixes.sql (7e, 7h: the end date moves once, one message); DB (7once) |
| 13 | still works: the same send tried again | PASS | DB (5again: the same message; 5onePlace: one place used) |
| 14 | still works: the member's inbox and notification switches | PASS | DB (5inbox): the inbox has both messages and no new key, so an app cannot see a difference. The switch is on the phone: noticePush.test "takes the pop-up away with the switch off ..." and r501FrontPush.test "not for this phone (... the switch off): nothing posted", green in the job "mobile". No test sends a marked message to a phone with the switch off in one go |

The old small find is repaired: a group with only one app member does not say "To one member" any more (messages.test "the label says To one member only when nobody else was meant").

The finds of review.md: all are answered in the code of c29d09e51, except the words of find 1: the help article and ADMIN_NEWS do not say yet that the first 2 personal messages stand outside the 10. That is on purpose (tasks.md 4.1: only after 0198 is live).

LIVE LATER (tasks.md 4.2, not a scenario): in the test gym, "Well done" to 3 members, then one message to everyone; each phone shows a pop-up.

Counts: 14 PASS, 0 NOT PROVEN, 0 FAIL, 0 LIVE LATER.

## Live

27 Dec 2026, about 01:07 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): 0198 is live since 25 Dec 2026, 22:07 IST, and was read back. Not tried live: the messages and the pop-ups, because writes on the live panel are closed; the database test (41 checks) proves them. The line in the owners' news was forgotten in that deploy; it stands in the next panel change (R-1329, commit cd5dde623).
