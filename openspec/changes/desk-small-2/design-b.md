# Design, part B: desk-small-2 (R-1207), lines 8 to 11, 13 to 16, 18 to 20 and 36 to 38

**STATUS 25 Dec 2026: planned. A critic read lines 9 to 37 (review-b.md); line 38 has no critic yet. Read in the code only; no test and no build was run.**
Paths are under apps/dashboard/src/crm unless another folder is named. Lines are of commit 2a40259d4; find the function by name. Words: table "Words B". A word with a Hinglish line goes through `t()`.

## D0-B. What was checked in the code

| Line | True? | What the code shows |
| --- | --- | --- |
| 8 news read once | **LEFT OUT** | The server knows "read" (the bell showed it), "opened" and "removed". It has no "seen on Today". `owner_alert_opened` puts a news line into History as "Opened". Today reads the list again while it is open, so the line would go while the person reads it, and its X and Undo (F588) go too. "Read" cannot be used either: the bell sets it, so a line would leave Today when only the bell was opened. It needs a new server field: put it with the batch that has a database step |
| 9 contact line | Yes, 14 places, and one that names a menu that does not exist | "Message MettleUp on WhatsApp" (8), "message MettleUp" (6): no number and no button anywhere. The paused AI Assistant says "from Help"; the menu name is "Help and feedback" |
| 10 help line | Yes | helpArticles.js, article `join-online-admin` |
| 11 fully paid | Yes, and one more place | Also the tile "Dues" on the member page |
| 13 branding | Yes | Each branch is its own gym with its own look. The page does not say it |
| 14 GST | Yes | logic/gst.ts: prices include GST. Each payment keeps `gstinAtSale` |
| 15 two sums | Yes, and one more place | The Monday summary (logic/weekSummary.ts) counts fees only too, with the same name |
| 16 help | Partly | Missing facts: a part can be paid, branches, message limits. All fit |
| 18 friend reward | Yes | A plan keeps `extraDaysAt` (when) and `extraDays` (how many) for days given by hand, so the date can be told |
| 19 refused receipt | Yes | `removeHeldWords` in ui/offline.tsx |
| 20 reach line | Two pages, not three | **Measurements is left out.** It is a card on ONE member's page. "12 members ... can see this" beside Asha's body numbers would be false, and would frighten |
| 36 Couple and family | Yes, still visible | D36 |
| 37 assistant's profit | Yes | D37 |
| 38 discount above the price | Yes, and three more numbers of the same type | D38 |

## D9. One contact line (line 9)

**ui/SupportLine.tsx**, new `WriteToMettleUp({ center = false }: { center?: boolean })`, under `SupportLine`, which does not change:
- a `div` with `data-testid="write-to-mettleup"`, `display: 'grid'`, `gap: space.md`, `justifyItems: center ? 'center' : 'start'`;
- in it `<SupportLine center={center} />` (the words "Need help? Email MettleUp at" and the e-mail link exist, with Hinglish), then `<Button variant="ghost" onClick={() => navigate('/feedback')}>` with B1. `Button` from './kit', `navigate` from './router'.

No phone number is shown: there is none that the owner chose.

**Five boxes get the new part** (each is a page with nothing else to do):

| Place | New words | The part |
| --- | --- | --- |
| branches/BranchesCard.tsx, `if (!serverReady)` | Branches are not switched on for your gym yet. Write to MettleUp to switch them on. | `<WriteToMettleUp />` under the `p` |
| logic/trainerSchedule.ts `TRAINER_WORDS.missingBody` | ... Nothing you do here is saved. Write to MettleUp if you want it for your gym. | ui/screens/Trainers.tsx: `action` = `<WriteToMettleUp center />` when `msg.id === 'trainers-not-ready'`; "Try again" stays for `retry` |
| machines/entryMachineAdmin.ts `ENTRY_WORDS.missingBody` | ... Nothing you do here is saved. Write to MettleUp if you want it for your gym. | ui/screens/EntryMachines.tsx: the same when `view.testId === 'entry-not-ready'` |
| ui/screens/PayMettleUp.tsx, `notLive` | To pay now, write to MettleUp and we will send you the payment details. Your gym keeps working as it is. | `action` of the EmptyState |
| ui/screens/PayMettleUp.tsx, `!data.payTo` | MettleUp has not added its payment details here yet. Write to MettleUp to pay. Your gym keeps working as it is. | `action` of the EmptyState |

**Ten short lines get words only** (they stand in an error line or in a small text; "Help and feedback" is a name in the menu):

| Place | New words |
| --- | --- |
| branches/BranchProvider.tsx `branchFailWords` | Branches are not switched on for your gym yet. Write to MettleUp from Help and feedback. |
| branches/logic.ts `TOO_MANY` | You already have 10 branches, the most for now. Write to MettleUp from Help and feedback if you need more. |
| brand/brandLogic.ts `brandErrorWords` | Branding isn’t ready for your gym yet. Write to MettleUp from Help and feedback to switch it on. |
| logic/billing.ts `TOO_MANY` | Too many tries today. Try again tomorrow, or write to MettleUp from Help and feedback. |
| logic/payMettleUp.ts, "Not confirmed" | ... Check the reference number and send it again, or write to MettleUp from Help and feedback. |
| logic/payMettleUp.ts `NOT_OPEN` | Paying here is not available yet. To pay, write to MettleUp from Help and feedback. |
| machines/entryMachineAdmin.ts `DUPLICATE_SERIAL` | This machine is already added to a gym. Write to MettleUp from Help and feedback, and we will check it. |
| machines/entryMachineAdmin.ts `TOO_MANY` | You can add up to 10 machines. Write to MettleUp from Help and feedback if you need more. |
| assistant/api.ts `PAUSED_WORDS` and the same constant in deploy/panel/assist.js | AI answers are paused for your gym. Write to MettleUp from Help and feedback to turn them back on. |
| ui/screens/PayMettleUp.tsx, under the price | The price for one branch. More than one branch? Write to MettleUp from `<Link to="/feedback">Help and feedback</Link>` for your total before you pay. (`Link` from '../router', the style of the link in ui/screens/WebPage.tsx, "Your page address") |

The paused line has Hinglish today: in lang/hinglish.ts its old key goes and the new one comes, "Aapke gym ke AI jawab abhi band hain. Phir chalu karwane ke liye Help aur feedback se MettleUp ko likho." The other 14 texts are English only today, like the whole functions and pages they stand in. They stay so. The shared part has Hinglish.

| State | What happens |
| --- | --- |
| Owner | All of them. "Open Help and feedback" opens that page; the e-mail link opens the mail app |
| Front desk, trainer | Trainers and Entry machines: `canOpen` (auth/permissions.ts) lets both roles open /trainers, /settings/entry and /feedback, and the card "Entry machines" in Settings shows to everyone. Pay MettleUp and Branding stay the owner's |
| No internet | Only the box in Settings, "Branches", can be seen: the pages Trainers, Entry machines and Pay MettleUp show their own "needs the internet" page (`offlinePage` in CrmApp.tsx). In that box the e-mail link works, and "Open Help and feedback" opens the page that says it needs the internet, as today |
| 360 px | The e-mail address may wrap (`overflowWrap: 'anywhere'`), nothing goes off the screen |
| Demo gym, gym in one browser | These boxes never show: they need a gym that is online. The demo gym has no Help and feedback in its menu |

## D10 and D16. Help words (lines 10 and 16)

deploy/panel/helpArticles.js. Limits in helpArticles.test.mjs: 120 words for one text, all texts under 46,500 letters. Now 46,489. After these edits **46,485**, counted by script. No new name stands in double quotes: HQ's instructions carry each quoted name and have their own limit (deploy/hq/english.test.mjs).

| Article | Old | New | Letters | Why no fact is lost |
| --- | --- | --- | --- | --- |
| join-online-admin | `to become members from a phone or a computer, with no app. ` | `to become members with no app. ` | -28 | The title says "on a phone or a computer" |
| join-online-admin | `They pay online on the page or at the desk.` (no space after it) | `They pay at the desk. ` | -21 | **Line 10.** JOIN_PAY is off. When it goes on, the article `join-pay-online-admin` appears and says that people can then pay there |
| renew-or-take-payment | `type the amount in "Received now"` | `type the full or part amount in "Received now"` | +13 | **New fact: part payment.** The next sentences already tell how the rest is collected |
| branding-logo-colours | `Branding puts your logo and colours in the MettleUp app your members use. Only the owner can change it. ` | `Only the owner can change it. Each branch has its own look. ` | -44 | The title says it. **New fact: line 13** |
| gym-settings-admin | `It has three tabs. ` | (gone) | -19 | The three tabs are named right after it |
| gym-settings-admin | `Tap "Save details". ` | `Tap "Save details". Below it you can add a branch. ` | +31 | **New fact: branches** |
| send-messages-to-members | `The Reminders tab shows the automatic reminders.` | `The Reminders tab shows automatic reminders. App limits: 10 messages a day; offers and events 1 a day, 3 a week.` | +64 | **New fact: limits** (shop/messages.ts `DAY_MAX` 10, `OFFERS_A_DAY` 1, `OFFERS_A_WEEK` 3) |

Three new articles were not taken: there is room for facts, not for articles. The 15 free letters stay free. The lines of part A need no help words. If a letter count goes red because another change used the room, drop the edits marked "limits" and "branches", in this order; line 10 always stays.

## D11. "Fully paid" (line 11)

No sum changes. Whether money of a cancelled plan is still a due is a rule that stands (`isChased` in logic/membership.ts).
1. ui/forms/CollectPaymentSheet.tsx, `owing.length === 0`: the `strong` and the sentence become one text, B2. The R-1202 error before it stays.
2. ui/screens/Money.tsx, Dues, `rows.length === 0`: title "No dues" stays, body B3.
3. ui/OwnerNumbers.tsx `ListEmpty` 'owed': title "Nobody owes money" stays, body B4 (B3 there would say the title twice).
4. ui/screens/MemberDetail.tsx, tile "Dues": above the return, `const mine = snapshot.memberships.filter((m) => m.memberId === memberId); const allPaid = mine.some((m) => !m.cancelled) && !mine.some((m) => m.cancelled && unpaidForMembership(m, snapshot.payments) > 0);` and the last word of `sub` becomes `allPaid ? 'Fully paid' : t(B5)`.
5. The titles "No dues" and "Nobody owes money" go through `t()` too, so that one box is in one language: B25 and B26. ui/screens/Money.tsx and ui/OwnerNumbers.tsx import `t` from '../../lang/lang' and '../lang/lang'.

| State | What happens |
| --- | --- |
| A member with an unpaid cancelled plan and nothing else | Collect payment: B2. Member page: B5. Never "fully paid" |
| A member who never bought a plan, or has only cancelled plans | Member page: B5. Nothing was paid, so "Fully paid" is not said |
| At least one plan that is not cancelled, all paid, and no unpaid cancelled plan | Member page: "Fully paid", as today |
| A booked plan that is not paid | As today: the sheet lists it, the tile says "Booked, not started" |
| Front desk, trainer | The same words; Dues and Collect payment are open to them |
| No internet, demo gym | The same; the words come from what is on the device |

## D13. Branding with branches (line 13)

brand/BrandingScreen.tsx, `BrandingForm`: `const { multi } = useBranches();` (branches/context.tsx). Straight above the row with "Save": when `multi`, `<p data-testid="brand-branch-line">` with B6, `{branch}` = `gymName` (each branch has its own name), 13 px, `color.inkSecondary`, margin 0. One branch: nothing. The words are true on a phone too: `CompactHeader` (ui/AppShell.tsx) draws the branch list (`BranchSwitch`, compact) in the bar that stays at the top of the screen, and on a computer it stands at the top of the side menu. `savedWords` stays. Branding is the owner's page; the front desk and trainers cannot open it.

## D14. GST words (line 14)

1. logic/expenses.ts, new PURE `gstInDays(payments: readonly Payment[], from: DateISO, to: DateISO, gymGstin: string | null): boolean`: true when a payment that is not `voided`, with `paidOn` from `from` to `to` (both days in), has `gstAppliesTo(p.gstinAtSale === undefined ? gymGstin : p.gstinAtSale)` (logic/gst.ts). It is the rule of the receipt (`buildReceiptDoc` in logic/receiptDoc.ts): the number the gym had when the money was taken; an old record without the field uses the number of today; `null` means there was no number.
2. ui/screens/Expenses.tsx: `const { from, to } = monthBounds(month); const gst = gstInDays(snapshot.payments, from, to, snapshot.gym.gstin);`. Tile "Profit", `sub`: a loss and GST: B8; a loss: B27; GST: B7; else nothing. All through `t()` (import it from '../../lang/lang'). `monthSummary` does not change.
2b. assistant/answer.ts, case 'profit': when `gstInDays(s.payments, r.from, r.to, s.gym.gstin)`, a last row `plainRow('gst', 'GST', line(B7))`. After a loss too: the head says "Loss" already.
3. logic/settingLines.ts: `gstin` = B9, `gstinBranch` = B10. In lang/hinglish.ts the two old keys go, the two new ones come. Each is one sentence under 150 letters, as test/crm/settingLines wants.

| State | What happens |
| --- | --- |
| Owner, GST money in the month | B7 or B8 under Profit; the assistant's profit card has the row "GST" for its own days |
| An old payment with no `gstinAtSale` | The GST number of today decides, as on its receipt |
| Owner, no GST number, or a month before he had it | No line |
| Front desk, trainer | They cannot open Expenses. In Settings they read B9 where they read the old line |
| No internet, demo gym | The same; the demo gym has no GST number |

## D15. Two sums (line 15): the name only

logic/businessGrowth.ts: `metricLabel('money')` = "Fees collected"; `summaryLines`: "Fees collected: about the same each month" and "Fees collected: up/down ...% a month"; `GROWTH_CSV_HEADERS`: "Fees collected (INR)"; the comment at the top. logic/weekSummary.ts: "Fees collected: ₹...". Nothing reads the Excel file back ("Add old records" is typed by hand). English only, as both files are. The page "Your growth" and the Monday summary are the owner's.

In the AI Assistant the word "Collected" is used for fees and, in the profit, for fees and shop. assistant/answer.ts: the head of 'by_method' and 'total' becomes B18, the head of 'by_plan' B19, and the row 'collected' of `weekSummary` gets the label "Fees collected" (row labels are English there). In lang/hinglish.ts the keys 'Collected {when}' and 'Collected {when}, by plan' go, the new ones come. The row "Collected" of the profit card stays: it is the sum of both. Neither test/crm/assistant nor e2e/assistant-uat.spec.mjs reads one of the old heads.

The tile "Collected" on the Money page stays on purpose: that page is about receipts only, and its tile says "{n} receipts" below.

## D18. Friend reward given by hand (line 18): a question, never a block

Free days are the gym's money. Three things are repaired: the owner is asked when he gave days by hand; two desks can never give the same thank-you twice; two friends with one name each count.

**The mark.** `friendRewardReason(friendName: string, enquiryId: string)` = "Reward - Bring a friend: Ravi Kumar #a1b2c3". The six characters are the last six of the enquiry id with everything but letters and digits taken out (`enquiryId.replace(/[^A-Za-z0-9]/g, '').slice(-6)`; an id of the server is "friend-" and 32 of 0-9 and a-f). A name can be the same or can be corrected later; the id cannot. The line in the notes reads "+7 days (Reward - Bring a friend: Ravi Kumar #a1b2c3): 2026-11-30 -> 2026-12-07"; `extensionLine` reads it as before.

**logic/referrals.ts**, all PURE:
1. `friendMarkIn(reason: string): string | null` = the six characters of `/^Reward - Bring a friend: .* #([A-Za-z0-9]{1,6})$/`, else null.
2. `alreadyRewarded(memberships, enquiries, memberId, e: Pick<Enquiry, 'id' | 'name'>): boolean`: true when a plan of the member (cancelled too, as today) has a line whose reason has the mark of `e.id`. An old line without a mark, "(Reward - Bring a friend: {name}):", counts only when no other enquiry with `status` 'joined' and a referral of the same member has the same name (spaces tidied, capital letters do not matter).
3. `daysByHand(memberships, enquiries, e, memberId, since: number): ByHand | null`, with `export interface ByHand { days: number; at: number | null; membershipId: string }`. For each plan of the member that is not cancelled, not PT, and has a number in `extraDaysAt` that is `>= since - 3_600_000` (one hour for a slow clock, as `handPauseFor` in logic/planRequests.ts):
   - `lines` = the lines of `notes` that `extensionLine` reads, without `SERVER_REWARD` (export it from logic/membership.ts): the server leaves `extraDaysAt` alone.
   - `hand` = the lines that can be a thank-you. OUT are: "Freeze", "Freeze - medical", "Freeze - travel"; a reason with "app #"; every "Reward - Bring a friend" line. IN is all else: "Gift - extra days", "Freeze - brought Ravi" (typed under "Freeze – Other"), the owner's own words from the AI Assistant, "extra days". One exception is IN too: an old "Reward - Bring a friend: {this name}" line without a mark while another joined enquiry has the same name, because nobody can tell for which of the two it was.
   - Take out what already answered another friend: for each other enquiry whose `rewardGiven` names this plan, and for which no line with its own mark stands on the plan (so it was "Yes, it is done", or an old gift): one line with the same number of days goes, first an old line with that friend's name, else the newest line of `hand`.
   - `pick` = the last line that is left; none: skip the plan. `at` = `extraDaysAt` when `pick` is the last of `lines`, else null: only the last line has a date. `days` = `pick.days`.
   A pick with a date wins over one without; then the newest `extraDaysAt`.
4. `friendReward`: `enquiries` joins the `Pick` of the snapshot. 'ready' gets `byHand: ByHand | null` and `reason: friendRewardReason(e.name, e.id)`. `since` = the later of `e.createdAt` and `createdAt` of the friend's member record (`e.memberId`), so a member who came back after years does not bring old days up. `alreadyRewarded(...)` true: `byHand: null`.
5. `withoutFriendMark(notes: string): string`: for each line, `line.replace(/^(\+\d+ days \(Reward - Bring a friend: .*) #[A-Za-z0-9]{1,6}(\): )/, '$1$2')`.

**data/local.ts** (the cloud copy runs the same code again on the newest records when another desk saved first)
6. `extendMembership`, beside the check of "app #": `const friend = friendMarkIn(reason)`; when it is set, find the enquiry `e` in `db.enquiries` whose id gives this mark and whose referral names this member. When `e` has a `rewardGiven`, or `alreadyRewarded(db.memberships, db.enquiries, membership.memberId, e)`: return the plan as it is; no day is added.
7. `updateEnquiry`: when the stored enquiry has a `rewardGiven` and the patch brings another one, the stored `referral` stays. The first answer counts.

**ui/screens/Enquiries.tsx**
8. `giveFriendReward(..., byHand: ByHand | null = null, freshSnapshot)` returns `Promise<ThankResult>`, `type ThankResult = { kind: 'added'; days: number; to: string } | { kind: 'already' }`. With `byHand`: no `extendMembership`; `rewardGiven: { days: byHand.days, membershipId: byHand.membershipId, on: byHand.at === null ? today : dateISOFromEpoch(byHand.at) }`. Without: as today, with the new `alreadyRewarded`. Then it reads `await freshSnapshot()` (store.tsx): when `alreadyRewarded` is true there, 'added' with the days of that line and `endsOn` of that plan now; else 'already'. When this read fails, the answer is what this desk did itself: 'added' with `r.days` and `r.newEnd`, or 'already' with `byHand`.
9. `ThankSheet`: `onGive: (byHand: ByHand | null) => Promise<ThankResult>`; both places that draw it (`EnquiriesScreen` and `MakeMemberFlow`) hand it on. Above the first early return: `const [byHand] = useState(() => (reward.kind === 'ready' ? reward.byHand : null));`, read once, so the words do not change while a save runs.
10. When `byHand` is set, the question is the first line, bold: B11 (B11b for 1 day) with a date, B11c (B11d) without. The footer has "Not now", B12 (ghost, `onGive(byHand)`) and B13 (B13b for 1 day, `onGive(null)`), the last two with `wrap`, `needsInternet` and `disabled={busy}`. Without it the footer is as today.
11. After the save: 'added' shows the title and the sentence of today with the days and the day of the answer; 'already' shows the title B14 and B15. The same close button for both.
12. All words of the sheet and of `rewardNote` go through `t()`: B28 to B44b. English does not change by one letter.

**Where the notes of a plan are shown, and the mark**

| Place | The mark |
| --- | --- |
| Member page, history of a plan | Not there already: `historyLine` (logic/membership.ts) writes "Extended free by 7 days (reward): ..." with no reason |
| Receipt, printed or sent; the receipt page behind the private link | Not there already: `extensionWords` and supabase/migrations/0177 keep only the first word, "Reward" |
| Receipt, box "Only your staff see this part" | Shows the raw note. ui/screens/Receipt.tsx: `const note = withoutFriendMark(ms?.notes ?? '').trim() || null;` |
| "Download all your gym's data", sheet "Memberships", column "Notes" | Shows the raw note. logic/gymExport.ts: `m.notes ? withoutFriendMark(m.notes) : m.notes` |
| The full copy as JSON in that download | Keeps it: it is "exactly what MettleUp holds" |
| Member app, WhatsApp, AI Assistant | They never get the notes of a plan |

The server and the copy for work without internet take the text as it is: notes are free text for both.

| State | What happens |
| --- | --- |
| Owner gave days by hand after the friend joined, as a gift, as "Freeze – Other" with his words, or by the AI Assistant | The question with the date. "Yes": no day is added, the enquiry says "{by} got {n} free days for this friend." and the button is gone |
| "No" | The days are added as today, one time |
| Two friends, 5 days by hand, first friend "No" | The second friend still gets the question, without a date (B11c), because the last line is now our own |
| Two friends, 5 days by hand, first friend "Yes" | The second friend gets no question about the same 5 days |
| Days by hand, then a freeze on the same plan | The question without a date |
| Days given more than one hour before the friend joined, and none after; "Freeze - medical", "Freeze - travel", "Freeze"; an approved pause; a prize of an offer or a challenge | No question, as today |
| Days given before 23 Dec 2026, or by the server | No `extraDaysAt`: no question, as today |
| Two desks tap "Give 7 free days" at the same time | 7 days, one time. Both read the same last day |
| One desk "Yes, it is done", the other "No, give 7" | The first save counts. The other desk then reads what was really done (B14 and B15, or the added days) |
| Two friends with one name | Each has a mark of his own, so each can be thanked |
| An old line without a mark | One joined friend with this name: it counts as given. Two: the question |
| A panel tab from before this change gives the days | It writes the old line and marks the enquiry; the new panel reads both. Only if such a tab does not see the enquiry's answer yet can it add days again, as today; it goes when the tab is loaded again |
| Front desk, trainer | They have no such button (`can('freeze')`), as today |
| No internet | The buttons are grey (`needsInternet`), as today |
| 360 px | Three buttons wrap under each other |
| Demo gym, gym in one browser | The same; data/local.ts keeps the same fields |

## D19. "Remove from this device" (line 19)

ui/offline.tsx `removeHeldWords`: `MemberHeld` also picks `hasReceipt` and `memberMissing`. After today's words, one of these, or nothing:
- `h.hasReceipt && !h.memberMissing`: " The member may have this receipt. Tell them, or tap “Save as cancelled receipt” instead." That button stands beside the question already.
- `h.moneyWithIt`, or `h.hasReceipt && h.memberMissing`: " The member may have a receipt for this money. Tell them first."

English only: the whole bar is English, and half a question in Hinglish is worse. Only the owner has the button; the front desk and trainers do not see it. No internet: the question is the same, nothing is sent. The demo gym sends nothing, so it has no such bar.

## D20. Reach line on Diet plans and Workout plans (line 20)

"They can see this." is not true for a plan: only those it is sent to see it. The line under it on both pages says already when a member sees a plan, so here only the count stands.
1. logic/appReachWords.ts: fourth argument `plans = false`. When `count > 0` and `plans`, the answer is `joined` alone ("5 members have joined your gym in the MettleUp app."). With 0 members the words stay ("... so nobody sees this now ...").
2. ui/AppReachLine.tsx: prop `plans?: boolean`, given on. (`get` and `saved` stay as they are; both files have open edits of the lane manager, so read them again first.)
3. ui/screens/DietPlans.tsx, straight above the `p` with `MEMBERS_SEE_DIET` in the list page (not in the builder and not on the member page): `<AppReachLine plans margin={`0 0 ${space.xs}px`} />`.
4. ui/screens/WorkoutPlans.tsx `WorkoutPlansScreen`, straight above the `p` with `membersSeeIt(online)`: the same.

| State | What happens |
| --- | --- |
| Owner, front desk, trainer who can open the page | The line; a count only, no names. The front desk reads the list of app members today already |
| Loading, no internet, gym not online, demo gym with no shop | No line (`null`). Without internet both pages show "needs the internet", as today |
| 0 members | The line that nobody has joined, and where "Invite members" is |
| 1, 12, 1,000 members | Only the sentence with the count |

## D36. Hide the ready message "Couple and family" (line 36)

**The yes: FOUND, recorded on 3 Dec 2026, 14:16 UTC**, in docs/changes/R-859.json (`owner_decision`): "Q5 = A (hide), his words "for the family discount though let's put that in the backlog to be built later"". Before that he had asked for an explanation of the message, and it was asked again. Tracker row F314 has told him since then: "The ready Broadcast message "Join together and save" is hidden now, because no sale screen can give the discount it promises." No later word takes it back. **Read this too:** his quoted words speak of the discount, not of hiding. "A (hide)" is the note of the chat. So the owner summary names the removal in its own sentence, and his yes to this change covers it.

It was never done: `BROADCAST_TEMPLATES`, id `family`, still shows under Messages & offers, "Offers". The two functions below are the ones the later family discount uses again (family-discount/tasks.md, section 0), so no field `hidden` is added.
1. logic/messageTemplates.ts, after `templatesIn`, two pure functions; no word of a message changes, and `templatesIn` and `templateById` stay as they are:
   - `readyTemplates(group: TemplateGroup, family: boolean): Template[]` = `templatesIn(group).filter((t) => family || t.id !== 'family')`;
   - `readyTemplateById(id: string | null | undefined, family: boolean): Template | null` = null for 'family' when `family` is false, else `templateById(id)`.
2. shop/MessagesSection.tsx: `opening = readyTemplateById(startWith, false)`; the buttons come from `readyTemplates(group, false)`; the import `templatesIn` goes. The old address /messages/family then opens the page on "Gym news" with nothing picked.

A planned message keeps its own words on the server (title and text, not the id), so it still goes out and still shows under "Sent in the app". The AI Assistant takes only `bothTitle` from this file. Only the owner can open Messages & offers. The other five offers stay. Not in What's new.

## Words B

| No | English | Hinglish |
| --- | --- | --- |
| B1 | Open Help and feedback | Help aur feedback kholo |
| B2 | {name} owes nothing now. | {name} ka abhi kuch baaki nahi hai. |
| B3 | Nobody owes money now. | Abhi kisi ka paisa baaki nahi hai. |
| B4 | Members who still have to pay will show here. | Jin members ke paise baaki hain, woh yahan dikhenge. |
| B5 | Nothing due now | Abhi kuch baaki nahi |
| B6 | This look is for {branch} only. To change the look of another branch, first open that branch at the top of the screen. | Yeh look sirf {branch} ke liye hai. Doosri branch ka look badalne ke liye, pehle screen ke upar se woh branch kholo. |
| B7 | Includes the GST you collected | Isme aapka liya hua GST bhi hai |
| B8 | Spent more than collected. Includes the GST you collected | Kamai se zyada kharcha hua. Isme aapka liya hua GST bhi hai |
| B9 | If your gym is registered for GST, this number shows on your receipts, and your prices then include GST. | Agar aapka gym GST mein registered hai, toh yeh number aapki receipts par dikhta hai, aur tab aapke prices mein GST shaamil hota hai. |
| B10 | If this branch is registered for GST, this number shows on its receipts, and its prices then include GST. | Agar yeh branch GST mein registered hai, toh yeh number iski receipts par dikhta hai, aur tab iske prices mein GST shaamil hota hai. |
| B11 | {by} got {n} extra days on {date}, after {friend} joined. Was that the thank-you for {friend}? | {friend} ke judne ke baad, {date} ko {by} ko {n} extra din mil chuke hain. Kya woh {friend} ko laane ka thank-you tha? |
| B11b | {by} got 1 extra day on {date}, after {friend} joined. Was that the thank-you for {friend}? | {friend} ke judne ke baad, {date} ko {by} ko 1 extra din mil chuka hai. Kya woh {friend} ko laane ka thank-you tha? |
| B11c | {by} also got {n} extra days by hand. Was that the thank-you for {friend}? | {by} ko {n} extra din aur bhi diye gaye hain. Kya woh {friend} ko laane ka thank-you tha? |
| B11d | {by} also got 1 extra day by hand. Was that the thank-you for {friend}? | {by} ko 1 extra din aur bhi diya gaya hai. Kya woh {friend} ko laane ka thank-you tha? |
| B12 | Yes, it is done | Haan, ho gaya hai |
| B13 | No, give {n} free days | Nahi, {n} free din do |
| B13b | No, give 1 free day | Nahi, 1 free din do |
| B14 | Marked as given | Diya hua mark ho gaya |
| B15 | {by} already got the days for {friend}. No more days were added. | {by} ko {friend} ke liye din pehle hi mil chuke hain. Aur din nahi jode gaye. |
| B17 | {amount} (fees {fees} + shop {shop}) | {amount} (fees {fees} + shop {shop}) |
| B18 | Fees collected {when} | {when} ka fees collection |
| B19 | Fees collected {when}, by plan | {when} ka fees collection, plan ke hisaab se |
| B20 | Shop orders are not loaded yet, so they are not counted. | Shop ke orders abhi load nahi hue hain, isliye woh isme nahi gine gaye. |
| B21 | Only the newest 300 shop orders are counted. | Sirf sabse naye 300 shop orders gine gaye hain. |
| B22 | The discount cannot be more than the plan price of {price}. | Discount plan ke daam {price} se zyada nahi ho sakta. |
| B23 | The joining fee for a new member is {fee}. Only the owner can remove it. | Naye member ki joining fee {fee} hai. Ise sirf owner hata sakte hain. |
| B24 | Amount received is more than the total. | Li hui rakam total se zyada hai. |
| B25 | No dues | Kuch baaki nahi |
| B26 | Nobody owes money | Kisi ka paisa baaki nahi |
| B27 | Spent more than collected | Kamai se zyada kharcha hua |
| B28 | Thank {by} | {by} ko thank-you |
| B29 | Free days | Free din |
| B30 | Free days added | Free din jud gaye |
| B31 | {by} got {n} free days. Their plan now ends on {day}. | {by} ko {n} free din mile. Unka plan ab {day} ko khatam hoga. |
| B31b | {by} got 1 free day. Their plan now ends on {day}. | {by} ko 1 free din mila. Unka plan ab {day} ko khatam hoga. |
| B32 | There are no free days to give for this friend. | Is dost ke liye dene ko koi free din nahi hain. |
| B33 | Give {n} free days | {n} free din do |
| B33b | Give 1 free day | 1 free din do |
| B34 | {friend} joined. {by} invited them from the MettleUp app. | {friend} jud gaye hain. {by} ne unhe MettleUp app se bulaya tha. |
| B35 | {by}’s plan ends on {end}. With {n} free days it ends on {newEnd}. | {by} ka plan {end} ko khatam hoga. {n} free din ke saath yeh {newEnd} ko khatam hoga. |
| B35b | {by}’s plan ends on {end}. With 1 free day it ends on {newEnd}. | {by} ka plan {end} ko khatam hoga. 1 free din ke saath yeh {newEnd} ko khatam hoga. |
| B36 | You set these free days in Settings → Member app. If you tap Not now, you can still give them later from this enquiry. | Yeh free din aapne Settings → Member app mein set kiye hain. “Abhi nahi” dabane par bhi aap baad mein isi enquiry se de sakte hain. |
| B37 | Could not add the free days. Try again. | Free din nahi jude. Phir try karo. |
| B38 | Open {friend} | {friend} ka page kholo |
| B40 | {by} got {n} free days for this friend. | {by} ko is dost ke liye {n} free din mile. |
| B40b | {by} got 1 free day for this friend. | {by} ko is dost ke liye 1 free din mila. |
| B42 | {by} is not on your member list, so the {n} free days cannot be added here. | {by} aapki member list mein nahi hain, isliye {n} free din yahan nahi jud sakte. |
| B42b | {by} is not on your member list, so the 1 free day cannot be added here. | {by} aapki member list mein nahi hain, isliye 1 free din yahan nahi jud sakta. |
| B44 | {by} has no plan running, so there is nothing to add the {n} free days to. Add them by hand when {by} renews. | {by} ka koi plan nahi chal raha, isliye {n} free din jodne ke liye kuch nahi hai. Jab {by} renew karenge, tab inhe haath se jodo. |
| B44b | {by} has no plan running, so there is nothing to add the 1 free day to. Add it by hand when {by} renews. | {by} ka koi plan nahi chal raha, isliye 1 free din jodne ke liye kuch nahi hai. Jab {by} renew karenge, tab ise haath se jodo. |

"Not now" and "Close" have their Hinglish already.

`{date}` = `formatDay(dateISOFromEpoch(at))`. B7, B17, B18, B19, B20 and B21 also go through the assistant's `line()`. The numbers B16, B39, B41 and B43 are not used. Before the build, read them once with the member-words skill; a change of a word goes into this table first.

## Impact map B

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `SupportLine` | Welcome, sign-in | still works: the sign-in page shows the e-mail as before | e2e launch-uat (U1 "Need help? Email MettleUp at") |
| brandErrorWords, branchErrorWords, entryErrorWords, payErrorWords, `TRAINER_WORDS`, `ENTRY_WORDS` | Branding, Branches, Entry machines, Pay MettleUp, Trainers | still works: each other refusal keeps its words | test/crm brand (its line 140 changes), branches, payMettleUp, trainerSchedule, machines/entryMachineAdmin; e2e pay-mettleup-uat, entry-uat, trainers-uat, branches |
| Help texts | AI help answers, help pages, HQ's rewrite | still works: AI help answers "how do people join" | deploy/panel helpArticles, help, helpPages, switches; deploy/hq english |
| `CollectPaymentSheet` | Member page, Money | still works: "never 'no dues' after a save that is not sure" | e2e desk-small-truths (line 365 reads "has no dues" as absent: stays true) |
| `PAUSED_WORDS` | AI Assistant, the panel server | still works: "no credits left" and the day's limit keep their words | test/crm hinglish, assistant; deploy/panel assist |
| Tile "Dues" | Member page | still works: "Fully paid" after the last payment | e2e money, owner-sell, import, storage, desk-day-fixes, desk-money-parts, desk-money-true, desk-request-parts, pass, dues |
| `StatTile` Profit | Expenses | still works: a loss says "Spent more than collected" | e2e desk (lines 161 to 207) |
| `SETTING_LINES` | Settings, branches | still works: one sentence and Hinglish for each line | test/crm settingLines, hinglish; e2e gst |
| `metricLabel`, `GROWTH_CSV_HEADERS` | Your growth, print page, Excel | still works: every column keeps its place | test/crm businessGrowth, e2e growth |
| `weekSummary` text | Monday summary on Today | still works: it goes to WhatsApp with one tap | test/crm launchFixes, e2e launch-uat |
| `friendReward`, `ThankSheet`, `rewardNote` | Enquiries, Today "Joined online" | still works: "Give 7 free days" with no question when nothing was given by hand | test/crm referrals; e2e friend-uat, friend-live-uat |
| `extendMembership` in data/local.ts | "Freeze / extra days", approved pauses, the assistant, gym and app rewards | still works: two gifts of 7 days by hand on one day are both added; a pause is added once | test/crm local, freezeDays, planRequests, requestDoneByHand |
| `updateEnquiry` in data/local.ts | Every change of an enquiry | still works: Approve of a request that another desk handled is refused | test/crm local, cloud |
| `withoutFriendMark` | Staff box under a receipt, the gym's Excel file | still works: every other note stands there word for word | test/crm referrals, gymExport; e2e receipt, gymdata |
| `extraDaysAt` (read only) | Pause requests, "Who stopped coming" | still works: a pause asked in the app still asks its question | test/crm requestDoneByHand |
| `removeHeldWords` | The bar at the top | still works: a plan without money keeps its words | test/crm offlineMoneySaid, offlineReview; e2e offline-money-said, desk-request-parts |
| `appReachWords`, `AppReachLine` | Branding, Automatic reminders, Challenges, Gym timings | still works: these four keep their words | test/crm deskSmallTruths; e2e desk-small-truths, reminders, timings |
| Diet plans, Workout plans | Sending a plan | still works: a plan is made and sent | test/crm dietPlans, workoutPlans; e2e body, workoutcode |
| `readyTemplates`, `readyTemplateById` | Messages & offers | still works: the other offers, and a planned message goes out | test/crm messageTemplates; e2e messages, desk-lists-and-amounts, offers |
| `useSale`, `validateSale` | Sell, Renew, Add member, a request or enquiry made a member, Approve and the assistant (`validateSale` only) | still works: a discount as big as the price sells the plan free; a higher price is asked about once | D38 |

## D37. The assistant's profit counts the shop (line 37)

**True in the code.** logic/expenses.ts `monthSummary` has a fourth value, the shop orders. ui/screens/Expenses.tsx:73 gives it (`orders` of `useShop()`). assistant/answer.ts, case 'profit', does not. So with a shop the assistant says a smaller profit, or a loss, and its button "See all" opens a page with another number. The stock bought for the shop is counted as spent in both.

**logic/expenses.ts**, new, PURE, exported: `shopTakingsP(orders: readonly ShopTakings[], from: DateISO, to: DateISO): Paise`: the sum of `totalP` of the orders with `status` 'collected' and the day of `updatedAt` (`dateISOFromEpoch`) from `from` to `to`, both days in. `monthSummary` uses it for its `shopP` with the first and the last day of the month. No number of the Expenses page changes.

**The newest 300 orders.** The server gives only those (`owner_orders`, supabase/migrations/0002_shop.sql). logic/expenses.ts, new, PURE: `shopOrdersCut(orders: readonly { createdAt: number }[], from: DateISO): boolean`: true when there are 300 or more and the day of the oldest `createdAt` is after `from`. ui/screens/Expenses.tsx, tile "Collected": when `shopOrdersCut(orders, monthBounds(month).from)`, `sub` is today's text (when there is one), ". " and B21, or B21 alone. A higher limit needs the database: rows.md, second batch.

**assistant/answer.ts**
1. `AnswerData` gets `shopOrders?: readonly (ShopTakings & { createdAt: number })[]` ("Orders of the gym's shop; left out = none.") and `shopOrdersKnown?: boolean` ("false: the shop has not answered yet; left out = known.").
2. Case 'profit': `const orders = d.shopOrders ?? [];` The whole month gives `orders` to `monthSummary` as the fourth value. Other days: `shopP = shopTakingsP(orders, r.from, r.to)`, `collectedP = sum.netP + shopP`, `profitP = collectedP - spentP`.
3. The row "Collected": when `shopP` is over 0, the value is B17 in place of the bare sum.
4. After the row "Spent": when `d.shopOrdersKnown === false`, `plainRow('shop-note', 'Shop', line(B20))`; else when `shopOrdersCut(orders, r.from)`, the same row with B21. The row "GST" (D14) stands last.
5. The other answers (total, by plan, by method) keep their sums: they are about fees, and each opens the Money page. Their heads say "Fees collected" (D15).

**assistant/ui/useAssistantData.ts**: `const { now, orders, ordersLoaded, cloud } = useShop();`, `shopOrders: orders` and `shopOrdersKnown: cloud === null || ordersLoaded` in the answer data; all three join the list of the `useMemo`. `ordersLoaded` (shop/ShopProvider.tsx) turns true with the first answer and stays true when a later read fails, so orders read once count as known. A gym with no shop server (`cloud` null) has no orders to wait for. **assistant/ui/TodayAiCard.tsx**: no change (it builds ideas, never a profit).

B17, B20 and B21 stand in "Words B".

| State | What happens |
| --- | --- |
| Owner, a gym with shop orders handed over | Profit = fees + shop - spent, the same number as the Expenses page |
| Owner, a gym with no shop, or no order handed over | As today, no word about a shop |
| Orders not read yet | The fees only, and the row B20. The card keeps the numbers of the moment it was asked, so the row must say it |
| No internet | The AI Assistant is closed ("needs the internet"). Expenses shows what the device has, as today |
| 300 orders or more, and the oldest is younger than the first asked day | The sum of those that are there, and B21 on the card and on Expenses |
| An order that is new, ready or cancelled | Not counted, as on the Expenses page |
| "Profit from 1 Nov to 10 Nov" | The shop orders handed over on these days count too |
| Front desk, trainer, demo gym | No assistant there. Nothing changes |

Still works: the Expenses page (test/crm/expenses.test.ts, not edited); the sums of the assistant's fee answers (answer.test.ts, old cases not edited); a gym without a shop (the old profit row in answer.test.ts, ₹13,300, not edited).

## D38. A number that cannot be saved changes the total and the UPI QR (line 38)

**True in the code.** ui/forms/SellMembershipSheet.tsx `useSale`: `priceP = baseP - discountP` goes under 0, and `CollectOnline` gets `totalP`. ₹500 off a ₹100 plan with a ₹500 joining fee shows "Total to pay ₹100" and a QR for ₹100. Only `check()` refuses it, at "Next". The member can pay a wrong sum before that. Three more boxes have the same fault:

| Box | Today |
| --- | --- |
| Joining fee | The front desk types less than the fee for a new member. `validateSale` refuses it, but the total and the QR use it |
| Received now | More than the total, or a text that cannot be read: refused at "Next", but the QR asks for the higher sum (or for the whole total) |
| Received now, with a total that is not known | The QR still asks for the sum in this box |
| Change price | No fault of its own: a text that cannot be read gives no total, and a higher price is asked about once and can be saved |

**logic/selling.ts**, PURE; `validateSale` uses the same words, so one rule has one text (B22, B23, B24, through `t()` from '../lang/lang'; the English does not change):
1. `discountTooHigh(baseP: Paise, typed: Paise, percent: boolean): boolean` = `percent ? typed > 10_000 : typed > baseP`. `typed` is what `discountPaise` gets: paise, or percent x 100. A discount as big as the price, and 100%, are right: the plan is free.
2. `joiningFeeProblem(role: 'owner' | 'staff', hasPlans: boolean, joiningFeeP: Paise, listJoiningFeeP: Paise | null | undefined): string | null`: the check that stands in `validateSale` now ("Only for someone with no plan here yet"), moved here; `validateSale` calls it with `memberships.length > 0`.

**`useSale`**
3. `const tooHigh = typedDiscount !== null && baseP !== null && discountTooHigh(baseP, typedDiscount, percent);`. `discountP` is null when `tooHigh`. Then `priceP`, `shownDiscountP` and `totalP` are null by themselves, and `needsReason` is false: the reasons go until the discount is right, and a picked one comes back.
4. `const feeWords = joiningP === null ? null : joiningFeeProblem(role, memberships.length > 0, joiningP, defaults?.joiningFeeP ?? null);`. `totalP` is null when `feeWords` is set.
5. `const overPaid = totalP !== null && collectP !== null && collectP > totalP;`. `balanceP` is null when `overPaid`, so "Paid in full" does not show.
6. `const payNowP = totalP === null || collectP === null || overPaid ? null : collectP > 0 ? collectP : totalP;`
7. `const live: SaleProblem | null` = `tooHigh`: `{ field: 'priceP', message: t(B22) }` with `{price}` = `formatINR(baseP)`; else `feeWords`: field 'joiningFeeP'; else `overPaid`: field 'collectNowP', B24; else null. The hook gives out `live` and `payNowP`. `live` is not put into `problem`: an effect of `SellMembershipSheet` jumps to the step of each `problem`, and the person could not go back.
8. `check()`: first line `if (live) { setProblem(live); return false; }`. So "Next" says the same words and not "The price looks wrong".

**`SalePaymentFields`**
9. `errorFor(field)` = the message of `sale.problem` for this field, else that of `sale.live` for this field. The words stand under the box while the person types, and go with the letter that makes the number right.
10. `CollectOnline` gets `amountP={sale.payNowP}`. With null it draws nothing: no "Show UPI QR", no QR, no payment link; when the sum changes it forgets the old QR (its first effect). Its `note` belongs to line 5 (design-a.md).

**ui/forms/MemberSteps.tsx `JourneyBill`**: the last box ("Paid", "Still due", "Waiting for UPI") shows only when `sale.live === null` too. "Total to pay" shows "—", as for a box that cannot be read today.

| State | What happens |
| --- | --- |
| ₹500 off a ₹100 plan, fee ₹500 | B22 with ₹100 under "Discount"; total "—"; no QR, no link, no "Still due" |
| Then ₹50 | The words go; total ₹550; the QR is for ₹550 |
| 150% | The same as ₹500 |
| ₹100 off ₹100, or 100% | Right: the total is the joining fee |
| Owner types a higher price ₹200, and ₹150 off | Right: ₹50. With ₹250 off: B22 with ₹200 |
| Owner types a lower price | The Discount box is closed, as today |
| "Show UPI QR" was tapped (it fills "Received now" with the total), then a discount makes the total lower | B24 under "Received now", no QR, until the sum is corrected. Today the QR asked for the old sum |
| Front desk, new member, fee ₹500, types 200 | B23 under "Joining fee"; no total and no QR. The owner may do it |
| Another plan is picked | All boxes are empty again, as today |
| Trainer | As the front desk |
| No internet, demo gym, gym in one browser | The same; the rule is on the device |
| 360 px | The words wrap under the box |

**Neighbours, all from the same hook:** Sell, Renew, Renew PT (`SellMembershipSheet`); Add member, "Add as member", "Make member" and the request form (`MemberFormSheet`, which draws `SalePaymentFields` and `JourneyBill`). `validateSale` alone also serves Approve of a renewal and the AI Assistant: nothing changes for them. "Collect payment" is another form and is not touched.

Still works: a sale with a discount, a free sale and a price above the list (e2e owner-sell); the reasons (e2e r893-uat); "Amount received is more than the total." at "Next" (e2e money, line 78); the front desk's fee (e2e staff, line 122); a paid UPI sale (e2e r978-uat, pay-uat).
