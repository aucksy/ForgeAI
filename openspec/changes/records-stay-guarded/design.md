# Design: records stay guarded (F552, R-1224)

One database file: supabase/migrations/0179_records_stay_guarded.sql, safe to run twice, `set lock_timeout = '3s'`, test
supabase/tests/0179_records_stay_guarded.sql. It runs after 0175 and 0178 (the branch starts from a main that has both). Where a
function below was made again by a newer file, the newest body is the base: look with `git grep -n "function public.<name>"`.

## A. The owner is told at once (pattern: `pin_reset`, 0121 and 0156)

A1. New alert kind `support_open`, added to the kind check of gym_alerts with the block of 0121:33-51.
A2. It is a job like pin_reset, not news: `_alert_needs` is not changed. So it stays in the bell until the owner opens or clears it.
A3. `hq_open_emergency` (newest: 0028:219), whole body again. After the grant row, for each gym in `public._branch_ids(p_gym)` it
inserts one row in gym_alerts itself, NOT through `_alert` (that one hides a fault): kind 'support_open', ref_id the grant id, tag
'support_open:<grant_id>', audience 'owner', urgent true, route '/feedback' (the page that holds the card "MettleUp access"), line:
"MettleUp opened the records of <gym name> for <n> minutes, only to read. See why under MettleUp access."
A fault there stops the opening: no look without the message. A gym with nobody signed up: the row is written, the opening works.
A4. The pop-up goes by the job that sends urgent alerts each minute (hq_panel_push_instant; base: the body of 0175). One change: the
title for this kind is "MettleUp: your records were opened". All other kinds keep their title.
A5. Panel (apps/dashboard/src/crm/logic): gymAlerts.ts: type, list, and in alertNotice the same title when the only new alert is this
kind; with others at the same time this alert is named first and the title is its title (never counted as "updates from your
members"). alertHandled.ts and bellGroups.ts: band 'now', verb 'See why'. Put it on the KNOWN list of alertNeedsSameList.test.ts beside pin_reset.
A panel without the new kind drops the row (gymAlerts.ts:111): no harm, only no line until the panel deploy.
A6. Words (all through the skill member-words; English, and Hinglish or Hindi where the place has it):
- ForgeAccessCard.tsx `intro`: "MettleUp sees only your gym's totals (how many members, check-ins and money in all), never a member's name or number. MettleUp support can read your records when you let them, for one hour at most. In an emergency, such as a data leak or a legal order, MettleUp can open them for up to one hour, and you get an alert here at once. Nobody at MettleUp can change your records from there. Each time is listed below."
- Settings.tsx (391-396): the same promise in one sentence, or a link to the card.
- public/home/index.html:990: "They open your member list only when you let them in, or in an emergency, for up to 1 hour." Hindi: "वे आपकी मेंबर लिस्ट तभी खोलते हैं जब आप एक्सेस दें, या इमरजेंसी में, ज़्यादा से ज़्यादा 1 घंटे के लिए।"
- public/data-agreement.html:38: after "write down why" add "The owner gets an alert in the admin app at once." New "Last updated" line. Same sentence in the Hindi copy if one exists.
A7. HQ (apps/hq/public/app.js:693, 698): "the gym owner gets an alert at once and sees your reason".
A8. News for owners (whatsNew.ts), one line, go to '/feedback'; the help article about MettleUp access, if helpArticles.js has one.

## B. The backup holds no PIN, no open sign-in, and no key that proves a number

B1. The one secret does two jobs today: it FINDS an account (hmac 'account:' and 'name:' of the number, 0099, 0143, 0171 and others) and it
SIGNS (`_phone_sig_ok`, 0061: phone proofs, caller address of 0178, question credits). We split only the signing:
- New table `phone_sign_key (id boolean primary key default true check (id), secret text not null check (length(secret) >= 32), old_ok_until timestamptz, updated_at)`, RLS on, no grants, no row made by 0179.
- `_phone_sig_ok`: a row there: it accepts that secret; it accepts the old one (phone_code_settings) only until `old_ok_until`. No row: the old one, as today.
- phone_code_settings is not touched and STAYS in the copy. It can find an account; it can no longer prove a number once step 2 is done.
B2. The panel Worker: one helper `signSecret(env)` = `env.PHONE_SIGN_SECRET || env.PHONE_CODE_SECRET`, used wherever a message for the gym server is SIGNED (phoneCode.js proofs, phoneInbound.js proofs,
joinPay.js, pageChat.js, questionCredits.js, assist.js, proxy.js). `phoneKey` and every other kept hash (D1 rows) stay on PHONE_CODE_SECRET. A test lists each use of PHONE_CODE_SECRET in deploy/panel with its job (sign or hash), and is red for a use that is not on the list.
B3. `_hq_backup_build` (newest: 0169), whole body again: not in 'tables', 'counts' or 'b64': gym_staff_pins, gym_signin_codes, gym_sessions, phone_sign_key. New field `leftOut` with these names (only those that exist). The format name stays 'mettleup-backup-2'. hq_backup_snapshot is NOT touched: it keeps its 8 s (0170).
Before the build: read whether a foreign key points at gym_sessions; if one does, the restore must not break (task 1.3 proves it in the drill).
B4. A test that a new secret does not enter the copy silently: supabase/tests/0179 lists every column of schema public whose name holds secret, token, hash, pin, key, code, auth or p256dh; each is on a reviewed "may stay, because ..." list or in a left-out table, else red with the column's name.
B5. scripts/backup/restore.mjs: with `leftOut` in the copy it stops when one of those tables is not empty in the target (`--force-left-out` does not exist: the message says how to empty it), and at the end it prints the steps of B6.
B6. docs/BACKUP-RESTORE.md, "Not in the copy" and the drill steps, after a restore: 1. a NEW signing key: one row in phone_sign_key and the same value in the Worker's PHONE_SIGN_SECRET, else no number can be proved. 2. phone_code_settings came back from the copy: never change its secret, else each phone member gets a new, empty account. The Worker's PHONE_CODE_SECRET must be the same value.
3. Nobody is signed in and nobody has a PIN: "Forgot PIN" and WhatsApp for each person. An open desk tablet cannot set a PIN, because its sign-in is gone too.
B7. scripts/backup/ci_drill.sh: before the copy it writes one row in each left-out table and one phone account. The copy must not hold the four names in 'tables' nor the test values anywhere, also not in base64 (codes are bytea). Both compares of the drill leave the four tables out. After the restore the four are empty and phone_account_open gives the SAME account.
B8. The copies of the last 7 nights end by themselves. After step 2 the key in them proves nothing.
B9. Tests that change with this: supabase/tests/0052 (36-45), 0169 (83-87). 0156 stays (A2).
B10. Undo, in the header of 0179: run only the `_hq_backup_build` block of 0169 (never the whole file: its 55 s limit is linked to the crash of 22 Dec), `_phone_sig_ok` of 0061, `hq_open_emergency` of 0028, `hq_panel_push_instant` of 0175; the kind and the empty table may stay.

## Who sees what

| Person | What they see | When |
|---|---|---|
| Owner, panel closed, alerts on | a pop-up "MettleUp: your records were opened" with the line of A3 | about a minute after HQ opens |
| Owner, panel open | the bell with the line; a tap opens Help and feedback with the list | at the next read, 15 to 60 seconds |
| Owner with no alerts on a device | the bell | at the next opening |
| Owner of more branches | the line, with the gym's name, in each branch | the same |
| Desk person, trainer, member | nothing | never |
| Aakash in HQ | the new words in the form; the opening works as before | at once |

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
| "PIN changed" alert | a job in the bell | same | still works: PIN alert |
| HQ emergency access: reasons, minutes, audit log | works | same, plus the alert | still works: open and close |
| Phone proof (join, sign-in, Forgot PIN), caller address, question credits | one secret | the same secret until step 2; then the new one, the old one for one hour more | still works: proof before, during and after step 2 |
| Member accounts and "take your workouts back" | found with phone_code_settings | same, never changed | still works: same account after a restore |
| Nightly backup, the size watch, HQ's backup card | read counts and sizes | 4 tables fewer | still works: nightly copy |
| Restore of an older copy with these tables | works | works | still works: old copy |

## Order live

0179, then the panel (the words are true only after 0179), then HQ. Step 2 on any later day.
