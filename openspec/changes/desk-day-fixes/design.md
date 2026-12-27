# Design: desk-day-fixes

All paths are under apps/dashboard/src/crm/ unless another folder is named. Line numbers are of commit 5c7934d48 (24 Dec 2026); search the named function.
Tests, types and builds run in GitHub Actions only.

**Built in this change: items 1, 3, 5, 6, 7 and 8 (design D1, D2, D4, D6, D7, D8, D9).** Items 2 and 4 (the question before a form closes, D3; the price of a switched-off plan, D5) are NOT built: each waits for the owner's answer of 24 Dec 2026 and then gets a change of its own.

## D1. The length in a plan name (logic/importTerms.ts, `lengthFromPlanName`, line 50)

Same signature. In this order, on the lower-case name:
1. A comma or a dot with no digit in front of it becomes a space, and so does a comma that is not inside a number: `/(^|\D)[.,]|,(?!\d{3}(?!\d)|\d{2},)/g` becomes `$1` (empty for the second half) and a space. So "Gold,3 Months", "5 Days, 3 Months" and "Gold 1500,3 Months" read as words, and "1,500", "1,00,000" and "1.5" stay one number.
2. Take out opening hours: `/\b24\s*[x×\/*]\s*7\b/g` becomes a space.
3. Take out a plan's own number: `/\b(plan|pack|package|offer|scheme|option)\s*\d{1,2}(?:\s*:\s*|\s+-\s+)(?=\d)/g` becomes `$1` and a space. The dash needs a space on both sides, and a number must follow. So "Package 12-Month" and "Package 12 - Month" stay 12.
4. Add "12+3" up: `/(^|[^\d.,])(\d{1,2})\s*\+\s*(\d{1,2})(?=\s*-?\s*(?:months?|mnths?|mths?|m\b|mahina|mahine|maheena|saal|years?|yrs?|days?|weeks?|wks?))/g` becomes `$1` and the sum of the two numbers.
5. Take out time ranges: `/\b(?!\d{1,2}(?:\s+[-–]\s*|\s*[-–]\s+)\d{1,2}\s*(?:monthly|yearly)\b)\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*(?:-|–|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?(?!\d)(?!\s*(?:months?|mnths?|mths?|m|mahina|mahine|maheena|saal|years?|yrs?|days?|weeks?|wks?)\b)/g` becomes a space. The first part leaves "3 - 6 Monthly" and "3- 6 Monthly" alone (plan 3, 6 months). "Morning 6-7 Monthly", with no space at the dash, is a time and goes.
6. Take out habits:
   - a week: `/(^|[^\d.,])[1-7]\s*-?\s*(?:(?:days?|din|d|times?|x)\s*(?:a|per|in a|every|each|\/)?|(?:a|per|\/|x))\s*(?:week|wk|hafta|hafte)\b/g` becomes `$1` and a space. "1 week" and "2 weeks" stay a length;
   - a month: `/(^|[^\d.,])\d{1,2}\s*-?\s*(?:days?|din|d|times?|x)\s*(?:a|per|in a|every|each|\/)\s*(?:month|mahina|mahine|maheena)\b/g` becomes `$1`, then ` month `. The word "month" stays, so step 7 reads it. "3 Months" and "15 Days Monthly" do not match.
7. Work out the word answer with the five word rules of today, in today's order (half year, year, quarter, month, week).
8. Collect every match of `/(^|[^\d.,₹])(\d{1,3})\s*-?\s*(months?|mnths?|mths?|mahina\b|mahine\b|maheena\b|mon|m\b|years?|yrs?|y\b|saal\b|days?|d\b|weeks?|wks?)(ly\b)?/g`. Units: a unit that starts with "y", and "saal", is 12 months; "d" is a day; "w" is 7 days; every other unit is a month. Then drop, in two rounds:
   - first: the count is 0; or it is over 12 and "ly" follows; or it is over 60 months, 10 years, 1100 days or 160 weeks;
   - then, among those that are left, only when the unit is a day (never a week: 1 week is also 7 days): a match with a count of 1 to 7, when the word answer is in months, or when another match that is left is in months or years. This round is left out when the name has `/\b(trial|pass|demo)\b/`.
   The first match that is left is the length.
9. No match left: the word answer, or null.

No lookbehind (old iPhones). `termFromRow`, `lengthBetween` and data/local.ts `importTerms` do not change: the right length goes into the plan by itself.

| Name | Today | After | Decided by step |
| --- | --- | --- | --- |
| Gold 1500 Monthly; Rs 1500 monthly | 500 months | 1 month | 8, 9 |
| 999 Monthly; ₹500 Monthly; 1,500 Monthly | 999, 500, 500 months | 1 month | 8, 9 |
| 1200 Yearly | 200 years | 12 months | 8, 9 |
| 3 Days a Week Monthly; Monthly 3 Days | 3 days | 1 month | 6; 8 |
| 5 days/week 3 months | 5 days | 3 months | 6 |
| 5 Days 3 Months; 5 Days, 3 Months | 5 days | 3 months | 8 |
| 3 Days Trial - Monthly Batch | 3 days | 3 days | 8 |
| 15 Days/Month; 15 Days a Month | 15 days | 1 month | 6, 7 |
| 3x week quarterly | 3 months | 3 months | 6, 7 |
| Morning 6-7 Monthly; Morning Plan 6-7 Monthly | 7 months | 1 month | 5 |
| Evening 6pm-7pm 3 months; Gold 1500 3 Months | 3 months | 3 months | 5; 8 |
| Gold,3 Months; Gold 1500,3 Months | 3 months | 3 months | 1 |
| Plan 2 - 6 Monthly | 6 months | 6 months | 3 |
| 3 - 6 Monthly; 3- 6 Monthly | 6 months | 6 months | 5, 8 |
| Morning 6 - 7 Monthly | 7 months | 7 months, as today | 5, 8 |
| Package 12-Month | 12 months | 12 months | 8 |
| Offer 3-Months | 3 months | 3 months | 8 |
| 24x7 Monthly; 24/7 Monthly; 24×7 Monthly | 7 months | 1 month | 2 |
| 24x7 3 months | 3 months | 3 months | 2 |
| 12+3 Months | 3 months | 15 months | 4 |
| 12+1M | 1 month | 13 months | 4 |
| 12 Months + 3 Months; 1 Year + 1 Month | 12 months | 12 months | 8 |
| 3 Mahine | 1 month | 3 months | 8 |
| 6 Mahina | 1 month | 6 months | 8 |
| 2 Saal | 12 months | 24 months | 8 |
| 3 days a week (alone) | 3 days | null: the dates of the sheet decide | 6 |
| 3 Months, 3-Months, 6 Monthly, 3 monthly, 1 yr, 12M Gold, 45 days, 7 days, 1 week, 2 weeks, 365 days, Quarterly Gym, Half Yearly, Annual + PT, Monthly, Gold | right | the same | 8 or 9 |

**Changed after the code review of 24 Dec 2026 (the code and its tests are the truth):** (a) "1+1 Monthly" and "1+1 Yearly" are not added up; (b) "5 Days Weekly" is a habit; (c) "1500Monthly" is read as two words and "1/2 year" as half a year; (d) a range is a time of day only when the name has a time word (morning, evening, batch, slot, am, pm ...), so "Gym 3-6 Monthly" stays 6 months; (e) "1.5 Months" gives no length. In D9 the 0 in front is dropped only from 6 digits on, so "0987" finds only "0987". In D7 the same day counts as the same save only while the enquiry is open. Known limits: Hindi script gives no length; the line "archived but has a plan" compares the clocks of two devices.

This table was worked out by hand from the rules above, name by name, on 24 Dec 2026. The present rules were not run. The test of task 1.1 is the first run; when a row is not as here, the builder stops and asks.

## D2. New plans in the import preview (data/importPreview.ts; ui/screens/ImportMembers.tsx)

- `previewImportMoney` runs the real import on a copy of each branch. `ImportMoneyPreview` gets one more field: `plans: { name: string; unit: DurationUnit; count: number }[]`, the plans of the copy with `importId === PREVIEW_ID`, in `sortOrder`. So repeat rows, near names and plans that the gym has follow the import's own rules, and no second rule exists.
- The effect in ImportMembers.tsx (line 250) keeps them in a new state `previewPlans: { branch: string | null; name; unit; count }[] | null`. `branch` is null when the file goes to one branch only, else that branch's name (also for the open branch). It is set to null at the start, as `previewPaidP`, and when one run gives null. A branch that is not open yet adds its plans when it opens (`others` runs the effect again); the line "still opening" stands there today.
- `TermsLine` gets `plans={previewPlans}` and `failed` (true when the run ended with a null or an error: a new state `previewPlansFailed`). Only for the owner and only when the file has plans: while it is worked out, nothing; when it failed, W16; when the list is empty, nothing; else W1, then one line for each plan, at most 8 over all branches, then W3 when there are more, then W4. W4 shows only when the list has at least one plan that is not `IMPORTED_PLAN_NAME` (also one behind "and {n} more"): the name of "Imported plan" does not stand in the file, so it cannot be corrected there.
- One line: W2, or W2a with several branches. The name `IMPORTED_PLAN_NAME` (rows with dates and no plan name) gets W2b, or W2c with several branches.
- The words of a length: move `durationLabel(unit, count)` from ui/screens/Plans.tsx (line 251) unchanged into a new logic/planLength.ts, export it, and import it in Plans.tsx and ImportMembers.tsx. So both pages say "1 month", "45 days" and "12 months (1 year)", also in Hinglish.
- Style: the paragraph style of that card, 14 px, `color.ink`; W4 and W16 in `color.inkSecondary`.
- Fresh data: worked out again for each file, each corrected row and each change of the gym's records.

## D3. The question before a form closes

**When it asks, and what it says** (new logic/formTyped.ts, pure):
- `formTyped(first, now)`: true when any text of the two records differs after `trim()`. `anyText(...values)`: true when any text is not blank after `trim()`.
- `saveMayLand(e)`: true when `e`, or `e.reason` of a `JourneyPlanError`, has `mayLand === true`.
- `closeQuestion({ typed, saving, kept, mayLand, savedName })` gives null or the line, by the first row that fits:

| No | State | Answer |
| --- | --- | --- |
| 1 | `saving`, or `kept` | null: the form closes |
| 2 | `mayLand` | W19, also when nothing is typed |
| 3 | `savedName` is not null | W15 with that name |
| 4 | `typed` | W5 |
| 5 | else | null: the form closes |

**The two save states.** Each form holds `kept` and `mayLand` as `useState(false)`. The `catch` of its save sets them; nothing sets them back while the form is open.
- `kept` = true when the message is `STUCK_WORDS` (data/cloud.ts:393). The plan and the money are on the device and go by themselves. It stays true when a second press gives `STILL_SENDING_WORDS` (line 1295) or clears the message.
- `mayLand` = true when `saveMayLand(e)`. In data/cloud.ts, line 1228 (the end of `pushOnce`) becomes `throw Object.assign(plainError(last), { mayLand: true });`. This is the one place where a save with no answer waits in memory: a sale with nothing received, a new or changed member, an enquiry (`isMoneyPush`, data/outbox.ts:518, is true only with a payment). The next refresh sends it (line 1041). The words of the error do not change.
- A save that the server refused (line 1213) is final and nothing waits, so the question is W5 as before.

**The question in the pop-up.** ui/kit.tsx `Sheet` gets one new optional prop `ask?: { words: string; onClose: () => void; onKeep: () => void }`. Without it nothing changes for the about 70 other pop-ups. With it:
  - the footer is replaced (and drawn when there was none) by a box with `role="alertdialog"`, `aria-label` = the words, test id `form-close-ask`: the words (14 px, `color.ink`), then two buttons: ghost, danger W17 "Close form" (`form-close-yes`), and the main button W18 "Keep typing" (`form-close-keep`);
  - the body stays in view with all words and gets the `inert` attribute, set through a ref, so nothing in it can be tapped. An old browser without `inert` only lets the desk type on;
  - focus moves to "Keep typing"; Tab goes only between the two buttons and the cross;
  - Escape and the cross mean "Keep typing". So a second Escape never loses work, and the desk is never held: "Close form" always closes.
- The focus goes back like this: `Sheet` keeps the last focused element of its body in a ref (`onFocusCapture` on the body box). It must be the body only, because a click on the cross moves the focus before the question opens. When `ask` goes from set to not set, one effect first takes `inert` off, then focuses that element when it is still on the page, else the panel (`panelRef`).

**The hook.** New ui/closeAsk.ts: `useCloseAsk(state, close)`, where `state` is the input of `closeQuestion`, returns `{ leave, ask }`. `leave()` closes when `closeQuestion` gives null, else it shows the question. `ask` is undefined while the question is not open. No browser box (`window.confirm`) is used.
- In each form write `const closeAsk = useCloseAsk(...)` and use `closeAsk.leave` and `closeAsk.ask`. MemberFormSheet.tsx has its own `ask` (line 137, "Is this the same person?"); it stays as it is.
- The line stands above the first early return of the form, or React breaks: MemberFormSheet.tsx above `if (camera)` (line 474); SellMembershipSheet.tsx above `if (sale.plans.length === 0)` (line 882); CollectPaymentSheet.tsx above `if (owing.length === 0)` (line 194).

**The forms.**
- ui/forms/MemberFormSheet.tsx: keep the first form and the first pass company in `useState(() => ({ ...form, passCompany }))`. The company is a state of its own (line 166), not a part of `form`. `typed` = `formTyped(first, { ...form, passCompany })`, or a photo that the desk took (`photo && photoTouched.current`), or `sale.typed`. `savedName` = `savedMember.fullName` when `savedMember` and `withSale`, else null. For `closeQuestion`, `saving` is `saving || addedNoPhoto !== null`. `kept` is always false here: after `STUCK_WORDS` the form sets `addedNoPhoto` and shows "Done", as today. `close` is the form's own `close` of line 467 for `onClose` of both `Sheet`s, and the buttons `member-form-edit-cancel` and `member-form-close` (two places) call `closeAsk.leave` in place of `onClose`. While `addedNoPhoto` is not set, that `close` does the same as `onClose`. Every `onClose()` after a save, "Open their page" and "Bring them back" stay as they are.
- ui/forms/SellMembershipSheet.tsx, `useSale`: a new state `amountTyped`. `setCollectText(v, byHand = false)` sets it to `byHand && v.trim() !== ''`. Only the `onChange` of the two "Received now" boxes passes `true`; "Full", "Nothing now" and the UPI QR do not, so they are taps. `setPlanId` sets it to false. `typed` = `amountTyped` or `anyText(priceText, discountText, joiningText, notes, reference, otherReason)`. A tap on a plan, a date or a way to pay is not typing. `closeAsk.leave` for the `Sheet` and `sell-cancel`; `savedName` is null.
- ui/forms/CollectPaymentSheet.tsx: the same, with `amountText` and `reference`, for the main `Sheet` and Cancel. The "no dues" sheet does not ask.
- ui/screens/Enquiries.tsx `AddEnquirySheet`: the same with name, phone and interest against the first form, for the `Sheet` and its Cancel. `kept` is always false.
- "Keep typing" keeps the form with every word, on the same step.

## D4. UPI in the fees reminder (logic/whatsapp.ts, case 'fees', lines 167 and 220)

Work out `const upi = upiFor(...)` first. With `upi.length > 0`: today's words. Else W6 and W7. A UPI ID that cannot be read gives no lines, so it also gives W6. `buildMessage` "both" needs no change.

## D5. The price of a switched-off plan (logic/renewOffer.ts)

- `renewPlanOf`: returns the plan only when `p.active`.
- `renewAmountP`: when the plan is in the gym's list and is not active, return null, before the "price it was sold at" rule. A plan that is not in the list, and `plans` undefined: as today.
- `longerPlanOffer` then returns null by itself. The message keeps "Renew at the desk to keep training without a break." and has no price and no UPI lines.

## D6. A member who buys a plan is back on the list

- logic/selling.ts: `bringBackAfterSale(member, restore): Promise<'not-needed' | 'back' | 'still-archived'>`. Not archived: 'not-needed', and `restore` is not called. Else call `restore(member.id, false)`; an error is logged with `console.warn('[ForgeErr] sale: member stays archived', e)` and gives 'still-archived'. It never throws: the money is saved already.
- The same file: `boughtAfterArchive(member, memberships, today): boolean`, pure: the member is archived and has a membership with `!cancelled`, `endsOn >= today` and `createdAt > member.updatedAt`. Archiving writes `updatedAt` (data/local.ts:392), and a sale does not touch it, so this is true only for a plan that came after the archive. A person archived on purpose while a plan runs (a duplicate, MemberDetail.tsx:478) gives false. Known limit: when somebody changes his details after such a sale, `updatedAt` is newer and the line goes; that is accepted, a wrong "restore him" is worse.
- ui/forms/SellMembershipSheet.tsx `submit`: after `sellMembership` resolves, call it with `setMemberArchived`; then `onSold(result, back)`. Under `HeldMoneyLine`, when `view.member.archived` and `useOffline().offline` is false, a line W8 (14 px, `color.inkSecondary`, test id `sell-brings-back`). With no internet the line does not show: he cannot be restored then (data/cloud.ts:1477, 1281), and W10a says it after the sale.
- ui/screens/MemberDetail.tsx, `onSold` of the sheet (line 857): today's words, then W9 for 'back'. For 'still-archived' only today's words: the lasting line says the rest.
- The lasting line, ui/screens/MemberDetail.tsx, above the first card, under `JoinedNote`: W10a (`role="note"`, the card style of "Check this member", test id `archived-with-plan`). It shows while `boughtAfterArchive` is true (PT packs too; `memberships` of the page, so a plan kept on this device counts). It goes when the member is restored, on this device at once. It has no button of its own: "Restore member" is on the page.
- An online sale that gets no answer (data/cloud.ts:1218-1225 keeps it and throws `STUCK_WORDS`): the form shows today's words, nobody is restored, and the lasting line stands on the page when the form closes. The same with no internet, and for a plan that went online later.
- A sale with nothing received and no answer waits in memory and goes at the next refresh (D3, `mayLand`). When it is saved, the same lasting line shows.
- ui/PlanRequestsCard.tsx, `approve` of a renewal: after `decidePlanRequest`, find the member in `now.members` by `r.rosterId` and call the same helper. When `plan.alreadyDone`, call it only if `boughtAfterArchive(member, now.memberships, today)`.
- The same file, `closeDone` ("Yes, close the request", line 257), only for `r.kind === 'renew'`: after `decidePlanRequest`, the same call with the member from `snapshot.members`, only if `boughtAfterArchive(member, snapshot.memberships, today)`: the plan was sold earlier, so somebody may have archived him on purpose since.
- 'still-archived' in both: the row is gone after `load()`, so W10 stands as one line (`role="status"`, new state `stillArchived`, test id `request-still-archived`) at the top of the card until the next answer. The card stays while this line shows, also with no request left (the early return in line 163 gets this condition).
- Order: the sale first, then the list, so a failed sale never brings somebody back. With no internet the sale is kept on the device, the list change is refused by the panel as today, and W10a says what to do.
- After `STUCK_WORDS` the panel sends the kept sale by itself; a second press is refused while it waits (data/cloud.ts, `unconfirmedFor`). It is not sent again by hand.

## D7. The next day after a call (ui/screens/Enquiries.tsx, data/cloud.ts)

- `EnquiryRow` gets `onContacted?: () => void`. It is given only when the row is open, not a request from the app or the web page (`selfJoinOf(e) === null` and `deskAskOf(e) === null`; "Ask the desk to add me" is a `deskAsk`, logic/deskAsk.ts:29), its bucket is 'overdue' or 'today', and `useOffline().offline` is false. Both links ("Call", "WhatsApp") get `onClick={onContacted}`; their `href` and `target` do not change.
- The screen then opens today's `FollowUpSheet` with a new prop `afterContact`. It draws W11 in place of "Pick a day. One tap saves it.", and the box "Or pick a date" starts empty (line 1016 fills in today's date for a person who is due today, and "Save date" would then change nothing). With an empty box, "Save date" says "Pick a date." as today. Without the prop the sheet is as today.
- Feedback: a tap on "Tomorrow", "In 3 days" or "In a week" saves, closes the box, and the person moves to "Later" at once. Cancel changes nothing.
- data/cloud.ts `updateEnquiry` (line 1577): `sameAnswer` also knows a new day. `const day = patch.status === undefined && typeof patch.followUpOn === 'string' ? patch.followUpOn : null`. `waits`: true for the `enquiry` record with this id when `answer !== null` and its status is `answer`, or when `day !== null` and its `followUpOn` is `day`. `done`: the enquiry with this id and that status, or that day.

| The save gets no answer, then the desk | Result |
| --- | --- |
| taps the same day again | The waiting save goes first and counts as this one: the box closes, no error, one save |
| waits until the page sent it by itself, then taps the same day | The person is under "Later" already; the box closes |
| taps another day | The first day is saved; the box shows "Your last change was saved just now (the internet came back). Check the screen before doing it again."; one more tap saves the other day |
| taps Cancel | The box closes; the first day can still be saved by itself, and the person is then under "Later" |
| has no internet at all | Nothing is saved; the box shows today's words for no internet |

## D8. "Sign out of this device?" (auth/PeopleScreen.tsx, line 535)

The two first cases (unsent, refused) stay. The last case is a new pure function `signOutWords(pin: { hasPin: boolean; lockedUntil: number | null } | null, whatsAppOn: boolean, isOwner: boolean, now: number)` in a new logic/signOutWords.ts. `isOwner` is the value of line 120 and `whatsAppOn` of line 126. With WhatsApp, "Forgot your PIN?" sets a new PIN with no help from an owner, also for a person with no PIN, and it ends a lock (0123_prove_again.sql:98).

| PIN | WhatsApp way on | Way off, staff or trainer | Way off, owner |
| --- | --- | --- | --- |
| Has a PIN, not locked | W12 | W12 | W12 |
| No PIN | W13a | W13 | W13b |
| Not read, or locked now (`lockedUntil > now`) | W14a | W14 | W14b |

A code that an owner makes for himself before he signs out works for 30 minutes only (`CODE_MINUTES`, auth/signin.ts:86). So W13b and W14b do not promise it for later: they name another owner, another device, and the address of MettleUp that this page shows today (line 513).

## D9. Search by number (logic/members.ts)

- New pure `numberHit(stored: string, query: string): boolean`. `d = onlyDigits(query)`; under 3 digits: false. True when the stored digits hold one of these:
  - `d`;
  - `d` without its first 0, only when `d` starts with one 0 and then 6, 7, 8 or 9, and 3 or more digits are left;
  - `d` without its first "00", only when `d` has 12 or more digits;
  - the last 10 digits of `d`, only when `d` has 11 or more digits.
  So "0123" looks for "0123" only: receipt numbers end like this (logic/receipts.ts:84), and "123" would find people who have nothing to do with it. `onlyDigits` also reads Hindi digits, as the number box does.
- Used by `matchesQuery` (line 372), `matchesAppQuery` in ui/screens/Members.tsx (line 601), `matchesEnquiry` in logic/enquiries.ts (line 149), the search of Money, Collections (`ledgerMatchesQuery` in logic/collections.ts, line 260; the Dues page has no search box) and the `hit` in branches/logic.ts (line 291; its first check uses the same digits). Names, email and receipt numbers stay as today.

## Words (copy letter by letter)

| No | English | Hinglish or Hindi |
| --- | --- | --- |
| W1 | New plans from this file: | Is file se naye plans: |
| W2 | {name}: {length} | {name}: {length} |
| W2a | {branch}, {name}: {length} | {branch}, {name}: {length} |
| W2b | Rows with no plan name get the plan “Imported plan”: {length} | Jin rows mein plan ka naam nahi hai, unhe “Imported plan” milega: {length} |
| W2c | {branch}, rows with no plan name get the plan “Imported plan”: {length} | {branch}, jin rows mein plan ka naam nahi hai, unhe “Imported plan” milega: {length} |
| W3 | and {n} more | aur {n} |
| W4 | If a length is wrong, correct the plan name in your file and choose the file again. | Agar length galat hai, to file mein plan ka naam theek karein aur file dobara chunein. |
| W5 | Close this form? What you typed and did not save will be lost. | Form band karein? Jo aapne likha aur save nahi kiya, woh chala jayega. |
| W6 | {hello} {amount} of your fees is due. Please pay at the front desk. | none: this is the English message |
| W7 | none: this is the Hindi message | {hello} आपकी {amount} फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें। |
| W8 | {name} is archived. When you save this plan, they come back to your Members list. | {name} archived hain. Yeh plan save karne par woh aapki Members list mein wapas aa jayenge. |
| W9 | {name} is back in your Members list. | {name} aapki Members list mein wapas hain. |
| W10 | The plan is saved, but {name} is still archived. Open their page and tap “Restore member”. | Plan save ho gaya hai, par {name} abhi bhi archived hain. Unka page kholein aur “Restore member” dabayein. |
| W10a | {name} is archived but has a plan. When the internet is on, tap “Restore member”. | {name} archived hain, par unke paas plan hai. Internet aane par “Restore member” dabayein. |
| W11 | After you contact {name}, pick a day to call again. One tap saves it. If they want to join, or they said no, tap Cancel and use the buttons beside their name. | {name} se baat karne ya message bhejne ke baad, agli call ka din chunein. Ek tap se save ho jata hai. Agar woh join karna chahte hain, ya unhone mana kar diya, to Cancel dabayein aur unke naam ke paas ke buttons use karein. |
| W12 | Your gym stays online. To come back, sign in with your mobile number and your PIN. | Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein. |
| W13 | You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, ask an owner for a new sign-in code. | Aapka PIN abhi nahi hai. Cancel dabayein aur pehle PIN set karein, taaki aap khud wapas aa sakein. PIN ke bina, owner se naya sign-in code maangein. |
| W13a | You have no PIN yet. Tap Cancel and set your PIN first. Without a PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp to come back. | Aapka PIN abhi nahi hai. Cancel dabayein aur pehle PIN set karein. PIN ke bina wapas aane ke liye, sign-in page par “PIN bhool gaye?” dabayein aur WhatsApp se verify karein. |
| W14 | Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, ask an owner for a new sign-in code. | Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein. Agar PIN kaam na kare, ya PIN nahi hai, to owner se naya sign-in code maangein. |
| W14a | Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp. | Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein. Agar PIN kaam na kare, ya PIN nahi hai, to sign-in page par “PIN bhool gaye?” dabayein aur WhatsApp se verify karein. |
| W13b | You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit. | Aapka PIN abhi nahi hai. Cancel dabayein aur pehle PIN set karein, taaki aap khud wapas aa sakein. PIN ke bina, aapko doosre owner se, ya kisi aur device se jahan aap sign in hain, sign-in code chahiye. Dikkat ho to MettleUp ko contact@mettleup.fit par email karein. |
| W14b | Your gym stays online. To come back, sign in with your mobile number and your PIN. If your PIN does not work, or you have no PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit. | Aapka gym online rehta hai. Wapas aane ke liye, apne mobile number aur PIN se sign in karein. Agar PIN kaam na kare, ya PIN nahi hai, to aapko doosre owner se, ya kisi aur device se jahan aap sign in hain, sign-in code chahiye. Dikkat ho to MettleUp ko contact@mettleup.fit par email karein. |
| W15 | {name} is saved. The plan is not. Close this form? | {name} save ho gaye. Plan save nahi hua. Form band karein? |
| W16 | We could not read the length of the new plans. After the import, open the Plans page and correct any length that is wrong. | Naye plans ki length nahi padhi ja saki. Import ke baad Plans page kholein aur jo length galat ho, use theek karein. |
| W17 | Close form | Form band karein |
| W18 | Keep typing | Likhna jaari rakhein |
| W19 | The last save may still go through. Close this form, then look at the page before you do it again. | Pichhla save ab bhi ho sakta hai. Yeh form band karein, phir dobara karne se pehle page dekhein. |

All lines except W6 and W7 go through `t()` with a line in lang/hinglish.ts (W2 and W2a have no words of their own). The Hinglish lines quote a button by the name it has in Hinglish: "Forgot your PIN?" is "PIN bhool gaye?" (lang/hinglish.ts:149); "Restore member" has no Hinglish name. Lengths use the lines that `durationLabel` has today. The builder runs the member-words skill once over the table; a changed word goes back to this table first.

What's new (ADMIN_NEWS_PENDING, id `pending-desk-day-fixes`; it moves up at the deploy):
- "An Excel import now shows each new plan with its length before you add the list."
- "If you typed something in a member, payment or enquiry form, the panel asks before it closes the form."
- "An archived member who buys a plan is back in your Members list."
- "After you tap Call or WhatsApp on an enquiry, pick the next day to call."

Help (deploy/panel/helpArticles.js): in `import-members-from-excel`, after step 4: "This step also shows each new plan with its length. ". In `enquiries`: "After you tap Call or WhatsApp on a person who is due today, pick the next day to call. ". Follow the size limit test of the help texts.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| lengthFromPlanName | Excel import, payments list, AI-read file | names that were right stay right | importTerms, importFixtures, auditC7Import tests |
| Sheet in ui/kit.tsx (new optional `ask`) | every pop-up of the panel | a pop-up without a form closes at once | sheet test; settings, bell-inbox-uat specs |
| previewImportMoney, TermsLine | import page, owner and staff | the front desk sees no plans to add | importPreview test; import, importcheck specs |
| useSale, MemberFormSheet | Add member, enquiry, request, renewal | a saved form closes without a question | r978-uat, money, r1189-desk-side specs |
| CollectPaymentSheet | member's page, Dues page | collecting a payment | money.spec, desk-money-true.spec |
| renewOffer, whatsapp | WhatsApp sheet, send queue on Members, Today | a plan on sale keeps its price and link | launchFixes, whatsapp tests |
| setMemberArchived after a sale | Members, counts, entry machine, app access | a normal renewal | local, planRequests, request-done-by-hand tests |
| Enquiry row | Today's count, bell | requests keep Approve and Decline | desk.spec, r1189-desk-side.spec |
| updateEnquiry and the end of pushOnce (data/cloud.ts) | every change of an enquiry; every save with no answer | requests keep Approve and Decline; a save that fails | cloud, deskAsk, enquiries tests; r1189-desk-side.spec |
| sign-out words | unsent payments | sign out with unsent payments is blocked | offline3.spec, offline-money-said.spec |
| numberHit | the search on Members, Visits, Workout plans, Collections, All branches and Enquiries | name, email and the last digits | members, enquiries, collections, branches tests |

The impact scan script was not run (order of this job). The builder runs it at task 1.0.

## Source of truth and refresh

Plans, members, enquiries: the gym's records in the panel's store. Each save updates this device at once; other devices read it at their usual refresh. No new request to the server except the one member change of D6. Android and iPhone: no difference; the panel is a web page.

## User states

| State | What happens |
| --- | --- |
| Online owner; online staff | As above; staff cannot import plans |
| Trainer | Only D8 |
| No internet | D1, D3, D4, D5, D8, D9 work. D6: no W8 before the sale; the plan is saved on the device; then W10a. D7: the box does not open, because a new date needs internet |
| Server gives no answer: money received (a sale with a payment, or a payment) | Kept on the device and sent by itself, today's words; no second press is needed; the form closes with no question, also after a second press |
| Server gives no answer: anything else (a sale with nothing received, a new or changed member, an enquiry) | It waits in memory and goes at the next refresh. The form stays with its error, as today. Closing asks W19, because "will be lost" would be untrue. If the page is closed first, it is not saved |
| Server refuses the save | Final, nothing waits; the form stays with the reason; closing asks W5 when something is typed |
| Demo gym, browser-only gym | The same; D8 is only for an online gym |
| New member, returning member, archived, pass member, PT pack | D6 for every sale to an archived person, PT packs too |
| Two desks at once | D6 and D7: the newest save wins, as today |
| Second branch | D9 in All branches; the sale is in the open branch only |
