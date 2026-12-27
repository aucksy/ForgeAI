# Design: desk-lists-and-amounts

Paths are under apps/dashboard/src/crm unless another folder is named. Lines are of commit f4c0ce2da; find the function by name.

## D0. Each fault, read again

| Item | List row | Place | Why |
| --- | --- | --- | --- |
| 1 | 119 D-13 forms-01, logic-1-a-03 | logic/attendance.ts:458 `riskBandFor`, :566 `atRiskList` | Reads `daysSinceVisit` only; no freeze, and no start of a new plan after a gap |
| 2 | 119 D-13 assistant-b-01, -02, logic-1-b-01 | assistant/answer.ts:254 `awayDays` | Returns `daysSinceVisit` before it looks at the start of the plan |
| 3 | 118 A-11 time-panel-logic-2-01 | logic/planRequests.ts `planFreeze` | Never compares `r.from` with the plan's last day. The server (0044:196-212) asks only for a plan that ends today or later, and lets a pause start up to 90 days ahead |
| 4 | 64 D-25 = FN R-827 | assistant/ui/Cards.tsx:1031 `pickPlan` | Sets `planId` and `priceP`, not `joiningFeeP` |
| 5 | 235 D-34 assistant-02 | assistant/ui/Cards.tsx:1022-1023 `rupees`, `toPaise` | Removes all but digits and dots: "Rs. 1500" is ".1500". The box writes the number back at each key, so the dot is lost |
| 6 | 235 D-34 shop-01, logic-2-b-02 | shop/MessagesSection.tsx:810-815 | `replace(/\D/g, '')` |
| 7 | 74 A-28 saving | logic/whatsapp.ts `renewLines`, logic/renewOffer.ts `longerPlanOffer` | Words for a 1-month plan, sum for any plan |

## D1. Freeze days (items 1 and 2; only with part B)

**What is saved.** types.ts `Membership` gets `freezes?: Freeze[] | null`, `Freeze = { at: number; from: DateISO; to: DateISO; app: boolean }`. No database step: the newest `crm_push` (0024, read in the files, not live) writes the plan's data whole, as it does with `extraDaysAt`; the limit is 20,000 letters for each record.

logic/membership.ts, new pure `freezesOf(m): Freeze[]`: the rows of `m.freezes`, and after them the old single one when `extraDaysAt` is a number, is later than the `at` of every row, and the last note line that `extensionLine` reads (leaving out reasons that start with "Reward - Workout offer" or "Reward - Gym challenge") has a reason that does not match `/^(Gift|Reward)\b/i`. The old single one is `{ at: extraDaysAt, from: S, to: addDays(S, extraDays), app: false }`, S = the India day of `extraDaysAt`. This also reads a freeze that an old open tab saved.

data/local.ts, every plan, also a training pack; `gymTerms` in step 1 decides if it counts:
- `extendMembership(id, days, reason, pause?: { from: DateISO; to: DateISO })`: `rows = freezesOf(membership)` BEFORE `extraDaysAt` changes. When the reason does not match `/^(Gift|Reward)\b/i`, add `{ at: ts, ...(pause ?? { from: today, to: addDays(today, days) }), app: Boolean(pause) }`. When there are rows, `membership.freezes` = the newest 10 (sorted by `at`, the last 10; the same in `markPauseByHand`). So the old single one moves into the list at the next freeze, gift or reward given in the panel. A retry that finds its mark returns before this.
- `markPauseByHand(membershipId, requestId, pause?)`, for "Yes, close the request": after the mark is written, and only with `pause`: `rows = freezesOf(membership)`; the row with `app: false` whose `at` equals `extraDaysAt` is replaced by `{ at: this.now(), ...pause, app: true }`; with no such row it is added. The first line of the function that finds the mark already there stays as it is.
The optional argument goes through data/adapter.ts:398 and :403, data/cloud.ts:1608 and :1611, store.tsx (:118, :120 types; :467, :471 calls). `planFreeze` answers `pause: { from: r.from, to: r.to }` beside `days`, on both `ok: true` answers, also with `alreadyDone`; ui/PlanRequestsCard.tsx:215 passes it. PlanRequestsCard.tsx:278 passes `r.from && r.to ? { from: r.from, to: r.to } : undefined`.

**The one rule.** logic/attendance.ts, new pure `awayFacts(member, memberships, days, today): { awayDaysN: number; onFreeze: boolean; freezeDaysInWindowN: number }`. `days` = all visit days, newest first, none after today.
1. `gym = gymTerms(memberships)`; `start = coverageStartsOn(gym, today)`, the first day of the running run of plans, or null when no plan runs today.
2. Take `freezesOf(m)` of each plan in `gym` that is not cancelled. Leave a row out when its `from`, or the India day of its `at`, is after `today`. Leave all rows of a plan out when `start` is not null and `m.endsOn < start` (the plan ended before a gap). With `start` null no plan is left out.
3. Take the rows oldest `from` first. When the `from` of an `app: false` row is before the `end` of an earlier `app: false` row, its `to` moves on by the days between the two. `end` of a freeze is the earliest of: its `to`; for `app: true`, the second visit day later than its `from`; for `app: false`, the second visit day that is later than its `from` and not before the day he came back; the last day of cover, `coverageEndsOn(gym, from) ?? m.endsOn`. He came back on the first visit day, counted from (`to` - `from`) days before `from`, whose previous visit day is 8 or more days earlier. No such day: visits do not end the freeze. When `end < from`, leave it out. A visit ON the day `from` is not counted as one of the two.
4. A freeze runs when `today <= end`, except that on the second visit day itself it is over.
5. Count from the latest of: the last visit (else `member.joinedOn`); `start` when not null; the `end` of each freeze that is over. `awayDaysN` = days from there to `today`, never below 0; 0 while a freeze runs.
6. `onFreeze` = a freeze runs, and the last visit is null or more than 1 day before `today`.
7. `freezeDaysInWindowN` = 0 at once when no freeze is left after step 3; else the days of the 56-day window up to `today` that `isCoveredOn(memberships, day)` says yes to and that lie from `from` to `end` of a freeze of step 3, both included; each day once.

`AttendanceProfile` gets these three fields from `attendanceProfile`. `daysSinceVisit` stays the true number for every sentence and the Excel file.

`riskBandFor`, in this order: 1. fewer than 7 covered days: ok. 2. a visit today or yesterday: ok. 3. new: `awayDaysN < (daysSinceVisit ?? tenureDays)` and `awayDaysN + 1 < MIN_COVERED_DAYS`: ok (this holds while a freeze runs). 4. settling in as today, with `expectedSettlingVisits(coveredDaysN - freezeDaysInWindowN)`. 5. never came: `settling_in` while `tenureDays <= SETTLING_IN_DAYS`, else `gone_quiet`. 6. the two thresholds with `awayDaysN` in place of `daysSinceVisit`.

`patternSummary`: after the "No plan running" line, `onFreeze` answers `{ label: 'On a freeze', tone: 'muted' }`. When the band is ok, `daysSinceVisit` is not null and `daysSinceVisit >= absenceThreshold(profile)`: `{ label: 'Not back yet', tone: 'muted' }`. ui/screens/MemberDetail.tsx:602: no red while `profile?.onFreeze`.

**Examples, worked out by hand and with a small model of these steps, not with the app's code (each is a case of task B.2).** Day 0 = the freeze is given. "Limit 10" = the member usually comes every 1 to 4 days, so 10 days away puts him on the list. All plans run on.

| No | Case | Freeze ends | Listed on day | Without a freeze |
| --- | --- | --- | --- | --- |
| 1 | Asha: last visit -1, 15 days | 15 | 25 | 9 |
| 2 | Ill for 8 days, comes in on -1, 15 days | 15 | 25 | 9 |
| 3 | Monday and Thursday member, last visit -1, 7 days | 7 | 17 | 9 |
| 4 | Ill, comes in once on day 5 to ask, 15 days | 15 | 25 | 15 |
| 5 | 30 days, back on days 18, 19, 20, then stops | 19 (second visit) | 30 | 9, and again 30 |
| 6 | Meena: away 19 days, back on day 0, 15 days, never again | 15 | 25 (accepted) | 10 |
| 7 | Meena comes on 0, 1, 2, 3, then stops | 2 (second visit after day 0) | 13 | 13 |
| 8 | Back since -4, trains each day to 0, 15 days given on 0, then stops | 15 | 25 (accepted) | 10 |
| 9 | App: approved on 0, pause 12 to 21, trains to day 11, stays away | 21 | 31 | 21 |
| 10 | The same, back on days 15 and 16, then stops | 16 | 26 | 26 |
| 11 | Joined -10, visits -9 and -7, 14 days, back on day 15 | 14 | not "Not settled in" on day 15 or on day 17: 3 visits, 2 expected | - |
| 12 | Joined -10, never came, 15 days | 15 | 21 | already listed |
| 13 | New member, joined day 0, first plan starts on day 10, never came, no freeze or 7 days given on 0 | 7 | 16, as before this change | 16 |
| 14 | Last visit -48, freeze on the old plan, plan ended, new plan starts on day 0, never came since | left out | 10 | - |
| 15 | Travel, told before: 15 days on 0, trains on 1 and 2, then away | 15 | 25 | 12 |
| 16 | 15 days on 0, 30 more on 3, never comes | 45 | 55 | 9 |

**Accepted (6 and 8):** days given after the member is back hide him until those days are over. "Two visits in the 7 days before the freeze, the last one yesterday or today" cannot end the freeze: rows 1 and 3 look the same (a member who trains as usual and falls ill today), and they would then be listed while ill.

**Accepted too:** He trains as usual in a freeze given by hand and then stops: listed only after the days. A freeze given by mistake hides him until its days are over (no undo in the panel today).

## D2. Days away in the assistant (item 2; only with part B), assistant/answer.ts `awayDays`

`awayDays(v, memberships, today, days: readonly DateISO[])`; `days` is required. `coverageStartsOn(gymTerms(memberships), today)` null: `v.daysSinceVisit`, as today. Else `awayFacts(v.member, memberships, days, today).awayDaysN`. The callers in answer.ts (:320, :323) and assistant/suggestions.ts (:167) pass `visitDays(...)` of the member's visits up to `today`, from a map by member that is built once. `visitDetail` and the names keep the true last visit.

## D3. A pause with no plan (item 3), logic/planRequests.ts `planFreeze`

After the `nothingToPause` line: when no gym plan of the member, not cancelled, has `startsOn <= r.from <= endsOn`, answer `{ ok: false, problem: pauseNoPlan(r.from, booked) }` (new exported function): `booked` is true when a gym plan of the member that is not cancelled starts after `r.from`; then the words are W1b, else W1. This covers a pause after the last plan and one between two plans. The "days already added" answer stays before it. A pause that starts inside a plan keeps all its days, also when it is approved after that plan ended. The days still go on the plan that ends last. `doneByHand` and `staffPause` read only "already done", so their answers stay the same. Only the owner gets Approve on a pause (auth/permissions.ts:77); the front desk sees Decline.

## D4. Joining fee (item 4)

assistant/plan.ts, new exported pure function `pickedPlan(dr, planId, d)` for an add_member or renew draft:
- `planId` empty or not a plan on sale: `{ ...dr, planId: null, priceP: 0, joiningFeeP: 0 }`.
- Else `s = saleDefaults(mine, plan, d.today, payments)`: for add_member `[]` and `[]`; for renew the member's plans (`termsOf`) and payments, as the draft does at :388-390. Answer `{ ...dr, planId, priceP: s.priceP, joiningFeeP: s.joiningFeeP }`. `startsOn`, `collectNowP` and `method` stay.
Cards.tsx `pickPlan` becomes `set(pickedPlan(dr, id, data))`.

## D5. Typed rupees (items 5 and 6)

logic/money.ts, new pure `readTypedRupees(text): Paise | null`:
1. `normalize('NFKC')`, small letters; Hindi digits (U+0966 to U+096F) become 0 to 9; trim.
2. Remove one leading "rs", "rs.", "inr" or "₹" with spaces.
3. Remove at the end, again and again: "/-", "/=", "only", "rupees", "rupee", "rs.", "rs", "inr", spaces.
4. Trim. Any space that is left inside: null ("1499 50", "500 500", "15 00").
5. `/^\d+(\.\d+)?k$/`: the number x 1,000 in paise, rounded, when `isValidPaise` says yes (1.5k = 1,500; "99999k" is above the limit: null). Any other "k": null.
6. A comma with 1 or 2 digits after it at the end is read only as `/^\d{3,},\d{2}$/` ("1499,50"); "15,00", "1,50" and "1499,5" give null.
7. Else `parseRupeeInput` (unchanged).

**Excel import, the same family:** `parseImportMoney` (logic/importMembers.ts:461) removes every comma, so "1499,50" is read as 149950. One line before the commas go: `t = t.replace(/^(\D*\d{3,}),(\d{2})(?!\d|,)/, '$1.$2')`. "1,500", "150,000" and "1,00,000" stay as today. It stays its own function, because it also reads "(paid)" and "lakh".

**Assistant.** assistant/plan.ts exports `UNREAD_AMOUNT = -1`; the four drafts with money get `amountText?: string`. Cards.tsx, new `RupeeBox({ label, dr, valueP, onChange, onTyping })`, a `TextField` with prefix ₹ and `inputMode="decimal"`, no text of its own: it shows `dr.amountText` when that text reads as `valueP` (an unread text reads as UNREAD_AMOUNT), else the number, else nothing. A key sends the text and its value: 0 for empty, else `readTypedRupees(text) ?? UNREAD_AMOUNT`. So the text is still there after "Done changing". A `div` around it calls `onTyping(true)` on focus and `onTyping(false)` on blur. `typing` is a state of `ChangeView`; the button "Done changing" also sets it to false. It replaces the three boxes; delete `toPaise` and `rupees` when unused.
`checkDraft`: `collectNowP < 0` adds `problem('collectNowP', W2)` and the sale is judged with 0; `amountP < 0` adds `problem('amountP', W2)` in place of "The amount must be more than ₹0.". `Checks` gets `typing` and leaves out the problem W2 while it is true; the save button is blocked all the time. No error under the box, so the line shows once. `money` and `paid` show "—" below 0.

**Offer messages.** shop/MessagesSection.tsx, 'amount' and 'discount': keep `x.slice(0, 24)`, `inputMode="decimal"`. The component of the box gets a state `typing`, set by the same kind of `div` (true on focus, false on blur). When `typing` is false, the box is not empty and `slotWords(slot, values, 'en')` is null: the error W3 for %, else W2.
logic/messageTemplates.ts `slotWords`: 'amount', and 'discount' in ₹: `p = readTypedRupees(raw)`; `formatINR(p)` for ₹1 to ₹10,00,000, else null. 'discount' in %: remove one "%" at the end; a text with "₹", "rs", "inr" or "k" is null; then `readTypedRupees`, and a whole number from 1 to 100, else null. Null keeps the send button blocked as today.

## D6. The saving (item 7)

Nothing is removed. `longerPlanOffer` compares the plans with the true saving in numbers, as today, so the same plan is offered. Only at the `return`: `fromMonths` = `now.durationCount`, and `savingP` (type `Paise | null`) is null when the months of the plan it returns are not a multiple of `fromMonths`. `renewLines`: `fromMonths` 1: today's words. Else with a saving: W4. Without: W4a, the offer with its true price.

## Words (copy letter by letter; the member-words skill reads them once more)

| No | English | Hinglish or Hindi |
| --- | --- | --- |
| W1 | No gym plan runs on {day}, when this pause starts. Decline it, or sell a plan first. | (this card is English today) |
| W1b | No gym plan runs on {day}, when this pause starts. Give the days with “Freeze / extra days” on their page, or decline it. | (this card is English today; the button there is called “Freeze / extra days”) |
| W2 | This amount cannot be read. Type it like 1500 or 1499.50. | Yeh amount padha nahi gaya. Aise likho: 1500 ya 1499.50. |
| W3 | Type a whole number from 1 to 100. | (this page's lines are English today) |
| W4 | Or take the {m}-month plan for {price} and save {saving} over renewing your {n}-month plan each time. | Hindi: या {m} महीने का प्लान {price} में लें। हर बार {n} महीने का प्लान लेने के मुक़ाबले {saving} की बचत। |
| W4a | Or take the {m}-month plan for {price}. | Hindi: या {m} महीने का प्लान {price} में लें। |
| W5 (only with part B) | On a freeze | (this label is English today) |
| W6 (only with part B) | Not back yet | Abhi wapas nahi aaye |

{day} is `formatDay(r.from)`.

**What's new (ADMIN_NEWS_PENDING until the deploy):**
- "Members on a freeze no longer show as “stopped coming” until it ends." (only with part B)
- "The assistant and the ready offers now read amounts like 1,500 or 1499.50 correctly, and tell you when they cannot read one."
- "The assistant uses the right joining fee when you pick another plan."
**Help (deploy/panel/helpArticles.js:182), after the sentence about "Losing the habit":** "A member on a freeze is not in this list until the freeze ends." (only with part B) **At :26, at the end:** "A pause that starts on a day with no plan cannot be approved."

## User states

Rows 1 to 12 only with part B.

| State | What happens |
| --- | --- |
| Freeze runs | Never listed; the page says "On a freeze", but not when he came today or yesterday |
| Freeze is over, he does not come | Counted from its last day |
| Freeze given when he is back already (days owed back) | On his second visit day after it, the freeze is over. When he never comes again, he is listed only after the days are over (accepted) |
| He comes back early | Once: still on a freeze. After being away, the freeze is over on his second visit day. A freeze given by hand to a member who trains as usual goes on until its days are over |
| No plan runs today | Not on any list, as today |
| Never came, freeze in the first month | Listed 6 days after the last day of the freeze |
| Two freezes; a freeze and then a gift or a reward | Each freeze keeps its own days |
| A freeze with free words from the assistant ("was ill") | Counts; only words that start with Gift or Reward do not |
| Renewed after a gap | Counted from the first day of the new plan; a freeze on the old plan changes nothing |
| Freeze given before 23 Dec 2026 | Does not count, as today |
| Freeze from 23 Dec 2026 to this update | Counts; it moves into the new list at the next freeze or gift. When a gift came before the update, it does not count |
| Cancelled plan, or a training pack beside a gym plan | Their days do not count. When a pack is his only plan, its freeze counts |
| An app pause approved before the update, or by an old tab | Counts from the approval day |
| Pass member; plan ends in 7 days; archived | Not on the list, as today |
| Front desk | A pause has Decline only, as today; the assistant and the offers are the owner's |
| Panel with no internet | The lists work on the kept records; Approve needs internet, as today |
| Old open tab | Runs the old rules until it is loaded again |
| Demo gym | The same rules |

## Impact map

| Touched part | Also used by | Still-works scenario | Test that proves it |
| --- | --- | --- | --- |
| `attendanceProfile`, `riskBandFor` (only with part B) | Today, Visits, menu number, Messages group, WhatsApp box, member page, owner numbers and their trend, the assistant's list "Members who stopped coming" and its message | a member with no freeze | test/crm/attendance, audience, ownerNumbers, passMembers, deskMoneyTrue, demo, assistant/answer |
| `awayDays` (only with part B) | The assistant's idea "Not seen for 10+ days" and its message | joined today | test/crm/assistant/awayIdea, answer |
| `planFreeze` | Approve on Today; `doneByHand`, `staffPause` | a normal pause; a second tap | test/crm/planRequests, requestDoneByHand; e2e request-done-by-hand |
| `checkDraft` | Every assistant card | a normal sale | test/crm/assistant/planExecute, planWriter, messageDay; e2e assistant-uat |
| `slotWords` | Preview, title, `missingSlots`, Hindi text | an offer in whole rupees | test/crm/messageTemplates; e2e messages, offers |
| `longerPlanOffer` | "Plan ending" and "Plan ended", English, Hindi, both | a 1-month plan | test/crm/launchFixes, whatsapp |
| money.ts | Every money box | unchanged `parseRupeeInput` | test/crm/money |
| `parseImportMoney` | Excel import, AI import (logic/aiImport.ts:347) | "1,500" and "1.5k" in a sheet | test/crm/importMembers, auditC7Import, aiImport |
| `extendMembership` (only with part B) | "Freeze / extra days", Approve, Bring a friend (Enquiries.tsx:451), assistant | a gift; a second tap | test/crm/local, referrals, requestDoneByHand, planRequests, receiptDoc, undoImport, assistant/planExecute |

## Source of truth and refresh

The gym's records. Only with part B, new on a plan: `freezes`. The member app and the server do not read it.
