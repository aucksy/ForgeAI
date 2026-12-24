# first-day-fixes: six small things that hurt a new member or gym on day one (F394, I22, F420, G27, F465, R-850)

## Owner summary

You asked (21 Dec 2026, launch check): launch onboarding and the first workout first, and fix what hurts a new
member or gym on the first day. These 6 small fixes share one review and one cloud run.

| # | What a person hits today | After this change | Who |
|---|---|---|---|
| 1 F394 | The first screen can spin forever if the phone cannot read the account. No way out. | After 15 seconds: "We couldn't open your account" with "Try again" and "Sign in again". | New and returning member, both phones |
| 2 I22 | On iPhone the number pad has no Done key, so it can cover the Continue button. | A "Done" bar sits on top of every phone-number pad on iPhone (8 screens, not only the 3 named). | iPhone member |
| 3 F420 | A new routine saves by itself, but the only button says "Start routine". People think it is lost. | A new routine shows "Save routine" as the main button, and "Start routine" under it. | Member, both phones |
| 4 G27 | "Skip for now" on the older verify screen opens the setup questions. | It finishes like every other way out: the app opens on the Workout tab (your 1b rule, R-1103 #9). | Member, both phones |
| 5 F465 | PROVEN (test, 21 Dec): the 11th new member on one gym Wi-Fi in one hour cannot verify with WhatsApp. They read "This number was tried too many times today", which is wrong. | Up to 60 verify starts an hour per network (about 20-30 members, since one member may need 2-3 tries). Past that, clear words: wait a few minutes or switch to mobile data. Each number keeps its own limit (3 an hour). The web "Become a member" page: 100 a day per network, not 10. Owner PIN reset and gym sign-up keep 10 an hour. | Member, both phones; owner on launch day |
| 6 R-850 | On a shared desk computer, the owner's help questions and our replies show to the next person and the next gym. Signing out does not clear them. | Each person sees only their own questions. Signing out clears them from that computer. | Owner, staff (panel) |

Mentor view (short): all 6 are right and small. #5 is the one that can ruin a launch day, so it builds first.
#6 is a privacy leak today. #3 and #1 fix "I think the app lost my work / is stuck" moments. I do not add new
screens; every fix uses the screen that is already there.

Before and after words (no new design; see Gate):
- #1 (new): title "We couldn't open your account", line "Your phone took too long to load it. Try again, or sign in again.", buttons "Try again" and "Sign in again".
- #2: "Done" (the same word the gym join screen already uses).
- #3 before: one button "Start routine". After, on a new routine: "Save routine" (main), "Start routine" (second).
- #5 before: "This number was tried too many times today. Try again tomorrow." After, when the network is busy: "Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes."
- #4, #6: no new words.

Who sees what: see design.md "Who sees what". Other side: see design.md "Other side" (#5: the owner's live member
list fills as members verify; #6: nothing is sent to anyone).

Build order: #5, #6, #3 first (no other chat touches their files). #1, #2, #4, and the web join page's new words
for #5, after the chats 1a (onboarding-signup-fixes) and 1b (desk-adds-missing-member) land on main, because they
change the same files. Quality level: Full (sign-in, sign-out privacy and the phone check), so the test round is
the full one.

Questions (each with my answer):
1. F465: your row says "count per phone number and per install". Each number already has its own limit (3 an hour,
   5 a day). Counting per install needs an app update and old apps would not send it. Option A: raise only the
   network limit for the free WhatsApp verify, from 10 to 60 an hour (paid codes keep 10). Option B: also add a
   per-install count (2 more days, an app and server change). My pick: A. It fixes launch day now; B adds little,
   because the number limit already stops one person from spamming.
2. R-850: the full design has 10 related problems (quick buttons, alerts, shop key, replies on other devices). This
   change ships only the privacy leak (slice 1). Option A: slice 1 now, the rest later as its own change. Option B:
   all 10 now (Full lane, a database change, about a week). My pick: A. The leak is the launch risk; the rest is
   convenience.

## Mentor view

- Right problems: every item is a first-day dead end or a trust break, and launch week is when they cost most. Each
  is already on the tracker or in the 14 Dec onboarding audit; none is a new idea.
- Family check: I22 is fixed for every phone-number pad in the app (8 screens), not only the 3 the audit named, with
  a test that fails when a new phone-number box has no Done bar. F394 also covers the case where the read never
  answers (not only an error). R-850 slice 1 covers every way out of the panel (Sign out, a dead key, removed person).
- F465 is the biggest risk: a gym that invites 30 members on launch day would block 20 of them for an hour and show
  them words that blame their own number. The free WhatsApp verify costs us nothing per message, so the low network
  limit protects nothing there. The paid code path (owner PIN reset, gym sign-up) keeps its 10.
- What not to build: a per-install counter (question 1), R-850 slices 2 to 6 (question 2), and Done bars on the
  workout number boxes (they belong to workout logging, Full lane; listed as a follow-up check).
- G27: your 1b rule (R-1103 #9, every way out of the welcome lands on the Workout tab) replaces the audit's old
  expectation (Gym tab). This change only makes the older verify path obey it.
- Recommendation: build as planned, #5 first.

## Root cause

F420 reached the owner (his test, 17 Dec 2026, R-1080 #1, iPhone). The other five were found by audits or code
review before any member saw them.

- What he saw: he made a new routine; the editor showed only "Start routine"; he could not tell it was kept.
- Stage that should have caught it: user states and action polish in the plan of the routine editor (RP-15 / RP-24,
  audit Phase 4), which added auto-save but no visible "kept" result.
- Why it missed: the action-polish rule ("every control shows the result") was read per control. Auto-save has no
  control, so no row asked "how does the person know it is kept?". Why: the checklist had no line for a change that
  happens with no tap. Process cause: no rule for invisible saves.
- Gap type: INVISIBLE-SAVE (new: work is kept with no visible sign, so people think it is lost). Not in the register.
- Fix to the stage: the 6-point checklist's action-polish line gets "a save with no button still shows that it is
  kept (a Save button or a 'Saved' line)". This is a rule edit, so it goes on his morning yes list, not in this change.
- Proof: re-running the fixed checklist on the RP-15 plan asks "the editor saves with no button: how does she know?",
  which is F420.

## What changes

- apps/mobile: welcome account wait gets a 15-second limit with a way out (F394); a shared iPhone "Done" bar on
  every phone-number pad (I22); a new routine's editor shows "Save routine" first (F420); the older "Skip for now"
  finishes like the held join (G27); new words for a busy network (F465).
- deploy/panel: member verify and the web join page allow 200 starts an hour per network address (60 until 24 Dec 2026); the member path
  answers a new error `BUSY_HERE` past that; owner PIN reset and gym sign-up keep 10 an hour; web join sends allow
  100 a day per address, not 10 (F465).
- apps/dashboard: help questions and the sender id are kept per gym and person, and every sign-out path clears them;
  not signed in, they live only in that browser tab (R-850 slice 1).
- docs: system map rows, the help article line for "Skip for now" if it names the old place, What's new lines.

## Roles and surfaces

Member (Android, iPhone): welcome, number boxes, routine editor, verify with WhatsApp. Owner and staff (panel): Help
and feedback, sign-out. HQ: none. Watch: none (no number boxes, no routine editor).

## Out of scope

- R-850 slices 2 to 6 (server copy of questions, quick buttons, alerts per person, shop key, seen marks).
- A per-install verify counter (question 1).
- The other welcome spinners ("Finding your gym", "steps-wait"); they have their own limits.
- Number boxes in workout logging (set rows, plate calculator, rest picker): a follow-up check, Full lane.
- The words "This number was tried too many times today. Try again tomorrow." also show for the 3-an-hour number
  limit (critic C3); splitting the server code is its own small change.

## Removed or hidden

Nothing a user sees goes away. "Start routine" stays on a new routine, as the second button.

## Agreed-behaviour lock

| # | His words / decision | Date, where | Requirement |
|---|---|---|---|
| L1 | "When you make a new routine, the main button saves it to your routines. You can still start it after it is saved. Checked on Android and iPhone." | F420 row, his test 17 Dec 2026 (R-1080 #1) | first-day spec: New routine shows Save routine first |
| L2 | Every way out of the welcome lands on the Workout tab, "Skip for now" included (R-1103 #9) | 1b spec desk-request, 18-21 Dec 2026 | first-day spec: Skip for now on the older verify path |
| L3 | "Prove it with a test first. If true: count per phone number and per install, keep a higher limit per address." | F465 row, 21 Dec 2026 | proven; per-install is question 1 |
| L4 | R-850 words: "I approve it if you have ensured everything is good" (delegated) | R-850 design, 9 Dec 2026 | panel-help spec; slice 1 has no new words |
| L5 | F394: after about 15 seconds, a message with "Try again" and a second way out, on Android and iPhone | F394 row, 15 Dec 2026 (my proposal on his row) | first-day spec: account wait has a limit |
| L6 | No large-text tests; his phone settings are tested | MettleUp rules | UAT at 360 dp, his font scale |

## Gate

- Lane: Full (critic A4: the account read at sign-in, sign-out privacy and the phone check are login and member-data parts)
- Source: launch check R-1112 (21 Dec 2026), his test (F420), audit 14 Dec (I22, G27), code review (F394), R-850 audit
- Chat: first-day-fixes planning chat, started by the launch-blockers chat local_99a603a3-3575-4362-a76a-288f80dad02f; build chat 9b9bdb96-aa96-44b8-836b-56f6f7c912e7 (Wave 1, 21 Dec 2026)
- Critic review: goldfish-critic, 21 Dec 2026, 4 A + 8 B + 5 C; 15 fixed in the plan, 2 accepted with a reason (review.md)
- Preview: yes: members see new words and buttons in the Android app
- No new design: no new screen or layout; one message block on an existing waiting view, one extra button, a key bar the system draws, words
- Owner yes: "Yes, both A" (21 Dec 2026 20:22 IST; relayed by the managing chat local_639948dd). Q1 = A (network limit 60 an hour, no per-install count). Q2 = A (R-850 slice 1 only).
