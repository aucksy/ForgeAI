# Tasks: desk-adds-missing-member (1b, R-1082)

Builder: a fresh chat at high effort (Full lane), given only this folder. Start after change 1a
(onboarding-signup-fixes) has landed; work in a fresh worktree of origin/main. Nothing heavy on the laptop: tests,
type checks and builds run in GitHub Actions. Every word quoted here (and in design.md "Words") is final. Paths in
section 2 start at apps/mobile/. A test "fails before" means: written first, pushed, red in CI, then the fix.

## 1. Database (supabase)

- [x] 1.0 Design board (before his yes; design.md "Design call"): one Claude Design board for the panel card "Members
  not on your list" (a plain row, a row with "You already have…" lines as owner and as desk, the "used in the app on
  another phone" line, an old-record row, the offline state, both confirms) made with the product-ux design method;
  the build follows the board he approves. Proof: the board link and his pick in the Gate.
  Made 17 Dec 2026: https://claude.ai/artifact/3yDjr1m4UaSSwgJ8FFYYqE (4 screens: 1 owner view, 2 desk view with the
  in-use, offline and "someone else" states, 3 confirm number change, 4 confirm close). Panel dark look (palette.ts,
  theme.ts ember button), words from design.md "Words". His pick goes in the Gate.
- [ ] 1.1 supabase: create `supabase/migrations/0167_desk_ask.sql` (if 0167 is taken on origin/main at build time, the
  next free number; header lines like 0161: owner yes needed, re-runnable, "Apply after 0161", test file, undo). In it:
  `member_ask_desk` (design E1: gym check, gym row lock, limits, one enquiry per app member, Joined-online skip, old
  record, DECLINED), `_join_waiting(uuid, text, uuid)` + the 2-argument wrapper (E2), the `member_membership` swaps
  (the `case when` test, and BOTH `_join_waiting` calls at 0150:36 and 0147:308 changed to pass `m.member_id`; each
  counted, as 0161), trigger `gym_members_r1082_closed` (E3), triggers `crm_records_r1082_number_set` (E4) and
  `crm_records_r1082_ask_closed` (E5), the kind checks (E6), the server done-rule list of 0098 (line 296) with
  'desk_ask', `_desk_ask_tidy()` and its one line in `hq_keep_rules_run` (E18), `gym_member_under18_delete` with the
  added lines (E18), grants (`member_ask_desk` to anon, authenticated), `notify pgrst`. Every enquiry write inside a
  trigger sits in its own exception block. Scenarios: every scenario of the spec that names the server. Proof: 1.2 green.
- [ ] 1.2 supabase: create `supabase/tests/0167_desk_ask.sql` (the 0950 test's style: one transaction, ends in an
  error so a paste changes nothing). Cases: no pending row -> NO_PROOF; basic gym -> GYM_CLOSED; claimable -> linked;
  first ask -> one enquiry with `deskAsk` + one alert; second ask within 24 h -> same enquiry, no new alert; 4th ask in
  a day -> TOO_MANY; a family member with the same number asks -> a second enquiry, the first untouched; an open
  Joined-online enquiry with her number -> joinWaiting answer, no block, no alert; old record -> `oldRecord` set and the
  old-record alert line; membership answer NOT_ON_ROSTER + deskAsk (through the real `member_membership`, S1); first
  plan sold -> linked, enquiry 'joined', one 'joined' note, pending row gone; claim by another number -> her request
  'joined' and pending row gone (A2); number changed on a claimable same-name record -> linked, one 'desk_added' note,
  one owner news alert; the same with another app member linked to that record -> nothing; number changed with no
  pending app member -> nothing; decline -> one 'desk_ask' note and NOT_ON_ROSTER + deskAskDeclined; ask again within 7
  days -> DECLINED; decline of a Joined online enquiry (no deskAsk) -> no note; member left -> request closed;
  `_desk_ask_tidy` after 31 days -> app link removed, no note; under-18 delete -> pending row and request link gone;
  every old alert and note kind still inserts. Proof: CI's supabase test job green (run id here).

## 2. Member app (apps/mobile, shared by Android and iPhone)

- [ ] 2.1 apps/mobile: `src/shop/gymApi.ts`: add `apiAskDesk(key)` -> `{ ok: true; linked: boolean } | { ok: false;
  problem: 'NO_PROOF' | 'OFFLINE' | 'OTHER' }` and `apiDeskRead(key)` -> `'in' | 'waiting' | 'declined' | 'notSent' |
  'offline'` (design E7: relink, then membership; 'waiting' = NOT_ON_ROSTER with deskAsk; 'declined' = with
  deskAskDeclined; 'notSent' = any other not-in answer). `apiRelink` unchanged. Parse `deskAsk` and `deskAskDeclined`
  in the membership answer where `joinWaiting` is parsed (find with `grep -rn "joinWaitingFrom" src`). Proof: new cases
  in `test/shop/gymApi.test.ts` for each answer and for offline (fails before).
- [ ] 2.2 apps/mobile: `src/shop/frontDesk.ts` FRONT_DESK_WORDS: add `askDesk: 'Ask the desk to add me'`, `sending:
  'Sending…'`, `askWhat(gym)`, `askNoProof`, `askFailed`, `askGymClosed(gym)`, `askTooMany`, `askedLines` (2 lines), `deskAskTitle(gym)`, `deskAskLine`, `useAnother: 'Use
  another number'`, `askDeclinedTitle(gym)`, `askDeclinedLine` with the words of design "Words". `src/shop/comeBack.ts`
  COME_BACK_WORDS: `deskNotYet` = "The desk has not replied yet. We will tell you as soon as they do."; add `verifying:
  'Verifying…'`. `notOnListButtons` gains `ask: boolean` (adult, a pending proof exists) and keeps `desk` for under 18
  only. Proof: frontDesk.test.ts and comeBack.test.ts cases (adult -> ask, no desk; under 18 -> desk, no ask).
- [ ] 2.3 apps/mobile: `src/onboarding/gymFirstApi.ts`: new `askDesk()` (design E8: `asking` store flag; linked ->
  `onFound`; sent -> `noteLeft('desk')` and `comeBack: 'asked'`; sent with joinWaiting -> `comeBack: 'sent'`; NO_PROOF
  -> `comeBack: 'verifyAgain'` with `askError: FRONT_DESK_WORDS.askNoProof`; GYM_CLOSED / TOO_MANY -> `askError` with
  their words (design "Words"); DECLINED -> `comeBack: 'declined'`; OFFLINE -> `comeBack: 'offline'`; OTHER ->
  `askError: FRONT_DESK_WORDS.askFailed`). `ComeBackNote` gains 'asked' and 'declined'. `readComeBack` desk branch uses
  `apiDeskRead` (E9): 'in' -> onFound; 'waiting' -> `comeBack: 'deskWait'` with `notYet: true`; 'declined' ->
  'declined'; 'offline' -> 'offline'; 'notSent' -> `comeBack: null` and the left mark dropped (the card offers "Ask the
  desk to add me" again, review A5). New store flag `reading` true while it runs. Proof:
  tests in `test/onboarding/gymFirstApi.desk.test.ts` with a faked gymApi: the F400 case (relink false, membership in
  -> found) fails before; a tap while reading does nothing.
- [ ] 2.4 apps/mobile: `src/shop/VerifyMembership.tsx` NotOnListCard: "Ask the desk to add me" (testID
  `verify-membership-ask-desk`) where `buttons.ask`, primary when "Become a member" is not shown, else a NamedGhost
  under it, with the small line `FRONT_DESK_WORDS.askWhat(gym)` = "We send your name and verified number to {gym}."
  under it; neither button shows while a request waits (deskAsk or joinWaiting); label `FRONT_DESK_WORDS.sending` and disabled while `asking`. `contactDesk` buttons only where
  `buttons.desk` (under 18). The 'asked' view: `COME_BACK_WORDS.sentTitle(gym)`, the two `askedLines`, "Try again"
  (testID `verify-membership-try-again`, label `COME_BACK_WORDS.tryingAgain` and disabled while `reading`), "Skip for
  now". The 'deskWait' line: `COME_BACK_WORDS.deskNotYet` when `notYet`, else the two `askedLines`. The 'declined'
  view: design E11 words, "Become a member" when `buttons.become`, the desk button when a desk number is known. Proof:
  VerifyMembership render tests per view (adult, under 18, asked, reading, not yet, declined, offline).
- [ ] 2.5 apps/mobile: Back (design E10). `src/shop/comeBack.ts` `backPressAction`: step 'notOnList' in hosts 'joinW'
  and 'back' -> new `BackAction` 'form' ('sent' keeps 'continue'; 'verifyForm' keeps 'later'). WelcomeScreen's Back
  handler (WelcomeScreen.tsx:781) runs for 'form': `const { triedNumber, attempt } = useGymFirst.getState();
  tryAnotherNumber(); useGymFirst.setState({ number: triedNumber, attempt });`. `src/app/verify-gym.tsx` Back
  (line 54): when `useGymFirst.getState().step === 'notOnList'`, run the same three lines instead of `leave()`.
  Scenarios: "Back from Try again screen (owner's case F426)" (welcome and Verify screen), "still works: Back on the
  WhatsApp waiting card", "still works: Back after Become a member". Proof: comeBack.test.ts table (old 'skip' row for
  notOnList becomes 'form'; 'sent' stays 'continue'; 'waiting' stays 'startAgain') and a verify-gym test; fails before.
- [ ] 2.6 apps/mobile: `src/shop/MembershipCard.tsx`: when the answer has `deskAsk`, draw the waiting card's look
  (the joinWaiting branch) with `FRONT_DESK_WORDS.deskAskTitle(gym)`, `deskAskLine`, "Try again" (testID
  `gym-desk-ask-try-again`, runs `apiDeskRead`, label "Trying again…" while it runs, 'in' -> reload the card) and the small
  "Use a different number" (opens the Verify screen at the number step). Card testID `gym-desk-ask-card`. On focus with a
  kept `deskAsk` answer, run `apiDeskRead` once. With `deskAskDeclined`: the declined words (E11). No other verify card
  renders with it (the Gym tab door and ShopScreen keep one membership card). Scenarios: "Gym tab while waiting (owner's
  case F426)", "app killed while waiting", "still works: Gym tab for a verified member". Proof: MembershipCard render
  tests for deskAsk, deskAskDeclined and a verified member.
- [ ] 2.7 apps/mobile: the note tap: 'desk_added' and 'desk_ask' notes open `/shop` (the route the server sends); check
  the note list type accepts the two kinds (find with `grep -rn "'joined'" src/shop src/notifications 2>/dev/null`).
  Proof: a test that a 'desk_added' note maps to `/shop`.

## 3. Admin panel (apps/dashboard)

- [ ] 3.1 apps/dashboard: `src/crm/logic/deskAsk.ts` (PURE): `deskAskOf(enquiry)` (reads the block defensively, as
  selfJoinOf), `waitingDeskAsks(enquiries)` (open, with block, newest first), `sameNameOthers(members, enquiry)` (same
  first and last name after trim, lower case and single spaces; not archived; another number; at most 3). Add
  `deskAsk?: EnquiryDeskAsk | null` to `Enquiry` in `src/crm/types.ts`. Proof: `test/crm/deskAsk.test.ts` (block
  missing, damaged, same name with other number, same number excluded, archived excluded, "sita  SHARMA" matches).
- [ ] 3.2 apps/dashboard: `src/crm/ui/DeskAskCard.tsx` (design E14 after the board of 1.0; testID `desk-ask-card`, rows
  `desk-ask-row`, section id `needs-desk-asks`); render it right below `<JoinedOnlineCard />` in
  `src/crm/ui/screens/Today.tsx`. Who sees it: the permission the Members screen's "Add member" button checks (find
  with `grep -rn "Add member" src/crm/ui/screens/Members.tsx`); "Update number on this record" also needs the owner role
  (`takerOf`/role check used for owner-only buttons, `grep -rn "isOwner" src/crm/auth/permissions.ts`). Skip enquiries
  with `selfJoin`. "Add as member" opens `MakeMemberFlow` with the enquiry and `phoneChecked: true` (Enquiries.tsx:1215
  passes it on). With `oldRecord`: "Open record" navigates to that member. "Update number on this record": shown only
  under the claim rule (a pure copy of 0133 `_claim_recent_ok` in `logic/deskAsk.ts`), hidden with the "used in the app
  on another phone" line when the store shows an app link to that record or its old number (PhoneLinksCard's data);
  confirm, then save the member's phone and note through the store's member save, then the enquiry patch `{ status:
  'joined', memberId, onlyIfOpen: true }`. "Close as not a member": confirm, then `declinePatch` (logic/decline.ts,
  onlyIfOpen). Offline (the store's online flag): buttons off with the offline line. A refused `onlyIfOpen` save shows
  "Someone else already handled this request.". Proof: render tests (hidden when empty; a row; old record; same-name
  line as owner and as desk; in-use line; trainer sees nothing; offline; error banner; someone else acted).
- [ ] 3.3 apps/dashboard: alerts: add 'desk_ask' to `src/crm/logic/gymAlerts.ts` kinds (type and list),
  `alertHandled.ts` (`desk_ask: 'enquiry'`, matched by `deskAsk.at`, not by time), `bellGroups.ts` (`desk_ask: 'now'`
  and button "See request" opening Today at `needs-desk-asks`), `alertInbox.ts` (ENQUIRY_KINDS and regex
  `/^(.+?) says they are a member/`), `needsYou.ts` (counts open desk asks). Keep `test/crm/alertNeedsSameList.test.ts`
  green. Proof: bell tests for the new kind; "See request" scrolls to the section; an alert for a re-asked request stays
  open until the request closes.
- [ ] 3.4 apps/dashboard: words: every panel line of design "Words" through `t()`; Hinglish twins in
  `src/crm/lang/hinglish.ts` (the given twins exactly; the alert, confirms, note and error written in the same style as
  the "Joined online" twins). Proof: the hinglish key test finds every new key.
- [ ] 3.5 apps/dashboard: demo gym: one waiting desk request in the demo data (find with `grep -rln "selfJoin" src/crm/demo
  2>/dev/null`) so the card shows in the demo. Proof: demo render test shows `desk-ask-card`.
- [ ] 3.6 apps/dashboard + deploy/panel: ADMIN_NEWS entry in `src/crm/logic/whatsNew.ts`: "Members whose number is not
  on your list can now ask you from the app. Add them or fix their number from "Today"." Help
  article in `deploy/panel/helpArticles.js` (panel help, "A member says their number is not on your list"): what the
  card shows, the three buttons, what the member sees after each. Member help (the joining article): "Not on the list?
  Tap "Ask the desk to add me". You will see it in the app as soon as the desk replies." Proof: helpArticles test green.

- [ ] 3.7 docs and public: privacy notice per design E17 (English and Hindi, the "what goes to your gym" row, the keep
  rows, the "What changed" line), the public copy rebuilt by its usual script, `docs/legal/data-flows.json` entry
  (line 875). Ships with the panel deploy. Proof: the notice test (if any) green and the diff.
  Date and re-ask (decided 17 Dec 2026, build 1a task 3.4 answer; re-checked at extra high 18 Dec 2026): this change
  moves "Last updated" in the English and Hindi notices to its deploy day and sets `TERMS_AGREED_VERSION`
  (apps/mobile/src/shop/joinTerms.ts) to the same date, with a new line in its history comment (test/shop/termsReask.test.ts
  ties the two). Members are asked to tick once. The "What changed" line names both the desk request (E17) and the
  TestFlight lines that 1a added without a new date.

## 4. Tests and UAT (Full lane)

- [ ] 4.1 .maestro / apps/mobile/qa: Android UAT flow `uat-1b-desk` (qa-device "uat" part, owner phone profile) with
  the QA gym and a QA number not on its list: verify -> "Your number is not on the list" -> tap
  `verify-membership-ask-desk` -> assert "Request sent to"; tap Try again -> assert "Trying again…" then the not-yet line;
  press Back -> assert the number step with the number in the box; open the Gym tab -> assert `gym-desk-ask-card` only;
  then the flow's server step adds the number to the QA gym's list record (the qa-device seed helper, as the u950 flow
  does) -> tap `gym-desk-ask-try-again` -> assert the membership card. Pictures at each step. Proof: run id, pictures
  read. Its iPhone twin runs in ios.yml with the same steps (no push step on iPhone). Proof: both run ids.
- [ ] 4.2 apps/dashboard e2e: a Playwright spec `e2e/r1082-desk-ask.spec.ts` on the demo or QA gym: the card shows,
  "Add as member" opens the filled form, "Update number on this record" asks and saves, "Close as not a member" asks and closes, the bell
  item's "See request" scrolls to the card. Proof: run id.
- [ ] 4.3 Timed live journey (F406 2.3, HANDOFF-UNTIMED): on the QA gym (after the owner's live yes), member asks on
  the QA phone -> time until the panel bell shows it (target 10 s); desk sells a plan -> time until the Android note (target 30 s)
  and until "Try again" moves her in (target 5 s). Write the times here; a miss is a finding. Proof: the times and pictures.
- [ ] 4.4 Regression: u950, r1014, u966, u1055 flows and their iPhone twins; dashboard r513 e2e (Joined online). Proof:
  run ids green.
- [ ] 4.5 Every UAT type (Full): offline ask and Try again; app killed while waiting; notifications off; under 18;
  declined; second phone of the same member (the request shows once); the ask on a Monday and on the 1st of a month (the
  request's follow-up day and "Asked {time}" use the India date); a basic-plan gym (GYM_CLOSED words). Proof: run ids and pictures.
- [ ] 4.6 Fresh-eyes review (fresh-eyes-screens helper): member role, moment "I paid at the desk but the app says my
  number is not on the list"; desk role, moment "a member at the counter says the app cannot find them". Pictures of
  every member view and the Today card, with 0.85.0 pictures as "before". Fix every real finding. Proof: the report.
- [ ] 4.7 docs: gap register rows (D:/Brain/Dev-Framework/gap-register.md) for F400 (CONTROL-UNTESTED and
  HANDOFF-UNTIMED repeats) with this change id and the proof of 2.3 and 4.3. Proof: the rows.

## 5. Live, preview, landing and proof

- [ ] 5.1 Live database (only with the Gate's owner yes naming the migrations): read which of 0153 and 0161 are live
  (the Supabase SQL editor in his personal Chrome window: `select proname from pg_proc where proname in
  ('_join_waiting','member_membership')` and the 0161 marker `position('joinDeclined' in pg_get_functiondef(...))`).
  Apply what his yes names, in number order, then 0167. Record each in `docs/release/live-db.json`. Proof: the reads
  and the record.
- [ ] 5.2 .github: push to `preview/desk-adds-missing-member` (MettleUp Preview); send him the "what to try" list:
  verify a number that is not on the list; tap "Ask the desk to add me"; see it on Today; try each of the three
  buttons; tap Try again; press Back; open the Gym tab. Fix his finds there. After his "looks good", a NEW commit writes
  `Preview yes: "<his words>" (<date time>)` here.
- [ ] 5.3 .github: push that commit to `land/desk-adds-missing-member`; read the robot result. Panel deploy through its
  normal gate after the release yes (ADMIN_NEWS first), BEFORE the app release (older panels drop unknown alert kinds,
  gymAlerts.ts:106). Proof: run ids, the "landed" line.
- [ ] 5.4 docs: system map rows in `docs/system-map/features.json` for the desk request (member side and panel side),
  `wi` F425 / F400 / F426, `sources` ["openspec/changes/desk-adds-missing-member"]. Proof: one row per F number.
- [ ] 5.5 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes verify.md, one row per
  scenario title, with proof and PASS. Proof: verify.md.

## 6. Alerts reach the phones (F434, F436; design E22-E28)

- [ ] 6.1 Live read before (Crispy Curves, gym id 7990a942-57f3-4154-bbaf-935bab0aa342; his standing yes for direct
  reads; write "direct read" next to it), in the Supabase SQL editor in his personal Chrome window. (a) The gym's
  messages of 17 Dec: `select created_at, from_gym from gym_talk_messages where gym_id = '<CC>' and created_at::date =
  '2026-12-17'` (check the column names in 0069 first; read no message text). (b) For the member of that thread:
  whether her `gym_members` row still exists, and her `member_push_notes` of any kind since 15 Dec with `why_done`.
  (c) If the reply was to a workout question, name that path's function and whether it calls `_push_note`. Write the
  time and the answers here. If a gym message path makes no note, stop and report to the main chat (E27).
- [ ] 6.2 apps/dashboard E22: `src/crm/logic/pushKeepAlive.ts` (hook `usePushKeepAlive`), called from `CrmApp.tsx` on
  start and on return to the front; marker `mu.push.on` set in the turn-on paths and removed in "Turn off on this
  device" and sign-out. Test first `test/crm/pushKeepAlive.test.ts`: (a) marker, allowed, server has no row -> one save;
  (b) marker, same address on the server -> no save call, one `owner_web_push_on` read; (c) address changed -> one
  save, marker updated; (d) subscription made with an old key -> unsubscribe, subscribe, save; (e) no marker (turned
  off, or never on) -> nothing; (f) marker of another sign-in or another gym (branch switch) -> nothing; (g)
  'default' or 'denied' -> no save, no prompt; (h) `browserPushSupport()` not 'yes' -> nothing, no throw; (i) save
  fails -> no message, one save at the next start. Proof: red then green run ids.
- [ ] 6.3 apps/dashboard E23: `NeedsYou.tsx` shows the alerts line when the marker is set and permission is 'denied'
  (`PUSH_WORDS.blocked`) or 2 starts in a row failed (`PUSH_WORDS.off` + `PUSH_WORDS.turnOn`), also when nothing else
  waits. Test: both cases show it; alerts on hides it; no marker hides it. A changed button needs a used test name
  (button-name lint). Proof: run id.
- [ ] 6.4 apps/mobile E24: after the terms tick unpauses saves (`src/shop/termsTickRun.ts`, the
  `setTermsPaused(false)` branch at line 203), call the push save once. Test first
  `test/shop/pushTokenAfterTerms.test.ts`: tick done + allowed + switch on -> one save; tick done + not allowed -> no
  save; iPhone -> no save. Proof: red then green run ids.
- [ ] 6.5 supabase E25: the 0167 test adds: a number fix makes a `desk_added` note after the link; "Close as not a
  member" makes the declined note; a member who left gets none. A red declined case: stop and report. Proof: CI
  supabase job green.
- [ ] 6.6 Timed live journeys (rule live-server-proof), after the panel deploy and the app release, on his phones (only
  he has them; they go in the 5.2 "what to try" list). He ticks the new terms on his Android member phone first. The
  build chat reads each answer in the Supabase SQL editor and writes the date, time and answer here:
  - L1 He opens the new admin app on his Android phone, then taps "Send a test alert" there. Read right after the tap:
    `select a.created_at, a.sent_at, a.shown_at, w.updated_at from gym_alerts a join gym_web_push w on w.sub_id =
    a.sub_id where a.gym_id = '<CC>' and a.kind = 'test_alert' order by a.created_at desc limit 1`. Pass: `shown_at`
    within 120 s of `created_at`, and `w.updated_at` is the phone's app open (E22 saved it).
  - L2 His member phone taps "Ask the desk to add me". Read: `select created_at, sent_at, sent_how from gym_alerts
    where gym_id = '<CC>' and kind = 'desk_ask' order by created_at desc limit 1`. Pass: `sent_at` within 70 s, AND his
    picture of the Android admin phone's notification with its time (`sent_at` is written before the send, 0076:192,
    so the picture is the proof of arrival).
  - L3 The desk updates the number on his Android member's record, then closes a second test request as not a member.
    Read: `select kind, created_at, done_at, why_done from member_push_notes where gym_id = '<CC>' and created_at >
    now() - interval '1 hour' order by created_at desc limit 5`. Pass: both notes `sent` within 120 s, AND his picture
    of each Android notification (`sent` is written before the send, 0054:214).
  - L4 The owner replies to his Android member's message. Same read. Pass: `gym_reply` `sent` within 120 s, and his
    picture.
  - L5 Read: `select platform, count(*) from member_push_tokens where gym_id = '<CC>' group by 1`. Pass: android 1 or
    more.
  A miss is a finding: fix it before 5.5. Proof: each read with its date and time, and the pictures.
- [ ] 6.7 docs: if 6.1 finds a gym message path that makes no note, tell the main chat (a fix outside 0167 needs his
  yes). E26 (iPhone, F444) and E27 (bell count, Group 3) are already decided (#108). Proof: the line here.

## 7. Workout tab after verify (F445) and no watch welcome screen (F446); design W1-W10, X1-X6

Paths start at apps/mobile/. 7.1-7.8 need no board. 7.9-7.10 needed the Gate line "Owner yes (F446 card look)":
it is in (18 Dec 2026 19:53 IST), so build them. Every new or
changed phone flow (7.10, 7.11) first runs in a try-out round on a lab/<topic> branch (all faults in one run), then
in the fence until 2 clean runs in a row (CLAUDE.md "Time lost" rule). Critic review of this section: review.md
"Delta R-1099".

- [ ] 7.1 Test first `test/onboarding/f445Landing.test.ts` (fails before): (a) `onFound` on the welcome sets
  `landVerified` to the gym name and not `landOnGym`; `takeLandVerified()` returns it once, then null; (b)
  `finishOnGymTab` still sets `landOnGym` (Skip for now); (c) `_layout.tsx` source: the `takeLandVerified` branch
  replaces '/workout', pushes `BACK_PICK_PATH` when a pick waits (and then shows no note), else calls
  `showVerifiedNote`; (d) verify-gym.tsx: found with no `from` and `afterJoinPath` '/workout' -> '/workout' plus the
  note; found with `from=gym` -> '/shop' with `requestGymSection('gym')`; found with `then=checkin` -> the check-in;
  "Verify later" unchanged; (e) MembershipCard pushes '/verify-gym?from=gym'; (f) InviteScreen found calls
  `toVerified`, which calls `showBackupNoteOnce()`; with `fromDoor` it goes to the Gym tab; `later` and `stayOld`
  still call `toGym`; the Find my gym proof exits that end on '/workout' call `showVerifiedNote`; (g) the welcome's
  several-gyms pick still runs in the `landOnGym` branch (Gym tab). Proof: red then green run ids.
- [ ] 7.2 `src/onboarding/gymFirstApi.ts` (W2): `landVerified: string | null` in the `GymFirst` state (default null),
  set in `onFound` where `landOnGym: true` was set, cleared where it was cleared; `export function takeLandVerified()`.
  `src/app/_layout.tsx` (W2): read `takeLandVerified()` before `takeLandOnGym()`, as design W2 says, and change the
  guard of the "just welcomed" branch to `!landed && !verifiedAt && !code && !checkIn`. In the same commit update
  test/onboarding/r917Build.test.ts:126 (it expects 'landOnGym: true' in gymFirstApi.ts; now 'landVerified:
  j.gymName'). Proof: 7.1 green, r917Build green.
- [ ] 7.3 `src/app/verify-gym.tsx` (W3): `from` param; `leave(found)` as design W3. `src/shop/MembershipCard.tsx:164`:
  '/verify-gym?from=gym'. `src/shop/InviteScreen.tsx` (W3, W4): `toVerified()`; when `fromDoor` (1a) push
  '/verify-gym?from=gym' (plus `&then=checkin` when asked) instead of '/verify-gym'. In the same commit update
  test/onboarding/r917Build.test.ts:200 (it expects `router.push('/verify-gym' as never)`; now the `?from=gym` path).
  Proof: 7.1 green, r917Build green.
- [ ] 7.4 `src/shop/verifiedNote.ts`, `src/shop/VerifiedNoteCard.tsx`, `src/lib/workoutNotices.ts` and
  `src/app/(tabs)/workout.tsx` (W7). Words in `VERIFIED_NOTE` in verifiedNote.ts, exactly: `line: (gym) => \`Your
  ${gym} membership is verified.\``, `see: 'See your membership'`, `close: 'Got it'`. Test
  `test/shop/verifiedNote.test.ts` (fails before): `pickNotice` returns 'verified' before 'setupGuess' and
  'whatsNew' and never waits a day; the card draws the line with the gym name; "See your membership" clears the store
  and opens '/shop' with `requestGymSection('gym')`; "Got it" clears and calls `onDone`; workout.tsx's
  `verifiedClosed` does not call `restNoticesToday`; `showVerifiedNote` twice for the same gym in one run shows once;
  demo -> no card. Proof: red then green.
- [ ] 7.5 Note taps (W5): `src/tracker/services/workoutAlerts.ts` `listenForAlertTaps(onRoute: (route: string, data:
  unknown) => void)`; `src/shop/pushPlan.ts` `noteKindFromTap`; `src/tracker/components/WorkoutPresenceHost.tsx`
  `openWorkout(route, data)` as design W5. Test `test/tracker/f445TapRoute.test.ts` (fails before): a tap with route
  '/shop' and push 'desk_added' (data map, and data with a `body` JSON string) -> '/workout' and the note; push
  'joined' -> same; push 'renew_due' or no push -> the Gym tab (R-86); no gym link -> the Gym tab; a cold-start tap
  before the gym store's first read waits for it (at most 2 s) and then lands on '/workout' with the note. Proof: red
  then green.
- [ ] 7.6 Next open (W6): `src/shop/membershipKept.ts` `keepMembership(memberId, answer, opts?: { quiet?: boolean })`
  shows the note when the replaced answer had `deskAsk` and the new one is a membership (not when `quiet`);
  `src/shop/MembershipCard.tsx` passes `{ quiet: true }`; `src/shop/deskAskFront.ts` (`startDeskAskFront()`, returns
  a stop function), started in `_layout.tsx` when status is 'ready'. Test `test/shop/deskAskFront.test.ts` (fails
  before): kept `deskAsk` + the background refresh (syncGymReminders) saves a membership first -> the note shows;
  PlanEndsCard's save first -> the note shows; MembershipCard's save -> no note; front read 'in' -> the note shows
  once; 'waiting' or offline -> nothing; no `deskAsk` -> no read; two fronts within a minute -> one read. Proof: red
  then green.
- [ ] 7.7 supabase (W8, inside 0167 before it goes live; no new migration): the 'desk_added' line in the E4 trigger is
  "{gym} added your number to their member list. Your membership is verified."; the 0167 test of task 6.5 asserts it.
  Proof: CI supabase job green.
- [ ] 7.8 Remove the watch welcome screen (X1, X2, X3): create `src/components/WatchPicture.tsx` from
  IntroSlides.tsx's `WatchArt` (design X3); then delete `src/onboarding/components/IntroSlides.tsx`,
  `src/onboarding/introSlides.ts`, `src/onboarding/qaIntro.ts`; `_layout.tsx` draws `<WelcomeScreen />` with no
  `IntroGate` and no qa-intro line; `.github/workflows/qa-device.yml` drops 'watchIntro' and its comment; delete
  `qa/tour-first-run.yaml`; the tests as design X2 lists; `src/backup/backupCoverage.ts` drops `intro_seen`;
  `../../scripts/ci/whole-run-allowlist.json` drops "tour-first-run.yaml"; `qa/run-device-qa.sh` drops `utour` from
  GATE_PARTS and the UTOUR lines. Grep proof before the commit (from apps/mobile): `grep -rn
  "IntroGate\|introSlides\|qaIntro\|qa-intro\|watchIntro\|INTRO_\|tour-first-run\|utour" src test qa
  ../../.github ../../scripts` prints nothing. New test `test/onboarding/f446NoIntro.test.ts`: `_layout.tsx` has no `IntroGate`;
  the 3 files are gone; `qaStandIns` has no 'watchIntro'; `WatchPicture` compact draws "1:24" and not "REST". Proof:
  red then green run ids, and the grep output.
- [ ] 7.9 Owner yes is in (proposal.md Gate, 18 Dec 2026 19:53 IST). The card look (design X3 + X4, "design B,
  short"): new `src/components/WatchPicture.tsx` (X3, face 'rest'); new `src/components/WatchOfferCard.tsx` (X4:
  hero row with glow, watch and the 2 chips, its accessibility label, the motion with `useReduceMotion()`, the footer
  before and after a tap); `src/tracker/components/WatchStartCard.tsx` and `src/components/WatchInstallCard.tsx` keep
  their show, hide and mark logic and render `WatchOfferCard`. Add `installFull` and `pictureLabel` to `WATCH_WORDS`;
  delete `startBody` and `startTitle`; keep `cardTitle` (Settings reads it). The QA stand-in (X5):
  `src/tracker/services/qaWatch.ts` ('watchCard' in `qaStandIns`, link `mettleup://qa-watch?watch=missing|installed|none`,
  read in `readWatchState` and `readWatchStateQuick` in QA builds only), read where the set-up app reads its other qa
  links, so it works after setup (not only on the welcome). Test `test/tracker/watchCardLook.test.ts` (written first,
  red): (a) both cards render `WatchOfferCard` with the button "Install MettleUp on your watch" and "Not now" and no
  title or body line; (b) for each install result (opened, installed, none, failed, unknown) the card shows that
  result's `installNote` line and "Got it", and no Install button; (c) "Got it" closes the card and, on the Workout tab
  card, calls `markWatchCardDone`; "Not now" does the same; (d) the hero row has `accessibilityLabel` = `pictureLabel`;
  (e) every `WATCH_WORDS` line passes the banned-word check (moved from the deleted intro block); (f) the stand-in does
  nothing without 'watchCard' in `qaStandIns`. Proof: red then green run ids.
- [ ] 7.10 Owner yes is in. Android UAT flow `qa/uat-f446-watch.yaml` (qa-device "uat" part, owner phone profile
  360 dp, font 1.3): fresh install -> the welcome shows (assert no "We found your watch") ->
  `mettleup://qa-watch?watch=missing` -> start the first workout -> assert "Install MettleUp on your watch" and "Not
  now", and the first set row visible without a scroll -> picture -> tap "Install MettleUp on your watch" (the cloud
  phone has no watch, so a no-watch or fallback line shows) -> assert "Got it" visible and the Install button gone ->
  picture -> tap "Got it" -> assert the card is gone -> finish the workout -> Workout tab -> assert "Install MettleUp on
  your watch" -> picture -> tap "Not now" -> assert the card is gone -> leave the tab and come back -> assert it is
  still gone. Add it as a new part `uf446` in `qa/run-device-qa.sh` (GATE_PARTS and a `qa_runs uf446 && uat_flow uf446
  uat-f446-watch.yaml` line, as the other parts) so whole_run_flows.py finds it run. The "no watch screen" assertion
  cannot fail on the cloud phone (no watch); f446NoIntro.test.ts is the proof of the removal. Proof: try-out run id, 2
  clean fence run ids, pictures read against the board frames (dark; light by the system dark-mode switch if the flow
  has it, else the board's light frames are the reference).
- [ ] 7.11 UAT for F445 (Full lane, both phones): add to `uat-1b-desk` (4.1) after the server step: the app shows the
  Workout tab card "Your {QA gym} membership is verified." -> tap "See your membership" -> the Gym tab with the plan.
  A second run verifies on the welcome with a number on the list -> the Workout tab with the card; a third starts on
  the Gym tab's verify card -> back on the Gym tab, no card. The iPhone twins in ios.yml do the same (no note step).
  Regression: u950, u966, ios-r917-join, uat-e (erase), r1060 door flows, and parts u239, u917 and uat green. Flows
  that verify with `find=found` (list them: `grep -ln "find=found" qa/*.yaml`, 17 today) now land on the Workout tab
  with the card first: update each one that expected the Gym tab after a verify, or that waits for a later notice
  (uat-rel-f239-a-join.yaml waits for the gymAdded card: tap "Got it" first; sub-join-gym.yaml:71-77). Proof: run
  ids and pictures read.
- [ ] 7.12 docs: `docs/system-map/features.json` rows for F445 and F446 (`sources`
  ["openspec/changes/desk-adds-missing-member"]); the help article for joining (deploy/panel/helpArticles.js, the
  member "verify your membership" article) says the app opens on the Workout tab after the verify; What's new draft
  line (member-words): "After you verify your gym membership, the app now opens on the Workout tab, ready for your
  workout." Proof: the rows, the article diff, the draft line.

## Open from build
