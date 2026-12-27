# Review of R-1254

A fresh critic read the plan and the code on 24 Dec 2026. Result: nothing in the change can delete another gym's rows. The planning chat decided on each of the 15 finds. The finds stand here as that chat passed them on.

| Find | Answer |
|---|---|
| 1. The new table has no line in `keep_rules`, and 0136's test needs one | Fixed: the line is in 0201, and 0136 is in the proofs and in the Undo note |
| 2. The order "database first, Worker second" stood only in words | Fixed: a fourth value makes the database the guard; the older Worker still works |
| 3. Open links at the payment company | Asleep: `PAY_LIVE` is off. A MUST in design, part 6; task 6.1; a line beside the switch |
| 4. Checkouts that are still open | Asleep: `BILLING` is not set. Design, part 6; task 6.2; a line beside the switch |
| 5. A lost answer was written down as a refusal | Fixed: HQ reads the request again and goes on, or says that it is not sure |
| 6. Photos of the gym's web page | Asleep: `GYM_PAGES` is off. Design, part 6; task 6.3; a line beside the switch |
| 7. Plans that HQ set by hand stand only in the Log, which is kept 2 years | Fixed: day, plan and reason are copied |
| 8. A website form marked "won" has no end | Fixed: it goes off "won" with its gym |
| 9. The day the owner paid and the way of paying were not kept | Fixed: `reported_at` and `method`; a test over 31 March and 2 April |
| 10. "Payments" counted all kinds together | Fixed: payment records, in three groups; the note of a check is kept |
| 11. An unfinished delete older than the 50 newest closed requests is not on the card | Known gap by decision: HQ sees it at once after the delete, and the Log has a line. "Needs you" does not show it |
| 12. "Without a name" promised too much, because HQ types notes | Fixed: softer words in the spec; "No names, please." in HQ |
| 13. The Log lines did not name the gym; our own read writes "Looked at delete requests" | Fixed: name and code in the reason. The normal delete has no extra read now; the second look still writes that line (design, part 3) |
| 14. A payment that is reported while the request goes left a mark | Fixed in `deploy/panel/pay.js`, one statement, with a test |
| 15. A gym with about 10,000 payment requests may meet the daily write limit of the web database | Known gap by decision: no gym is near that number; the plan of the account is read before online payment goes on |
