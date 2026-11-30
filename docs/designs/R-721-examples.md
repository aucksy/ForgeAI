# R-721 routine limit: example table (G3 examples check)

Rule (docs/designs/R-721.md sections 4 and 6): on Basic, or after a gym plan ended at a gym that locks the extras, adding is refused when own routines + adding > 4. Gym routines (the gym's plans, the trainer's, the workout of the day) never count. Nothing is ever removed. iPhone: never refused (section 13). An import of a file over the limit names the numbers; every other refusal shows the standard pop-up with the member's real count. The same rule is locked in apps/mobile/test/plan/r721GymOnlyPlus.test.ts (ownRoutinesWouldGoOver table) and r721RoutineLimit.test.ts (routinesAdded).

| Own routines | Gym routines | Plan | Adding | Answer | Compared with |
|---|---|---|---|---|---|
| 0 | 0 | free month | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | free month | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | Basic (free month ended) | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 4 more." | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | staff Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | staff Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym ended, gym locks extras | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 4 more." | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 0 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 0 | 2 | free month | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | free month | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | free month | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | free month | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | Basic (free month ended) | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | Basic (free month ended) | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 4 more." | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | Basic (free month ended) | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus, grace week | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym Plus, grace week | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | staff Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | staff Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | staff Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | staff Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym locks extras | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym locks extras | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 4 more." | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym locks extras | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym keeps extras open | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 2 | gym ended, gym keeps extras open | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 0 | 9 | free month | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | free month | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | Basic (free month ended) | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 4 more." | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | staff Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | staff Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym ended, gym locks extras | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 4 more." | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 0 | 9 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 0 | free month | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | free month | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | Basic (free month ended) | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 1 more." | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | staff Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | staff Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym ended, gym locks extras | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 1 more." | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 0 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 3 | 2 | free month | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | free month | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | free month | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | free month | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | Basic (free month ended) | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | Basic (free month ended) | 2 (program of 2) | refused, nothing written: pop-up "You have 3 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 1 more." | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | Basic (free month ended) | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus, grace week | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym Plus, grace week | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | staff Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | staff Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | staff Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | staff Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym locks extras | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym locks extras | 2 (program of 2) | refused, nothing written: pop-up "You have 3 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 1 more." | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym locks extras | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym keeps extras open | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 2 | gym ended, gym keeps extras open | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 3 | 9 | free month | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | free month | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | Basic (free month ended) | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 1 more." | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | staff Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | staff Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym ended, gym locks extras | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: "This file has 10 routines. On Basic you can add 1 more." | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 3 | 9 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 0 | free month | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | free month | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | Basic (free month ended) | 1 (New routine) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | staff Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | staff Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym ended, gym locks extras | 1 (New routine) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 0 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 4 | 2 | free month | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | free month | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | free month | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | free month | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | Basic (free month ended) | 1 (New routine) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | Basic (free month ended) | 2 (program of 2) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | Basic (free month ended) | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus, grace week | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym Plus, grace week | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | staff Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | staff Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | staff Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | staff Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym locks extras | 1 (New routine) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym locks extras | 2 (program of 2) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym locks extras | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym keeps extras open | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 2 | gym ended, gym keeps extras open | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 4 | 9 | free month | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | free month | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | Basic (free month ended) | 1 (New routine) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | staff Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | staff Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym ended, gym locks extras | 1 (New routine) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: pop-up "You have 4 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 4 | 9 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 0 | free month | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | free month | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | Basic (free month ended) | 1 (New routine) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | staff Plus | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | staff Plus | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym ended, gym locks extras | 1 (New routine) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 0 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 0 gym routines not counted), limit 4 |
| 6 | 2 | free month | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | free month | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | free month | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | free month | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | Basic (free month ended) | 1 (New routine) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | Basic (free month ended) | 2 (program of 2) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | Basic (free month ended) | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus, grace week | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym Plus, grace week | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | staff Plus | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | staff Plus | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | staff Plus | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | staff Plus | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym locks extras | 1 (New routine) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym locks extras | 2 (program of 2) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym locks extras | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym keeps extras open | 2 (program of 2) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 2 | gym ended, gym keeps extras open | 0 (same file again, nothing new) | added | own routines only (the 2 gym routines not counted), limit 4 |
| 6 | 9 | free month | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | free month | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | Basic (free month ended) | 1 (New routine) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | Basic (free month ended) | 10 (file of 10) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym Plus, grace week | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym Plus, grace week | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | staff Plus | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | staff Plus | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym ended, gym locks extras | 1 (New routine) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym ended, gym locks extras | 10 (file of 10) | refused, nothing written: pop-up "You have 6 routines of your own" | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym ended, gym keeps extras open | 1 (New routine) | added | own routines only (the 9 gym routines not counted), limit 4 |
| 6 | 9 | gym ended, gym keeps extras open | 10 (file of 10) | added | own routines only (the 9 gym routines not counted), limit 4 |
