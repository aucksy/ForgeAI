# Small repairs: words that are true at the desk and in HQ (change id: small-desk-repairs, card R-1398)

## Mentor view
- **Right problem: yes, small.** Each of these lines sends a person the wrong way: an owner waits for a switch that is on, or loses what was typed.
- **The simple way was taken.** Words, one "Try again" button that other pages have too, and one more thing the search finds. No new screen.
- **Not built:** other words for "Can't reach the internet" at sign-in. A browser cannot tell a dead line from a server that is down, and the next step is the same.
- **My recommendation:** build it as one batch.

## Owner summary
**What it is.** Small faults from the audit, in the gym panel and in HQ.
**After:**
1. Settings, Payments: when the server has a fault, the page says "Could not read your online payments just now" with a "Try again" button. Before, it said "not switched on yet".
2. A payment link that fails no longer says "No internet" when the internet is fine.
3. The number on the member card ("4821 0937") finds the member in the search. The card says "show it at the desk", and the search did not know the number.
4. HQ: when your sign-in ends while you type, the text stays. Before, HQ jumped to the sign-in page and the text was gone.
5. HQ, before you confirm a gym's payment: when a gym buys Starter while Pro or the free trial still runs, the line says that Starter starts after that. Before, it said that the change is at once. On a gym with branches, the free trial card says that it changes one branch only.
6. A gym with a GST number reads at the price of a plan: "GST is inside this price. Your receipts show it." The line at the background colour says that it shows on phones with the dark look only (the light look has no gym background).
7. True words: new orders and new app members show "within a minute"; HQ messages "within 15 minutes"; what a paused gym means for members; a logo error; 2 help articles; 1 old news line; where members ask a question.
**Cost.** Rs 0. No database step, no app release, no new screen.
**Questions for you.** None.

### Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner | The true reason on Payments, and "Try again" | Try again |
| Front desk and trainer | The true reason when a payment link fails; the search finds a card number | Search, try again |
| Gym with no member app | "Turn on the member app and sign in", as before | As before |
| Gym with online payments off | "Not switched on yet", as before | As before |
| HQ | The typed text stays, with a button to the sign-in page | Sign in in another tab, then send |
| Member | No change | No change |

### Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The server cannot read the payments | The person on the page | The line and "Try again" | At once |
| The HQ sign-in ends | The HQ person | A line beside the button that was tapped | At the next save or page |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| pay/PaymentsScreen.tsx | The UPI QR card, connecting a company | still works: payments off says "not switched on yet", and a company can be connected | apps/dashboard/e2e/pay-uat.spec.mjs |
| pay/CollectOnline.tsx | Renew, Collect payment, a shop order | still works: a link and its receipt are made | apps/dashboard/e2e/desk-money-parts.spec.mjs |
| logic/members.ts matchesQuery | Members, Visits, Workout plans | still works: a name, a part of a number and an e-mail find the member | apps/dashboard/test/crm/members.test.ts |
| ui/screens/Plans.tsx, the price box | Every plan form | still works: a gym with no GST number sees the box as before, and a plan is saved | apps/dashboard/e2e/desk.spec.mjs |
| logic/memberCard.ts | The member card and its WhatsApp words | still works: the card shows the same number | apps/dashboard/test/crm/memberCard.test.ts |
| apps/hq/public/app.js `api` and `action` | Every HQ page and button | still works: a page opened after the sign-in ended goes to the sign-in page; delete requests ask for a fresh sign-in | apps/dashboard/e2e/hq-delete-uat.spec.mjs |

## Root cause
Each place knew two answers (works, off) and not the third (a fault). Stage: user states. Type: GOOD-CASE-ONLY.

## Gate
- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and HQ, not the Android app
- Critic review: see review.md
- No new design: words, and one button that other pages have too
- Needs his own yes later: the panel and HQ deploy

## Capabilities
### New Capabilities
- `small-desk-repairs`: a fault says that it is a fault, the card number finds the member, and HQ keeps typed text.

## Impact
apps/dashboard/src/crm/pay; logic/members.ts, memberCard.ts, memberNumber.ts (new), askQuestions.ts, whatsNew.ts; brand/brandLogic.ts; shop/ShopScreen.tsx, AppMembers.tsx; apps/hq/public/app.js; deploy/panel/helpArticles.js.
