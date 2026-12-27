# Verify: private-reply-stays-private (R-1258)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
Live database: 0203 since 26 Dec 2026, 21:42 IST ("read back right", docs/qa/live-db-changes.txt). Its own test ran in the cloud only (run 51978057883), not on the live database; on live the file was read back.
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| a complaint gets a reply | PASS | `supabase/tests/0203_private_reply_words.sql` (16 checks), "complaint" (owner) and "desk" (front desk, sent to "Gym admin"): the exact sentence and the page /shop/message.<br>The tap: `apps/mobile/test/lib/alertRoute.test.ts` allows that page, `apps/mobile/test/shop/gymMessages.test.ts` opens the side "The gym". No real phone was used |
| feedback without a name gets a reply | PASS | the same database test, "nameless" |
| the member reads the reply in the app | PASS | the same database test, "inapp" (the whole text), "list" (the app's own list call gives it), "unread" and then "read" (new until it is read). No app file changes, so no screen was opened |
| the panel saves the reply two times | PASS | the same database test, "complaint2" (one pop-up, no words of the reply) and "inapp" (the reply sent twice with one id is there once) |
| still works: a question gets a reply | PASS | the same database test, "question", "long" and "feedback" (with a name).<br>120 characters: `deploy/hq/push.test.mjs`, "line keeps the first line and cuts a long one" |
| old notes get the sentence | PASS | the same database test, "oldnotes".<br>`apps/dashboard/test/crm/privateReplyNotes.test.ts`: the commands in the test are word for word those of the file |

Count: 6 PASS, 0 FAIL, 0 NOT PROVEN.
