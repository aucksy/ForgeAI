# Nobody hears it twice, and the desk sees what is wrong (change id: not-twice-in-sight, card R-1392)

Read in the code of 28 Dec 2026 (audit-rest 1af65cf1e). Nothing live was read. Source: audit rows D-40, D-07, C-94, C-33, C-03, D-56 and C-40 (the six groups that every gym can meet).

## Mentor view
- **Right problem: yes.** The MettleUp app already tells a member "Your plan ends in 3 days". The panel asks the desk to tell the same person again on WhatsApp, and says nothing about the first message. The member gets it two times.
- **Simpler way:** take these members out of the lists. Not good: a renewal is money, and a personal WhatsApp from the desk still helps. So the panel says it, and the desk decides.
- **What not to build:** a record of each pop-up on each phone (that is D-39, large, for later).
- **My recommendation:** one line with the fact at each place where the desk writes, and small repairs at the places where the panel hides an error.

## Owner summary
1. **WhatsApp to a member.** When the automatic reminder of the MettleUp app covers the same message, one line says: "Their MettleUp app sends them this too, if its notifications are on." The same in "one by one".
2. **Today, "Messages to send".** Under "5 plans end in the next 7 days" stands: "3 of them also get a reminder from the MettleUp app, if its notifications are on."
3. **"Using the app" on the member page** now shows for each member whose number is in the app. Before, it showed for almost nobody.
4. **Workout of the day.** "Members see it now" shows only when somebody has joined your gym in the app.
5. **Errors in forms.** On a phone the red message comes into view. The wrong box in "Collect payment" is marked. "Pick or type the pass company" comes into view.
6. **Help and feedback** shows our e-mail address. A question from the AI Assistant is already in the box.
7. **Weak internet.** The admin app opens from its own copy after 6 seconds, not a white page. "Approve" and "Decline" say "Needs internet" when there is none.
8. **HQ** makes its alert sound only on a device where alerts are on.

**Cost.** Rs 0. No database step. One panel deploy and one HQ deploy, on your yes. No app release.

**Questions for you:** none.

## Root cause
- **What was missed:** each place that sends or refuses something was planned alone; nobody asked "who tells this person already?" and "is the error on the screen at that moment?".
- **First stage that could have caught it:** the plan, table "Other side".
- **Type:** STATE-NOT-COVERED. It is in the gap register.

## Agreed-behaviour lock
| Decision | Where | Kept as |
| --- | --- | --- |
| R-608 (Aakash, 16 Nov 2026): the birthday idea leaves out members who get the automatic wish | Today, AI ideas | Kept |
| F592: only people who are left count on Today | "Messages to send" | Kept; the new line counts only those |
| R-1200: the open panel also rings when "Send the rest" is "Once a day"; Settings says so | alerts | Kept, no work |
| money.spec: "Cancel receipt" is grey until a reason of 3 letters | Cancel this receipt | Kept; the hint now says it |
| R-55 and R-1264: online, the newest panel is used | sw.js | Kept: the page is asked first; only after 6 seconds the kept one opens |

## Not in it, with the reason
- D-39 (who got which pop-up): large, needs the database.
- The web page editor line about alert devices: gym web pages are off.
- Fees: the automatic fee reminder goes only when the desk picked a "Pay the rest by" day. The panel says nothing there, because it could be untrue.
- The AI idea stays after a message was sent (D-40, second find): the note of the desk (R-1199) is not in the assistant's data. Later.

## Gate
- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and HQ, not the Android app
- Critic review: 28 Dec 2026 01:05, one fresh reader, 12 points; all answered in review.md
- No new design: words, one line on cards that exist, and a scroll
- Needs his own yes later: the panel deploy and the HQ deploy
