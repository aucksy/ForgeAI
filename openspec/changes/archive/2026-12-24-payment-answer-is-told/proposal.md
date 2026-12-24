# The owner is told what happened to the payment (R-1235, F569)

An owner pays MettleUp for the gym plan by UPI or bank transfer and sends the reference number. MettleUp confirms the payment, or says that it could not.
Today the answer stands only on the page "Pay MettleUp". An owner who does not open that page again can wait until the plan ends.
After this change the owner gets a line in the bell and a pop-up at once. It costs nothing.

What people see: the owner sees "MettleUp confirmed your payment of ₹1,499 for Pro. Your plan is paid until 24 Jan 2027." or "MettleUp could not confirm your
payment of ₹1,499. Your plan has not changed. Open Pay MettleUp to see the reason and send the details again." The help gets one article on how to pay MettleUp.

Also in this change (F570, the same kind of fault: the owner reads a wrong answer about his own send): the AI Assistant says "Sent to 12 in the app" for a message
that goes out only on Friday. It will say "Goes out 25 Dec 2026, 8:00 am to 12 in the app." as the Messages page does.

And (F571): when the internet drops while the AI Assistant saves, the owner's next tap finishes the job and takes no second credit. Today the card stays stuck on the old
error and the credit is gone.

## Mentor view
Good idea, and small. The first real gyms start this week, and each of them pays this way (paying online is off). The refused answer matters most: the owner thinks
that all is paid. The bell and the pop-up exist, so no new screen. Not built: a WhatsApp message or an email (a price for each message, and the pop-up does the job).

Root cause: the answer was built as a page that the owner reads, not as news that goes to the owner.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: found in the audit work of 24 Dec 2026 (F569)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/payment-answer-is-told/review.md (fresh helper, 24 Dec 2026 02:44, plan and code of part A to C: 2 must-fix and 9 more, all answered)
No new design: two more lines in the owner's bell, in the form of the line "MettleUp opened the records" (R-1224)
Preview: no: no change in the Android app
