# Code review of server-fault-words (commit 71c4a133c), 30 Dec 2026

A fresh reader with one question: "Can a change of a member wait longer than before, or a line be untrue?" No lost data was found: the times of the next try, the wake when the internet is back, the readers of `SendFailure` and the marks of a change that waits are right. The 30 days and the 17 columns of the report are true.

| # | Find | Answer |
|---|---|---|
| S1 | "What my gym can see" grew in steps while the answers came. A tap meant for the trainers could hit gym mates | Repaired: all parts that depend on an answer come in one step, below what was there. Test: "the answers come one after another" |
| S2 | When the sign-in server has a fault, the first "Bring back" still said "Check your internet": the library tries for 25 seconds, the read stops after 20 | Repaired: `src/cloud/renewal.ts`. Test in stalledLine.test.ts |
| M1 | "We could not reach your gym" also showed after a server error, and to a member whom the gym removed | Repaired: new words; no line for a removed member |
| M2 | "the next time you open the app" is not always true (the app waits 60 seconds after a send that failed) | Repaired: "when it reaches your gym" |
| M3 | The machine switch was not there when the leaderboard answered and the machines did not | Repaired: it follows its own question |
| M4 | The line stays when the signal comes back while the page is open | Not changed: with the new words it is still true |
| L1 | A stop for gym mates that still waits had no switch | Repaired |
| L2 | A comment said that a gym with no leaderboard was always asked | Repaired |
| L3 | Tests for these cases were not there | Added |

A limit that stays: on a line so slow that the machine question ends late, the other switches come late too. Its worst time is 45 seconds (one read and one send, each with its own limit). With no internet the page is whole at once.
