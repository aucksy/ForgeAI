# Design: records stay guarded (F552, R-1224)

One database file: supabase/migrations/0179_support_alert_and_backup_without_keys.sql, safe to run twice, undo text in its header, test supabase/tests/0179_*.sql.

## A. The owner is told at once

A1. New alert kind `support_open`. The kind check of gym_alerts is rebuilt from the check as it stands (the block of 0167:41-60).
A2. `_alert_needs` (newest: 0156): `support_open` joins the news list ('info'). `_alert_visible` stays: audience 'owner' exists.
A3. `hq_open_emergency` (newest: 0028:219), whole body again. After the grant row it writes the alert row itself, NOT through `_alert` (that one hides a fault): kind 'support_open', ref_id and
tag from the grant id ('support:<grant_id>'), audience 'owner', urgent true, route '/feedback', line:
"MettleUp support opened your gym's records for <n> minutes, only to read. See why in Help and feedback, MettleUp access."
A fault there stops the opening: no look without the message. A gym with nobody signed up (a demo): the row is written, nobody reads it, the opening works.
A4. The push goes by the job that sends urgent alerts every minute (hq_panel_push_instant); no change there. 0175 of the Admin chat makes that function again; 0179 does not touch it.
A5. Panel (apps/dashboard/src/crm/logic): gymAlerts.ts (type and list), alertHandled.ts 'info', bellGroups.ts band 'info', verb null, and the icon or title map if one exists for each kind. A panel without the new
kind drops the row (gymAlerts.ts:111), so the panel goes live BEFORE 0179.
A6. Words on the card "MettleUp access" (ForgeAccessCard.tsx, English and Hinglish), new `intro`:
"MettleUp sees only your gym's totals (how many members, check-ins and money in all), never a member's name or number. MettleUp support can read your records when you let them, for one hour at most. In an emergency, for
example a data leak or a legal order, MettleUp can open them itself, for 60 minutes at most. You get an alert at once. Nobody can change anything, and every look is listed here."
The line in Settings.tsx (391-396) that says the same promise gets the same truth in short words, or only points to the card.
A7. HQ, the form that opens the access (apps/hq/public/app.js near 696): one line "The gym's owner gets an alert at once."
A8. News for owners: whatsNew.ts, one line, go to '/feedback'. The help article about MettleUp access, if one exists in helpArticles.js.

## B. The backup holds no PIN and no key

B1. `_hq_backup_build` (newest: 0169), whole body again: these tables are not in 'tables', 'counts' or 'b64': gym_staff_pins, phone_code_settings, gym_signin_codes. New field `leftOut`: their names. The format name stays
'mettleup-backup-2': older copies and the restore tool still work together.
B2. scripts/backup/restore.mjs: `summary` and the end of the run print the names in `leftOut` with the two steps of B3.
B3. docs/BACKUP-RESTORE.md, "Not in the copy" and the drill steps: after a restore 1. write one row in phone_code_settings (a NEW secret, the same in the Worker's PHONE_CODE_SECRET, and the owner's test codes), else no phone can be proved.
2. Nobody has a PIN: each person signs in with "Forgot PIN" and WhatsApp. The sign-ins of today come back and work.
B4. scripts/backup/ci_drill.sh: before the copy it writes one PIN row, one code row and the settings row. The copy must not hold the three table names in 'tables', nor the test hash or secret anywhere in its text. After the restore
the three tables are empty and every other table is the same.
B5. The 7 copies of the last nights still hold the old parts; they end by themselves after 7 days. No stranger was seen, so the secret is not changed now.

## Who sees what

| Person | What they see | When |
|---|---|---|
| Owner, panel closed, alerts on | a pop-up with the line of A3 | about a minute after HQ opens |
| Owner, panel open | the bell with the line; a tap opens Help and feedback with the list | at the next read, 15 to 60 seconds |
| Owner with no alerts on a device | the bell, at the next opening | then |
| Desk person, trainer, member | nothing | never |
| Aakash in HQ | the new line in the form; the opening works as before | at once |

## Other side

| One side does | The other side sees | How fast |
|---|---|---|
| HQ opens emergency access | the owner's alert and the row in the list | about 1 minute |
| HQ closes it early | the list shows the end | at the next opening of the page |
| The owner lets support look | no alert, the list as today | now |

## Impact map

| Part | Today | After | Scenario |
|---|---|---|---|
| Bell and push of all other kinds | work | not changed | still works: another alert |
| History in the bell | news moves there after 7 days | same for this kind | still works: news |
| HQ emergency access: reasons, minutes, audit log | works | same, plus the alert | still works: open and close |
| Nightly backup, the size watch, HQ's backup card | read counts and sizes | 3 tables fewer | still works: nightly copy |
| Restore of an older copy with the 3 tables | works | works | still works: old copy |
| PIN sign-in, Forgot PIN, sign-in codes | work | not touched | still works: PIN |
| 0175, 0178 (other changes) | not live | no function in common | any order |
