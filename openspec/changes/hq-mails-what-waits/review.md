# Review of the plan and the code (fresh helper, 24 Dec 2026 02:03): FAIL first, all answered

| # | Find | Answer |
|---|---|---|
| 1 must | The number of all gyms also holds test robots: about 160 a day, so up to 14 emails a day about nothing | HQ's own rule for a new gym (`newGymsToCheck`) |
| 2 must | Robot gyms are deleted 4 times a day; the number falls and a real new gym is never told | No numbers: a gym is new when it is younger than the newest one told; test with 80 deleted and 1 new |
| 3 should | Our own phone test and each question that the AI answered would send an email | Feedback starts no email; the test's question is left out |
| 4 should | No test said that the pop-ups go first | A test of the order and of the budget |
| 5 | The way back can fail | One more try; test |
| 6 | One question can give two emails | Gone with 3; the rest is a known limit |
| 7 | Payments to check are not counted | Known limit; online buying is off |
| 8 | A wrong feedback number when one read fails | It is only a line in another email |
| 9 | 59 minutes and 59 seconds is not an hour | 55 minutes; test |
| 10 | HQ promises an email also without the Cloudflare setting | The setting comes before the deploy (task 2.1) |
