# Review: polish-one (goldfish-critic, 25 Dec 2026)

Each finding gets an "Answer:" line when the plan is repaired.

I found 15 gaps in `polish-one`. The first four should be repaired before any code is written. I read the code only and ran nothing. Short file names below are listed with full paths at the end.

**1. The sharing switches stay in view before the join button.**
- **What to repair:** the join button is now always in view, so the card "Additional benefits" can be below it on a small phone. The 18+ box can be out of view too, while its words show at the button (`JoinQuiet.tsx:581-643`, `:342-344`).
- **Repair:** one line in the fixed block with "Change". When the 18+ tick is missing, scroll to the box. Add a scenario for each.
- **Answer:** repaired. Design C.2 (the line, its exact words T19, "Change" scrolls to the card) and C.3 (the page scrolls to the 18+ box, also when the box comes in only after the tap). Spec: requirement "The sharing switches stay in view before the join button" with four scenarios, and "the 18+ box is not ticked". Tasks C1, C3 and C5. The help article stays true: the card and its switches do not move.

**2. SERIOUS: on the iPhone, the keyboard covers the fixed buttons on the page a gym QR code opens.**
- **What goes wrong:** design.md:64 sets `scroll={false}` on `InviteScreen` and says the keyboard "lifts the button block on both phones". Nothing does that there. `Screen` only makes keyboard room inside its own ScrollView (`Screen.tsx:218, 264`), and the `scroll={false}` branch has none (`:282-293`). `KeyboardRoom` is Android only (`KeyboardRoom.tsx:47-49`). Only `WelcomeScreen` has a `KeyboardAvoidingView`.
- **Related:** The plan never says who keeps the buttons above the phone's bottom bar. Today that room is in the scroll padding (`WelcomeScreen.tsx:914`).
- **Likelihood:** Certain if built as written. Proven by code.
- **Repair:**
  - `JoinQuiet` owns the keyboard handling when `host` is `app` or `verified` in `InviteScreen`.
  - The button block uses `usePinnedBarEnd()`, and 0 while the keyboard is open.
  - C1 takes its keyboard pictures on both pages.
- **Answer:** repaired in one simpler way: both pages give the keyboard room, `JoinQuiet` only fills it. `InviteScreen` gets the same `KeyboardAvoidingView` that `WelcomeScreen.tsx:909` has. The block ends with `usePinnedBarEnd()`, and with a small gap while the keyboard is open. Design C.1, scenarios "the keyboard is open" and "the owner's phone settings", task C2 with pictures of both pages.

**3. SERIOUS: the wrong-number message names a button that the plan has just hidden.**
- **What goes wrong:** T2 says `or tap "Verify later"`. The same tap puts the cursor in the phone box (design.md:65), which opens the keyboard. With under 200 of height left, "Verify later" is hidden (design.md:64). A member with a small phone or large display size is told to tap something that is not there.
- **Likelihood:** High on small phones. Proven by the plan's own sentences.
- **Repair:** While an error shows, keep "Verify later" visible, or drop the second half of T2 when it is hidden. Add this state to the r1288JoinFooter test.
- **Answer:** repaired. "Verify later" stays while the message that names it shows. Design C.4 (`laterShown`), scenario "the phone number is wrong", tasks C1 and C3 (both flows look for "Verify later" with the keyboard open).

**4. SERIOUS (data loss): a past workout being typed in can be thrown away under a promise that it is safe.**
- **What goes wrong:** The question treats a past log as an edit and says "the saved workout stays as it was" (`workoutStart.ts:80-89`). A past log is not saved anywhere (`activeWorkoutStore.ts:476-479`, `:3867`). A member who typed 12 sets and taps the red button loses all of them.
- **Why now:** This fault exists today, but design.md:90 decides to keep these words. That breaks T5's own reason, "The button says what she loses".
- **Likelihood:** Medium. Proven by code.
- **Repair:** Give `pastLog` its own words, for example "You are logging a past workout with 12 sets. It is not saved yet." with "Discard 12 sets and …". Add a test case.
- **Answer:** the words are repaired in R-1292 (`build/night-apps-3`): "You are logging a past workout", "It is not saved yet. …". This plan keeps them and only puts the safe button first: design F, scenario "a past workout is being logged", task F1.

**5. The number in "Discard 2 sets" can be too low or missing.**
- **What goes wrong:** The count leaves out ticked warm-ups and typed sets without a tick (`workoutStart.ts:81`). After 3 warm-ups, the sheet says "Discard and start new", as if nothing would be lost. Finish itself can save typed sets that were never ticked (`activeWorkoutStore.ts:3570`).
- **Left to the builder:** The design says "Six callers" but lists seven calls and misses an eighth, `todayStart.ts:48`. It does not say which `rest` value each caller gets. "Discard 2 sets and log the past one" is not in the owner's table.
- **Likelihood:** Medium. Proven by code.
- **Repair:** Count every ticked set, including warm-ups. If only typed numbers exist, say "Your typed numbers will be deleted." List all eight calls with their value, and make "start new" the default.
- **Answer:** repaired on `openWorkoutQuestion` of R-1292 (commit fb4ae32da). Design F: every ticked set counts, warm-ups too; only typed numbers gives "If you discard it, your typed numbers will be deleted."; a table with each state and each button; all eight callers with their value, "start new" as the default (`todayStart.ts:48` asks only over an edit or a past workout). T4 and T5 in the owner's table hold each button. Spec: "only typed numbers" and the two "still works" scenarios. Task F1 names each test and flow with its line.

**6. "3 days at the gym this month" will often be wrong.**
- **What goes wrong:** The count comes from the membership answer, with "No new request to the server" (design.md:74, 112). The phone's kept copy is older than this check-in, so it misses the visit she just made. On the 1st it shows the previous month's total. A missing number is also read as 0 (`membership.ts:116`).
- **Contradiction:** The plan also says to wait 2 seconds for the number, which only makes sense with a new request.
- **Likelihood:** High. Proven by code and plan.
- **Repair:** Make one new `apiMembership` read after the server says yes. Show the line only from that answer, only for the same month, and only when it is 1 or more. Never use the kept copy.
- **Answer:** repaired. Design D: one new `apiMembership` read after the yes, never the kept copy; `daysLine` gives no line for 0 (a missing number reads as 0), another month, a failed read, or an answer after 2 seconds. "Source of truth" says that this is the one new request. Spec: "the count of days", "the count is not there". Task D2.

**7. "New record: <exercise>, <weight> × <reps>" does not fit most records.**
- **Wrong form:** There are nine kinds of record, including time, pace, distance, reps and whole workout (`records.ts:56`). A plank has no weight × reps. Added weight needs "+10 kg" and dumbbells need "each" (`recordText.ts:42-81`).
- **No place to show it:** A run has no kg card (`kgHero.ts:104`, `finish.tsx:383`), so T6 has nowhere to go. If T7 still removes the small line, the record disappears.
- **Briefly false:** The first-workout rule arrives after the page is drawn (`finish.tsx:290-300`). A first workout after demo data can show a false record for a moment.
- **Name clash:** `finishHeadline` already exists (`finishSummary.ts:174`).
- **Likelihood:** High for the wrong form. Proven by code.
- **Repair:**
  - Use `recordValueText` and state which record wins when one lift has several.
  - Set `recordShown` only when the kg card is drawn.
  - Wait for the milestone before drawing the bold line.
  - Pick another function name.
- **Answer:** repaired. Design E: `finishRecordLine` in `src/tracker/lib/finishRecord.ts` with `recordValueText`; one written order for which record wins; a total and an estimate carry their name; the bold line only where the kg card is drawn, else the small line stays; `milestone` starts as `undefined` and the line waits for it. T6 and T7 say the same. Spec: three new scenarios. Task E1.

**8. The weekly goal line can disagree with the Workout tab.**
- **Wrong goal:** The Workout tab uses her own goal or, without one, the goal of her plan (`workout.tsx:332`). The plan only says "No goal: no line". A member on a plan sees the line on one page and not on the other.
- **Odd words:** The 4-of-3 case would read "Weekly goal done: 4 of 3 workouts".
- **Midnight (suspected):** The count uses the week of "today". A workout begun on Sunday and finished after midnight could say "0 of 3".
- **Likelihood:** High for plan members. First two parts proven by code.
- **Repair:** Use `weeklyGoal ?? planGoal`. Use the week of the workout's own date. Over the goal, say "Weekly goal done: 4 workouts this week".
- **Answer:** repaired. Design E, idea 5: `weeklyGoal ?? planGoal`, the week of `session.dateISO` (the day it started), and "Weekly goal done: 4 workouts this week". T8, three new scenarios, task E3 with a workout over midnight.

**9. The no-internet line and the real failure come from two different sources.**
- **Wrong old words:** T17 replaces "Couldn't load, in red", but the Gym tab words I found are "No internet. Try again when you're online." and "Couldn't refresh — showing the last list." (`gym.ts:342, 366-369`).
- **Fault can stay:** The app calls it "offline" when a request fails. The new hook watches the phone's connection. On gym Wi-Fi that is connected but dead, the phone never goes "offline" and "back", so F7's red line stays.
- **Failure can vanish:** The plan does not say what shows if the automatic reload also fails.
- **Likelihood:** Medium. Words proven by code. Behaviour suspected.
- **Repair:**
  - Name the exact functions and files.
  - Clear the red line only after a load that worked.
  - If the reload fails, show today's failure words with "Try again".
  - Do not edit the shared `OFFLINE` text, because join uses it too.
- **Answer:** repaired. Design H names `gymPageLine`, `useGymPageLine`, `ShopScreen.tsx:352-358`, `InboxScreen.tsx:72` and `gymActions.ts:339`; T17 has the true old words. The red words go only after a load that worked; a failed reload and Wi-Fi without internet show today's words with "Try again". The shared `OFFLINE` text does not change. Task H4.

**10. Old phone tests will go red, and some will pass while checking nothing.**
- **False green:** These assert that "You're checked in at …" is NOT visible. With T10 those words never exist, so they can no longer catch a check-in without a tap: `checkin-f2b.yaml:22`, `ios-gate-qr.yaml:237`, `uat-rel-r781-a-card.yaml:19, 33`, `uat-rel-r781-c-first.yaml:20`, `uat-rel-r781-d-again.yaml:14`.
- **Will go red, not in the impact map:** `checkin-f2c`, `uat-rel-8-gym-plan`, `uat-rel-r781-c-first`, `xj-4-checkin`, `xj-4-checkin-done`, `xj-5-checkin`, `xj-5-checkin-done`.
- **Unit tests not named in the tasks:**
  - `helpVideoPlaces.test.ts:72` (video row after the buttons)
  - `verifyTapPages.test.ts:271-275` (may break when the phone error moves)
  - `r1059JoinVerified.test.ts:60`
  - `f438OrangeCard.test.ts:39`
  - `checkIn.test.ts:158`
- **Likelihood:** Certain. Proven by code.
- **Repair:** Add these files to tasks C1, C2, D2 and E1. Change the negative checks to `You're checked in.*`.
- **Answer:** repaired. Task D2 lists each check-in flow and unit test with its lines, in three groups; each "is not there" check is `You're checked in.*`, with a proof that it can fail. Tasks E1, F1 and F2 name theirs. `helpVideoPlaces`, `verifyTapPages` and `r1059JoinVerified` stand in tasks C2 and C3. `f438OrangeCard.test.ts` reads the orange card and is added to task E1.

**11. The check-in page still jumps in three cases, and one sentence disappears without the owner being told.**
- **Jump:** "The ready card stays" covers only the first tap. Check-in also starts from the phone-number card, the "not on the list" card and the "Try again" card (`CheckInScreen.tsx:244-251, 350, 365-372, 386`). Those would switch to another card.
- **Missing from the owner's table:** "Checked in at <gym> as Asha. Have a good workout." The design is unclear on whether it stays (design.md:73). `xc-2b-checkin-online-done.yaml:28` reads it.
- **Odd data:** With no time, the new line starts with " at <gym>" (`checkIn.ts:116-121`).
- **Screen reader:** The time leaves the spoken headline, and nobody hears "Checking you in…" or the slow line.
- **Likelihood:** Medium. Proven by code.
- **Repair:** Keep whichever card she tapped. Decide on that sentence in the table. With no time, show only the gym. Announce the new lines.
- **Answer:** repaired. Design D: the state `working` is gone, so each card stays while the phone waits. The sentence has its own row, T20: "Have a good workout, Asha." Without a time only the gym shows. The three new texts are spoken one time each. Spec: three new scenarios. Task D2.

**12. This plan directly contradicts `smooth-loading` on page changes.**
- **What goes wrong:** F5 changes the page animation to `default` (design.md:97). The neighbour says "`fade_from_bottom` stays" (its design.md:141). Whoever lands second undoes or breaks the other. Task 0.3 settles only who lands first.
- **Likelihood:** Certain. Proven by both plans.
- **Repair:** Write one decision in both designs now.
- **Answer:** decided. The first part of R-1287 keeps `fade_from_bottom`; G3 replaces it after that part is on main. Design, section "Order with smooth-loading", with each shared place; tasks 0.3 and G3. The design of R-1287 has to say the same about its second part (its own planner writes that).

**13. The buzz rules cannot be built as written, and "touch vibration off" has no scenario.**
- **Record tick:** The design wants no `thud` when a tick makes a record. `afterTick` buzzes itself and returns nothing (`tickFollowUp.ts:32, 57-58`), so the row cannot know. She would feel two buzzes.
- **Vibration off:** The spec promises "one firm buzz" and "the warning buzz" to everyone, while F4 says some members feel nothing. The change also reaches every other `thud` and `warn` in the app, such as backup, import and sign-in.
- **Not checked:** `expo-haptics` is not installed in this worktree, so I could not confirm that the new calls follow the phone's setting.
- **Likelihood:** High for the double buzz. First part proven by code.
- **Repair:** `afterTick` returns whether a record was made. Add a scenario: with touch vibration off there is no buzz, and every warning still has visible, spoken words.
- **Answer:** repaired. Design "Buzz": `afterTick` returns true for a record, and one table of answers gives one buzz for each tap; the green words of the target box have no buzz of their own. The Android call follows the phone's setting for touch feedback (Android documentation); the iPhone does nothing with System Haptics off (Expo documentation). For the older Android call no source proves it, so task A2 measures it on the test phone and says what changes. Each `warn()` of today was read and has words on the page; task A2 checks that each is also spoken. Spec: "touch vibration is off".

**14. "All 512 workouts are here. The first is from 12 March 2023." can be false.**
- **What goes wrong:** An import can skip rows it could not use (`import/index.tsx:695-698`). The date is read from the phone (design.md:108), so older workouts already there give a date that is not in her file. One workout reads "All 1 workouts are here".
- **Likelihood:** Medium. Skipped rows proven by code. The rest follows from the plan.
- **Repair:** Say "All" only when nothing was skipped, else "498 of 512 workouts are here". Take the date from the imported file. Add words for one workout.
- **Answer:** repaired. Design H: `importedLine`; "All" only when nothing was left out; the date is `preview.dateRange.fromISO`, from the file; words for one workout and for 498 of 512. T18, two new scenarios, task H5.

**15. Smaller number gaps.**
- **T14:** "2 December" has no year, so after a year away it looks recent. Use the app's date-with-year form.
- **T13:** History hides the zero, but Profile still shows "Weeks in a row: 0" (`phase3-d.yaml:286` accepts 0). Decide on both together.
- **T9:** "49.8k" has no unit. The same chart also shows time and reps (`HistoryChartCard.tsx:58`). The plan does not say where the line goes, what shows when she picks an older point, or what a Monday with no workout says.
- **Likelihood:** High, low harm. Proven by code and plan.
- **Repair:** Use `chartValueText` with its unit. Show the line only when no point is picked and the value is above 0.
- **Answer:** repaired. T14 uses `tinyDateWithYear` ("2 Dec 2025"). Profile shows no zero either (F11). T9 uses `chartValueText` with its unit, has its place above the hint, is hidden while a point is picked, and a Monday without a workout has no line and no fall to zero. Tasks F2 and F4.

**Limits of this review**
- `smooth-loading` was searched, not read in full.
- In the help articles I searched for the main changed words. Only the join article is touched (finding 1).
