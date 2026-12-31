# Review of the plan (24 Dec 2026)

A fresh critic read the plan and the code. Nothing was run. The main chat took all the finds and sent them to the planner with a decision for each. This table holds those 11 points with their numbers; a point 9 was not in the message. "Proved" is what the planner read or ran again in the code (build/train-3, bcf2aba97).

| # | Find | Proved again | Answer in the plan |
|---|---|---|---|
| 1 | The gym plan's folder name (D12) writes to a member's folders to correct a label, and a folder that is out of date already is not solved | True. The note for an older folder would take the plan's new name as the sent name, so a folder that kept the name "Beginner" would stay wrong for ever and count as named by the member | D12 is out, with its tasks, tests and scenarios. "Not in this change" says what a later design must solve first |
| 2 | A rename could put a second copy of an old workout in Health Connect | True. The head comment of `healthConnect.ts` says that MettleUp cannot replace what com.forgeai.app wrote; `sendWorkoutToHealth` does not look at the start | D11 sends only from `pastSince()` on, or any when it is null. Scenarios and tests for an old ForgeAI workout and for an import. Known limit: an old import keeps its old name there |
| 3 | The Body page works out the change in another way than the report | True. 80.3 to 81.0 kg in pounds: the weights show 177 and 178.6 (1.6), the page says 1.5 (1.543) | One function `shownDiff` for both screens; place table, scenario and test 1.3 |
| 4 | "You had a long break" is wrong when only some exercises had one | True. `breakWeeks` is set for each exercise (`progression.ts:819`) | Two sentences: every counted part back, or some of them |
| 5 | The search test finds only one way of writing the fault | True. The wider search finds 25 files today. It also found one more real place: "Least help" in `exerciseStats.ts:210` | Test 1.2 part D fails each file that is not on the list; 18 files are listed with a reason; the new place is in D4 |
| 6 | "Every place in the member app" is not true for some places | True. `mateProfile.ts:94` rounds to 1 decimal, the coach is switched off, the import page has an example | The requirement names them; the trainer's copy is named too, for the same reason as the gym mate's |
| 7 | Task 5.2 does not say how the flow gets to the Workout tab | True, and the task served only D12 | Task and stand-in step are out |
| 8 | Old tests may hold other rounded weights than quarter kilos | True. 50 lb is 22.68 kg and showed as 22.7 | Task 2.6 allows each set weight that now shows its second decimal, listed in the commit message |
| 10 | Two ways of rounding stay (`trimNum` and `wNum`) | True. Run: 61.235 gives "61.23" with one and "61.24" with the other | All go through `wNum`; 61.235 is in test 1.1 and has a scenario |
| 11 | No case for a start on the 2nd of a month | True | Scenario and case in test 1.4 |
| 12 | The page "Ask an AI" still promises the last 4 weeks | True. The help article `ask-an-ai` has the same sentence | New words on the page and in the help article (task 3.6) |

No find was wrong.
