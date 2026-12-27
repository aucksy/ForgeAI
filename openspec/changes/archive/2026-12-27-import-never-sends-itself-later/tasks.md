# Tasks (apps/dashboard)

- [x] 1.1 `apps/dashboard/src/crm/data/outbox.ts` (`isImportSave`, `isMoneyPush`, `replayRecords`, `IMPORT_NOT_FINISHED_WORDS`, `waitingSummary`, `waitingList`), `apps/dashboard/src/crm/ui/offline.tsx` (`waitingRowWords`) and `apps/dashboard/src/crm/data/cloud.ts` (`pushOnce`, `asWrittenBy`).
- [x] 1.2 `apps/dashboard/test/crm/importNotSentLater.test.ts`, 15 tests: 10 are red on the code before this change; the others are "still works" and negative tests.
- [x] 1.3 A fresh critic, two rounds; `review.md`.
- [x] 1.3b F2 of the verifier: `unconfirmedFor` (cloud.ts) and `moneyIn` (outbox.ts) leave out the cancel of a receipt (`isReceiptCancel`); one test each in `offlineReview.test.ts` and `offlineMoneySaid.test.ts`.
- [x] 1.4 GitHub Actions green: the panel tests, the type check and the browser journeys. (Done: run 51978057883 on d76034db1, all jobs green.)
- [x] (25 Dec 2026, entry 2026-12-26) 2.0 One ADMIN_NEWS line in the commit of the panel deploy: "If you cancel a receipt and the internet stops, MettleUp now keeps it on that device and saves it when the internet is back."
- [ ] 2.0b After the panel deploy: load every open panel tab at our desk again. (26 Dec 2026: the panel is live since 22:21 IST; no note says that the open tabs were loaded again. 27 Dec 2026: the panel is live again, newer, since 19:50 IST; the test desk was opened new after it. A tab that nobody loaded again since 26 Dec is not proven.)
- [x] 2.1 After the panel deploy (his yes): `verify.md` by a fresh agent, one row for each scenario. Then the change is archived. (26 Dec 2026: `verify.md` is up to date. 27 Dec 2026: 15 PASS, archived.)
- [x] 1.5 Two finds of the reader of the code (25 Dec 2026): the words when a cancel waits, and no "All sent" after an old import; `importNotSentLater.test.ts` 17 of 17 on the laptop.
