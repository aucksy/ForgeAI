# Review: day-limit-told

A fresh reader (goldfish-critic, no context) read the plan, the code and the tests on 28 Dec 2026, before the first cloud run. It ran no test. Its verdict: repair 1 to 5 first. All ten are repaired.

| # | Find | Answer |
| --- | --- | --- |
| 1 | BLOCKER: without a good key, or with an answer that holds no rows, the alarm is dead and HQ still promises it. | Repaired: 0 is a fault; no good look for 3 hours or no key gives a line in Needs you and on the System page. Tasks 3.3 and 3.4 look at the live key and at the first real count. |
| 2 | MAJOR: the limit is passed in a few minutes, HQ stops too, and nobody hears it before Monday. | Repaired: a look each 10 minutes; the first look of a day asks for the day before and tells it. |
| 3 | MAJOR: he could pay in the wrong Cloudflare account. | Repaired: the email names the account that has mettleup.fit. |
| 4 | MAJOR: HQ keeps the number of the first email, and the System page shows last week's. | Repaired: from 80% on each look stores the count; the System page has today's count with its time. |
| 5 | MAJOR: the tests stay green with the most likely faults. | Repaired: tests at 1:39 am in India, at 5:39 am, at night with the alert, with a store that refuses and at exactly 80,000, 95,000 and 100,000. Six faults put in on purpose make a test red. |
| 6 | One failed store write after a failed email loses that level. | Repaired: tried two times. |
| 7 | The call to Cloudflare has no time limit. | Repaired: 10 seconds. |
| 8 | Words that are not clear or not true. | Repaired: the email starts with its time and says that HQ stops too; the System page has new words. |
| 9 | The plan changes 60% to 80% and does not say so; an older word of Aakash is left out. | Both are in the proposal now. |
| 10 | A named proof is not real; files are missing in the card; an old comment; the system map. | Repaired. |

Read and found good: the day edge is the UTC day, no email comes twice, the pop-ups of members go first, the Monday look stays.
