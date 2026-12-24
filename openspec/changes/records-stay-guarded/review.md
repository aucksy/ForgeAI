# Critic review, 23 Dec 2026 (goldfish-critic, 13 finds).

1. DATA LOSS in the restore steps: the secret in phone_code_settings also makes each member's account code (hmac('account:'||ph), 0099:45, 0143:169, 0171:32). A NEW secret after a restore = every phone member gets a new, empty account. The secret must stay the same, and today only the database row and the Worker hold it (a Worker secret cannot be read back). signup_check_required (0061:47) was forgotten too.
2. Branches: the alert goes only to the opened gym's browsers. One row for each gym in _branch_ids(p_gym) (0031:108); the line names the gym.
3. As 'info' the alert leaves the bell after 7 days unread. Treat it like pin_reset: a job, band 'now', on the KNOWN list of alertNeedsSameList.test.ts; _alert_needs stays.
4. The false promise is also on public/home/index.html:990 (English and Hindi) and differs in data-agreement.html:38.
5. The pop-up's title says "news from your members" (0098:579, gymAlerts.ts:134-140, 227). Own title, never counted together. 0175 makes the push function again, so 0175 first.
6. A secret in a copy that somebody took stays valid: old copies end, the secret does not. Split it: one for signing (can change), one for account codes (cannot).
7. tests/0052:36-45, tests/0169:83-87 (and e2e/support.mjs:1962 if A2 stays) must change with it.
8. The undo must run only the _hq_backup_build block of 0169, never the whole file (its 55 s limit is linked to the crash of 22 Dec, 0170:5-12). Test: hq_backup_snapshot still has 8 s.
9. A new secret table would go into the copy silently: a test with a reviewed "may stay" list (plus_purchases.token, gym_web_push.auth, member_push_tokens.token and others).
10. "You get an alert at once" is only true for the bell; the pop-up needs alerts on. HQ shows how many owner devices have alerts on.
11. Looks made straight in the database (0097 'direct') are not on the card: show them, or say less.
12. Words must not go live before 0179.
13. Restore: stop if a left-out table is not empty; after a restore a signed-in desk tablet can set a PIN with no old PIN (0034:28-33, 257); codes are bytea, so search the base64 form; both compares of the drill change.

## Answers, 23 Dec 2026 19:38 (all taken into the plan)

1, 6: the secret is split. The account key never changes and stays in the copy; a new signing key is left out and can change (B1, B2, B6).
signup_check_required comes back with phone_code_settings. 2: one row for each branch, with the gym's name (A3). 3: a job like pin_reset (A2, A5).
4: home page (English, Hindi) and agreement (A6). 5: own title, named first; base is the 0175 body (A4, A5). 7: B9. 8: B10; 8 s stays (B3).
9: B4. 10: the words promise only the alert "here"; the count of devices in HQ is out of scope. 11: the card says less; own row later (Out of scope).
12: 0179 goes first, then the panel (Order live). 13: the restore stops on a full table; open sign-ins are left out too, so a tablet cannot set a PIN;
the test values are searched in base64 too; both compares change (B3, B5, B7).

## Second look, 23 Dec 2026 19:44 (goldfish-critic, 9 finds)

The split of the key (its finds 1, 4, 5, 7) leaves this change: it touches every sign-in and join, so it gets its own change after the launch week
(D:/Brain/Handoffs/2026-12-23-new-setup/websites/proof-key-split.md holds the design and the finds). Taken in here:
2: the tag holds the gym too, with a test for a group of two (A3). 3: gym_sessions stays in the copy, the restore ends the open sign-ins, and the drill proves "Forgot PIN" for a person of 100 days (B1, B3, B5).
6: opening the alert moves it to History (A2). 8: two lines in the restore steps (B4). 9: the words, the kind of job and the places are exact now (A5, A6, A8).

## Code review 23 Dec, 20:15 (fresh reviewer, read-only)

Seven finds, all taken. 1: 0179 without 0175 stops all pop-ups (C1). 2: in a group, the other branches point to a list without the opening (C2).
3: no reason in the list when nobody looked (C3). 4: the web copy still holds hashes of sign-in codes (C4). 5: one sentence promised too much (C5).
6: "Opened" after a tap on the X (C6). 7: the title on Today says "from your members" (C7).
Right: the four older bodies differ only as planned; owners only; a second run is safe; a restore looks before it writes.
Found in the build of 4: a third web table, `phone_inbound`, holds hashes of WhatsApp codes too. Left out as well (C4).
