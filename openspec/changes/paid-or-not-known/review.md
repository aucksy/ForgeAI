# Review 1: goldfish-critic, 26 Dec 2026 23:13: NOT READY, 15 finds. Answers (all taken; round 2 of the plan, 23:20)

1. The state "on" is true for every gym, also while JOIN_PAY is off: the new words would show now. YES: D1 gets `held`; /api/switches decides. The lock of R-555 stays.
2. A person who paid but cannot be approved (plan no longer sold, money given back) could not be made a member. YES: Enquiries opens the sheet with "Open Today" and "Make member", never a block.
3. Against pay-to-join-safe slice 2 (his yes of 21 Dec: "I have paid" is no proof). YES: this change is built ON slice 2, after it or in one branch with it. "Says they paid" = the sheet with "Look in your bank first" and "Make member".
4. The payment company is down: our server answers 200 with the old row. YES: joinList adds `unsure: true`, cancel adds `asked: false`; deploy/panel/pay.js and its test are in the tasks.
5. The form says "They have not paid yet". YES: `moneyUnknown` goes to the form; intro = `requestIntro`.
6. A later good reading does not repair the line. YES: known = the server said held or off, or the list was read; the timer runs while the state is not known; Enquiries reads every 120 s.
7. "Decline" in Enquiries does not read first. YES: it does now; fails: W6, the box does not open.
8. Two different rules for a later failed reading. YES: `lastFailed`: rows that are not known as paid show W1; paid rows stay paid; `payOk` is not reused.
9. Up to 20 seconds at each tap. YES: after 6 seconds the sheet opens; a late answer of an old tap is ignored.
10. Payments older than 45 days are missing in the list. YES: the check also reads /api/pay/paid (rows of kind 'join').
11. The AI assistant and "Add member" can take money from a person with an open, paid request. NOT IN THIS CHANGE: own row "Add member warns when this number has an open join request that is paid"; ask MAIN a number.
12. Points that a builder must decide. YES: D5 gives them.
13. The banner in Enquiries can be off screen. YES: it is the sheet now; "Open Today" = navigate('/') then askRow('online-join', id).
14. Wrong tests named. YES: task 3.3 has the right list.
15. Missing Hinglish, misleading words. YES: table of words.

# Round 3, 28 Dec 2026 (own reading of the code on main 514126f6e)
- It stands alone now, without slice 2 (that slice needs a database step). Points 3 and 10 changed: "says they paid" keeps "Approve" on Today; /api/pay/joins gives old paid payments since R-1381, so /api/pay/paid is not read.
- While join payments are held (all gyms today) a tap asks our server nothing new: round 2 asked once at each tap, and that is a wait for nothing.
- New: "Check again" within 5 seconds read a skipped question as "not paid"; D6 repairs it.
- A payment company that does not answer does not stop "Decline".

# Review 2: goldfish-critic on round 3, 28 Dec 2026 00:39: 9 finds. Answers (all taken)
1. "Make member" in the sheet "already paid" opened the form with "They have not paid yet". YES: it gives `unchecked` too.
2. A fault of our own database read as "off", so as "not paid". YES: while join payments are live it is a failed reading.
3. Money that comes after 6 seconds was ignored. YES: a late "paid" moves the open sheet.
4. A page load without an answer about the switch gave the old words. YES: the last real answer is kept on the device.
5. "Check again" within 5 seconds asked nobody. YES: the tap names the person; that person is asked about first. The line alone can be 2 minutes behind: accepted.
6. After the desk goes on without a check, the open link stays payable. YES: it is read and closed once more after the save.
7. Plain UPI without "I have paid" is never seen. YES, as a condition: slice 2 of pay-to-join-safe before JOIN_PAY (proposal.md).
8. "More than the plan" compared with the wrong amount. YES: with `join.totalP`.
9. The words for a plan that is gone led nowhere. YES: the line names the next step in Enquiries.

## Third reading: the finished code (28 Dec 2026, one fresh reader, reading only)
| # | Find | Answer |
| --- | --- | --- |
| C1 | After "We could not check" the row reads "Not paid yet" again: the list is read without the person, and the server skips a link that was asked in the last 5 seconds | Repaired: the list is read with the person; after a silence the old "asked at" comes back, so the next look asks again. Test: payNoAnswer "after nobody knows" |
| C2 | The bell opens the form with "They have not paid yet" when nobody knows: its reading has no person | Repaired: the bell reads with the person, as "Decline" does now too |
| C3 | "Paid" that comes after the desk went on is dropped | Repaired: "already paid online" opens on top of the open form; "Open Today" closes the form. New browser test |
| C4 | One bad answer of /api/switches (a Wi-Fi sign-in page) turns the check off | Repaired: only a real answer changes "held". New case in gymPagesOpen.test.ts |
| C5 | JOIN_PAY switched off later: a person who paid already reads as "not paid" when the list cannot be read | Repaired for each person who has an online payment: the row says "could not check" and the question comes, also while held. A gym that never took one sees no change. A list that was never read while held stays as before: there is then no sign of any payment |
| C6 | A short database fault makes "I have paid" vanish, and the link is closed | Repaired: only "no such table" uses the short list; any other fault gives no list, so the row says "could not check" |
| C7 | Money that is authorised and not yet taken reads as "not paid" | Repaired for Razorpay (status "authorized"): nobody knows, and the link stays watched. The other companies do not give this state in the answer that we read |
| C8 | Links that were never asked (more than 10, other keys) read as "not paid" | Repaired: a live link that the look did not reach, or that the keys cannot see, is "nobody knows"; for the others on the page only when nobody asked for 15 minutes |
| C9 | A tap asks up to 9 other people's links too, so it can pass 6 seconds | Repaired: a tap asks about this person only |
| C10 | Two lines are not behind the switch | The claim was wrong, the lines are true: the line in Settings about money given back and the words of "Approve" with another amount show for each gym that takes online payments, also with JOIN_PAY off |
| C11 | Two tests hide C1 and C9 | Repaired: both cases are in payNoAnswer.test.mjs |
