# Review: hq-rings-the-app (R-1245)

## Plan, goldfish-critic, 24 Dec 2026, 13:47 IST: 11 finds, "not ready to build as written"; each answered in the plan

| # | Find | Answer |
|---|---|---|
| 1 | SERIOUS: a lost or removed phone can ring again, because each alarm writes the entry back | design A4, B2, B4: `signedAt` against the last sign-out; what an alarm learns has its own key; "off" is written, not deleted. Tests: sign-out and removal during a send, a failed write |
| 2 | The code can be lost (slow KV, second tap) | no code any more: his message stands in D1 until his yes (A3, A4) |
| 3 | No state for a test that never left | F: "dead" and "not sent"; the question only after Google took it |
| 4 | A time without a day | D1: always with the date |
| 5 | Mixed checks, reminders and long lines had no words; one tag hides an older alert | D1: all rows; one tag for each alarm |
| 6 | 285 guesses in one message | no code any more |
| 7 | No line in HQ's log | A2, A8 |
| 8 | 50 of 50 calls | B5: 5 more off the pop-ups, 48 at most, tested in the worst minute |
| 9 | Wrong advice for an empty address | F: "no address" names all needs |
| 10 | The test may miss the device in his hand | C3 |
| 11 | The older plan says otherwise | MODIFIED parts in the spec; "Open HQ." at the end; the card says that both can ring |

Simpler way of the critic (no code, pick the message): taken.

## Code, a fresh reader, 24 Dec 2026, 14:07 IST: 7 finds and 1 missing test, all repaired

| # | Find | Answer |
|---|---|---|
| 1 | An old test looks for the old sentence of the card | the new sentence stands in the test |
| 2 | After a test that this browser did not take, the card still said "Alerts are on" | it says "The set-up did not finish" with "Try again"; a browser test |
| 3 | A read that fails late closed his open step, and "Try again" did nothing | a late answer never touches an open step |
| 4 | "Yes, it showed" saved, but the answer lost: the second tap said "too old" | the page looks if the phone is on; a browser test |
| 5 | A test could go red by chance (order of 3 sends) | it looks for "mine" in the first 3 |
| 6 | An alarm with an old copy of the store could write an old browser over a new one | the time has a key of its own; an alarm writes no device |
| 7 | The keyboard lost its place at each step | the heading of the part gets it; a browser test |
| - | No test for the WhatsApp minute | a test: 13 calls less for the pop-ups |

Also found by our own old test: HQ keeps nothing in the browser. The kept address is out (design C1).
