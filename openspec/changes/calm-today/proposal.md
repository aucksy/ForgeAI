# A calm "Today" page, with the members who stopped coming (change id: calm-today, card R-1415)

Source: tracker row F658, his own words of 29 Dec 2026. Read in the code of 29 Dec 2026 (f92042896 and main dcb98c2d9).

## Mentor view

- **Right problem: yes.** On a busy day the page is about 8 phone screens long (6,388 points at 360 wide), and the members who stopped coming stand near its end under a name that nobody searches for ("Losing the habit"). A reel that promises "we tell you before it is too late" sends an owner to a page where they do not find it.
- **Simpler way:** put only a new "Stopped coming" card at the top. Not good: that makes the long page longer.
- **What not to build:** a second "full" Today page. Two pages with one name are two pages to keep right.
- **Where I push back:** a list with more than about 5 lines is again a wall. So 3 lines show first, and "Stopped coming" always stands on the first phone screen. "Show 3 more" opens the rest in place.
- **My recommendation:** one card that says who needs somebody now, one button on each line. All other parts are closed rows that already tell their number.

## Owner summary

1. The quick buttons stand at the top and never move.
2. "Needs you" is one short list. Each line has one button: a request, a member who came in with an ended plan, fees due today, a plan that ends today. A line is there only when it has something.
3. "Stopped coming" stands in the same card with up to 3 members: "Meera, 8 days away. Usually comes 4 times a week." and a "Message" button with a ready message. "See all" shows the rest.
4. A member who usually comes 3 times a week or more is on the list after 7 days, not after 10. Freezes and days when the gym was closed do not count.
5. Everything else is one tap away in closed rows that show their number: money of today, plans to renew, fees to collect, your numbers, gym code, AI Assistant. **Nothing is deleted.**
6. On a quiet day the page says "Nobody is waiting for you".
7. The same page on a phone and on a computer, bright and dark, English and Hinglish. The front desk sees no money totals.

**Cost.** Rs 0. No database step. One panel deploy, on your yes. No app release. The daily alert is its own change (`stopped-coming-alert`), so this page can go live first.

**Questions for you:** is the new page good? You see it in real pictures, before and after.

## Root cause

- **What was missed:** each new card of 2 months was put on Today by its own rule. Nobody asked what the whole page looks like on a busy day.
- **First stage that could have caught it:** the picture review of each card (one card in its own picture, never the whole page).
- **Type:** TOO-MUCH-ON-SCREEN.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-319 (4 Nov 2026): what waits stands at the top of Today | "Needs you" | Kept; now with one button on each line |
| F478, F592, R-1124: one waiting request opens at once; an alert opens its own request | the four request cards | Kept; the card opens under its line |
| The tiles of GoGym4U and GymBook in their order (15 Oct 2026) | "Today in numbers" | Kept, same tiles and order, in a closed row |
| R-893: "Fees due today" in one line | "Needs you" | Kept |
| R-1211: the owner picks the quick buttons | top | Kept; "Change buttons" moves to the end of the page (phone) or beside the title (computer) |
| R-1200: say it when no device of the gym gets alerts | above the list | Kept, loud |
| F588: news on Today has an X and Undo | "Latest from your members" | Kept, in a closed row |
| R-1199, F592: who opened WhatsApp for whom | each person | Kept |
| Staff never see money totals | all rows | Kept: closed rows show people, not rupees |
| F586 (23 Dec 2026): the poster button above the AI Assistant button on every page | bottom right corner | Kept on every other page and on the computer. On a phone's Today page both are gone, because they covered the buttons of the list; the rows "Gym code & QR poster" and "AI Assistant" are there. Named to the owner with the picture |
| "Buttons first, details folded" (his normal rule, 28 Dec 2026) | the whole page | This change is that rule |

## Present page of each screen

- Today: the present Today page of the gym panel, made shorter.
- Visits, "Stopped coming": the present tab "Losing the habit", with a new name and new group names.

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8, taken over on 30 Dec 2026 (chat swap) by e2744821-a99c-4af6-b39c-9b21261fe330
- Source: his own request
- Owner yes: "Yes - But what you have drawn in the design, these functionality about one check-in number to confirm, is that a thing? I don't think we have that anymore. Primarily, the latest actions that the user will be doing is like approving a member or adding someone to the database, and just check the latest actions that they will be doing, and then only ensure that you build it correct. If it's just a design, then I'm fine with the design, yes. But I'm hoping that the actual actions will be different." (29 Dec 2026, about 16:27 IST, main chat). So: the look is approved; the jobs were read again in the code and put in the order of a real gym day (design D2). His order for the plan: "So let's plan that build ... rebuild the today section to make it look less intimidating and show only what's important at the time, and we'll go from there." (29 Dec 2026, about 13:33 IST, main chat)
- Critic review: openspec/changes/calm-today/review.md (goldfish-critic, 29 Dec 2026: 15 finds, 12 repaired in this change, 1 kept with its reason, 1 correction of the plan, 1 on the list before online payments start)
- Preview: no: it changes the gym panel, not the Android app
- Design board: 7a2751b4-95e6-4f7d-8fca-3811a2e57425 (change calm-today design; real pictures of the built page, before and after, 29 Dec 2026; judged with impeccable and ui-ux-pro-max)
- Needs his own yes later: the page itself (after the pictures) and the panel deploy

## Capabilities

### New Capabilities
- `today-page`: what the Today page of the gym panel shows first, and what stands in closed rows.

## Impact

apps/dashboard/src/crm/ui/screens/Today.tsx; apps/dashboard/src/crm/ui/TodayNeeds.tsx; apps/dashboard/src/crm/ui/Fold.tsx; apps/dashboard/src/crm/ui/AlertsHere.tsx; apps/dashboard/src/crm/ui/NeedsYou.tsx; apps/dashboard/src/crm/ui/RequestLander.tsx; apps/dashboard/src/crm/ui/kit.tsx; apps/dashboard/src/crm/logic/todayCalm.ts; apps/dashboard/src/crm/logic/attendance.ts; apps/dashboard/src/crm/logic/whatsapp.ts; apps/dashboard/src/crm/logic/needsYou.ts; apps/dashboard/src/crm/logic/openRequest.ts; apps/dashboard/src/crm/logic/planRequests.ts; apps/dashboard/src/crm/logic/freshness.ts; apps/dashboard/src/crm/logic/whatsNew.ts; apps/dashboard/src/crm/lang/hinglish.ts; apps/dashboard/src/crm/ui/JoinedOnlineCard.tsx; apps/dashboard/src/crm/ui/InviteFab.tsx; apps/dashboard/src/crm/assistant/ui/AssistantFab.tsx; removed: apps/dashboard/src/crm/ui/SetupSlot.tsx and apps/dashboard/src/crm/logic/setupCards.ts; deploy/panel/helpArticles.js; deploy/panel/assistCatalogue.js; docs
