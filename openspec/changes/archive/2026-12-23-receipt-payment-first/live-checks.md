# Live checks after the panel deploy (F455 and F470, card R-1125)

Test gym only: Crispy Curves (his standing yes for reads). Change no member data. Tap no button that saves.
Never tap "Send" in WhatsApp: read the words from the link of the button. Put no name, number or picture of a
person in this file or in git: write only the kind of receipt, the numbers and PASS or FAIL.

Done on 23 Dec 2026, 14:33 to 14:45 IST, read only. Deploy deploy-panel-20261223T090011Z (14:31 IST), version
7d14adcf-4b32-4ace-951c-9a12bd7e3f8c, commit b16d7ed26. Way back: version 3ac88a3a-5891-4ca1-a171-64653c4577d5.
Also seen: 5 receipt pages on a computer (1 part paid, 4 paid in full, 2 with a joining fee); all sums right.

Before: the deploy tag, the panel version id, the way back (the version before it), the date and time (IST).

| No | Open | What must be true | Result |
| --- | --- | --- | --- |
| 1 | A receipt whose plan has a discount | 2 cards. Card 1: the amount paid, how and when, then what is still due. Card 2: the plan, its dates, the price, the discount, the total. Price - discount = total; total - all paid = still due | None in the gym on the day. CI picture f470-part (run 51102178066): price, discount, total and due are right. Later the owner's own test message showed price, discount, total and due with right sums |
| 2 | A receipt of a plan that came in with an import | No discount line. The dates and the total are the same as on the member's page | None in the gym. CI picture of the imported plan is right |
| 3 | A receipt of a cancelled plan | The page says the plan is cancelled, and asks for no money | None in the gym. CI pictures f470-void are right: cancelled, no money asked |
| 4 | The link of "Send on WhatsApp" on 1 and 3 (read, not tapped) | The words name the plan, its dates, the total and what is due. On 3 they ask for no money | PASS on 5 receipts. The words of a cancelled plan are proven in tests only |
| 5 | "Print" on 1 (the preview, then Cancel) | One A4 page, no buttons on it, the gym's logo shows if the gym has one | Not read live: the print window stops the browser tool. The 16 A4 files of CI have 1 page each, no buttons |
| 6 | "Collect payment" for a member with dues, then close it | Cash: no box for a number. Card: the box asks for the last 4 digits. Nothing is saved | PASS: cash has no number box, card asks the last 4 digits; closed with Cancel |
| 7 | The help article "See payments, dues and receipts (Money)" | It has the sentence on what the receipt shows | PASS in the deployed code (tag below). A live answer needs a question to the help assistant, which makes a message, so it was not asked |
| 8 | Settings, "What's new" | The update of the deploy day has the 3 receipt lines | PASS: the 3 receipt lines show |
| 9 | 1 and 3 again at phone width (360) | No sideways scroll, no cut words | Not read live. CI pictures at 360 px are right: no sideways scroll |

If the gym has no receipt of one kind: write "none in the gym", and name the CI picture that proves it. Make no data.

Way back: only on his word or the managing chat's word, put the version before it live again. A wrong amount on any
receipt is a serious find: tell the main chat at once.

After: fill verify.md (3 OPEN rows in the 2 changes), task 2.5 and gate G7 of card R-1125; send "LIVE receipt" with the
tag, the version and the way back to the testing chat; tell the first-day chat that its early CI may start.

The news lines are in the entry of 23 Dec 2026. If the deploy is on another day, give them their own entry with that day.
