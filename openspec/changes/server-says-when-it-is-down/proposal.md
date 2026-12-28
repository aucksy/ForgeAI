## Owner summary
**What changes:** when our gym server or WhatsApp's server stays silent, we stop waiting: after 14 seconds for the gym server, after 8 seconds for WhatsApp. Then the person reads "try again" and not an endless wait. And a gym's web page that does not open because of a fault on OUR side says so. Before, it said that the gym may have taken its page down.
**Cost:** nothing. It goes live with the next gym panel. Gym web pages are switched off today, so the new words show only after they are switched on.

## Mentor view
Good and small. It protects joining, and it stops us from blaming a gym for our own fault.

## Why
Audit D-64 (FN-B-run-server-panel-worker-a-01) and D-30, web page part (FN-B-run-web-pages-a-01).

## Root cause
The one function that asks the gym server had no time limit. A half answer counted as "no such page". One page served two different cases: "not there" and "we are down".

## What Changes
- 14 seconds: shorter than the 15 seconds that our pages wait, longer than a busy database that still answers.
- An answer that stops half-way is a fault, not an empty answer, so a good page is never kept as "missing".
- The page of our own fault is not kept by the browser, and has a "try again" link.

| Who sees what | |
|---|---|
| Person who joins or opens a gym page | an answer after 14 seconds at the latest |
| Visitor of a gym page while our server is down | "There is a problem on our side. The gym did not take its page down." |

| Other side | |
|---|---|
| Gym, HQ | no change |

## Impact
`deploy/panel/worker.js`, `gymPageServe.js`, `phoneInbound.js`, `phoneCode.js`. Still works: a wrong link says "This gym page is not here"; a join that was saved but not answered is not made twice (once-only ids).
