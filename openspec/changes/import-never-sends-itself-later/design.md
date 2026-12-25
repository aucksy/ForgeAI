# Design

`apps/dashboard/src/crm/data/outbox.ts`:
- `isImportSave`: the records hold a new receipt of an import (`importId`, not cancelled), or a new membership of an import (`importId`, and `updatedAt` is still `createdAt`), so plans without a paid amount count too. A later change of an imported plan moves `updatedAt`, so it is no import. `isMoneyPush` is false for it, and `pushOnce` in `cloud.ts` keeps nothing of it, not on the device and not in memory. The next action reads the gym again (STALE) and is saved at once.
- `replayRecords`, kind `push`: an import that an older panel kept is not sent; the desk gets one line. When all its receipts are on the server already, it leaves the list without a line. When nobody saved in between, it is sent whole, as it was written, without a line.
- `replayRecords`, kind `push`, a cancelled receipt: the server's own receipt is sent with the cancel and the reason. Cancelled by another device already, or gone: nothing is sent.
- `waitingSummary` and `waitingList`: a cancel that waits is not counted as money taken; its row (`ui/offline.tsx`) says "Cancel of receipt …".

`asWrittenBy` in `cloud.ts`: the cancel of a receipt keeps the name of the person who took the money.

| State | Result |
|---|---|
| Import stopped, another device saved in between | nothing of the import is on the server; the page says what to do |
| Import had landed, only the answer was lost | "Undo this import" finds it and takes it away |
| Import stopped, page closed | nothing waits; the page's words said what to do |
| Payment or sale stopped | waits on the device, as today |
| Cancel stopped, two tabs | one sends, as today |
| Signed out | a cancel waits on the device, as today |

A panel tab that was opened before the deploy keeps the old code until it is loaded again. The desk line for a kept import is also shown to the front desk, until somebody taps OK.

Risk: medium, because it is money. Undo: this commit back.
