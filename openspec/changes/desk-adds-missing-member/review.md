# Review: desk-adds-missing-member (change 1b)

Reviewers: goldfish-promises and goldfish-critic (fresh, read-only, 17 Dec 2026). Each finding has the plan's fix.
"Fixed in" names the file of this change that now holds it.

## goldfish-promises

### SERIOUS

- P1 (proven) A live privacy promise becomes false. The notice says a number not on the gym's list is used "only to link
  you to your gym automatically … Nobody sees it", and that "Contact the front desk" opens WhatsApp and the member
  chooses to send (docs/legal/privacy.body.html:41; privacy-hi.body.html:41; apps/dashboard/public/privacy.html:54;
  docs/legal/data-flows.json:875 "who_sees: nobody at first"). The request sends name and number to Today and the bell.
  Fix: a task rewrites that paragraph, adds a row for "Ask the desk to add me" in the "what goes to your gym" table
  (privacy.body.html:98), adds the keep period (section 6), a "What changed" line, the Hindi twin, the public copy and
  data-flows; it ships with the panel. A line under the button says what is sent (P9). Fixed in: design.md E17,
  tasks.md 3.7.

### A

- P2 (proven) 30-day keep promise (privacy.body.html:222, keep rule 0147:380): the request copied the number into an
  enquiry with no end. Fix: a nightly keep rule closes a waiting request after 30 days and removes the app link from
  every request older than 30 days (no note to the member); section 6 row. Fixed in: design.md E18, tasks.md 1.1, 3.7.
- P3 (proven) Children: the under-18 delete (0144:29-46, `gym_member_under18_delete`) clears neither the pending
  number nor requests. Fix: it also deletes her pending row and closes her open requests, removing the app link.
  Fixed in: design.md E18, tasks.md 1.1, 1.2.
- P4 (suspected) Charged twice: a member with an open "Joined online" request (perhaps paid online) would also show in
  the new card, and "Add as member" there skips the locked Approve path. Fix: `member_ask_desk` never adds to an
  enquiry with a `selfJoin` block; it answers "already sent" and the app shows today's "Request sent" join card; the
  new card skips any enquiry with `selfJoin`; a test has both blocks. Fixed in: design.md E1, E14; tasks.md 1.2, 3.1.
- P5 (suspected) "Update number on this record" could move a number to the wrong person. Fix: the button is hidden
  when that record is already linked to a member's app (shows "This record is already linked to a member's app."); the
  line shows the record's "Member since {date}"; the server raises an owner-only news alert when a number changes after
  a request (the log the owner sees); owner only at first (question 2). Fixed in: design.md E4, E14; proposal Q2.

### B

- P6 (proven) iPhone gets no pushes (apps/mobile pushToken does nothing on iPhone; privacy.body.html:95), and pushes
  stop when "Messages from my gym" is off. Fix: member words promise the app, not a push: "You will see it here as
  soon as they reply."; scenarios split by platform. Fixed in: design.md Words, E13; spec.
- P7 (suspected) Back from "Request sent" after "Become a member" would offer it again. Fix: Back changes only for
  'notOnList' (the desk path); 'sent' keeps today's 'continue'; while a request waits (joinWaiting or deskAsk), the
  not-on-list card shows the waiting view, never "Become a member" or "Ask the desk to add me". Fixed in: E10, 2.5.
- P8 (proven) Lapsed members: the number may be on an old record the claim rule does not link (frontDesk.ts:21-22);
  "not on your list" is then false, and "Add as member" would make a duplicate. Fix: the request carries `oldRecord`;
  the alert and row say "Their number is on an old record"; the row offers "Open record" (renew there) instead of
  "Add as member". Fixed in: design.md E1, E14, Words.
- P9 (suspected) Nothing on screen says what is sent (Play data safety "Shared: No",
  docs/launch/PLAY-DATA-SAFETY-2026-11-03.md:36). Fix: under the button, "We send your name and verified number to
  {gym}." Fixed in: design.md E8, Words.

### C

- P10 Trainers: the card is for owner and desk; trainers get the bell line (first name only, no number) and no card.
  Fixed in: spec (trainer scenario), design.md Who sees what.
- P11 The mentor view's "age line" removed (already done before this review).
- P12 (already false, not this change) Terms and notice say 18+ only, yet the app has an under-18 path (R-950). Left
  as a follow-up for the legal owner (me), outside this change.
- P13 What's new said "in one tap"; now "from Today". Fixed in: tasks.md 3.6.

## goldfish-critic

Confirmed right: the F400 cause (pending row deleted on link, 0147:158; relink then answers not linked, 0147:225), and
the panel's member save fires an AFTER UPDATE trigger (crm_push upsert, 0024:150-153).

### SERIOUS

- S1 (proven) The waiting card could never show: member_membership calls the 2-argument `_join_waiting` (0150:36,
  0147:308) and the wrapper has no member id. Fix: the swaps change both calls to pass `m.member_id`. Fixed in: E2, 1.1.
- S2 (proven) "Update number on this record" could hand a real member's record to a stranger with the same name; her own
  app then answers NOT_ON_ROSTER (0055:87-88) and nobody tells her. Fix: owner only (question 2 pick changed); no
  button when an app member is linked to that record or to its old number ("This record is used in the app on another
  phone."); E4 refuses the same case on the server. Fixed in: E4, E14, proposal Q2.
- S3 (proven) Status 'won' does not exist (types.ts:360: open, joined, lost; enquiries.ts:89-94; 0098:321). Fix:
  'joined'. Fixed in: E3, E14, tasks.

### A

- A1 desk_ask alerts never close: add it to the server done-rule list (0098:296) and match on `deskAsk.at` in
  alertHandled.ts (not time). Fixed in: E15, 1.1, 3.3.
- A2 Claiming the number never calls `_r950_link` (only 0147:227, 0147:357), so requests stayed open and the old pending
  number could re-link later. Fix: E3 becomes a trigger on gym_members (phone or roster link set, or left_at set): it
  closes her open requests and deletes her pending row. Fixed in: E3, 1.1, 1.2.
- A3 One request per number, not per person (family members, walk-ins, Joined online). Fix: one enquiry per app member,
  never attached to another enquiry. Fixed in: E1, spec.
- A4 Number already on an old or archived record: "Add as member" leads nowhere and "Update number" cannot link a
  record the claim rule refuses. Fix: such rows show "Open record" with "Sell a plan to let them in."; "Update number on
  this record" only for records the claim rule accepts. Fixed in: E1, E14.
- A5 'notSent' must show "Ask the desk to add me" again (closed, expired, or an old WhatsApp-flow mark), not the waiting
  view. Fixed in: E9, 2.3.
- A6 Basic, read-only or suspended gyms refuse writes (0062:182-184, 0027:52); E3's write could break relink there. Fix:
  `member_ask_desk` checks the gym first and answers GYM_CLOSED ("{gym} cannot take requests in the app right now.
  Please talk to the front desk."); every enquiry write in triggers is in its own exception block and bumps the version
  only when a row changed. Fixed in: E1, E3, E4, E5.
- A7 Two desks at once and offline: "Update number" and "Close" use `onlyIfOpen`; the three buttons are off while the
  panel is offline with "You are offline. These buttons work when you are back online." Fixed in: E14, 3.2.
- A8 Back is wired only in WelcomeScreen (WelcomeScreen.tsx:781); /verify-gym Back runs leave() (verify-gym.tsx:54);
  'verifyForm' returns 'later' first (comeBack.ts:91); `tryAnotherNumber` sets attempt 2 (gymFirstApi.ts:596). Fix: the
  welcome hosts use 'form'; verify-gym.tsx Back on step notOnList goes to the number step; 'form' keeps the old
  attempt. Fixed in: E10, 2.5.
- A9 Spam: limits 30 requests a day per gym and 3 a day per app member (as 0077:184-186); the gym row is locked first
  (0077:176); the version bumps only on a change; a new ask within 7 days of "Close as not a member" answers DECLINED
  and shows the declined card. Fixed in: E1.

### B

- `_push_note` needs a uuid reference (0054:65): her member id. Fixed in: E5.
- No permission check exists on JoinedOnlineCard: the card uses the Members screen's Add member permission (named in
  task 3.2). Fixed in: E14, 3.2.
- Bell scroll: a Today section id `needs-desk-asks` (as `needs-online-joins`, Today.tsx:229); "Needs you" (needsYou.ts:14)
  counts desk asks. Fixed in: E15, 3.3.
- The plan is sold inside the Add member form (MemberFormSheet.tsx:72-75); the form gets `phoneChecked` so the desk sees
  the number is verified (Enquiries.tsx:1215). Fixed in: E14, 3.2.
- Privacy and keep rules: same as promises P1-P3. Tests: an iPhone twin of the UAT flow; times as targets (panel bell
  within 10 s, Android note within 30 s, Try again in within 5 s); Monday and the 1st are run (the follow-up day uses
  the India date). Release order: panel deploy before the app release (older panels drop unknown alert kinds,
  gymAlerts.ts:106). Fixed in: 4.1, 4.3, 4.5, 5.3.
- Design call: the "You already have" sub-rows with their own buttons and confirms make a new card (config.yaml:53).
  Decision: a Claude Design board is needed before his yes. Gate updated.

### C

- Left or deleted members: their open requests close at once (the gym_members trigger on left_at) and after 30 days
  (E18). Name edited by the desk -> NAME_MISMATCH (0055:96-98): later. 'desk_added' tag once per member ever: the tag
  gets the time. Fixed in: E3, E4.

Not read by the critic: system map, openspec/specs, gymApi.ts, membership.ts, member_claim_phone body, cloud.ts pull,
PhoneLinksCard, alertInbox, Hinglish, demo data, the 0950 test.

## Delta 18 Dec (F434, F436 added; goldfish-critic on the delta only, 18 Dec 2026)

- S1 (proven) The keep-alive would turn alerts back on after "Turn off on this device", on in-app-only devices and for
  the next person on a shared device. Fixed: E22 runs only with a per-sign-in marker set by a turn-on and removed by
  turn-off and sign-out; tests 6.2 (e)(f).
- A1 (proven) The F434 cause was not proven: `sent_at` is written before the send; 401/403/5xx/budget lose the push and
  keep the row. Fixed: design states it; E22 also re-subscribes when the key changed; L1 reads `shown_at` by `sub_id`;
  L2 needs his picture. The Worker log was not read (Cloudflare signed out in his window on 18 Dec; I did not sign in).
- A2 (proven) A branch switch would move the phone's address to another gym. Fixed: the marker holds the gym and the
  sign-in; test 6.2 (f).
- A3 (proven) The app already saves at start, front, join and switch-on; only the terms tick was missing, and Android
  never asks permission for gym notices. Fixed: E24 adds the save after the terms tick; the permission ask is a new
  system prompt and goes to the main chat for his yes (6.7).
- A4 (proven) `owner_talk_reply` refuses without a live row (0069:334-336), so my "no live row" cause was wrong. Fixed:
  design says the cause is not proven; 6.1 reads `gym_talk_messages`, her row and her notes, and the workout-question
  path.
- A5 (proven) "Needs you" returns nothing on a quiet day and uses its own words. Fixed: E23 shows the card with only the
  alerts line, names `PUSH_WORDS.blocked`, `PUSH_WORDS.off`, `PUSH_WORDS.turnOn`, and reads the hook's store.
- B1 (proven) The E25 fallback insert could not work and would skip the "member who left" check. Fixed: removed; a red
  declined test means stop and report.
- B2 Fixed: 6.2 (b) "no save call, one `owner_web_push_on` read".
- B3 Fixed: E22 runs only when `browserPushSupport() === 'yes'`; the shell is `CrmApp.tsx`; test 6.2 (h).
- B4 Answered: trainers' devices get the desk_ask push with the first-name line, as their bell (E28).
- B5 Fixed: L1 joins `gym_web_push` by `sub_id`; L2 and L3 need his pictures because `sent` is written before the send.
- Correction (18 Dec 2026, main chat, from origin/main): A3's "Android never asks permission for gym notices" was
  wrong. GymFirstJoin.tsx:193, gymFirstApi.ts:397, InviteScreen.tsx:191 and GymSettings.tsx:125,167 call
  `ensureAlertPermission` after the join or when "Messages from my gym" turns on. No second ask (his words, #108).
  Fixed in: design live reads and E24; tasks 6.7.

## Delta R-1099 (F445, F446; 18 Dec 2026)

goldfish-critic, fresh, given the change, the system map and the code (it read change 1a from the wt-r1081 worktree).
Every finding was checked against the code before the fix (r917Build.test.ts:126, whole-run-allowlist.json:66 and
run-device-qa.sh:337/5692 read again).

| # | Finding | Fixed in |
|---|---|---|
| S1 | The new Workout-tab exit would drop 1a's "backups are off" note (`showBackupNoteOnce()` in 1a's `toGym` and `onFound`) | design G5, W2, W4; task 7.1(f); spec "backups were off" |
| A1 | Several gyms in back mode ends in `finishOnGymTab` (`landOnGym`), so the pick check in the verified branch was dead | W1, W2 (pick stays on the Gym tab as today; the pick's join lands on the Workout tab); spec "several gyms"; 7.1(g) |
| A2 | The next-open card lost a race: syncGymReminders, PlanEndsCard and MembershipCard save a fresh answer first and wipe `deskAsk` | W6 rewritten: the card follows the change inside `keepMembership`; MembershipCard is quiet; task 7.6 tests each reader first |
| A3 | A note tap that starts a closed app read the gym link before the store filled; W5 and W6 could show the card twice | W5 waits for the store's first read (at most 2 s); W7 once per run per gym; tasks 7.4, 7.5; spec "she taps the note while the app is closed" |
| A4 | r917Build.test.ts:126 and :200 would go red | tasks 7.2, 7.3 update them in the same commit |
| A5 | Deleting tour-first-run.yaml would turn CI red (whole-run allowlist, the utour part); the new flow had no part | X2; tasks 7.8 (edits and wider grep), 7.10 (part `uf446`) |
| B1 | Find my gym proof joins land on the Workout tab with no card | W1, W4 (they get the card); spec "verified through Find my gym" |
| B2 | A verify restored at start-up loses where it started | W1 (follows the default; rare; accepted) |
| B3 | The card's "Got it" would hold other cards back a day; 17 `find=found` flows not listed | W7 (`verifiedClosed` without rest); task 7.11 (flows and parts u239, u917, uat) |
| B4 | W4 left the gym name open | W4 (`held?.gymName ?? link?.gymName`) |
| B5 | `from=gym` on /verify-gym for door joins is likely never reached (door joins exit through `toVerified`) | kept (harmless); 7.1(f) tests the `toVerified` exit |
| C1 | The flow's "no watch screen" check cannot fail; the qa-watch link was read only on the welcome | X5, tasks 7.9, 7.10 |
| C2 | Deleting the intro test drops the watch words check | X2, task 7.9 |
| C3 | Words: no "check", "Last" or "Today" | none needed |

Also added after this review: the CLAUDE.md "Time lost" rule of 18 Dec (a new or changed phone flow runs a try-out
round on lab/<topic>, then the fence until 2 clean runs) in the section 7 header.

Board check (product-ux method): made with the Design type from the app's own colours, fonts and words at 360 dp and
text size 1.3, looked at in Chrome. Fixed before sending: the watch strap was invisible on the card colour (border
0.08 -> 0.18); a sticky claimed the start card gets shorter, but as drawn it is the same height (the first set row
stays where it is), so the sticky now says that.

## Build change to 0167 (18 Dec 2026)
| Change | Why | Scope check |
|---|---|---|
| 0167's declined answer gains one read-only field `joinOpen` (= not `_self_join_closed(g)`) | E11 addendum A1 (main chat, "A1 B1 C1"): the Gym tab card needs to know if the gym takes members online, and the gym preview has no such field | Additive and read-only; no table, no write, no other field changes. 0167 is not live yet; the owner's Gate yes names 0167 ("Yes all 3 picks", 18 Dec 2026 12:41 IST), so this stays inside that yes. The owner is told in the next report. |

## Delta R-1103 (goldfish-critic, 19 Dec 2026)

Reviewed the planning chat's first R-1103 draft (main 0ede52cb4). The build chat had already built 8.1-8.6 on
build/r1097-desk, so the plan on main now copies the branch's text and adds only what the review found missing.
- SERIOUS: a join photo kept as the member photo breaks the 30-day promise. Fix: task 8.8, design P8.
- A: plan and build disagreed (F450 moments, F457 line). Fix: the branch's text is the plan; no "short line" toast.
- A: frontDesk.ts was the wrong file; the default plan lives in SellMembershipSheet.tsx useSale; the photo enquiry id
  comes from RequestSheet; route names (/shop) and testIDs were wrong; connectGym.ts and old tests were missed. Fix:
  the branch's built tasks; 8.7 names RequestSheet.
- A: #5's symptom was out of date (R-1104: the phone admin app got the alert; the desktop ran the live panel without
  1b). Fix: the branch's 8.3 and its spec "the panel sees the request only after the panel update".
- B: never-works-out members never asked (8.9); the question could cover the reason (8.9); push save after a grant is
  done by the branch's syncPushToken; Settings logo words unchanged; walk-in default covered by his words (P10); proof
  from a real join request (8.10); a late join photo replacing the desk photo (8.7).
- C: ADMIN_NEWS names F452 and F453 (8.11).

