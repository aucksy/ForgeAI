# Review (a fresh critic, 25 Dec 2026; it read the plan and the code)

12 finds, all accepted.

| # | Find | What we did |
|---|---|---|
| 1 | 5 failures in one bad minute made an alarm | Busy and down: the newest failure must be 10 minutes or more after the first one. Test "5 failures in one minute are no stop" |
| 2 | The email did not say how the alarm ends, and a reminder could speak of a stop that nobody had tried since | Each email says that a good answer ends it and to ask one question after a repair. The reminder says when nobody has asked since the last email. The advice "2 hours" has other words for the night |
| 3 | Busy and down rang by night, when nobody can do anything | An email only from 10 pm to 8 am. Key, credit and model ring. Design B5 corrected, one test |
| 4 | Only one of the three addresses of the Assistant had a test | A failed and a good answer for ask, rewrite and plan; a plan with too few exercises counts as neither |
| 5 | 5 failures are too many for a cause that is sure | Key, credit and model: 2 in a row. Busy and down stay at 5 |
| 6 | With one key for both, a good answer cleared only the key of the other part | It clears key, credit and model of both |
| 7 | Every 403 was called "key" | Only the type permission_error; any other 403 is "down" |
| 8 | The plan did not name the stops that are not told | Named in the owner summary and under Out of scope |
| 9 | The line stood only under Needs you, and gave no advice on waiting | It stands in the red bar on every page too. Busy and down: wait 2 hours, then tell Claude; the same advice in the email |
| 10 | "Works again" did not name the part, and a failed look between two good ones did not start the count again | One email names every part that had stopped, only when all work, after 2 good looks that follow each other. `whatsappAlarm.js` is unchanged |
| 11 | The steps after the deploy did not try the Assistant or read HQ's log, and a remark in the migration says "NOT APPLIED" | Tasks 3.0b and 3.1; each look now writes one log line with two counts |
| 12 | A test read the first row of the table, whichever it was; the gate "tests first" was not true | The test reads the month row by its name. The gate says that the tests came after the code |
