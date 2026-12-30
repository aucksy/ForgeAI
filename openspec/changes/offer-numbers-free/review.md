# Review: offer-numbers-free

A fresh critic (30 Dec 2026, no part in the build) read the plan, the file with its undo, the tests, the panel and the member app. It read and traced; it ran nothing. Result: no serious find; no member gets days wrongly or twice through the new file. 7 points, each answered here.

| # | Point | Answer |
| --- | --- | --- |
| 1 | In an offer of more than 60 days the phone sends the newest 60 dates only. A member with more than 60 workout days, whose early check-in was added late at the desk, may miss that one day. | True and rare. Written in design D5 and D8. The app leaves out the dates that already count, in its next version (task 4.1, with a test of 70 days). |
| 2 | A wrong offer cannot be corrected for members who joined. | Repaired in words: above the button stands "You cannot change these numbers after the start. Members who join keep them." |
| 3 | A lost zero passes: 2 workouts in place of 20. | Repaired: one question before the start when a member would get more extra days than workouts: "Give 10 extra days to each member who does 2 workouts?" Not a refusal. |
| 4 | "What members see" showed "get 100 extra days" while 100 is refused. | Repaired: it says "The offer shows here when the numbers are right." |
| 5 | After the undo a new panel would still offer the bigger numbers; one comment there was wrong. | Repaired: the undo says "first the older panel, then this", and the comment is right. |
| 6 | S11 proves the words of the panel with a made-up refusal, not an old server; the 60 dates of S3 cannot show point 1. | Said so in verify.md; the test for point 1 is in task 4.1. |
| 7 | "2 workouts in 2 days" is hard, because the day of joining is day 1. | Repaired in words, under the box: "2 to 90. The day of joining is day 1." |

Clean in the critic's eyes: the giving of days, the card on the phone, the reminders, the privacy page and the help article, the order of going live.
