# Design: desk-adds-missing-member (1b, R-1082)

Member-app code is shared by Android and iPhone. Paths under apps/mobile/ start at src/. Builds on R-950 (0147),
0150, 0153, 0161 and change 1a. New migration file: `supabase/migrations/0167_desk_ask.sql` (0165 and 0166 are taken
on other branches, 17 Dec).

## How it works today (code facts, 17 Dec 2026)

- "Your number is not on the list" (shop/VerifyMembership.tsx NotOnListCard) offers "Become a member" (join page with a
  one-use ticket) and "Contact the front desk" / "Call the front desk" (gymFirstApi.contactDesk: WhatsApp or a call with
  a ready message, then `noteLeft('desk')`). With no desk number saved: the line "Ask at the front desk."
- member_not_on_list (0147) keeps her WhatsApp-proven number as PENDING (member_pending_phones, 30 days, adults only).
- "Try again" calls readComeBack -> apiRelink -> member_relink: it links only if her pending row still exists AND the
  list has a claimable record (0133 `_claim_recent_ok`: a plan that ended within 12 months, or no plan and the record
  is under 90 days old).
- F400 cause (proven by code): when the desk sells her first plan, trigger `_r950_joined` (0147) links her and deletes
  her pending row (`_r950_link`). Her next "Try again" finds no pending row, answers `linked: false`, and the app shows
  the same card again. Also: the button has no busy state, the same line comes back unchanged, and `apiRelink` returns
  `false` when offline (it cannot say "offline").
- F426 cause: `backPressAction` (shop/comeBack.ts) answers 'skip' for 'notOnList' (R-1055 D8, on purpose).

## Decisions (every choice made here; tasks only follow them)

- E1 The request. New RPC `member_ask_desk(p_key text) returns jsonb` (anon and authenticated, member key, security
  definer):
  - no gym -> `{error:'NO_GYM'}`; no pending row under 30 days -> `{error:'NO_PROOF'}` (under 18 never has one).
  - a claimable record now (`_r950_claimable`) -> `_r950_link`, answer `{ok:true, linked:true}`.
  - else keep ONE open enquiry for her: the newest open enquiry at the gym with her number gets the block; else a new
    enquiry `id = 'ask-' || <uuid without dashes>`, `name` = gym_members.name (or "App member" when empty), `phone` =
    '+91' + number, `interest` = "Says they are a member. Their number is not on your list.", `followUpOn` = today
    (IST), `status` 'open', `memberId` null, `source` null, `createdAt`/`updatedAt` now in ms. The block:
    `deskAsk: {at: <ms>, appMember: <gym_members.member_id>, name: <gym_members.name>}`. `gyms.crm_version` + 1 and the
    record's `version` = it (as 0077 does).
  - one instant alert `_alert(gym, 'desk_ask', <enquiry id>, 'desk_ask:' || <enquiry id> || ':' || <day>, 'all', true,
    <line>, '/')` only when no 'desk_ask' alert for this enquiry was made in the last 24 hours (a repeat tap sends no
    new alert). Line: "{first name} says they are a member, but their number is not on your list. Open "Today" to
    see the request." (`_alert_first_name`).
  - answer `{ok:true, linked:false, sent:true, gymName}`.
- E2 Waiting state for the app. `_join_waiting` (0161) gains, first, an open enquiry with a `deskAsk` block whose
  `appMember` is this member -> `{deskAsk: {at}}`; and a lost enquiry with `deskAsk` and a `declined` block (30 days) ->
  `{deskAskDeclined: true} || _desk_contact(gym)`. `member_membership`'s pending-number branch answers NOT_ON_ROSTER for
  these too (one exact swap, counted like 0161). `_join_waiting` takes the member id as a third argument; the old
  2-argument function stays as a wrapper so nothing that calls it changes.
- E3 Closing the request when she is in. `_r950_link` (0147) gains one statement at its end: every open enquiry at the
  gym whose `deskAsk.appMember` = this member gets `status 'won'`, `memberId` = the record the sure rule picked (or null)
  and `updatedAt` now; `crm_version` + 1. Every way in uses it (claim, relink, the plan trigger, E4).
- E4 The desk fixes a number on a list record (the "Update number on this record" path, or any edit of a member's number). New trigger
  `crm_records_r1082_number_set` AFTER UPDATE on crm_records for `kind = 'member'` when the normalised phone changed.
  For each app member at the gym with a pending row for the new number (30 days, `left_at` null) AND an open `deskAsk`
  enquiry for her, where `_sure_roster(gym, number, her name, true)` = this record and `_claim_recent_ok(new)`:
  `_r950_link`, then `_push_note(gym, her id, 'desk_added', her id, 'desk_added:' || her id, <line>, '/shop')`. Line:
  "{gym} added your number. Open the app to see your membership." Errors never block the desk's save (raise warning, as 0147). A NEW
  member record does nothing here: "Add as member" goes on to Sell membership, and 0147's plan trigger links her and
  sends "Welcome! You are a member now. Your {plan} plan starts on {day}." (unchanged). If the desk adds her and sells
  no plan, she is linked the next time the app reads (E7) with no push.
- E5 "Close as not a member". The panel saves `declinePatch` (logic/decline.ts) with reason null on her enquiry. New trigger
  `crm_records_r1082_ask_closed` AFTER UPDATE on crm_records for `kind = 'enquiry'`: when the old status was open, the
  new status is 'lost', a `deskAsk` block and a `declined` block exist: `_push_note(gym, deskAsk.appMember, 'desk_ask',
  ..., 'desk_ask:' || enquiry id, <line>, '/shop')`. Line: "{gym} could not find your membership. Open the app to see
  what you can do." Never the reason or the note.
- E6 `member_push_notes` kind check gains 'desk_added' and 'desk_ask'; `gym_alerts` kind check gains 'desk_ask'. Both
  rebuilt from the check as it stands (0077 pattern), with a raise if not found. `_alert_needs` unchanged ('desk_ask'
  is a job: 'action').
- E7 The app reads fresh, always. New `apiDeskRead(key)` in shop/gymApi.ts = `member_relink`, then, when not linked,
  `member_membership`. Answer: 'in' | 'waiting' | 'declined' | 'notSent' | 'offline'. It is used by "Try again", by the
  app coming to the front while the card shows (readComeBack), and by the Gym tab's MembershipCard when the kept answer
  says `deskAsk`. `apiRelink` keeps its signature (other callers).
- E8 Member app, the not-on-list card (adults): "Ask the desk to add me" (primary when "Become a member" is not shown,
  else the second button) replaces "Contact the front desk" / "Call the front desk" and the "Ask at the front desk."
  line. Tap -> busy label "Sending…" -> `apiAskDesk`:
  - `linked` -> the found path (`onFound`).
  - `sent` -> the card becomes "Request sent to {gym}" (COME_BACK_WORDS.sentTitle) with the lines "The desk will add
    you to their list soon." and "We will tell you when they reply.", buttons "Try again" and "Skip for now".
    `noteLeft('desk')` keeps the mark (so the Gym tab and a restart know).
  - `NO_PROOF` -> line "Your number verification has expired. Verify your number again to send your request." and button
    "Verify your number again" (COME_BACK_WORDS.verifyAgain).
  - offline -> COME_BACK_WORDS.offline; other error -> "We could not send your request. Please try again."
  Under 18: no request (nothing is kept for children, 0147); today's "Contact the front desk" stays for them.
- E9 "Try again" (F400): label "Trying again…" and disabled while `apiDeskRead` runs; 'in' -> `onFound`; 'waiting' ->
  the line "The desk has not replied yet. We will tell you as soon as they do." (replaces COME_BACK_WORDS.deskNotYet);
  'declined' -> E11; 'offline' -> COME_BACK_WORDS.offline. A second tap while busy does nothing. Each tap reads again.
- E10 Back (F426): `backPressAction` answers a new action 'form' for steps 'notOnList' and 'sent' in the hosts
  'joinW', 'back' and 'verifyForm' (the welcome join, welcome back and the Verify screen). 'form' = `tryAnotherNumber()`
  with the tried number put back in the box (`useGymFirst.setState({ number: triedNumber })` after it): the number step,
  never into the app. The request (if sent) stays at the desk; the Gym tab shows its card (E12). 'joinSwitch' and
  'signFirst' keep their actions.
- E11 Declined: the not-on-list card and the Gym tab card show "{gym} could not find your membership" with "Ask at the
  front desk. New here? Become a member." and buttons "Become a member" (when the gym takes members online) and the
  desk's WhatsApp or call button (`_desk_contact`), as R-1014 does for a declined join.
- E12 Gym tab (F426): while the answer says `deskAsk`, the Gym tab shows ONE card, testID `gym-desk-ask-card`: title
  "Your request is with the {gym} desk", line "We sent your name and number to the desk. We will tell you when they reply.",
  button "Try again" (E9), small "Use a different number" (`tryAnotherNumber`). No other verify card shows with it. The
  card reuses the "Waiting for {gym} to confirm" card's look (MembershipCard's joinWaiting branch).
- E13 The member is told (F425): the push note of E4 or 0147 (shown in the phone's notification shade and as the
  in-app pop-up, 0054/0073, only while "Messages from my gym" is on), and the app itself: the next read (app to front,
  Gym tab focus, Try again) finds her in and the Gym tab shows her membership; when the welcome is still open the found
  path runs. When "Messages from my gym" is off she sees it at the next open (no push).
- E14 Panel, Today (F425): new card `apps/dashboard/src/crm/ui/DeskAskCard.tsx` right below `<JoinedOnlineCard />` in
  `ui/screens/Today.tsx`. Hidden when no open enquiry has a `deskAsk` block. Owner and desk only (the same permission
  check as JoinedOnlineCard's "Make member"). Title "Members not on your list". One row per request, newest first:
  - "{name} · {number} · Says they are a member" and "Asked {relative time}" (logic/dates relative words).
  - "Add as member": `MakeMemberFlow` with the enquiry (the usual Add member form, filled in, then Sell membership).
  - When `sameNameOthers(members, enquiry)` finds list members with the same first and last name (case and extra spaces
    ignored), not archived, with another number: one line per match "You already have {name} with number {number} ({plan line})."
    with the button "Update number on this record". Tap -> confirm "Change {name}'s number from {old} to {new}? They can then use
    the app as your member. The old number is kept in their notes." -> "Change number" / "Keep old number". Save: the member's
    `phone` = the new number, a note line "Number changed from {old} on {date} after a request from the member app.", then the enquiry
    `status 'won'`, `memberId` = that member. The server (E4) lets her in and tells her.
  - "Close as not a member": confirm "Close this request? We will tell {first} that you could not find their membership." ->
    "Close request" / "Keep request" -> `declinePatch({reason: null, note: null, at: now, byName: <staff name>})`.
  - Each button shows "Saving…" while it saves, and an error banner "We could not save your change. Please try again." on failure.
  - Refresh: the card reads from the store, which the panel refreshes on focus and on the alert (usePanelRefresh).
- E15 Bell (F425): `desk_ask` in logic/gymAlerts.ts kinds, alertHandled.ts ('enquiry': done when the enquiry is no
  longer open), bellGroups.ts (group 'now', button "See request" -> Today, scrolled to `desk-ask-card`), alertInbox.ts
  ENQUIRY_KINDS and its name regex `/^(.+?) says they are a member/`. The panel's web push and the admin phone app get it
  through the existing alert path (no new sender).
- E16 Words in Hinglish: every new panel line gets its twin in `apps/dashboard/src/crm/lang/hinglish.ts` (table below).

## Words (member-words rules)

| Who | Where | Words |
|---|---|---|
| Member | not-on-list button | Ask the desk to add me |
| Member | button busy | Sending… |
| Member | sent card title | Request sent to {gym} (existing) |
| Member | sent card lines | We sent your name and number to the {gym} desk. / We will tell you when they reply. |
| Member | Try again busy | Trying again… |
| Member | not yet | The desk has not replied yet. We will tell you as soon as they do. |
| Member | no proof | Your number verification has expired. Verify your number again to send your request. |
| Member | send failed | We could not send your request. Please try again. |
| Member | Gym tab card | Your request is with the {gym} desk / We sent your name and number to the desk. We will tell you when they reply. / Try again / Use a different number |
| Member | declined | {gym} could not find your membership / If you are already a member, talk to the front desk. If you are new to {gym}, tap "Become a member". (When the gym takes no members online: only the first sentence.) |
| Member | push, added by number fix | {gym} added your number. Open the app to see your membership. |
| Member | push, declined | {gym} could not find your membership. Open the app to see what to do next. |
| Desk | alert | {first} says they are a member, but their number is not on your list. Open "Today" to see the request. |
| Desk | card title | Members not on your list |
| Desk | row | {name} · {number} · Says they are a member / Asked {time} |
| Desk | buttons | Add as member / Update number on this record / Close as not a member / Change number / Keep old number / Close request / Keep request |
| Desk | same name | You already have {name} with number {number} ({plan line}). |
| Desk | confirm number | Change {name}'s number from {old} to {new}? They can then use the app as your member. We keep {old} in their notes. |
| Desk | confirm close | Close this request? We will tell {first} that you could not find their membership. |
| Desk | note on record | Number changed from {old} on {date} after a request from the member app. |
| Desk | busy, error | Saving… / We could not save your change. Please try again. |
| Desk | Hinglish twins | "Members not on your list" -> "Aapki list mein nahi hain"; "Add as member" -> "Member banao"; "Update number on this record" -> "Is record ka number badlo"; "Close as not a member" -> "Member nahi hai, band karo"; "Change number" -> "Number badlo"; "Close request" -> "Request band karo"; "Keep old number" -> "Purana number rakho"; "Keep request" -> "Request rakho"; "Says they are a member" -> "Kehte hain ki member hain"; the alert, confirms, note and error: each line translated in the same style as the 'Joined online' Hinglish lines, kept in the test of task 3.6 |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `_join_waiting` (3 args + wrapper) | member_membership joinWaiting / joinDeclined (Joined online, R-1014) | still works: "Waiting for {gym} to confirm" after Become a member; still works: declined join card | supabase/tests/0167_desk_ask.sql; u950 / r1014 flows |
| `_r950_link` (closes ask) | member_claim_phone found path, member_relink, 0147 plan trigger | still works: desk sells a first plan, member linked with the plan note | 0167 test; existing 0950 test |
| number-set trigger (E4) | every panel save of a member's number (edit member, imports) | still works: editing a number with no app request does nothing new | 0167 test (no pending row -> no link, no note) |
| ask-closed trigger (E5) | Enquiries -> Lost, decline of a Joined online request | still works: declining a Joined online request sends today's WhatsApp words only | 0167 test (no deskAsk block -> no note) |
| alert and push kind checks | every alert and note kind | still works: online_join alert; still works: joined note | 0167 test inserts each old kind |
| member app not-on-list card | welcome join, welcome back, Verify screen, Gym tab | still works: Become a member; still works: under 18 contacts the desk | VerifyMembership tests; u950 flow |
| `backPressAction` 'form' | all join hosts | still works: Back on the WhatsApp waiting card starts again | comeBack.test.ts |
| MembershipCard desk-ask branch | Gym tab for every member state | still works: Gym tab for a verified member | MembershipCard tests; u966 flow |
| Today card + bell | Today, bell, admin phone app alerts | still works: Joined online card; still works: bell "See request" for online_join | dashboard tests; r513 e2e |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Member, adult, not on the list | "Your number is not on the list" with "Become a member" (when open) and "Ask the desk to add me" | send the request |
| Member, under 18 | today's card with "Contact the front desk" | WhatsApp or call the desk |
| Member, request sent | "Request sent to {gym}"; Gym tab: "Your request is with the {gym} desk" | Try again, Use a different number, Skip for now |
| Member, desk added them | push "{gym} added you…" or "Welcome! You are a member now…"; Gym tab: their membership | use the app as a member |
| Member, declined | "{gym} could not find your membership" | Become a member, contact the desk |
| Owner, desk | Today "Members not on your list" card, bell alert | Add as member, Update number on this record, Close as not a member |
| Trainer | the bell alert ('all' audience, as online_join) | open Today; no buttons (no add-member right) |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Member taps "Ask the desk to add me" | owner, desk | Today "Members not on your list" row; bell item | instant alert (web push, admin app, bell) | seconds |
| Desk taps "Add as member" and sells a plan | the member | Gym tab shows the plan | push "Welcome! You are a member now…" (0147) | seconds; app reads at next front |
| Desk taps "Update number on this record" | the member | Gym tab shows the plan | push "{gym} added you…" (E4) | seconds |
| Desk adds the member but sells no plan | the member | Gym tab shows "no plan" after the next read | no push (in-app at next open) | next app open |
| Desk taps "Close as not a member" | the member | declined card | push "{gym} could not find your membership…" | seconds |
| Member taps Try again | nobody | — | — | — |

## Sources of truth and refresh

The request: the enquiry record with its `deskAsk` block (server). The member's state: `member_membership` (server),
read on app-to-front, Gym tab focus and Try again; never a copy kept on the phone except the R-1055 left mark (gym
code, kind, time). The panel: its store, refreshed on focus and on a new alert.

## Android and iPhone differences

None in behaviour. Push notes arrive through FCM on Android and APNs on iPhone (existing 0054 sender).

## Design call

No new design: the panel row uses the "Joined online" row's look and button places; the member cards reuse the
"Request sent" and "Waiting for {gym} to confirm" cards. The "You already have {name}…" line is one text line with one button
inside the row (same style as the row's plan line). The critic checks this call (review.md).
