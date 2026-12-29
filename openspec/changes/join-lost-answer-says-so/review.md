# Critic review

Fresh goldfish-critic, 26 December 2026, 20:53, on c33ae021e. No serious find. 11 must-fixes, 3 small ones. Verdict: build it after the must-fixes. Answers:

| # | Find | Answer in the plan |
|---|---|---|
| 1 | A removed join reads as "did not answer" for ever | Right. D3 'GONE', D1 step 4, own scenario |
| 2 | "The answer can come with no tap" is not true | Right. The sentence is out; only her tap asks again |
| 3 | A double tap sends two calls | Right. D2 step 1 sets the lock before the first wait; own scenario |
| 4 | A late answer can bring the number back after she left | Right. `c.mine` from the start, `dropped()` after each wait; own scenario |
| 5 | The builder must decide where the claim goes | Right. D1 names both functions, their inputs, and the case "list yes, claim no" |
| 6 | The phone test was not designed | Right. D5 |
| 7 | Today's card was described wrongly | Right. Row 1 has today's words; "Ask at the front desk." stays for all |
| 8 | A test that must change was not named | Right. Task 2.2 |
| 9 | A test was called red that is green today | Right. Task 1.1 asks for one more list call and zero desk calls |
| 10 | The "one WhatsApp" scenarios need R-1325 live, and drawn tests | Right. Task 1.0 (live read) and 1.5 (drawn) |
| 11 | Card, row and preview line | F487 is on main (24dba237f); the card R-1341 comes with this commit; Preview: yes |
| 12 | "Verify your number again" had no reason | Taken: the sentence that exists already |
| 13 | More answers must clear the lost time | Taken: D4 |
| 14 | No baseline, some states missing | Taken: the "(today)" requirement, the ways to join, What's new and PROGRESS |
