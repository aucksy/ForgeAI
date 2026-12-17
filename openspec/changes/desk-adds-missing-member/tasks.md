# Tasks: desk-adds-missing-member (1b, R-1082)

Builder: a fresh chat at high effort (Full lane), given only this folder. Start after change 1a
(onboarding-signup-fixes) has landed; work in a fresh worktree of origin/main. Nothing heavy on the laptop: tests,
type checks and builds run in GitHub Actions. Every word quoted here (and in design.md "Words") is final. Paths in
section 2 start at apps/mobile/. A test "fails before" means: written first, pushed, red in CI, then the fix.

## 1. Database (supabase)

- [ ] 1.1 supabase: create `supabase/migrations/0167_desk_ask.sql` (if 0167 is taken on origin/main at build time, the
  next free number; header lines like 0161: owner yes needed, re-runnable, "Apply after 0161", test file, undo). In it:
  `member_ask_desk` (design E1), `_join_waiting(uuid, text, uuid)` + the 2-argument wrapper (E2), the
  `member_membership` swap adding `or w ? 'deskAsk' or w ? 'deskAskDeclined'` (counted swap, 1 hit, as 0161), the
  `_r950_link` replacement with the closing statement (E3; the rest of its body copied exactly from 0147), the two
  triggers (E4, E5), the kind checks (E6), grants (`member_ask_desk` to anon, authenticated), `notify pgrst`.
  Scenarios: every scenario of the spec that names the server. Proof: 1.2 green.
- [ ] 1.2 supabase: create `supabase/tests/0167_desk_ask.sql` (the 0950 test's style: one transaction, ends in an
  error so a paste changes nothing). Cases: no pending row -> NO_PROOF; claimable -> linked; first ask -> one enquiry
  with `deskAsk` + one alert; second ask within 24 h -> same enquiry, no new alert; open enquiry with her number ->
  that one gets the block; membership answer NOT_ON_ROSTER + deskAsk; first plan sold -> linked, enquiry won, one
  'joined' note; number changed on a same-name record with a plan -> linked, enquiry won, one 'desk_added' note;
  number changed with no pending app member -> nothing; decline -> one 'desk_ask' note and NOT_ON_ROSTER +
  deskAskDeclined; decline of a Joined online enquiry (no deskAsk) -> no note; every old alert and note kind still
  inserts. Proof: CI's supabase test job green (run id here).

## 2. Member app (apps/mobile, shared by Android and iPhone)

- [ ] 2.1 apps/mobile: `src/shop/gymApi.ts`: add `apiAskDesk(key)` -> `{ ok: true; linked: boolean } | { ok: false;
  problem: 'NO_PROOF' | 'OFFLINE' | 'OTHER' }` and `apiDeskRead(key)` -> `'in' | 'waiting' | 'declined' | 'notSent' |
  'offline'` (design E7: relink, then membership; 'waiting' = NOT_ON_ROSTER with deskAsk; 'declined' = with
  deskAskDeclined; 'notSent' = any other not-in answer). `apiRelink` unchanged. Parse `deskAsk` and `deskAskDeclined`
  in the membership answer where `joinWaiting` is parsed (find with `grep -rn "joinWaitingFrom" src`). Proof: new cases
  in `test/shop/gymApi.test.ts` for each answer and for offline (fails before).
- [ ] 2.2 apps/mobile: `src/shop/frontDesk.ts` FRONT_DESK_WORDS: add `askDesk: 'Ask the desk to add me'`, `sending:
  'Sending…'`, `askNoProof`, `askFailed`, `askedLines` (2 lines), `deskAskTitle(gym)`, `deskAskLine`, `useAnother: 'Use
  another number'`, `askDeclinedTitle(gym)`, `askDeclinedLine` with the words of design "Words". `src/shop/comeBack.ts`
  COME_BACK_WORDS: `deskNotYet` = "The desk has not replied yet. We will tell you as soon as they do."; add `verifying:
  'Verifying…'`. `notOnListButtons` gains `ask: boolean` (adult, a pending proof exists) and keeps `desk` for under 18
  only. Proof: frontDesk.test.ts and comeBack.test.ts cases (adult -> ask, no desk; under 18 -> desk, no ask).
- [ ] 2.3 apps/mobile: `src/onboarding/gymFirstApi.ts`: new `askDesk()` (design E8: `asking` store flag; linked ->
  `onFound`; sent -> `noteLeft('desk')` and `comeBack: 'asked'`; NO_PROOF -> `comeBack: 'verifyAgain'` with
  `askError: FRONT_DESK_WORDS.askNoProof`; OFFLINE -> `comeBack: 'offline'`; OTHER -> `askError:
  FRONT_DESK_WORDS.askFailed`). `ComeBackNote` gains 'asked' and 'declined'. `readComeBack` desk branch uses
  `apiDeskRead` (E9): 'in' -> onFound; 'waiting' -> `comeBack: 'deskWait'` with `notYet: true`; 'declined' ->
  'declined'; 'offline' -> 'offline'; 'notSent' -> 'deskWait'. New store flag `reading` true while it runs. Proof:
  tests in `test/onboarding/gymFirstApi.desk.test.ts` with a faked gymApi: the F400 case (relink false, membership in
  -> found) fails before; a tap while reading does nothing.
- [ ] 2.4 apps/mobile: `src/shop/VerifyMembership.tsx` NotOnListCard: "Ask the desk to add me" (testID
  `verify-membership-ask-desk`) where `buttons.ask`, primary when "Become a member" is not shown, else a NamedGhost
  under it; label `FRONT_DESK_WORDS.sending` and disabled while `asking`. `contactDesk` buttons only where
  `buttons.desk` (under 18). The 'asked' view: `COME_BACK_WORDS.sentTitle(gym)`, the two `askedLines`, "Try again"
  (testID `verify-membership-try-again`, label `COME_BACK_WORDS.tryingAgain` and disabled while `reading`), "Skip for
  now". The 'deskWait' line: `COME_BACK_WORDS.deskNotYet` when `notYet`, else the two `askedLines`. The 'declined'
  view: design E11 words, "Become a member" when `buttons.become`, the desk button when a desk number is known. Proof:
  VerifyMembership render tests per view (adult, under 18, asked, reading, not yet, declined, offline).
- [ ] 2.5 apps/mobile: `src/shop/comeBack.ts` `backPressAction`: steps 'notOnList' and 'sent' in hosts 'joinW', 'back'
  and 'verifyForm' -> new `BackAction` 'form'. Each host's Back handler (find with `grep -rn "backPressAction" src`)
  runs for 'form': `const n = useGymFirst.getState().triedNumber; tryAnotherNumber(); useGymFirst.setState({ number:
  n });`. Scenarios: "Back from Try again screen (owner's case F426)", "still works: Back on the WhatsApp waiting
  card". Proof: comeBack.test.ts table (old 'skip' row becomes 'form'; 'waiting' still 'startAgain'); fails before.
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
- [ ] 3.2 apps/dashboard: `src/crm/ui/DeskAskCard.tsx` (design E14; testID `desk-ask-card`; rows testID
  `desk-ask-row`); render it right below `<JoinedOnlineCard />` in `src/crm/ui/screens/Today.tsx`. "Add as member" opens
  `MakeMemberFlow` (from `./screens/Enquiries`) with the enquiry. "Update number on this record": confirm dialog (the kit's confirm
  used by JoinedOnlineCard's decline), then save the member's phone and note through the store's member save, then the
  enquiry patch `{ status: 'won', memberId }`. "Close as not a member": confirm, then `declinePatch` (logic/decline.ts) through
  the store's enquiry save. Buttons only when the same permission as JoinedOnlineCard's "Make member" allows. Proof:
  render tests (hidden when empty; a row; same-name line; trainer sees no buttons; error banner on a failed save).
- [ ] 3.3 apps/dashboard: alerts: add 'desk_ask' to `src/crm/logic/gymAlerts.ts` kinds (type and list),
  `alertHandled.ts` (`desk_ask: 'enquiry'`), `bellGroups.ts` (`desk_ask: 'now'` and button "See request" opening Today
  at `desk-ask-card`), `alertInbox.ts` (ENQUIRY_KINDS and regex `/^(.+?) says they are a member/`). Keep
  `test/crm/alertNeedsSameList.test.ts` green (desk_ask is a job). Proof: bell tests for the new kind; "See request"
  navigates to Today.
- [ ] 3.4 apps/dashboard: words: every panel line of design "Words" through `t()`; Hinglish twins in
  `src/crm/lang/hinglish.ts` (the given twins exactly; the alert, confirms, note and error written in the same style as
  the "Joined online" twins). Proof: the hinglish key test finds every new key.
- [ ] 3.5 apps/dashboard: demo gym: one waiting desk request in the demo data (find with `grep -rln "selfJoin" src/crm/demo
  2>/dev/null`) so the card shows in the demo. Proof: demo render test shows `desk-ask-card`.
- [ ] 3.6 apps/dashboard + deploy/panel: ADMIN_NEWS entry in `src/crm/logic/whatsNew.ts`: "Members whose number is not
  on your list can now ask you from the app. Add them on Today in one tap, or fix the number on their record." Help
  article in `deploy/panel/helpArticles.js` (panel help, "A member says their number is not on your list"): what the
  card shows, the three buttons, what the member sees after each. Member help (the joining article): "Not on the list?
  Tap "Ask the desk to add me". We tell you when the desk adds you." Proof: helpArticles test green.

## 4. Tests and UAT (Full lane)

- [ ] 4.1 .maestro / apps/mobile/qa: Android UAT flow `uat-1b-desk` (qa-device "uat" part, owner phone profile) with
  the QA gym and a QA number not on its list: verify -> "Your number is not on the list" -> tap
  `verify-membership-ask-desk` -> assert "Request sent to"; tap Try again -> assert "Trying again…" then the not-yet line;
  press Back -> assert the number step with the number in the box; open the Gym tab -> assert `gym-desk-ask-card` only;
  then the flow's server step adds the number to the QA gym's list record (the qa-device seed helper, as the u950 flow
  does) -> tap `gym-desk-ask-try-again` -> assert the membership card. Pictures at each step. Proof: run id, pictures
  read.
- [ ] 4.2 apps/dashboard e2e: a Playwright spec `e2e/r1082-desk-ask.spec.ts` on the demo or QA gym: the card shows,
  "Add as member" opens the filled form, "Update number on this record" asks and saves, "Close as not a member" asks and closes, the bell
  item's "See request" scrolls to the card. Proof: run id.
- [ ] 4.3 Timed live journey (F406 2.3, HANDOFF-UNTIMED): on the QA gym (after the owner's live yes), member asks on
  the QA phone -> time until the panel bell shows it; desk sells a plan -> time until the phone's note and until "Try
  again" moves her in. Write the times here. Proof: the times and pictures.
- [ ] 4.4 Regression: u950, r1014, u966, u1055 flows and their iPhone twins; dashboard r513 e2e (Joined online). Proof:
  run ids green.
- [ ] 4.5 Every UAT type (Full): offline ask and Try again; app killed while waiting; notifications off; under 18;
  declined; second phone of the same member (the request shows once); a Monday and the 1st of a month are not relevant
  (no dates in this flow) and are skipped with that reason. Proof: run ids and pictures.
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
  normal gate after the release yes (ADMIN_NEWS first). Proof: run ids, the "landed" line.
- [ ] 5.4 docs: system map rows in `docs/system-map/features.json` for the desk request (member side and panel side),
  `wi` F425 / F400 / F426, `sources` ["openspec/changes/desk-adds-missing-member"]. Proof: one row per F number.
- [ ] 5.5 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes verify.md, one row per
  scenario title, with proof and PASS. Proof: verify.md.

## Open from build
