# Review of the plan: desk-full-computer-safe

A fresh goldfish-critic read the plan and the code on 26 Dec 2026 (report 09:18). Verdict: do not switch it on yet. Eleven finds.

| # | Find | Size | What changed |
| --- | --- | --- | --- |
| 1 | The copy goes, the payment still does not fit: the desk has neither | P1 | The copy is put back from memory (D4); a real small disk in the browser test |
| 2 | The browser may empty the site by itself when the disk is low, with a payment in it | P1 | The panel asks the browser to keep it (D6) |
| 3 | An old copy shows old dues, and the bar gives only a time | P1 | The bar names the day (D7) |
| 4 | Every small write had the waits, so a full computer could hold up the desk for seconds | P1 | Room and waits only for something new (D3) |
| 5 | A mark or a check-in could cost the whole copy | P2 | The same (D3) |
| 6 | After the payment was sent, the copy did not come back until the next change | P2 | `copyGone` (D4) |
| 7 | Another sign-in's old copy blocks the new one | P2 | It goes first, one more try (D5). The same sign-in's old copy stays, with its day |
| 8 | Chrome's test door is not a real full disk | P2 | A third browser test on a disk of its own, in the cloud |
| 9 | No test of the desk itself on a full device | P2 | Seven tests in offlinePayments.test.ts; the page opens again in browser test 1 |
| 10 | Task 1.4 was ticked before its run | P3 | Open until the run |
| 11 | Which error name does Chrome give? | P3 | The browser tests write it in the log |

The fresh review of the code follows after the cloud run (task 2.1).

## The fresh review of the code, 26 Dec 2026

No P1. All finds are repaired in cff2acab2.

| Find | Size | Repair |
| --- | --- | --- |
| The copy was put back from memory only one time | P2 | It is tried again at each look, also with no internet |
| Items that the server refused for good held the copy back | P3 | Only items that can still be sent count |
| "Clear this device" kept the mark "the copy is gone" | P3 | It starts clean |

Proof of the repairs: run 51897008050, all green.
