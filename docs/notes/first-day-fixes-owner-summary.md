# first-day-fixes: owner summary (ready for his yes), 21 Dec 2026

Plan on origin/main 0de5b0ece: openspec/changes/first-day-fixes (proposal, design, specs, tasks, review).

SERIOUS FIND (proven, 21 Dec): F465 is real. The real limit rule refuses the 11th new member who verifies with
WhatsApp from one gym Wi-Fi in one hour. They read "This number was tried too many times today", which is wrong.
The web "Become a member" page has the same block (10 a day per network). Launch-day blocker.

The 6 fixes:
1. F394: the first screen can spin forever if the phone cannot read the account. After: at 15 seconds, "We couldn't
   open your account" with "Try again" and "Sign in again". Both phones.
2. I22: on iPhone the number pad has no Done key and can cover the button. After: a "Done" bar on all 7 phone-number
   screens, with a test that catches a new one without it.
3. F420 (his test 17 Dec): a new routine shows only "Start routine". After: "Save routine" is the main button,
   "Start routine" under it. Editing an old routine is unchanged.
4. G27: "Skip for now" on the older verify screen opens the setup questions. After: it lands on the Workout tab, like
   every other way out (his 1b rule R-1103 #9).
5. F465: after: 60 verify starts an hour per network (about 20-30 members), clear words past that ("Many people
   verified on this network in the last hour. Wait a few minutes and try again, or switch to mobile data."); web join
   100 a day. Owner PIN reset and gym sign-up keep 10 an hour.
6. R-850 slice 1: on a shared desk computer, help questions and our replies show to the next person and gym. After:
   each person sees only their own; every sign-out clears them.

Build order: Wave 1 now (F465 server + app words, R-850 panel, F420): no other chat's files. Wave 2 after 1a and 1b
land (F394, I22, G27, web join words): same files.
Quality level: Full (the critic moved it up from Standard: sign-in, sign-out privacy and the phone check).
Critic: 4 must-fix, 8 should-fix, 5 nice; 15 fixed, 2 accepted with a reason.
New words: drafted to the words rules; the member-words skill pass is build task 6.1 before the first push.

Questions for him (each stands alone):
Q1. Verify limit on a shared gym Wi-Fi. Today 10 members an hour per network can verify with WhatsApp. His row says
"count per phone number and per install". A: raise only the network limit for member verify to 60 an hour (each
number keeps 3 an hour); ships in Wave 1, no app-version needed. B: also add a per-install count (about 2 more days,
app and server change; old apps would not send it). My pick: A. The number limit already stops one person spamming.
Q2. Shared-computer help privacy (R-850). The full design has 10 related problems (quick buttons, alerts, shop key,
replies on other devices). A: fix only the privacy leak now (slice 1, browser only, no database change). B: all 10
now (database change, about a week). My pick: A. The leak is the launch risk; the rest is convenience.

His yes needed: a named yes for this change (goes in the Gate). Build then runs in a fresh chat at medium effort
(Full lane: high for the build per project rules). Cloud: Wave 1 waits for the testing chat's slot; no cloud run yet.
