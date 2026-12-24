# Verify: records-stay-guarded (F552, R-1224)

Fresh verifier, 24 Dec 2026, 05:10 IST, on commit 298ce97c1. Each named test was opened and read. Nothing of this plan is live yet.

Short names for the proof:

- **CI** = run 51460357725, on commit b65e07d1b. From there to 298ce97c1 no code of this plan changed. Red only in "panel" (`appLink.test.mjs:407`, a comment in invite.ts) and "check" (`test_release_notes_check.py:213`, a phone tag). On 298ce97c1 the second is green (27 of 27, run here). For the first, the patterns of the test were tried on the three files and find nothing; the test itself needs CI.
- **db** = supabase/tests/0179_records_stay_guarded.sql, a real Postgres after all migrations: PASS, 41 checks. "db 3" is its check number.
- **drill** = scripts/backup/ci_drill.sh: copy, wipe, restore, compare. Two rounds, in pieces (0188) and whole: PASS.
- **unit** = apps/dashboard/test/crm: gymAlerts, alertInbox (39), hqAccess (5), accessWords (9), all green.
- **r1224** = apps/dashboard/e2e/r1003-uat.spec.mjs, test "R-1224 pictures", green on a stand-in server. Pictures r1224-01 and r1224-02 were looked at.
- **web copy** = deploy/hq/backup.test.mjs and scripts/backup/restore.test.mjs, green.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | HQ opens emergency access | The rule is proven: db 1 (urgent line, minutes, gym, owners), db 3 (pop-up with its own title to the owner's browser only), r1224-01. "Within about a minute" on a real device needs the live server. Live look: task 2.2 on Crispy Curves, 15 minutes, picture of the bell and of the pop-up, with both times | LIVE LATER |
| 2 | The alert cannot be saved | db 10: the opening is refused, no grant is left, the records answer NO_ACCESS. HQ's words: hq.test "a refusal comes back as its code", logic.test "every refusal has plain words; an unknown one has a safe sentence"; app.js `action` and `fail` read. No test taps this button with a fault | PASS |
| 3 | The desk and trainers | db 2 (desk, trainer, another gym: empty bell), db 3 (the desk's browser gets no pop-up) | PASS |
| 4 | Opened two times | db 6: two rows for the gym on one day; gymAlerts "opened two times" | PASS |
| 5 | The owner opens the access | db 4: no alert, the list holds both windows; hqAccess "you opened it" | PASS |
| 6 | Still works: open and close | db 5 (NEED_REASON, INVALID two times, GONE, no new alert), db 6 (audit log), db 7 (closed early) | PASS |
| 7 | Still works: another alert | db 3 (a shop order keeps "MettleUp: news from your members"); 0076 (70 checks) and 0098 (58) green; gymAlerts "one new alert" | PASS |
| 8 | A group of gyms | db 1: one row in each branch with the opened gym's name; the other branch reads "Open that gym to see why, under MettleUp access" | PASS |
| 9 | Opened and nobody looked | hqAccess, grantLine with reason "a suspected data leak" and nothing looked at | PASS |
| 10 | Not opened for a week | db 8 (8 days: in the bell, History empty); alertInbox "it counts until this person opens it" | PASS |
| 11 | The owner opens the alert | db 9 (History, number 1, the second owner still sees it); r1224 (Help and feedback opens, number 2 to 1, "Seen" also after a reload); picture r1224-02 | PASS |
| 12 | Together with other news | gymAlerts "with news from members: its title and its line first" | PASS |
| 13 | Still works: PIN alert | db 9 (the PIN job stays in the bell after it was opened); 0121 and 0156 green; r1224-01 shows it | PASS |
| 14 | The card, Settings and the home page | accessWords reads the real files: card, Settings, home page in English and Hindi; the agreement keeps its words. Card and Settings have no Hinglish text for this, so Hinglish shows the English words, as before | PASS |
| 15 | The nightly copy | db 11 (tables, counts, b64, text, base64, hex, leftOut); drill, the same on both ways of the copy; web copy "leaves out the sign-in codes" | PASS |
| 16 | A new table with a secret | db 12 reads every column name and is red for one that is not on its list. It was never seen red in a run; read only | PASS |
| 17 | Still works: nightly copy | Proven: db 11 (every other table, 8 s limit), 0052 (131 checks), 0169 (17), hq-backup-uat. "The nightly job runs" and "HQ shows it as good" need a real night. Live look: task 2.3, the first copy after 0179 in HQ, and its `leftOut` names (keys only) | LIVE LATER |
| 18 | Restore | drill: 125 tables and lists identical, no PIN, no code, no open sign-in; the steps are printed (in the log) | PASS |
| 19 | Restore into a database that has rows there | drill: one PIN left behind stops it, the message names the table, nothing is written. The table of codes uses the same loop (restore.test, order of the SQL); not tried by itself | PASS |
| 20 | Still works: Forgot PIN after a restore | drill: person of 100 days, last seen 7 days ago, new PIN stored | PASS |
| 21 | Still works: same account after a restore | drill: same id, not created again, workout there | PASS |
| 22 | Still works: old copy | drill: a copy without `leftOut`, with one PIN and one code: all rows back | PASS |
| 23 | Still works: PIN | 0178 test, check 9 (a right PIN signs in; 0179 is applied there too). The scenario says "on the live server". Live look: after 0179 an owner of Crispy Curves signs in with a PIN | LIVE LATER |

PASS 20, NOT PROVEN 0, LIVE LATER 3.

## Finds

1. Small. tasks.md still says "Red: not run yet" and "Green: not run yet" for 1.1, 1.2, 1.3 and 1.8. Green is proven now (CI). The red of the database tests was never run, only read.
2. Small. Design A8 wants the emergency sentence at two places of deploy/panel/helpArticles.js. It is at line 1095, not at line 499 ("lists each time MettleUp opened your records"). Line 499 is true, so no scenario fails.
