# Review

## Fresh critic of the plan and the code, 26 Dec 2026 (worker, 28 steps, read only)

| No | Find | Answer |
|---|---|---|
| P1 | The panel saves the person and the plan in two saves, so "Welcome!" would be lost for the most common way | Repaired: the line with no plan waits 30 seconds and becomes "Welcome!" when a plan comes. Tests 02twosaves, 02now, 02onesave, 02other |
| P2-1 | Two people wait with one number: the wrong one could be told | Repaired: only the first name on the record. Tests 12named, 12neither |
| P2-2 | A form on the same request as another person's ask: the wrong person was told of the refusal | Repaired: the name on the form decides first. Test 24daughter |
| P2-3 | A pass company and a corrected name were still silent | Repaired: both are in the trigger. Tests 15pass, 12rename |
| P2-4 | "Welcome!" for a member with a running plan and a renewal | Repaired. Test 15renewed |
| P2-5 | The same person installed again: the old entry counted as another member | Repaired with 0151's rule. Test 15again |
| P3 | The fault was not read in the test | Repaired. Test 17written |
| P3 | One of two records with one number is archived or gets another number: the person who is left is not told | Stays: the app links them when they open it. Rare, and nothing is lost |
| P3 | The head of the file said "exactly as the app does" | Words repaired: never more than the app does |
| P3 | No test with a real commit | One real save on the test gym after the live step (task 2.2) |

Checked and right: no save of the desk can be lost or stay old for ever; an import stays fast; no new power to link; the reason, the note and the name of the desk person never go out; the other old tests are not touched.
