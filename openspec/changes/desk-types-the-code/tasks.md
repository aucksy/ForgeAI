# Tasks (owner's yes to build: 28 Dec 2026; Full lane; the private page is part of this folder for the builder)

Order: 1 and 2, then 3 (one landing: databases, server, card). Part 4 is its own branch, for the version after 0.88.0. Every test is seen red before its code. Words: exactly as in design.md "Words".

## 1. Databases
- [x] 1.1 `supabase/migrations/0227_desk_code.sql` as in design.md "Database step 0227", and the limits of the private page. Changed functions only with exact text swaps on `pg_get_functiondef` and a count that must fit (pattern: `0133_claim_recent_member.sql`). The undo file goes beside the private page. Proof: the test of 1.2. Done: run 52269868432 (0227 goes in twice, 177 of 177 database test files green).
- [x] 1.2 `supabase/tests/0227_desk_code.sql`: each scenario of "counts for that gym only", all answers, limits, staff with and without the "Trainer" tick, paused gym, two people on one number, two desks, clean-up, delete a gym, delete my data, and a part "as before" for WhatsApp proofs. First red on the newest file before 0227. Done: red without 0227, then 89 of 89 checks, run 52269868432.
- [x] 1.3 `desk_numbers` in the keep rules, the test-member reset and the deletes, inside `0227_desk_code.sql`, with text swaps on the functions of `0136_keep_rules.sql`, `0175_test_reset_and_account_state.sql`, `0134_remove_one_person_only.sql` and `0210_paid_online_not_asked.sql`. Proof: 0227 test, each with one row in the new table. Done: 0227 test part 8, run 52269868432.
- [x] 1.4 `owner_app_members` gives `confirmed_by`, inside `0227_desk_code.sql`. Proof: 0227 test: filled after a desk yes, empty after a WhatsApp proof; an old panel ignores it. Done: 0227 test parts 5 and 6, run 52269868432.
- [x] 1.5 `deploy/panel/migrations/0022_desk_code.sql` (D1; 0021 is taken by ios-store-review), and the same tables in `deploy/panel/sqliteD1.mjs`. It goes live BEFORE the panel. Proof: the test of 2.1 runs on it. Done: `deskCode.test.mjs` 23 of 23 runs on it. `sqliteD1.mjs` reads the folder of migrations, so it needed no change.

## 2. Panel server (deploy/panel)
- [x] 2.1 `deploy/panel/deskCode.js`: POST `/api/desk-code`, and `deskCode` in GET `/api/switches`, the door, the exact order of design.md. No number, code or name in a log. Proof: `deploy/panel/deskCode.test.mjs`: every answer word, no session, lost answer, double tap, two desks, half-way stop, WhatsApp verifies at the same moment, all three settings.
- [x] 2.2 `deploy/panel/phoneInbound.js`: a row with `desk_gym` gives a proof with purpose `desk` and the nonce of the row; `start` takes `page`; `start` and `status` add `down` and `desk` only while they are true. Proof: `phoneInbound.test.mjs` stays green unchanged; new tests in `deskCode.test.mjs`, red before.
- [x] 2.3 `deploy/panel/whatsappStatus.js`: one function `whatsappNow(env)` for the route and the door; rows with `desk_gym` are left out here, in HQ's alarm and in the outage look. Proof: new test in `whatsappStatus.test.mjs`, red before: silent + one desk yes = still silent.
- [x] 2.4 `deploy/panel/worker.js` route; `deploy/panel/wrangler.jsonc` `DESK_CODE: "off"` with its three words explained. Proof: test in `deskCode.test.mjs`: with `off`, GET `/api/switches` has no `deskCode` and the route answers OFF.
- [ ] 2.5 `apps/dashboard/public/join-online.html`: when WhatsApp is down: "WhatsApp is not working right now. Please ask the front desk to add you." English and Hindi. Proof: its browser test in `apps/dashboard/e2e/desk-code-uat.spec.mjs`, both languages.

## 3. Gym panel (apps/dashboard)
- [ ] 3.1 `apps/dashboard/src/crm/ui/DeskCodeCard.tsx`, above "Needs you" in `ui/screens/Today.tsx`, for owner and front desk; `logic/deskCode.ts` pure: cleaning and words. The switch comes from `gympage/pagesOpen.ts` (new: ask when Today opens and the answer is older than 5 minutes, and on "Refresh"); no new timer (`requestBudget.test.ts` stays as it is). The first version of the card is on the local branch `try-desk-code-card`. Proof: `apps/dashboard/test/crm/deskCode.test.ts` and 3.5.
- [ ] 3.2 "Number verified at the desk by {name}" in `apps/dashboard/src/crm/shop/AppMembers.tsx` and `ui/AppMemberNote.tsx`; the field in `shop/api.ts`. Proof: unit test in `deskCode.test.ts` and one picture in 3.5.
- [ ] 3.3 `apps/dashboard/src/crm/demo/demoServer.ts` answers the route and the switch, closed by default; `?desk-code=on` opens it in tests only. Proof: browser test part "closed".
- [ ] 3.4 `apps/dashboard/src/crm/lang/hinglish.ts`; help article "A member cannot verify" in `deploy/panel/helpArticles.js` and an entry in `logic/whatsNew.ts`: both only in the change that switches the door on, so NOT in this landing. Privacy notice `docs/legal/privacy.body.html`, `privacy-hi.body.html` and `apps/dashboard/public/privacy.html`: "Your gym's front desk can confirm your number when WhatsApp is not working." Proof: `hinglish.test.ts`, the privacy tests.
- [ ] 3.5 `apps/dashboard/e2e/desk-code-uat.spec.mjs`: closed, open, each answer, two people, phone 360 and computer, light and dark, keyboard only. Proof: its pictures, read one by one.

## 4. Member app (apps/mobile), for the version after 0.88.0, on its own branch
- [ ] 4.1 `apps/mobile/src/onboarding/waCheckPhase.ts`: phase `down` (words of design.md), before all others except offline; `src/shop/findGym.ts` and `findGymApi.ts` read `down` and `desk`, and send `page`. Proof: `test/onboarding/waCheckPhase.test.ts` and `test/shop/findGym.test.ts`, new cases red before.
- [ ] 4.2 `apps/mobile/src/onboarding/components/WaCheckWaiting.tsx`: the look. `number`: WhatsApp does not open. `silent` or key refused: it opens as today, with the one line more. The desk line shows only on the page that joins a gym. Android and iPhone. Proof: real cloud pictures of each phase on a lab/ branch, read before it lands.
- [ ] 4.3 QA answer `mettleup://qa-plan?wa=down|down-desk|silent-desk` in `apps/mobile/src/app/qa-plan.tsx`; one phone flow `apps/mobile/qa/uat-r1403-desk-code.yaml`, in a try-out round first, then the fence. Proof: the try-out run id.
- [ ] 4.4 The app's What's new (`apps/mobile/src/lib/whatsNew.ts`) says nothing while the door is `off`. Proof: `git diff` of that file is empty in the review.

## 5. Proof
- [ ] 5.1 The branch land/desk-types-the-code: whole CI run and the money journeys J1 to J8 green. A fresh reader reviews the code (Full lane) with the private page. Proof: the run id and the review, in review.md.
- [ ] 5.2 With his yes for the live step (docs/qa/live-db-changes.txt): 0227, D1 0022, then HQ (its gym delete knows `desk_tries`), then the panel with `off`. Proof: a dated live read of GET `/api/switches`: no `deskCode`; written in verify.md.
- [ ] 5.3 On Crispy Curves only, with his yes that names it: `on` for 15 minutes, one test phone with app 0.87.0 or 0.88.0, a number of the test list. The app goes on with no WhatsApp message. One time signed in, one time not. Then `auto` (A, decided by MAIN, 28 Dec). Proof: pictures in verify.md.
- [ ] 5.4 `docs/system-map` rows of joining and of Today; verify.md by a fresh agent, each scenario with its test or picture; archive.

## Open from build

- **The app cannot know "down" while the door is `off`** (question for MAIN before part 4). The scenario "as built" says that the app gets no new word with `off`; the scenario "door closed" says that with `off` the screen says "WhatsApp is not working right now". Built: the first one. With `auto` the door is open each time that WhatsApp is down, so the app's "door closed" words never show. Answer: the app tells the truth. `start` and `status` send `down` each time that WhatsApp is down, also with `off`; only `desk` depends on the door. Built so, spec.md changed.
- `down` has two values: `number` and `silent`. "Key refused" comes as `silent`, because the screen is the same (design.md "Who sees what"). Answer: accepted as built.
- The page of a try (`page`) had no place to stand: D1 0022 got one more column, `phone_inbound.page`. Answer: accepted as built.
- One old test had to change: `phoneInbound.test.mjs` compares a whole row of D1, and the row has two new empty columns. All its other lines are unchanged. Answer: accepted as built.
- "Silent plus one desk yes is still silent": a confirmed try is left out as a message, but it still counts as a person who waited. Else 5 people minus 1 would end "silent". Answer: accepted as built.
- `TOO_MANY` has one sentence on the card ("Too many wrong codes"), but it also comes at the 41st yes of a day and at the 4th yes in an hour for one number. The sentence is not exact there. Rare; a second sentence needs a word of its own. Answer: its own word `LATER` with its own sentence (design.md "Words"); `TOO_MANY` stays for wrong codes only. Built so in 0227 and in the route.
- "In ONE update": the claim makes a second update when only the number is new and the person stays the same, because the guard of 0104 forgets the person then (as 0105 does it). Answer: accepted as built.
- `gym_member_under18_delete` (0167) also deletes the new row, and HQ's gym delete (`deploy/hq/web.js`) knows `desk_tries`. So the live step has an HQ deploy too, after D1 0022. Answer: accepted as built.
- `OLD` also gives `id` and `name`, for the button "Open member". Answer: accepted as built.
- With the lost answer of a claim the app gets `BAD_PROOF`, as with a WhatsApp proof today; app 0.87.0 then reads its link again (`gymFirstApi.ts` line 1208). Answer: accepted as built.
- Tests of deploy/panel that load `worker.js` or `assist.js` cannot run on the laptop (no packages there): the cloud runs them. Answer: accepted as built.
- The Become a member page (2.5): `down` has two values. Answer: `number` = only the line stands there, because no message can arrive; `silent` = the line, and the usual way with WhatsApp under it, because only a real message can end `silent` (the same reason as in design.md for the app). The page asks every 2.5 seconds and changes by itself when WhatsApp is back.
