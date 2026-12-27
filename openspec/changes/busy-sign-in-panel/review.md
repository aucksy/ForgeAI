# Review

Fresh reader, 26 Dec 2026, of the plan and the code at c1b8a950d.

| No | Find | Severity | Answer |
| --- | --- | --- | --- |
| 1 | The rule also took a sign-out. Its good answer is empty (204), so the direct address signs out and the panel still gets the 429 | small | Repaired: a sign-out is never asked again; test (e) has it |

Read with no find:
- Sent two times: only calls of the sign-in service. Saves, files and functions are not.
- A hang: at most 8 seconds more, 4 with no first sign of an answer.
- The sign-in library (auth-js 2.110.1): not worse than before. A 429 on an old sign-in already ended it.
- Tests: (a), (b) and (c) fail without the code; (d) and (e) are negative tests and pass without it.
