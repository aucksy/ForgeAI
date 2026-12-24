# Reviews

## Critic of the plan (goldfish-critic, 24 Dec 2026 01:20): 10 finds

| # | Find | Answer |
|---|---|---|
| 1 | The second of a sign-in was worked out from the 30 days | It is sealed in the cookie; cookies of today use the old way |
| 2, 3 | "Google asks for the password again" is not sure | Read at Google: not supported. That part is out of the plan; the card says what to do at Google first |
| 4 | Words about the password | Changed, with the link |
| 5 | No store binding, or a strange value | Reads as 0; a tap answers "Not signed out" |
| 6 | The remembered value leaks between tests | `forgetSignedOutAt()` |
| 7 | A call without a body is a GET | An empty body, and a test in the browser |
| 8 | "A minute" and "2 minutes" | "A minute or two" everywhere |
| 9 | Nobody sees a refused sign-in | Nothing is refused now; each sign-in is on the Log page |
| 10 | Older versions behind preview links | Known limits |

The critic read every writer of `feedback.status`, also `scripts/feedback.py`: the new SQL gives the same rows.

## Code review (fresh helper, 24 Dec 2026 01:28): PASS, 2 to improve, 3 small

| # | Find | Answer |
|---|---|---|
| 1 | The button is away when the gym server is down | The card stands there also then; browser test |
| 2 | "Sign in again at once" is not true in an outage | The words say what is needed |
| 3 | A flood could use up the free reads of the store | Known limits |
| 4 | The words of the signed-out page did not agree with themselves | "This device ... Your other devices ..." |
| 5 | The plan's words were not the code's words | Corrected |

No older session survives the tap, no import circle, nothing against the page's strict rules or the installed app.
