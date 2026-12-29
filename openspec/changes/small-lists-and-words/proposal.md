# Small lists and words (change id: small-lists-and-words, card R-1395)

Source: the open audit rows C-65, D-63, C-43 and A-49, and two faults of the HQ pictures of 28 Dec 2026. Read in the code of 1fad8e083.

## Mentor view

- **Right problem: yes, small.** Each one makes a person stop: a button outside the screen, a list that looks complete and is not, a word that nobody says.
- **Simpler way:** none of them needs a plan of its own, so they go together with the next panel. That saves one whole cloud run.
- **What not to build:** older pages of the Shop's order list. No gym is near 300 orders.
- **Looked at and left:** the photos of a gym's page on a tablet (C-65). A finger moves them, and the next photo shows half, so a person sees that there is more.
- **Repaired before, only the audit row was open:** the credit that a failed task kept (C-61, first find: the next tap finishes the task), and "Plan ended" over all branches (D-63: newest first now).

## Owner summary

1. In "Edit member", "+ New batch" is the first choice under "Batch". In a gym with many batches it stood outside the phone's screen.
2. Shop says "This page shows all open orders and your newest 300 orders." when the list is full. HQ says the same kind of line over Feedback (200) and Leads (300).
3. At the logo, the product photo and the photos of your web page, one short sentence says: use only what you have the right to use. For the web page also: ask people before you show their faces.
4. The workout offer says "MettleUp gives them when a member qualifies", not "the days are given by themselves", and "1 reward day", not "1 reward days".
5. HQ on a phone: the free-trial label stays inside its card, and the button above the list does not touch the first card.

**Cost.** Rs 0. No database step. It goes with the next panel and HQ deploy.

**Questions for you:** none.

## Gate

- Lane: Light
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and HQ, not the Android app
- No new design: the order of one row of chips, five sentences, two spaces
- Needs his own yes later: the panel deploy and the HQ deploy

## Impact

apps/dashboard (MemberFormSheet.tsx, ShopScreen.tsx, ProductSheet.tsx, OffersSection.tsx, BrandingScreen.tsx, WebPage.tsx, workoutOffer.ts), apps/hq/public.
