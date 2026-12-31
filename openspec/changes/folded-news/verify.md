# Proof of folded-news (R-1393)

| Run | What | Result |
| --- | --- | --- |
| 52220537930 (try-out, 14e330a7d, 28 Dec 2026) | folded-news, whatsnew, bell-inbox-uat, r561-uat, r1320-replies-uat, today-handled-uat, hq-gym-money, hq-pay-uat: 39 browser tests; 4,850 unit tests; types and build | 39 of 39 browser tests pass. 1 unit test red, and it is right: it wants the Apple line first in the data agreement (R-1394). Repaired |
| 52248669621 (whole run, ccd35fdf8, 28 Dec 2026) | Every job, with R-1392 | Green |

## Pictures read (28 Dec 2026, before and after; skills impeccable and ui-ux-pro-max)

- Phone 360 dark, before: the news took the lower third of the panel, with the last line cut. After: one closed line, the same look as "History", 44 points high or more; the panel ends above the page.
- Something new: a small orange dot beside the words, and the same dot on the bell. After the tap both are away, and the short news stands open with its "New" tag.
- 15 lines above it: what opens is whole in view.
- Hinglish: "Naya kya hai" with the dot.
- Front desk and trainer, 360 dark: the same line and dot.
- Computer 1280, light: 2 jobs give the number 2 on the bell, and the dot stands at the line. The keyboard opens it, with a clear ring.
- Judged: nothing to repair.

## Each scenario of the spec and its proof

BROWSER = apps/dashboard/e2e/folded-news.spec.mjs.

| Scenario | Proof | State |
| --- | --- | --- |
| nothing is new | BROWSER, phone, first part | PASS |
| something is new | BROWSER, phone; its spoken name ends with "New" | PASS |
| closed again | BROWSER, phone | PASS |
| the bell alone does not clear it | BROWSER, phone, also after a reload | PASS |
| a tap on the line | BROWSER, phone; the true number of updates | PASS |
| the page clears it too | BROWSER, computer (side menu). From More: whatsnew.spec.mjs J148 opens the page; the dot after it is not asked there | PASS |
| only an update is new | BROWSER, phone; whatsnew.spec.mjs J148, J149 | PASS |
| a job waits too | BROWSER, computer | PASS |
| still works: a message from MettleUp | whatsnew.spec.mjs J150 | PASS |
| still works: each role | BROWSER, desk and trainer | PASS |
| still works: Hinglish | BROWSER, phone, last part | PASS |

Not looked at on the live panel: it is not live.
