# Proof of gym-money-out-of-hq (R-1394)

| Run | What | Result |
| --- | --- | --- |
| Laptop, 28 Dec 2026 | deploy/hq/hq.test.mjs, the new test on the old server file | Red, as it must be |
| Laptop, 28 Dec 2026 | deploy/hq/hq.test.mjs, all 94 tests on the new file | Green |
| 52220537930 (try-out, 14e330a7d, 28 Dec 2026) | hq-gym-money and hq-pay-uat with 6 other files: 39 browser tests; 4,850 unit tests | 39 of 39 browser tests pass. 1 unit test red, and it is right: the new words of the agreement stood before the Apple line. Order changed, repaired |
| 52248669621 (whole run, ccd35fdf8, 28 Dec 2026) | Every job, with R-1392 | Green |

## Pictures read (28 Dec 2026; skills impeccable and ui-ux-pro-max)

- All gyms, phone 360 dark and computer light: no takings; each head stands over its own column.
- One gym, both sizes: 8 boxes and no money. "Receipts cancelled this month" shows 3.
- Seen, and not from this change: on a phone the label "Free trial: 72 days left" stands 2 points over the edge of its card, and the button "Export these gyms (CSV)" touches the first card. Both go on the list for later.

## Each scenario of the spec and its proof

SERVER = deploy/hq/hq.test.mjs "the money a gym took never goes to the page". BROWSER = apps/dashboard/e2e/hq-gym-money.spec.mjs.

| Scenario | Proof | State |
| --- | --- | --- |
| the list of gyms | SERVER, BROWSER | PASS |
| one gym | SERVER, BROWSER | PASS |
| after a change | SERVER: status, trial, plan | PASS |
| still works: open support window | The code of the support pages is not changed; no new test | PARTLY |
| still works: cancelled receipts | SERVER, BROWSER | PASS |
| still works: money paid to MettleUp | e2e/hq-pay-uat.spec.mjs | PASS |
| still works: the list on a phone and a computer | BROWSER | PASS |
| the words | scripts/legal_pages.py --check; the version is the same (terms.ts) | PASS |

Not looked at on the live HQ: it is not live.
