# Verify: day-limit-told (R-1396)

Runs: small try-out 52234219974 (7 browser tests, 4,850 unit tests, green) and the whole set 52248669621 on ccd35fdf8 (every job green), both 28 Dec 2026.
UNIT = deploy/hq/usage.test.mjs. BROWSER = apps/dashboard/e2e/hq-day-limit.spec.mjs, on a phone and a computer.

| Scenario | Proven by | Result |
| --- | --- | --- |
| a normal day | UNIT "below 80%: no email, no line"; BROWSER today's count | PASS |
| 80%, then 95% | UNIT "80%, 95% and past it: one email each at the exact number"; BROWSER the line of a busy day | PASS |
| 80% at night | UNIT "night: at 80% the email alone, at 95% the alert too" | PASS |
| the limit was passed fast | UNIT "the first look of the next day tells it, one time" | PASS |
| HQ cannot read the count | UNIT "after 3 hours HQ says that it cannot see"; BROWSER a count that cannot be read | PASS |
| the email did not go | UNIT "HQ has the line, and the next look sends it" | PASS |
| the next day | UNIT "the next day starts new" and "the day is the UTC day" | PASS |
| still works: the Monday look | UNIT, the five older tests of the week | PASS |
| still works: the pop-ups of members | UNIT "the pop-ups first, then the look" | PASS |

## Not proven here
- The real count of Cloudflare on the live HQ: tasks 3.3 and 3.4, before and after the deploy.
