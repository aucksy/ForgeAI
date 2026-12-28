# Design: gym-money-out-of-hq

**D1. The server.** `noGymMoney(answer)` in deploy/hq/api.js takes `moneyThisMonthP` and `moneyLastMonthP` out of an answer, or out of each row of a list. It stands in `db`, the one way from the page's questions to the database, so the list, one gym and the three changes (status, trial, plan; each gives the gym's counts back) all pass it. An answer that is no object stays as it is. The email for HQ (needsMail.js) reads the list on the server only and names no money.

**D2. The page.** apps/hq/public/app.js: the column in `gymRow`, its head, and the box on the gym's page go. `rupees` is no longer used in this file, so its import goes. The download of gyms (CSV) has no money, and stays.

**D3. The agreement.** docs/legal/data-agreement.body.html, section 2: "totals (for example, how many members and check-ins you have)". The line "What changed" at the end names it. The page is made again with scripts/legal_pages.py.

**D4. The database.** `hq_gyms` and `hq_gym` (0215) still count the sum for the HQ server. It stops at the server. While a gym opens its records for our support, HQ shows single receipts, as section 4 of the agreement says; that does not change. A later database step can take it out; none is needed now.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| HQ (Aakash) | Members, check-ins, last activity, plan; not the gym's money | The same as before |
| Gym owner | The shorter line in the data agreement | Nothing new; no new tick |
| Front desk, trainer, member | Nothing new | Nothing new |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| HQ changes a gym's plan, trial or status | HQ | The same page with the new state, without the sum | At once |
| HQ no longer gets the sum | Gym owners | Section 2 and "What changed" of the data agreement page | When the panel is deployed |

## States

- An old HQ page in an open tab with the new server: it would show an empty sum for the two places until a reload. Only our own HQ people have it open.
- The new page with the old server: the sum comes and nothing shows it.
- A gym with no money: the same as any gym.

## Impact map

| Part | Neighbour that uses it | How it stays right |
| --- | --- | --- |
| Each answer of the database in deploy/hq/api.js | the changes of status, trial and plan | still works: the changes of status, trial and plan (deploy/hq/hq.test.mjs, e2e/hq-pay-uat.spec.mjs) |
| The list of gyms | the tap on a row on a phone and a computer | still works: the tap on a row on a phone and a computer (e2e/hq-gym-money.spec.mjs) |
| The page of a gym | cancelled receipts and money paid to MettleUp | still works: cancelled receipts and money paid to MettleUp (e2e/hq-gym-money.spec.mjs, e2e/hq-pay-uat.spec.mjs) |
| The download of gyms (CSV) | the file with all gyms | still works: the file has the same columns; it never had money (deploy/hq/hq.test.mjs) |
| The data agreement | the tick of an owner | still works: the tick of an owner; the version is the same, so nobody is asked again (test/crm/terms.test.ts, test/crm/legalPages.test.ts) |
