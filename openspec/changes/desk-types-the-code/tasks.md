# Tasks (build only after the owner's yes; Full lane; the private page is part of this folder for the builder)

## 1. Databases
- [ ] 1.1 `supabase/migrations/0227_desk_code.sql` as in design.md "Database step 0227", and the private page's limits. Changed functions only with exact text swaps on `pg_get_functiondef` (pattern: 0133). Undo file beside the private page.
- [ ] 1.2 `supabase/tests/0227_desk_code.sql`: each scenario of "counts for that gym only", all answers, limits, staff with and without the "Trainer" tick, paused gym, two people on one number, two desks, clean-up, delete a gym, delete my data. First red on the newest file before 0227.
- [ ] 1.3 Add `desk_numbers` to the keep rules (0136), the test-member reset (0175) and the deletes (0134, 0210). Proof: their own tests with one row more.
- [ ] 1.4 `owner_app_members` gives `confirmed_by`. An old panel ignores it.
- [ ] 1.5 `deploy/panel/migrations/0021_desk_code.sql` (D1), and the same in `sqliteD1.mjs` tests. It goes live BEFORE the panel.

## 2. Panel server (deploy/panel)
- [ ] 2.1 `deskCode.js`: POST `/api/desk-code`, and `deskCode` in GET `/api/switches`, the door, the exact order of design.md. No number, code or name in a log. Tests `deskCode.test.mjs`: every answer word, no session, lost answer, double tap, two desks, half-way stop, WhatsApp verifies at the same moment, all three settings.
- [ ] 2.2 `phoneInbound.js`: a row with `desk_gym` gives a proof with purpose `desk` and the nonce of the row; `start` takes `page`; `start` and `status` add `down` and `desk` only while they are true. The whole old test file stays green unchanged; new tests red before.
- [ ] 2.3 `whatsappStatus.js`: one function `whatsappNow(env)` for the route and the door; rows with `desk_gym` are left out. Test, red before: silent + one desk yes = still silent.
- [ ] 2.4 `worker.js` route; `wrangler.jsonc` `DESK_CODE: "off"` with its three words explained. `scripts/smoke` reads `deskCode` in GET `/api/switches` after a deploy.
- [ ] 2.5 `join-online.html`: when WhatsApp is down: "WhatsApp is not working right now. Please ask the front desk to add you." English and Hindi.

## 3. Gym panel (apps/dashboard)
- [ ] 3.1 `crm/ui/DeskCodeCard.tsx` with the words of design.md, above "Needs you" on Today, for owner and front desk; `logic/deskCode.ts` pure: cleaning and words. The switch comes from `gympage/pagesOpen.ts` (new: ask when Today opens and the answer is older than 5 minutes, and on "Refresh"); no new timer (`requestBudget.test.ts` stays as it is). A first version of the card is on branch check/try/desk-code-card.
- [ ] 3.2 "Number verified at the desk by {name}" in Joined in the app and on the member page.
- [ ] 3.3 Demo panel: the made-up server answers it, closed by default; `?desk-code=on` opens it in tests only.
- [ ] 3.4 Hinglish, help article (deploy/panel/helpArticles.js), ADMIN_NEWS only when the door is not `off`. Privacy notice: one sentence "Your gym's front desk can confirm your number when WhatsApp is not working."
- [ ] 3.5 Unit tests, and one browser test: closed, open, each answer, two people, phone 360 and computer, light and dark, keyboard only.

## 4. Member app (apps/mobile), next version
- [ ] 4.1 `waCheckPhase.ts`: phase `down` (words of design.md), before all others except offline; `findGym.ts` and `findGymApi.ts` read `down` and `desk`, and send `page`.
- [ ] 4.2 `WaCheckWaiting.tsx`: the look. `number`: WhatsApp does not open. `silent` or key refused: it opens as today, with the one line more. The desk line shows only on the page that joins a gym. Android and iPhone.
- [ ] 4.3 QA answer `mettleup://qa-plan?wa=down|down-desk|silent-desk`; one phone flow in a try-out round first, then the fence.
- [ ] 4.4 What's new only when the door is not `off`.

## 5. Proof
- [ ] 5.1 Land branch, whole cloud run and J1 to J8 green. A fresh reader of the code (Full lane) with the private page.
- [ ] 5.2 With his yes for the live step: 0227, D1 0021, then the panel with `off`. Read GET `/api/switches`: no `deskCode`.
- [ ] 5.3 On Crispy Curves only, with his yes that names it: `on` for 15 minutes, one test phone with app 0.87.0 or 0.88.0, a number of the test list. The app goes on with no WhatsApp message. One time signed in, one time not. Then his pick of the question (`auto`, or `off`).
- [ ] 5.4 docs/system-map rows of joining and of Today; verify.md by a fresh agent; archive.

## Open from build
