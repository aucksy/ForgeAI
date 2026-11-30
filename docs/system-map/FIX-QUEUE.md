# Fix queue

Made 2026-11-30 by a script (scripts/audit/fix_queue.py, R-668); never edit by hand, run the script again. Claude takes the top item that is not Doing whenever a helper is free.

The order: 1 the most dangerous audit problems (S1); 2 your finds that are broken today (your backlog rows marked [Fix]: things that broke again first, then money, then lost data); 3 your other finds, screen by screen (active workout first, then watch, finish, sign-in, start, gym tab, profile); 4 the serious audit problems (S2); 5 other work already in progress, your features, your ideas, then the smaller audit problems (S3, then S4). The audit problems keep the order of the audit's fix plan. Your other planned features stay in your backlog, not here.

"Waits for your yes" means the fix changes what a person sees, reads or does (or the text cannot tell), so you see it before it is built. A row is closed when a finished change card covers all of it; a card that covers only part of an audit problem is shown, and the rest stays open.

Open items: 366 (249 wait for your yes). Closed: 6. Not placed in the order: 0.

| Tier | Items | Waits for your yes | Doing |
|---|---|---|---|
| 1 Most dangerous audit problems (S1) | 2 | 1 | 2 |
| 2 Your finds, broken today | 24 | 24 | 11 |
| 3 Your other finds, screen by screen | 15 | 15 | 5 |
| 4 Serious audit problems (S2) | 70 | 43 | 19 |
| 5 Other work, features, ideas, then smaller audit problems | 255 | 166 | 14 |

## 1. Most dangerous audit problems (S1) (2)

| # | What | Sources | Card | Status | Waits for your yes | Where |
|---|---|---|---|---|---|---|
| 1 | New data flows, outside companies and stored items ship without anyone updating the privacy notice or terms. | A-01 | R-631 (in progress) | Doing | Yes | Member app |
| 2 | The under-18 stop only blocks new saving; it does not remove what is already stored or update the status line. | D-02 | R-630 (in progress) | Doing | No | Member app |

## 2. Your finds, broken today (24)

| # | What | Sources | Card | Status | Waits for your yes | Where |
|---|---|---|---|---|---|---|
| 3 | Next-set suggestion repeats last time instead of adding one (again) | F227 | R-698 (waits for your answers) | Waiting | Yes | Active workout |
| 4 | Admin app: the history cards under notifications cannot be tapped any more | F232 | R-687 (in progress) | Doing | Yes | Admin app |
| 5 | Member app: a paid shop order shows only "Collected", never "Paid" | F234 | R-669 (in progress) | Doing | Yes | Gym tab |
| 6 | Weight-lifted totals missing for empty workouts or custom exercises | F225 | R-688 (in progress) | Doing | Yes | Active workout |
| 7 | Watch: no effort (RPE) question on warm-up sets, and the effort you pick must reach the phone | F226 | R-689 (in progress) | Doing | Yes | Watch workout |
| 8 | Watch: warm-up sets sync reliably with the phone | F245, O-01 | R-666 (waits for your answers), R-689 (in progress) | Doing | Yes | Watch workout |
| 9 | The rest time button must look like a button | F223 | - | To do | Yes | Active workout |
| 10 | Suggestion 'i' marks only where they explain something | F251, O-08 | - | To do | Yes | Active workout |
| 11 | Shorter text behind the 'i' | F252, O-09 | - | To do | Yes | Active workout |
| 12 | The 'i' button shows when it is open | F253, O-10 | - | To do | Yes | Active workout |
| 13 | No repeated lines in completed set cards | F255, O-12 | - | To do | Yes | Active workout |
| 14 | Active workout: dragging an exercise does not scroll the list | F283 | - | To do | Yes | Active workout |
| 15 | Active workout: KG and REPS boxes go thin after the phone turns | F284 | R-690 (in progress) | Doing | Yes | Active workout |
| 16 | A new exercise in a routine starts blank, though you did it in another workout | F285 | - | To do | Yes | Active workout |
| 17 | Exercise suggestion box: say it once, only when needed | F286 | - | To do | Yes | Active workout |
| 18 | Exercises from a gym plan or an imported routine get past the 7-exercise limit | F293 | - | To do | Yes | Active workout |
| 19 | Heart rate keeps recording when the watch screen dims | F224 | - | To do | Yes | Watch workout |
| 20 | Watch: heart rate keeps being read while the screen is dim | F243, O-40 | R-636 (in progress) | Doing | Yes | Watch workout |
| 21 | Watch: the workout screen never leaves by itself | F244, O-05, O-40 | R-636 (in progress), R-666 (waits for your answers) | Doing | Yes | Watch workout |
| 22 | Watch: the tick works for warm-up sets typed by hand | F246, O-02 | R-674 (in progress), R-689 (in progress) | Doing | Yes | Watch workout |
| 23 | Finish screen: one clear line after a weak day, with your sleep when known | F287 | - | To do | Yes | Finish screen |
| 24 | After WhatsApp, the screen says "checking", not "send the message" | F292 | R-658 (in progress) | Doing | Yes | Sign-in |
| 25 | A new member does not get a pile of old gym messages | F291 | R-657 (in progress) | Doing | Yes | Gym tab |
| 26 | Shop: "Place order" can spin for good, or order twice | F294 | - | To do | Yes | Other |

## 3. Your other finds, screen by screen (15)

| # | What | Sources | Card | Status | Waits for your yes | Where |
|---|---|---|---|---|---|---|
| 27 | Active workout: a cleaner second row under the exercise name | F250, O-36 | R-637 (in progress) | Doing | Yes | Active workout |
| 28 | Workout screen target box follow-ups from the R-660 picture review (approval item 7: b, f, g, a, h, c) plus item 6... | R-673 | R-673 (in progress) | Doing | Yes | Active workout |
| 29 | Replace an exercise and keep its past numbers | F249, O-06 | - | To do | Yes | Active workout |
| 30 | Better rep suggestions for isolation exercises | F254, O-11 | - | To do | Yes | Active workout |
| 31 | The 'Add my watch's screen log' switch is gone from Help and feedback and the Feedback button; the watch stops... | R-695 | R-695 (in progress) | Doing | Yes | Watch workout |
| 32 | Watch: steps on the left, heart rate on the right | F247, O-03 | - | To do | Yes | Watch workout |
| 33 | Watch: ask for the drop set right after the main set's effort | F248, O-04 | - | To do | Yes | Watch workout |
| 34 | Workout complete screen: the link reads 'See each exercise', not 'See each exercise (4)' after a sheet that said '3... | R-699 | R-699 (in progress) | Doing | Yes | Finish screen |
| 35 | Erase never shows the app's own trouble; two plain choices (Start over on this phone / Delete my account); a sign-in... | R-680 | R-680 (in progress) | Doing | Yes | Sign-in |
| 36 | Sign-in words: 'Verify with WhatsApp' and 'verified' | F256, O-15 | R-696 (waits for your answers) | Waiting | Yes | Sign-in |
| 37 | Say why we ask a first name when there is no gym | F257, O-16 | R-696 (waits for your answers) | Waiting | Yes | Sign-in |
| 38 | First and last name, two fields, both needed | F258, O-17 | R-696 (waits for your answers) | Waiting | Yes | Sign-in |
| 39 | Link a person to their gym by updated email too | F259, O-14 | - | To do | Yes | Sign-in |
| 40 | Splash screen blends with the gym logo | F261, O-31 | R-697 (waits for your answers) | Waiting | Yes | Start screen |
| 41 | MettleUp logo and gym logo together at launch | F262, O-32 | R-697 (waits for your answers) | Waiting | Yes | Start screen |

## 4. Serious audit problems (S2) (70)

| # | What | Sources | Card | Status | Waits for your yes | Where |
|---|---|---|---|---|---|---|
| 42 | Privacy promises are written in words but no shared test watches what actually leaves or shows. | B-03 | R-631 (in progress) | Doing | Yes | Member app |
| 43 | Privacy sentences on screens and websites are typed once by hand and not worked out from the real sharing switches and stored copies. | A-07 | R-631 (in progress) | Doing | Yes | Member app |
| 44 | The privacy notice and on-screen data promises are typed by hand instead of being built from the list of what is actually sent, stored or shared. | C-07 | R-631 (in progress) | Doing | No | Member app |
| 45 | Privacy and legal words were written without checking where data really goes (backups, uploads, payment store), so they promise more than is true. | D-21 | R-631 (in progress) | Doing | Yes | Member app |
| 46 | There is no single list of every place a person's or gym's data lives, so erase, sign-out, leave and delete are never checked to clear all of them. | B-06 | R-632 (in progress) | Doing | Yes | Member app |
| 47 | Backup and bring-back are tested as separate words and steps, never as one round trip. | B-07 | R-632 (in progress) | Doing | Yes | Member app |
| 48 | Backups, exports and cloud copies each list by hand which kinds of data they include, so new tables, files, columns and photos are left out. | C-09 | R-632 (in progress) | Doing | Yes | Member app |
| 49 | Restore, replace and undo on the phone act only on the phone's workouts, unaware of the background cloud copy and of other record types. | A-17 | R-632 (in progress) | Doing | Yes | Member app |
| 50 | The photo backup switch was moved out of reach, so members cannot turn it off. | A-26 | R-632 (in progress) | Doing | Yes | Member app |
| 51 | People are matched by names, first words or per-sign-in accounts instead of one stable key, so the same person becomes two records or loses data. | D-17 | - | To do | Yes | Member app |
| 52 | When a read fails, the code falls back to a default (empty, zero, none, all clear, paid, not demo) that looks like a true answer. | D-04 | R-634 (in progress) | Doing | Yes | Member app |
| 53 | Some tests pass while the feature is broken. | B-04 | - | To do | Yes | Member app |
| 54 | Whether a member owns MettleUp Plus, its plan type, free month and staff unlock live only on the phone, with no server record checked with Google Play. | A-06 | R-633 (in progress) | Doing | Yes | Member app |
| 55 | The same number (counts, records, kg, weeks, money) is worked out by separate rules in different places, so screens disagree. | D-05 | - | To do | No | Member app |
| 56 | Failures are caught and either shown as 'try again' or kept only on the device, with no shared reporter that writes a log line and sends it to... | D-03 | R-634 (in progress) | Doing | Yes | Member app |
| 57 | An action fails and the user is shown nothing, or is told it worked, because the failure path has no message. | D-08 | R-634 (in progress) | Doing | Yes | Member app |
| 58 | A failed read or call is drawn as an ordinary state (empty, not found, offline, switched off, nothing to do). | C-02 | R-634 (in progress) | Doing | Yes | Member app |
| 59 | The gym's MettleUp plan state (waiting payment, plan switch, end reminder, open pay links) is decided in several places tied to online checkout. | C-12 | - | To do | Yes | Server |
| 60 | Screens poll on fixed short timers with no back-off or stop, and static files go through the worker, using up the shared free request limit. | D-11 | - | To do | Yes | Member app |
| 61 | Browser and phone stores have no size budget or early warning, so a full device silently drops data. | D-14 | - | To do | No | Member app |
| 62 | Consent, opt-outs and age are not recorded. | A-20 | R-630 (in progress) | Doing | No | Member app |
| 63 | New rules apply only to new records, with no backfill for existing members or data. | D-16 | - | To do | Yes | Server |
| 64 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | A-16 | - | To do | Yes | Website |
| 65 | Reminders and cards act on an old copy on the phone with no freshness check. | D-24 | - | To do | Yes | Member app |
| 66 | Tests run at one fixed moment, so expiry windows, day limits, midnight in India, keep times and 'after N days' rules are never exercised. | B-05 | - | To do | No | Server |
| 67 | Hiding names and numbers before sending to the AI is done separately in each call. | A-21 | - | To do | Yes | Website |
| 68 | Website, store listing and join-page claims about product behaviour are written by hand and not re-checked when a feature changes or is retired. | A-12 | R-631 (in progress) | Doing | Yes | Website |
| 69 | Personal data is put into outgoing AI requests, download files or browser storage with no shared filter that strips it. | B-08 | - | To do | No | Admin app |
| 70 | The admin panel and HQ have logic tests but no rule that every page, sheet, card and button is opened and pressed in a browser test. | B-01 | - | To do | Yes | Admin app |
| 71 | Personal training packs are stored as membership plans and not linked to trainers, so plan readers count them and trainers never hear of them. | D-18 | - | To do | No | Admin app |
| 72 | Disconnecting the shop does not close it on the server. | C-14 | - | To do | No | Admin app |
| 73 | Import reads a plan's length from the first number in its name. | C-15 | - | To do | Yes | Admin app |
| 74 | Keep-for limits promised in the notice are left to chance: some deletes only run when someone opens a screen and many tables have no clean-up at all. | A-08 | - | To do | Yes | Server |
| 75 | Deleting a gym, a member leaving and Erase each list by hand what to remove. | C-04 | R-632 (in progress) | Doing | Yes | Server |
| 76 | Screen and server tests sign in as the owner only; there is no shared way to replay them as front desk, trainer, staff, demo or a member who left. | B-02 | - | To do | No | Admin app |
| 77 | Rate limits and AI caps are one shared bucket per day, gym or whole product with no per-caller limit, and some endpoints answer anyone. | A-03 | - | To do | No | Server |
| 78 | One fixed message is used for several real situations (saved vs handed over, PIN vs code, preview vs saved, which folder). | C-06 | - | To do | Yes | Admin app |
| 79 | The data agreement promises every look at a gym's records is recorded and shown, but direct database reads, master-key reads and reads past a cap... | A-19 | - | To do | Yes | Server |
| 80 | Emergency access to a gym's records was built without matching the owner-facing promise or telling the owner. | C-13 | - | To do | Yes | Server |
| 81 | Help questions, team replies, alert sign-ups, quick buttons and the shop key are kept per browser or phone instead of per gym and person. | C-08 | - | To do | Yes | Admin app |
| 82 | Automatic jobs, senders and outside services have no heartbeat the outage alarm checks, and some health checks answer 'fine' when they cannot read. | D-06 | - | To do | No | Server |
| 83 | Server data grows with no per-gym size budget and no scheduled cleanup, so one gym or old data can fill the free database or store. | D-12 | - | To do | No | Server |
| 84 | Events that need someone to act (a booking change, a payment decision, an unanswered question, a waiting join, a stopped copy) have no alert. | C-10 | - | To do | Yes | Server |
| 85 | Facts are read from free-text names (plan names, friend names, exercise names) instead of fixed ids. | A-22 | - | To do | Yes | Admin app |
| 86 | Jobs and lists work only on a fixed recent window, so items older than it, including ones missed during an outage, quietly vanish. | D-20 | - | To do | No | Server |
| 87 | Public or anonymous paths have no per-caller or total cap, or their cap switches off quietly when its store fails. | D-22 | - | To do | No | Admin app |
| 88 | AI credit rules are typed by hand into the website, help, HQ and credits sheet instead of read from one price table. | A-14 | - | To do | Yes | Website |
| 89 | There is no single list of every table and file that holds a person's or gym's data. | A-05 | R-632 (in progress) | Doing | Yes | Admin app |
| 90 | The nightly backup is not sized for growth, misses some tables and has never been restored for real. | D-19 | - | To do | No | Admin app |
| 91 | Copies of gym data kept on staff browsers and phones have no end date and are not wiped when the person is removed or signs out. | A-23 | R-632 (in progress) | Doing | Yes | Admin app |
| 92 | Excel import does not record what it changed in existing members (prices, filled details, app links, measurements). | A-24 | - | To do | No | Admin app |
| 93 | A gym's plan, trial, branch and paid-until state is changed by many separate HQ and payment actions, each with its own logic. | A-04 | - | To do | No | Admin app |
| 94 | Member and gym status changes (leave, return, lapse, archive, pause, gym leaving) are not one state machine. | A-11 | - | To do | No | Admin app |
| 95 | 'Stopped coming' counting ignores freezes, approved pauses, closed days and a new plan start, and is written by more than one rule. | D-13 | - | To do | No | Admin app |
| 96 | Whether a payment link or fee ask is open, paid online, expired, cancelled or failed is not one record every screen reads. | A-09 | - | To do | Yes | Admin app |
| 97 | The money records have no refunded or reversed state. | A-10 | - | To do | No | Admin app |
| 98 | Whether a payment is test or live is not carried with each payment. | A-13 | - | To do | No | Admin app |
| 99 | Cash taken on a desk without internet that the server later refuses (or never receives) has no proper state. | A-18 | - | To do | No | Admin app |
| 100 | The assistant's add-member card does not recompute the joining fee when the plan changes. | D-25 | - | To do | No | Admin app |
| 101 | The server accepts role-limited actions and values exactly as the admin app sends them. | A-15 | - | To do | No | Admin app |
| 102 | Screens ship before the server part they call exists live, so a missing server piece reads as 'switched off' or a feature that does nothing. | D-23 | - | To do | No | Admin app |
| 103 | Pass visits do not store the pass company at check-in, so history is read from the member's current pass. | C-16 | - | To do | No | Admin app |
| 104 | The same number (active members, ending this week, kg lifted, week goal, batch count) is counted separately on each screen, file and summary. | C-05 | - | To do | Yes | Admin app |
| 105 | There is no single rule for whether a member can get an app pop-up. | D-07 | - | To do | Yes | Admin app |
| 106 | Writes carry no once-only request id and taps are not guarded. | D-09 | - | To do | Yes | Admin app |
| 107 | Pending items (requests, leads, prizes, stuck payments, questions) close only through their own button. | D-10 | - | To do | Yes | Admin app |
| 108 | Reminders and birthday wishes are assumed to reach the member's phone, with no check of Android's limits or whether the phone shows them. | A-25 | - | To do | Yes | Admin app |
| 109 | Each screen writes its own 'contact MettleUp / tell your gym' line, often with no number, link or fallback. | C-03 | - | To do | Yes | Admin app |
| 110 | Work that MettleUp must do by hand arrives through general boxes with no queue, kind or tool in HQ. | C-11 | - | To do | Yes | Admin app |
| 111 | Free-tier and paid limits have no early warning to MettleUp, so the first sign is a failure. | D-15 | - | To do | No | HQ dashboard |

## 5. Other work, features, ideas, then smaller audit problems (255)

| # | What | Sources | Card | Status | Waits for your yes | Where |
|---|---|---|---|---|---|---|
| 112 | Today's news stays gone after a very fast Money and back; admin tests close phones earlier tests left open | R-635 | R-635 (in progress) | Doing | No | Admin app / other work in progress |
| 113 | Admin app Dues list on a phone: the age reads 'due for 70 days', not a bare '70 days' | R-693 | R-693 (in progress) | Doing | Yes | Admin app / other work in progress |
| 114 | When the app cannot read or save, it first tries again quietly; a member sees a calm message only if that fails too... | R-691 | R-691 (in progress) | Doing | Yes | Other / other work in progress |
| 115 | A count badge on the Dues tab | F267, O-22 | R-692 (in progress) | Doing | Yes | Admin app / feature |
| 116 | Guided tours for new users | F260, O-19 | - | To do | Yes | Active workout / feature |
| 117 | Automatic payment reminders | F271, O-26 | - | To do | Yes | Active workout / feature |
| 118 | A watch picture on the Play listing | F276, O-29 | - | To do | Yes | Watch workout / feature |
| 119 | Member photo required, face check only warns | F272, O-38 | - | To do | Yes | Sign-in / feature |
| 120 | A person who is a member of more than one gym | F264, O-18 | - | To do | Yes | Gym tab / feature |
| 121 | Member profile shows if the member uses the app | F268, O-23 | - | To do | Yes | Profile and progress / feature |
| 122 | Pause (vacation mode) controlled by the gym owner | F265, O-20 | - | To do | Yes | Admin app / feature |
| 123 | Member search in the admin panel | F266, O-21 | - | To do | Yes | Admin app / feature |
| 124 | The gym sees a member's workouts only with their OK | F269, O-24 | - | To do | Yes | Admin app / feature |
| 125 | Admin panel refreshes every three seconds | F270, O-25 | - | To do | Yes | Admin app / feature |
| 126 | One QR code on the door for check-in and install | F273, O-39 | - | To do | Yes | Other / feature |
| 127 | HQ is told of feedback and enquiries, with automatic replies | F274, O-27 | - | To do | Yes | Other / feature |
| 128 | Shared links carry only the app link | F275, O-28 | - | To do | Yes | Other / feature |
| 129 | A 20 to 30 second promo video | F277, O-30 | - | To do | Yes | Other / feature |
| 130 | Start with Google only and hide the Gym tab for people without a gym | F263, O-37 | - | To do | Yes | Gym tab / idea |
| 131 | Link with calorie apps like Lose It | F278, O-33 | - | To do | Yes | Other / idea |
| 132 | Research TLA+ for finding logic bugs | F279, O-35 | - | To do | Yes | Other / idea |
| 133 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | A-44 | - | To do | Yes | Member app / smaller audit problem |
| 134 | Fixes are announced in What's new before they are proven on the phone that had the problem. | A-62 | - | To do | No | Member app / smaller audit problem |
| 135 | What's new dates are stored without a year, so new-feature dots come back a year later. | B-41 | - | To do | No | Member app / smaller audit problem |
| 136 | Gym-scoped data on the phone (logo, look, kept plan, hours, sync, what is sent) has no single owner, and no test moves a member from gym A to gym B. | B-33 | - | To do | Yes | Member app / smaller audit problem |
| 137 | The forgotten-workout pause depends on the app being open and on timers that are only opened, so the workout keeps counting. | C-64 | - | To do | Yes | Member app / smaller audit problem |
| 138 | The chart's opening range skips the free-plan check that later range changes run. | C-81 | - | To do | Yes | Member app / smaller audit problem |
| 139 | A member paying the gym by UPI has no way to tell the gym. | C-88 | - | To do | Yes | Member app / smaller audit problem |
| 140 | Plus limits are checked separately in each screen and entry point. | A-47 | R-633 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 141 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | B-16 | - | To do | Yes | Member app / smaller audit problem |
| 142 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | B-23 | - | To do | Yes | Member app / smaller audit problem |
| 143 | Text typed by members, desk staff or outside files is pasted into AI prompts as trusted facts with no fence. | A-37 | - | To do | Yes | Member app / smaller audit problem |
| 144 | A save or action that fails is caught and dropped with no word to the person. | C-28 | R-634 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 145 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | A-31 | - | To do | Yes | Member app / smaller audit problem |
| 146 | Erase, demo load and photo delete on the phone wipe a hand-picked list of stores. | A-35 | R-632 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 147 | Restore, erase and sign-in do not cover every piece of member state, so some choices survive or are lost. | D-70 | R-632 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 148 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | D-38 | - | To do | Yes | Member app / smaller audit problem |
| 149 | Money and weights are rounded in many places with different rules instead of one formatter. | A-32 | - | To do | No | Member app / smaller audit problem |
| 150 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | B-27 | - | To do | Yes | Member app / smaller audit problem |
| 151 | Settings are read once at start and no test flips them on and off (or while a screen is open) and checks the effect. | B-28 | - | To do | No | Member app / smaller audit problem |
| 152 | The weigh-in typo check compares against the weigh-in being replaced. | C-86 | R-701 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 153 | The Strength score can fall with no explanation of why. | D-80 | - | To do | No | Member app / smaller audit problem |
| 154 | Muscles ready today names one workout but shows another's sets. | D-79 | - | To do | No | Member app / smaller audit problem |
| 155 | The body map lights the wrong shoulder heads for side raises. | D-77 | - | To do | No | Member app / smaller audit problem |
| 156 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | D-67 | - | To do | No | Member app / smaller audit problem |
| 157 | Save handlers return early at the free limit without clearing their busy state, so Save keeps spinning. | C-63 | R-702 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 158 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | B-25 | - | To do | No | Member app / smaller audit problem |
| 159 | The hidden AI coach can be switched back on without safety rules, a report button, an app-side delete confirm, a live number check or a... | A-33 | - | To do | Yes | Member app / smaller audit problem |
| 160 | MettleUp Plus is built but its launch rules were never decided and written down. | A-40 | - | To do | Yes | Member app / smaller audit problem |
| 161 | Error, refusal and hint words live as strings no test reads, so the exact words members and staff see are never checked. | B-14 | - | To do | Yes | Member app / smaller audit problem |
| 162 | Number boxes set their own limits, so some silently drop a too-big number and others accept impossible values. | C-50 | - | To do | Yes | Member app / smaller audit problem |
| 163 | Swapping the before and after photos skips the older-first rule, so the newer photo can be called Before. | C-54 | - | To do | Yes | Member app / smaller audit problem |
| 164 | Dragging an exercise in a live workout can drop it in the wrong place. | A-64 | - | To do | Yes | Member app / smaller audit problem |
| 165 | The routine rest picker uses a fixed default instead of the saved one. | C-83 | R-700 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 166 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | A-39 | - | To do | Yes | Member app / smaller audit problem |
| 167 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | C-47 | - | To do | Yes | Watch / smaller audit problem |
| 168 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | B-22 | - | To do | Yes | Watch / smaller audit problem |
| 169 | Outage and key notes are posted in a public place. | C-82 | - | To do | No | Server / smaller audit problem |
| 170 | Screens pick their error words from one catch-all guess instead of the real kind of failure. | D-30 | - | To do | Yes | Member app / smaller audit problem |
| 171 | Failures the apps catch themselves (saves, imports, sign-in, native alerts, watch crashes) are shown calmly but never reach MettleUp. | C-25 | R-634 (in progress) | Doing | Yes | Member app / smaller audit problem |
| 172 | Sign-ins and keys have no expiry and cannot be ended from the server, and the phone session sits in backed-up storage. | A-42 | - | To do | No | Server / smaller audit problem |
| 173 | A gym's join code is the only thing needed to join its member app, yet it is shown on the public page and has no wrong-try limit. | A-61 | - | To do | No | Server / smaller audit problem |
| 174 | The server keeps a history of receipt changes that no screen ever shows the owner. | B-39 | - | To do | No | Server / smaller audit problem |
| 175 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | B-11 | - | To do | No | Member app / smaller audit problem |
| 176 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | A-38 | - | To do | No | Member app / smaller audit problem |
| 177 | Outside calls are made with no time limit, so a stalled line leaves screens waiting for ever. | D-64 | - | To do | No | Member app / smaller audit problem |
| 178 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | D-54 | - | To do | No | Watch / smaller audit problem |
| 179 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | A-58 | - | To do | No | Watch / smaller audit problem |
| 180 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | C-73 | - | To do | No | Watch / smaller audit problem |
| 181 | The watch keeps the last heart rate when the sensor says off-wrist. | C-80 | - | To do | Yes | Watch / smaller audit problem |
| 182 | Automatic and system messages draw from the gym's own daily member-message cap. | D-75 | - | To do | Yes | Server / smaller audit problem |
| 183 | Things decided or called worth building (teen accounts, QR location check, class booking) sit in the backlog with no owner, date or parked decision. | A-55 | - | To do | Yes | Member app / smaller audit problem |
| 184 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | C-59 | - | To do | Yes | Member app / smaller audit problem |
| 185 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | C-68 | - | To do | No | Member app / smaller audit problem |
| 186 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | D-68 | - | To do | No | Member app / smaller audit problem |
| 187 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | A-36 | - | To do | Yes | Member app / smaller audit problem |
| 188 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | C-31 | - | To do | Yes | Member app / smaller audit problem |
| 189 | Charts, calendars, picked swatches, best sets and chat senders carry meaning only by colour, bar height, hover or touch, with no words or shape. | C-38 | - | To do | Yes | Member app / smaller audit problem |
| 190 | Each alert sets its own sound, vibration, channel importance and watch buzz. | C-27 | - | To do | Yes | Member app / smaller audit problem |
| 191 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | C-32 | - | To do | Yes | Member app / smaller audit problem |
| 192 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | D-57 | - | To do | Yes | Member app / smaller audit problem |
| 193 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | C-58 | - | To do | Yes | Member app / smaller audit problem |
| 194 | Refreshes are throttled by a time window alone, so a real change (a pop-up tap, new workout days) waits out or is thrown away by the window. | C-57 | - | To do | Yes | Member app / smaller audit problem |
| 195 | Full-screen pop-ups (phone update, watch update, free month) decide on their own when to show, so one hides or blocks another for good. | C-69 | - | To do | Yes | Member app / smaller audit problem |
| 196 | Server functions' refusals and edge cases are never listed, so database tests cover only the accepted case. | B-17 | - | To do | Yes | Server / smaller audit problem |
| 197 | Pages read their data once and no test changes the data while they are open, so stale numbers after an add, delete or payment go unnoticed. | B-20 | - | To do | No | Member app / smaller audit problem |
| 198 | Work the phone does in the background has no durable outbox. | D-46 | - | To do | No | Member app / smaller audit problem |
| 199 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | D-50 | - | To do | No | Member app / smaller audit problem |
| 200 | Server change files say by hand whether they are live, and nobody updates them after they are applied. | A-56 | - | To do | No | Server / smaller audit problem |
| 201 | Database change files are not safe to run again and the live state is not checked against them, so re-running an old step undoes later ones. | C-52 | - | To do | Yes | Server / smaller audit problem |
| 202 | What's new notes are written by hand with no check against the real behaviour or the app they ship in. | C-70 | - | To do | Yes | Server / smaller audit problem |
| 203 | Cloud run setup is copied by hand into each run, so fixes and versions drift. | D-72 | - | To do | Yes | Server / smaller audit problem |
| 204 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | D-51 | - | To do | Yes | Member app / smaller audit problem |
| 205 | Edits and deletes on one side are not pushed to the copies held elsewhere (member app, gym mates, gym offer counts). | D-55 | - | To do | No | Member app / smaller audit problem |
| 206 | Phone, watch, older phones and the server talk without telling each other their versions. | C-46 | - | To do | Yes | Member app / smaller audit problem |
| 207 | Gym plan sync to the phone has no clear merge rule for deleted or edited folders, so trainer changes are lost or lead nowhere. | D-62 | - | To do | Yes | Member app / smaller audit problem |
| 208 | Timed work (receipts, rest alarms, hold countdowns, quiet installs) runs only while a screen is open or the app is in front. | D-66 | - | To do | No | Member app / smaller audit problem |
| 209 | Linking a member found by number or invite to the gym list happens once and is not retried, so the member waits for a QR check-in. | D-69 | - | To do | No | Member app / smaller audit problem |
| 210 | Deletes and repairs that touch several tables run as separate steps, so a close mid-way leaves data half gone. | C-67 | - | To do | Yes | Member app / smaller audit problem |
| 211 | A watch update prompt hides after Back and leaves no lasting sign. | A-65 | - | To do | Yes | Member app / smaller audit problem |
| 212 | Alerts, bell lines, pop-ups and phone notifications are built in many places with no shared test of who gets them, what they say, where they open... | B-15 | - | To do | Yes | Server / smaller audit problem |
| 213 | Server functions and HQ routes are added without a rule that each has a database or route test. | B-18 | - | To do | No | Server / smaller audit problem |
| 214 | Screens offer or promise things that were never built (a WhatsApp send, a trainer-teaches view, a limit-raise tool). | C-74 | - | To do | Yes | Admin app / smaller audit problem |
| 215 | Screen and help words are written once and not re-checked when the feature changes, so they promise or name things that are not true. | D-26 | - | To do | Yes | Member app / smaller audit problem |
| 216 | Screen words are written as fixed promises instead of being driven by the real state. | B-30 | - | To do | Yes | Member app / smaller audit problem |
| 217 | Nightly clean-ups, scheduled runs and automatic starts are tested, if at all, on one row and only when every step works. | B-31 | - | To do | Yes | Server / smaller audit problem |
| 218 | The public gym-server addresses and relay pass-through are tested only for their main page, not headers, unknown addresses or upgrades. | B-32 | - | To do | No | Server / smaller audit problem |
| 219 | Tests start from an empty database and a single fresh path, never from last version's data, re-runs, passing time or every payment company. | A-53 | - | To do | No | Server / smaller audit problem |
| 220 | A free plan still offers online pay of zero rupees. | D-82 | - | To do | No | Website / smaller audit problem |
| 221 | The owner site offers in-person setup with no area limit. | C-78 | - | To do | No | Website / smaller audit problem |
| 222 | Internal names (database step numbers, 'old owner key', 'gym server', system prefixes, the old brand kind) reach people. | C-37 | - | To do | Yes | Member app / smaller audit problem |
| 223 | Leads from the member app are sent once, thinly and unlabelled, because the lead path was built without retry, detail or a source label. | C-51 | - | To do | Yes | Member app / smaller audit problem |
| 224 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | D-28 | - | To do | Yes | Member app / smaller audit problem |
| 225 | The sales demo's pretend server is never exercised by pressing buttons, so its acted-out actions, refusals, badges and reset are unchecked. | B-34 | - | To do | Yes | Admin app / smaller audit problem |
| 226 | The demo gym re-implements real gym rules in its own fake layer, so its counts, limits and approvals drift from the real gym. | C-49 | - | To do | No | Admin app / smaller audit problem |
| 227 | There is no dead-code check, so unused and switched-off code, some kept alive only by its own tests, piles up. | D-27 | - | To do | No | Member app / smaller audit problem |
| 228 | Database links and filters have no index and the database check never asks for index advice, so reads scan whole tables. | D-37 | - | To do | Yes | Server / smaller audit problem |
| 229 | Nightly jobs, keys, outside services and devices can stop working with only a hidden log line. | C-24 | - | To do | No | Server / smaller audit problem |
| 230 | Cloud build runs pull outside code by moving versions, paste typed inputs into commands, have unlimited access passes and print account details to... | A-51 | - | To do | No | Server / smaller audit problem |
| 231 | The pop-up sender sends a fixed number per minute, so big gyms wait and late pop-ups are dropped. | D-74 | - | To do | Yes | Server / smaller audit problem |
| 232 | The app's update check and update notes read GitHub, not the store the member installed from. | D-76 | - | To do | No | Server / smaller audit problem |
| 233 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | A-27 | - | To do | No | Member app / smaller audit problem |
| 234 | Small rules and helpers are copied by hand into several files and have drifted apart. | D-36 | - | To do | No | Member app / smaller audit problem |
| 235 | Giving AI credits back is not tied to the task's real status, so a failed give-back leaves a task stuck and a worked task can still be refunded. | C-61 | - | To do | No | Admin app / smaller audit problem |
| 236 | The rule that a member needs classes left is checked only on the screen, so the server books personal training with none left. | B-38 | - | To do | No | Admin app / smaller audit problem |
| 237 | Sideways-scrolling rows hide items off the edge with no scroll bar, arrow or wrap. | C-65 | - | To do | Yes | Admin app / smaller audit problem |
| 238 | Terms acceptance is captured only once at join, never re-asked on change, not re-openable and not read by HQ. | D-65 | R-630 (in progress) | Doing | Yes | Admin app / smaller audit problem |
| 239 | The list of live features and the 'not live' notes are kept by hand. | C-29 | - | To do | Yes | Member app / smaller audit problem |
| 240 | The release and CI workflows' safety stops are written as workflow text with no self-test run on every push. | B-21 | - | To do | Yes | Server / smaller audit problem |
| 241 | Sends are marked done when they are handed over, not when they really succeed, so failures are never retried and screens say 'sent' too early. | D-43 | - | To do | No | Server / smaller audit problem |
| 242 | CI checks can show green while testing nothing (skipped, warn-only, re-run, never triggered). | D-49 | - | To do | No | Server / smaller audit problem |
| 243 | The release checks prove only one path (last release, stock emulator, GitHub copy, phone without watch, one deploy order). | C-34 | - | To do | No | Server / smaller audit problem |
| 244 | The gym Pro pack switch is off and, when on, is enforced only on new rows and on the device. | A-54 | - | To do | Yes | Admin app / smaller audit problem |
| 245 | Past pass visits read the member's current pass company instead of the one saved at the visit. | A-68 | - | To do | No | Admin app / smaller audit problem |
| 246 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | B-09 | - | To do | Yes | Member app / smaller audit problem |
| 247 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | C-17 | - | To do | Yes | Member app / smaller audit problem |
| 248 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | D-47 | - | To do | Yes | Member app / smaller audit problem |
| 249 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | D-48 | - | To do | Yes | Member app / smaller audit problem |
| 250 | Nothing simulates the app being closed, restarted, updated, reloaded or restored part-way, so recovery paths are never run. | B-19 | - | To do | Yes | Admin app / smaller audit problem |
| 251 | Test gyms have one branch, so anything that changes with two or more branches (tiles, imports, timings, PINs, visitors) is never tried. | B-24 | - | To do | No | Admin app / smaller audit problem |
| 252 | The backup's own safety (one consistent moment, a separate place) is assumed rather than built and checked. | C-62 | - | To do | No | Server / smaller audit problem |
| 253 | The nightly backup is a full readable copy, including secrets and PIN fingerprints, with no separate key and no record of who looks at it. | A-60 | - | To do | Yes | Server / smaller audit problem |
| 254 | Restoring a backup brings back members who deleted their account since it was taken, and nothing re-deletes them. | B-40 | R-632 (in progress) | Doing | Yes | Server / smaller audit problem |
| 255 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | D-32 | - | To do | Yes | Member app / smaller audit problem |
| 256 | The friend-reward already-given check is keyed on the friend's name, not the enquiry. | C-71 | - | To do | No | Admin app / smaller audit problem |
| 257 | Daily and hourly caps (questions, orders, messages, codes, crash reports, help) are each counted their own way and no test fills a cap to its edge. | B-26 | - | To do | Yes | Server / smaller audit problem |
| 258 | How many AI credits a task costs and when they come back is decided by the app or web caller, not by the server's ledger. | A-41 | - | To do | No | Server / smaller audit problem |
| 259 | AI spend is counted in some places and not others, so the monthly cost is wrong. | D-60 | - | To do | Yes | Server / smaller audit problem |
| 260 | HQ's AI limit form sends whole defaults instead of what was changed, so a blank box becomes 0 and trial limits are overwritten. | C-66 | - | To do | Yes | Server / smaller audit problem |
| 261 | Old What's new and update notes are never retired or re-checked, so they name old pages, describe things backwards and contradict each other. | A-45 | - | To do | No | Admin app / smaller audit problem |
| 262 | A test message was left live in every gym's bell. | D-81 | - | To do | No | Admin app / smaller audit problem |
| 263 | Rules trim, cut or leave out what a person typed or chose without saying so, and tests lock that silence in. | B-35 | - | To do | No | Admin app / smaller audit problem |
| 264 | The written journeys and the tests are kept separately and nothing ties a test's expectation to an agreed rule. | B-12 | - | To do | No | Admin app / smaller audit problem |
| 265 | Privileged actions write log rows but tests never read them back, and one action writes none. | B-29 | - | To do | No | Server / smaller audit problem |
| 266 | HQ writes the Log line before the change is checked and saved. | C-75 | - | To do | No | Server / smaller audit problem |
| 267 | Seen marks, ticks, language and notes are kept in one browser or phone instead of on the server, so other devices disagree. | D-42 | - | To do | No | Admin app / smaller audit problem |
| 268 | Door machine commands and uploads are fire-and-forget with no acknowledged queue. | D-53 | - | To do | No | Admin app / smaller audit problem |
| 269 | Saves have no request id, version check or single-step write, so double taps, dropped connections and two desks at once save twice or undo each other. | A-34 | - | To do | Yes | Admin app / smaller audit problem |
| 270 | The desk's offline queue does not handle final refusals, cancels with no answer, or weak lines, and buttons are not greyed offline. | D-56 | - | To do | Yes | Admin app / smaller audit problem |
| 271 | Some gym choices (set-up ticks, language) are kept in the browser, not with the gym on the server, so a new device or address loses them. | A-63 | - | To do | No | Admin app / smaller audit problem |
| 272 | Putting a gym online copies once and does not send entries saved during the copy. | C-77 | - | To do | No | Admin app / smaller audit problem |
| 273 | Only the top branch list checks for unsent entries before switching. | C-76 | - | To do | Yes | Admin app / smaller audit problem |
| 274 | The nightly door update runs inside the admin app instead of on the server. | C-79 | - | To do | No | Admin app / smaller audit problem |
| 275 | The assistant history saves the AI's first suggestion instead of what the owner saved. | A-66 | - | To do | Yes | Admin app / smaller audit problem |
| 276 | Form checks and refusal words on phone, panel and web forms are scattered per screen, so tests type only good values. | B-10 | - | To do | Yes | Admin app / smaller audit problem |
| 277 | PIN set, change and sign-in each carry their own rules and words, so a saved PIN can be followed by a wrong error and a change lock does not grow. | C-55 | - | To do | Yes | Admin app / smaller audit problem |
| 278 | When a feature is switched off, retired or renamed, its code paths, buttons and stored names stay behind with no gate. | A-46 | - | To do | Yes | Admin app / smaller audit problem |
| 279 | Panel tests use a fake server that always answers, so failed saves, no internet, empty lists, loading and not-online states are never seen. | B-13 | - | To do | No | Admin app / smaller audit problem |
| 280 | Screens and saves recompute from the whole history on every open, tick or save instead of keeping running totals, and nothing times this against... | D-29 | - | To do | Yes | Admin app / smaller audit problem |
| 281 | The feature map and set-up notes are hand-kept, not read from live state, so they say things are off or waiting that are live. | D-33 | - | To do | No | Server / smaller audit problem |
| 282 | Counts are glued to a fixed plural word ('1 days', '1 members'), because there is no shared plural helper. | C-43 | - | To do | Yes | Admin app / smaller audit problem |
| 283 | The booking sheet opens on the shown week even when it is over. | C-85 | - | To do | Yes | Admin app / smaller audit problem |
| 284 | Form errors, limits and reasons are shown in a top banner, a placeholder, a stale warning or not at all, instead of at the field. | C-33 | - | To do | Yes | Admin app / smaller audit problem |
| 285 | Some records can only be added, never edited or closed (a staff job name, a branch). | C-60 | - | To do | Yes | Admin app / smaller audit problem |
| 286 | The quick-buttons sheet lists rows in a fixed order, ignoring the chosen order. | C-84 | - | To do | Yes | Admin app / smaller audit problem |
| 287 | Branding previews only the dark look. | D-78 | - | To do | Yes | Admin app / smaller audit problem |
| 288 | Gym pause, unpaid lock, Pro and Plus locks and page-off are checked screen by screen, so new screens and server paths miss them. | D-31 | - | To do | No | Server / smaller audit problem |
| 289 | Owner settings (AI limits, trial, offers, language, message calm, alerts, defaults) are read separately by each feature or hard-coded. | D-44 | - | To do | No | Server / smaller audit problem |
| 290 | The service rests on one person's accounts, domains and single-copy keys with no written way back, so losing one account or key breaks the service. | C-18 | - | To do | Yes | Server / smaller audit problem |
| 291 | Receipts, WhatsApp messages and hints each work out their own amounts, dates and plan names instead of reading one shared calculation. | A-28 | - | To do | No | Admin app / smaller audit problem |
| 292 | Words about how people pay are fixed text on each screen instead of being read from the gym's one payment setting. | C-30 | - | To do | Yes | Admin app / smaller audit problem |
| 293 | Payment words in messages, invites and posters are fixed text and do not read the gym's online-pay switch or saved UPI ID. | A-59 | - | To do | Yes | Admin app / smaller audit problem |
| 294 | An offline or not-yet-confirmed receipt is handled differently on each payment screen, so one shows no receipt number and another lets it be sent. | C-72 | - | To do | No | Admin app / smaller audit problem |
| 295 | GST is split only when a receipt is printed, never stored, so monthly totals and exports cannot show it. | D-73 | - | To do | No | Admin app / smaller audit problem |
| 296 | Adding a GST number quietly makes every price GST-inclusive without telling the owner. | A-67 | - | To do | Yes | Admin app / smaller audit problem |
| 297 | Un-pause sets a fixed status instead of restoring the gym's earlier one. | C-87 | - | To do | No | HQ dashboard / smaller audit problem |
| 298 | There is no rule that every gym-scoped call gets a test proving another gym or member is refused, and the read-everything test checks empty tables. | A-30 | - | To do | No | Admin app / smaller audit problem |
| 299 | Who may see or do what (desk vs owner, branch access, pause rules) is decided screen by screen instead of from one permission rule. | C-44 | - | To do | Yes | Admin app / smaller audit problem |
| 300 | Picture storage rules and upload tickets are not tied to one gym or to published pages. | A-50 | - | To do | Yes | Admin app / smaller audit problem |
| 301 | The entry-machine link was built before a trust design. | A-48 | - | To do | Yes | Admin app / smaller audit problem |
| 302 | Server reads return the same answer to every caller instead of shaping it by who asks, so the desk or a stranger learns more than their role should. | B-36 | - | To do | Yes | Admin app / smaller audit problem |
| 303 | Branch-level and gym-level settings are not clearly scoped, so a change hits one branch only or a member is blocked at others. | D-71 | - | To do | Yes | Admin app / smaller audit problem |
| 304 | Each report, tile and summary defines its own count (visits vs members, archived included, fee vs total, GST, partial weeks, cancel time). | A-29 | - | To do | No | Admin app / smaller audit problem |
| 305 | Whether a plan has started, ended, been renewed or is still owed is worked out separately on each screen, so dues, renewals and endings disagree. | D-52 | - | To do | Yes | Admin app / smaller audit problem |
| 306 | Offers, rewards and leaderboards count activity the server never verified. | A-43 | - | To do | No | Admin app / smaller audit problem |
| 307 | No product usage events are recorded anywhere central. | D-35 | - | To do | No | Admin app / smaller audit problem |
| 308 | Pages ship as one big download with blocking fonts and late pictures, and nothing checks page speed on a phone. | D-45 | - | To do | Yes | Admin app / smaller audit problem |
| 309 | Bulk work and page loads send requests one after another instead of in one batch. | D-61 | - | To do | No | Admin app / smaller audit problem |
| 310 | Sends keep no per-member delivery or seen record, so owners, HQ and MettleUp cannot see who got or read a message. | D-39 | - | To do | No | Admin app / smaller audit problem |
| 311 | Ideas, nudges and cards do not read the shared record of what was already sent, automated or finished, so they offer the same action again. | D-40 | - | To do | No | Admin app / smaller audit problem |
| 312 | Shown notifications and pop-ups have no 'close when the thing is done or changed' step. | C-26 | - | To do | Yes | Admin app / smaller audit problem |
| 313 | There is no one rule that decides when a pop-up may ring (quiet hours, urgent kinds, the daily allowance, grouping edits). | C-39 | - | To do | Yes | Admin app / smaller audit problem |
| 314 | New-question and message alerts compare counts instead of ids, so a question that arrives just after another is answered makes no sound. | B-37 | - | To do | Yes | Admin app / smaller audit problem |
| 315 | Hinglish covers only the screens whose words were wrapped in the language lookup, and nothing fails when a new line is left unwrapped or a... | C-19 | - | To do | Yes | Admin app / smaller audit problem |
| 316 | The owner's access list and the HQ log read a fixed list of actions, so new kinds of look or change are left out. | D-58 | - | To do | Yes | HQ dashboard / smaller audit problem |
| 317 | Help articles are written by hand apart from the screens and the help check covers only some folders, so help lags, contradicts or skips live features. | C-21 | - | To do | Yes | Admin app / smaller audit problem |
| 318 | Screens and messages name menus, tabs and buttons by hand ('in Profile', 'tap Back up now'). | C-22 | - | To do | Yes | Admin app / smaller audit problem |
| 319 | Greyed-out controls show no reason, because there is no shared disabled-with-reason control. | D-41 | - | To do | Yes | Admin app / smaller audit problem |
| 320 | Help articles quote buttons and questions by hand and nothing checks them against the screens. | A-52 | - | To do | Yes | Admin app / smaller audit problem |
| 321 | Dates and times use whatever clock is to hand (device clock, UTC, a 05:30 reset), because there is no shared India-day and server-time helper. | C-42 | - | To do | Yes | Admin app / smaller audit problem |
| 322 | Date maths assumes an easy calendar: month-end starts lose days, festival lists end silently, and kept answers use the save day. | A-57 | - | To do | No | Admin app / smaller audit problem |
| 323 | The welcome message to a new owner has no admin app address. | C-89 | - | To do | Yes | HQ dashboard / smaller audit problem |
| 324 | Each input box parses numbers, phones and text itself, so Hindi digits, 'Rs.', decimal points, +91 and spaces are handled differently or wrongly. | D-34 | - | To do | Yes | Admin app / smaller audit problem |
| 325 | Icon buttons, card buttons, boxes and rows get no spoken name, or one that differs from what is shown. | C-20 | - | To do | Yes | Admin app / smaller audit problem |
| 326 | Controls are sized one by one, so many fall under the 44/48-point finger size the apps already set as a rule. | C-23 | - | To do | Yes | Admin app / smaller audit problem |
| 327 | Closing a sheet, panel or form, or a rewrite, throws away what was typed or spoken. | C-35 | - | To do | Yes | Admin app / smaller audit problem |
| 328 | Hand-made pick-one lists, toggles and folds lack the proper roles, open/closed state and arrow keys, because there is no shared choice component. | C-36 | - | To do | No | Admin app / smaller audit problem |
| 329 | Custom boxes and buttons wipe or recolour the keyboard focus ring instead of using one shared focus style. | C-45 | - | To do | Yes | Admin app / smaller audit problem |
| 330 | Lists stop at a fixed newest-N with no paging, so counts and older items are cut off. | D-63 | - | To do | No | Admin app / smaller audit problem |
| 331 | Some ways of adding a member never ask for fields that later features need (birthday, body figure). | D-59 | - | To do | Yes | Admin app / smaller audit problem |
| 332 | Lists and searches stop at a fixed cap without saying so, because the cap is set per query with no shared 'and N more' pattern. | C-56 | - | To do | No | Admin app / smaller audit problem |
| 333 | Logos, page photos, product photos and profile text go out to members with no rights or consent line and no report or hide step. | A-49 | - | To do | Yes | Admin app / smaller audit problem |
| 334 | The open admin app and HQ ring and pop up through their own in-page code, which skips the alert settings, the device switch and the browser's... | C-40 | - | To do | Yes | HQ dashboard / smaller audit problem |
| 335 | An admin or HQ tab left open keeps running the old version, because the page never checks for a new version. | C-53 | - | To do | Yes | HQ dashboard / smaller audit problem |
| 336 | Sheets, panels and page changes do not move or hold keyboard focus, because each opens and closes itself without a shared focus-trap helper. | C-41 | - | To do | Yes | HQ dashboard / smaller audit problem |
| 337 | Colour tokens are picked without a contrast check, so some words and badges are too faint in light or dark look. | C-48 | - | To do | Yes | HQ dashboard / smaller audit problem |
| 338 | Save my history writes typed names into spreadsheet cells as-is, so a name starting with = runs as a formula. | A-72 | - | To do | Yes | Member app / smaller audit problem |
| 339 | Members can share the gym's own workout plans outside the gym with no gym check. | A-71 | - | To do | Yes | Member app / smaller audit problem |
| 340 | The gym sync sign-in card has no forgotten-password path. | C-97 | - | To do | No | Member app / smaller audit problem |
| 341 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. | C-95 | - | To do | Yes | Member app / smaller audit problem |
| 342 | The coach mic works only while held, which a screen reader cannot do. | C-99 | - | To do | Yes | Member app / smaller audit problem |
| 343 | The rule that hides a note line repeating the workout name, meant for imported workouts, runs on every workout and hides the member's own first line. | B-43 | - | To do | Yes | Member app / smaller audit problem |
| 344 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. | D-88 | - | To do | No | Watch / smaller audit problem |
| 345 | The alerts key request to HQ has no time limit, so a slow HQ hangs it. | B-42 | - | To do | No | Server / smaller audit problem |
| 346 | Start-up recovery ignores a rest that ended seconds before. | C-100 | - | To do | Yes | Watch / smaller audit problem |
| 347 | One-time repairs and import markers depend on reads that can fail and leave no trace, so repairs rerun, fail silently or delay start-up. | D-87 | - | To do | No | Member app / smaller audit problem |
| 348 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. | D-84 | - | To do | No | Member app / smaller audit problem |
| 349 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. | A-69 | - | To do | Yes | Member app / smaller audit problem |
| 350 | Raw request text is logged on parse errors, so personal data can land in the server log. | D-92 | - | To do | Yes | Website / smaller audit problem |
| 351 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. | C-90 | - | To do | Yes | Member app / smaller audit problem |
| 352 | House style rules (never 'OK', sentence case, plain true lines) are known but not enforced, so individual lines slip through clumsy or untrue. | C-92 | - | To do | Yes | Member app / smaller audit problem |
| 353 | Invite links have no iPhone path that keeps the gym. | D-91 | - | To do | No | Server / smaller audit problem |
| 354 | A spoken request that fails still uses up speaking time. | D-89 | - | To do | No | Admin app / smaller audit problem |
| 355 | Whole surfaces and screens (HQ, the phone app, the assistant, signed-out and newer panel pages) are left out of the automatic accessibility check. | C-91 | - | To do | Yes | Admin app / smaller audit problem |
| 356 | The assistant's wallet check is not reset when the owner switches gym. | D-90 | - | To do | No | Admin app / smaller audit problem |
| 357 | AI that writes offers or answers visitors is not told what it must not promise (body results, things the gym never wrote). | A-70 | - | To do | Yes | Admin app / smaller audit problem |
| 358 | The card draws its heading only once the member app is on. | C-96 | - | To do | Yes | Admin app / smaller audit problem |
| 359 | The anti-robot box value is not passed on in one of the PIN reset paths. | C-98 | - | To do | Yes | Admin app / smaller audit problem |
| 360 | A background check forces sign-in when the session ends and throws away what was being typed. | D-93 | - | To do | Yes | HQ dashboard / smaller audit problem |
| 361 | Pop-up sends assume success (the address is cleared, the summary claimed, the renewed address ignored) instead of confirming hand-over. | C-93 | - | To do | Yes | Server / smaller audit problem |
| 362 | Reply pop-ups put the message words on the lock screen. | C-101 | - | To do | Yes | Server / smaller audit problem |
| 363 | Long lists draw every row and pictures are drawn full size, with no virtualising or small previews. | D-86 | - | To do | Yes | Admin app / smaller audit problem |
| 364 | Lines that promise a phone notification are written as always true, though delivery depends on the member's settings and the server path. | C-94 | - | To do | Yes | Admin app / smaller audit problem |
| 365 | The India-day and date rules are written out by hand in many places, some on the device or world clock. | D-83 | - | To do | Yes | Admin app / smaller audit problem |
| 366 | Old ForgeAI assets and generic icons are still shipped, because no check lists the brand assets in use. | D-85 | - | To do | Yes | Admin app / smaller audit problem |

## Closed (6)

- A-02: closed by card R-653
- C-01: closed by card R-653
- D-01: closed by card R-667
- O-07: his list says: Built; its row is redesigned in O-36
- O-13: his list says: Done (phone sign-in, 0.80.0, in Google review)
- O-34: his list says: Not MettleUp

## Not placed (0)

None.
