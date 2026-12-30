# Review: more-rows-stay (R-1420)
A fresh reader (goldfish-critic, 30 December 2026) read the plan, the code and the tests. He ran nothing. He found nothing that lets a person read data they must not see. His points and what was done:

1. **P1, "no internet" was kept as a real "no" for Your web page.** Repaired: only an answer of our own server counts (`usePagesAnswered`).
2. **P1, "Set up your gym" can go from the top to the bottom, or back, when the web page answer comes.** Repaired: its last place is kept with the rows, and used until the answer is there.
3. **P1, on a computer the list of branches is taller than the gym name, so the whole side menu went down.** Repaired: the room is there before the list comes, for an owner with 2 or more branches only.
4. **P2, after a sign-out and a sign-in on the same page the owner of two branches read "One branch".** Repaired: the branch part forgets its answer at the sign-out.
5. **P2, a web page that MettleUp switched off kept its row.** Repaired: only a failed read keeps the row; "none" is a real "no".
6. **P2, the pages behind the early rows were blank or went away with no word.** Repaired for AI Assistant and All branches: "Loading…", then a card with "Try again" (ui/OnTheWay.tsx). Your web page says "Loading…"; gym web pages are not open yet.
7. **P2, "no assistant here" and "no answer" were the same.** Repaired: the first is kept as "no", the second changes nothing, and "switched off just now" hides the row for this visit only.
8. **P2, on a phone the round Invite button went up when the assistant's button came.** Repaired: it stands at its later place from the first moment.
9. **P3, a number can push the hint to one more line at some widths.** Repaired: the room of the number is always kept on the two rows whose number comes late.
10. **P3, the same trainer answer for another branch told nobody.** Repaired in shop/trainerApi.ts.
11. **The browser test did not see points 3, 4 and 8, or a failed answer.** The test has them now.
12. **A tap could land under the bottom bar.** The test puts "Shop" in the middle of the screen first.

What can still move, one time on a new device: "All branches" for an owner with 2 or more branches, the trainer rows for a person with the "Trainer" tick, and "Set up your gym" when the owner moved it down on another device.
