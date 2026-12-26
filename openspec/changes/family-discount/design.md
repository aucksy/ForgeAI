# Design: a family discount when the front desk sells a plan

Code facts: read in D:/Apps/ForgeAI/wt-admin-mail at 0ae09c7dc7, 25 Dec 2026; read, not run. All paths are under `apps/dashboard/src/crm/` unless they start with another folder. Line numbers move: search the named function.

## How it works today

| Fact | Where |
| --- | --- |
| The discount box, rupees or percent, with a reason that must be picked | ui/forms/SellMembershipSheet.tsx `useSale`, `SalePaymentFields`; logic/selling.ts `DISCOUNT_REASONS`, `discountPaise`, `validateSale` |
| Sell, Renew and Add member use the same Payment step (`stepped`) | SellMembershipSheet.tsx; ui/forms/MemberFormSheet.tsx |
| No discount limit for the front desk, in the panel or on the server | selling.ts (R-893); supabase/migrations/0126_fee_due_day.sql `_staff_write_ok` |
| A new sale by the front desk may carry a field that the server does not know | the same function: for a new plan it checks named fields only |
| Only the owner may save the gym's record; the server stores it as sent, up to 20,000 bytes | 0024_workout_plans.sql `crm_push` |
| An open tab with older code keeps gym settings that it does not know | data/cloud.ts `GymRow.kept`, `GYM_KEYS` |
| The bill and the QR do not wait for the check of the sum: with a sum above the plan price the total is wrong until "Next" | SellMembershipSheet.tsx `useSale` (`totalP`), `CollectOnline` |
| The server refuses a front desk change of a saved sale, other than PT days and the pay-by day | 0126_fee_due_day.sql `_staff_write_ok` |
| A request paid online skips the Payment step | MemberFormSheet.tsx `withSale` |
| The staff box under a receipt shows the reason; it is not printed and not sent | ui/screens/Receipt.tsx `r995-staff-box` |
| The receipt shows "Discount" and the sum. The reason is not on it | logic/receiptDoc.ts `discountOf`, `discountWords`; 0177_receipt_links.sql leaves `discountReason` out |

**So no database change is needed:** both new fields fit in records that the server already takes.

## Decisions

### D1 The setting

`GymRecord` (data/adapter.ts) gets `familyDiscount?: FamilyDiscount | null`. Absent or null = off. `FamilyDiscount` stands in the new logic/familyDiscount.ts: `{ percent: number } | { amountP: Paise }`.

New pure functions in logic/familyDiscount.ts:
- `familyDiscountOf(gym: { familyDiscount?: unknown } | null | undefined): FamilyDiscount | null`. Percent: a whole number from 1 to 100. Rupees: whole rupees from ₹1 to ₹10,00,000 (the limits of the ready messages, `offerRupees` and `offerPercent` in messageTemplates.ts, so that the message can always say it). Anything else is null.
- `checkFamilyDiscount(unit: 'off' | '%' | '₹', text: string): { ok: true; value: FamilyDiscount | null } | { ok: false; message: string }`. 'off' gives null. It reads rupees with `parseRupeeInput` (logic/money.ts).
- `familyRateWords(d: FamilyDiscount): string`: "10%" or `formatINR(amountP)`.
- `familyBox(d: FamilyDiscount): { percent: boolean; text: string }`: what goes in the discount box; rupees as `String(amountP / 100)`.
- `familyFit(d: FamilyDiscount, baseP: Paise): 'ok' | 'zero' | 'above'`. The sum is `discountPaise(baseP, percent * 100, true)` or `amountP`. 0 = 'zero'; more than `baseP` = 'above'; else 'ok'.
- `plansBelow(d: FamilyDiscount | null, plans: readonly Plan[]): Plan[]`: for a sum in rupees, the gym plans for sale (`active`, not PT) with a price above ₹0 and below the sum. For a percent or null: none.
- `familySlots(d: FamilyDiscount): Record<string, string>`: `{ discount, 'discount.unit' }` for the ready message.

data/cloud.ts, the same five places as `joinTrialDays`: the type `GymDetails`; `GYM_KEYS`; the reading of a pulled gym record (value `familyDiscountOf(d)`); the snapshot (`rows.gym?.familyDiscount ?? null`); `gymDetails` (the key is written only when the setting is on, so switching it off removes it).

### D2 The link to the family member

`Membership` (types.ts) and `SellMembershipInput` (data/adapter.ts) get `familyWith?: string | null`: the id of the member it was given for. data/local.ts `sellMembership` writes it only when `input.familyWith` is set, is not `input.memberId`, and `input.priceP < listPriceP`.
- The id, never the name: the name is read from the list when it is shown. When that person is removed, no name stays behind.
- Nothing is written on the other person's record. One sale, one record.
- A second press after a lost answer (the same `requestId`): the check of plan, price and money also compares `(done.familyWith ?? null) !== (input.familyWith ?? null)`. Another person gives today's `alreadySavedWords`, so the desk never believes that a change was saved.
- `FAMILY_REASON = 'Family discount'` (logic/selling.ts) is saved in `discountReason`, so the export and older panels say it with no new code. It is not added to `DISCOUNT_REASONS`: it comes only from the link.

### D3 Who can be picked

`familyCandidates(views: readonly MemberView[], buyerId: string | null, query: string): MemberView[]`, pure:
- `views` = `memberViews` of the store, so archived members are out. The buyer is out. A pass member (`state === 'pass'`) is out.
- Fewer than 2 characters typed: an empty list.
- `matchesQuery` (logic/members.ts): name, phone digits or email.
- People with `coversUntil` first, then by name. At most 5.

`familyStatus(view)` gives the small line: `{ kind: 'till', day }` when `coversUntil` is set; `{ kind: 'starts', day }` when `state === 'upcoming'` and `current` is set; else `{ kind: 'none' }`.

A person with no running plan can be picked. An amber line says so. Reason: a couple often comes back on the same day after both plans ended. The desk may give any discount already, so a block would only send it back to typing by hand.

### D4 Offer it again

`familyAgain(memberId: string | null, memberships: readonly Membership[], views: readonly MemberView[]): MemberView | null`, pure. Only the newest plan of each person counts: his gym plan (not PT, not cancelled) with the latest `createdAt`.
1. The buyer's newest plan has `familyWith`: that person.
2. Else the persons whose own newest plan names the buyer, the latest `createdAt` first.

The first of them who is in `views`, is not a pass member, and has `coversUntil` or `state === 'upcoming'` is offered. Else null. So a renewal without the family discount ends the offer. It is never applied without a tap.

### D5 The Payment step

In `useSale`:
- `familyRate = familyDiscountOf(snapshot.gym)`; new state `familyWith: string | null` (null at the start).
- `familyOn = familyWith !== null`. The picked person stays until the desk taps "Remove family discount" or picks a PT plan, also when the discount box is empty.
- `fit` = `familyFit(familyRate, baseP)` when `familyRate` and `baseP` are set, a plan that is not PT is picked, and `ownLower` is false; else null.
- `familyOffered = !familyOn && fit === 'ok'` (the link). `familyTooHigh = fit === 'above' && (!familyOn || discountText.trim() === '')` (a line in place of the link). With 'zero' there is neither.
- `familyEmpty = familyOn && !ownLower && discountP === 0 && !familyTooHigh` (a line in the picked block).
- `familyPrev = familyAgain(o.memberId, snapshot.memberships, memberViews)`. `memberViews` comes from `useCrm()`.
- `pickFamily(id)`. Nobody picked yet: `setPercent` and `setDiscountText` from `familyBox(familyRate)`, `setReasonChip('')`, `setOtherReason('')`, `setCollectTyped(null)`, `setUpiSeenP(null)`: it takes the place of a discount by hand, and "Received now" is typed again for the new total. Somebody picked already: the sum and "Received now" stay. Then `setFamilyWith(id)` and `changed()`.
- `removeFamily()`: `setFamilyWith(null)`, `setDiscountText('')`, `setPercent(false)`, `setReasonChip('')`, `setOtherReason('')`, `setCollectTyped(null)`, `setUpiSeenP(null)`, `changed()`.
- `setPlanId(v)`: the box is filled again from `familyBox(familyRate)` only when somebody is picked, the box was not empty, `familyRate` is set, the new plan is not PT, and `familyFit(familyRate, newPlan.priceP)` is 'ok'. In each other case it is emptied, as today. A PT plan also sets `familyWith` to null.
- An effect on `o.memberId`: when it equals `familyWith` ("same person" in Add member), `removeFamily()`.
- `reason` = `FAMILY_REASON` when `familyOn`, else as today. `input()` adds `familyWith` only when `familyOn && needsReason`; with no discount neither the reason nor the person is saved.

The discount comes off the plan price only, with today's `discountPaise` (percent, rounded down to whole rupees). The joining fee, the tax part, part payment, the pay-by day and the receipt number are not touched. The gym's number is never filled in when it is above the plan price, so it cannot make a wrong total or QR.

New component ui/forms/FamilyPick.tsx, `FamilyPick({ sale })`, drawn by `SalePaymentFields` directly under the row of links when `stepped`:
- The link stands in the row of links, after "Give a discount" (`data-testid="sale-family"`), when `sale.familyOffered`. With `familyPrev` its words name that person and one tap picks him. Without, one tap opens the search.
- The line "too high" (`data-testid="family-too-high"`), amber, when `sale.familyTooHigh`.
- Search (`data-testid="family-search"`): a `TextField`, then at most 5 buttons (`data-testid="family-hit"`), each with the name, the phone (`formatPhone`) and the status line. Each button is at least 44 px high and as wide as the sheet. A tap picks and closes. "Close search" closes it.
- Picked (`data-testid="family-picked"`): in place of the reason chips. The line "Family discount with {name}", the amber line when `familyStatus` is 'none', the line for an empty box when `sale.familyEmpty`, the links "Change person" and "Remove family discount", then today's line "Only your gym sees the reason. It is not printed on the receipt."
- `SalePaymentFields`: the discount box also shows when `sale.familyOn`; the chips, the "Paid upfront" line and the box "Type the reason" are hidden then.

`FamilyCheckRow({ sale, onChange })`, in the same file: a `CheckRow` (`testId="r978-check-discount"`, label `t('Discount')`) with "{amount} · Family discount with {name}", the amount from `sale.shownDiscountP`, only when `familyOn && needsReason`. It stands after the row "Payment" on "Check and save" of SellMembershipSheet.tsx and MemberFormSheet.tsx; Change opens the Payment step. A wrong person is seen before the sale is saved.

### D6 The box on Plans

New ui/FamilyDiscountCard.tsx, drawn by `PlansScreen` (ui/screens/Plans.tsx) under the price list, only when `plans.length > 0`. Shape and save follow ui/screens/BringAFriend.tsx (one setting, `updateGym` with only this key, `needsInternet`, a toast).
- Owner (`canEdit`): title, one line, `ChipToggle` with "Off", "%", "₹", a `TextField` when not Off, the hint, the button.
- Front desk: one line with the number, only when the setting is on.
- When the saved value changes on another device and nothing is typed here, the box follows it. A typed text stays.
- Owner, an amber line under the button for `plansBelow(saved value, plans)`: one plan, or the number of plans.
- Owner, after a save that switches the discount off or changes a number that was on: a line about timed messages, until he leaves the page. MettleUp does not change a timed message: its words stand on the server.

### D7 The member's page

ui/screens/MemberDetail.tsx:
- `MembershipRow`: when `membership.familyWith` names a member in the snapshot, the reason reads "Family discount with {name}". When that person is not in the snapshot, it reads the saved reason, "Family discount".
- `MembershipRow`, each plan with a discount, also one by hand: "Sold by {soldByName}" as its own `span` after the discount (`data-testid="sold-by"`), only when `soldByName` is set. The panel sends the name of the signed-in person (`takerOf`), also for the owner. A plan with no saved name (an old owner key, a gym with no sign-in) has no line.
- Card "Memberships", first line, for the owner only (`allowed('manageGym')`): "Named in {n} family discounts" (`data-testid="family-named"`) when `familyNamedCount(memberId, memberships)` is above 0. That pure function in logic/familyDiscount.ts counts the plans of all members that are not cancelled and have `familyWith === memberId`.

The staff part of the receipt page keeps the saved reason, with no name.

### D8 The ready message

`readyTemplates` and `readyTemplateById` come from section 0 of tasks.md. When desk-small-2 (D36) hid the message first, this change takes its `hidden` field and the two checks of it out, and adds the two functions of task 0.2 with their test.
logic/messageTemplates.ts: the words of the id 'family' change (Words). Its slots: `[discount, { ...date('till', 'Till (optional)'), optional: true }]`; the sentence about the last day stands inside `<< >>`.
shop/MessagesSection.tsx, worked out on every draw:
- `familyRate = familyDiscountOf(snapshot.gym)`. The buttons come from `readyTemplates(group, familyRate !== null)`; `opening` and `template` from `readyTemplateById(…, familyRate !== null)`. So the message is not picked while the discount is off, also at the address /messages/family.
- The state is renamed `typedValues`; `values` = `{ ...typedValues, ...familySlots(familyRate) }` for the id 'family', else `typedValues`. Every reader of `values` stays as it is.
- For the id 'family' the slot 'discount' has no box. One line stands in its place. When "Till" is filled in, a line under the boxes says how to end the discount.
- The send sheet is drawn only when `queueOpen && picked`. An effect on the number (`familyRate ? familyRateWords(familyRate) : ''`): when it changes while `templateId` is 'family', `setQueueOpen(false)`, `setManual(null)`, `setConfirming(false)`, and `setTemplateId(null)` when it is off; then a toast of 3 seconds with the reason. The owner opens the send sheet again with the new words; the list then starts again, as after each change of words today.

## Words

English is exact. {…} is filled in. Each line with a Hinglish text goes through `t()`, with that text in lang/hinglish.ts. When the English line is there already, its Hinglish stays and no second one is added.

| Where | English | Hinglish |
| --- | --- | --- |
| Plans, title; reason | Family discount | Family discount |
| Plans, line | Set one discount for families. When the front desk sells a plan, they tap “Family discount” and pick the family member. The discount is then filled in. | Families ke liye ek discount set karein. Plan bechte waqt front desk par “Family discount” dabakar family member chunna hota hai. Phir discount apne aap bhar jayega. |
| Plans, choice | Off | Band |
| Plans, box, percent | Percent off the plan price | Plan ki keemat par kitne percent kam |
| Plans, box, rupees | Rupees off the plan price | Plan ki keemat par kitne rupaye kam |
| Plans, hint | It is not taken off the joining fee or a PT plan. | Yeh joining fee ya PT plan par nahi lagta. |
| Plans, button | Save family discount | Family discount save karein |
| Plans, wrong percent | Type a whole number from 1 to 100. | 1 se 100 tak poora number likhiye. |
| Plans, wrong rupees | Type whole rupees, from ₹1 to ₹10,00,000. | Poore rupaye likhiye, ₹1 se ₹10,00,000 tak. |
| Plans, saved, on | Saved. The family discount is {rate} off. | Save ho gaya. Family discount {rate} hai. |
| Plans, saved, off | Saved. The family discount is off. | Save ho gaya. Family discount band hai. |
| Plans, amber, one plan | “{plan}” costs less than this discount. The front desk cannot use the family discount for it. | “{plan}” ki keemat is discount se kam hai. Front desk par is plan ke liye family discount nahi diya ja sakta. |
| Plans, amber, more plans | {n} plans cost less than this discount. The front desk cannot use the family discount for them. | {n} plans ki keemat is discount se kam hai. Front desk par in plans ke liye family discount nahi diya ja sakta. |
| Plans, after Off or a new number | If a family message is set to go out later, it still shows the old discount. Cancel it in “Messages & offers”. | Agar koi family message baad mein jaane ke liye set hai, to usmein purana discount hi rahega. Use “Messages aur offers” mein cancel karein. |
| Plans, front desk | Family discount: {rate} off the plan price | Family discount: plan ki keemat par {rate} kam |
| Payment, link | Family discount ({rate}) | Family discount ({rate}) |
| Payment, link, again | Family discount with {name} again ({rate}) | {name} ke saath phir se family discount ({rate}) |
| Payment, in place of the link | The family discount of {rate} is more than this plan’s price. You can type a lower discount yourself. | {rate} ka family discount is plan ki keemat se zyada hai. Aap khud kam discount likh sakte hain. |
| Search, box | Who from their family is on your list? | Unki family mein se kaun aapki list mein hai? |
| Search, box, placeholder | Name or phone number | Naam ya phone number |
| Search, status | Plan till {day} | Plan {day} tak |
| Search, status | Plan starts {day} | Plan {day} se shuru |
| Search, status | No plan now | Abhi koi plan nahi |
| Search, nobody | Nobody on your list matches. Check the spelling, or tap “Give a discount” to type a discount yourself. | List mein koi nahi mila. Spelling dekhiye, ya khud discount likhne ke liye “Discount dijiye” dabaiye. |
| Search, nobody, when a person is already picked | Nobody on your list matches. Check the spelling, or tap “Close search” to keep the person you picked. | List mein koi nahi mila. Spelling dekhiye, ya pehle chune hue member ko rakhne ke liye “Search band karein” dabaiye. |
| Search, close | Close search | Search band karein |
| Picked; member's page | Family discount with {name} | {name} ke saath family discount |
| Picked, amber | {name} has no plan now. To take the discount off, tap “Remove family discount”. | {name} ka abhi koi plan nahi hai. Discount hatane ke liye “Family discount hataiye” dabaiye. |
| Picked, empty box | There is no amount in the discount box, so no discount is given. | Discount box mein koi rakam nahi hai, isliye koi discount nahi milega. |
| Picked, a sum that rounds down to ₹0 | This discount comes to ₹0, so no discount is given. | Yeh discount ₹0 banta hai, isliye koi discount nahi milega. |
| Picked, owner's "Change price" box | Leave this box blank to keep the plan price. If you type a lower price, it counts as the family discount. | Plan ki keemat wahi rakhni hai to yeh box khaali chhodiye. Kam keemat likhenge to woh family discount maana jayega. |
| Picked, link | Change person | Member badliye |
| Picked, link | Remove family discount | Family discount hataiye |
| Check and save | {amount} · Family discount with {name} | {amount} · {name} ke saath family discount |
| Member's page | Sold by {name} | {name} ne becha |
| Member's page, one | Named in 1 family discount | 1 family discount mein inka naam hai |
| Member's page, more | Named in {n} family discounts | {n} family discounts mein inka naam hai |
| Messages, in place of the box | The discount comes from your Plans page: {rate} off. | Discount aapke Plans page se aata hai: {rate} kam. |
| Messages, under the boxes | Switch the discount off on Plans after this day. | Is din ke baad Plans page par discount band karein. |
| Messages, toast, off | The family discount is off now, so this message is not in the list any more. | Family discount ab band hai, isliye yeh message ab list mein nahi hai. |
| Messages, toast, new number | The family discount is now {rate}. Check the message before you send it. | Family discount ab {rate} hai. Bhejne se pehle message dekh lijiye. |

The label "Till (optional)" is English, as every box label on that page.

Ready message, id 'family' (label "Couple and family" stays):
- English title: `Train with your family: {discount} off`
- English body: `Does someone from your family train here? You get {discount} off your gym plan, but not off the joining fee or PT. Ask at the front desk.<< Offer till {till}.>>`
- Hindi title: `परिवार के साथ ट्रेन करें: {discount} की छूट`
- Hindi body: `आपका परिवार यहाँ ट्रेन करता है? जिम प्लान पर {discount} की छूट मिलेगी, जॉइनिंग फ़ीस या PT पर नहीं। फ्रंट डेस्क पर पूछें।<< ऑफ़र {till} तक।>>`

What's new (ADMIN_NEWS_PENDING, id `pending-family-discount`):
1. "You can now set one family discount on the Plans page. When the front desk sells a plan, they tap “Family discount” and pick the family member. The discount is then filled in." With the button "Open Plans", path `/plans`.
2. "The ready message “Couple and family” now shows only when your family discount is on. It takes the discount from the Plans page."

Help (deploy/panel/helpArticles.js), a new article, because `plans-and-prices` (105 words) and `renew-or-take-payment` (117) have no room under the limit of 120. id `family-discount`, who `owner`, title "Give a family discount", text:
`Open Plans. Under your plans, "Family discount" sets one discount for families: a percent or an amount in rupees. When you sell or renew a gym plan, tap "Family discount" on the Payment step and pick the family member who is on your list. It is not taken off the joining fee or a PT plan. For a request from the app, "Approve" uses the plan price. For a family discount, sell with "Renew" instead, and the request closes by itself. To end the discount, pick "Off" on Plans.`
All articles together have 46,478 of 46,500 letters today, so the limit goes up by 700 (task 4.2). That is about 0.02 rupee more for a question to the AI help, at most.

## Who sees what

| Who or state | Sees | Can do |
| --- | --- | --- |
| Owner, setting off | The box on Plans says "Off". No link when selling. No family message | Switch it on |
| Owner, setting on | The link, the message; on the member's page who it was for and who sold it; "Named in {n} family discounts" | Everything |
| Front desk or trainer, setting on | The number on Plans, read only; the link; on the member's page who it was for and who sold it | Give, change, remove |
| Front desk or trainer, setting off | Nothing new | Discount by hand, as today |
| Member with a receipt | "Discount" and the sum | As today |
| Member in the app | Nothing new | Renews in the app at the plan price, as today; the message sends him to the front desk |
| Phone 360 px | The link, the search and the picked block, each in one column | The same as on a computer |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
| --- | --- | --- | --- | --- |
| Owner saves the setting | Each open desk | The link with the new number | The panel's own refresh (`REFRESH_MS`, 15 s) | About 15 seconds, online |
| Desk sells with it | Owner | Member's page: sum, "Family discount with {name}", "Sold by {name}"; the other person's page: "Named in {n} family discounts" | The same refresh; no alert, as for each discount today | About 15 seconds, online |
| Desk sells with it | Member | The sum on the receipt | Paper or WhatsApp, when the desk sends it | At once |
| Owner sends the message | App members | The message with the gym's number | As each ready message today | As today |

## Sources of truth and refresh

The number: the gym's own record. The link: the sold plan. Names and plan days: the member list. All come with the panel's normal refresh, and from the copy on the device without internet.

## Edge cases

| State | What must be true |
| --- | --- |
| No internet, sale | The link works from the copy on the device. The sale waits on the device with its discount and its link, as each sale today |
| No internet, setting | The button on Plans needs the internet, as the other Plans buttons |
| The owner changes the number while a sale is open | The sum in the box stays. The bill shows what is saved |
| The setting goes off while a sale is open | The sum in the box stays and can be saved; the reason and the link are saved too |
| The discount box is emptied | The person stays picked and a line says that no discount is given. Nothing of it is saved. A sum typed again is with that person. Another plan leaves the box empty when the desk emptied it. When the panel emptied it (the number did not fit that plan), a plan that fits gets the gym's number again |
| Rupees above the plan price | No link and no filled box; a line says why. The total and the QR stay right |
| The discount rounds down to ₹0 (1% of ₹99, a plan of ₹0) | No link. A person already picked stays, and a line says that the discount comes to ₹0 |
| One tap on the link, then the form is closed | No question "What you typed will be lost": nothing was typed |
| A discount by hand, then the link | The gym's number and "Family discount" take its place; "Received now" and the UPI tick are cleared |
| Add member: the picked person turns out to be the buyer | The family discount is taken away |
| A second press after a lost answer, with another family member | "Already saved" words of today; the saved sale stays |
| A request from the app that pays at the desk | The link stands on its Payment step |
| A request paid online | No Payment step, no link, the price as paid |
| New person in Add member | The search shows the list; there is no "again" |
| The buyer is a person already on the list | He is never in his own search |
| Two people with the same name | The phone stands under each name |
| Owner types a lower price in "Change price" | The link hides, as the discount box does. When a family member was picked before, he stays picked, the page shows it, and the gap is the discount |
| Owner types a higher price | A percent is taken of that price, as today |
| Part payment | The rest is due after the discount; the pay-by day is asked, as today |
| Paid in full | As today |
| The sale is cancelled | Its link does not count for "again" |
| The payment is voided | The plan, its price and its link stay; the sum is due again, as today |
| The family member's plan is cancelled or ends later | The buyer's price does not change |
| The family member is archived or removed | The page says "Family discount" with no name when he is gone from the records; no "again" |
| Imported plans | No link, no discount line, as today |
| A timed message | Goes out with its old words; the line on Plans says so |
| Branches | Each branch has its own number and its own list |
| Old open tab of the panel | It shows no link and keeps the setting and the links that others saved |
| Old member app | Nothing changes for it |
| PT plan | No link |
| Percent 100 | The plan costs ₹0, as a discount by hand can do today |

States that do not apply: signed out, unverified, join request pending, second phone. The panel sells only after sign-in, and a request opens the same form.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow |
| --- | --- | --- | --- |
| `useSale`, `SalePaymentFields` | Sell | still works: Sell with a discount by hand and its reason | test/crm/selling.test.ts; test/crm/r978Parity.test.ts; e2e/owner-sell.spec.mjs; e2e/r893-uat.spec.mjs |
| the same | Renew | still works: Renew with no family discount | e2e/r978-uat.spec.mjs; e2e/desk-money-true.spec.mjs |
| the same | Add member | still works: Add member with a plan | test/crm/r978OneForm.test.ts; e2e/r978-uat.spec.mjs |
| the same | a request from the app | still works: a request from the app opens the same form | e2e/r1189-desk-side.spec.mjs; e2e/r1082-desk-ask.spec.mjs |
| data/local.ts `sellMembership` | all sales, sales without internet | still works: a sale without internet | test/crm/local.test.ts; test/crm/offlineDesk.test.ts; e2e/offline3.spec.mjs |
| data/cloud.ts gym record | gym details, free trial, bring a friend | still works: gym details, free trial and bring a friend after a save | test/crm/cloud.test.ts; test/crm/joinTrial.test.ts |
| logic/receiptDoc.ts (not edited) | printed receipt, WhatsApp receipt, receipt link | still works: receipts show the discount and never the reason | test/crm/f455ReceiptPlan.test.ts; e2e/f470-receipt.spec.mjs; e2e/f484-receipt-page.spec.mjs |
| logic/planRequests.ts (not edited) | Approve of a renewal from the app | still works: approving a renewal from the app | e2e/desk-request-parts.spec.mjs |
| MemberFormSheet.tsx, a request paid online | Today, "Paid online" | a request paid online | e2e/r1189-desk-side.spec.mjs |
| assistant/plan.ts (not edited) | the assistant's sale | still works: the assistant sells at the plan price | test/crm/assistant |
| logic/messageTemplates.ts, MessagesSection.tsx | the other ready messages | still works: the other ready messages | test/crm/messageTemplates.test.ts; e2e/messages.spec.mjs |
| Plans.tsx | price list, front desk view | still works: the price list and its front desk view | e2e/r999-plans-uat.spec.mjs; e2e/staff.spec.mjs |
| MemberDetail.tsx `MembershipRow` | plan history | still works: the plan history of older sales | e2e/r893-uat.spec.mjs |
| logic/gymExport.ts (not edited) | Excel of the gym's records | still works: the Excel of the gym's records | test/crm/gymExport.test.ts |
| supabase 0126 (not edited) | front desk saves | still works: the server takes a front desk sale | supabase/tests/0126_fee_due_day.sql |
| hinglish.ts, whatsNew.ts, helpArticles.js | Hinglish panel, What's new, help | still works: Hinglish, What's new and help | test/crm/hinglish.test.ts; test/crm/whatsNew.test.ts; deploy/panel/helpArticles.test.mjs |

## Known limits, accepted

- A wrong family member cannot be corrected after the sale is saved; the server refuses a front desk change of a saved sale. The price stays right, only the name is wrong. "Check and save" shows the name first.
- "Offer till 31 Jan" ends nothing by itself. The owner switches the discount off on Plans; a line beside "Till" says so.
- A renewal that is approved from the app has the full price, and Approve gives no hint about a family discount. The help article says what to do.
- A plan with no saved seller name has no "Sold by" line (an old owner key, a gym with no sign-in).
- Two new people who join together: the first one is not on the list yet when he pays. The desk adds both people first, or gives him "Friend or family" by hand.
- The renewal offer on WhatsApp (logic/renewOffer.ts) names the plan's full price, also for a person who had a family discount. It is the same today for each discount.
- No report adds up the family discounts. The Excel export has the reason in "Discount reason".

## Design call

Two new pieces: the box on Plans, and the search with the picked block on the Payment step. They need real cloud pictures of the actual build (task 3.2) and his yes before the code goes to land/.

## Way back

Put the panel version with section 0 of tasks.md live again, never an older one: the older one shows the false message. The setting and the links stay in the records and do nothing.

## Android and iPhone

No change in the member app. The panel is the same on Android, iPhone and computer.
