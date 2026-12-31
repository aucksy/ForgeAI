# Review: profile-bar-and-total-kg

Reader: goldfish-critic, a fresh helper with only the plan, the system map, the specs and the code. 31 December 2026.
Verdict: PASS AFTER REPAIRS. 20 points. Each one is answered here and repaired in the plan.

| # | What the reader found | Answer | Where |
|---|---|---|---|
| 1 | The plan said that "Records" at the top of Profile opens Records with one tap. It is only a number. | Right. The sentence is corrected: Records is one tap deeper too. | proposal, Mentor view |
| 2 | An assisted pull-up machine takes weight off; the help line said nothing about it. | New sentence: "The help of an assisted machine is taken off." | design D3, spec, task 1.5 |
| 3 | On a gym mate's page the number leaves body weight out, so the same workout has two numbers. | It stays so, because body weight is private. The page says once "Body weight is not counted." | design D3, spec "gym mate's workout", task 1.3 |
| 4 | `ios-save-to-gallery` swipes first, so a look upward is wrong there. | It looks down only. | task 3.3 |
| 5 | `xc-sub-progress-row` must work on the old and on the new app. | It scrolls to "profile-progress-bar\|progress-row-Charts", then taps the bar only when the row is not visible. | task 3.1 |
| 6 | The phone run did not name all flows that use the row. | Added: the 3 iPhone store and gallery flows, `ios-slow-line`, `update-proof-read`, the `xc-1` pair, 3 Android callers. | task 5.2 |
| 7 | The test file with `feedCardFacts` was not named. | `test/tracker/historyChart.test.ts`, lines 169 and 181. | task 1.2 |
| 8 | The card in Calendar and in the history list shows "12,480 kg" with no label. | Not changed: it is outside the places that were agreed. The summary names it. | proposal, NOT in this plan |
| 9 | The page of one exercise keeps "Kg lifted". | On purpose: it is one part of a workout. The summary names it. | proposal, NOT in this plan |
| 10 | "Counted set" was not exact. | Written out: no warm-up, reps over 0, and it adds kg. The set's own way of counting is `setMeta[set.id].loadMode`. | design D3 |
| 11 | Is the formula true for a set without a weight? | Yes: it adds 0. | design D3 |
| 12 | "Pull-ups and dips" is not the full list. | "Exercises like pull-ups and dips also count your body weight." | design D3, spec |
| 13 | The longest help line was not shown to the owner. | The summary tells it, and one picture shows it. | proposal, task 5.3 |
| 14 | The copied chat text and the facts line keep the old words. | Not changed; the summary names them. | proposal |
| 15 | The help file has a size limit and uses straight quotes. | Written into the design: straight quotes, under 47,500 letters. | design D4 |
| 16 | The tile of the summary has no phone flow. | Unit test only; the task says so. | task 1.3 |
| 17 | A workout with only pull-ups and no body weight had no scenario. | New scenario, and a case in the test. | spec, task 1.5 |
| 18 | Three numbers side by side with a long label were not in the pictures. | One picture of a workout of more than 1 hour with records. | task 5.3 |
| 19 | "Closed when the app starts" is not exact when the app only comes back to the front. | "after the app is fully closed and started again". | design D1 |
| 20 | "What's new" had no button, and the proof of 4.3 stood in another change. | Button "Open Profile" (`/profile`); the proof of 4.3 is in gym-feed. | design D4, tasks 4.2 and 4.3 |

No point of the reader was refused.
