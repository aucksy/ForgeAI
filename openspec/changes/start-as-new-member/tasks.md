# Tasks

Full lane: build at HIGH effort in a fresh chat that reads only this folder. Start only when proposal.md's Gate holds
"Owner yes:" (it names the live database change and the panel deploy). Work in a fresh git worktree of origin/main on
land/start-as-new-member. Do NOT edit scripts/ci/land.py, phone_gate.py, release_preflight.py, fix_me.py, qa_label.py,
qa_shards.py, release_scope.py, .github/workflows/ci.yml, qa-device.yml, ios.yml or apps/mobile/qa/run-device-qa.sh.
Nothing heavy on the laptop: SQL tests, vitest and Playwright run in GitHub Actions. Commit with `git commit -F <file>`;
subjects start with the card id of task 0.2; end each message with the Co-Authored-By line. Words are exact (design E7).
Never read real gym member rows; Crispy Curves has his standing yes for direct reads (say it was a direct read).
Preview: no (no member app change), so this change goes straight to land/.

## 0. Change folder and card (app areas: openspec, docs)

- [ ] 0.1 openspec: the first commit adds `openspec/changes/start-as-new-member/.openspec.yaml` (`schema: spec-driven`,
  `created: 2026-12-17`). Proof: `git show --stat HEAD`.
- [ ] 0.2 docs: `docs/changes/R-<n>.json` from `_TEMPLATE.json`, n = the lowest number above 1070 not used on
  origin/main or any origin/land/* branch (and not the one preview-phone-builds took). Fields: title "Start as a new
  member on the test gym"; lane "full"; family "TEST-RESET-ONE-BUTTON (F395)"; findings
  ["openspec/changes/start-as-new-member", "F395"]; status "active"; session_id = your chat id; file_boundary = every
  file your commits change; screens ["admin member page", "Joined in the app card"]; neighbour_screens ["Members
  list"]; "iphone": {"machine_tag": "", "tag": "none", "why": "admin panel and database only; no app change",
  "parity": "", "real_iphone": []}; G0 done "proposal.md Mentor view"; G1 done "design.md"; G2 done "review.md"; G3-G7
  false with "" until proof. Proof: the card check step of the branch CI passes.

## 1. Database (app area: supabase)

- [ ] 1.1 supabase: new `supabase/migrations/0165_start_test_member_fresh.sql` = design.md Appendix A exactly (if
  0165 exists on origin/main or any origin/land/* branch, use the next free number in the file name and its first
  line). Proof: task 1.2.
- [ ] 1.2 supabase: new `supabase/tests/0165_start_test_member_fresh.sql`, built like
  `supabase/tests/0132_remove_test_member.sql` (same pg_temp helper style, made-up people only, ends with
  "RESULT PASS (n checks)" or "RESULT FAIL: ..."). Fixtures: the test gym (owner_test_gym set with
  `set_config('mettleup.gym_mark','on',true)` as 0132's test does) WITH gym_id
  '7990a942-57f3-4154-bbaf-935bab0aa342' (design E14), a second test gym with any other id, a real gym, a demo gym (is_demo true, set the way
  0120's test or 0132's test marks gyms), an owner key and a staff session key for the test gym. Unless a check says
  otherwise, an account's auth.users.created_at is now() (made for the test). Checks, one label each:
  c1 real gym -> NOT_TEST_GYM and no row changed;
  c1b the second test gym (owner_test_gym true, not Crispy Curves' id), its owner key and a member with a reset-able
  account -> NOT_TEST_GYM, the member and the account still there;
  c2 staff key -> OWNER_ONLY;
  c3 app member with a gym_member_signins link to a plain auth user (Google-like e-mail) with member_items rows ->
  gym_members row gone, auth user gone, member_items gone, member_copy_trash rows for that id, answer
  accounts.reset = 1 and kept = [];
  c4 an app member whose proven number (phone_checked_at set) has ONE phone sign-in auth user (email
  m-<code>@phone.mettleup.fit, raw_app_meta_data via 'phone', code by 0132's formula) -> that user gone;
  c5 profiles role 'owner' -> kept ['STAFF'], user and member_items still there;
  c6 proven number equal to a live gym_staff phone -> kept ['STAFF'];
  c7 plus_purchases row -> kept ['PLUS'];
  c8 a gym_member_signins row of the same user at the real gym -> kept ['REAL_GYM'];
  c8b proven number checked at the real gym -> kept ['REAL_GYM'];
  c9 list-only person with a typed number that has a phone sign-in account -> reset 0, that account still there;
  c10 another member (and her account) untouched;
  c11 a call with an unknown list id -> NOT_FOUND and no account deleted;
  c12 the hq_audit row 'start_test_member_fresh' has detail.target = the id passed, and its text holds no '@', no
  made-up name and no made-up number of the fixtures;
  c13 after c3, a new auth user with the same e-mail has no member_items and no profile;
  c15 a Google-like account with created_at = now() - 30 days, linked to an app member who joined now -> kept
  ['OLDER'], user and member_items still there;
  c16 a proven number with two phone accounts, m-<code>@... (created_at now() - 200 days) and m-<code>-1@...
  (created_at now()) -> only m-<code>-1 gone; m-<code> still there; answer reset 1, kept [];
  c17 one auth user linked (gym_member_signins) to two app members of the test gym; start one fresh -> kept
  ['OTHER_MEMBER'], user still there, the other member untouched;
  c18 after c3's call, the same call again -> answer equal to c3's plus again = true, nothing else deleted (count
  auth users before and after);
  c19 with `set_config('request.jwt.claims', json_build_object('sub', <owner uid>)::text, true)` and a plus_purchases
  row for that owner uid, reset an account that has NO member_items -> the owner's plus_purchases row still there;
  c20 the found account also has a gym_member_signins link to a member of the demo gym only -> reset (not kept).
  Proof: the database step of the branch CI prints "RESULT PASS"; on a commit holding only the test file (after the
  0.1 commit), the same step fails because the function is missing (paste that line).
- [ ] 1.3 supabase: the R-915 test `supabase/tests/0132_remove_test_member.sql` is untouched and still PASS in the
  same CI run. Serves "still works: Remove test member".
- [ ] 1.4 supabase: in `supabase/tests/security.sql`, in the `anon_ok` list, after the line
  `'owner_test_gym_status','owner_remove_test_member','owner_test_removed_ids',` add the two lines
  `    -- 0165 (F395): "Start as a new member" on the owner's TEST gym (checks the key itself via _owner_gym; owner only).`
  and `    'owner_start_test_member_fresh',`. Proof: the security test step of the branch CI passes. Serves "still
  works: the security test".

## 2. Admin panel (app area: apps/dashboard)

- [ ] 2.1 apps/dashboard: `src/crm/logic/removeTestMember.ts` as design Appendix B (caption, START_FRESH_WORDS,
  StartFreshKept, startFreshDoneWords). Before writing the noAccount line, run `git grep -n "Erase all data\|Delete my
  account\|Your data" apps/mobile/src` and use the app's exact labels (design E7 note). Proof: task 2.6.
- [ ] 2.2 apps/dashboard: `src/crm/shop/api.ts` adds StartFreshAnswer and startTestMemberFresh (Appendix B). Proof:
  task 2.6.
- [ ] 2.3 apps/dashboard: `src/crm/ui/RemoveTestMember.tsx` adds the button, pop-up and confirmFresh (Appendix B).
  Proof: task 3.1 pictures.
- [ ] 2.4 apps/dashboard: `src/crm/lang/hinglish.ts` twins (E7); `src/crm/demo/demoServer.ts` refusal case;
  `src/crm/logic/whatsNew.ts` "Not listed" comment. Proof: task 2.6 and `git grep -n "This button only shows on your
  test gym" apps/dashboard` prints nothing.
- [ ] 2.5 apps/dashboard: update every test that names the old caption (search the old words in apps/dashboard/test
  and apps/dashboard/e2e first) to the new words in the same commit.
- [ ] 2.6 apps/dashboard: in `test/crm/removeTestMember.test.ts` add: startFreshDoneWords gives the done line (ending
  with the phone step) for {reset 1, kept []}; the kept line with "because it is also used by gym staff" for
  {reset 0, kept ['PLUS','STAFF']} (first reason by the fixed order); the mixed line with "deleted 1 of their" and
  "because it was made before they joined this gym" for {reset 1, kept ['OLDER']}; the no-account line for
  {reset 0, kept []}; an unknown code alone gives the no-account line; every line contains "{name}"'s value and no
  "{"; Hinglish twins exist for every START_FRESH_WORDS line (the way the file tests R-915's twins); startTestMemberFresh's
  parser reads again = true from a stored answer (the way the file or api tests parse removeTestMember). Proof: the
  dashboard vitest step of the branch CI passes; the same tests fail before 2.1.

## 3. Pictures and UAT (app areas: apps/dashboard, docs)

- [ ] 3.1 apps/dashboard: new `e2e/start-fresh-uat.spec.mjs`, built like `e2e/r916-app-member-uat.spec.mjs`: the
  pretend server (`const server = await openApp(page)` then `await startOnlineGym(page)` from `./support.mjs`), a list
  member added with `addMember` and an app member pushed into `server.appMembers` (r916's `appPerson` shape). Then
  answer the test-gym calls with `page.route` (a page route wins over the pretend server's context routes):
  `/\/rest\/v1\/rpc\/owner_test_gym_status/` -> `true`; `/\/rest\/v1\/rpc\/owner_test_removed_ids/` -> `[]`;
  `/\/rest\/v1\/rpc\/owner_start_test_member_fresh/` -> `{ok: true, version: 1, removed: {appLinks: 1, records: 1,
  alerts: 0, orders: 0}, accounts: <per run>}` for four runs: {reset 1, kept []}, {reset 0, kept ['STAFF']},
  {reset 1, kept ['OLDER']}, {reset 0, kept []}. Also one run of "Remove test member" with
  `/\/rest\/v1\/rpc\/owner_remove_test_member/` -> the same body without `accounts` (still works: Remove test member).
  Pictures at 390 and 1280 px wide, light: member page with both buttons; the "Joined in the app" card with both
  buttons; the pop-up; Members with each of the four lines; the pop-up in Hinglish. If the member page does not show
  the buttons with these answers, read `canShowRemove` in the panel code and answer what it reads; if it still does
  not show, write the reason under "Open from build" and stop. Proof: the run id and the picture files; read each
  picture.
- [ ] 3.2 apps/dashboard: fresh-eyes review (fresh-eyes-screens helper, role owner, moment "testing onboarding again
  on a parent's phone") of 3.1's pictures with the R-915 pictures as "before"; fix every real finding. Proof: the
  helper's report and the fix commits.

## 4. Landing, live and proof (app areas: .github, supabase, deploy/panel, docs)

- [ ] 4.1 .github: push land/start-as-new-member; the robot lands it (no phone runs expected). Proof: "landed" line
  and green ci.yml on main.
- [ ] 4.2 supabase: with the Gate's owner yes, apply the migration in the Supabase SQL editor in his Chrome window
  that shows his personal account; then run `select to_regprocedure('public.owner_start_test_member_fresh(text,text,uuid,text)'),
  to_regprocedure('public._test_account_reset(uuid)');` Proof: both names print. Add to
  `docs/release/live-db.json` "migrations": "0151": "schema check 17 Dec 2026 (chat 44cff6d5): gym_member_signins
  exists live" and "0165": "<date> applied by <chat id>, owner yes in openspec/changes/start-as-new-member/proposal.md
  Gate" (use the real number). In `supabase/migrations/0151_reinstall_joins_up.sql` line 2, replace the words
  "NOT APPLIED LIVE: CI only until the owner says yes, together with the privacy line" with "APPLIED LIVE (schema check
  17 Dec 2026: gym_member_signins exists)" and keep the rest of the line. These doc edits go in one commit after 4.1.
- [ ] 4.3 deploy/panel: deploy the panel through its normal deploy gate after 4.1 and 4.2. Proof: the deploy run id
  and the live panel's version line.
- [ ] 4.4 docs: owner UAT (his acceptance): the planning chat asks him to tap "Start as a new member" on a test
  member made on a parent's phone WITH A NEW TEST ACCOUNT (an account made that day), clear the app as the line says,
  and sign in again. Proof: his words in tasks.md.
- [ ] 4.5 docs: add to `docs/system-map/features.json`, after the line whose id is "F-panel-1110", one line (the
  highest panel id on 17 Dec 2026 is F-panel-3902; if F-panel-3903 is taken, use the next free number):
  `{"kind":"feature","id":"F-panel-3903","surface":"panel","area":"panel/test-gym","name":"Test gym tools on a member page and the Joined in the app card: Remove test member, and Start as a new member (also deletes the app account made for the test; owner of the test gym only)","roles":["owner"],"switch":"owner_test_gym on the gym (test gym only)","tier":"free","entry":["apps/dashboard/src/crm/ui/RemoveTestMember.tsx","apps/dashboard/src/crm/logic/removeTestMember.ts","apps/dashboard/src/crm/shop/api.ts","supabase/migrations/0134_remove_test_member_apps.sql","supabase/migrations/0165_start_test_member_fresh.sql"],"status":"live","sources":["openspec/changes/start-as-new-member"],"wi":"F395"},`
  (check the real 0134 file name with `git ls-files supabase/migrations/0134*` and use it). Proof:
  `python -c "import json; d=json.load(open('docs/system-map/features.json',encoding='utf-8')); print(sum(1 for x in d if x.get('wi')=='F395'))"` prints 1.
- [ ] 4.6 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes verify.md, one row per
  scenario title, with proof and PASS. Proof: verify.md.

## Open from build
