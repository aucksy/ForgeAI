# Review: fresh critic, 24 Dec 2026 (read the code): 11 block, 6 note

The manager's four decisions came first: an own Worker, headers then Gmail then text, no files and 4,000 letters, one rule as the way back.

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | block | A throw may give the sender a final error (521) | Docs say 4xx, a forum report says 521: not proven, written in design. Live test 5.3 with a build that throws; a 5xx stops the plan |
| 2 | block | 10 ms processor time before the forward | The text is read after the forward; heavy email in 5.2, a killed run in 5.4. A row with "copy sent" never sends a second copy |
| 3 | block | An old HQ checkout takes the handler away | Own Worker `deploy/mail`; Claude deploys it from a fresh main; `deploy_gate.py` knows `mail` (1.5) |
| 4 | block | Forged and spread-out emails fill the places | Limits by the envelope address, apart for persons and others, plus one for a domain. Left: 10 or more domains can fill one day; HQ says so |
| 5 | block | HQ reads each open email 5 times a minute | Own status 'mail', one query, at most 600 rows; at most 200 quiet ones |
| 6 | block | No total cap | 400 persons and 200 others; "still works: the nightly backup" |
| 7 | block | Cloudflare's own log line holds both addresses | `invocation_logs` false, with a test |
| 8 | block | `joinAgreement.test.ts` line 73; new Python test not called | Both in 4.3 and 3.2 |
| 9 | block | A forged From looks normal | "Sender not proven" unless `dmarc=pass`; summary and scenario corrected |
| 10 | block | No kind for an unreadable email; key from decoded values | Kind and key come from the headers as they came, before any reading |
| 11 | block | 30 days from arrival | "Not real": 30 days from the tap. Unread robots: 30 days from arrival. Unread persons and failed senders: 1 year |
| 12 | note | Emails hide feedback | Own list only, waiting persons first |
| 13 | note | No way to delete one email | "Delete" on each card; Gmail by hand, and the card says so |
| 14 | note | `%40` and `%2C` open an answer to two people | `%` is refused |
| 15 | note | "are only in Gmail" can be false | "may be only in Gmail"; red only for the limits of all persons |
| 16 | note | A call waits for the hour | Calls skip the hour, not the night; words changed |
| 17 | note | No row and card | F601, R-1196, P2; task 1.1 |

Left out for now: see "Later" in the proposal.

## Code: a fresh reviewer, 24 Dec 2026

Each repair has a test that was red before and green after; the one for "Showing the first 500 emails." on the page runs first in the cloud (4.6).

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | must | An owner's address in round brackets after the real one was shown as proven | Comments go out first, nested ones too. Proven only with one address, `dmarc=pass`, and `header.from=` the domain of the address shown |
| 2 | should | Closed emails counted in the 400, for a year | 400 (200 for others) that wait, and 3,000 kept in all, in the one statement. Two finds on the way: 3,000 of the biggest emails break the nightly copy (25 MB), so also 4 million letters; and counting 3,000 rows each minute uses up the free rows of a day, so one time in 10 minutes. HQ says "Delete some to make room." |
| 3 | should | Quote searches take time that grows with the square of the length | One pass (`bare`), cut before it; 5 hostile values in 3 headers, each under 20 ms |
| 4 | should | The list showed 200 of up to 600 waiting | 500, and "Showing the first 500 emails." when some are missing |
| 5 | small | The provider's error text was thrown | `not forwarded`, our own words |
| 6 | small | A retry after a remembered limit went to Gmail again, and its card stayed "not taken" | The row is looked up by its key first |
| 7 | small | HQ closed: nobody hears that it is full | `mail-full` in the email of HQ, not at night |
