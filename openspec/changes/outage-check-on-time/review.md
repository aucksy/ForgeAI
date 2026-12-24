# Review

## Plan critic (goldfish-critic, fresh, 23 Dec 2026 23:09): 14 finds, do not build yet

| # | Find | Answer |
|---|---|---|
| 1 | GitHub's watch would switch itself off: the job's `if` holds the old timer text | Right (watch.yml:25 read). D1 changes both places; a test compares them; live step 2.3 |
| 2 | A short stop in the morning silences a real one in the evening | Right. Quiet time 2 hours, for each part. No cap on emails: a cap could hide a real stop |
| 3 | The check waits behind calls to the server that it watches | Right. C: it starts at the latest 20 seconds after the run began; test |
| 4 | A small fault hides a big one | Right. Each part has its own row and its own email |
| 5 | Two different texts about the entry after "works again" | Right. Table A1 has the exact row |
| 6 | The live steps cannot fail | Right. One log line each check; `{ "test": true }` sends both emails |
| 7 | A part that fails every other check never sends | Right. 3 of the 6 newest also counts |
| 8 | "Two in a row" was counted for all parts together | Right. Counted for each part |
| 9 | It waits for phone tests of the WhatsApp alarm | Right. D2: a switch for the WhatsApp alarm |
| 10 | A failed email can be lost: KV takes one write a second | Right. A2: wait 1.1 seconds; test |
| 11 | A broken panel can count as good | Known limit, written |
| 12 | Wrong test file name | Right. Tasks name the right files |
| 13 | Gaps in the words | Right. B has time format, minutes and hours, and the end = first good check |
| 14 | GitHub's issue says "every 10 minutes" | Right. In D1 |

## Code review (fresh helper, 23 Dec 2026 23:46): NOT PASS, 5 finds; 1 to 3 repaired with tests, red first

| # | Find | Answer |
|---|---|---|
| 1 | "MettleUp works again" while another part is bad and not told | Repaired: only when all 4 parts are good; else "Works again: <part>. Not good now: <others>" |
| 2 | "Since" kept the time of an old short fault | Repaired: two good answers in a row end the trouble |
| 3 | "Written first, then sent" and "a part that never answers" had no test | Two tests added |
| 4 | Killed between the write and the email | The words are made before the write now; the rest is a known limit |
| 5 | Pop-ups that hang can make the check say "down" wrongly | Known limit; own row for a time limit on the pop-ups |
