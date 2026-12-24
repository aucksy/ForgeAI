# Review of R-1236 (goldfish-critic, fresh, 24 Dec 2026 03:25 IST, plan and code)

| # | Find | Answer |
|---|---|---|
| 1 must | The gym server's own clean-up fails: the parts after it do not run, and the line did not name them | Repaired: then every part counts (`failedParts`), test in `hq.test.mjs` |
| 2 must | Nights were counted for any part together: a false line, a wrong number | Repaired: each part has its own nights and its own "since", tests |
| 3 must | A night that stops in the middle writes nothing and is never told | Repaired: no record for 54 hours gives a line, test |
| 4 must | English helper cost not readable was shown as 0 | Repaired: `monthUseOrThrow`; the list says "could not be read", the total "at least", test |
| 5 must | Old wrong rows in `assist_limits` stay | Read live 24 Dec 03:26 IST: the table has 0 rows. Nothing to correct |
| 6 must | An HQ tab open during the deploy could save 0 | Repaired: the answer field has a new name, an old tab shows no form |
| 7 nice | One table not readable hid two costs | Repaired: each part is read by itself, test |
| 8 nice | A row with only minutes lifted a trial gym's share of the money pot | Repaired in `deploy/panel/assist.js` (`per_day >= 0`) |
| 9 nice | "Not live yet" could hide a real stop | Repaired: all the functions are live, so it counts as failed |
| 10 nice | New page with an old server: the gym page did not open | Repaired by the new field name (6): the page shows the "not ready" line |
| 11 nice | "Normal limit." stayed above "Saved: 80" | Repaired, browser test |
| 12 nice | "Old gym data" and "Nothing is lost" were unclear | Repaired: the parts are named, and the line says that records stay longer than promised |
