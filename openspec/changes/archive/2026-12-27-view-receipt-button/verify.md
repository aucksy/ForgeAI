# Verify: view-receipt-button (R-1192)

CI run 51482600999 on commit 6d5ab1c87, all jobs green, 24 Dec 2026; pictures f587-* read. PASS = the named test was green in that run, and I read what it asserts.

| Scenario | Proof: test file and test name | Verdict |
|---|---|---|
| Money on a phone | `apps/dashboard/e2e/money.spec.mjs`, "F587 "View receipt" stands on each payment: member page, Money on a phone, Money on a computer, also a cancelled one": a tap on the receipt opens "Receipt 2026-27/0001"; the tap place is 44 px high or more | PASS |
| Money on a computer | the same test at 1280 px: "View receipt" stands in the row beside "Cancel receipt", and a click opens the receipt | PASS |
| a cancelled receipt | the same test: the receipt opens and says "Cancelled: this receipt does not count" | PASS |
| cancel still works | the same test cancels a receipt with its reason through the form | PASS |

Count: 4 PASS, 0 FAIL, 0 NOT PROVEN.

## Live

27 Dec 2026, about 01:31 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): Money of the test gym shows 2 receipts, each with "View receipt" beside "Cancel receipt". The page of one member shows "View receipt" under receipt 2026-27/0004. Not tapped.
