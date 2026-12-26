# Design: form-asks-first

All paths are under apps/dashboard/src/crm/ unless another folder is named. D1 and D2 are D3 and D5 of desk-day-fixes, word for word; line numbers there are of commit 5c7934d48, so search the named function. D3 is new.

## D1. The question before a form closes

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

## D2. The price of a switched-off plan (logic/renewOffer.ts)

- `renewPlanOf`: returns the plan only when `p.active`.
- `renewAmountP`: when the plan is in the gym's list and is not active, return null, before the "price it was sold at" rule. A plan that is not in the list, and `plans` undefined: as today.
- `longerPlanOffer` then returns null by itself. The message keeps "Renew at the desk to keep training without a break." and has no price and no UPI lines.

## D3. Found while building (26 Dec 2026)

- A new member under 18 has a box for the parent or guardian. Its text is a state of its own, so `first` and `typed` of MemberFormSheet hold it too.
- "Send to their app" and "Make a payment link" in Collect payment send the typed amount out. Nothing is lost then, so `CollectOnline` gets `onAsked`, and that amount no longer counts as typed.
- A stopped import never waits in memory (R-1261), so its error is not marked `mayLand`.
- `Sheet` leaves everything under `inert` out of the Tab order.

## Words

| No | English | Hinglish |
| --- | --- | --- |
| W5 | Close this form? What you typed and did not save will be lost. | Form band karein? Jo aapne likha aur save nahi kiya, woh chala jayega. |
| W15 | {name} is saved. The plan is not. Close this form? | {name} save ho gaye. Plan save nahi hua. Form band karein? |
| W17 | Close form | Form band karein |
| W18 | Keep typing | Likhna jaari rakhein |
| W19 | The last save may still go through. Close this form, then look at the page before you do it again. | Pichhla save ab bhi ho sakta hai. Yeh form band karein, phir dobara karne se pehle page dekhein. |

What's new (ADMIN_NEWS_PENDING, id `pending-form-asks`): "If you typed something in a member, payment or enquiry form, the panel asks before it closes the form."

## User states

| State | What happens |
| --- | --- |
| Nothing typed | The form closes at once |
| Words typed | The question; "Keep typing" gives the same step, the same words and the keyboard back |
| A save with money got no answer | It is kept on the device; the form closes with no question |
| Any other save got no answer | The question says that the save may still go through |
| The server refused the save | The question about lost words, when words are typed |
| The member is saved, the plan is not | The question names the member |
| No internet | The same; nothing here asks the server |
| Trainer | Has none of these forms |

Android and iPhone: no difference; the panel is a web page. Source of truth and refresh: no change.
