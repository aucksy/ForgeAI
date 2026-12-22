# Proposal: "my membership is not found" goes to the desk (change 1b of Group 1)

Tracker rows: F425, F400, F426, F434, F436, F445, F446. Built after change 1a (onboarding-signup-fixes) lands.

## Owner summary

**What you asked (your words, 17 Dec 2026).**
- "change the contact Front desk journey to move from WhatsApp and let the user information that is name and phone
  number directly go to Admin panel so Admin user can just tap with pre-filled information and add the member with
  correct membership or edit it if any possible duplicates are found with another phone number but same name".
- "After user taps Try again after doing the contact the front desk journey, the try again button does not do anything."
- "If user comes back from this try again screen by pressing back button, they are just landed inside the app directly."

**My view, in 3 lines.**
1. Right call. The WhatsApp message asks a busy desk to retype a name and number. A request in the panel with one
   "Add as member" tap removes the typing and the mistakes.
2. "Try again" did nothing for a real reason: when the desk sold a plan, the server linked the member already, and the
   app's question ("is my number linked yet?") then answered "no". The fix asks the membership itself.
3. The member never waits blind: one card on the Gym tab says the desk has the request, and the app opens their plan by
   itself the moment the desk adds them, with an alert.

**What changes for the member (Android and iPhone).**
- "Your number is not on the list" offers "Ask the desk to add me" (it was "Contact the front desk", which opened
  WhatsApp). One tap sends their name and verified number to the gym's panel. The card then says "Request sent to
  {gym}", "We sent your name and number to the {gym} desk." and "You will see it here as soon as they reply."
- "Become a member" stays for people who are new to the gym.
- Members under 18 keep today's "Contact the front desk" (WhatsApp or call): nothing is kept for children.
- Under the button: "We send your name and verified number to {gym}." The privacy notice changes the same day: today it
  says nobody sees a number that is not on the list; it will say the gym sees it only after the member taps.
- "Try again" shows "Trying again…" on the button, asks the server fresh, and moves them in as soon as the desk added them.
  If not yet: "The desk has not replied yet. You will see it here as soon as they do."
- Back from that card goes to the step before (the number step, with their number in the box), never straight into the app.
- The Gym tab shows one card, "Your request is with the {gym} desk", until the desk adds them. Then the app shows their plan
  at the next open or "Try again". On Android a notification also says "{gym} added your number to their member list.
  Your membership is verified." (iPhone gets no pushes today.)

**What changes for the desk and owner (admin panel).**
- A new request on Today, "Members not on your list", with the member's name and verified number filled in, and an alert in the
  bell: "{first} says they are a member, but their number is not on your list. Open "Today" to see the request."
- "Add as member": the usual Add member form, filled in, then Sell membership on the plan the desk picks.
- If the list has someone with the same name and another number, the request says "You already have {name} with number
  {number} ({plan})." and "Update number on this record" changes that record's number to the verified one (asks first; the old number stays in the record's notes). The member is let in
  at once and told.
- If the number is on an old record (plan ended over a year ago): "Open record" and "Sell a plan to let them in."
- "Close as not a member": closes the request; the member's app says the desk could not find them and offers "Become a member".

**Also in this change (your words, 18 Dec 2026, R-1099).**
- F445: after the verify, the app opens on the Workout tab, not the Gym tab, on both phones. One short card on top says
  "Your {gym} membership is verified." with "See your membership" (opens the Gym tab) and "Got it". The same happens
  when the desk adds them (the alert tap, or the next app open). A member who started the verify from the Gym tab goes
  back to the Gym tab. "Skip for now" (not verified) still opens the Gym tab, where their request card is.
- F446: the "We found your watch" welcome screen goes (Android). The app opens faster (it no longer waits up to 2.5 s
  for the watch). The watch offer stays: the card at the first workout start and the Workout tab card after the first
  finished workout. Both cards get the small watch picture on the right (before/after board; built only after your
  yes on it). iPhone: no watch app, so no change.

**Who sees what and the other side:** design.md tables (both roles, how fast, how told).

**Design:** the panel request uses the look of the existing "Joined online" request (same row, same buttons place);
the member's cards reuse today's "Request sent" and "Waiting for {gym} to confirm" cards. The critic found the panel card
is a new card (the "You already have {name}…" lines with their own buttons), so a design board comes before your yes.

**Time and money.** About 4 days of build and checks (app, panel, database, privacy notice), plus the design board. Rs 0. One live database change (a new
migration) needs your yes naming it.

**Questions (each with my pick).** DECIDED (18 Dec 2026 12:41 IST): his words "Yes all 3 picks": 1 A, 2 A, 3 A.
1. A live database change. This plan needs 1 new database update (file 0167: it stores the member's "Ask the desk
   to add me" request, sends the desk an alert, and tells the member when the desk acts). It builds on 2 older
   updates (files 0153 and 0161, which give the member the "the desk has not added you yet" answers). Those 2 may
   not be live yet. Every live database change needs your yes by name. A: yes to 0167, and to 0153 and 0161 if the
   build finds they are not live; the build reads which are live first and tells you; the panel goes live only after
   all checks pass. B: no; the plan waits. My pick: A, because without 0167 the new button does nothing.
2. Who may tap "Update number on this record". This button appears when the member who asks has the same name as a
   member already on the gym's list, but with an old number. One tap changes that record's phone number to the new
   one, so the person who asks gets that member's plan in the app. A: the owner only, for now. B: the owner and desk staff. My pick: A, because a wrong tap could
   give a real member's record to a stranger with the same name. Safety in both cases: the button is hidden when
   another phone already uses that record, and the owner gets a news line after every change.
3. The design board for the new panel card "Members not on your list": https://claude.ai/artifact/3yDjr1m4UaSSwgJ8FFYYqE
   (4 phone screens: the owner's view, the desk's view with the special cases, and the 2 "are you sure?" questions).
   A: yes, build it as drawn. B: tell me what to change first. My pick: A, because it copies the "Joined online"
   card the desk already knows.

## Mentor view

- Right problem: yes; it is the last dead end in sign-up. Most "not found" members already paid at the desk; their
  number is just missing or old. Leading gym apps (e.g. Cult, FitPass) solve this at the desk, not over WhatsApp.
- Whole family: "Try again" (F400) is fixed for both ways in (desk added the number, or desk sold a first plan), and
  the Gym tab, the alert and Back all follow one state: "request with the desk".
- Simpler way: keep WhatsApp and only fix Try again. Rejected: he asked to move it, and the typing at the desk is the
  real cost.
- What not to build: no automatic merge of two records; no request without a verified number (anyone could ask for
  anyone's membership); no request from a member under 18 (nothing is kept for children; they keep "Contact the front desk").
- Risk: a wrong "Update number on this record" tap moves the number to the wrong record. Guarded: the line shows only for the same
  first and last name; it asks first; the old number is kept in the record's history; the owner sees it in the log.
- Recommendation: build after 1a lands, as planned.

## Agreed-behaviour lock

- K1 The member's name and number go "directly ... to Admin panel" with pre-filled information (R-1080 #7, 17 Dec).
- K2 The desk adds the member "with correct membership" in one tap, "or edit it if any possible duplicates are found
  with another phone number but same name" (R-1080 #7).
- K3 The label changes from "Contact the front desk" to something that says the database must be fixed (R-1080 #7).
- K4 "Try again" asks the server again with fresh data and moves the member on (F400 row; config action-polish rule).
- K5 Back from the Try again screen goes to the step before; the Gym tab shows one "the desk has your request" card;
  the member is told when the desk adds them; the app unlocks by itself (F426 row, F425 row).
- K6 Joining needs a verified number (C1, 10 Dec 2026): the request carries only the WhatsApp-verified number.
- K7 Anything one side does that the other must see raises a notification (MettleUp rules).
- K8 "Become a member" (R-950, approved 9 Dec 2026) stays for new people; "Request sent" never offers paying twice.
- K9 Every live database change needs his yes naming it (MettleUp rules).

## Root cause

- F400 Try again did nothing. Against agreed (R-950 design: Try again moves her on). Stage: tests and the Other-side
  table. Why: no test pressed Try again (type CONTROL-UNTESTED, in the register, F406 row); the hand-off "desk sells a
  first plan" was planned on the server (it links her) but the app's Try again only asked "is my pending number linked
  now?", and the server deletes the pending number when it links (type HANDOFF-UNTIMED, in the register). Repeat types:
  the stage redesigns are F406 2.1 (control census) and 2.3 (timed live journeys). Here: a timed journey "desk adds,
  member taps Try again" with the real server, and the Try again test for both ways in.
- F426 Back drops into the app. Against agreed? No: R-1055 decision D8 (Back moves her on) did this on purpose. He now
  wants the step before: new ask.
- F425 the desk request. New ask.

## What Changes

- Database (new migration): `member_ask_desk` (the request), `desk_ask` alert kind, the request kept as an enquiry with
  a `deskAsk` block, a trigger that links a waiting member when the desk saves a list member with that verified number
  (add or number change), the request closed when linked, `member_membership` says "request with the desk".
- Member app: "Ask the desk to add me", the request-sent and waiting cards, Try again with fresh data, Back to the
  step before, the alert tap opens the Gym tab.
- Admin panel: the "Members not on your list" request on Today and in the bell; "Add as member"; "Update number on this
  record"; "Close as not a member".

## Out of scope

- Pay to join and the bell's "See request" button for join requests (Group 2, F431). This change makes its own alert
  open its own request and tests that.
- Notifications on iPhone for members (the iPhone app saves no push address today) and reply counts on the member's
  bell: both wait for his yes as their own work (design E26, E27).

## Removals (his yes needed first)

- The "Contact the front desk" / "Call the front desk" WhatsApp or call button on "Your number is not on the list" is
  replaced by "Ask the desk to add me" (his own ask, R-1080 #7). When the gym saved no desk number, today's line "Ask
  at the front desk." is replaced by the same button (the request needs no desk number).
- Android Back on that card no longer goes into the app (his own ask, R-1080 #8).
- The "We found your watch" welcome screen (Android, shown at first open when a watch is connected) is removed (his own
  ask, 18 Dec 2026, R-1099 F446: "We can also remove the welcome screen which shows up if a watch is detected"). The
  watch cards at the first workout start and on the Workout tab stay.

## Capabilities

- New: `desk-request` (member asks the desk; the desk adds or fixes; the member is let in and told).

## Impact

supabase (one migration, its test, the security list), apps/mobile (shop/VerifyMembership.tsx, shop/frontDesk.ts,
shop/comeBack.ts, onboarding/gymFirstApi.ts, shop/MembershipCard.tsx, shop/gymApi.ts, push note tap), apps/dashboard
(Today card, bell and alert inbox, Hinglish, demo gym, help), deploy/panel (help article), docs/system-map. F445: app
_layout.tsx, verify-gym.tsx, shop/InviteScreen.tsx, shop/MembershipCard.tsx, onboarding/gymFirstApi.ts, Workout tab
notices, note taps. F446: the intro files go (IntroSlides, introSlides, qaIntro), components/WatchPicture.tsx, the 2
watch cards, qa-device.yml stand-ins, 6 tests.

## Gate

- Lane: Full (member data, login, notifications)
- Source: his test (0.85.0, 16 and 17 Dec 2026)
- Chat: local_2181c11d (planning side session of local_3a80703d); build chat b19a457a-091d-4b66-91fd-26e3eccc4c10 (build-1b, 18 Dec 2026); landing and release chat eec228c8-e94a-48f6-8dff-0b7f449d46f0 (22 Dec 2026)
- Preview: yes: it changes what a member sees in the Android app
- Critic review: review.md (goldfish-critic and goldfish-promises, 17 Dec 2026); every SERIOUS and A finding fixed
- Design board: https://claude.ai/artifact/3yDjr1m4UaSSwgJ8FFYYqE (slug 180bc769-1c0a-4ee3-b09d-e74140989001; made 17 Dec 2026, task 1.0; critic, review.md B; F446 board slug f4239b8b-548c-4cd9-aa4d-356f74e71d91);
  his pick A: build it as drawn (owner summary question 3)
- Owner yes: "Yes all 3 picks" (18 Dec 2026 12:41 IST, main intake chat 921653ba-8587-4894-9656-43eb1ba03ee1). It
  covers: question 1 A, his yes naming the live database changes 0167, and 0153 and 0161 if the build reads they are
  not live (the build reads which are live first and tells him; the panel goes live only after all checks pass);
  question 2 A, "Update number on this record" for the owner only; question 3 A, the design board as drawn. Order
  unchanged: built after 1a lands and after gym-links-open-the-app (F396).
- Scope add (18 Dec 2026, R-1097): F434 (the admin phone gets the alert) and F436's Android part (the member's Android
  phone gets the note) join 1b, decided by the main chat under his 18 Dec words ("anything that has to do with getting
  the onboarding journey out, we are doing all of it"). No new screen, no money step, no new live database change
  (0167 keeps its scope; design E22-E27, tasks section 6). Critic review of this part: review.md "Delta 18 Dec".
- Scope add (18 Dec 2026, R-1099): F445 (the Workout tab after the verify) and F446 (no watch welcome screen; the
  watch cards get the watch picture), decided by the main chat from his words of 18 Dec 2026 (CLAUDE-NOTES R-1099);
  his removal yes is in those words. No money step, no new live database change (only the words of 0167's
  'desk_added' note change before it goes live). F445 and the removal need no board (no new screen). The new watch
  card look is a changed design: before/after board https://claude.ai/artifact/X9Ye1NKGhwQs54eD7v64DN (made 18 Dec 2026: before and after of both watch cards at 360 dp and text size 1.3, plus the screen that goes); tasks 7.9-7.10 are built only after the line
  Owner yes (F446 card look): "<his words>" (<date time>) is here. Design W1-W10, X1-X6; tasks section 7. Critic
  review of this part: review.md "Delta R-1099".
- Scope add (19 Dec 2026, R-1103): his combined-Preview finds #1/#9, #4, #5, #6, #12 (built, tasks 8.1-8.6) and #7
  part 1 (F453, the photo on the name step, tasks 8.7-8.8), routed to 1b by the main chat. His words are the yes for
  each fix and for the removal of the "remove the MettleUp icon" page ("They can do it themselves"). No new screen, no
  money step, no new live database change. Critic review of this part: review.md "Delta R-1103".
- Owner yes (F446 card look): "Yes, you can build it, but I hope there is a way that it will get removed." (18 Dec 2026
  19:53 IST, main intake chat). The look he approved is "design B, short" on the board https://claude.ai/artifact/X9Ye1NKGhwQs54eD7v64DN
  (round 2 of 18 Dec 2026; he picked B and said: "remove all the extra text, just keep the button that says install
  MettleUp on your watch, and then not now"). His condition: the card must always have a way to close. After any tap on
  Install the card shows the result line and a "Got it" button that closes it for good (design X4). Tasks 7.9-7.10 may
  now be built.
- Build note (18 Dec 2026, build chat, main chat's E11 pick A1 B1 C1): 0167 grew by one read-only field. The
  "declined" answer of member_membership now also says joinOpen (does the gym take members online). It reads the gym
  row only; it writes nothing and shows no member data. Same file, same yes naming 0167.
- Build decisions (19 Dec 2026 night, build chat, under his relayed words "if there are any decisions to be taken,
  you will have to take them. Even the design decisions... I can review them in the morning."; listed for his review
  on the tracker's Release approval tab, item 119):
  1. Declined card A1 B1 C1 as built; its small line reads "First, verify your number with WhatsApp." while the
     number is not verified.
  2. The owner help article member-not-on-your-list stays `unreleased` until the panel deploy.
  3. Two member What's new lines for 0.86.0 (the desk ask; the Workout tab after the verify).
  4. "Update number" shows only when the member's number is known (no wrong number can be saved).
  5. 0167's under-18 removal keeps 0151's two steps (sign-in link; merged entries). A reviewer caught the gap in the
     draft; fixed before any live run.
  6. One combined preview 1a + 1b + F438 (preview/onboarding-1a-1b); session/finish.tsx keeps F438's routine save
     and 1a's cloud copy after a finished workout.
  7. Left as follow-ups: Hinglish "Poocha: today"; keep-alive mark for phones with push already on; two members
     sharing one number see one waiting request; "Checked on WhatsApp." words.
  8. UAT flows uat-1b-desk, ios-1b-desk, uat-f446-watch wait for his "looks good"; the pending-phone seed needs a
     new QA database helper, which needs his yes.
  9. 0167 is NOT live: the confirm click was stopped by the auto-mode safety check (19 Dec ~03:25 IST). Nothing ran.
     It needs his explicit yes in chat. The preview works without it except the desk ask itself.
- Owner yes (0167 live): "yes, run 0167 live" (19 Dec 2026, morning IST, main chat local_3a80703d, relayed to the build
  chat). My Run click was stopped again by the auto-mode safety check; he clicked Run himself in the Supabase SQL editor
  (his personal Chrome, project hdxzqbdiokjklnypfisq, 19 Dec 2026 ~07:45 IST): "Success. No rows returned".
- Owner yes (1b admin part on the real panel before Preview yes; all gyms get it; no ADMIN_NEWS line this time; main's
  panel work since 16 Dec goes live too): "Yes do it. We have 0 live users so no risk... remember this" (21 Dec 2026,
  main chat local_3a80703d, relayed to the build-1b chat). Lands apps/dashboard, deploy/panel, supabase only;
  apps/mobile still waits for "Preview yes".
- Owner yes (0168 live, R-1103 #14 real miss): "Yes" (19 Dec 2026, main chat local_3a80703d, relayed to the build chat),
  to the main chat's question: "Change the live database so a member's first alerts are not lost? ... A. Yes (my pick).
  The server keeps the alert and tries again for a few minutes, until the phone's address is saved."
  My Run click was stopped by the auto-mode safety check; he clicked Run himself: "ran it" (19 Dec 2026, main chat).
  Live read 19 Dec 2026 11:33:09 IST (06:03:09 UTC): the live hq_push_direct_next has the 10-minute wait; anon cannot
  call it; service_role can.
  Read-only proof (catalog only, no member rows, ~07:50 IST): member_ask_desk 1; _join_waiting(gym, phone, member)
  has joinOpen; member_membership has deskAsk; gym_member_under18_delete calls _r1082_forget and
  _member_merged_forget; the 3 triggers exist; anon may call member_ask_desk; _r1082_forget is closed to users.
  0167 is LIVE (docs/release/live-db.json).
