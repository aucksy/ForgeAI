# Design, part A: desk-small-2 (R-1207), lines 2, 4, 5, 6, 7 and 35

Goes with design.md (lines 1, 3, 12). Same rules: paths are under apps/dashboard/src/crm unless another folder is named; find the function by name; new words go through `t()` (in the assistant through `line()`) and get the Hinglish line of the table "Words A" in lang/hinglish.ts. Code read: D:/Apps/ForgeAI/wt-admin-mail, commit 2a40259d4 plus the open edits of the coordinator.

## D2. The assistant: one payment button for each plan (line 2)

**True in the code.** answer.ts `whoOwes` and `memberLookup` build ONE button with the sum of all plans that are due now. plan.ts `planAction` (case `record_payment`) puts the whole sum on the oldest unpaid plan, and `checkDraft` then refuses it. A second fault stands beside it: the sum is rounded to whole rupees (`Math.round`), so ₹1,000.50 is asked as 1001 and refused too.

**How the plan is known.** The AI gets no new field: the tool `record_payment` in deploy/panel/assistCatalogue.js stays as it is, so no new AI check and no cost. The panel itself reads the end of the request text that its own button made. Why: free, exact, and it works with an AI answer of an older server.

**Two payments in one request** (review, 25 Dec 2026): the request text is not used then (`cardsFor`), so a plan named for one member never steers the money of the other. Each goes on the oldest unpaid plan, as before.

**New in logic/collections.ts, beside `duesByMember`, PURE, exported:** `owedFor(m: Pick<Membership, 'planName' | 'startsOn'>): string` gives `` `for ${m.planName} from ${formatDay(m.startsOn)}` `` (formatDay of logic/dates.ts). English always: it is in the request, not on a button.

**answer.ts**
1. New function `paymentAsks(name: string, terms: readonly DueRow[]): FollowUp[]` (DueRow of logic/collections.ts):
   - 0 terms: `[]`.
   - 1 term: `{ label: line('Record a payment'), request: `${name} paid ${rupees}` }`, the same words as today.
   - 2 or more: one button for each term, in the order of the list (oldest first). Request: `` `${name} paid ${rupees} of what they owe ${owedFor(t.membership)}` ``. Label: A1; when another term in `terms` has the same `planName`, A2 with `day: formatDay(startsOn)`.
   - `rupees` = `String(paiseToRupees(t.unpaidP))` (logic/money.ts): 2000 stays "2000", 100050 paise is "1000.5". No rounding.
   - Why "of what they owe": the AI knows this tool as "Record money a member paid against what they owe"; "paid 1000 for Gold" can be read as a renewal.
2. `whoOwes`: the last argument of `card(...)` is `paymentAsks(v.member.fullName, mine.terms)`.
3. `memberLookup`: in place of `askP` and its `if`: the terms that are due now, `owedListOn(s.members, s.memberships, s.payments, today).find((r) => r.member.id === v.member.id)?.terms`; when there are none, the booked ones, `duesByMember(duesLedger(s.members, s.memberships, s.payments, today)).find(...)?.terms ?? []`. `followUps.push(...paymentAsks(name, terms))`, between "Renew" and "Open their page". The R-1186 comment stays.

answer.ts and plan.ts both import `owedFor` from logic/collections.ts (plan.ts imports answer.ts already, so it must not stand in plan.ts).

**plan.ts**
1. `planAction(action, d, requestId, chosenId?, said = '')`.
2. Case `record_payment`, in place of `due?.terms[0]`:
   ```ts
   const unpaid = due?.terms ?? [];
   // The panel's own button names one plan at the end of its request.
   const asked = termsOf(m.view.member.id, s.memberships).filter((x) => said.endsWith(owedFor(x)));
   const open = unpaid.filter((r) => asked.some((x) => x.id === r.membership.id));
   const named = open.find((r) => r.unpaidP === amountP) ?? open[0] ?? (asked.length === 0 ? planInWords(said, unpaid) : null);
   const membershipId = named?.membership.id ?? (unpaid.length > 0 ? asked[0]?.id ?? unpaid[0].membership.id : null);
   ```
   So: the plan of the button when it is still unpaid; that same plan when it has been paid in the meantime (then the card says A3 and cannot save: Gold's money never goes to Silver); no plan named: the oldest unpaid plan, as today; nothing owed: null, today's words.
   `planInWords(said: string, unpaid: readonly DueRow[]): DueRow | null`, new in plan.ts, PURE, exported: the unpaid plan that the owner named in his own words ("Dev paid 800 for Silver").
   - `plain(s)`: lower case; each run of characters that are no letter, mark or digit (`/[^\p{L}\p{M}\p{N}]+/gu`) becomes one space; one space before and after it.
   - `hits` = the rows whose `plain(membership.planName)` holds more than spaces and stands in `plain(said)`. Capital letters do not matter.
   - A hit goes out when its plain name stands inside the longer plain name of another hit ("Gold" inside "Gold Plus").
   - Exactly one hit: that row. None, or two and more (two terms of one plan too): null, so the oldest unpaid plan, as today.
3. `checkDraft`, case `record_payment`, `if (!term)`: A3 in place of 'Pick the plan this money is for.' The card has no plan picker, so the old words were a dead end.

**conversation.ts**
1. `cardsFor(actions, d, newId, said = '')` and `cardsOf(..., said)`; `planAction(action, d, requestId, null, said)`.
2. The draft card of `CardModel` gets `said?: string`, set in `cardsOf`. `chooseOnCard` gives `card.said` to `planAction` as the fifth argument, so the plan stays after "Which Rahul?".

**ui/useConversation.ts**, `ask`: `cardsFor(r.actions, data, newId, request)`. `show` does not change.

| State | What happens |
| --- | --- |
| Owner, a member owes on one plan | One button "Record a payment", as today |
| Owner, a member owes 1,000 on Gold and 800 on Silver | Two buttons, A1 for each. Each opens a card with its own amount and "For: Gold" / "For: Silver", and it can be saved |
| Two terms of the same plan (Monthly of October and of November) | Two buttons, A2 with the first day |
| He saved the money for Gold and taps the Gold button again | The card says A3; "Save payment" is off |
| A plan is due now and one is booked | Only the plan that is due now has a button (R-1186) |
| Only a booked plan | One button "Record a payment" with that plan's amount, as today |
| He types "Dev paid 800" himself | The oldest unpaid plan, as today. The card shows "For" before he saves |
| He types "dev paid 800 for silver" himself, and Dev owes on Gold and on Silver | The card says "For: Silver" |
| He types the names of two unpaid plans, or of a plan that has two unpaid terms | The oldest unpaid plan, as today |
| The AI answers the text of a button with a renewal card | The panel shows that card as it is, changes nothing in secret, and saves nothing before he taps its button. Task 2.7 looks at this with the real AI |
| An archived member who owes | As today: the assistant finds no archived member by name (assistant/match.ts `matchMember`), so there is no payment button for him. "Fees due" names him, and a tap on his line opens his page, where the payment is taken |
| Front desk, trainer, demo gym, gym in one browser | No assistant there at all (`useMaySee`: owner, online gym). Nothing changes |
| No internet | The question is not sent; the words of today stand in the chat |
| Phone 360, computer | The buttons stand two in a row and their words wrap, as each pair of buttons on these cards |
| Hinglish | A1 to A3 in Hinglish; the request bubble stays English, as for each button today |

Not changed: ui/Cards.tsx (its row "For" shows the plan already), the list "Fees due" with no name, the credits.

## D4. Import: an archived member with a running plan comes back (line 4)

**True in the code.** logic/importSave.ts `saveImport` hands each row's plan to `importTerms` (data/local.ts), archived member or not. Nothing sets `archived` back. So the money and the plan are in the gym and the person is not on the Members list.

**The rule.** An archived member comes back when this file gave him a NEW plan whose last day is today or later AND whose first day is the day he was archived, or later. A new running plan that started before that day does not bring him back: somebody may have archived him on purpose (a duplicate) while that plan ran. He is then named on "Import finished" as still archived, with the way to restore him.
- "New" is known by the store only: `importTerms` skips a plan that is there already, so the same file once more changes nothing.
- The day he was archived is the India day of `updatedAt` (archiving writes it) of the member as the file was checked against (`row.existing`). It is NOT read in `importTerms`: "Fill in their blank details" runs before the plans and writes `updatedAt` again. A later edit of an archived member moves the day too. Then the answer is only the line "still archived", never a wrong return.

**data/adapter.ts**, `ImportTermsResult`: new `cameWithPlan?: { id: string; fullName: string; startsOn: DateISO }[]`: "Archived members who got a new plan that ends today or later; `startsOn` = the first day of the latest of these plans. Left out when there is nobody."

**data/local.ts** `importTerms`: after `db.memberships.push(membership)`: when `member.archived && term.endsOn >= today`: add `{ id: member.id, fullName: member.fullName, startsOn: term.startsOn }`; when his id is in the list already, only its `startsOn` becomes the later one of the two (`maxDate`). The part that only adds a payment to a plan that is there does not do this.

**data/cloud.ts** `importTerms`: the parts are put together: the lists of all parts together, each id once, with the later `startsOn`; left out when no part has one.

**logic/importMembers.ts**, new, PURE, exported: `planBringsBack(member: Pick<Member, 'archived' | 'updatedAt'>, startsOn: DateISO): boolean` = `const day = dateISOFromEpoch(member.updatedAt); return member.archived && day !== '' && startsOn >= day;` (logic/dates.ts).

**logic/importSave.ts**
1. `ImportSaver` gets `setMemberArchived(id: string, archived: boolean): Promise<Member>`.
2. `BranchSaveResult` gets `back?: { id: string; fullName: string }[]` and `stillArchived?: { id: string; fullName: string }[]` (left out when empty).
3. In `saveImport`, right after `result.terms = await saver.importTerms(...)`, outside its `try`, for the people of `result.terms?.cameWithPlan ?? []`:
   - `known` = the `existing` of the row of `list` with that member id. When there is none, or `!planBringsBack(known, startsOn)`: straight to `stillArchived`, never a try. (`known` is not archived when another desk archived him after the file was read: on purpose, so he stays archived.)
   - The others, one round: `await bringBackAfterSale({ id, archived: true }, (x, a) => saver.setMemberArchived(x, a))` (logic/selling.ts, as Sell and the requests do; it never throws). 'back': to `back`. 'still-archived': he waits. After 3 failures in a row (`FILL_FAILS_IN_A_ROW`) the rest of the round wait without a try.
   - Then one more round, the same way, for those who wait: a failed save may have gone through late, and it also stops the save after it (`LATE_SAVE_WORDS`). To restore a person who is back already changes nothing. Who still waits after it goes to `stillArchived`.
4. `mergeSaveResults`: `back` and `stillArchived` of the retry are added to those of the first answer, each id once; who is in `back` is not in `stillArchived`.

Why not inside `importTerms` itself: when the server refuses the member row, the whole part with the plans and the money would be refused too.

**logic/importMembers.ts** `rowVerdict(row: ImportRow, planToday: DateISO | null = null)`: for an archived `existing`, with `planToday !== null && row.term && row.term.endsOn >= planToday && planBringsBack(row.existing, row.term.startsOn)`: A4. Else as today.

**ui/screens/ImportMembers.tsx**
1. `saverFor`: the object of the open branch gets `setMemberArchived` from `useCrm()`. The other branches have it already (`dataFor`).
2. `RowCard`: `const { today } = useCrm(); const role = useRole();` and `rowVerdict(row, role === 'owner' ? today : null)`. A staff import brings no plan, so it promises nothing.
3. `DoneCard`, after the line of the plans ("... with their dates"): one line for each branch that has a `back`: one name A5, more A6. `stillArchived`: one `ErrorBanner` for each branch that has some, with one line for each name, the words of Sell: "The plan is saved, but {name} is still archived. Open their page and tap “Restore member”." `names`: the first 10 joined with ", ", and after them ", " + `t('and {n} more', { n })` when there are more; the banner in the same way: 10 lines and then that text. With more than one branch (`multi`) each A5, A6 and each banner starts with `${named(b.gymId)}: `, as the lines of the branches above do.

| State | What happens |
| --- | --- |
| Owner, archived member, new plan till today or later that starts on the day he was archived or later | The plan is saved, he is on the Members list, A5 or A6 stands on "Import finished" |
| Owner, archived member, plan that ended before today | The plan is saved, he stays archived, as today |
| Owner, a plan that starts next month | He comes back (its last day is after today) |
| Owner, archived member, a new plan that runs and started before the day he was archived (he was archived on purpose, after the front desk had imported the same file, or by hand) | The plan is saved, he stays archived; the row before the import says "archived" only; "Import finished" says that he is still archived and names "Restore member" |
| "Fill in their blank details" is on | The same answers: the day he was archived is read from before the import |
| A save got no answer, or only sent an earlier one | The second round brings him back; nothing is said about it |
| A panel tab that was open before this version | As before: the plan is saved, he stays archived. His page then offers "Restore member" (`boughtAfterArchive`) |
| The same file once more; he was archived again in between | "already here, not added again"; he stays archived |
| Front desk or trainer imports | No plan is saved from a file (the rule of today); nobody comes back; the row says "archived" only |
| A gym with branches | The same in each branch, with that branch's store; each line starts with the name of the branch |
| No internet after the plans were saved | `stillArchived`: the banner says what to tap |
| `importTerms` fails | Nobody comes back; today's words about "Undo this import" |
| "Undo this import" | The plan and the receipt go, as today; he stays on the Members list with no plan, as after a cancelled sale. The Done card named him, so he can be archived again |
| Demo gym, gym in one browser | The same (data/local.ts) |
| Hinglish | A5, A6 and the banner in Hinglish. A4 is English, as every line of `rowVerdict` (that function has no Hinglish) |

The member's side: the same as after "Restore member", which Sell does by itself since 24 Dec 2026. This line sends no message of its own.

## D5. WhatsApp welcome: the day of the plan that is named (line 5)

**True in the code.** logic/whatsapp.ts, case 'welcome': the name is `v.current.planName`, the day is `v.coversUntil`. `coverageEndsOn` (logic/membership.ts) follows the chain of plans, so with a next plan booked the day is the last day of the NEXT plan.

**The same fault in 'ending'.** This message is offered when the whole chain ends within 15 days. A plan that ends on 17 Oct with a 10-day plan behind it says "your Monthly plan ends on 27 Oct". The day is right (then he must renew), the name is wrong. `MemberView` does not hold the name of the last plan, so the name goes and the day stays.

**logic/whatsapp.ts**, `englishLines` and `hindiLines`:
1. 'welcome': `const until = v.coversUntil && v.current ? v.current.endsOn : null;` and `runs` is built from `until`, not from `v.coversUntil`. The gate `v.coversUntil` stays: a plan that has ended or has not started still gives no day.
2. 'ending': when `v.current?.endsOn !== v.coversUntil`, the plan word is the one for "no name": English `membership` ("your membership plan ends on 27 Oct 2026"), Hindi `आपका प्लान`.
3. 'away' does not change: "Your plan runs till ..." names no plan, so the last day of the chain is true.

No new words, so no Hinglish line: a message is English, Hindi or both.

| State | What the member reads |
| --- | --- |
| Gold ends 31 Jan, Silver booked to 30 Apr | "Your Gold plan runs till 31 Jan 2027." (today: 30 Apr 2027) |
| One plan | As today |
| No plan today, or the plan has ended | No sentence about a plan, as today |
| Owner, front desk, trainer; phone and computer; demo gym | The same text for each of them (ui/WhatsAppSheet.tsx, ui/SendQueueSheet.tsx and shop/MessagesSection.tsx all use `buildMessage`) |
| No internet | The text is made on the device, as today |
| Panel in Hinglish | The panel's own words do not change; the message keeps the language that was picked |

## D6. UPI note: name and plan, no guessed receipt number (line 6)

**True in the code.** ui/forms/CollectPaymentSheet.tsx and ui/forms/SellMembershipSheet.tsx (`SalePaymentFields`) give `CollectOnline` the note `upiReceiptNote(nextReceiptNo(...))`: the number the NEXT receipt would get. Another desk can take it first, and a desk with no internet uses its own numbers (D1-0001). Nothing in the panel and no help article searches by this note; the owner reads it in his UPI app or bank list, where a name and a plan help and a wrong number harms.

**New in pay/payWords.ts, PURE, in place of `upiReceiptNote`:** `upiPlanNote(memberName: string | null | undefined, planName: string | null | undefined): string`
1. `clean(s)`: each character that is not A to Z, a to z, 0 to 9, space, dot or hyphen becomes a space; spaces squeezed to one; trimmed. (logic/upiPay.ts `plain` drops the others anyway, "/" too.)
2. `first = clean(greetingName(memberName))`, at most 20 letters; `plan = clean(planName ?? '')`, at most 28 letters; each trimmed again. `greetingName` is in logic/whatsapp.ts ("Mr", "Dr" are left out).
3. The parts that hold a letter or a digit, joined with ", ". So at most 50, the limit of `upiPayLink`. Name in Hindi letters: only the plan. Neither: '', and the link has no note.

**Use:** CollectPaymentSheet: `upiPlanNote(view.member.fullName, selected.membership.planName)`. SellMembershipSheet: `upiPlanNote(memberName, plan?.name)`. In both files the import of `nextReceiptNo` goes, and each other name that is then unused. pay/CollectOnline.tsx, the text at the top, point 1: "the amount, the member's first name and the plan in the note". logic/upiPay.ts, the text over `upiBalanceNote`: "(payWords.ts upiReceiptNote names the NEXT receipt)" becomes "(payWords.ts upiPlanNote names the member and the plan)".

| State | The note |
| --- | --- |
| Rahul Sharma, Gold | "Rahul, Gold" |
| Dr. Asha Verma, "3 Months / PT" | "Asha, 3 Months PT" |
| राहुल शर्मा, Gold | "Gold" |
| Sell with no plan picked yet | "Rahul" |
| Owner, front desk, trainer; phone, computer; no internet; demo gym | The same; the QR is made on the device |
| Hinglish | The same: it is a name and a plan, not a sentence |

The note also goes with a payment request (`makeRequest`); its other fields already hold the name and the plan. Not changed: the note of a paid receipt's own page ("Balance of ..."), of a shop order ("Order 12"), of fees messages ("Rahul fees"), of the join page.

## D7. The alert sound after a reload (line 7)

**True in the code.** ui/NeedsYou.tsx `chime()` makes a new AudioContext each time. After a reload a browser gives it in the state "suspended" until somebody taps or types. The notes are set, nothing is heard, and after 800 ms it is closed. Nobody is told.

**New file ui/alertSound.ts** (no React). `createAlertSound(o: { make: () => AudioContext | null; target: EventTarget; waitMs?: number })` gives `{ chime, blocked, subscribe }`, and the file exports one made for the page: `alertSound` (`make` = the AudioContext / webkitAudioContext lines of today's `chime`, null without a window; `target` = window).
1. One context, made at the first tap or key on the page, or at the first `chime()` when that comes earlier; kept, never closed. Why at a tap: Safari lets a sound play only from a context that was made or woken inside a tap. Why kept and not put to sleep after each sound: Safari may ask for a new tap each time. When it is `closed`, a new one is made.
2. `arm(): () => void`: puts the listeners for `pointerdown`, `pointerup` and `keydown` on `target` (capture, passive), one set, never two. Each event makes the context when there is none and calls `ctx.resume?.()`. When the state is then not 'suspended' and not 'interrupted', the listeners go and "blocked" ends. Why both pointer events: a mouse counts at the press, a finger only when it is lifted. No sound is played at the tap. The answer takes the listeners away.
3. `chime()`: `ctx.state` is 'suspended' or 'interrupted': call `ctx.resume?.()` and wait for it, at most `waitMs` (300); a failed `resume` is not an error. Still one of the two: the state is "blocked", no note is set (else all missed sounds play at once later), and the listeners of point 2 are there again. In every other case: the two notes of today, and "blocked" ends. An error: `console.warn('[needs] sound not played', e)`, as today.
4. `blocked()` and `subscribe(fn)` for `useSyncExternalStore`.

**ui/NeedsYou.tsx:** the function `chime` becomes `function chime(): void { void alertSound.chime(); }`; the calls stay as they are (test/crm/notice.test.ts reads `chime(); void showNotice(...)`). In `NeedsYouProvider`: `useEffect(() => (key ? alertSound.arm() : undefined), [key]);`, so the listeners are there from the load of the page for everybody who is signed in to an online gym. In `NeedsYouCard`: `const soundBlocked = useSyncExternalStore(alertSound.subscribe, alertSound.blocked, () => false)`, above the first `return null`. When true, the line A7 (`style={{ ...small, marginTop: space.sm }}`, `data-testid="needs-sound-blocked"`, `role="status"`) stands right after the list of lines, above the blocks about alerts. A7 is written there as `t('Tap anywhere on this page to turn the alert sound on.')`, not in `NEEDS_WORDS`: the words of that list are drawn without `t()`, so they stay English in Hinglish.

| State | What happens |
| --- | --- |
| Desk computer, page loaded again, nobody touched it, a request comes | The pop-up shows with no sound; the card on Today has the request and A7 |
| Somebody taps or types anywhere | A7 goes; the next request rings |
| The page was tapped or a key was pressed before the first request, on each browser (Safari on a Mac, an iPhone or an iPad too) | It rings one time; A7 never shows |
| The browser puts the sound to sleep later (a phone call on an iPhone) | The next request tries to wake it; when that fails, A7 shows until the next tap |
| Alerts turned off on this device, or not allowed in the browser | No chime is tried, so no A7 |
| The only news is an alert that is not in the card | The card does not open for A7 alone |
| Owner, front desk, trainer | The same, for the alerts that each one gets |
| Phone 360 | The same; the line wraps |
| No internet | Nothing new comes, so nothing rings, as today |
| Demo gym, gym in one browser | No alerts and no card, as today |
| Hinglish | A7 in Hinglish |

HQ has the same fault (row 107 hq-app-a-02, apps/hq/public/app.js). It is another app and another deploy: not in this batch, it keeps its own row.

## D35. Receipt on WhatsApp while its number is not sure (line 35)

**True in the code.** `desk.unconfirmedIds` holds a payment whose save got no answer; its number can still change. ui/screens/Receipt.tsx blocks Print, not Send. ui/useReceiptLink.ts takes such a payment as "waiting" and gives the state 'text', so the button sends the plain message with "Receipt no. ...", and the line under it even says "tap the button now".

**ui/ReceiptSend.tsx** (one place for the Receipt page and both places in ui/JoinedNote.tsx): `const { desk } = useCrm(); const unconfirmed = desk?.unconfirmedIds.includes(paymentId) ?? false;` and, after the hooks, `if (!phone || unconfirmed) return null;`. When the save is confirmed, the button comes by itself, because `desk` changes.

Only this list counts. A receipt that was kept on this device with no internet has this desk's own number (D1-0001), which does not change: it can be sent and printed, as today.

**ui/screens/Receipt.tsx:** the note is A8 through `t()`. Print stays off as today. The text over the check says "print or send".

| State | What happens |
| --- | --- |
| The save got no answer; the receipt is opened | A8, no "Send on WhatsApp", Print is off |
| A panel tab that was open before this version | "Send on WhatsApp" still shows there until the page is loaded again |
| The save is confirmed, the page is still open | A8 goes, Send and Print work, with the sure number |
| No internet and not confirmed | A8; under the buttons also today's line that "Send on WhatsApp" comes back when connected |
| A receipt kept offline with this desk's number | As today |
| The card "... is a member" after a sale (JoinedNote) | As today: a save with no answer does not open this card. Were it ever to happen, there is no send button; "Open the receipt" gives the page with A8 |
| Owner, front desk, trainer; phone, computer | The same |
| Hinglish | A8 in Hinglish (today this note is English only) |
| Demo gym, gym in one browser | `desk` has nothing unconfirmed: as today |

## Words A

| No | English | Hinglish |
| --- | --- | --- |
| A1 | Record a payment for {plan} | {plan} ka payment likhein |
| A2 | Record a payment for {plan} from {day} | {plan} ({day} se) ka payment likhein |
| A3 | Nothing is owed for this plan now. Open the member’s page to see what they still owe. | Is plan ke liye ab kuch baaki nahi hai. Aur kya baaki hai, woh member ke page par dekhein. |
| A4 | Already a member ({who}, archived). Back on your Members list if this plan is new | (English only, as the whole function `rowVerdict`) |
| A5 | {name} was archived and is back on your Members list, because this file has a new plan for them. | {name} archived the. Is file mein unka naya plan hai, isliye woh aapki Members list mein wapas aa gaye hain. |
| A6 | {n} archived members are back on your Members list, because this file has new plans for them: {names}. | {n} archived members aapki Members list mein wapas aa gaye hain, kyunki is file mein unke naye plan hain: {names}. |
| A7 | Tap anywhere on this page to turn the alert sound on. | Alert ki awaaz chalu karne ke liye is page par kahin bhi tap karein. |
| A8 | Not confirmed yet: the internet dropped while this was saved. The receipt number can still change. Print or send the receipt after this line goes away. | Yeh abhi confirm nahi hua hai: save karte waqt internet chala gaya tha. Receipt number abhi badal sakta hai. Jab yeh line hat jaye, tab receipt print karein ya bhejein. |

A3 takes the place of 'Pick the plan this money is for.'; that key goes out of lang/hinglish.ts too (a test refuses a key that the app does not use). Lines 5 and 6 have no words of the panel.

## Impact map A

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `planAction`, `cardsFor`, `chooseOnCard` | Each draft of the assistant | still works: a typed "paid 500 in cash" goes on the oldest unpaid plan | test/crm/assistant planExecute, answer; e2e offline-money-said |
| `rowVerdict` | The list of rows before each import | still works: the other rows read as before | test/crm/importMembers |
| `importTerms`, `saveImport`, `mergeSaveResults` | Import of each branch, "Try again", Undo | still works: the same file twice adds nothing | test/crm importTerms, importBranches, undoImport; e2e import |
| `bringBackAfterSale` | Sell, requests | Not changed, only used | test/crm/deskDayFixes; e2e desk-day-fixes |
| `buildMessage` | WhatsApp sheet, send queue, Messages | still works: one plan reads as before | test/crm/whatsapp, launchFixes |
| `CollectOnline` note | QR, payment link, request to the app | still works: the QR has the UPI ID, the payee and the exact amount | test/crm/pay |
| `chime` | New requests, alerts, "Turn on" | still works: one new request rings once | test/crm/notice; e2e desk-side-parts |
| `ReceiptSend` | Receipt page, JoinedNote | still works: a sure receipt is sent with its link | test/crm/f484ReceiptLink; e2e f484-receipt-link |
