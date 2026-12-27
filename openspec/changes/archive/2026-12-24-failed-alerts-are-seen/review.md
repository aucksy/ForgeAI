# Review of the plan and the code (fresh helper, 24 Dec 2026 02:24): 11 finds, all answered

| # | Find | Answer |
|---|---|---|
| 1 must | HQ said "Nothing to do" above the red line; the menu had no number | Both lines count in `needsTotal`; checked in the test and in the browser test |
| 2 must | Messages, offers and replies go out at once through `/push/run`, and that way was not watched | `handlePushKick` notes its run too; a test starts and ends the alarm this way |
| 3 should | "refused" and "google" wrote over each other: a wrong alarm, or a lost one | A new reason starts the time again; a told "refused" ends only with a pop-up that left; two tests |
| 4 should | A failure between HQ's hourly look and the email was never told | The time of the last told failure is kept, not the time of the email; test |
| 5 should | The database test did not prove that `_fault` never raises | The wrong calls come before the 200 rows |
| 6 should | A file that goes live later can take the call away again, and CI cannot see it | The header of 0191 says what to run after each later live file; task 2.1 |
| 7 | "Busy" in `_alert_joined_words` is on purpose and made a row | Left out (code 55P03) |
| 8 | One noisy function hid the others | 200 rows an hour for each function; HQ says "times or more" |
| 9 | A Worker with an old pass from Google ended the alarm | Only a new pass or a pop-up that left counts as good; the times in the plan are corrected |
| 10 | "0 times"; and that the alert itself never comes was not said | No number at 0; "but that job was not done" |
| 11 | 43 functions, not 41 | Corrected; the cloud run prints the number |
