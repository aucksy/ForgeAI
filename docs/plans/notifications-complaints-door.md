# Plan: bell (Design A), member messages by topic, and the door rule

Written 12 Dec 2026 for a builder helper (medium effort). Nothing here is built yet. Nothing goes live until the owner
approves the target (the questions at the end) and then each release on Saturday.

- Design board (all screens, member and desk/owner side): https://claude.ai/artifact/PRAK9vyk15t9P17fp1avDN
  - Bell: board "Option A, Three groups" (chosen by the owner, 12 Dec 2026). Options B and C are not built.
  - Member messages: board "Complaints".
  - Door: board "Door".
- Already on a branch: R-1003 (land/r1003-alert-needs-info). "Fees due today" stops counting in the bell once seen.
  A card that still counts says "Waiting for you". Migration 0156 is a file only. Slice 1 below builds on it.

## 1. Decisions, with reasons

### Member messages: the member picks WHAT it is about, never WHO reads it

The owner asked whether members should pick owner, front desk or trainers. Recommendation: no. Members pick the kind
and the topic. The gym decides who reads each topic.

- Members do not know who fixes what. A broken treadmill is a desk job, but a member would guess "owner".
- A complaint about the front desk sent to "front desk" lands with the very person it is about. Topic routing
  makes that impossible: a complaint about a person is read only by the owner.
- It is fewer taps than today. Today: Who is it for, then kind, then Gym owner or Gym admin, then type.
  New: kind (one tap), topic (one tap), type.
- It survives growth. A gym with a manager later only changes the routing table. Members never see a new choice.

The two steps:

1. "What do you want to send?" Three choices: Complaint, Idea or feedback, Question.
2. "What is your message about?" Eight tiles with icons:
   My workout, A trainer, Front desk staff, Cleanliness, Machines, Fees and payments, Timings, Something else.

Routing in v1 is fixed, and the owner always reads every message:

| Topic | Question | Feedback | Complaint |
|---|---|---|---|
| My workout | trainers + owner | trainers + owner | trainers + owner |
| A trainer | desk + owner | owner only | owner only |
| Front desk staff | desk + owner | owner only | owner only |
| Cleanliness, Machines, Timings, Fees and payments | desk + owner | desk + owner | desk + owner |
| Something else | desk + owner | desk + owner | owner only |

Other decisions:

- "My workout" replaces today's "A trainer" side of the screen. The 0053 ask-a-trainer flow stays underneath:
  same thread, same trainer chips, "Any trainer" picked by default.
- Anonymous sending stays feedback-only, as today.
- The member sees, before sending, exactly who will read it. These are the readers lines in the Words section.
- The bell row shows the first ~80 characters of the message. The phone push shows the title only, never the text,
  because a lock screen is public.
- The owner sees routing on a read-only Settings page in v1, called "Who handles each topic". Editing it is v2.
- Old member apps keep working. The 0096 `to_who` path stays. A message with no topic is read by the same people as
  today.

### Door: one door rule per gym, used by the poster and by an entry machine alike

What happens today, in plain words:

- A member types their number at the check-in poster (the QR code at the gym, or the link).
- If their plan has ended, the visit is still recorded. The member reads "Your gym membership is not active today.
  Please see the desk." The desk sees only an "Expired" pill in the visits list. Nothing reaches the bell.
- A late fee is not checked at all.
- A number the gym does not know gets a "not on the list" answer. The desk is never told.
- The first time a known member types their number, the desk confirms it once ("Numbers to confirm" on Today).
  That is identity, not entry. It stays as it is.
- An entry machine already refuses an ended plan. The server sends it each member's end date. The machine keeps that
  date when offline. Its refused punches arrive later, and nobody is told.

The new rule. The owner picks one setting, "Gym door rule". It covers the poster and the machine, and an ended plan
and a late fee the same way.

| Rule (setting) | Poster, no machine | Entry machine |
|---|---|---|
| Let them in and tell the front desk (`tell`, default) | Visit recorded; member reads "please renew at the desk today"; desk gets "Ravi is at the door" under Today, with Renew plan / Take ₹ | Door opens for at most 7 days after the end or due day, then shuts; desk told the same way |
| Let them in for a few more days (`grace`, 1-7 days, default 3) | Same as `tell` until the extra days run out, then as `desk` | Machine's end date = end + extra days |
| Send them to the front desk first (`desk`) | No visit recorded; member reads "Please go to the front desk"; desk gets "Ravi is coming to the front desk" under Do now, with Renew plan / Let in today | Machine end date = the real end date; a refused punch raises "The door did not open for Ravi" under Do now |

Reasons:

- Indian gyms mostly let a regular in and collect at the desk. `tell` is the safe default. It changes no member's
  day, and the desk finally hears about it.
- The machine cannot ask the desk in real time when it is offline. So it is given a date. `tell` on a machine is
  capped at 7 days after the end or due day, so a machine never lets someone in for ever.
- "Let in today" is a one-day pass. It never renews the plan, and it is written down (`desk_override`). On a machine
  it sends a one-day date.
- A late fee counts like an ended plan from the pay-by day (`dueOn`, 0126). A member who has paid is never held.
- An unknown number tells the desk ("Unknown number at the door", Today, at most once per number per day). The
  member gets a "Join this gym" button. That is where the door meets the join link: `/j/<code>?then=checkin` already
  returns to check-in after joining. Join and door share the gym code and nothing else. Join is about becoming a
  member; the door is about today's visit.
- Offline. The poster needs the internet: its offline words stay as they are, and the desk checks the member in by
  hand. The machine keeps the last date it was sent. The desk bell items appear when the machine's punches upload.

### Bell: Design A only

- Three groups: Do now, Today, History. Each kind's group comes from one kind-to-group table (`bellGroups.ts`). The
  regex guess on the line's words goes.
- One-verb buttons on each row: Renew plan, Let in today, Take ₹1,500, Add member, Ignore, Reply, Mark done.
- One count everywhere: the bell number = Do now + unread Today. The Today screen's "Needs you" shows the same
  number. The "Waiting for you" tag from R-1003 becomes the Do now group.
- History opens folded, as today.

## 2. Cards to open (check the next free R number when opening; R-1006 is the highest on 12 Dec 2026)

| Slice | Card | Lane | Touches | iPhone tag |
|---|---|---|---|---|
| 1. Bell Design A | R-1007 | Full | screen, words, numbers | none (dashboard) |
| 2. Member messages by topic | R-1008 | Full | screen, words, numbers | shared (member app) |
| 3. Door rule, poster | R-1009 | Full | screen, words, numbers, links | shared (member check-in screen) |
| 4. Door rule, entry machine | R-1010 | Full | numbers, screen | none |

Order: 1, then 2, then 3, then 4. Slice 1 first because slices 2 to 4 add bell rows that need its groups and buttons.
Slice 4 needs slice 3's rule and alerts. The gate worker (deploy/gate) is not deployed, so slice 4 is logic and tests
only. Its live switch-on is a separate owner decision.

R-1003 ships in the same release as slice 1, or before it. Slice 1 replaces its "Waiting for you" tag with the Do now
group.

## 3. Database steps (files only; nothing applied by the builder)

The highest number on main and every land/* branch on 12 Dec 2026 (afternoon) is 0157 (land/ai-guard-1212,
0157_terms_version_2026_12_12.sql); 0156 is R-1003's. So this plan's steps are 0158 to 0160. Re-check before EACH file:
`for b in origin/main $(git branch -r | grep origin/land/); do git ls-tree --name-only $b supabase/migrations/; done | sort | tail`.

- **0158_message_topics.sql** (slice 2)
  - `alter table gym_talk_threads add column topic text`, with a check constraint for the 8 topic keys (`workout`,
    `trainer`, `desk_staff`, `cleanliness`, `machines`, `fees`, `timings`, `other`), or null for old apps.
  - `_talk_readers(kind, topic)` returns the roles from the table in section 1. It is the only copy on the server.
  - `member_talk_send_topic(p_key, p_kind, p_anonymous, p_text, p_topic, p_once)` keeps 0142's once-key, so a
    double tap never sends twice. It also keeps the 0069 rate limits.
  - `_talk_visible` / `_alert_visible` / `_alert_talk_line` use the topic when one is set, and 0096's `to_who` when not.
  - The alert line carries the first 80 characters. The push title has no message text.
- **0159_door_rule.sql** (slice 3)
  - `gyms.door_rule text not null default 'tell'`, with a check that it is `tell`, `grace` or `desk`.
  - `gyms.door_grace_days int not null default 3`, with a check that it is between 1 and 7.
  - `owner_door_rule_get(p_key)` and `owner_door_rule_set(p_key, p_rule, p_days)`. Owner only; staff are refused.
  - `member_check_in` (newest definition: 0111) reads the rule.
    - `desk`, or `grace` with the extra days used up: no visit row; returns `{held: true, reason: 'ended'|'fee', since}`;
      alert `door_held` (Do now).
    - `tell`, or inside the extra days: visit row as today with planOk false; alert `door_late` (Today). At most one
      per member per day.
    - Unknown number: alert `door_unknown` (Today), at most one per number per day. The number is masked in the line.
  - `owner_door_let_in(p_key, p_member)`: desk or owner. It records a visit with source `desk_override` and handles
    the `door_held` alert.
  - `_alert_handle` hooks: renewing the plan or taking the fee handles that member's `door_held` and `door_late`.
    Day end clears the rest into History.
- **0160_door_alert_kinds.sql** (slices 3-4)
  - Adds `door_held`, `door_late`, `door_unknown` and `door_shut` to the gym_alerts kind check.
  - `_alert_needs`: `door_late` and `door_unknown` are news; `door_held` and `door_shut` are jobs.
  - The R-1003 guard test (`alertNeedsSameList.test.ts`) must pass: add the same kinds to `alertHandled.ts` and to
    the e2e fake (`support.mjs` `box.info`).
- Slice 4 needs no new table. The machine's `validTo` is worked out in the admin app (`entryMachine.ts`
  `syncCommands`, line ~406: `m.coversUntil`), not on the server. The rule therefore has two copies: the server's
  `_door_valid_to(member)` in 0159 (used by `member_check_in`) and the app's `doorValidTo()` in `entryMachine.ts`.
  Guard them the R-1003 way: a dashboard test reads the rule from the newest migration and runs the same table of
  examples through `doorValidTo()`. The examples are ended day 0/2/4/8 and fee late, for each rule. A drift fails CI.
  The app reads the gym's rule with `owner_door_rule_get`.

## 4. Files to change

Slice 1, bell A (dashboard):
`apps/dashboard/src/crm/logic/bellGroups.ts` (kind-to-group table), `logic/alertInbox.ts`, `logic/gymAlerts.ts`
(kinds), `logic/alertHandled.ts`, `logic/needsYou.ts`, `ui/BellInbox.tsx`, `ui/WhatsNew.tsx` (the panel and the bell
count), `ui/NeedsYou.tsx`, `ui/FeeDueCard.tsx` (moves under Today), `lang/hinglish.ts`, `e2e/support.mjs`.

Slice 2, messages by topic:
- Member app: `apps/mobile/src/shop/gymMessages.ts`, `gymTalk.ts` (TALK_WORDS, readers lines, topic keys),
  `GymTalkScreen.tsx`.
- Dashboard: `apps/dashboard/src/crm/logic/memberMessages.ts`, `ui/screens/MemberMessages.tsx` (topic chip on each
  thread), `ui/screens/Settings.tsx` ("Who handles each topic", read-only), `lang/hinglish.ts`.
- Server: 0158.

Slice 3, door, poster:
- Member side: `apps/mobile/src/shop/checkIn.ts`, `CheckInScreen.tsx`, `apps/dashboard/src/crm/shop/checkin.ts`,
  `shop/CheckInQrScreen.tsx` (the web poster page).
- Desk side: `ui/screens/Today.tsx`, `logic/cameInToday.ts`, bell files from slice 1, `ui/screens/Settings.tsx`
  ("Gym door rule").
- Server: 0159, 0160.

Slice 4, door, machine:
- `apps/dashboard/src/crm/machines/entryMachine.ts` (`allowedOn`, `syncCommands`, new `doorValidTo()`, "Let in today"
  one-day date).
- `ui/EntryMachineJob.tsx` (raise `door_shut` when refused punches upload).
- `deploy/gate/worker.ts` (same rule; not deployed).

## 5. Tests to write first (each must fail before the fix, in the cloud run)

- `supabase/tests/0158_message_topics.sql`
  - For every one of the 24 cells in the routing table, who can see the thread: owner, desk, trainer.
  - A complaint about the desk staff is never visible to desk logins.
  - An old-app send with no topic behaves as 0096.
  - The once-key blocks a double send.
  - Anonymous is refused on a complaint.
- `supabase/tests/0159_door_rule.sql`, one gym per rule (tell, grace 3, desk):
  - Ended plan on day 0, 2, 4 and 8.
  - Fee one day before its due day, on it, and 5 days late.
  - Fee paid: never held.
  - Unknown number; the same unknown number twice in a day.
  - `owner_door_let_in` by desk; by a trainer (refused); by a member key (refused).
  - Renewal handles `door_held`.
  - `_door_valid_to` for each rule, with the 7-day cap for `tell`.
- `apps/dashboard/test/crm/bellGroups.test.ts`
  - Every kind in `GYM_ALERT_KINDS` has exactly one group.
  - No regex guessing is left.
  - The count matches `owner_alert_list`'s rule.
- `apps/dashboard/test/crm/alertNeedsSameList.test.ts` (exists): extend it with the door kinds.
- `apps/dashboard/test/crm/entryMachine.test.ts`: `allowedOn` for each rule and the 7-day cap; a one-day pass.
- `apps/dashboard/test/crm/doorRuleSameOnBoth.test.ts`: the server's `_door_valid_to` (newest migration) and the app's
  `doorValidTo()` give the same date on one shared example table.
- Member app tests: `apps/mobile/test/shop/gymTalk.test.ts` (exists, extend)
  - Readers line for each kind and topic.
  - "My workout" opens the trainer chips with "Any trainer".
  - Old threads with no topic still read right.
- `apps/mobile/test/shop/checkIn.test.ts` (exists, extend): held, late, grace and unknown answers map to the right screen.
- e2e (fake server, pictures to `dashboard-uat-pictures`):
  - `bell-a-uat.spec.mjs`, `topics-uat.spec.mjs`, `door-uat.spec.mjs`.
  - Pictures at 390 and 360 px, before and after.

## 6. UAT cases (drive it like a user, read the pictures, list each with its result)

Happy path:
- A member sends a "Machines" complaint. The desk and the owner see it with the topic; a trainer does not.
- A member asks a "My workout" question. Trainers see it and reply.
- An ended plan under `tell`: the member is let in. The desk renews from the bell row, and the row moves to History.
- Under `desk`: the member sees "Please go to the front desk", and the desk taps "Let in today".

Negative:
- A complaint about "Front desk staff" from a member. A desk login never sees it: not in the list, the bell, the push
  or the search.
- An anonymous complaint is not offered.
- A trainer cannot set the door rule. A desk login sees the rule but cannot change it.
- A wrong or unknown number gives no visit, one desk row a day, and a "Join this gym" button.

Setting changes:
- Switch `tell` to `desk` mid-day. The next check-in follows the new rule. Earlier visits stay.
- Grace 3 to 1. A member on day 2 is now held.
- On a machine gym, the rule change reaches the machine's dates at the next sync.

Interruptions:
- The member's phone locks mid-message. The draft stays, and sending once sends once.
- The desk taps "Let in today" twice. One visit.
- The panel stays open while the member renews. The row moves to History without jumping the list.

Offline:
- The poster with no internet shows today's offline words, and the desk checks in by hand.
- The machine offline: it keeps its date, and the punches upload later with their `door_shut` rows.

Machine and no machine:
- The same member, same day, at a gym with the poster only and at a gym with a machine: the same rule outcome.
- The `tell` machine cap: day 8 is refused.

Edge:
- A plan ends today (still valid today).
- A fee due today (not late).
- A member with two plans, one of them active: never held.
- A member of two gyms.

Time:
- Day-end clean-up moves the door rows to History.
- The 7-day news window, as R-1003.

Upgrade:
- An old member app sends with no topic and is read as 0096.
- An old admin app ignores the new alert kinds safely, falling back to the line and the Today page.

Phone and watch: no watch screens change. Check that the member app's push for a reply is unchanged.

## 7. Member words (member-words pass with a Gemini clarity check, 12 Dec 2026)

Messages:
- "What do you want to send?"
- "What is your message about?"
- Readers lines:
  - "Only the owner of {gym} reads this. The person it is about never sees it."
  - "The owner and the front desk staff at {gym} read this."
  - "Your trainers and the owner at {gym} read this."
- "Sent. Your gym's reply will show here."
- Settings: "Who handles each topic". "You always see every message. A complaint about a person never goes to that
  person."

Door, member side:
- "Your plan ended on 10 Dec. Please renew it at the front desk today."
- "Your plan ended on 10 Dec. You can still come in until 13 Dec. Please renew it at the front desk."
- "Please go to the front desk". "Your plan ended on 10 Dec. The front desk can renew it in about a minute."
- "Your fee of ₹1,500 was due on 8 Dec. Please pay it at the front desk."
- "Show this screen to the front desk."
- An unknown number: "This number is not on {gym}'s list yet." with the button "Join this gym".

Door, desk side:
- Bell rows: "Ravi is at the door", "Ravi is coming to the front desk", "The door did not open for Ravi",
  "Unknown number at the door".
- Buttons: Renew plan, Let in today, Take ₹1,500, Add member, Ignore.
- "Let Ravi in today?" "His plan stays ended. He can come in today only."
- Settings: "Gym door rule". "When a plan has ended or a fee is late:"
  - "Let them in and tell the front desk"
  - "Let them in for a few more days" (Extra days: 1-7)
  - "Send them to the front desk first"
  - "The check-in poster and your entry machine both follow this rule."

Every line also needs its Hinglish in `lang/hinglish.ts` (dashboard) and the member app's word list.

## 8. Not in v1

- Members choosing a person to send to.
- The owner editing the routing table, and the owner marking a message private.
- WhatsApp alerts for door or message rows.
- Deploying the gate worker. Machine slice 4 is logic and tests until the owner says so.
- Door rules per plan (only one per gym).
- Payment-notice gaps 2 to 5 from the audit (online join or renew paid notice; failed, double or switched-off
  payments; a lost paid notice; plan-ending staff alert). Each gets its own card.
- Hindi (Hinglish only, as today).
- Bell options B and C.

## 9. Owner questions (the target needs his yes before slice 2 starts)

**Answered, 12 Dec 2026. Owner, verbatim: "yes to all 5, start building".** All five recommended answers below
stand. Cards R-1007 to R-1010 carry the same quote.

1. Members pick the topic, not the person. Recommended: yes.
2. Routing is fixed in v1, and he can edit it later. Recommended: yes.
3. The default door rule is "Let them in and tell the front desk". Recommended: yes.
4. A late fee counts like an ended plan from the pay-by day. Recommended: yes.
5. On a machine, "let in and tell" opens the door for at most 7 days. Recommended: yes.
