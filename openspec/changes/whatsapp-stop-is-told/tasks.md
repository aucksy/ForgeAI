# Tasks (deploy/panel, deploy/hq, apps/hq, scripts/watch)

Commit subjects: `R-1223 F551: <what>`. Tests first; write the red line under the task.

- [x] 0.1 Live read, counts only (D1 forgeai-web, table phone_inbound), 23 Dec 2026 19:14 IST: 79 tries, 60 numbers, 16 with a message, longest row without a message 19. Proof: design A3 holds the numbers.
- [x] 1.1 `deploy/panel/whatsappStatus.js`, `deploy/panel/whatsappStatus.test.mjs`, `deploy/panel/worker.js`, `deploy/panel/phoneInbound.js` and its test: design A. Tests for the "heard" row: the verifying goes on when its write fails. Proof: `node --test deploy/panel/whatsappStatus.test.mjs`.
  Red before: `whatsappStatus.test.mjs` "Cannot find module ... whatsappStatus.js"; `phoneInbound.test.mjs` 26 pass, 2 fail (the two F551 tests: no "heard" row, no log line). Green: 20 of 20, 28 of 28.
- [x] 1.2 `deploy/hq/alarmMail.js`, `deploy/hq/whatsappAlarm.js`, their tests, `deploy/hq/worker.js`, `deploy/hq/wrangler.jsonc`: design B, B2. One test for each row of the table in B. Proof: `node --test deploy/hq/whatsappAlarm.test.mjs`.
  Red before: both files "Cannot find module" (alarmMail.js, whatsappAlarm.js). Green: 3 of 3 and 23 of 23; readLogAlert 7, panelPush 12, payFeed 11 still green.
- [x] 1.3 `deploy/hq/api.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js` and their tests: design B3. Proof: the tests; a picture of the red line on HQ from the browser tests.
  Red before: `logic.test.mjs` "does not provide an export named 'whatsappLines'"; `hq.test.mjs` "needs: says how WhatsApp is" fails. Then the "rings once" assertion was red
  (the pop-up rang each minute): fixed in needsRose. Green: logic 34 of 34; hq 52 of 53 (R-467 needs the package @anthropic-ai/sdk, not on this laptop: CI runs it).
  Waits for the cloud: the pictures 13 and 14 of apps/dashboard/e2e/hq-backup-uat.spec.mjs.
- [x] 1.4 `scripts/watch/outage.mjs`, `scripts/watch/watch.test.mjs`: design B4. Proof: `node --test scripts/watch/watch.test.mjs`.
  Red before: "does not provide an export named 'whatsappOk'". Green: 9 of 9.
- [x] 1.6a `deploy/panel/robotPhones.mjs`, `deploy/panel/robotPhones.test.mjs`: the reserved list and the mark `robot-`. Lands with the alarm.
- [x] 1.6b (on main since 24 Dec; was on its own branch build/robots-and-retry with TF-253's retry for the other app builds; lands with the next full phone round, because its files run every phone test) `.github/workflows/ios.yml` (the two places of A4), `apps/mobile/qa/run-device-qa.sh` (part u1023, flow uat1a), `apps/mobile/qa/uat-1a-signup.yaml`: numbers of the reserved list. Proof: a test in deploy/panel that reads both files and finds the prefix 98765001 in all three places; one iPhone and one Android try-out of those parts.
  Red before: `robotPhones.test.mjs` "both iPhone tests that start a real try use the reserved list" (the old formula). Green: 3 of 3.
  Waits for the cloud: one iPhone try-out of ios-r917-join (big, small) and ios-r866-verify; one Android run of part u1023.
- [x] 1.5 `docs/changes/R-1223.json`, `docs/system-map`, `docs/WHATSAPP-SETUP.md` (one part "The alarm": what each word means and what to do). `apps/dashboard/src/crm/logic/whatsNew.ts`: none: owners and members see nothing new. Proof: card check, system map test.
- [x] 1.7 The 10 finds of the code review of 23 Dec 19:35 (review.md, "Code review 23 Dec 19:35").
  Red before: robotPhones "does not provide an export named 'markRobot'"; whatsappStatus "does not provide an export named 'COUNT_FROM'"; whatsappAlarm 22 pass, 7 fail; watch 9 pass, 1 fail (500 or more).
  Green: robotPhones 5 of 5, whatsappStatus 24 of 24, phoneInbound 28 of 28, whatsappAlarm 29 of 29, watch 10 of 10. The pop-up test is red when the alarm runs before the pop-ups (tried).

## Live (after his yes, one step in each call)
- [ ] 2.1 Cloudflare, personal window: simpleapps108@gmail.com is a verified destination address of that account; mettleup.fit may send email (Email Service, free). The DNS lines that it adds are read first, and mail to contact@mettleup.fit still arrives after it. Written in `verify.md`. Proof: a picture of the address list, and one mail that arrived.
- [x] 2.2 (live; read on 29 Dec 2026, 08:54 IST: `down: null`, `sure: true`, `keyOk: true`) Panel deploy. Proof: /api/whatsapp/status answers `down: null` and Meta's word was read (`sure: true` or the log line shows why not; then this part is reported as blind).
- [x] (both counts done, 27 and 29 Dec 2026, no change needed, see verify.md) 2.5 BEFORE 28 Dec 2026, 06:00 IST (`COUNT_FROM`), with 1.6b on main; if 1.6b is not on main on 27 Dec, `COUNT_FROM` moves first, with a panel deploy: the same live count as 0.1, only tries after that time and without the rows `robot-%`. If the longest row of real people is 3 or more, SILENT_PEOPLE becomes 2 times that row first. Then the same count again 2 days later. Proof: both counts in `verify.md`.
- [ ] 2.6 HQ deploy, after the panel deploy (it does not wait for 2.5). Proof: the next check at a minute that ends in 5 writes nothing (no KV entry), and HQ shows no WhatsApp line; both in `verify.md`.
- [ ] 2.3 The KV entry `alarm/whatsapp-down` is set by hand to bad, second time, with `why: silent`, `test: true`: the next run sends the real "stopped" words with the subject "TEST: WhatsApp stopped" and clears the entry. Proof: the email is in his Inbox, not in spam.
- [ ] 2.4 The entry is set by hand to told, with `badSince` before the last message: the "works again" email comes. Then delete the KV entry: what the test leaves in it must not hold back or change a real email. Proof: the email, and the entry is gone; both in `verify.md`.

## Open from build
- When is `sure` false? (A3 "nobody tried since heardAt" would hide good news after each message, and B counts on 2 good checks.) Built: false when Meta did not say how the number is, or when no message and no try is left in the rows. Because Meta can stay blind, HQ needs `sure` only for `number` and `replies`; `setup` and `database` are good again as soon as the panel says so; `silent` ends only with a newer `heardAt`. Answer: yes, keep it as built. One change: for `replies` any Meta answer about the key is enough (`keyOk`).
- Is a missing WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID `setup` or `token`? Built: `replies: "token"` (people can still verify), Meta is not asked. Answer: yes, keep it as built.
- What if another fault comes on top after `silent` was told? Built: the entry keeps `silent`, so only a new message ends it. Answer: yes, keep it as built.
- What does "works again" say when only the replies are back and nobody can verify? Built: no email until both are good; the replies line stays on HQ till then. Answer: yes, keep it as built. One change: add the sentence when replies are still broken.
- What is `<heard>` when our rows hold no message (longer than 2 days)? Built: "no message has reached MettleUp in the last 2 days" in the place of "since <heard>". Answer: yes, keep it as built.
- How does HQ know "switched off" when both entries are cleared? Built: the first entry becomes `{ "off": true }`, and it is deleted when WhatsApp is on again. Answer: yes, keep it as built.
- The words of the red line on HQ are not in the design. Built: "WhatsApp is not working since <time>: <why>. New members cannot join, and owners cannot reset their PIN. Tell Claude: whatsapp alarm, <word>." and "WhatsApp replies are not working since <time>: ...", from the words of the email. Answer: yes, keep it as built. One change: since = last message for `silent`.
- One more check in the outage watch, or two? A check has one fixed `members` value. Built: two on the same address, "Verify with WhatsApp" and "WhatsApp replies" (members not affected), so 9 checks. Answer: yes, keep it as built.
- When in the minute does the alarm run? Built: after the pop-ups (its one call is taken off their budget before), so a slow alarm cannot hold them back. The read log runs in the minutes that end in 3, not 0. Answer: yes, keep it as built.
- What if the send of a reminder or of "works again" fails? Built: as for the first email, tried again at the next check. Answer: yes, keep it as built.
