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
  - the gym cannot take writes (paused or suspended by MettleUp, or on the basic or read-only plan: the same tests that
    make crm_push answer SUSPENDED, PLAN_BASIC or PLAN_READ_ONLY, 0027:52 and 0062:182-184) -> `{error:'GYM_CLOSED'}`.
  - takes the gym row lock first (`select ... from gyms where gym_id = ... for update`, as 0077:176).
  - limits (as 0077:184-186): at most 30 new requests a day per gym and 3 asks a day per app member -> `{error:
    'TOO_MANY'}`; a request of hers closed with "Close as not a member" in the last 7 days -> `{error:'DECLINED'}` (the
    app shows the declined card, E11).
  - a claimable record now (`_r950_claimable`) -> `_r950_link`, answer `{ok:true, linked:true}`.
  - an open enquiry at the gym with her number that has a `selfJoin` block (she already sent the join page) -> nothing
    is added, no alert; answer `{ok:true, linked:false, sent:true, joinWaiting:true}` (the app shows today's "Request
    sent" join card; review P4: never two requests, never a second sale).
  - else ONE enquiry per app member, never attached to anyone else's enquiry (review A3): her own open enquiry
    (`deskAsk.appMember` = her id) gets `deskAsk.at` = now; else a new enquiry `id = 'ask-' || <uuid without dashes>`, `name` = gym_members.name (or "App member" when
    empty), `phone` = '+91' + number, `interest` = "Says they are a member. Their number is not on your list.",
    `followUpOn` = today (IST), `status` 'open', `memberId` null, `source` null, `createdAt`/`updatedAt` now in ms. The
    block: `deskAsk: {at: <ms>, appMember: <gym_members.member_id>, name: <gym_members.name>, oldRecord: <id or null>}`
    where `oldRecord` = the list record that already has this number but that the claim rule does not link (the
    `_r950_on_list` record: a plan that ended over 12 months ago). `gyms.crm_version` + 1 and the record's `version` =
    it (as 0077 does), only when a row was added or changed.
  - one instant alert `_alert(gym, 'desk_ask', <enquiry id>, 'desk_ask:' || <enquiry id> || ':' || <day>, 'all', true,
    <line>, '/')` only when no 'desk_ask' alert for this enquiry was made in the last 24 hours (a repeat tap sends no
    new alert). Line (`_alert_first_name`, never the number): "{first} says they are a member, but their number is not
    on your list. Open "Today" to see the request."; with `oldRecord`: "{first} says they are a member. Their number is
    on an old record. Open "Today" to see the request."
  - answer `{ok:true, linked:false, sent:true, gymName}`.
- E2 Waiting state for the app. `_join_waiting` (0161) gains, first, an open enquiry with a `deskAsk` block whose
  `appMember` is this member -> `{deskAsk: {at}}`; and a lost enquiry with `deskAsk` and a `declined` block (30 days) ->
  `{deskAskDeclined: true} || _desk_contact(gym)`. `member_membership`'s pending-number branch answers NOT_ON_ROSTER for
  these too (one exact swap, counted like 0161). `_join_waiting` takes the member id as a third argument; the old
  2-argument function stays as a wrapper for other callers, and the swaps change BOTH calls inside `member_membership`
  (0150:36 and 0147:308) to pass `m.member_id` (review S1), each counted like 0161.
- E3 Closing the request when she is in or leaves (review A2). New trigger `gym_members_r1082_closed` AFTER UPDATE on
  gym_members when `checkin_phone` or `roster_id` changes to a value (any way in: claim, relink, the plan trigger, E4)
  or `left_at` is set: her open enquiries with `deskAsk.appMember` = her id get `status 'joined'` (or 'lost' with no
  `declined` block when she left), `memberId` = her `roster_id` (or null), `updatedAt` now, and her
  `member_pending_phones` row is deleted. In its own exception block (a basic or read-only gym never breaks the link);
  `crm_version` + 1 only when a row changed.
- E4 The desk changes a number on a list record ("Update number on this record", or any edit of a member's number).
  New trigger `crm_records_r1082_number_set` AFTER UPDATE on crm_records for `kind = 'member'` when the normalised phone
  changed. For each app member at the gym with a pending row for the new number (30 days, `left_at` null) AND an open
  `deskAsk` enquiry for her, where `_sure_roster(gym, number, her name, true)` = this record, `_claim_recent_ok(new)`,
  and NO other app member at the gym (left_at null) is linked to this record (`roster_id` = this record id) or has
  the record's OLD number as `checkin_phone` (review P5, S2: never take a record from someone else's app): `_r950_link`, then `_push_note(gym, her id, 'desk_added',
  her id, 'desk_added:' || her id || ':' || <ms>, "{gym} added your number to their member list. Your membership is verified.", '/shop')` (words changed 18 Dec 2026 by W8; the app opens a tap on the Workout tab, W5), then the
  owner's log line: `_alert(gym, 'member_joined', <record id>, 'desk_number:' || <record id> || ':' || <ms>, 'owner',
  false, "{record name}'s number was changed after a request from the member app. They can now use the app as your
  member.", '/')` ('member_joined' is an existing news kind). Errors never block the desk's save (own exception block, raise warning, as 0147). A NEW member record does nothing here: "Add as member" goes on to Sell membership, and 0147's plan trigger links
  her and sends "Welcome! You are a member now. Your {plan} plan starts on {day}." (unchanged). If the desk adds her and
  sells no plan, or renews an old record, she is linked the next time the app reads (E7) with no push.
- E5 "Close as not a member". The panel saves `declinePatch` (logic/decline.ts) with reason null on her enquiry. New
  trigger `crm_records_r1082_ask_closed` AFTER UPDATE on crm_records for `kind = 'enquiry'`: when the old status was
  open, the new status is 'lost', a `deskAsk` block and a `declined` block exist: `_push_note(gym, deskAsk.appMember,
  'desk_ask', deskAsk.appMember (her member id, a uuid: 0054:65), 'desk_ask:' || enquiry id, "{gym} could not find your membership. Open the app to see what to do
  next.", '/shop')`. Never the reason or the note. A request closed by the keep rule (E18) has no `declined` block, so
  no note.
- E6 `member_push_notes` kind check gains 'desk_added' and 'desk_ask'; `gym_alerts` kind check gains 'desk_ask'. Both
  rebuilt from the check as it stands (0077 pattern), with a raise if not found. `_alert_needs` unchanged ('desk_ask'
  is a job: 'action'; 'member_joined' stays news).
- E7 The app reads fresh, always. New `apiDeskRead(key)` in shop/gymApi.ts = `member_relink`, then, when not linked,
  `member_membership`. Answer: 'in' | 'waiting' | 'declined' | 'notSent' | 'offline'. It is used by "Try again", by the
  app coming to the front while the card shows (readComeBack), and by the Gym tab's MembershipCard when the kept answer
  says `deskAsk`. `apiRelink` keeps its signature (other callers).
- E8 Member app, the not-on-list card (adults): "Ask the desk to add me" (primary when "Become a member" is not shown,
  else the second button) replaces "Contact the front desk" / "Call the front desk" and the "Ask at the front desk."
  line. Under the button, small text: "We send your name and verified number to {gym}." (review P9). Tap -> busy label
  "Sending…" -> `apiAskDesk`:
  - `linked` -> the found path (`onFound`).
  - `sent` -> the card becomes "Request sent to {gym}" (COME_BACK_WORDS.sentTitle) with the lines "We sent your name and
    number to the {gym} desk." and "You will see it here as soon as they reply.", buttons "Try again" and "Skip for
    now". `noteLeft('desk')` keeps the mark (so the Gym tab and a restart know).
  - `sent` with `joinWaiting` -> today's join "Request sent" view (COME_BACK_WORDS.sentTitle + sentLines).
  - `NO_PROOF` -> line "Your number verification has expired. Verify your number again to send your request." and
    button "Verify your number again" (COME_BACK_WORDS.verifyAgain).
  - `GYM_CLOSED` -> "{gym} cannot take requests in the app right now. Please talk to the front desk." and the desk's
    WhatsApp or call button when a desk number is known; `TOO_MANY` -> "You have sent this request many times today.
    Please talk to the front desk."; `DECLINED` -> the declined view (E11).
  - offline -> COME_BACK_WORDS.offline; other error -> "We could not send your request. Please try again."
  While a request waits (the answer has `deskAsk` or `joinWaiting`), the card shows the waiting view, never "Become a
  member" or "Ask the desk to add me" (review P7). Under 18: no request (nothing is kept for children, 0147); today's
  "Contact the front desk" stays for them.
- E9 "Try again" (F400): label "Trying again…" and disabled while `apiDeskRead` runs; 'in' -> `onFound`; 'waiting' ->
  the line "The desk has not replied yet. You will see it here as soon as they do." (replaces
  COME_BACK_WORDS.deskNotYet); 'declined' -> E11; 'offline' -> COME_BACK_WORDS.offline. A second tap while busy does
  nothing. Each tap reads again. 'notSent' (no request: closed, expired, or an old WhatsApp-flow mark) -> the
  not-on-list card again with "Ask the desk to add me" (review A5).
- E10 Back (F426, review A8): in WelcomeScreen (the only screen that calls `backPressAction`, WelcomeScreen.tsx:781),
  `backPressAction` answers a new action 'form' for step 'notOnList' in hosts 'joinW' and 'back' (this covers the
  asked, waiting, not-yet and declined views of the desk path). On the Verify screen (`src/app/verify-gym.tsx`, Back
  runs `leave()` at line 54) Back on step 'notOnList' runs the same 'form' instead of `leave()`. 'form' = `const { triedNumber, attempt } =
  useGymFirst.getState(); tryAnotherNumber(); useGymFirst.setState({ number: triedNumber, attempt });` (keeps the old
  attempt, so no "try the other number" line): the number step, never into the app. Step 'sent' (after the join page)
  keeps today's 'continue' (review P7). The request (if sent) stays at the desk; the Gym tab shows its card (E12).
  'joinSwitch', 'signFirst' and 'verifyForm' keep their actions.
- E11 Declined: the not-on-list card and the Gym tab card show "{gym} could not find your membership" with "If you are
  already a member, talk to the front desk. If you are new to {gym}, tap "Become a member"." (when the gym takes no
  members online: only the first sentence), and buttons "Become a member" (when open) and the desk's WhatsApp or call
  button (`_desk_contact`), as R-1014 does for a declined join.
  E11 addendum (main chat UX decisions, 18 Dec 2026, "A1 B1 C1", from the build; reason: every dead end offers a next
  step; the first version did not fit the code: the gym preview has no "takes members online" field, "Become a
  member" needs a WhatsApp proof under 15 minutes, and a linked member had no "Join a different gym").
  - A1: 0167's declined answer gains one read-only field `joinOpen` (= not `_self_join_closed(g)`). Additive; no other
    field changes. The phone keeps the last answer for offline use. 0167 is not live yet; its Gate yes covers it
    (review.md "Build change to 0167").
  - B1: `joinOpen` true: "Become a member" opens Verify (`/verify-gym?from=gym`), whose declined view then offers
    the working join button; under it on the Gym tab a small line: "First, verify your number with WhatsApp."
    `joinOpen` false: only the first sentence, and no "Become a member".
  - C1: "Join a different gym" opens the existing join card (`JoinGymCard`) under the declined card; nothing moves
    without her "Switch to" yes.
  - The desk button shows as today when a desk number is known.
  - A failed read with no kept answer counts as `joinOpen` false; a kept answer wins.
  - One test per case: joinOpen true; joinOpen false; read failed with no kept answer; no desk number and joinOpen
    false (the first sentence and "Join a different gym": never a dead end).
- E12 Gym tab (F426): while the answer says `deskAsk`, the Gym tab shows ONE card, testID `gym-desk-ask-card`: title
  "Your request is with the {gym} desk", line "We sent your name and number to the desk. You will see it here as soon
  as they reply.", button "Try again" (E9), small "Use a different number" (`tryAnotherNumber`). No other verify card
  shows with it. The card reuses the "Waiting for {gym} to confirm" card's look (MembershipCard's joinWaiting branch).
- E13 The member is told (F425): on Android, the push note of E4 or 0147 (notification shade and in-app pop-up,
  0054/0073, only while "Messages from my gym" is on). iPhone gets no push (the app registers no push token on iPhone
  today; privacy notice line 95). On both phones the app itself tells her: the next read (app to front, Gym tab focus,
  Try again) finds her in and the Gym tab shows her membership; when the welcome is still open the found path runs.
  Since 18 Dec 2026 (F445, W5-W6) a note tap and the next read also show the Workout tab card "Your {gym} membership
  is verified."
  The member words promise the app ("You will see it here"), never a push.
- E14 Panel, Today (F425): new card `apps/dashboard/src/crm/ui/DeskAskCard.tsx` right below `<JoinedOnlineCard />` in
  `ui/screens/Today.tsx`. Hidden when no open enquiry has a `deskAsk` block. Enquiries that also have a `selfJoin`
  block are skipped (they stay in "Joined online"). Owner and staff see it, as they see "Add member" (build answer A, 18 Dec 2026: the panel has only owner and staff
  logins, signin.ts:16; "Add member" has no extra check, Members.tsx:106/364; a trainer is a staff login with the
  Trainer tick and already sees member numbers on Members, so hiding the card would protect nothing). Title "Members not on your list". One
  row per request, newest first:
  - "{name} · {number} · Says they are a member" and "Asked {relative time}" (logic/dates relative words).
  - Without `oldRecord`: "Add as member": `MakeMemberFlow` with the enquiry (the usual Add member form, filled in, then
    Sell membership).
  - With `oldRecord`: the line "Their number is on an old record: {record name} · {plan line}. Sell a plan to let them
    in." and the button "Open record" (navigate to that member's page, where the desk renews or restores as usual); no
    "Add as member" (review A4).
  - "Add as member" opens the Add member form filled in with the name, the number marked verified (`phoneChecked`) and
    the plan picker (the plan is sold inside that form, MemberFormSheet.tsx:72-75).
  - When `sameNameOthers(members, enquiry)` finds list members with the same first and last name (case and extra spaces
    ignored), not archived, with another number: one line per match "You already have {name} with number {number}
    ({plan line}, member since {date})." For the OWNER only (question 2), the button "Update number on this record", only
    when the claim rule accepts that record (a plan that ended within 12 months, or no plan and added within 90 days:
    the panel's copy of 0133 `_claim_recent_ok`, review A4); when an app member is linked to that record or uses its
    old number, no button and the line "This record is used in the app on another phone." (review S2); when the claim
    rule refuses it, "Open record" instead. Tap -> confirm "Change {name}'s number from {old} to {new}? They can then use the app as your
    member. We keep {old} in their notes." -> "Change number" / "Keep old number". Save: the member's `phone` = the
    new number, a note line "Number changed from {old} on {date} after a request from the member app.", then the
    enquiry `status 'joined'`, `memberId` = that member. The server (E4) lets her in, tells her and logs it for the owner.
  - "Close as not a member": confirm "Close this request? We will tell {first} that you could not find their
    membership." -> "Close request" / "Keep request" -> `declinePatch({reason: null, note: null, at: now, byName: <staff
    name>})`.
  - "Update number on this record" and "Close as not a member" save with `onlyIfOpen` (refused when another desk acted
    first: the row then shows "Someone else already handled this request." and leaves). While the panel is offline the
    three buttons are off and the row says "You are offline. These buttons work when you are back online." (review A7).
  - Each button shows "Saving…" while it saves, and an error banner "We could not save your change. Please try again."
    on failure.
  - Refresh: the card reads from the store, which the panel refreshes on focus and on the alert (usePanelRefresh).
- E15 Bell (F425): `desk_ask` in logic/gymAlerts.ts kinds, alertHandled.ts ('enquiry': done when the enquiry is no
  longer open), bellGroups.ts (group 'now', button "See request" -> Today, scrolled to the section id `needs-desk-asks`, as
  `needs-online-joins` at Today.tsx:229), "Needs you" (needsYou.ts:14) counts open desk asks, alertHandled.ts matches a
  desk_ask alert to its request by `deskAsk.at` (not by time; review A1), the server's done-rule list (0098:296) gains
  'desk_ask' (done when the enquiry is no longer open), alertInbox.ts
  ENQUIRY_KINDS and its name regex `/^(.+?) says they are a member/`. The panel's web push and the admin phone app get it
  through the existing alert path (no new sender).
- E16 Words in Hinglish: every new panel line gets its twin in `apps/dashboard/src/crm/lang/hinglish.ts` (table below).

- E17 Privacy notice (review P1, P2): the build rewrites `docs/legal/privacy.body.html` line 41 (the "If your number is
  not on your gym's list" item) to: "If your number is not on your gym's list: when you verify your number in the app
  and your gym's list does not have it, we keep that verified number for up to 30 days. We use it to link you to your
  gym automatically once the front desk adds it or accepts your request, and to tell you in the app if the gym could
  not find you. If you tap "Ask the desk to add me", we send your name and verified number to your gym's owner and front
  desk, so they can add you. Nothing is sent until you tap it. If you are under 18, we keep nothing and send nothing;
  "Contact the front desk" opens WhatsApp with a message you choose whether to send." In the "what goes to your gym"
  table (line 98 area) a new row: "Your name and verified number, when you tap "Ask the desk to add me"" | "Gym owner
  and front desk" | "When you tap it" | "The gym keeps it as a request; we remove the link to your app after 30 days".
  In the keep table (line 222) the row becomes "Your verified number, while your gym adds you | Up to 30 days" and a
  new row "The link from your request at the gym to your app | Up to 30 days". A "What changed" line dated with the
  release: "You can now ask your gym's desk to add you from the app. We send your name and verified number only when
  you tap "Ask the desk to add me"." The Hindi twin (`privacy-hi.body.html`, same places) says the same; the public copy
  (`apps/dashboard/public/privacy.html`) is rebuilt by its usual script; `docs/legal/data-flows.json` (line 875 entry)
  gets `who_sees: "the gym's owner and front desk, after the member taps Ask the desk to add me"`.
- E18 Keep rule and children (review P2, P3): new function `_desk_ask_tidy()` (no grants) run by the nightly keep-rules
  job: `hq_keep_rules_run` (0136) gets one added line `perform public._desk_ask_tidy();` (its body copied exactly; crm_records
  already has its own keep row, kind 'job', so no new row): every enquiry whose `deskAsk.at` is
  over 30 days old gets `deskAsk.appMember` and `deskAsk.name` removed, and if still open, `status 'lost'` with no
  `declined` block (so no note goes out). `gym_member_under18_delete` (0144) gains: delete her `member_pending_phones`
  row, and run the same removal on her open requests at once. Both are copied from their current bodies exactly, with
  these lines added.

## Words (member-words rules)

| Who | Where | Words |
|---|---|---|
| Member | not-on-list button | Ask the desk to add me |
| Member | button busy | Sending… |
| Member | sent card title | Request sent to {gym} (existing) |
| Member | under the button | We send your name and verified number to {gym}. |
| Member | sent card lines | We sent your name and number to the {gym} desk. / You will see it here as soon as they reply. |
| Member | Try again busy | Trying again… |
| Member | not yet | The desk has not replied yet. You will see it here as soon as they do. |
| Member | no proof | Your number verification has expired. Verify your number again to send your request. |
| Member | send failed | We could not send your request. Please try again. |
| Member | gym closed | {gym} cannot take requests in the app right now. Please talk to the front desk. |
| Member | too many | You have sent this request many times today. Please talk to the front desk. |
| Member | Gym tab card | Your request is with the {gym} desk / We sent your name and number to the desk. You will see it here as soon as they reply. / Try again / Use a different number |
| Member | declined | {gym} could not find your membership / If you are already a member, talk to the front desk. If you are new to {gym}, tap "Become a member". (When the gym takes no members online: only the first sentence.) |
| Member | push, added by number fix | {gym} added your number to their member list. Your membership is verified. (W8) |
| Member | push, declined | {gym} could not find your membership. Open the app to see what to do next. |
| Desk | alert | {first} says they are a member, but their number is not on your list. Open "Today" to see the request. |
| Desk | card title | Members not on your list |
| Desk | row | {name} · {number} · Says they are a member / Asked {time} |
| Desk | buttons | Add as member / Update number on this record / Close as not a member / Change number / Keep old number / Close request / Keep request |
| Desk | same name | You already have {name} with number {number} ({plan line}, member since {date}). |
| Desk | same name, in use | This record is used in the app on another phone. |
| Desk | old record | Their number is on an old record: {record name} · {plan line}. Sell a plan to let them in. / Open record |
| Desk | alert, old record | {first} says they are a member. Their number is on an old record. Open "Today" to see the request. |
| Desk | someone else acted | Someone else already handled this request. |
| Desk | offline | You are offline. These buttons work when you are back online. |
| Owner | news after a number change | {record name}'s number was changed after a request from the member app. They can now use the app as your member. |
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
| Member, desk added them | Android: push "{gym} added your number…" or "Welcome! You are a member now…"; iPhone and notes off: no push; both: the Workout tab card "Your {gym} membership is verified." at the note tap or the next read (W5, W6), and the Gym tab shows their membership | use the app as a member |
| Member, declined | "{gym} could not find your membership" | Become a member, contact the desk |
| Owner | Today "Members not on your list" card, bell alert, news line after a number change | Add as member, Open record, Update number on this record, Close as not a member |
| Desk | Today card, bell alert | Add as member, Open record, Close as not a member (no number change: question 2) |
| Trainer (a staff login with the Trainer tick) | the bell alert (first name only, 'all' audience as online_join) | the card, as every staff login (build answer A) |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Member taps "Ask the desk to add me" | owner, desk | Today "Members not on your list" row; bell item | instant alert (web push, admin app, bell) | bell within 10 s (task 4.3 measures it) |
| Desk taps "Add as member" and sells a plan | the member | Workout tab card "Your {gym} membership is verified." (W5, W6); Gym tab shows the plan | push "Welcome! You are a member now…" (0147) | seconds; app reads at next front |
| Desk taps "Update number on this record" | the member; the owner | Workout tab card (W5, W6); Gym tab shows the plan; owner news line | Android push "{gym} added your number…" (E4); owner bell news | Android note within 30 s; app at next read |
| Desk adds the member but sells no plan | the member | Gym tab shows "no plan" after the next read | no push (in-app at next open) | next app open |
| Desk taps "Close as not a member" | the member | declined card | Android push "{gym} could not find your membership…"; iPhone at next read | Android note within 30 s |
| Member taps Try again | nobody | — | — | — |

## Sources of truth and refresh

The request: the enquiry record with its `deskAsk` block (server). The member's state: `member_membership` (server),
read on app-to-front, Gym tab focus and Try again; never a copy kept on the phone except the R-1055 left mark (gym
code, kind, time). The panel: its store, refreshed on focus and on a new alert.

## Android and iPhone differences

None in behaviour. Push notes arrive through FCM on Android; iPhone gets none until iphone-gym-alerts (F444; corrected 18 Dec 2026).

## Design call

Design board NEEDED (review, critic B): the "You already have {name}…" sub-rows with their own buttons and confirms,
the old-record line and the offline state make the panel's "Members not on your list" card a new card (config.yaml:53).
The member cards reuse "Request sent" and "Waiting for {gym} to confirm" (no new member design). The board is made with
the product-ux design method before the owner's yes; the build follows the board.

## Alerts reach the phones (F434, F436; added 18 Dec 2026, R-1097)

Why here: 1b tells the desk through the bell and the admin phone (E15) and the member through an Android push (E13).
His test on 17 Dec 2026 showed both paths fail (R-1080 #15 and #18). 1b is not done until they arrive. The main chat
decided the scope add under his 18 Dec words ("anything that has to do with getting the onboarding journey out, we are
doing all of it"). It adds no screen, no money step and no new live database change.

Live reads (18 Dec 2026 about 13:40 IST, Supabase SQL editor in his personal Chrome, counts and times only):
- F434: the Crispy Curves online_join alert of 17 Dec was made at 19:07:39 IST; `sent_at` 19:07:56, `sent_how`
  instant, urgent, audience all; first read 19:08:04. `gym_web_push` holds 2 rows for the owner, both on
  fcm.googleapis.com (Android and desktop Chrome both use it, so the rows cannot be told apart by address), both made
  15 Nov and never saved again, both sign-ins live. The phone's sign-in was last seen 14 Dec 10:22.
- What the reads do NOT prove (critic A1): `sent_at` is written before the Worker sends (0076:192). The Worker drops a
  row only on 404 or 410 (webpush.js:137); a 401 or 403 (key changed), a 5xx, or the run's budget running out
  (panelPush.js:136-139) lose the push and keep the row. So the loss may be on the server or on the phone. The Worker's
  `[panel-push]` log line for 17 Dec 13:37 UTC would tell; it was not read (Cloudflare was signed out in his window on
  18 Dec, and its logs expire after a few days). The fix below covers each cause the log could show: a changed key
  (E22 key check), a lost or stale address (E22), a phone that blocks the site (E23). L1 and L2 prove the result.
- F436: no `gym_reply` note exists for 17 Dec at any gym, and none at Crispy Curves since 10 Dec (only one `joined`
  note, closed `no-phone`, 13 Dec). `owner_talk_reply` refuses when the member has no live `gym_members` row, before
  `_push_note` runs (0069:334-336), so a saved reply means the note was made. Why it is gone is not proven: the reply
  may have gone through another path (a workout question), or her row was deleted later and the note with it
  (0054:40, on delete cascade). Task 6.1 reads it.
- `member_push_tokens`: 1,214 Android addresses, 0 iPhone, 0 at Crispy Curves. The app already saves the address at
  start, on return to the front, after joining a gym and when "Messages from my gym" turns on (pushToken.ts:125-134),
  only when notifications are allowed, the switch is on and the terms are accepted (pushToken.ts:76-80). Android
  already asks once to allow notifications right after the join when "Messages from my gym" is on (on by default):
  GymFirstJoin.tsx:193, gymFirstApi.ts:397, InviteScreen.tsx:191, and GymSettings.tsx:125,167 when the switch turns
  on (all call `ensureAlertPermission`, which is Android-only: workoutAlerts.ts:50-55,515-526). Correction, 18 Dec:
  an earlier draft said Android never asks; that was wrong.
- The iPhone app saves no push address at all (pushToken.ts:33,123; noticeTaskSync.ts:20,52; no `aps-environment`).

Decisions:
- E22 The admin device keeps its alert address (F434). apps/dashboard `src/crm/logic/pushKeepAlive.ts` (hook
  `usePushKeepAlive`), called once from `CrmApp.tsx` on start and when the app comes to the front. It runs only when
  `browserPushSupport() === 'yes'` (webPushApi.ts:66-78) and only on a device where THIS sign-in turned alerts on: a
  localStorage marker `mu.push.on` = { sign-in key hash, gym id, endpoint }, set by every successful turn-on (the
  alerts card switch and the "Needs you" turn-on) and removed by "Turn off on this device" (webPushApi.ts:136-142) and
  by sign-out (AuthProvider.tsx:140-149). With no marker, or a marker for another sign-in or another gym (a branch
  switch signs in with a new key, BranchProvider.tsx:157), it does nothing, so a person who turned alerts off keeps
  them off, and an address is never moved to another gym (0076:33,96-98). With the marker and permission 'granted':
  it reads `pushManager.getSubscription()`; if there is none, or its key differs from the key the turn-on already
  fetches (`/api/push/web-key`), it unsubscribes and subscribes fresh. Then it does one `owner_web_push_on` read
  (webPushApi.ts:99-108); when the server has no row for this address and sign-in, or the address changed, it saves
  through the existing save call and updates the marker. It is quiet: no prompt, no message; a failure tries again at
  the next start. If the existing save call cannot save for this sign-in, the build stops and reports (a database
  change needs his yes naming it).
- E23 "Needs you" says when a device that was on is now off (F434). The hook keeps its last result in a small store
  that `NeedsYou.tsx` reads. The card shows (even with nothing else waiting, NeedsYou.tsx:531-532) when the marker is
  set and either permission is now 'denied' (line `PUSH_WORDS.blocked`) or the save failed at 2 starts in a row (line
  `PUSH_WORDS.off`, button `PUSH_WORDS.turnOn`). The never-asked case stays as it is today. Existing words only.
- E24 The member's Android phone: one new save point (F436). After the terms tick finishes and unpauses saves
  (termsTickRun.ts:203, `setTermsPaused(false)`), the app runs the push save once. The other save points already
  exist. No second permission ask: Android already asks once after the join (see the live reads); his words, 18 Dec
  2026: "Tell me if a second permission is required, because we have these toggles enabled by default" (#108, R-1098).
  A member who said no to that ask is told in the app at the next open (E13, unchanged).
- E25 The desk's notes reach the member. The asking member has a live `gym_members` row (E1 answers NO_GYM without
  one; E3 closes the request on leave). The 0167 test proves a `desk_added` note after a number fix and the declined
  note after "Close as not a member", and none for a member who left. A red declined case means: stop and report.
- E26 iPhone: no change in 1b. His yes covered "iPhone gets no pushes today"; the iPhone member is told in the app at
  the next open. The wider find (no iPhone member gets any gym notification; 0 iPhone addresses live) is decided: his
  yes (A), 18 Dec 2026 (#108, R-1098): F444, its own change right after 1b (openspec/changes/iphone-gym-alerts).
- E27 The 17 Dec reply and the bell (F436, rest). Task 6.1 reads which path the reply took. If a gym message path
  makes no note, the fix is a database change outside 0167: the build stops and reports to the main chat. The member
  app's bell counts gym announcements only; reply counts show on the Gym tab badge and the "Message your gym" row
  (ShopScreen.tsx:187,289; TrackerTabBar.tsx:266; GymTalkRow.tsx:100). Counting replies on the bell: his yes (A),
  18 Dec 2026 (#108, R-1098), built with Group 3 (requests and alerts), not in 1b; 1b leaves the bell as it is.
- E28 Trainers: the desk_ask alert has audience 'all' (as online_join), so a trainer's device with alerts on gets the
  push with the same first-name line as their bell (P10); a tap opens the bell; Today shows the card to them as to every staff login (build answer A, 18 Dec 2026).

## Workout tab after verify (F445) and no watch welcome screen (F446); added 18 Dec 2026, R-1099

His words (18 Dec 2026, main chat; CLAUDE-NOTES R-1099): "After the verification is complete, the user should not land
on the Gym tab, but should land on the Workout tab." and "We can also remove the welcome screen which shows up if a
watch is detected, because ... on the active workout screen there is a pop-up to install on the watch, and that is
enough. ... the card can show the watch on the right hand side, the same kind of watch that we are showing on the
welcome screen that we are removing now." His removal yes is in these words (rule 8). The main chat made the UX calls
(a) to (e) below; this section turns them into decisions a builder follows.

Code facts (origin/main 3498fa4a8):
- G1 Welcome: `onFound` (onboarding/gymFirstApi.ts:848-871) sets `landOnGym: true` after a verified membership.
  `finishOnGymTab` (onboarding/components/WelcomeScreen.tsx:553-563) sets it too, for "Skip for now" after the proof
  joined but the number was not on the list (R-1059 B1: NOT verified). `_layout.tsx:458-466` takes it once
  (`takeLandOnGym`, gymFirstApi.ts:875) and runs `requestGymSection('gym')` + `router.replace('/shop')`; with several
  gyms, "Pick your gym" (`BACK_PICK_PATH`) goes on top.
- G2 The app's verify screen (`app/verify-gym.tsx:33-40`): found -> `afterJoinPath` ('/workout' or the check-in), and
  '/workout' is turned into the Gym tab. It opens from the join screen after a join with no proof
  (shop/InviteScreen.tsx:202-206), from the Gym tab's "Verify your membership" card (shop/MembershipCard.tsx:164),
  and at start-up for a check the phone closed (`_layout.tsx:474-477`).
- G3 The join screen's held join (InviteScreen.tsx:232-239, 288): found -> `toGym` (the Gym tab, or the check-in).
  `toGym` is also the exit of "Verify later", `later` and `stayOld` when the held join already joined (lines 244,
  255): those are NOT verified.
- G4 A join with a Find my gym proof already lands on the Workout tab (InviteScreen.tsx:208-209). Unchanged.
- G5 Change 1a (build/r1081-onboarding) adds `from=door` on the join screen (opened from the Gym tab's
  remembered-gym card, `fromDoor`), and `showBackupNoteOnce()` in the join screen's `toGym` and in `onFound` (critic
  S1). It moves no landing line. In back mode, a number found at several gyms ends in `finishOnGymTab` (sets
  `landOnGym`), not in `onFound` (critic A1).
- G6 Note taps: `listenForAlertTaps` (tracker/services/workoutAlerts.ts:641-672) passes only `data.route`;
  `openWorkout` (tracker/components/WorkoutPresenceHost.tsx:47-90) opens '/shop' as the Gym tab (R-86: gym
  reminders use it too). The live 0147 'joined' note and 1b's 'desk_added' note both send '/shop'. The tap data
  carries `push` = the note kind (deploy/hq/push.js:127); `pushFromData` (shop/pushPlan.ts:86-104) shows the walk.
- G7 The Workout tab draws one notice at a time (lib/workoutNotices.ts `NOTICE_ORDER`, `NEVER_WAIT`;
  app/(tabs)/workout.tsx:405-446). StraightInNoteCard ('setupGuess') is today's one-time card after a straight-in
  welcome; its look is a Card with one line and two text links.
- G8 (F446) `IntroGate` (onboarding/components/IntroSlides.tsx:47-70) wraps WelcomeScreen (`_layout.tsx:556-558`).
  At first open it draws a blank screen until the meta read, then waits up to `INTRO_WATCH_GATE_MS` (2.5 s,
  onboarding/introSlides.ts) for Wear OS; with a watch it shows "We found your watch" (the only intro screen left
  since R-917). onboarding/qaIntro.ts, the qa-intro link (`_layout.tsx:418-419`) and the 'watchIntro' stand-in
  (.github/workflows/qa-device.yml:172,184) exist only for it. qa/tour-first-run.yaml expects the old 2-3 screens and
  no workflow runs it. 12 qa flows have an optional intro "Skip" step (`optional: true`); it already passes on the
  cloud phone, which has no watch and so no intro since R-917.
- G9 Tests that read the intro: welcomeIntro.test.ts, tracker/watchStartAndIntro.test.ts (its "intro screens" part),
  r917GymFirst.test.ts:158-161, welcomeUat.test.ts:73-77, tracker/r957TotalEverywhere.test.ts:75 (BEAT_CARD),
  r704-erase-later-fixes.test.ts:55-57. backup/backupCoverage.ts:75 names `intro_seen` (a left-out key no longer used
  is harmless: test/backup/backupCoverage.test.ts:33).
- G10 The two watch offers: `WatchStartCard` (tracker/components, at the first workout start, on the active workout
  screen above the sets, app/session/active.tsx:880, a slim `surfaceRaised` box) and `WatchInstallCard` (components,
  the Workout tab notice 'watch', after the first finished workout, a Card). Both are text only. Rules:
  tracker/services/watchInstall.ts (`watchStartCardShows`, `watchCardShows`); words `WATCH_WORDS`. No QA stand-in
  makes either card show on the cloud phone; no flow or test names their testIDs. The intro's drawing is `WatchArt`
  (IntroSlides.tsx:431-505) with `WATCH_ART`.

Decisions (W = F445, X = F446):
- W1 The rule, both phones: a verify that completes lands on the Workout tab. A verify started from a Gym tab card
  (the "Verify your membership" card, or 1a's remembered-gym card) goes back to the Gym tab. Exits that are NOT a
  verify ("Skip for now", "Verify later", Back) keep today's place: "Skip for now" after a not-on-list answer still
  opens the Gym tab, where the request card is (R-1059 B1; his words cover a completed verify only). "Back to the Gym
  tab" covers only those 2 Gym tab verify cards. Joins with a Find my gym proof (the Gym tab door's Find my gym,
  Connect your gym, the several-gyms pick) keep today's Workout tab (G4) and now also get the card (critic B1). Several
  gyms in back mode is not a finished verify (G5): "Pick your gym" opens on top of the Gym tab as today; the pick's
  join is a Find my gym proof join, so it ends on the Workout tab with the card (main chat (d)). A verify the phone
  closed and the app restores at start-up (`_layout.tsx:476`) no longer knows where it started: it follows the
  default (Workout tab, card) (critic B2; rare).
- W2 Welcome. `GymFirst` state gains `landVerified: string | null` (the gym's name; default null). `onFound` sets
  `landVerified: j.gymName` where it set `landOnGym: true`, and clears it where it cleared `landOnGym`. New
  `takeLandVerified(): string | null` (once, like `takeLandOnGym`). `finishOnGymTab` keeps `landOnGym` (unchanged).
  `_layout.tsx` reads `const verifiedAt = takeLandVerified();` before `takeLandOnGym()`. When set:
  `router.replace('/workout')` and `showVerifiedNote(verifiedAt)`. The `landed` branch (with its several-gyms pick) is
  unchanged. `onFound` keeps 1a's `showBackupNoteOnce()`. The guard before
  the "just welcomed" branch becomes `!landed && !verifiedAt && !code && !checkIn`.
- W3 The app's verify screen. `leave(found)`: found -> `to = next` (afterJoinPath: '/workout' or the check-in); the
  line that turns '/workout' into '/shop' goes. Param `from=gym` -> found opens the Gym tab as today
  (`requestGymSection('gym')`, `router.replace('/shop')`) with no note. When `to === '/workout'` ->
  `showVerifiedNote(link.gymName)`. MembershipCard.tsx:164 pushes `'/verify-gym?from=gym'`. The join screen passes
  `from=gym` on to '/verify-gym' when `fromDoor` (1a) is true, keeping `then=checkin`. "Verify later" is unchanged.
- W4 The join screen's held join. Found (line 288) calls a new `toVerified()`: `clearJoined()`, `clearPendingGym()`;
  `showBackupNoteOnce()` (1a, as `toGym` does); `fromDoor` -> `toGym()` (Gym tab, as today); else `to =
  afterJoinPath(code, params.then)`: the check-in -> `router.replace(to)`; '/workout' -> `router.replace('/workout')`
  and `showVerifiedNote(held?.gymName ?? link?.gymName ?? '')` (critic B4). The Find my gym proof exits
  (InviteScreen.tsx:195-199 and 208-209) call `showVerifiedNote` too when they end on '/workout' (B1). `later`,
  `stayOld` and the other `toGym()` callers are unchanged (not verified).
- W5 Note taps. `listenForAlertTaps` calls `onRoute(route, data)` (a second argument; the one caller is
  WorkoutPresenceHost). New PURE `noteKindFromTap(data): string | null` in shop/pushPlan.ts: the same walk as
  `pushFromData`, returns the first `push` string matching `^[a-z_]{1,30}$`. `openWorkout`: route '/shop' AND kind
  'joined' or 'desk_added' -> `router.navigate('/workout')` and `showVerifiedNote(<the gym link's name>)` (no gym
  link: the Gym tab as today). A tap that starts a closed app first waits for the gym store's first read from the
  phone (the same ready signal shop/shopSource.ts:40-45 waits for), at most 2 s, then decides (critic A3). Every
  other '/shop' tap opens the Gym tab (R-86). The server routes stay '/shop' (0147
  is live; 0167 sends '/shop' as planned), so an older app opens the Gym tab, where the plan shows: right for it.
- W6 Next open (rewritten after critic A2: 3 other readers save a fresh answer first and wipe `deskAsk`). The card
  follows the kept answer: `keepMembership(memberId, answer, opts?)` (shop/membershipKept.ts; additive optional
  third argument `{ quiet?: boolean }`) reads the answer it replaces; when that one had `deskAsk` and the new one is a
  membership (the member is linked), it calls `showVerifiedNote(<the gym link's name>)` unless `quiet`. Every reader
  saves through it (syncGymReminders, PlanEndsCard, MembershipCard, the read below), so whichever reads first shows
  the card. MembershipCard passes `quiet: true` (W9). Plus one front read: when the app becomes 'ready' or comes to
  the front and the kept answer has `deskAsk`, shop/deskAskFront.ts runs `apiDeskRead` once (at most once a minute)
  and keeps the answer. Offline: nothing; the next front tries again. The app stays where it is (it opens on the
  Workout tab: app/index.tsx). This is how the iPhone member, who gets no note until F444, learns it at the next
  open.
- W7 The verified card. In-memory store shop/verifiedNote.ts: `useVerifiedNote` `{ gymName: string | null }`,
  `showVerifiedNote(gym)`, `clearVerifiedNote()`; never saved (an app restart drops it: one-time); never in demo;
  at most once per app run per gym (a memory set), so W5 and W6 never show it twice (critic A3). New
  notice kind 'verified' in lib/workoutNotices.ts: in `NOTICE_ORDER` right after 'link', and in `NEVER_WAIT`. New
  shop/VerifiedNoteCard.tsx with StraightInNoteCard's look: the line (testID `workout-verified-note`), the links
  "See your membership" (testID `workout-verified-see`: clear, `requestGymSection('gym')`, `router.navigate('/shop')`)
  and "Got it" (testID `workout-verified-close`: clear, `onDone`). Drawn in app/(tabs)/workout.tsx right after the
  'link' notice: `<VerifiedNoteCard hidden={notice !== 'verified'} onWant={want('verified')} onDone={verifiedClosed} />`,
  where `verifiedClosed` re-picks the notice WITHOUT `restNoticesToday` (critic B3: closing a fact must not hold the
  watch, backup and safekeep cards back a day). After it, the welcome's "We set you up as…" card ('setupGuess') may
  show next: accepted, both are one-time facts.
- W8 Words (member-words with Gemini, 18 Dec 2026; table below). The 'desk_added' note becomes "{gym} added your number
  to their member list. Your membership is verified." (it said "Open the app to see your membership.", but its tap
  now opens the Workout tab: main chat (e)). 0147's 'joined' words stay (live, and "Welcome! You are a member now.
  Your {plan} plan starts on {day}." names no screen; its rare no-plan branch "Open the app to see your plan." is met
  by the card's link, one tap away). The 'desk_ask' (declined) note keeps '/shop' and its words: the declined card is
  on the Gym tab.
- W9 The Gym tab card's "Try again" (E12) answer 'in': the member stays on the Gym tab and sees the plan; no card
  (main chat (c): started inside the Gym tab). The welcome's "Request sent" card's Try again runs `onFound` (W2).
- W10 iPhone: the same code and landings. iPhone gets no member notes until F444; F444's tap reader (its D9) reads
  the kind with `noteKindFromTap`, so its taps land the same way.
- X1 Remove the watch welcome screen (his removal yes). `_layout.tsx` draws `<WelcomeScreen />` with no `IntroGate`;
  the qa-intro link line (418-419) and its import go. Delete onboarding/components/IntroSlides.tsx (after X3 moves
  the drawing out), onboarding/introSlides.ts and onboarding/qaIntro.ts. Nothing else imports them (grep proof). The
  first open no longer waits up to 2.5 s on a blank screen. The `intro_seen` key stays on old phones, unread.
- X2 QA and tests (fix the family). qa-device.yml: drop 'watchIntro' from `qaStandIns` and its comment (line 172).
  Delete qa/tour-first-run.yaml. The 12 flows' optional intro "Skip" steps stay as they are (they pass with no intro,
  as every cloud run since R-917 shows; editing 12 flows adds risk for nothing). Tests: delete
  test/onboarding/welcomeIntro.test.ts; delete the "intro screens" describe and its imports in
  test/tracker/watchStartAndIntro.test.ts (its start-card part stays); r917GymFirst.test.ts:158-161 becomes "the
  welcome is drawn with no intro gate"; delete welcomeUat.test.ts:73-77 and its import; delete the BEAT_CARD
  expectation and import in r957TotalEverywhere.test.ts; r704-erase-later-fixes.test.ts:55-57 checks WelcomeScreen
  only; backupCoverage.ts drops `intro_seen`. CI lists (critic A5): scripts/ci/whole-run-allowlist.json drops
  "tour-first-run.yaml" (line 66; whole_run_flows.py fails on a listed flow that is gone); apps/mobile/qa/
  run-device-qa.sh drops `utour` from GATE_PARTS (line 337) and the UTOUR lines (5691-5692). The words check of the
  deleted intro test block (watchStartAndIntro.test.ts:83-91) moves to the new card test (critic C2).
- X3 The drawing moves. New components/WatchPicture.tsx exports `WatchPicture({ height, face })`:
  IntroSlides' `WatchArt` watch body with `k = height / 300`, its colours (WATCH_BAND, WATCH_CASE, WATCH_CROWN,
  WATCH_FACE, WATCH_TRACK) and the strap border `rgba(255,255,255,0.18)` (at 0.08 the strap vanished on the card
  colour). `face: 'rest'` (the only face the cards use) draws the black face, the grey track, the accent ring and two
  words: "REST" (small caps, #9097A8) above "1:24" (Sora bold, #F4F5F7). The chips row and the other face words of
  WatchArt go (only the intro used them). The picture itself is hidden from screen readers; the card's hero row
  carries the label (X4).
- X4 The new card look: "design B, short" (owner yes 18 Dec 2026 19:53 IST, Gate line in proposal.md; board
  https://claude.ai/artifact/X9Ye1NKGhwQs54eD7v64DN, frames "Workout start", "After a tap on Install (Got it closes
  it)" and "Workout tab", dark and light). ONE component for both offers: new `src/components/WatchOfferCard.tsx`
  `WatchOfferCard({ busy, note, onInstall, onClose })`, used by WatchStartCard (active workout) and WatchInstallCard
  (Workout tab); each keeps its own show/hide rules and marks (unchanged). Both cards look the same. No title and no
  body line on the card. Layout at 360 dp (all sizes from the app tokens):
  - The card: background `color.surface`, border 1 dp `color.border`, radius `radius.lg` (20), overflow hidden. The
    old slim raised box of WatchStartCard goes.
  - Hero row, height 128 dp, `accessible`, `accessibilityRole="image"`, `accessibilityLabel` =
    `WATCH_WORDS.pictureLabel` "MettleUp on your watch: rest timer, next set and heart rate". Behind it a soft glow:
    react-native-svg `RadialGradient` (move IntroSlides' `introGlow` code) as an ellipse 60% wide and 78% high, centred
    at 50% / 52%, from `color.accent` at opacity 0.30 (dark) or 0.20 (light) to opacity 0 at its edge.
    In the centre: `WatchPicture({ height: 118, face: 'rest' })`. Left chip and right chip, each 80 dp wide, 10 dp from
    the card edge, centred on the hero height, text centred: a label (`type.size.caption`, bold, letterSpacing 0.5,
    `color.inkMuted`) over a value (`type.size.sub`, bold). Left: "NEXT SET" over "60 × 9" (`color.ink`). Right:
    "HEART" over "♥ 132" (#FF5A5F). These are picture words, the same in every state (as the welcome's picture was).
  - Motion: the accent ring sweeps slowly back and forth (6 s each way, linear, between 15% and 55% of the circle
    hidden) and the heart pulses (opacity 0.35 to 1, 1.6 s). Both stop and draw still when `useReduceMotion()`
    (components/ui/useReduceMotion.ts) is true. Use Reanimated, as that hook does.
  - Footer, padding 4 dp top and bottom, 12 dp left and right:
    - Before a tap: a full-width primary button, min height 48, radius 999, `color.accent` fill, `color.onAccent`
      text `type.size.sub` bold, one line, label `WATCH_WORDS.installFull` "Install MettleUp on your watch" (while
      busy: `WATCH_WORDS.opening` "Opening on your watch…"). Under it a centred text button, min height 48,
      `type.size.sub` semibold `color.inkSecondary`: `WATCH_WORDS.notNow` "Not now".
    - After a tap on Install, whatever the result (opened, installed, no watch connected, failed, unknown): the
      buttons go. In their place the result line (`installNote(r)`, the same lines as today: `opened`, `already`,
      `noWatch`, `fallback`), centred, `type.size.sub` semibold `color.ink`, `accessibilityLiveRegion="polite"`, and
      under it a centred text button `WATCH_WORDS.gotIt` "Got it" (same style as "Not now"). His condition (18 Dec
      2026): the card ALWAYS has a way to close, also when the watch could not install.
  - Closing: "Not now" and "Got it" both close the card at once and for good. Marks, as today: the start card is
    marked shown (`markStartCardDone`) when it first shows, so it never comes back; the Workout tab card is marked done
    (`markWatchCardDone`) on "Not now", on "Got it", and when the result is opened or installed. Today's rule stays:
    when the start card ends with no watch or a failure (not opened, not installed), the Workout tab card still shows
    once after the first finished workout, as the one second chance; its own "Not now" or "Got it" then ends it for
    good. So each card shows at most once, and each always has a close button. Settings > "Your watch" keeps its own Install row
    (app/settings/watch.tsx, unchanged), so a member who closed the card can still install later.
  - Measured on the board at 360 dp and text size 1.3: the card is 234 dp before a tap (today: start card 157 dp, tab
    card 182 dp) and 244 dp after a tap. The first set row ends 476 dp from the screen top (today 399 dp; 486 dp after
    a tap), so it stays on screen without a scroll. "Install MettleUp on your watch" is 250 dp in a 294 dp button: one
    line.
  - Words: new keys in `WATCH_WORDS` (src/tracker/services/watchInstall.ts): `installFull: 'Install MettleUp on your
    watch'` (his words) and `pictureLabel: 'MettleUp on your watch: rest timer, next set and heart rate'`. Delete
    `startBody` and `startTitle` (no other reader; grep first). Keep `cardTitle`, `cardBody` and `install`: Settings >
    "Your watch" still reads `cardTitle` (app/settings/watch.tsx:45); delete `cardBody` and `install` only if a grep
    shows no reader left.
- X5 Proof on the cloud phone. New QA-build stand-in 'watchCard' (tracker/services/qaWatch.ts): the link
  `mettleup://qa-watch?watch=missing|installed|none` sets the watch state that `readWatchState` and
  `readWatchStateQuick` answer in QA builds only (store and release builds carry no stand-in). It replaces
  'watchIntro' in `qaStandIns`. It lets a flow photograph both cards. The link must work after setup too (the old
  qa-intro link was read only on the welcome, `_layout.tsx:415`; after setup it would show "That link didn't work"):
  handle it where the set-up app reads its other qa links (critic C1).
- X6 iPhone: no watch app, so no watch card and no intro on iPhone today; no change there (parity line). The removal
  runs on iPhone too (shared code): its first open loses only the meta read.

Words (F445):

| Who | Where | Words |
|---|---|---|
| Member | Workout tab card line | Your {gym} membership is verified. |
| Member | its link | See your membership |
| Member | its close | Got it |
| Member | push, desk added by number fix (replaces E4's line) | {gym} added your number to their member list. Your membership is verified. |

Gemini (gemini-4-argon) proposed a longer card line naming the Gym tab and "Open "Gym"" for the link; the link "See
your membership" already says where it goes, and a longer line breaks "one short line" (main chat (b)). Its push
idea ("to our member list") was taken in part: "added your number" alone did not say to what.

Impact (F445, F446):

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `_layout.tsx` landing after the welcome | Skip for now, no-gym door, iPhone lost code, links waiting | still works: Skip for now opens the Gym tab; still works: no gym opens the Gym tab door | test/onboarding/f445Landing.test.ts; uat-1b-desk |
| verify-gym.tsx `leave` | join screen, Gym tab card, start-up restore, check-in poster | still works: a check-in poster join goes to the check-in | f445Landing.test.ts |
| InviteScreen found | held join, switch, door (1a) | still works: Verify later keeps the gym for the door | f445Landing.test.ts; ios-r917-join |
| `openWorkout` tap route | every notification tap | still works: a gym reminder tap opens the Gym tab | test/tracker/f445TapRoute.test.ts |
| Workout tab notices | What's new, backup, watch, plan ends | still works: What's new shows after an update | workoutNotices tests |
| IntroGate removal | first open, erase all data | still works: the erased bar shows on the welcome | r704 test; uat-e |
| watch cards (X4, design B short, his yes 18 Dec 19:53) | first workout start, Workout tab | still works: a watch that has the app shows no card; "Got it" always closes the card; Settings > "Your watch" still offers Install | watchCardLook test; uat-f446-watch |

Who sees what (added rows):

| Role or state | Sees | Can do |
|---|---|---|
| Member, verified on the welcome or after a join | the Workout tab, with "Your {gym} membership is verified." on top | See your membership, Got it, start a workout |
| Member, verify started from a Gym tab card | the Gym tab with the plan | use the Gym tab |
| Member, desk added them (note tap, next open) | the Workout tab with the card | as above |
| Member, new phone with a watch | the welcome at once (no watch screen); the watch card at the first workout start | Install on watch, Not now |

Other side: no panel change. The desk's actions reach the member as in "Other side" above; only the member's landing
place changes (note tap and next open: the Workout tab with the card).


## Finds from the combined Preview app (R-1103, added 19 Dec 2026)

His test of the combined Preview app (1a + 1b) on 19 Dec 2026 found 12 things (docs/CLAUDE-NOTES.md R-1103). Six
belong to 1b. The rows are F447, F450, F451, F452, F453 and F457 on the tracker.

- P1 F447 landing (R-1103 #1, #9). Every welcome exit lands on the Workout tab. `finishOnGymTab` no longer picks the
  Gym tab; the request card stays on the Gym tab. Cause of the jump to find in the build: a second `router.replace`
  to the Gym tab after the first draw (the `landOnGym` flag read late). The fix sets the tab before the first draw.
  R-1059 B1 was an engineering note, not his words; his 19 Dec words replace it. A verify from a Gym tab card and a
  check-in poster join keep their place.
- P2 F450 the notifications question (R-1103 #4). The 3 join call sites ask no more. The desk request asks right after
  it sends, under "Your request is with {gym}". Everyone else is asked by the workout's rest alert ask (the first
  workout) or the Gym settings switch. Why: the question then comes with a reason the member just read. This changes
  #108 item 2 ("right after the member joins"). F444 (iPhone) follows the same moments (its Gate line, 19 Dec 2026).
- P3 F457 (R-1103 #12). The "Last step: remove the MettleUp icon" sheet goes. After a pinned logo the sheet closes
  and `tell()` shows "{gym} is on your home screen." The not-added and blocked states stay.
- P4 F452 (R-1103 #6). The bill (`JourneyBill`) shows only on the plan step and after. `sale.plan` starts empty unless
  the request carries the person's plan (the join page answer). Cause of the 1,200 + 500 to find in the build: the
  sale's default plan is the gym's first plan.
- P5 F453 (R-1103 #7, part 1). The photo row moves from "More details" to the name step, under the name box. From a
  join request with a photo, the form reads it once (`owner_join_photo`, as `JoinPhoto.tsx`), turns it into a blob
  and treats it as a desk photo (saved by `saveMemberPhoto` after the member saves). Part 2 (ask the member for a
  photo) is its own change, ask-member-for-photo (F454).
- P6 F451 (R-1103 #5). A bug against the requirement "The member asks the desk from the app". The build finds the
  cause from the cloud phone log and the server answer and fixes it; no plan change.

Who sees what for P1-P5: the member sees P1-P3 and P5's join photo only on the panel; the desk sees P4 and P5. Other
side: P2's desk request still reaches the panel as before (requirement "The desk sees the request").

## Spec preamble (desk-request, moved here 18 Dec 2026 for openspec --strict)

# desk-request

User states that apply: adult not on the list (fresh proof, old proof), under 18, request sent, desk added (plan sold,
number fixed, added without a plan), declined, offline, app killed while waiting, notifications off ("Messages from my
gym" off), signed out (no gym link: not reachable). Roles: member, owner, desk, trainer.
