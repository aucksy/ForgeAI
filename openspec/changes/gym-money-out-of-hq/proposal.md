# The gym's money leaves HQ (change id: gym-money-out-of-hq, card R-1394)

Source: tracker row F645, his own question of 28 Dec 2026: "why did we decide to show in the HQ app how much money the gym is making a month? I'm not sure if that is required or not." Read in the code of 28 Dec 2026 (44571228f).

## Mentor view

- **Right problem: yes.** What a gym earns is its own business. MettleUp has fixed prices per plan, so no price, no limit and no help of ours needs that sum.
- **Simpler way:** hide it on the page only. Not good: the sum would still travel to the browser.
- **What not to build:** a switch for it, or a new database function now.
- **My recommendation:** take it off the two pages and out of the answer of the HQ server. The members, check-ins and last activity still tell if a gym is alive.

## Owner summary

1. HQ, All gyms: the column "Gym takings this month" goes.
2. HQ, one gym: the box "Gym takings this month" goes. "Receipts cancelled this month" stays (a count, no money).
3. The HQ server no longer sends the sum to the browser: not in the list, not for one gym, and not after a change of a gym's status, trial or plan.
4. The data agreement for gyms no longer says that we see how much money came in.

What a gym pays to MettleUp stays in HQ. That is our own money.

**Cost.** Rs 0. No database step. HQ goes live first and the gym panel after it, on your yes. So the agreement (it is a page of the panel) is never ahead of the truth.

**Questions for you:** none.

## Root cause

- **What was missed:** the first list of numbers for HQ had no question "what do we decide with this number?".
- **First stage that could have caught it:** the plan.
- **Type:** DATA-WITHOUT-A-USE.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-227: HQ sees counts of each gym, no member rows | All gyms | Kept, with one number less |
| 0215 (F-row of 27 Dec 2026): an imported payment does not count in the takings | the database function | Stays; the HQ server drops the sum before it answers the page |
| Data agreement of 24 Dec 2026 | section 2 | One example less. The version stays 2026-12-24, an exception with a reason: we see less and nothing else changes for the gym. It is written in terms.ts, and the question to Aakash says that no gym has to agree again |

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: his own question
- Owner yes: "whatever is the best way to fix these issues, you should take these decisions yourself. Should not wait for me." (28 Dec 2026, 08:54 IST, the "Needs you" chat, in the same message as his question; the main chat decided to take it out)
- Preview: no: it changes HQ and one legal page
- Critic review: done 28 Dec 2026, 6 points, all answered in review.md (4 repaired, 1 kept with a reason, 1 follows with the map)
- No new design: one column and one box less
- Needs his own yes later: the HQ deploy, before the panel deploy; the question names this removal in plain words

## Capabilities

### New Capabilities
- `hq-gym-totals`: which totals of a gym HQ gets.

## Impact

apps/hq/public/app.js; deploy/hq/api.js; apps/dashboard/src/crm/auth/terms.ts (comment); docs/legal/data-agreement.body.html; apps/dashboard/public/data-agreement.html; docs
