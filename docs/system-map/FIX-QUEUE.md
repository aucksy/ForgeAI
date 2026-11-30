# Fix queue

Made 2026-12-01 by a script (scripts/audit/fix_queue.py, R-668 and R-706); never edit by hand, run the script again. Claude takes the top item marked "to fix" whenever a helper is free.

How it is ordered (30 Nov 2026): the Android phone app first, then the watch, then the admin app and HQ, the server and the website. Inside each, by how many members meet the problem and how often: every workout (start, log a set, rest, finish), then weekly (history, messages, shop, reminders, backup), then setup (sign-in, first run), then the ones whose words do not say. Then how much it hurts: the most dangerous audit problems (S1), your finds broken today, serious audit problems (S2), your other finds, then the smaller ones (S3, S4). S1 problems stay at the top of their part (phone, watch, admin and so on) however often members meet them. Rare problems (only with the largest text, a failed read, the phone sideways, old data, midnight and so on) come after every problem members meet; behind-the-scenes work (tests, releases, records) after those; your features and ideas last. Small fixes on one screen (words, a label, a colour) sit together, so one pass clears them.

How often and the iPhone tag are worked out by the script from short tables (the words of the problem and the files its fix touches), never typed per item. iPhone: Shared = the fix is in code both phones run; Redo = Android-only code (Health Connect, Android notifications, keyboard, back button, the Wear OS watch), the iPhone needs its own version; Check = shared code that may behave differently on an iPhone, so test it there. The iPhone list is IPHONE-CHECKLIST.md next to this page.

Open items: 368 (291 to fix, 71 in progress, 6 waiting for answers). Closed: 14. Not placed: 1.

| Section | Items | Phone app | Watch app | Admin app and HQ | Server | Website and store listing |
|---|---|---|---|---|---|---|
| Problems members meet | 235 | 83 | 15 | 99 | 31 | 7 |
| Rare problems (an odd setting or moment) | 61 | 32 | 3 | 21 | 5 | 0 |
| Behind the scenes (no member sees it directly) | 54 | 25 | 2 | 10 | 17 | 0 |
| Your features and ideas (not problems) | 18 | 9 | 0 | 6 | 1 | 2 |

iPhone: 265 shared, 31 redo, 72 check.

## Next 15 to fix

| Next | # | What | Where | How often | Hurts | iPhone |
|---|---|---|---|---|---|---|
| 1 | 9 | The same number (counts, records, kg, weeks, money) is worked out by separate rules in different places, so screens disagree. | Phone app: Across the app | Every workout (kg) | S2 (serious) | Check |
| 2 | 12 | Better rep suggestions for isolation exercises | Phone app: Active workout | Every workout (rep) | your find | Shared |
| 3 | 18 | Work the phone does in the background has no durable outbox. | Phone app: Across the app | Every workout (ticks) | S3 (smaller) | Check |
| 4 | 19 | Timed work (receipts, rest alarms, hold countdowns, quiet installs) runs only while a screen is open or the app is in front. | Phone app: Across the app | Every workout (rest alarm) | S3 (smaller) | Redo |
| 5 | 27 | Reminders and cards act on an old copy on the phone with no freshness check. | Phone app: Notifications and pop-ups | Weekly (Reminders) | S2 (serious) | Check |
| 6 | 31 | Fixes are announced in What's new before they are proven on the phone that had the problem. | Phone app: Notifications and pop-ups | Weekly (What's new) | S3 (smaller) | Redo |
| 7 | 32 | The chart's opening range skips the free-plan check that later range changes run. | Phone app: Profile, history and progress | Weekly (chart) | S3 (smaller) | Shared |
| 8 | 33 | A member paying the gym by UPI has no way to tell the gym. | Phone app: Gym tab and shop | Weekly (paying) | S3 (smaller) | Shared |
| 9 | 35 | Text typed by members, desk staff or outside files is pasted into AI prompts as trusted facts with no fence. | Phone app: Across the app | Weekly (messages) | S3 (smaller) | Check |
| 10 | 37 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Phone app: Profile, history and progress | Weekly (Progress) | S3 (smaller) | Check |
| 11 | 38 | Money and weights are rounded in many places with different rules instead of one formatter. | Phone app: Across the app | Weekly (Money) | S3 (smaller) | Check |
| 12 | 41 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Phone app: Across the app | Weekly (History) | S3 (smaller) | Shared |
| 13 | 42 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | Phone app: Settings, backup and erase | Weekly (exports) | S3 (smaller) | Shared |
| 14 | 43 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Phone app: Across the app | Weekly (offers) | S3 (smaller) | Check |
| 15 | 44 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Phone app: Notifications and pop-ups | Weekly (badges) | S3 (smaller) | Check |

## 1. Problems members meet (235)

### Phone app

**Sign-in and joining** (13)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 1 | New data flows, outside companies and stored items ship without anyone updating the privacy notice or terms. | Setup (privacy) | S1 (most dangerous) | in progress R-631 (in progress) | Check | A-01 |
| 2 | The under-18 stop only blocks new saving; it does not remove what is already stored or update the status line. | Rare (under-18) | S1 (most dangerous) | in progress R-630 (in progress) | Shared | D-02 |
| 53 | After WhatsApp, the screen says "checking", not "send the message" (small) | Setup (WhatsApp) | your find, broken today | in progress R-658 (in progress) | Check | F292 |
| 54 | A new member does not get a pile of old gym messages | Setup (new member) | your find, broken today | in progress R-657 (in progress) | Shared | F291 |
| 57 | People are matched by names, first words or per-sign-in accounts instead of one stable key, so the same person becomes two records or loses data. | Setup (sign-in) | S2 (serious) | to fix | Shared | D-17 |
| 59 | Sign-in words: 'Verify with WhatsApp' and 'verified' (small) | Setup (Sign-in) | your find | waits for answers R-696 (waits for your answers) | Shared | F256, O-15 |
| 60 | Say why we ask a first name when there is no gym (small) | Setup (first name) | your find | waits for answers R-696 (waits for your answers) | Shared | F257, O-16 |
| 61 | First and last name, two fields, both needed (small) | Setup (last name) | your find | waits for answers R-696 (waits for your answers) | Shared | F258, O-17 |
| 66 | iPhone Apple basics for the first store build: privacy manifest, encryption answer, minimum iOS 18.0, true... | Setup (privacy) | a change card already open | in progress R-716 (in progress) | Check | R-716 |
| 67 | Restore, erase and sign-in do not cover every piece of member state, so some choices survive or are lost. | Setup (Restore) | S3 (smaller) | in progress R-632 (in progress) | Check | D-70 |
| 70 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | Setup (install) | S3 (smaller) | to fix | Check | D-50 |
| 71 | Linking a member found by number or invite to the gym list happens once and is not retried, so the member waits for a QR check-in. | Setup (invite) | S3 (smaller) | to fix | Shared | D-69 |
| 73 | The gym sync sign-in card has no forgotten-password path. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | C-97 |

**Active workout** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 3 | Next-set suggestion repeats last time instead of adding one (again) | Every workout (suggestion) | your find, broken today | waits for answers R-698 (waits for your answers) | Shared | F227 |
| 4 | Weight-lifted totals missing for empty workouts or custom exercises | Every workout (Weight-lifted) | your find, broken today | in progress R-688 (in progress) | Shared | F225 |
| 5 | Active workout: dragging an exercise does not scroll the list | Every workout (Active workout) | your find, broken today | in progress R-725 (in progress) | Check | F283 |
| 7 | Exercise suggestion box: say it once, only when needed | Every workout (suggestion) | your find, broken today | in progress R-732 (in progress) | Shared | F286 |
| 10 | Replace an exercise and keep its past numbers | Every workout (Replace an exercise) | your find | in progress R-750 (in progress) | Shared | F249, O-06 |
| 11 | Active workout: a cleaner second row under the exercise name (small) | Every workout (Active workout) | your find | in progress R-637 (in progress) | Check | F250, O-36 |
| 12 | Better rep suggestions for isolation exercises | Every workout (rep) | your find | to fix | Shared | F254, O-11 |
| 13 | Workout screen target box follow-ups from the R-660 picture review (approval item 7: b, f, g, a, h, c) plus item 6... | Every workout (Workout screen) | a change card already open | in progress R-673 (in progress) | Check | R-673 |
| 15 | iPhone first store build: no Google sign-in or Plus buying on iPhone, a rest-over sound and buzz, no edge swipe out... | Every workout (live workout) | a change card already open | in progress R-715 (in progress) | Check | R-715 |
| 16 | The forgotten-workout pause depends on the app being open and on timers that are only opened, so the workout keeps counting. | Every workout (keeps counting) | S3 (smaller) | in progress R-731 (in progress) | Check | C-64 |
| 17 | Dragging an exercise in a live workout can drop it in the wrong place. | Every workout (Dragging an exercise) | S3 (smaller) | in progress R-725 (in progress) | Check | A-64 |

**Routines and plans** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 6 | A new exercise in a routine starts blank, though you did it in another workout | Every workout (kg) | your find, broken today | in progress R-727 (in progress) | Shared | F285 |
| 21 | Exercises from a gym plan or an imported routine get past the 7-exercise limit | Weekly (gym plan) | your find, broken today | in progress R-729 (in progress) | Shared | F293 |
| 29 | MettleUp Plus for gym members only (no buying, no prices), a 4-routine limit on Basic, a "Connect your gym... | Weekly (routine) | a change card already open | in progress R-721 (in progress) | Check | R-721 |
| 40 | The routine rest picker uses a fixed default instead of the saved one. | Weekly (routine) | S3 (smaller) | in progress R-700 (in progress) | Shared | C-83 |
| 48 | Gym plan sync to the phone has no clear merge rule for deleted or edited folders, so trainer changes are lost or lead nowhere. | Weekly (Gym plan) | S3 (smaller) | to fix | Shared | D-62 |
| 76 | Save handlers return early at the free limit without clearing their busy state, so Save keeps spinning. | Cannot tell | S3 (smaller) | in progress R-702 (in progress), R-708 (in progress) | Shared | C-63 |

**Finish screen** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 8 | Finish screen: one clear line after a weak day, with your sleep when known (small) | Every workout (Finish screen) | your find, broken today | in progress R-726 (in progress) | Check | F287 |
| 14 | Workout complete screen: the link reads 'See each exercise', not 'See each exercise (4)' after a sheet that said '3... (small) | Every workout (Workout complete) | a change card already open | in progress R-699 (in progress) | Shared | R-699 |

**Across the app** (21)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 9 | The same number (counts, records, kg, weeks, money) is worked out by separate rules in different places, so screens disagree. | Every workout (kg) | S2 (serious) | to fix | Check | D-05 |
| 18 | Work the phone does in the background has no durable outbox. | Every workout (ticks) | S3 (smaller) | to fix | Check | D-46 |
| 19 | Timed work (receipts, rest alarms, hold countdowns, quiet installs) runs only while a screen is open or the app is in front. | Every workout (rest alarm) | S3 (smaller) | to fix | Redo | D-66 |
| 28 | iPhone: the rest-over sound and buzz also come when the app is in the background, closed by the system or the phone... | Weekly (notification) | a change card already open | in progress R-720 (in progress) | Check | R-720 |
| 35 | Text typed by members, desk staff or outside files is pasted into AI prompts as trusted facts with no fence. | Weekly (messages) | S3 (smaller) | to fix | Check | A-37 |
| 38 | Money and weights are rounded in many places with different rules instead of one formatter. | Weekly (Money) | S3 (smaller) | to fix | Check | A-32 |
| 41 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Weekly (History) | S3 (smaller) | to fix | Shared | C-59 |
| 43 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Weekly (offers) | S3 (smaller) | to fix | Check | C-32 |
| 45 | Refreshes are throttled by a time window alone, so a real change (a pop-up tap, new workout days) waits out or is thrown away by the window. | Weekly (Refreshes) | S3 (smaller) | to fix | Shared | C-57 |
| 49 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | Weekly (sharing) | S3 (smaller) | to fix | Check | D-32 |
| 50 | Members can share the gym's own workout plans outside the gym with no gym check. (small) | Weekly (share) | S4 (smallest) | to fix | Check | A-71 |
| 51 | The rule that hides a note line repeating the workout name, meant for imported workouts, runs on every workout and hides the member's own first line. (small) | Weekly (imported) | S4 (smallest) | to fix | Shared | B-43 |
| 55 | The privacy notice and on-screen data promises are typed by hand instead of being built from the list of what is actually sent, stored or shared. | Setup (privacy) | S2 (serious) | in progress R-631 (in progress) | Shared | C-07 |
| 69 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | Setup (restore) | S3 (smaller) | to fix | Check | C-68 |
| 72 | A watch update prompt hides after Back and leaves no lasting sign. | Setup (update prompt) | S3 (smaller) | to fix | Check | A-65 |
| 77 | Screen and help words are written once and not re-checked when the feature changes, so they promise or name things that are not true. | Cannot tell | S3 (smaller) | to fix | Shared | D-26 |
| 78 | Screen words are written as fixed promises instead of being driven by the real state. | Cannot tell | S3 (smaller) | to fix | Shared | B-30 |
| 79 | Internal names (database step numbers, 'old owner key', 'gym server', system prefixes, the old brand kind) reach people. | Cannot tell | S3 (smaller) | to fix | Shared | C-37 |
| 81 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | Cannot tell | S3 (smaller) | to fix | Check | C-17 |
| 82 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. (small) | Cannot tell | S4 (smallest) | to fix | Check | C-90 |
| 83 | House style rules (never 'OK', sentence case, plain true lines) are known but not enforced, so individual lines slip through clumsy or untrue. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-92 |

**Gym tab and shop** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 20 | Member app: a paid shop order shows only "Collected", never "Paid" | Weekly (shop) | your find, broken today | in progress R-669 (in progress) | Shared | F234 |
| 33 | A member paying the gym by UPI has no way to tell the gym. | Weekly (paying) | S3 (smaller) | to fix | Shared | C-88 |
| 47 | Edits and deletes on one side are not pushed to the copies held elsewhere (member app, gym mates, gym offer counts). | Weekly (offer) | S3 (smaller) | to fix | Shared | D-55 |
| 74 | Screens poll on fixed short timers with no back-off or stop, and static files go through the worker, using up the shared free request limit. | Cannot tell | S2 (serious) | to fix | Shared | D-11 |
| 80 | Leads from the member app are sent once, thinly and unlabelled, because the lead path was built without retry, detail or a source label. | Cannot tell | S3 (smaller) | to fix | Shared | C-51 |

**Settings, backup and erase** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 22 | Privacy sentences on screens and websites are typed once by hand and not worked out from the real sharing switches and stored copies. | Weekly (message) | S2 (serious) | in progress R-631 (in progress) | Check | A-07 |
| 23 | Privacy and legal words were written without checking where data really goes (backups, uploads, payment store), so they promise more than is true. | Weekly (backups) | S2 (serious) | in progress R-631 (in progress) | Check | D-21 |
| 24 | Backups, exports and cloud copies each list by hand which kinds of data they include, so new tables, files, columns and photos are left out. | Weekly (Backups) | S2 (serious) | in progress R-632 (in progress) | Check | C-09 |
| 42 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | Weekly (exports) | S3 (smaller) | to fix | Shared | D-68 |
| 56 | There is no single list of every place a person's or gym's data lives, so erase, sign-out, leave and delete are never checked to clear all of them. | Setup (erase) | S2 (serious) | in progress R-632 (in progress) | Shared | B-06 |
| 64 | Erase never shows the app's own trouble; two plain choices (Start over on this phone / Delete my account); a sign-in... | Setup (Erase) | a change card already open | in progress R-680 (in progress) | Check | R-680 |
| 65 | Erase and start over, later fixes: a short 'Everything erased.' bar, one red button, clearer welcome and Light or... | Setup (Erase) | a change card already open | in progress R-704 (in progress) | Shared | R-704 |

**Profile, history and progress** (8)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 25 | Restore, replace and undo on the phone act only on the phone's workouts, unaware of the background cloud copy and of other record types. | Weekly (undo) | S2 (serious) | in progress R-632 (in progress) | Check | A-17 |
| 26 | The photo backup switch was moved out of reach, so members cannot turn it off. | Weekly (photo) | S2 (serious) | in progress R-632 (in progress) | Check | A-26 |
| 32 | The chart's opening range skips the free-plan check that later range changes run. | Weekly (chart) | S3 (smaller) | to fix | Shared | C-81 |
| 36 | Erase, demo load and photo delete on the phone wipe a hand-picked list of stores. | Weekly (photo) | S3 (smaller) | in progress R-632 (in progress) | Check | A-35 |
| 37 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Weekly (Progress) | S3 (smaller) | to fix | Check | D-38 |
| 39 | The weigh-in typo check compares against the weigh-in being replaced. | Weekly (weigh-in) | S3 (smaller) | in progress R-701 (in progress) | Shared | C-86 |
| 58 | Whether a member owns MettleUp Plus, its plan type, free month and staff unlock live only on the phone, with no server record checked with Google Play. | Setup (Plus) | S2 (serious) | in progress R-633 (in progress) | Check | A-06 |
| 75 | Link a person to their gym by updated email too | Cannot tell | your find | to fix | Shared | F259, O-14 |

**Notifications and pop-ups** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 27 | Reminders and cards act on an old copy on the phone with no freshness check. | Weekly (Reminders) | S2 (serious) | to fix | Check | D-24 |
| 31 | Fixes are announced in What's new before they are proven on the phone that had the problem. | Weekly (What's new) | S3 (smaller) | to fix | Redo | A-62 |
| 44 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Weekly (badges) | S3 (smaller) | to fix | Check | D-57 |
| 46 | Full-screen pop-ups (phone update, watch update, free month) decide on their own when to show, so one hides or blocks another for good. | Weekly (pop-ups) | S3 (smaller) | to fix | Shared | C-69 |
| 52 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. (small) | Weekly (Notification) | S4 (smallest) | to fix | Check | A-69 |

**Plus and the coach** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 30 | Release notes: up to 5 picked lines plus an optional 6th line "Stability improvements." from a flag; every place... | Weekly (pop-up) | a change card already open | in progress R-722 (in progress) | Check | R-722 |
| 34 | Plus limits are checked separately in each screen and entry point. | Weekly (chart) | S3 (smaller) | in progress R-633 (in progress) | Check | A-47 |
| 68 | The hidden AI coach can be switched back on without safety rules, a report button, an app-side delete confirm, a live number check or a... | Setup (privacy) | S3 (smaller) | to fix | Shared | A-33 |

**Start screen** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 62 | Splash screen blends with the gym logo | Setup (Splash) | your find | waits for answers R-697 (waits for your answers) | Redo | F261, O-31 |
| 63 | MettleUp logo and gym logo together at launch | Setup (logo) | your find | waits for answers R-697 (waits for your answers) | Redo | F262, O-32 |

### Watch app

**Watch and phone link** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 84 | Watch: no effort (RPE) question on warm-up sets, and the effort you pick must reach the phone | Every workout (effort) | your find, broken today | in progress R-689 (in progress) | Redo | F226 |
| 85 | Watch: warm-up sets sync reliably with the phone | Every workout (warm-up sets) | your find, broken today | in progress R-666 (waits for your answers), R-689 (in progress) | Redo | F245, O-01 |
| 94 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Every workout (effort) | S3 (smaller) | to fix | Redo | C-73 |
| 96 | The watch says what is new after it updates: a one-time 'New on your watch' card (up to 2 lines, one tap closes it)... | Weekly (What's new) | a change card already open | in progress R-723 (in progress) | Redo | R-723 |
| 97 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Weekly (sync) | S3 (smaller) | to fix | Redo | D-54 |
| 98 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Setup (install) | S3 (smaller) | to fix | Redo | A-58 |

**Watch workout** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 86 | Heart rate keeps recording when the watch screen dims | Every workout (Heart rate) | your find, broken today | to fix | Redo | F224 |
| 87 | Watch: heart rate keeps being read while the screen is dim | Every workout (heart rate) | your find, broken today | in progress R-636 (in progress) | Redo | F243, O-40 |
| 88 | Watch: the workout screen never leaves by itself | Every workout (workout screen) | your find, broken today | in progress R-636 (in progress), R-666 (waits for your answers) | Redo | F244, O-05, O-40 |
| 89 | Watch: the tick works for warm-up sets typed by hand | Every workout (tick) | your find, broken today | in progress R-674 (in progress), R-689 (in progress) | Redo | F246, O-02 |
| 90 | Watch: steps on the left, heart rate on the right | Every workout (heart rate) | your find | to fix | Redo | F247, O-03 |
| 91 | Watch: ask for the drop set right after the main set's effort | Every workout (drop set) | your find | to fix | Redo | F248, O-04 |
| 92 | The 'Add my watch's screen log' switch is gone from Help and feedback and the Feedback button; the watch stops... | Every workout (the watch is worn for the workout) | a change card already open | in progress R-695 (in progress) | Redo | R-695 |
| 93 | The watch's "needs MettleUp Plus" screen shows its whole message on every watch size and text size, and the locked... | Every workout (heart rate) | a change card already open | in progress R-730 (in progress) | Redo | R-730 |
| 95 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. (small) | Every workout (the watch is worn for the workout) | S4 (smallest) | to fix | Redo | D-88 |

### Admin app and HQ

**HQ dashboard** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 99 | A gym's plan, trial, branch and paid-until state is changed by many separate HQ and payment actions, each with its own logic. | Every workout (paid) | S2 (serious) | to fix | Shared | A-04 |
| 106 | Free-tier and paid limits have no early warning to MettleUp, so the first sign is a failure. | Every workout (paid) | S2 (serious) | to fix | Shared | D-15 |
| 145 | The welcome message to a new owner has no admin app address. | Weekly (message) | S3 (smaller) | to fix | Shared | C-89 |
| 148 | The open admin app and HQ ring and pop up through their own in-page code, which skips the alert settings, the device switch and the browser's... | Weekly (alert) | S3 (smaller) | to fix | Shared | C-40 |
| 151 | Terms acceptance is captured only once at join, never re-asked on change, not re-openable and not read by HQ. | Setup (Terms) | S3 (smaller) | in progress R-630 (in progress) | Shared | D-65 |
| 156 | A background check forces sign-in when the session ends and throws away what was being typed. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | D-93 |
| 165 | Work that MettleUp must do by hand arrives through general boxes with no queue, kind or tool in HQ. | Cannot tell | S2 (serious) | to fix | Shared | C-11 |
| 181 | Un-pause sets a fixed status instead of restoring the gym's earlier one. | Cannot tell | S3 (smaller) | to fix | Shared | C-87 |
| 184 | The owner's access list and the HQ log read a fixed list of actions, so new kinds of look or change are left out. | Cannot tell | S3 (smaller) | to fix | Shared | D-58 |
| 192 | An admin or HQ tab left open keeps running the old version, because the page never checks for a new version. | Cannot tell | S3 (smaller) | to fix | Shared | C-53 |

**Admin: money and dues** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 100 | The money records have no refunded or reversed state. | Every workout (paid) | S2 (serious) | to fix | Shared | A-10 |
| 101 | Whether a payment is test or live is not carried with each payment. | Every workout (payment) | S2 (serious) | to fix | Shared | A-13 |
| 107 | Today's news stays gone after a very fast Money and back; admin tests close phones earlier tests left open (small) | Every workout (Today's) | a change card already open | in progress R-635 (in progress) | Shared | R-635 |
| 108 | Admin app Dues list on a phone: the age reads 'due for 70 days', not a bare '70 days' (small) | Every workout (Dues) | a change card already open | in progress R-693 (in progress) | Shared | R-693 |
| 112 | Receipts, WhatsApp messages and hints each work out their own amounts, dates and plan names instead of reading one shared calculation. | Every workout (Receipts) | S3 (smaller) | to fix | Shared | A-28 |
| 113 | Words about how people pay are fixed text on each screen instead of being read from the gym's one payment setting. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-30 |
| 114 | Payment words in messages, invites and posters are fixed text and do not read the gym's online-pay switch or saved UPI ID. | Every workout (Payment) | S3 (smaller) | to fix | Shared | A-59 |
| 115 | GST is split only when a receipt is printed, never stored, so monthly totals and exports cannot show it. | Every workout (receipt) | S3 (smaller) | to fix | Shared | D-73 |
| 120 | Whether a plan has started, ended, been renewed or is still owed is worked out separately on each screen, so dues, renewals and endings disagree. | Every workout (dues) | S3 (smaller) | to fix | Shared | D-52 |
| 180 | Adding a GST number quietly makes every price GST-inclusive without telling the owner. | Cannot tell | S3 (smaller) | to fix | Shared | A-67 |

**Admin: assistant and AI** (8)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 102 | The assistant's add-member card does not recompute the joining fee when the plan changes. | Every workout (fee) | S2 (serious) | to fix | Shared | D-25 |
| 133 | Screens offer or promise things that were never built (a WhatsApp send, a trainer-teaches view, a limit-raise tool). | Weekly (offer) | S3 (smaller) | to fix | Shared | C-74 |
| 135 | The assistant history saves the AI's first suggestion instead of what the owner saved. | Weekly (history) | S3 (smaller) | to fix | Shared | A-66 |
| 149 | AI that writes offers or answers visitors is not told what it must not promise (body results, things the gym never wrote). (small) | Weekly (offers) | S4 (smallest) | to fix | Shared | A-70 |
| 157 | Personal data is put into outgoing AI requests, download files or browser storage with no shared filter that strips it. | Cannot tell | S2 (serious) | to fix | Shared | B-08 |
| 167 | Giving AI credits back is not tied to the task's real status, so a failed give-back leaves a task stuck and a worked task can still be refunded. | Cannot tell | S3 (smaller) | to fix | Shared | C-61 |
| 188 | Closing a sheet, panel or form, or a rewrite, throws away what was typed or spoken. | Cannot tell | S3 (smaller) | to fix | Shared | C-35 |
| 194 | The assistant's wallet check is not reset when the owner switches gym. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-90 |

**Admin: messages and alerts** (15)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 103 | The server accepts role-limited actions and values exactly as the admin app sends them. | Every workout (door) | S2 (serious) | to fix | Shared | A-15 |
| 109 | A test message was left live in every gym's bell. | Every workout (bell) | S3 (smaller) | to fix | Shared | D-81 |
| 122 | Admin app: the history cards under notifications cannot be tapped any more | Weekly (history) | your find, broken today | in progress R-687 (in progress) | Shared | F232 |
| 125 | One fixed message is used for several real situations (saved vs handed over, PIN vs code, preview vs saved, which folder). | Weekly (message) | S2 (serious) | to fix | Shared | C-06 |
| 126 | Help questions, team replies, alert sign-ups, quick buttons and the shop key are kept per browser or phone instead of per gym and person. | Weekly (alert) | S2 (serious) | to fix | Shared | C-08 |
| 131 | There is no single rule for whether a member can get an app pop-up. | Weekly (pop-up) | S2 (serious) | to fix | Shared | D-07 |
| 132 | Reminders and birthday wishes are assumed to reach the member's phone, with no check of Android's limits or whether the phone shows them. | Weekly (Reminders) | S2 (serious) | to fix | Shared | A-25 |
| 139 | Sends keep no per-member delivery or seen record, so owners, HQ and MettleUp cannot see who got or read a message. | Weekly (message) | S3 (smaller) | to fix | Shared | D-39 |
| 141 | Shown notifications and pop-ups have no 'close when the thing is done or changed' step. | Weekly (notifications) | S3 (smaller) | to fix | Shared | C-26 |
| 142 | There is no one rule that decides when a pop-up may ring (quiet hours, urgent kinds, the daily allowance, grouping edits). | Weekly (pop-up) | S3 (smaller) | to fix | Shared | C-39 |
| 143 | New-question and message alerts compare counts instead of ids, so a question that arrives just after another is answered makes no sound. | Weekly (message) | S3 (smaller) | to fix | Shared | B-37 |
| 144 | Screens and messages name menus, tabs and buttons by hand ('in Profile', 'tap Back up now'). | Weekly (messages) | S3 (smaller) | to fix | Shared | C-22 |
| 150 | Lines that promise a phone notification are written as always true, though delivery depends on the member's settings and the server path. (small) | Weekly (notification) | S4 (smallest) | to fix | Shared | C-94 |
| 173 | Putting a gym online copies once and does not send entries saved during the copy. | Cannot tell | S3 (smaller) | to fix | Shared | C-77 |
| 183 | Bulk work and page loads send requests one after another instead of in one batch. | Cannot tell | S3 (smaller) | to fix | Shared | D-61 |

**Admin: desk and check-in** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 104 | Pass visits do not store the pass company at check-in, so history is read from the member's current pass. | Every workout (check-in) | S2 (serious) | to fix | Shared | C-16 |
| 110 | Door machine commands and uploads are fire-and-forget with no acknowledged queue. | Every workout (Door) | S3 (smaller) | to fix | Shared | D-53 |
| 111 | The nightly door update runs inside the admin app instead of on the server. | Every workout (door) | S3 (smaller) | to fix | Shared | C-79 |
| 117 | The entry-machine link was built before a trust design. | Every workout (entry-machine) | S3 (smaller) | to fix | Shared | A-48 |
| 118 | Server reads return the same answer to every caller instead of shaping it by who asks, so the desk or a stranger learns more than their role should. | Every workout (desk) | S3 (smaller) | to fix | Shared | B-36 |
| 137 | The booking sheet opens on the shown week even when it is over. | Weekly (week) | S3 (smaller) | to fix | Shared | C-85 |
| 161 | Member and gym status changes (leave, return, lapse, archive, pause, gym leaving) are not one state machine. | Cannot tell | S2 (serious) | to fix | Shared | A-11 |
| 168 | The rule that a member needs classes left is checked only on the screen, so the server books personal training with none left. | Cannot tell | S3 (smaller) | to fix | Shared | B-38 |
| 170 | Past pass visits read the member's current pass company instead of the one saved at the visit. | Cannot tell | S3 (smaller) | to fix | Shared | A-68 |

**Admin app** (37)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 105 | Pending items (requests, leads, prizes, stuck payments, questions) close only through their own button. | Every workout (payments) | S2 (serious) | to fix | Shared | D-10 |
| 116 | Who may see or do what (desk vs owner, branch access, pause rules) is decided screen by screen instead of from one permission rule. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-44 |
| 119 | Each report, tile and summary defines its own count (visits vs members, archived included, fee vs total, GST, partial weeks, cancel time). | Every workout (fee) | S3 (smaller) | to fix | Shared | A-29 |
| 121 | Offers, rewards and leaderboards count activity the server never verified. | Every workout (check-ins) | S3 (smaller) | to fix | Shared | A-43 |
| 123 | Disconnecting the shop does not close it on the server. | Weekly (shop) | S2 (serious) | to fix | Shared | C-14 |
| 128 | The nightly backup is not sized for growth, misses some tables and has never been restored for real. | Weekly (backup) | S2 (serious) | to fix | Shared | D-19 |
| 130 | The same number (active members, ending this week, kg lifted, week goal, batch count) is counted separately on each screen, file and summary. | Weekly (week) | S2 (serious) | to fix | Shared | C-05 |
| 134 | Old What's new and update notes are never retired or re-checked, so they name old pages, describe things backwards and contradict each other. | Weekly (What's new) | S3 (smaller) | to fix | Shared | A-45 |
| 136 | Screens and saves recompute from the whole history on every open, tick or save instead of keeping running totals, and nothing times this against... | Weekly (history) | S3 (smaller) | to fix | Shared | D-29 |
| 138 | The quick-buttons sheet lists rows in a fixed order, ignoring the chosen order. | Weekly (order) | S3 (smaller) | to fix | Shared | C-84 |
| 140 | Ideas, nudges and cards do not read the shared record of what was already sent, automated or finished, so they offer the same action again. | Weekly (offer) | S3 (smaller) | to fix | Shared | D-40 |
| 146 | Lists and searches stop at a fixed cap without saying so, because the cap is set per query with no shared 'and N more' pattern. | Weekly (searches) | S3 (smaller) | to fix | Shared | C-56 |
| 152 | Some gym choices (set-up ticks, language) are kept in the browser, not with the gym on the server, so a new device or address loses them. | Setup (set-up) | S3 (smaller) | to fix | Shared | A-63 |
| 153 | PIN set, change and sign-in each carry their own rules and words, so a saved PIN can be followed by a wrong error and a change lock does not grow. | Setup (PIN) | S3 (smaller) | to fix | Shared | C-55 |
| 154 | Picture storage rules and upload tickets are not tied to one gym or to published pages. | Setup (logo) | S3 (smaller) | to fix | Shared | A-50 |
| 155 | The anti-robot box value is not passed on in one of the PIN reset paths. (small) | Setup (PIN) | S4 (smallest) | to fix | Shared | C-98 |
| 158 | Personal training packs are stored as membership plans and not linked to trainers, so plan readers count them and trainers never hear of them. | Cannot tell | S2 (serious) | to fix | Shared | D-18 |
| 159 | Facts are read from free-text names (plan names, friend names, exercise names) instead of fixed ids. | Cannot tell | S2 (serious) | to fix | Shared | A-22 |
| 163 | Screens ship before the server part they call exists live, so a missing server piece reads as 'switched off' or a feature that does nothing. | Cannot tell | S2 (serious) | to fix | Shared | D-23 |
| 164 | Each screen writes its own 'contact MettleUp / tell your gym' line, often with no number, link or fallback. | Cannot tell | S2 (serious) | to fix | Shared | C-03 |
| 166 | The demo gym re-implements real gym rules in its own fake layer, so its counts, limits and approvals drift from the real gym. | Cannot tell | S3 (smaller) | to fix | Shared | C-49 |
| 169 | The gym Pro pack switch is off and, when on, is enforced only on new rows and on the device. | Cannot tell | S3 (smaller) | to fix | Shared | A-54 |
| 171 | The friend-reward already-given check is keyed on the friend's name, not the enquiry. | Cannot tell | S3 (smaller) | to fix | Shared | C-71 |
| 172 | Seen marks, ticks, language and notes are kept in one browser or phone instead of on the server, so other devices disagree. | Cannot tell | S3 (smaller) | to fix | Shared | D-42 |
| 175 | When a feature is switched off, retired or renamed, its code paths, buttons and stored names stay behind with no gate. | Cannot tell | S3 (smaller) | to fix | Shared | A-46 |
| 176 | Counts are glued to a fixed plural word ('1 days', '1 members'), because there is no shared plural helper. | Cannot tell | S3 (smaller) | to fix | Shared | C-43 |
| 177 | Form errors, limits and reasons are shown in a top banner, a placeholder, a stale warning or not at all, instead of at the field. | Cannot tell | S3 (smaller) | to fix | Shared | C-33 |
| 178 | Some records can only be added, never edited or closed (a staff job name, a branch). | Cannot tell | S3 (smaller) | to fix | Shared | C-60 |
| 179 | Branding previews only the dark look. | Cannot tell | S3 (smaller) | to fix | Shared | D-78 |
| 185 | Help articles are written by hand apart from the screens and the help check covers only some folders, so help lags, contradicts or skips live features. | Cannot tell | S3 (smaller) | to fix | Shared | C-21 |
| 186 | Greyed-out controls show no reason, because there is no shared disabled-with-reason control. | Cannot tell | S3 (smaller) | to fix | Shared | D-41 |
| 187 | Controls are sized one by one, so many fall under the 44/48-point finger size the apps already set as a rule. | Cannot tell | S3 (smaller) | to fix | Shared | C-23 |
| 189 | Hand-made pick-one lists, toggles and folds lack the proper roles, open/closed state and arrow keys, because there is no shared choice component. | Cannot tell | S3 (smaller) | to fix | Shared | C-36 |
| 190 | Lists stop at a fixed newest-N with no paging, so counts and older items are cut off. | Cannot tell | S3 (smaller) | to fix | Shared | D-63 |
| 193 | Whole surfaces and screens (HQ, the phone app, the assistant, signed-out and newer panel pages) are left out of the automatic accessibility check. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-91 |
| 196 | Long lists draw every row and pictures are drawn full size, with no virtualising or small previews. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-86 |
| 197 | Old ForgeAI assets and generic icons are still shipped, because no check lists the brand assets in use. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-85 |

**Admin: members and gym** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 124 | Import reads a plan's length from the first number in its name. | Weekly (Import) | S2 (serious) | to fix | Shared | C-15 |
| 127 | There is no single list of every table and file that holds a person's or gym's data. | Weekly (photos) | S2 (serious) | in progress R-632 (in progress) | Shared | A-05 |
| 129 | Excel import does not record what it changed in existing members (prices, filled details, app links, measurements). | Weekly (import) | S2 (serious) | to fix | Shared | A-24 |
| 147 | Logos, page photos, product photos and profile text go out to members with no rights or consent line and no report or hide step. | Weekly (photos) | S3 (smaller) | to fix | Shared | A-49 |
| 160 | Copies of gym data kept on staff browsers and phones have no end date and are not wiped when the person is removed or signs out. | Cannot tell | S2 (serious) | in progress R-632 (in progress) | Shared | A-23 |
| 162 | 'Stopped coming' counting ignores freezes, approved pauses, closed days and a new plan start, and is written by more than one rule. | Cannot tell | S2 (serious) | to fix | Shared | D-13 |
| 174 | Only the top branch list checks for unsent entries before switching. | Cannot tell | S3 (smaller) | to fix | Shared | C-76 |
| 182 | Branch-level and gym-level settings are not clearly scoped, so a change hits one branch only or a member is blocked at others. | Cannot tell | S3 (smaller) | to fix | Shared | D-71 |
| 191 | Some ways of adding a member never ask for fields that later features need (birthday, body figure). | Cannot tell | S3 (smaller) | to fix | Shared | D-59 |
| 195 | The card draws its heading only once the member app is on. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-96 |

### Server

**Server** (31)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 198 | The gym's MettleUp plan state (waiting payment, plan switch, end reminder, open pay links) is decided in several places tied to online checkout. | Weekly (payment) | S2 (serious) | to fix | Shared | C-12 |
| 199 | Events that need someone to act (a booking change, a payment decision, an unanswered question, a waiting join, a stopped copy) have no alert. | Weekly (payment) | S2 (serious) | to fix | Shared | C-10 |
| 200 | Sign-ins and keys have no expiry and cannot be ended from the server, and the phone session sits in backed-up storage. | Weekly (shop) | S3 (smaller) | to fix | Shared | A-42 |
| 201 | The server keeps a history of receipt changes that no screen ever shows the owner. | Weekly (history) | S3 (smaller) | to fix | Shared | B-39 |
| 202 | Automatic and system messages draw from the gym's own daily member-message cap. | Weekly (messages) | S3 (smaller) | to fix | Shared | D-75 |
| 203 | What's new notes are written by hand with no check against the real behaviour or the app they ship in. | Weekly (What's new) | S3 (smaller) | to fix | Shared | C-70 |
| 204 | The pop-up sender sends a fixed number per minute, so big gyms wait and late pop-ups are dropped. | Weekly (pop-up) | S3 (smaller) | to fix | Shared | D-74 |
| 205 | The backup's own safety (one consistent moment, a separate place) is assumed rather than built and checked. | Weekly (backup) | S3 (smaller) | to fix | Shared | C-62 |
| 206 | The nightly backup is a full readable copy, including secrets and PIN fingerprints, with no separate key and no record of who looks at it. | Weekly (backup) | S3 (smaller) | to fix | Shared | A-60 |
| 207 | Restoring a backup brings back members who deleted their account since it was taken, and nothing re-deletes them. | Weekly (backup) | S3 (smaller) | in progress R-632 (in progress) | Shared | B-40 |
| 208 | Owner settings (AI limits, trial, offers, language, message calm, alerts, defaults) are read separately by each feature or hard-coded. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-44 |
| 209 | Pop-up sends assume success (the address is cleared, the summary claimed, the renewed address ignored) instead of confirming hand-over. (small) | Weekly (Pop-up) | S4 (smallest) | to fix | Shared | C-93 |
| 210 | Reply pop-ups put the message words on the lock screen. (small) | Weekly (pop-ups) | S4 (smallest) | to fix | Shared | C-101 |
| 211 | Keep-for limits promised in the notice are left to chance: some deletes only run when someone opens a screen and many tables have no clean-up at all. | Setup (notice) | S2 (serious) | to fix | Shared | A-08 |
| 212 | Deleting a gym, a member leaving and Erase each list by hand what to remove. | Setup (Erase) | S2 (serious) | in progress R-632 (in progress) | Shared | C-04 |
| 213 | Emergency access to a gym's records was built without matching the owner-facing promise or telling the owner. | Setup (consent) | S2 (serious) | to fix | Shared | C-13 |
| 214 | A gym's join code is the only thing needed to join its member app, yet it is shown on the public page and has no wrong-try limit. | Setup (join) | S3 (smaller) | to fix | Shared | A-61 |
| 215 | HQ's AI limit form sends whole defaults instead of what was changed, so a blank box becomes 0 and trial limits are overwritten. | Setup (trial) | S3 (smaller) | to fix | Shared | C-66 |
| 216 | Gym pause, unpaid lock, Pro and Plus locks and page-off are checked screen by screen, so new screens and server paths miss them. | Setup (Plus) | S3 (smaller) | to fix | Shared | D-31 |
| 217 | Invite links have no iPhone path that keeps the gym. (small) | Setup (Invite) | S4 (smallest) | to fix | Check | D-91 |
| 218 | New rules apply only to new records, with no backfill for existing members or data. | Cannot tell | S2 (serious) | to fix | Shared | D-16 |
| 219 | Rate limits and AI caps are one shared bucket per day, gym or whole product with no per-caller limit, and some endpoints answer anyone. | Cannot tell | S2 (serious) | to fix | Shared | A-03 |
| 220 | The data agreement promises every look at a gym's records is recorded and shown, but direct database reads, master-key reads and reads past a cap... | Cannot tell | S2 (serious) | to fix | Shared | A-19 |
| 221 | Jobs and lists work only on a fixed recent window, so items older than it, including ones missed during an outage, quietly vanish. | Cannot tell | S2 (serious) | to fix | Shared | D-20 |
| 222 | Outage and key notes are posted in a public place. | Cannot tell | S3 (smaller) | to fix | Shared | C-82 |
| 223 | Database links and filters have no index and the database check never asks for index advice, so reads scan whole tables. | Cannot tell | S3 (smaller) | to fix | Shared | D-37 |
| 224 | Nightly jobs, keys, outside services and devices can stop working with only a hidden log line. | Cannot tell | S3 (smaller) | to fix | Shared | C-24 |
| 225 | Sends are marked done when they are handed over, not when they really succeed, so failures are never retried and screens say 'sent' too early. | Cannot tell | S3 (smaller) | to fix | Shared | D-43 |
| 226 | How many AI credits a task costs and when they come back is decided by the app or web caller, not by the server's ledger. | Cannot tell | S3 (smaller) | to fix | Shared | A-41 |
| 227 | AI spend is counted in some places and not others, so the monthly cost is wrong. | Cannot tell | S3 (smaller) | to fix | Shared | D-60 |
| 228 | HQ writes the Log line before the change is checked and saved. | Cannot tell | S3 (smaller) | to fix | Shared | C-75 |

### Website and store listing

**Website and store listing** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 229 | Hiding names and numbers before sending to the AI is done separately in each call. | Weekly (import) | S2 (serious) | to fix | Shared | A-21 |
| 230 | Website, store listing and join-page claims about product behaviour are written by hand and not re-checked when a feature changes or is retired. | Weekly (backup) | S2 (serious) | in progress R-631 (in progress) | Shared | A-12 |
| 231 | A free plan still offers online pay of zero rupees. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-82 |
| 232 | The owner site offers in-person setup with no area limit. | Weekly (offers) | S3 (smaller) | to fix | Shared | C-78 |
| 233 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | Cannot tell | S2 (serious) | to fix | Check | A-16 |
| 234 | AI credit rules are typed by hand into the website, help, HQ and credits sheet instead of read from one price table. | Cannot tell | S2 (serious) | to fix | Shared | A-14 |
| 235 | Raw request text is logged on parse errors, so personal data can land in the server log. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-92 |

## 2. Rare problems (an odd setting or moment) (61)

### Phone app

**Active workout** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 236 | Active workout: KG and REPS boxes go thin after the phone turns | Rare (landscape) | your find, broken today | in progress R-690 (in progress) | Check | F284 |
| 245 | Workout screen: the running total wraps instead of ending in '...', the 'WORKOUT DURATION' caption steps aside once... | Rare (narrow window) | a change card already open | in progress R-705 (in progress) | Check | R-705 |
| 246 | Every number box keeps each key a member types slowly: weight and reps in a live workout, a machine's speed, incline... | Rare (slow) | a change card already open | in progress R-709 (in progress) | Shared | R-709 |
| 251 | Number boxes set their own limits, so some silently drop a too-big number and others accept impossible values. | Rare (too-big) | S3 (smaller) | to fix | Shared | C-50 |

**Gym tab and shop** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 237 | Shop: "Place order" can spin for good, or order twice | Rare (order twice) | your find, broken today | to fix | Shared | F294 |

**Across the app** (18)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 238 | When a read fails, the code falls back to a default (empty, zero, none, all clear, paid, not demo) that looks like a true answer. | Rare (fails) | S2 (serious) | in progress R-634 (in progress) | Check | D-04 |
| 239 | Failures are caught and either shown as 'try again' or kept only on the device, with no shared reporter that writes a log line and sends it to... | Rare (Failures) | S2 (serious) | in progress R-634 (in progress) | Check | D-03 |
| 240 | An action fails and the user is shown nothing, or is told it worked, because the failure path has no message. | Rare (fails) | S2 (serious) | in progress R-634 (in progress) | Shared | D-08 |
| 241 | A failed read or call is drawn as an ordinary state (empty, not found, offline, switched off, nothing to do). | Rare (failed) | S2 (serious) | in progress R-634 (in progress) | Shared | C-02 |
| 242 | Browser and phone stores have no size budget or early warning, so a full device silently drops data. | Rare (size budget) | S2 (serious) | to fix | Shared | D-14 |
| 244 | When the app cannot read or save, it first tries again quietly; a member sees a calm message only if that fails too... | Rare (cannot read) | a change card already open | in progress R-691 (in progress) | Shared | R-691 |
| 248 | A save or action that fails is caught and dropped with no word to the person. | Rare (fails) | S3 (smaller) | in progress R-634 (in progress) | Shared | C-28 |
| 249 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | Rare (presses them twice) | S3 (smaller) | to fix | Check | B-27 |
| 250 | Error, refusal and hint words live as strings no test reads, so the exact words members and staff see are never checked. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-14 |
| 252 | Screens pick their error words from one catch-all guess instead of the real kind of failure. | Rare (full store) | S3 (smaller) | to fix | Shared | D-30 |
| 253 | Failures the apps catch themselves (saves, imports, sign-in, native alerts, watch crashes) are shown calmly but never reach MettleUp. | Rare (Failures) | S3 (smaller) | in progress R-634 (in progress) | Redo | C-25 |
| 254 | Outside calls are made with no time limit, so a stalled line leaves screens waiting for ever. | Rare (time limit) | S3 (smaller) | to fix | Shared | D-64 |
| 255 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | Rare (no year) | S3 (smaller) | to fix | Check | A-36 |
| 256 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | Rare (read out) | S3 (smaller) | to fix | Check | C-31 |
| 261 | Phone, watch, older phones and the server talk without telling each other their versions. | Rare (older phones) | S3 (smaller) | to fix | Check | C-46 |
| 262 | Deletes and repairs that touch several tables run as separate steps, so a close mid-way leaves data half gone. | Rare (mid-way) | S3 (smaller) | to fix | Shared | C-67 |
| 263 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | Rare (big font) | S3 (smaller) | to fix | Check | D-48 |
| 267 | One-time repairs and import markers depend on reads that can fail and leave no trace, so repairs rerun, fail silently or delay start-up. (small) | Rare (fail) | S4 (smallest) | to fix | Shared | D-87 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 243 | Consent, opt-outs and age are not recorded. | Rare (minors) | S2 (serious) | in progress R-630 (in progress) | Check | A-20 |

**Notifications and pop-ups** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 247 | What's new dates are stored without a year, so new-feature dots come back a year later. | Rare (without a year) | S3 (smaller) | in progress R-703 (in progress) | Shared | B-41 |
| 258 | Each alert sets its own sound, vibration, channel importance and watch buzz. | Rare (OEM) | S3 (smaller) | to fix | Check | C-27 |
| 259 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | Rare (screen reader) | S3 (smaller) | to fix | Check | C-58 |

**Profile, history and progress** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 257 | Charts, calendars, picked swatches, best sets and chat senders carry meaning only by colour, bar height, hover or touch, with no words or shape. | Rare (by colour) | S3 (smaller) | to fix | Shared | C-38 |
| 264 | Save my history writes typed names into spreadsheet cells as-is, so a name starting with = runs as a formula. (small) | Rare (formula) | S4 (smallest) | to fix | Shared | A-72 |
| 265 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. (small) | Rare (screen readers) | S4 (smallest) | to fix | Check | C-95 |

**Settings, backup and erase** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 260 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | Rare (Do Not Disturb) | S3 (smaller) | to fix | Check | D-51 |

**Plus and the coach** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 266 | The coach mic works only while held, which a screen reader cannot do. (small) | Rare (screen reader) | S4 (smallest) | to fix | Check | C-99 |

### Watch app

**Watch workout** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 268 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Rare (bigger text) | S3 (smaller) | to fix | Redo | C-47 |
| 269 | The watch keeps the last heart rate when the sensor says off-wrist. | Rare (off-wrist) | S3 (smaller) | to fix | Redo | C-80 |
| 270 | Start-up recovery ignores a rest that ended seconds before. (small) | Rare (seconds before) | S4 (smallest) | to fix | Redo | C-100 |

### Admin app and HQ

**Admin app** (13)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 271 | Public or anonymous paths have no per-caller or total cap, or their cap switches off quietly when its store fails. | Rare (fails) | S2 (serious) | to fix | Shared | D-22 |
| 274 | Writes carry no once-only request id and taps are not guarded. | Rare (lost answer) | S2 (serious) | to fix | Shared | D-09 |
| 275 | Sideways-scrolling rows hide items off the edge with no scroll bar, arrow or wrap. | Rare (Sideways) | S3 (smaller) | to fix | Shared | C-65 |
| 276 | Saves have no request id, version check or single-step write, so double taps, dropped connections and two desks at once save twice or undo each other. | Rare (double taps) | S3 (smaller) | to fix | Shared | A-34 |
| 278 | Form checks and refusal words on phone, panel and web forms are scattered per screen, so tests type only good values. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-10 |
| 281 | Pages ship as one big download with blocking fonts and late pictures, and nothing checks page speed on a phone. | Rare (fonts) | S3 (smaller) | to fix | Shared | D-45 |
| 282 | Hinglish covers only the screens whose words were wrapped in the language lookup, and nothing fails when a new line is left unwrapped or a... | Rare (Hinglish) | S3 (smaller) | to fix | Shared | C-19 |
| 283 | Dates and times use whatever clock is to hand (device clock, UTC, a 05:30 reset), because there is no shared India-day and server-time helper. | Rare (clock) | S3 (smaller) | to fix | Shared | C-42 |
| 284 | Date maths assumes an easy calendar: month-end starts lose days, festival lists end silently, and kept answers use the save day. | Rare (month-end) | S3 (smaller) | to fix | Shared | A-57 |
| 285 | Each input box parses numbers, phones and text itself, so Hindi digits, 'Rs.', decimal points, +91 and spaces are handled differently or wrongly. | Rare (Hindi digits) | S3 (smaller) | to fix | Shared | D-34 |
| 286 | Icon buttons, card buttons, boxes and rows get no spoken name, or one that differs from what is shown. | Rare (spoken name) | S3 (smaller) | to fix | Shared | C-20 |
| 287 | Custom boxes and buttons wipe or recolour the keyboard focus ring instead of using one shared focus style. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-45 |
| 291 | The India-day and date rules are written out by hand in many places, some on the device or world clock. (small) | Rare (clock) | S4 (smallest) | to fix | Shared | D-83 |

**Admin: money and dues** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 272 | Whether a payment link or fee ask is open, paid online, expired, cancelled or failed is not one record every screen reads. | Rare (failed) | S2 (serious) | to fix | Shared | A-09 |
| 273 | Cash taken on a desk without internet that the server later refuses (or never receives) has no proper state. | Rare (without internet) | S2 (serious) | to fix | Shared | A-18 |
| 279 | An offline or not-yet-confirmed receipt is handled differently on each payment screen, so one shows no receipt number and another lets it be sent. | Rare (offline) | S3 (smaller) | to fix | Shared | C-72 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 277 | The desk's offline queue does not handle final refusals, cancels with no answer, or weak lines, and buttons are not greyed offline. | Rare (offline) | S3 (smaller) | to fix | Shared | D-56 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 280 | There is no rule that every gym-scoped call gets a test proving another gym or member is refused, and the read-everything test checks empty tables. | Rare (refused) | S3 (smaller) | to fix | Shared | A-30 |

**HQ dashboard** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 288 | Sheets, panels and page changes do not move or hold keyboard focus, because each opens and closes itself without a shared focus-trap helper. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-41 |
| 289 | Colour tokens are picked without a contrast check, so some words and badges are too faint in light or dark look. | Rare (contrast) | S3 (smaller) | to fix | Shared | C-48 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 290 | A spoken request that fails still uses up speaking time. (small) | Rare (fails) | S4 (smallest) | to fix | Shared | D-89 |

### Server

**Server** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 292 | Automatic jobs, senders and outside services have no heartbeat the outage alarm checks, and some health checks answer 'fine' when they cannot read. | Rare (cannot read) | S2 (serious) | to fix | Shared | D-06 |
| 293 | Server data grows with no per-gym size budget and no scheduled cleanup, so one gym or old data can fill the free database or store. | Rare (size budget) | S2 (serious) | to fix | Shared | D-12 |
| 294 | Server functions' refusals and edge cases are never listed, so database tests cover only the accepted case. | Rare (refusals) | S3 (smaller) | to fix | Shared | B-17 |
| 295 | The app's update check and update notes read GitHub, not the store the member installed from. | Rare (stalled) | S3 (smaller) | to fix | Shared | D-76 |
| 296 | The alerts key request to HQ has no time limit, so a slow HQ hangs it. (small) | Rare (time limit) | S4 (smallest) | to fix | Shared | B-42 |

## 3. Behind the scenes (no member sees it directly) (54)

### Phone app

**Across the app** (15)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 297 | Privacy promises are written in words but no shared test watches what actually leaves or shows. | Behind the scenes (test) | S2 (serious) | in progress R-631 (in progress) | Shared | B-03 |
| 299 | Some tests pass while the feature is broken. | Behind the scenes (tests) | S2 (serious) | to fix | Redo | B-04 |
| 300 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | Behind the scenes (before release) | S3 (smaller) | to fix | Redo | A-44 |
| 302 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | Behind the scenes (Tests) | S3 (smaller) | to fix | Shared | B-16 |
| 304 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | Behind the scenes (register of) | S3 (smaller) | to fix | Check | A-31 |
| 309 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | Behind the scenes (launch checklist) | S3 (smaller) | to fix | Check | A-39 |
| 310 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Check | B-11 |
| 313 | Pages read their data once and no test changes the data while they are open, so stale numbers after an add, delete or payment go unnoticed. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-20 |
| 314 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | Behind the scenes (test) | S3 (smaller) | to fix | Check | D-28 |
| 315 | There is no dead-code check, so unused and switched-off code, some kept alive only by its own tests, piles up. | Behind the scenes (dead-code) | S3 (smaller) | to fix | Shared | D-27 |
| 317 | Small rules and helpers are copied by hand into several files and have drifted apart. | Behind the scenes (copied by hand into several files) | S3 (smaller) | to fix | Check | D-36 |
| 318 | The list of live features and the 'not live' notes are kept by hand. | Behind the scenes (live features) | S3 (smaller) | to fix | Shared | C-29 |
| 319 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | Behind the scenes (tested) | S3 (smaller) | to fix | Check | B-09 |
| 320 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Check | D-47 |
| 321 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. (small) | Behind the scenes (Tests) | S4 (smallest) | to fix | Check | D-84 |

**Settings, backup and erase** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 298 | Backup and bring-back are tested as separate words and steps, never as one round trip. | Behind the scenes (tested) | S2 (serious) | in progress R-632 (in progress) | Check | B-07 |
| 305 | Settings are read once at start and no test flips them on and off (or while a screen is open) and checks the effect. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-28 |
| 311 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | Behind the scenes (Nothing checks) | S3 (smaller) | to fix | Check | A-38 |
| 316 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | Behind the scenes (Backlog) | S3 (smaller) | to fix | Check | A-27 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 301 | Gym-scoped data on the phone (logo, look, kept plan, hours, sync, what is sent) has no single owner, and no test moves a member from gym A to gym B. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-33 |
| 312 | Things decided or called worth building (teen accounts, QR location check, class booking) sit in the backlog with no owner, date or parked decision. | Behind the scenes (backlog) | S3 (smaller) | to fix | Shared | A-55 |

**Notifications and pop-ups** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 303 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | Behind the scenes (test) | S3 (smaller) | to fix | Redo | B-23 |
| 306 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | Behind the scenes (Crash reporting) | S3 (smaller) | to fix | Redo | D-67 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 307 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | Behind the scenes (test) | S3 (smaller) | to fix | Check | B-25 |
| 308 | MettleUp Plus is built but its launch rules were never decided and written down. | Behind the scenes (never decided) | S3 (smaller) | to fix | Check | A-40 |

### Watch app

**Watch workout** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 322 | Watch lock cloud test (test only, no app change): a phone on Basic starts a workout and the watch keeps it; the... | Behind the scenes (test) | a change card already open | in progress R-724 (in progress) | Redo | R-724 |

**Watch and phone link** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 323 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Behind the scenes (tests) | S3 (smaller) | to fix | Redo | B-22 |

### Admin app and HQ

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 324 | The admin panel and HQ have logic tests but no rule that every page, sheet, card and button is opened and pressed in a browser test. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-01 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 325 | Screen and server tests sign in as the owner only; there is no shared way to replay them as front desk, trainer, staff, demo or a member who left. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-02 |

**Admin app** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 326 | The sales demo's pretend server is never exercised by pressing buttons, so its acted-out actions, refusals, badges and reset are unchecked. | Behind the scenes (sales demo) | S3 (smaller) | to fix | Shared | B-34 |
| 327 | Nothing simulates the app being closed, restarted, updated, reloaded or restored part-way, so recovery paths are never run. | Behind the scenes (Nothing simulates) | S3 (smaller) | to fix | Shared | B-19 |
| 329 | Rules trim, cut or leave out what a person typed or chose without saying so, and tests lock that silence in. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-35 |
| 330 | The written journeys and the tests are kept separately and nothing ties a test's expectation to an agreed rule. | Behind the scenes (written journeys) | S3 (smaller) | to fix | Shared | B-12 |
| 332 | No product usage events are recorded anywhere central. | Behind the scenes (usage events) | S3 (smaller) | to fix | Shared | D-35 |
| 333 | Help articles quote buttons and questions by hand and nothing checks them against the screens. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Shared | A-52 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 328 | Test gyms have one branch, so anything that changes with two or more branches (tiles, imports, timings, PINs, visitors) is never tried. | Behind the scenes (Test) | S3 (smaller) | to fix | Shared | B-24 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 331 | Panel tests use a fake server that always answers, so failed saves, no internet, empty lists, loading and not-online states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-13 |

### Server

**Server** (17)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 334 | Tests run at one fixed moment, so expiry windows, day limits, midnight in India, keep times and 'after N days' rules are never exercised. | Behind the scenes (Tests) | S2 (serious) | to fix | Shared | B-05 |
| 335 | Server change files say by hand whether they are live, and nobody updates them after they are applied. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | A-56 |
| 336 | Database change files are not safe to run again and the live state is not checked against them, so re-running an old step undoes later ones. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | C-52 |
| 337 | Cloud run setup is copied by hand into each run, so fixes and versions drift. | Behind the scenes (Cloud run) | S3 (smaller) | to fix | Shared | D-72 |
| 338 | Alerts, bell lines, pop-ups and phone notifications are built in many places with no shared test of who gets them, what they say, where they open... | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-15 |
| 339 | Server functions and HQ routes are added without a rule that each has a database or route test. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-18 |
| 340 | Nightly clean-ups, scheduled runs and automatic starts are tested, if at all, on one row and only when every step works. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-31 |
| 341 | The public gym-server addresses and relay pass-through are tested only for their main page, not headers, unknown addresses or upgrades. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-32 |
| 342 | Tests start from an empty database and a single fresh path, never from last version's data, re-runs, passing time or every payment company. | Behind the scenes (Tests) | S3 (smaller) | to fix | Shared | A-53 |
| 343 | Cloud build runs pull outside code by moving versions, paste typed inputs into commands, have unlimited access passes and print account details to... | Behind the scenes (Cloud build) | S3 (smaller) | to fix | Shared | A-51 |
| 344 | The release and CI workflows' safety stops are written as workflow text with no self-test run on every push. | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | B-21 |
| 345 | CI checks can show green while testing nothing (skipped, warn-only, re-run, never triggered). | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | D-49 |
| 346 | The release checks prove only one path (last release, stock emulator, GitHub copy, phone without watch, one deploy order). | Behind the scenes (release checks) | S3 (smaller) | to fix | Shared | C-34 |
| 347 | Daily and hourly caps (questions, orders, messages, codes, crash reports, help) are each counted their own way and no test fills a cap to its edge. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-26 |
| 348 | Privileged actions write log rows but tests never read them back, and one action writes none. | Behind the scenes (log rows) | S3 (smaller) | to fix | Shared | B-29 |
| 349 | The feature map and set-up notes are hand-kept, not read from live state, so they say things are off or waiting that are live. | Behind the scenes (feature map) | S3 (smaller) | to fix | Shared | D-33 |
| 350 | The service rests on one person's accounts, domains and single-copy keys with no written way back, so losing one account or key breaks the service. | Behind the scenes (one person's accounts) | S3 (smaller) | to fix | Shared | C-18 |

## 4. Your features and ideas (not problems) (18)

### Phone app

**Routines and plans** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 351 | Guided tours for new users | Weekly (routine) | feature | to fix | Shared | F260, O-19 |

**Notifications and pop-ups** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 352 | Automatic payment reminders | Weekly (payment) | feature | to fix | Redo | F271, O-26 |

**Profile, history and progress** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 353 | Member photo required, face check only warns | Weekly (photo) | feature | to fix | Check | F272, O-38 |
| 359 | Member profile shows if the member uses the app | Rare (stalled) | feature | to fix | Check | F268, O-23 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 354 | Start with Google only and hide the Gym tab for people without a gym | Weekly (Gym tab) | idea | to fix | Check | F263, O-37 |
| 358 | A person who is a member of more than one gym | Rare (more than one gym) | feature | to fix | Shared | F264, O-18 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 355 | One QR code on the door for check-in and install | Setup (QR) | feature | to fix | Redo | F273, O-39 |

**Across the app** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 356 | Shared links carry only the app link | Cannot tell | feature | to fix | Shared | F275, O-28 |
| 357 | Link with calorie apps like Lose It | Cannot tell | idea | to fix | Shared | F278, O-33 |

### Admin app and HQ

**Admin: money and dues** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 360 | A count badge on the Dues tab | Every workout (Dues) | feature | in progress R-692 (in progress) | Shared | F267, O-22 |

**Admin: members and gym** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 361 | Pause (vacation mode) controlled by the gym owner | Weekly (offers) | feature | to fix | Shared | F265, O-20 |
| 362 | Member search in the admin panel | Weekly (search) | feature | to fix | Shared | F266, O-21 |
| 363 | The gym sees a member's workouts only with their OK | Weekly (history) | feature | to fix | Shared | F269, O-24 |

**Admin app** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 364 | Admin panel refreshes every three seconds | Weekly (refreshes) | feature | to fix | Shared | F270, O-25 |

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 365 | HQ is told of feedback and enquiries, with automatic replies | Cannot tell | feature | to fix | Shared | F274, O-27 |

### Server

**Server** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 366 | Research TLA+ for finding logic bugs | Weekly (search) | idea | to fix | Shared | F279, O-35 |

### Website and store listing

**Website and store listing** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 367 | A watch picture on the Play listing | Cannot tell | feature | to fix | Shared | F276, O-29 |
| 368 | A 20 to 30 second promo video | Cannot tell | feature | to fix | Shared | F277, O-30 |

## Closed (14)

- A-02: closed by card R-653
- C-01: closed by card R-653
- C-54: closed by card R-728
- D-01: closed by card R-667
- D-77: closed by card R-728
- D-79: closed by card R-728
- D-80: closed by card R-728
- F251: closed by card R-707
- F252: closed by card R-707
- F253: closed by card R-707
- F255: closed by card R-707
- O-07: his list says: Built; its row is redesigned in O-36
- O-13: his list says: Done (phone sign-in, 0.80.0, in Google review)
- O-34: his list says: Not MettleUp

## Not placed (1)

- R-755 Project Tracker gets a 6th tab, Review approval: every Fix Approvals item, a comment box and an Approve button that marks it ready for release: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
