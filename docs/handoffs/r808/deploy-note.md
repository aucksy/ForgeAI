# R-808: phone-account Edge Function — proof and deploy steps (21 Dec 2026, NOT deployed)

Worktree: D:\Apps\ForgeAI\wt-r808-fn (origin/main 8c31ea406, detached, no edits).

## Live now (read in his aakashpahuja Chrome, 21 Dec 2026)
- Edge Functions: 1 function, phone-account, 1 deployment, "a month ago" (25 Nov 2026, F237/0099).
- Live code: ONE file index.ts; line 43 calls `admin.rpc('phone_account_pick', { p_proof, p_name })` = 0099 version.
- Settings: "Verify JWT with legacy secret" = OFF (correct; caller is not signed in).
- Secrets: no custom secrets. PHONE_ACCOUNT_ON is unset -> defaults to on.
- Database functions live: phone_account_open(p_proof text, p_name text, p_choice text DEFAULT 'open') — the exact
  inputs main's index.ts sends. phone_account_pick still live. member_number_taken(p_proof text) IS live.
- Record gap: 0164 is live but docs/release/live-db.json and docs/qa/live-db-changes.txt have no 0164 line
  (numberTaken.ts says "live since 15 Dec 2026"). Follow-up: add the line.

## Proof (main version vs the app in stores, 0.85.0 — same caller on main)
- The app (released and main) sends only { proof, name } (account.ts line 112): no `ask`, no `choice`.
- Local run of main's steps.ts (node 24, scratch copy), 7/7 PASS:
  old body = open/no ask; stale number + other name -> NAME_CHECK -> retry 'new' -> new empty backup (0099 behaviour);
  TOO_MANY -> retry 'new' -> new backup (0143 returns 'new' before the try count); recent -> same backup;
  BAD_PROOF passes through; a 2nd refusal -> SERVER (cannot happen: 'new' on a stale number always makes a backup);
  answer keeps 0099 shape { ok, token_hash, fresh } (+ linked, ignored by the app).
- SQL read of 0143: _phone_backups_tidy imports every 0099 account (m-<code>[-n]@) before deciding, so no existing
  member gets a duplicate account; retired/linked rows handled; new e-mail suffix counts retired rows too.
- Plus trial trigger (0143, live, BEFORE INSERT OR UPDATE on member_plus_trials): written only by member_plan_day
  (0124) with on-conflict update; trigger only moves started_on EARLIER to the earliest day of any backup of the same
  number. Dormant until phone_backups has rows. Works with the deploy. Trade-off: a recycled number's new holder
  starts with the old holder's free-month day (design note line 428-429/456, accepted).
- member_number_taken (0164): reads phone_backups with the same 90-day clock; tidy imports 0099 accounts itself, so it
  already works; after the deploy each phone sign-in moves the clock -> answers get more current. No conflict.
- CI: Land on 8c31ea406 green (runs apps/mobile/test/cloud/r808-phone-account-steps.test.ts and supabase/tests/0143).

## Small finds (none blocks)
1. Two first-time calls for the SAME new number at the same instant: 0143's _phone_backup_new hits the unique e-mail
   index -> the 2nd call gets SERVER (500) -> app says "Could not turn on your backup. Check your internet and try
   again." A retry works. 0099 tolerated this. Low risk (needs two taps within ms).
2. 90-day clock: 0099 counted a saved copy as "use"; 0143 counts only a number proof (critic 1, by design). First
   possible effect 23 Feb 2027 (90 days after 0099 went live): a member who proved the number once, then reinstalls
   and types a different first name, gets an empty backup in the old app. Old backup stays safe, reachable by name in
   the new app.
3. Name cleaning differs for titles ("Dr. Raj": 0099 coded "dr.", 0143 codes "raj"). Only matters on the 90-day path.

## Deploy steps (dashboard only; owner's named yes first)
1. Supabase (his aakashpahuja Chrome) -> project hdxzqbdiokjklnypfisq -> Edge Functions -> phone-account -> Code.
2. Click Download first (backup of the 0099 index.ts) and keep the zip.
3. Replace all of index.ts with main's supabase/functions/phone-account/index.ts (109 lines).
4. Add File -> name steps.ts -> paste main's supabase/functions/phone-account/steps.ts (85 lines).
5. Deploy updates. Then Settings: confirm Verify JWT is still OFF.
6. Smoke test (no member data): Test button, POST body {"proof":"x","name":"A"} -> expect {"error":"BAD_PROOF"}
   (proves the function reaches phone_account_open with the service key). Logs: "[phone-account] refused BAD_PROOF".
7. Real proof: a test number on the 0.85.0 app -> Backup and restore -> phone sign-in -> signed in; Logs show
   "signed in (new account, fresh)" or "(existing account)". phone_backups count goes from 0 to >=1 (count only).
8. Record: docs/qa/live-db-changes.txt + docs/release/live-db.json line "phone-account Edge Function -> 0143, <time>".
Rollback: Edge Functions -> Secrets -> add PHONE_ACCOUNT_ON = off (every call says OFF; app shows "paused"; gym
phone sign-in unaffected), or redeploy the downloaded 0099 index.ts (delete steps.ts).

## DEPLOYED 21 Dec 2026 21:40 IST (owner yes "Yes, deploy it", 21:37 IST)
- Old 0099 version saved: D:\Apps\ForgeAI\deploy-backups\phone-account-0099-20261221\phone-account.zip
- Deployments 1 -> 2; Verify JWT still OFF (aria-checked false).
- Live files downloaded after the deploy: index.ts and steps.ts byte-identical to main.
- Smoke test 16:11:41 UTC: POST {"proof":"x","name":"A"} -> 200 {"error":"BAD_PROOF"}.
- Logs: booted 27 ms; "[phone-account] refused BAD_PROOF" (only the new code writes "refused").
- Record: main 42014b315 (live-db-changes.txt + live-db.json functions.phone-account; 0163 + 0164 added).
- Step 7 (real phone sign-in on 0.85.0) NOT done: needs a phone with WhatsApp and a test number.
