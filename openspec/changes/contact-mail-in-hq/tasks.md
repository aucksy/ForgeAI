# Tasks

Tests are red before their code. All tests run in the cloud. Made-up names and addresses (`example.com`) only. Each test has the title of its scenario.

## 1. The mail Worker (deploy/mail)

- [x] 1.1 Card `docs/changes/R-1196.json` (as `R-1194.json`; lane full; `touches` R-1194) and tracker row F601
  Done 24 Dec 2026: card written, `card_check.py` 0 problems. The tracker row F601 is in another branch
- [x] 1.2 `deploy/mail/reader.js`: `words(v)` (coded header words, B and Q), `readMail(bytes)` -> `{ auth, text }`: folded headers, the first `text/plain` part that is no attachment, else the first `text/html` part stripped (comments, script, style, head and tags out, line ends for br, p, div, li, tr, basic and number entities);
  base64 and quoted-printable; the letter code of the part, else UTF-8; at most 5 levels and 50 parts. Under 80 lines. Proof: `deploy/mail/reader.test.mjs`: Hindi base64, windows-1252, nested parts, HTML only ("an email with only HTML"), an email cut at 64 KB, 6 hostile inputs of 64 KB
  Done 24 Dec 2026: red: "Cannot find module reader.js"; then 8 of 8 green. 8 hostile inputs (the plan said 6)
- [x] 1.3 `deploy/mail/worker.js` as in design "The way of one email", "The row" and "Saving". For a receiver that starts with 'hq-check@' only: var `MAIL_TEST` 'stop-forward' throws in place of the forward; 'stop-read' sends the copy and then loops until the run is killed.
  Proof: `deploy/mail/worker.test.mjs` with the panel's real migrations in Node's SQLite and a stand-in `message`: every scenario of the requirements "Each email is saved, passed on, and then read" (but "a final error stops the plan"), "Only plain words are kept" (but the processor time),
  "A sender is never called proven without proof" and "A flood does not fill HQ or the database" (but the two about HQ). Also: the row is there when `forward` is called; `raw` is not touched before it; two saves at once make one row; the query plan names `feedback_ip` two times and has no full scan; the log holds no address, subject or word;
  `reply` and `setReject` are never called; `MAIL_TEST` does nothing for contact@
  Done 24 Dec 2026: red: "Cannot find module worker.js"; then 23 of 23 green
- [x] 1.4 `deploy/mail/wrangler.jsonc`: name `mettleup-mail`, `compatibility_date` and the `WEB` entry as in `deploy/hq/wrangler.jsonc`, `main` 'worker.js', `workers_dev` and `preview_urls` false, the observability of design, `build` as in `deploy/gate` with `mail`; comment: "The mail rule of contact@mettleup.fit sends mail here. Way back: set that rule to the Gmail address. Never add the field addresses."
  Proof: `worker.test.mjs`: no `addresses`, no `routes`, `invocation_logs` false, one binding
  Done 24 Dec 2026: red with 1.3 (no file); then green in `worker.test.mjs`, "the settings"
- [x] 1.5 `scripts/ci/deploy_gate.py`: `"mail"` in `NAMES` and in the usage line; `scripts/ci/system_map.py`: `("deploy/mail/", "Mail server", SERVER)` after the gate; `apps/dashboard/test/legal/dataFlowsScan.ts` line 31: `'deploy/mail'` too; `.github/workflows/ci.yml` step "HQ Worker and page tests": `deploy/mail/*.test.mjs`. Proof: `test_deploy_gate.py` "still works: the deploy check", `test_system_map.py`
  Done 24 Dec 2026: `test_deploy_gate.py` 10 of 10, `test_system_map.py` green on the laptop. `scripts/ci/tryout_plan.py` knows `deploy/mail` too, so that a try-out round picks its tests

## 2. HQ (deploy/hq, apps/hq)

- [x] 2.1 `deploy/hq/web.js`, `deploy/hq/api.js` as in design "HQ". Proof: `hq.test.mjs`: "HQ is full", "HQ open the whole day" (one query over the mail rows; the plans of the others use `feedback_status`), "a person asks us to delete their email" (feedback with that id stays), "an old email marked "Not real"", "nobody looked", "a count cannot be read", still works: the other lines and lists, still works: the nightly clean-up; the three fields in its two exact `needs` objects.
  `backup.test.mjs`: still works: the nightly backup
  Done 24 Dec 2026: red: 11 of 70 in `hq.test.mjs` ("HQ is full", "a person asks us to delete their email" ...); then 70 of 70 green, `needsReads.test.mjs` 3 of 3, `backup.test.mjs` 33 of 33 (600 emails of the biggest size; `backup.js` has no change, so that test was never red)
- [x] 2.2 `deploy/hq/needsMail.js` as in design. Proof: `needsMail.test.mjs`: "HQ is closed", "a request for a call does not wait for the hour", still works: the email of HQ (its exact words change)
  Done 24 Dec 2026: red: 3 of 21 ("HQ is closed", "a request for a call does not wait for the hour", the exact words); then 21 of 21 green
- [x] 2.3 `apps/hq/public/logic.js`: the three lines, `needsTotal`, `needsRose`, `mailOf(text)` (header lines only before the first empty line), `answerLink(mail)`. Proof: `logic.test.mjs`: "HQ is open", "the sender failed the check", "a subject cannot make a line of its own", "the owner answers", "no good address"
  Done 24 Dec 2026: red: "does not provide an export named 'answerLink'", then "HQ is open" and "the sender failed the check"; then 46 of 46 green
- [ ] 2.4 `apps/hq/public/app.js`: `mailCard`, the choice `['mail', 'Emails']`, the words of design, `NEEDS_ICONS` 'feedback' for the three lines, the two counts in the check "One part of this list could not be counted", the new words about the email of HQ (also in `apps/dashboard/e2e/hq-system-uat.spec.mjs`).
  Proof: new `apps/dashboard/e2e/r1196-contact-mail-uat.spec.mjs`, made like the HQ part of `r1194-call-me-uat.spec.mjs` (390 px and 1280 px): each scenario of "The owner sees, answers and closes an email in HQ" that has a screen, "a forged name that passes another check", "Gmail refuses", "the text cannot be read"; no link inside the text; pictures `r1196-*.png`
  Built 24 Dec 2026: `r1196-contact-mail-uat.spec.mjs` (5 tests, 7 pictures at 390 px and 1280 px) is written and `node --check` and `e2e_lint.py` are clean. It has NOT run yet: tick this task after its first green cloud run (4.6)

## 3. Neighbours (deploy/panel, scripts)

- [x] 3.1 `deploy/panel/feedback.js` `dayCounts`: `AND source <> 'email'`. Proof: `feedback.test.mjs` still works: help and feedback
  Done 24 Dec 2026: red: 1 of 19 ("R-1196 still works: help and feedback"); then 19 of 19 green
- [x] 3.2 `scripts/feedback.py`: `source <> 'email'` in `new`, `all` and `mark`; `scripts/feedback_inbox.py` `NEW_SQL`: the same. New `scripts/ci/test_contact_mail_scripts.py`, and its line `python3 -m unittest discover -s scripts/ci -p 'test_contact_mail_scripts.py'` in `.github/workflows/ci.yml`, step "Release run self-tests (R-1099)". Proof: still works: sorting feedback
  Done 24 Dec 2026: red: 3 of 3; then 3 of 3 green, `scripts/test_feedback_inbox.py` 6 of 6, `test_step_reads.py` 11 of 11

## 4. Privacy page and lists (docs, apps/mobile)

- [x] 4.1 `docs/legal/privacy.body.html`, section 4D, after "Spoken feedback": "<strong>Emails to contact@mettleup.fit:</strong> we keep your email address, your name if your email shows it, the subject and the text in MettleUp HQ, our own system, so that we can answer fast. Attached files are not kept there. A full copy of your email, with its files, goes to our Gmail inbox."
  Section 6, after the feedback row: "Emails to contact@mettleup.fit" | "In MettleUp HQ: 1 year. Emails from robots: 30 days. Emails that we mark as not real: 30 days after that. In our Gmail inbox: until we delete them."; "A request for a call from the admin app's sign-in page" | "30 days".
  Section 5: Cloudflare, after "help questions and our replies,": "emails to contact@mettleup.fit,"; Google, before "Google Drive": "Gmail keeps the copy of emails you send to contact@mettleup.fit."
- [x] 4.2 `docs/legal/privacy-hi.body.html`, the same places: "<strong>contact@mettleup.fit पर भेजे ईमेल:</strong> हम आपका ईमेल पता, आपका नाम (अगर ईमेल में दिखे), विषय और आपके शब्द अपने सिस्टम MettleUp HQ में रखते हैं, ताकि जल्दी जवाब दे सकें। साथ भेजी फ़ाइलें वहाँ नहीं रखते। आपके ईमेल की पूरी कॉपी, फ़ाइलों के साथ, हमारे Gmail इनबॉक्स में जाती है।";
  "contact@mettleup.fit पर भेजे ईमेल" | "MettleUp HQ में: 1 साल। रोबोट के ईमेल: 30 दिन। जिन्हें हम असली नहीं मानते: उसके बाद 30 दिन। हमारे Gmail इनबॉक्स में: जब तक हम उन्हें न मिटाएँ।"; "एडमिन ऐप के साइन-इन पेज से कॉल की रिक्वेस्ट" | "30 दिन"; Cloudflare: "contact@mettleup.fit पर भेजे ईमेल,"; Google: "आप contact@mettleup.fit पर जो ईमेल भेजते हैं, उनकी कॉपी Gmail में रहती है।"
- [x] 4.3 (changed 24 Dec 2026) The date in "Last updated" stays 21 Dec 2026, as the change for sign-in browsers does it. The new lines are about people who write to us or ask for a call, not about what the member app keeps. So no member gets the terms question again, and no file of the member app changes.
  Under "What changed" of both files one line: "Added after that, for people who write to us or ask us for a call: sections 4D, 5 and 6 now say what we keep when you email contact@mettleup.fit or ask us for a call, and for how long." Then `python scripts/legal_pages.py`.
  Proof: `python scripts/legal_pages.py --check` (same); `apps/dashboard/test/crm/legalPages.test.ts`: "R-1196 the privacy page"
  Done 24 Dec 2026
- [x] 4.4 `docs/legal/data-flows.json`: a row `contact-mail` with every field of `help-feedback`: from "a person's mail program, through Cloudflare Email Routing", to "web server D1 (feedback, source email); Gmail (full copy)", who_sees "MettleUp (HQ); Google hosts the copy", keep_for as in 4.1, how_deleted "nightly clean-up (deploy/hq/web.js); Delete in HQ; by hand in Gmail",
  sections "collect/D, others, keep" and "hi-collect/D, hi-others, hi-keep", marker `deploy/mail/worker.js` has "mail/contact". `mail:d1_databases:WEB` in the row `cloudflare-d1`; `mail:observability` beside `gate:observability`. Proof: `dataFlows.test.ts`
  Done 24 Dec 2026: read with the readers of `dataFlowsScan.ts` in Node: no binding missing, none stale, all sections there. `dataFlows.test.ts` itself runs in the cloud (4.6)
- [x] 4.5 `docs/system-map/features.json`: a row `F-server-contact-mail` (`deploy/mail/worker.js`, `deploy/mail/reader.js`, `apps/hq/public/app.js`); the new lines in `F-hq-101`, `F-hq-122`, `F-server-208`, `F-server-needs-email`. Proof: the map check in the cloud run
- [ ] 4.6 Push to `lab/contact-mail`; read the results and the pictures; `fresh-eyes-screens` reads the pictures; a fresh helper reads the code for a lost email, a stranger's words shown as HTML and an address in a log. Fix each real find. Then `land/`

## 5. Live, each step with the owner's own yes that names it

- [ ] 5.1 Read only, in his personal Chrome: the live rule of contact@mettleup.fit. Write its action and target here, with date and time. If the target is not `FORWARD_TO`: write it under "Open from build" and stop. Then deploy the panel, HQ and `deploy/mail`. Proof: the privacy page read live in both languages ("the privacy page")
- [ ] 5.2 (program `deploy/mail/worker.js`, proof below) New rule: hq-check@mettleup.fit, "Send to a Worker", `mettleup-mail`. From his personal Gmail (not the one that gets the copies: Gmail hides the copy of an own email) send "HQ check 1" with "Made-up test email from MettleUp." and a made-up picture of 3 MB, and "HQ check 2" with 100,000 letters of made-up text and a made-up file of 10 MB.
  Proof, with date and time: the line in HQ within 60 seconds with the text on the card; both Gmail copies whole, one each; no `EXCEEDED_CPU` in the Worker's log ("a very big email"); "Answer" opens the mail program
- [ ] 5.3 In `deploy/mail/wrangler.jsonc`'s folder: `npx wrangler deploy --var MAIL_TEST:stop-forward`; send "HQ check 3". Read for up to 24 hours: the answer that the sending Gmail gets (a "not delivered" email holds the SMTP code), the state in Cloudflare's Email Routing log, and the word `again` in the Worker's log. Proof: these three, written here with date and time.
  Good: `again` comes and no 5xx; the card has the text and "Gmail has not taken the copy yet." A 5xx: "a final error stops the plan": delete the test rule, write the code under "Open from build" and stop
- [ ] 5.4 In `deploy/mail/wrangler.jsonc`'s folder: `npx wrangler deploy --var MAIL_TEST:stop-read`; send "HQ check 4"; read the same. Good: one copy in Gmail, no "not delivered" to the sender, the card says that HQ has no text. Proof: the same three as in 5.3, with date and time. Else: as in 5.3
- [ ] 5.5 In `deploy/mail/wrangler.jsonc`'s folder: `npx wrangler deploy` without the var. Proof: "HQ check 5" in HQ and in Gmail, with date and time. Set the rule of contact@mettleup.fit to "Send to a Worker", `mettleup-mail`; delete the rule of hq-check@mettleup.fit; send "HQ check 5" to contact@ and see it in HQ and in Gmail. Delete the made-up emails in HQ
- [ ] 5.6 After 7 days read counts only: rows by `input`, and the log words `not saved`, `limit`, `not forwarded`, `no text`. A fresh agent runs openspec-verify-change and writes verify.md, one row for each scenario with its exact title ("the way back": the written step and the old target of 5.1). Archive

## Open from build

- 1.2: `reader.js` has about 115 lines, not under 80: each search goes through the text once, so that a hostile email cannot use up the processor time. On the laptop a hostile 64 KB took 5 to 17 ms. Answer: accepted; one pass matters more than the number of lines.
  It runs after the forward. The limit of Cloudflare (10 ms) is tried live in 5.2.
- 1.3: the first email that a limit stops reads the mail rows two times (at most 6,000 rows), because the one step does not say which limit it was. After it, the database counts nothing for that sender for 10 minutes; it only looks for the one row by its key. Answer: accepted; it happens once in 10 minutes for one sender.
- 1.3: also after "not saved" the Worker tries to write 'copy sent', at most 5 seconds more. A late answer of the database can have made the row, and its card would say "Gmail has not taken the copy yet". Answer: accepted; a late row then says "not taken yet" for a short time, and no email is lost.
- 1.3: step 4 throws our own words, "not forwarded" (review of the code, 24 Dec 2026). Answer: right; no text of the provider goes to a stranger.
- 4.4: the row `contact-mail` says "not deployed". In 5.5 change it to "live". Answer: yes, 5.5 changes that word.
- `deploy/mail` is not in the "never in the phone app" lists of `phone_gate.py` and `release_scope.py` (`deploy/gate` is not either). So a change of it can ask for more phone tests than it needs. It never asks for fewer. Answer: left; it only costs phone tests, it never skips one.
- 2.1: a mail list row holds `input` (the kind) beside the columns of feedback, because the card needs it. The nightly clean-up asks for `input` too: its old test in `hq.test.mjs` now has all migrations of the panel (live has them). Answer: accepted; the card needs the kind, and nobody outside HQ gets it.
- 2.1: `mailFull` is true, false or null (cannot be read). It can be up to 10 minutes late (24 hours and all kept), because each running copy of HQ remembers its last count; 400 that wait is seen at once. Answer: accepted; the limit that matters, 400 that wait, is seen at once.
- 2.2: the big list of gyms is still asked only when the hour is over. So an email that a call sends early does not name a new gym; that gym comes in the next email. Answer: accepted; the new gym comes at most one hour later.
- 2.2: an early email starts the hour again. A help question that waits then can wait up to one hour more. Answer: accepted; one hour more, and the question stands in HQ from the first minute.
- 2.4: `apps/hq/public/index.html` got `format-detection` (no). An iPhone makes phone numbers in a text into links by itself, and "nothing in them can be tapped" was not true there. It is for all of HQ: the real "Call" links stay. Answer: accepted; a stranger's text must not become a link.
- 2.4: for a robot the top line has both: "Email to contact@mettleup.fit" and "From a robot". "Your answer goes to another address" stands only on a card that has "Answer". Answer: accepted; both are true.
- 2.4: the plan says "the two counts" for "could not be counted": `mailsWaiting` and `mailsQuiet` (when one cannot be read, all three are null). Answer: accepted; no number is shown that was not counted.
- 1.3 (25 Dec 2026, TF-406, run 51760180570): the test "saving fails" in `deploy/mail/worker.test.mjs` moved its clock before the 5 seconds had begun, on a busy machine. Answer: the test waits until the database is asked; no program file changes. With a key that takes 40 ms the old test is red and the new one green.
