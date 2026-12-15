# Every action a member can take (the "every way in" list) — No Gaps G0 `user_paths`

Owner, 12 Dec 2026, after the doing-now highlight never moved to an exercise added at the bottom of the list:
"We are building a functionality and we did not think of this different scenario that is directly connected to it."

**How to use it.** Every card that touches a screen, numbers or the workout flow names the STATE it changes or reads
(e.g. "which exercise is highlighted as doing now", "the target reps of set 2"). Walk this whole list. For each action
that can change that state's inputs, write one line on the card's G0 `user_paths`: action -> what must happen. Each
line becomes a test (G3) or a real run (G6).

**Kept current by a machine (owner, 12 Dec 2026: "Otherwise we'll go stale").** Every card also fills G0
`actions_list`: "added: <each new member action>" or "no new action: <why>". When it says "added", the No Gaps commit
check refuses the commit unless this file is updated in the same commit.

## During a live workout
1. Start: from a plan day, an empty workout, repeat a past workout, resume a minimised one.
2. Tick a set: on the row, the rest card's Done, the notification, the watch, a tick queued while the app was closed.
3. Tick out of order: set 3 before set 2; a set of another exercise before the current one is finished; an exercise
   further down (or added at the bottom) before the ones above it.
4. Untick a set; tick it again.
5. Edit a ticked set's numbers; type over the grey hint; tick with the hint untouched.
6. Add: an exercise (at the bottom), a set, a warm-up, a drop set.
7. Remove: a set, an exercise (the current one, one above, one below).
8. Reorder exercises; swap / replace an exercise; make or break a superset.
9. Rest: change the rest time, -15 / +15, skip, let it run out; a long rest (phone call).
10. Change a setting mid-workout: units, weight step, plates, rep range, suggestions switch, easy weeks.
11. Leave and come back: minimise, another tab, background, screen off, phone call, app killed, offline, restart.
12. Finish early with sets left; discard the workout; finish with nothing ticked.
13. Exercise kinds: weight + reps, body weight, assisted, timed hold, cardio / distance, one-arm (each side).
14. Look: smallest phone, largest text, dark and light, long exercise name, 1 exercise, 12+ exercises, 8+ sets.

## Outside a live workout
15. Edit a past workout; log a past workout after the fact; delete a past workout.
16. A long break (6+ weeks), a step-up day, a step-back day, an easy week, the first time on an exercise.
17. Plan changes: new plan, edit plan, a different day of the plan, a custom exercise.
18. Second device: the watch alone, phone + watch, reinstall over the old version, sign in on a new phone.

## Joining a gym
19. Arrive with a gym code: the gym's QR, Play's install link, a desk link, a code typed on the Gym tab; Find my gym
    by phone number first. Signed in with Google, with a phone number, or not signed in; Android or iPhone.
20. On the join screen (R-1023 Quiet list; R-1059: on Android AND iPhone, the only join screen): edit the first /
    last name rows, type the number (iPhone: the Done key above the number pad), switch all additional benefits on or
    off, Review benefits and switch one, tap "Join and verify with WhatsApp" (verify first, then join), "Join <gym>"
    when already verified, "Verify later" (never joins: the Gym tab door remembers the gym), "Not your gym?"; on the
    "You're offline" card or the failed card: "Try again". Back mode on a new phone (R-1061): "Welcome back", "Verify
    with WhatsApp", "Verify later". Android Back / iPhone swipe on the join screen = "Verify later". A switch to
    another gym (InviteScreen): the open-orders question first, then the WhatsApp step; nothing changes before it.
21. During the check: send the WhatsApp message or not, Start again, Try another number, kill the app in WhatsApp and
    come back, go offline before or after the tap, tap twice fast, "Not your gym?" after Start again.
22. After the check: found (Gym tab), not on the list (call the desk, Become a member, Skip for now), the join refused
    (code changed, gym closed), Leave gym or Erase everything while the check waits, switch to another gym.

## First screen and account (R-1057 + R-1058, 15 Dec 2026)
23. First open (both phones): the sign-in screen. Tick the 18+ and terms box (asked every time the screen shows), then
    "Continue with Google" (both phones) or "Continue with Apple" (iPhone only); close the Google or Apple sheet;
    sign-in fails or the server is down (after one failed try or 15 seconds: "Start a workout" + "Try again");
    offline ("You're offline": "Start a workout" / "Try again"); "I am under 18" (a kind stop, "Close"); Android Back
    (leaves the app). Added (R-1057): Continue with Apple (iPhone), Google on iPhone, the under-18 stop. Removed from the first
    screen in store builds (his 14 Dec named yes): Use without an account, Continue with phone number, Other ways to
    start, Join my gym code view, Bring workouts, Load demo data (Hevy/Strong import, backup-file restore and the gym
    code stay in Settings and the Gym tab).
24. Updating with workouts and no account: the sign-in screen once, with "Not now" (opens the app; the backup card keeps
    reminding). Not shown when the phone's profile is under 18, or when the R-1054 restore screen shows instead.
25. Sign-in refused because this phone's workouts belong to another account: "Sign in as <masked account>", or
    "Erase this phone's workouts and start fresh" (confirm sheet with the count never backed up).
26. Reinstall with saved data: the data comes back by itself; with a gym name in it, the join screen in welcome-back
    mode (a killed app reopens there); without one, straight into the app.
27. Settings "sign in again" card: Google (both phones), Apple (iPhone), "Sign in with your phone number" for a
    phone-number account.
28. After the proof (R-1059, R-1055): the number is another account's sign-in ("Sign in with that account", "Use
    another number", "Verify later"); leave for the gym's join page or the front desk and come back by the app switcher,
    Android Back, the iOS corner link or "Back to MettleUp" ("Request sent" + "Continue", or the gave-up line, "Try
    again", "Verify your number again"); kill the app while out there and reopen; Back / swipe on every card.
29. Gym tab with no gym (R-1060): Verify with my phone number (Find my gym: WhatsApp, found -> join screen, several ->
    Pick your gym, none -> Recommend / Try another number / Not now), the remembered gym's Verify with WhatsApp after
    "Verify later", Scan the QR code, Type a gym code, Recommend MettleUp to my gym; iPhone after sign-in with the gym
    code lost: Find your gym, Scan the gym's QR again, Type a gym code, Skip.
