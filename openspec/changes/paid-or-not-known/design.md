# Design (round 3, 28 Dec 2026)

Round 3 stands alone: it does not need pay-to-join-safe slice 2 (that one needs a database step and changes the join page; it comes before JOIN_PAY). When slice 2 comes, it takes "Approve" away from "says they paid"; nothing here must change for that. Paths: apps/dashboard/src/crm/ unless named.

## D1 When is it "not known"
`joinMoneyKnown({ held, off, read, lastFailed })` in logic/joinPay.ts, pure:
- `held`: the last real answer of /api/switches said that `joinPay` is not true. New export `useJoinPayHeld()` in gympage/pagesOpen.ts. The last real answer is kept on the device (localStorage `mettleup:join-pay-live`), so a load without an answer keeps the truth of before. A device that never had an answer = held: people cannot pay when they join until the switch says so. The screens hear it also when the first real answer changes no switch.
- `off`: the desk state is known and off (`payStateKnown(state) && !state.on`), or the gym has no key.
- D1 of Cloudflare gives a fault (NOT_READY) while join payments are live: that is a failed reading, not "off".
- Result: 'known' when held or off; else 'known' when `read && !lastFailed`; 'checking' when nothing was answered yet; else 'unknown'.
While held (all gyms today): never W0, W1 or a sheet, and no new question to our server at a tap. Today uses the list as it was read before, exactly as now; Enquiries opens the form at once, exactly as now.

## D2 The line
| State | Today | Enquiries |
| --- | --- | --- |
| checking | W0 | W0 |
| known | as now | as now |
| unknown, this person not known as paid | W1 | W1 |
| unknown, this person was read as paid | stays "paid online" | the same |
| the row has `unsure: true` (D6) | W1 | W1 |
A free trial and a row with `join.paid` never show W0 or W1. Colours: `color.inkSecondary` for W0, `color.warning` for W1.
`lastFailed` is new and separate: `payOk` stays as it is, because it also brings "Call later" people back to Today.

## D3 The tap: "Make member" (Today), "Add as member" and "Decline" (Enquiries), only for a row with `selfJoin`, no trial, no `join.paid`
1. No key, off: go on at once. Held: no reading; the list from before gives the step (paid = step 3, open = step 5; a closing that fails says the line that exists; all other = go on).
2. Button says "Checking…". Read /api/pay/joins now (since R-1381 it also gives paid payments older than 45 days).
3. Paid (real money): Today: no form; the row shows "Approve" with the line that exists "{name} has just paid online. Tap Approve instead." Enquiries: sheet S2.
4. Says they paid (plain UPI): Today: no form, the row shows "Approve" (it asks about the bank, as now) and W9 stands above. Enquiries: sheet S3.
5. Still open at the company: close it first (`openJoinPays` of the fresh list, `cancelRequest`, `paidWhileClosing`). Closing fails, or its answer has `asked: false`: sheet S1. Paid while closing: step 3.
6. Paid in test mode, expired, failed, nothing: go on. Today: a payment in test mode shows "Approve" as now.
7. Read failed, `unsure`, or no answer in 6 seconds: sheet S1. A late answer of the same tap that says "paid" moves the open sheet to step 3; every other late answer, and each answer of an older tap, changes nothing (a counter for each tap).
8. "Make member" in the sheet: after the save the payments are read once more, and a payment that is still open is closed (`closeAfterAll`), so nobody pays online after paying at the desk.
"Decline" in Enquiries: as Today does it now: read the list; it fails: the line that Today has ("Could not check their online payment. Check your internet and try again.") stands under the row's buttons and nothing opens. Else the box opens, with the tick "give the money back" when money came in. At "Yes, decline" the list is read once more, as on Today; money that came in meanwhile stops it. A payment company that does not answer does not stop a decline: a gym whose company is gone could never decline.
Two fast taps: the second does nothing. The page is left: nothing opens later.

## D4 The sheets (one component ui/JoinMoneySheet.tsx, test ids `join-money-sheet`, `-again`, `-today`, `-go`)
| Sheet | Title | Text | Buttons |
| --- | --- | --- | --- |
| S1 nobody could check | W4 | W5 | "Check again" (primary), "Make member" |
| S2 paid, from Enquiries | W7 | W2 | "Open Today" (primary), "Make member" |
| S3 says they paid | W4 | W8 | "Not now", "Make member" (primary) |
"Check again" that fails: the sheet stays, with W6. "Open Today": `navigate('/')`, then `askRow('online-join', enquiry.id)` (ui/openRequest.ts), so that Today goes to this person. "Make member" always goes on: a plan that is no longer sold, or money that was given back, never stops the desk.
From S1, S2 and S3 the form gets `unchecked` (one function): MakeMemberFlow, ConvertFlow and RequestSheet hand it to ui/forms/MemberSheet.tsx, which then shows `requestIntro` and never `requestNotPaid`, and calls it after the save (D3, 8). When the plan they picked is gone, the line on Today is "The plan they picked is no longer sold. Open Enquiries, tap Add as member and pick a plan."

## D5 For the builder
- `joinMoneyStep` in pay/joinMoneyStep.ts: the reading, the closing and the 6 seconds, without a screen (tests with pretend answers). Hook `useJoinMoneyCheck` in pay/useJoinMoneyCheck.tsx holds the sheet and the counter; `load` is the screen's own reading (it sets the list of the screen, so the row changes too).
- `rowKnown(known, pays, enquiryId)` in logic/joinPay.ts gives 'known' | 'checking' | 'unknown' for one row (D2, with `unsure`); `enquiryPayLine(join, s, known)` and `payLine(total, s, known)` take it; new kinds 'checking' and 'unknown' in ENQUIRY_PAY_WORDS.
- `EnquiryRow` gets `checking: boolean`; the button says "Checking…".
- Enquiries keeps `{ key, read, lastFailed }` with the gym key, as Today does, and reads again with `startRenewLooks` every 120 seconds; the new line stands in requestBudget.test.ts as "other page".
- Today: the timer and "Refresh" run while `mayPay && state !== null`, not only while the state is "on".
- `nextStep(list, enquiryId)` in logic/joinPay.ts gives 'paid' | 'says' | 'close' | 'test' | 'unsure' | 'go'.

## D6 Server (deploy/panel/pay.js)
`checkWithCompany` keeps the old row when the company does not answer. It gets one more option, `silent(row)`, called when the company gave no answer or its keys cannot ask any more (a link in test mode is never real money, so it never calls it).
- joinList: such a row gets `unsure: true`. cancel: the answer has `asked: false`. Old panels ignore both. "The company did not cancel the link" is not "not asked": it said a moment ago that nobody paid.
- A company is asked about one link at most every 5 seconds. A tap sends the id of the request (`enquiry`): the links of that person are asked about first, also inside those 5 seconds, so that "Check again" really asks again and never reads "not paid" from a skipped question. Accepted: the line alone (no tap) can read a skipped question for 2 minutes while the company is down; the tap asks again.

## D7 Two small money points of the audit (A-09, A-10)
- "Approve" when they paid MORE than the plan costs (a payment company can add its fee): the question says W10 (what they paid is compared with the price of the request, `join.totalP`). The receipt has the price of the plan, as now. Less than the plan: the words of now.
- Money that the gym gives back at the payment company AFTER the receipt: MettleUp does not see it. Settings, Payments: under a connected company stands W11. No automatic check now: only the gym itself can give the money back, so it knows; a check costs questions at the company for each payment.

## Words
| | English | Hinglish |
| --- | --- | --- |
| W0 | {total} · Checking if they paid online… | {total} · Online payment check ho raha hai… |
| W1 | {total} · We could not check if they paid online | {total} · Online payment check nahi ho paya |
| W2 | {name} paid online. Approve the request on Today, so that the money gets its receipt. | {name} ne online pay kiya hai. Today par request approve karo, taaki receipt ban jaye. |
| W3 | Open Today | Today kholo |
| W4 | Did {name} pay online? | Kya {name} ne online pay kiya hai? |
| W5 | We could not check. Ask them to show the payment on their phone. If they paid online, do not take the money again. | Hum check nahi kar paaye. Unse phone par payment dikhane ko kaho. Agar online pay kiya hai, to dobara paise mat lo. |
| W6 | We still could not check. Try again in a minute, or look at the payment on their phone. | Abhi bhi check nahi ho paya. Ek minute baad try karo, ya unke phone par payment dekho. |
| W7 | {name} already paid online | {name} online pay kar chuke hain |
| W8 | {name} says they paid by UPI. Look in your bank first. If the money is there, do not take it again. | {name} kehte hain ki UPI se pay kiya. Pehle apna bank dekho. Paisa aa gaya hai to dobara mat lo. |
| W9 | {name} says they paid by UPI. Look in your bank, then tap Approve. | {name} kehte hain ki UPI se pay kiya. Apna bank dekho, phir Approve dabao. |
| W10 | {name} paid {paid}. The plan is {total}. Approve saves {total} as paid. The other {extra} is not on the receipt: it can be the fee of the payment company. | {name} ne {paid} pay kiya. Plan {total} ka hai. Approve se {total} paid save hoga. Baaki {extra} receipt par nahi hoga: ye payment company ki fee ho sakti hai. |
| W11 | If you give money back in {name}, also cancel its receipt here. MettleUp does not see money that you give back. | {name} mein paise wapas karo, to yahan uski receipt bhi cancel karo. MettleUp ko wapas kiye paise nahi dikhte. |

## Impact map
| Place | Same or changed |
| --- | --- |
| ui/JoinMoneySheet.tsx, pay/joinMoneyStep.ts, pay/useJoinMoneyCheck.tsx | new |
| ui/JoinedOnlineCard.tsx, ui/screens/Enquiries.tsx, ui/forms/MemberSheet.tsx, logic/joinPay.ts, gympage/pagesOpen.ts, pay/payApi.ts, pay/PaymentsScreen.tsx, lang/hinglish.ts, deploy/panel/pay.js | changed |
| Bell to request (logic/openRequest.ts), "Call later" and "Decline" on Today | same |
| Desk request, typed enquiry, free trial | same: the form at once |
| Money with no receipt (joinLeftover) | same: the net for money of the payment company only, not for plain UPI |
| AI assistant "add member", the usual "Add member" form | not in this change; own row |

No new design: one small sheet of the kind that the panel has; its pictures are read before landing.

## Who sees what
| Person | Sees | When |
| --- | --- | --- |
| Owner, front desk | The true line; one question only when the payments cannot be read | At once |
| Trainer | Nothing new (cannot make members) | - |
| Person who joined | Is not asked to pay two times | At the desk |

## Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The person pays online while the desk has the row open | The desk | "Make member" reads again and the row changes to "Approve" | At the tap |
| The desk makes a member while nobody could check, and money was paid online | The desk | The card "money with no receipt" that Today has now (its rule does not change) | At the next reading that works |

## Changed after the third reading (28 Dec 2026)
- While join payments are held, a person who already has an online payment gets the same care as while they are live: "could not check" on the row, and the question before the form. All others: as before.
- A tap asks the payment company about this person only. The desk hears "nobody knows" also for money that the bank holds, and for a link that was not reached.
- The desk went on without an answer and the money comes in while the form is open: the sheet "already paid online" opens on top of the form.
- Outside the switch, because they are true for every gym with online payments: the line in Settings about money given back, and the words of "Approve" when the amount is not the price.
