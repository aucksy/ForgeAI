# Proposal: "Start as a new member" on the test gym (F395)

## Owner summary

**What you asked.** 16 Dec 2026: "I will need Start as a new member feature in Crispy Curves admin panel which resets
the member and removes the member from gym database... This can be added along side 'Remove this test member'
button". 17 Dec 2026: "I would still prefer to have the control from the test gym admin panel to reset a member so I
can test it as a completely fresh user with a fresh phone".

**My view, in 3 lines.**
1. Right tool for repeat onboarding tests: today it takes three steps in two places, and a missed step makes the next
   test a "Welcome back" instead of a new member.
2. One button does the gym part and the account part. The phone part stays one step on the phone (clear the app),
   because a server must never wipe a phone by remote.
3. It deletes the person's app account, also an older one like a parent's (your choice, 17 Dec 2026, about 15:55
   IST: asked "Should the reset also delete an older account like your parent's?", you picked "Yes, delete it": "I am testing on my mother or father's phone. They only have one account... I need to be able to use the same email address and be able to reset a member so I can use same email address to test the journey as a fresh member again."
   0166 does this; it is not live until your yes naming it). It still keeps any account used by gym staff, for
   MettleUp Plus, at a real gym or by another gym member.

**What changes for you (Crispy Curves only).** On a member's page and on the "Joined in the app" card, a new button
"Start as a new member" sits above "Remove test member". It asks first. Then it removes the person from the gym
(exactly like "Remove test member") AND deletes the MettleUp app account made for the test, so the same Google account
signs in again as brand-new. The panel then tells you the one phone step. So: use a NEW test Google account on the
parent's phone for each fresh test series, not the parent's own account.

**Before and after words.**
- Caption under the buttons: before "This button only shows on your test gym." After "These buttons only show on your
  test gym."
- Pop-up: "Start {name} again as a new member?" / "This removes {name} from this gym and deletes everything about them
  here, the same as "Remove test member". It also deletes their MettleUp app account and the workouts saved in it." /
  "You cannot undo this." "We keep an app account that is also used at a real gym, by gym staff, by another gym
  member or for MettleUp Plus. We tell you if that happens." / buttons "Keep
  member" and "Start as new".
- After: "{name} can start again as a new member. We deleted their MettleUp app account. Now clear the app on their
  phone. To clear the app on an Android phone, press and hold the app's icon, tap "App info", then "Storage", then
  "Clear storage" (some phones say "Clear data"). On an iPhone, delete the app and install it again."
- If an account was kept: "You removed {name} from this gym. We kept their MettleUp app account, because it is also used
  by another gym member. To test as a new member on that phone, clear the app and sign in with a different
  account." (other reasons: "is also used by gym staff", "was used for MettleUp Plus", "is also used at a real gym",
  "is also used by another gym member"), then the same phone step.
- If no account was found: "You removed {name} from this gym. We could not find a MettleUp app account to delete from
  here. If they used the app on a test phone, open it there. Go to the "Profile" tab, tap "Settings" (the gear at the top
  right), tap "Erase or start over" under "Your data", tap "Erase all data" and choose "Delete my account". (Build, 17 Dec
  2026: the app's real path also has "Settings" and "Erase or start over"; tasks.md "Open from build".)"

**Who sees what and the other side:** see design.md. Real gyms never see the button; the server refuses them too.

**Design:** no new design. The button and pop-up copy the approved "Remove test member" board exactly; only the words
differ (above).

**Time and money.** About 1 day of build and checks. Rs 0.

**Questions (each with my pick).**
1. May I apply this database change live (a new function, numbered 0165 or the next free number; nothing existing
   changes) and deploy the admin panel once all checks pass? My pick: yes. Nothing reaches members; the button shows
   only on Crispy Curves.

## Why

Each fresh onboarding test needs the gym record, the app account and the phone cleared. Today that is "Delete my
account" in the app, "Remove test member" in the panel and "Clear storage" on the phone. One missed step breaks the
test.

## What Changes

- Database: new function owner_start_test_member_fresh (owner of a test gym only): calls the live
  owner_remove_test_member unchanged, then deletes each app account of that person that was made for the test, the way
  "Delete my account" does (saved copy kept 7 days for support), except accounts it must keep. A second tap after a
  lost answer gets the first answer back.
- Admin panel: the new button, pop-up and result line, with Hinglish twins; the demo gym refuses it.
- docs/release/live-db.json: rows for 0151 (live, checked 17 Dec) and the new function after it is applied.

## Mentor view

- Right problem: yes; the R-915 button only does the gym part, and his own notes show "Welcome back" surprised him
  in tests (13 Dec, restored workouts).
- Simpler way: a phone-side reset (the app wipes itself when told) would remove the last manual step, but it puts a
  remote wipe path into every member's app; one bug could erase real members' workouts. Not worth it for a test tool.
- What not to build: no change to the member app, no button on real gyms, no reset of accounts found only by a number
  typed on the list (it could be someone else's). (An account older than the test IS reset since 0166: owner, 17 Dec.)
- Risk: deleting a real person's account. Guarded by the keep rules (the OLDER rule was dropped by the owner, 17 Dec 2026: 0166),
  the newest-phone-account rule, the test-gym-only check, the owner-only check, the confirm pop-up and the 7-day saved
  copy. The critic found this risk in the first plan (review.md); the plan now closes it.
- Recommendation: build as planned, in the same batch as F408.

## Agreed-behaviour lock

- Button "Start as a new member", next to "Remove test member", in the Crispy Curves admin panel (his words, 16 Dec 2026,
  F395 row).
- It "resets the member and removes the member from gym database" (16 Dec 2026).
- "a completely fresh user with a fresh phone" (17 Dec 2026, brief): the phone step is named on screen after the
  reset (spec: "the panel names the phone step").
- R-915 words and rules stay (approved board 5 Dec 2026): owner only, test gym only, "You cannot undo this.", offline
  lock, waiting-edits lock.
- Every live database change needs his yes naming it (MettleUp rules).

## Out of scope

- Any member app change (the phone part stays "clear the app").
- iPhone: no app change, so nothing to ship there; the phone step names the iPhone way; the panel works the same on
  every browser.
- Number accounts kept by the not-live 0143 tables (phone_backups is not live, checked 17 Dec 2026).
- A masked account (part of the e-mail) in the pop-up (design E13).

## Removals

None. The caption's words change (one button became two); nothing is hidden.

## Capabilities

- New: `test-gym-reset`.

## Impact

supabase (one migration, one test, the security list), apps/dashboard (words, button, API call, Hinglish, demo, tests,
UAT pictures), docs (live-db.json, the 0151 header line, system map).

## Gate

- Lane: Full
- Source: new work (F395, his ask 16 Dec 2026)
- Chat: 44cff6d5-e187-467a-93ea-a8345c2ce441 (plan); build chat af7fa1ce-91ce-44d6-8226-512781a3f133 (17 Dec 2026); test numbers 0171: chat eec228c8-e94a-48f6-8dff-0b7f449d46f0 (22 Dec 2026)
- Preview: no: no member app change
- Critic review: goldfish-critic, 17 Dec 2026: 1 serious + 4 A + 5 B + 4 C; every A and B fixed in the plan (review.md)
- No new design: copies the approved R-915 board's button and pop-up; only words differ (owner summary)
- Owner yes: "Yeah, do apply the database chain 0165 just to be extra sure and ensure this is only crispy curves." (17 Dec 2026 10:16, laptop clock; chat 44cff6d5-e187-467a-93ea-a8345c2ce441). Names the live database change 0165 and the panel deploy after all checks; the plan adds the Crispy-Curves-only lock (design E14).
- Owner yes (0166): "Yes, apply it" (17 Dec 2026, relayed by the planning chat local_7ede1a78), answering "Put the new database change live? It lets the reset also delete older accounts, like your parent's, for Crispy Curves only." Names the live database change 0166; applied only after the practice-copy test passed (CI 50031802488: 0165 test RESULT PASS (41 checks)).
