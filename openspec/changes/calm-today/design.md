# Design: calm-today

The designer's note (layouts A and B, words, states) is in Handoffs/2026-12-23-new-setup/today-calm/design.md. Layout A is built, with these decisions.

**D1. Three lines first.** "Stopped coming" must stand on the first phone screen also on a busy day. With 4 lines all 4 show: "Show 1 more" would take the place of the line itself. Under "Show N more" the first two hidden jobs are named. A line whose card is open always shows (logic/todayCalm.ts `firstLines`).

**D2. The order of the lines.** Owner, 29 Dec 2026: the jobs a gym gets most stand first ("approving a member or adding someone to the database"). Counted on the live gyms for the 30 days to 29 Dec 2026: asks to be added 3, wants to join 2, member messages 2, shop orders 1, pause or renewal 0, a number at the poster 0 (never one before). So: (a) asks to be added, (b) wants to join, (c) pause and renewal requests, (d) came in today with an ended plan or fees due, and fees due today, (e) messages, questions, (f) shop orders, money to give back, (g) people to call, rewards, birthdays, plans that end today, (h) last: a number typed at the check-in poster. Only somebody who joined with an old app and never verified still types it (app 0.87.0 and later never join without a verified number). One request starts with the name and its button does the next step at once: "Neha Singh wants to join" (3 Months, ₹6,000) "Review"; "Om Prakash asks to be added" "Add" ("Review" when somebody on the list has the same name, because no form opens then). Several: "3 people want to join". A person on the list who never had a plan "asks for a plan". Somebody who paid online counts whatever the call-back day is. Quiet lines stand last and wait for nobody: answered requests of the app, free trials that run (they open their card), and join requests for a later day (they open Enquiries, where the person is until that day). A person who is on the list with a plan already: "Review" shows the row, which offers "Close the request", and no form. A pause at the front desk says "Open" and "Only the owner can approve a pause.".

**D3. "Paid online, receipt not made" stays its own card above the list.** It is rare and it is about money that a member has paid. Its number lives inside the card.

**D4. The four request cards stay on the page while they are closed.** Each stands in a slot under its line, hidden and not removed, so a half-filled form, an Undo or an error is never lost. A card with no line (nothing waits) shows by itself as long as it has something to say. The ids `needs-plan-requests`, `needs-online-joins`, `needs-desk-asks` and `needs-phone-links` stay.

**D5. An alert that names one request opens its line first.** RequestLander tells Today the slot as soon as it knows the request (`onPlace`), then looks for the row as before.

**D6. A card in a card has no box.** `PlainCard` in ui/kit.tsx: the next Card draws no border and its title is only for a screen reader. Forms (Sheet) are drawn as always.

**D7. Closed rows.** ui/Fold.tsx, the same button as the bell's "What's new". What is inside is drawn only when it is open, so news in "Latest from your members" is marked as seen only when somebody opens the row. Which rows are open is kept in this browser for each gym and each role.

**D8. The 7-day rule.** A member whose average gap is 2.5 days or less (3 visits a week; a holiday left out, `usualGap`) is "slipping" after 7 days (attendance.ts `MIN_ABSENCE_DAYS_FREQUENT`); all others as before (10 days, or 2.5 times their gap). The middle gap cannot tell: for Tuesday and Thursday it is 2 days. In the first 14 days of a gym's register nobody is on the list only because they never checked in. One rule for Today, Visits, "Your numbers" and the AI Assistant.

**D9. Who can still be won back comes first.** Order: coming less, new with few visits, away for weeks. The number of days is the one that put them on the list: a freeze and closed days are not in it. The ready message tells the true days since the last visit.

**D10. The ready message.** "Haven't seen you" no longer names the plan's last day. A member in the first month gets "how is your training going?". After "Message" the member leaves the 3 places for 3 days; the number in the title stays.

**D11. Two columns when the page's own box is 820 points wide or more** (a window of about 1180 with the menu open). Left: "Needs you". Right (368 points): the closed rows. One tree for both, so an open form stays open when the window changes.

**D12. First look, and a look that was not answered.** Until the server answered once, the card says "Looking for new requests…"; after 10 seconds without an answer "Could not look for new requests." with "Try again". Without internet, or when one of the lists (plan requests, poster numbers, trainers' questions, member messages, shop orders) was not answered at the newest look, it never says that nobody waits.

**D13. A phone's two corner buttons on Today.** They stood on the buttons of two lines. On this page, on a phone, both are gone: the page has a row for each ("AI Assistant" and "Gym code & QR poster"). Every other page keeps them (F586), and so does Today on a computer, where they cover nothing. Decided by the main chat, 29 Dec 2026 15:47; it is named to the owner with the pictures.

**D14. The number on the menu.** It is the bell's number, as before: each request that waits, and news that nobody read. The tab title shows the same. Lines like "3 members came in today" and "Stopped coming" are not in it.

**D15. "Put the admin app on your phone"** is the last closed row of "Your gym", also for a new gym. Set-up cards no longer take turns on Today, so ui/SetupSlot.tsx and logic/setupCards.ts are gone.

**D16. A form that opens is always in an open card** (31 Dec 2026, TF-625 and the fresh reader). The cards of the lines stay on the page while they are closed, so a form that opened late could open where nobody sees it, and the page did not scroll. Now each sheet of the panel says to the part around it that it is open (kit.tsx `SheetHomeContext`), and a card of Today with an open sheet is never closed; its line becomes the open one. This holds for every way in: a tap, an alert, a second alert, a late answer about the payments. The newest alert wins: the form of an older one does not open any more. A late answer never opens a form over a form that the desk has open. "Nobody is waiting for you" needs a good read of the gym's records and of the lists. An answer in words (`ErrorBanner`, for example "Could not check their online payment") can come late too: it opens its card in the same way (`AnswerHomeContext`), and the browser question of "Close the request" does not come over an open form.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All lines and rows, with money totals | Everything as today |
| Front desk | The same lines; "6 members" and "31 came in" without rupee totals; no birthdays line, no reminder offer, no AI row, no "Change buttons" | Everything as today |
| Trainer | What the front desk key shows them today | As today |
| Demo gym | The same page with its own data | As today |
| Member | Nothing new | Nothing |
| HQ (Aakash) | Nothing new | Nothing new |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member asks for a pause, joins online, or sends a message | The desk | The line in "Needs you", the bell and the push, as today | Within a minute with the page open; the push at once |
| The desk answers a request | The member | As today: their app shows the answer | When the app comes to the front |
| The desk taps "Message" for a member who stopped coming | The member | WhatsApp, sent by the desk's own hand | When the desk taps Send |
| Another desk wrote to the same member | This desk | "Meena opened WhatsApp ...", and the member leaves the 3 places | At the next look, within a minute |

## States

- Busy, quiet, brand-new gym, gym with no visits, nobody stopped, just closed for some days: see spec.
- No internet; first load; no answer: D12.
- Private window: all rows closed, no error.
- Bright and dark, 360 and 1280 wide, English and Hinglish.

## Impact map

| Part | Neighbour that uses it | How it stays right |
| --- | --- | --- |
| The four request cards | an alert that opens one request | still works: an alert that opens one request (apps/dashboard/e2e/r1124-see-request.spec.mjs) |
| "Needs you" lines | the number on the menu and the tab title | still works: the number on the menu and the tab title (apps/dashboard/test/crm/needsYou.test.ts) |
| Latest from your members | the X, Undo and "seen" of the news | still works: the X, Undo and "seen" of the news (apps/dashboard/e2e/today-rows-end.spec.mjs) |
| The rule who stopped coming | Visits, Your numbers and the AI Assistant | still works: Visits, Your numbers and the AI Assistant (apps/dashboard/test/crm/attendance.test.ts, apps/dashboard/test/crm/ownerNumbers.test.ts) |
| Card and SectionTitle in ui/kit.tsx | every other page of the panel | still works: every other page of the panel (apps/dashboard/e2e/launch-uat.spec.mjs) |
| InviteFab.tsx and AssistantFab.tsx | the two corner buttons on every other page | still works: the two corner buttons on every other page (apps/dashboard/e2e/invite-button-uat.spec.mjs) |
| Quick buttons | the owner's own choice and its "Try again" | still works: the owner's own choice and its "Try again" (apps/dashboard/e2e/quickactions.spec.mjs) |
| The ready message "Haven't seen you" | the message sheet and the queue in Messages | still works: the message sheet and the queue in Messages (apps/dashboard/test/crm/whatsapp.test.ts) |
