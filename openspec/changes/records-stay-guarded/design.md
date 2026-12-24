# Design: records stay guarded (F552, R-1224)

One database file: supabase/migrations/0179_records_stay_guarded.sql, safe to run twice, `set lock_timeout = '3s'`, test
supabase/tests/0179_records_stay_guarded.sql. It runs after 0175 and 0178 (the branch starts from a main that has both). Where a
function below was made again by a newer file, the newest body is the base: look with `git grep -n "function public.<name>"`.

## A. The owner is told at once (pattern: `pin_reset`, 0121 and 0156)

A1. New alert kind `support_open`, added to the kind check of gym_alerts with the block of 0121:33-51.
A2. It is a job like pin_reset, not news: `_alert_needs` is not changed. So it does not move to History by itself after 7 days. New in 0179: `owner_alert_opened`
(newest: 0098:501), whole body again: for this kind it also sets removed_at, so after the owner opened it once it leaves the bell and is in History. The same rule in
alertInbox.ts `markOpened` (line 125): for kind 'support_open' it calls moveToHistory(inbox, id, 'opened', at) as for news.
A3. `hq_open_emergency` (newest: 0028:219), whole body again. After the grant row, for each gym in `public._branch_ids(p_gym)` it
inserts one row in gym_alerts itself, NOT through `_alert` (that one hides a fault): kind 'support_open', ref_id the grant id, tag
'support_open:<grant_id>:<gym_id>' (gym_alerts.tag is unique in the whole table, 0075:48), audience 'owner', urgent true, route '/feedback' (the page that holds the card "MettleUp access"), line:
"MettleUp opened the records of <gym name> for <n> minutes in an emergency, only to read them. See why under MettleUp access."
A fault there stops the opening: no look without the message. A gym with nobody signed up: the row is written, the opening works.
A4. The pop-up goes by the job that sends urgent alerts each minute (hq_panel_push_instant; base: the body of 0175). One change: the
title for this kind is "MettleUp: your records were opened". All other kinds keep their title.
A5. Panel (apps/dashboard/src/crm/logic): gymAlerts.ts: type, list, and in alertNotice the same title when the only new alert is this
kind; with others at the same time this alert is named first and the title is its title (never counted as "updates from your
members"). alertHandled.ts and bellGroups.ts: HANDLED_BY 'info', band 'now', verb 'See why'. Put it on the KNOWN list of alertNeedsSameList.test.ts beside pin_reset.
A panel without the new kind drops the row (gymAlerts.ts:111): no harm, only no line until the panel deploy.
A6. Words (all through the skill member-words; English, and Hinglish or Hindi where the place has it):
- ForgeAccessCard.tsx `intro`: "MettleUp sees only your gym's totals (how many members, check-ins and money in all), never a member's name or number. MettleUp support can read your records when you let them, for one hour at most. In an emergency, such as a data leak or a legal order, MettleUp can open them itself for up to one hour, only to read them, never to change them. You then get an alert in the bell at once. The list below shows each time and the reason."
- Settings.tsx (391-396): "MettleUp support can look at your records when you let them, or in an emergency, for up to one hour. To let them, or to see when they looked, open Help and feedback, MettleUp access." (the link stays on the last words).
- public/home/index.html:990: "They open your member list only when you let them in, or in an emergency, for up to 1 hour." Hindi: "वे आपकी मेंबर लिस्ट तभी खोलते हैं जब आप एक्सेस दें, या इमरजेंसी में, ज़्यादा से ज़्यादा 1 घंटे के लिए।"
- public/data-agreement.html: NOT changed (Websites chat, 23 Dec 2026). Its section 4 already says that we open the records ourselves in an emergency, for up to 1 hour, so it is true. A changed word there needs a new version, a database file, and each owner must accept again (auth/terms.ts:16-20). An alert more is not worth that.
A7. HQ (apps/hq/public/app.js:693, 698): "the gym owner gets an alert at once and sees your reason".
A8. News for owners (whatsNew.ts), one line, go to '/feedback'. helpArticles.js: lines 473 and 1069 (the two places that name "MettleUp access") get the sentence: "In an emergency, MettleUp can open them itself for up to one hour, only to read them, and you get an alert in the bell at once."

## B. The backup holds no PIN and no sign-in code

B1. `_hq_backup_build` (newest: 0169), whole body again: not in 'tables', 'counts' or 'b64': gym_staff_pins, gym_signin_codes. New field `leftOut` with these names. The format name stays 'mettleup-backup-2'.
hq_backup_snapshot is NOT touched: it keeps its 8 s (0170). gym_sessions STAYS in the copy: it holds only a hash of 24 random bytes, and "Forgot PIN" needs its last_seen_at (0123:86-91), else everybody added more than 90 days ago is refused.
phone_code_settings stays: it finds each member's account.
B2. A test that a new secret does not enter the copy silently: supabase/tests/0179 lists every column of schema public whose name holds secret, token, hash, pin, key, code, auth or p256dh; each is on a reviewed "may stay, because ..." list or in a left-out table, else red with the column's name.
B3. scripts/backup/restore.mjs: with `leftOut` in the copy it stops before it writes when one of those tables is not empty in the target (the message says which, and how to empty it). After the restore it sets ended_at = now() on every open row of gym_sessions (else an open desk tablet
could set a PIN with no old PIN, 0034:28-33, 257), and it prints the steps of B4. A copy without `leftOut` is restored as today.
B4. docs/BACKUP-RESTORE.md, "Not in the copy" and the drill steps, after a restore: 1. Nobody has a PIN and nobody is signed in: "Forgot PIN" and WhatsApp for each person; a very old owner key (gym_owner_keys) still opens its gym. 2. phone_code_settings came back: never change its secret, else each phone member gets a new, empty account; the Worker's
PHONE_CODE_SECRET must be the same value. 3. Pop-ups for owners stop until they sign in and switch alerts on again (the push job removes browsers with an ended sign-in).
B5. scripts/backup/ci_drill.sh: before the copy it writes one PIN row, one code row, one open sign-in and one phone account. The copy must not hold the two names in 'tables' nor the test values anywhere, also not in base64 (codes are bytea). Both compares leave out the two tables and gym_sessions.ended_at. After the restore: the two tables
are empty, no sign-in is open, `phone_account_open` gives the SAME account, and "Forgot PIN" works for a person added 100 days ago.
B6. The copies of the last 7 nights end by themselves.
B7. Tests that change with this: supabase/tests/0052 (36-45), 0169 (83-87). 0156 stays (A2).
B8. Undo, in the header of 0179: run only the `_hq_backup_build` block of 0169 (never the whole file: its 55 s limit is linked to the crash of 22 Dec), `hq_open_emergency` of 0028, `owner_alert_opened` of 0098, `hq_panel_push_instant` of 0175; the kind may stay.

## C. After the code review of 23 Dec, 20:15 (7 finds)

C1. 0179 stops at its top with a clear message when 0175 is not there: `to_regprocedure` of public._alert_joined_hold, _alert_joined_wanted and _alert_joined_words (the pattern of 0098). Its header says: never run 0175 again after 0179.
C2. In the other branches of a group the line ends with "Open that gym to see why, under MettleUp access." (their own list does not hold the opening). In the opened gym it stays "See why under MettleUp access."
C3. apps/dashboard/src/crm/auth/hqAccess.ts:131: an opening by HQ that ended with no look also shows its reason, in the form of lines 128 and 134.
C4. deploy/hq/backup.js `copyWeb` leaves out the web tables `phone_codes` and `phone_code_asks` (codes that live 10 minutes) and `phone_inbound` ("Verify with WhatsApp" tries, kept 2 days; it also holds hashes of codes), names them in the copy, and the restore of the web copy accepts a copy without them.
C5. docs/BACKUP-RESTORE.md:26-27 and the comment at 0179:216: "The copy holds no PIN and no sign-in code. The key that proves a phone number is still in it, until its own change." No sentence says that a stolen copy opens no desk.
C6. History shows the word "Seen" for this kind, when it was opened and also when it was closed with the X, now and after a reload (the server does not say which it was). Both are true.
C7. The card on Today that lists new alerts (`LatestAlertsCard` in NeedsYou.tsx) says "Latest from your members and MettleUp" when its list holds this kind; else its title of today.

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
| "PIN changed" alert | a job in the bell | same | still works: PIN alert (the job stays in the bell until it is done; `alertInbox.test.ts`, `gymAlerts.test.ts`) |
| HQ emergency access: reasons, minutes, audit log | works | same, plus the alert | still works: open and close |
| Phone proof (join, sign-in, Forgot PIN), caller address | work | not touched | still works: PIN |
| Member accounts and "take your workouts back" | found with phone_code_settings | same, never changed | still works: same account after a restore (found again with the restored phone_code_settings; `ci_drill.sh`) |
| Nightly backup, the size watch, HQ's backup card | read counts and sizes | 2 tables fewer | still works: nightly copy (counts and sizes are read as before; `supabase/tests/0052_hq_backup.sql`, `0169_backup_in_time.sql`) |
| Restore of an older copy with these tables | works | works | still works: old copy |

## Order live

0179, then the panel (the words are true only after 0179), then HQ.
