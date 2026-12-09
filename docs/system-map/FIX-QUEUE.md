# Fix queue

Made 2026-12-09 by a script (scripts/audit/fix_queue.py, R-668 and R-706); never edit by hand, run the script again. Claude takes the top item marked "to fix" whenever a helper is free.

How it is ordered (30 Nov 2026): the Android phone app first, then the watch, then the admin app and HQ, the server and the website. Inside each, by how many members meet the problem and how often: every workout (start, log a set, rest, finish), then weekly (history, messages, shop, reminders, backup), then setup (sign-in, first run), then the ones whose words do not say. Then how much it hurts: the most dangerous audit problems (S1), your finds broken today, serious audit problems (S2), your other finds, then the smaller ones (S3, S4). S1 problems stay at the top of their part (phone, watch, admin and so on) however often members meet them. Rare problems (only with the largest text, a failed read, the phone sideways, old data, midnight and so on) come after every problem members meet; behind-the-scenes work (tests, releases, records) after those; your features and ideas last. Small fixes on one screen (words, a label, a colour) sit together, so one pass clears them.

How often and the iPhone tag are worked out by the script from short tables (the words of the problem and the files its fix touches), never typed per item. iPhone: Shared = the fix is in code both phones run; Redo = Android-only code (Health Connect, Android notifications, keyboard, back button, the Wear OS watch), the iPhone needs its own version; Check = shared code that may behave differently on an iPhone, so test it there. The iPhone list is IPHONE-CHECKLIST.md next to this page.

Open items: 415 (218 to fix, 14 in progress, 183 waiting for answers). Closed: 16. Not placed: 30.

| Section | Items | Phone app | Watch app | Admin app and HQ | Server | Website and store listing |
|---|---|---|---|---|---|---|
| Problems members meet | 273 | 110 | 17 | 107 | 31 | 8 |
| Rare problems (an odd setting or moment) | 67 | 37 | 3 | 22 | 5 | 0 |
| Behind the scenes (no member sees it directly) | 57 | 28 | 2 | 10 | 17 | 0 |
| Your features and ideas (not problems) | 18 | 9 | 0 | 6 | 1 | 2 |

iPhone: 290 shared, 36 redo, 89 check.

## Next 15 to fix

| Next | # | What | Where | How often | Hurts | iPhone |
|---|---|---|---|---|---|---|
| 1 | 3 | Target line on the workout screen wraps onto a second line | Phone app: Active workout | Every workout (workout screen) | your find, broken today | Shared |
| 2 | 4 | PREVIOUS picks a 2024 workout over last week's | Phone app: Routines and plans | Every workout (kg) | your find, broken today | Shared |
| 3 | 18 | A gym's public page shows at most 12 plans; its helper will not mention the rest | Phone app: Across the app | Weekly (week) | your find, broken today | Shared |
| 4 | 66 | New-terms screen gets pushed away by the "join another gym" pop-up | Phone app: Sign-in and joining | Setup (terms) | your find, broken today | Shared |
| 5 | 67 | iPhone: the old sign-in behind "Used MettleUp before?" got no answer in 15 seconds | Phone app: Sign-in and joining | Setup (sign-in) | your find, broken today | Check |
| 6 | 96 | Link a person to their gym by updated email too | Phone app: Profile, history and progress | Cannot tell | your find | Shared |
| 7 | 113 | Heart rate keeps recording when the watch screen dims | Watch app: Watch workout | Every workout (Heart rate) | your find, broken today | Redo |
| 8 | 118 | Watch: ask for the drop set right after the main set's effort | Watch app: Watch workout | Every workout (drop set) | your find | Redo |
| 9 | 141 | Door machine commands and uploads are fire-and-forget with no acknowledged queue. | Admin app and HQ: Admin: desk and check-in | Every workout (Door) | S3 (smaller) | Shared |
| 10 | 147 | Who may see or do what (desk vs owner, branch access, pause rules) is decided screen by screen instead of from one permission rule. | Admin app and HQ: Admin app | Every workout (desk) | S3 (smaller) | Shared |
| 11 | 148 | The entry-machine link was built before a trust design. | Admin app and HQ: Admin: desk and check-in | Every workout (entry-machine) | S3 (smaller) | Shared |
| 12 | 149 | Server reads return the same answer to every caller instead of shaping it by who asks, so the desk or a stranger learns more than their role should. | Admin app and HQ: Admin: desk and check-in | Every workout (desk) | S3 (smaller) | Shared |
| 13 | 152 | Offers, rewards and leaderboards count activity the server never verified. | Admin app and HQ: Admin app | Every workout (check-ins) | S3 (smaller) | Shared |
| 14 | 153 | Admin panel: switching gym without reloading may show the old gym's Quick buttons order | Admin app and HQ: Admin: members and gym | Weekly (order) | your find, broken today | Shared |
| 15 | 154 | Admin panel exercise picker: does not put the common moves first like the app | Admin app and HQ: Admin: members and gym | Weekly (week) | your find, broken today | Shared |

## 1. Problems members meet (273)

### Phone app

**Sign-in and joining** (20)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 1 | New data flows, outside companies and stored items ship without anyone updating the privacy notice or terms. | Setup (privacy) | S1 (most dangerous) | waits for answers R-631 (waits for your answers) | Check | A-01 |
| 2 | The under-18 stop only blocks new saving; it does not remove what is already stored or update the status line. | Rare (under-18) | S1 (most dangerous) | waits for answers R-630 (waits for your answers) | Shared | D-02 |
| 66 | New-terms screen gets pushed away by the "join another gym" pop-up | Setup (terms) | your find, broken today | to fix | Shared | F348 |
| 67 | iPhone: the old sign-in behind "Used MettleUp before?" got no answer in 15 seconds | Setup (sign-in) | your find, broken today | to fix | Check | F335 |
| 68 | A new member does not get a pile of old gym messages | Setup (new member) | your find, broken today | waits for answers R-657 (waits for your answers) | Shared | F291 |
| 71 | People are matched by names, first words or per-sign-in accounts instead of one stable key, so the same person becomes two records or loses data. | Setup (sign-in) | S2 (serious) | in progress R-808 (in progress) | Shared | D-17 |
| 73 | Sign-in words: 'Verify with WhatsApp' and 'verified' (small) | Setup (Sign-in) | your find | waits for answers R-696 (waits for your answers) | Shared | F256, O-15 |
| 74 | Say why we ask a first name when there is no gym (small) | Setup (first name) | your find | waits for answers R-696 (waits for your answers) | Shared | F257, O-16 |
| 75 | First and last name, two fields, both needed (small) | Setup (last name) | your find | waits for answers R-696 (waits for your answers) | Shared | F258, O-17 |
| 78 | Back from WhatsApp, the check screen says "Checking..." at once and the big Open WhatsApp button goes away; only... | Setup (WhatsApp) | a change card already open | waits for answers R-658 (waits for your answers) | Shared | R-658 |
| 81 | iPhone Apple basics for the first store build: privacy manifest, encryption answer, minimum iOS 18.0, true... | Setup (privacy) | a change card already open | waits for answers R-716 (waits for your answers) | Check | R-716 |
| 82 | One gate QR: a member already in the gym who scans the join QR gets 'Check in now' (one tap checks them in) | Setup (QR) | a change card already open | waits for answers R-781 (waits for your answers) | Shared | R-781 |
| 83 | Gate QR to unlocked app: poster benefits, Play keeps the gym code, ask name and phone once, connect-gym screen... | Setup (QR) | a change card already open | waits for answers R-782 (waits for your answers) | Check | R-782 |
| 84 | F302-F307 words (2 Dec list): 'check' becomes 'verify' on every WhatsApp verify screen (phone, panel, join page... | Setup (verify) | a change card already open | waits for answers R-866 (waits for your answers) | Shared | R-866 |
| 86 | Terms changed sheet: one title, two boxes with Learn more (owner's minimal board), and Agree closes it for good (it... | Setup (Terms) | a change card already open | waits for answers R-908 (waits for your answers) | Check | R-908 |
| 87 | The gym's invite poster and WhatsApp invite promise 'See your membership' instead of 'Check in with your phone', a... (small) | Setup (invite) | a change card already open | waits for answers R-926 (waits for your answers) | Shared | R-926 |
| 88 | Restore, erase and sign-in do not cover every piece of member state, so some choices survive or are lost. | Setup (Restore) | S3 (smaller) | waits for answers R-632 (waits for your answers) | Check | D-70 |
| 91 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | Setup (install) | S3 (smaller) | waits for answers R-811 (waits for your answers) | Check | D-50 |
| 92 | Linking a member found by number or invite to the gym list happens once and is not retried, so the member waits for a QR check-in. | Setup (invite) | S3 (smaller) | waits for answers R-812 (waits for your answers), R-879 (waits for your answers) | Shared | D-69 |
| 94 | The gym sync sign-in card has no forgotten-password path. (small) | Setup (sign-in) | S4 (smallest) | waits for answers R-814 (waits for your answers) | Shared | C-97 |

**Active workout** (12)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 3 | Target line on the workout screen wraps onto a second line (small) | Every workout (workout screen) | your find, broken today | to fix | Shared | F349 |
| 6 | Replace an exercise and keep its past numbers | Every workout (Replace an exercise) | your find | waits for answers R-750 (waits for your answers) | Shared | F249, O-06 |
| 7 | Active workout: a cleaner second row under the exercise name (small) | Every workout (Active workout) | your find | waits for answers R-637 (waits for your answers) | Check | F250, O-36 |
| 8 | Better rep suggestions for isolation exercises | Every workout (rep) | your find | waits for answers R-791 (waits for your answers) | Shared | F254, O-11 |
| 9 | Workout screen target box follow-ups from the R-660 picture review (approval item 7: b, f, g, a, h, c) plus item 6... | Every workout (Workout screen) | a change card already open | waits for answers R-673 (waits for your answers) | Check | R-673 |
| 10 | F225: the workout screen shows a running total (kg lifted and sets) from the first set, so an empty workout or a new... | Every workout (workout screen) | a change card already open | waits for answers R-688 (waits for your answers) | Shared | R-688 |
| 11 | The next set's suggestion always beats last time, or says why it holds (F227: a body-weight squat far past its rep... | Every workout (next set) | a change card already open | waits for answers R-698 (waits for your answers) | Shared | R-698 |
| 13 | iPhone first store build: no Google sign-in or Plus buying on iPhone, a rest-over sound and buzz, no edge swipe out... | Every workout (live workout) | a change card already open | waits for answers R-715 (waits for your answers) | Check | R-715 |
| 14 | The workout share picture never shows a number that gives away the member's body weight (the '+N kg more than... | Every workout (kg) | a change card already open | waits for answers R-858 (waits for your answers) | Check | R-858 |
| 15 | The forgotten-workout pause depends on the app being open and on timers that are only opened, so the workout keeps counting. | Every workout (keeps counting) | S3 (smaller) | waits for answers R-731 (waits for your answers) | Check | C-64 |
| 29 | Exercise search understands body areas: 'back' finds Lat Pulldown, 'legs' finds squats, 'core' finds planks (English... | Weekly (search) | a change card already open | waits for answers R-788 (waits for your answers) | Shared | R-788 |
| 101 | Every library exercise gets a picture in one look, and the library holds every common gym exercise | Cannot tell | a change card already open | waits for answers R-869 (waits for your answers) | Shared | R-869 |

**Routines and plans** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 4 | PREVIOUS picks a 2024 workout over last week's | Every workout (kg) | your find, broken today | to fix | Shared | F350 |
| 26 | MettleUp Plus for gym members only (no buying, no prices), a 4-routine limit on Basic, a "Connect your gym... | Weekly (routine) | a change card already open | waits for answers R-721 (waits for your answers) | Check | R-721 |
| 53 | The routine rest picker uses a fixed default instead of the saved one. | Weekly (routine) | S3 (smaller) | waits for answers R-700 (waits for your answers) | Shared | C-83 |
| 61 | Gym plan sync to the phone has no clear merge rule for deleted or edited folders, so trainer changes are lost or lead nowhere. | Weekly (Gym plan) | S3 (smaller) | waits for answers R-803 (waits for your answers) | Shared | D-62 |
| 103 | Save handlers return early at the free limit without clearing their busy state, so Save keeps spinning. | Cannot tell | S3 (smaller) | waits for answers R-702 (waits for your answers), R-708 (waits for your answers) | Shared | C-63 |

**Across the app** (25)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 5 | The same number (counts, records, kg, weeks, money) is worked out by separate rules in different places, so screens disagree. | Every workout (kg) | S2 (serious) | waits for answers R-792 (waits for your answers) | Check | D-05 |
| 16 | Work the phone does in the background has no durable outbox. | Every workout (ticks) | S3 (smaller) | waits for answers R-764 (waits for your answers) | Check | D-46 |
| 17 | Timed work (receipts, rest alarms, hold countdowns, quiet installs) runs only while a screen is open or the app is in front. | Every workout (rest alarm) | S3 (smaller) | waits for answers R-775 (waits for your answers) | Redo | D-66 |
| 18 | A gym's public page shows at most 12 plans; its helper will not mention the rest | Weekly (week) | your find, broken today | to fix | Shared | F332 |
| 25 | iPhone: the rest-over sound and buzz also come when the app is in the background, closed by the system or the phone... | Weekly (notification) | a change card already open | waits for answers R-720 (waits for your answers) | Check | R-720 |
| 30 | R-631 rest (next release): slice B remainder (data agreement, terms, delete-by-number page, websites, help articles... | Weekly (message) | a change card already open | waits for answers R-865 (waits for your answers) | Shared | R-865 |
| 48 | Text typed by members, desk staff or outside files is pasted into AI prompts as trusted facts with no fence. | Weekly (messages) | S3 (smaller) | waits for answers R-795 (waits for your answers) | Check | A-37 |
| 51 | Money and weights are rounded in many places with different rules instead of one formatter. | Weekly (Money) | S3 (smaller) | waits for answers R-834 (waits for your answers) | Check | A-32 |
| 54 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Weekly (History) | S3 (smaller) | waits for answers R-796 (waits for your answers) | Shared | C-59 |
| 56 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Weekly (offers) | S3 (smaller) | waits for answers R-797 (waits for your answers) | Check | C-32 |
| 58 | Refreshes are throttled by a time window alone, so a real change (a pop-up tap, new workout days) waits out or is thrown away by the window. | Weekly (Refreshes) | S3 (smaller) | waits for answers R-800 (waits for your answers) | Shared | C-57 |
| 62 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | Weekly (sharing) | S3 (smaller) | waits for answers R-804 (waits for your answers) | Check | D-32 |
| 63 | Members can share the gym's own workout plans outside the gym with no gym check. (small) | Weekly (share) | S4 (smallest) | waits for answers R-805 (waits for your answers) | Check | A-71 |
| 64 | The rule that hides a note line repeating the workout name, meant for imported workouts, runs on every workout and hides the member's own first line. (small) | Weekly (imported) | S4 (smallest) | waits for answers R-806 (waits for your answers) | Shared | B-43 |
| 69 | The privacy notice and on-screen data promises are typed by hand instead of being built from the list of what is actually sent, stored or shared. | Setup (privacy) | S2 (serious) | waits for answers R-631 (waits for your answers) | Shared | C-07 |
| 85 | Connect your gym: a second button 'Connect with my phone number' that opens Find my gym, for members who cannot scan... | Setup (QR) | a change card already open | waits for answers R-891 (waits for your answers) | Check | R-891 |
| 90 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | Setup (restore) | S3 (smaller) | waits for answers R-810 (waits for your answers) | Check | C-68 |
| 93 | A watch update prompt hides after Back and leaves no lasting sign. | Setup (update prompt) | S3 (smaller) | waits for answers R-813 (waits for your answers) | Check | A-65 |
| 102 | On every page the last button and row scroll fully clear of the phone's bottom bar, with the round Help button on or off | Cannot tell | a change card already open | in progress R-934 (in progress) | Check | R-934 |
| 104 | Screen and help words are written once and not re-checked when the feature changes, so they promise or name things that are not true. | Cannot tell | S3 (smaller) | waits for answers R-816 (waits for your answers) | Shared | D-26 |
| 105 | Screen words are written as fixed promises instead of being driven by the real state. | Cannot tell | S3 (smaller) | waits for answers R-816 (waits for your answers) | Shared | B-30 |
| 106 | Internal names (database step numbers, 'old owner key', 'gym server', system prefixes, the old brand kind) reach people. | Cannot tell | S3 (smaller) | waits for answers R-816 (waits for your answers) | Shared | C-37 |
| 108 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | Cannot tell | S3 (smaller) | waits for answers R-820 (waits for your answers) | Check | C-17 |
| 109 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. (small) | Cannot tell | S4 (smallest) | waits for answers R-819 (waits for your answers) | Check | C-90 |
| 110 | House style rules (never 'OK', sentence case, plain true lines) are known but not enforced, so individual lines slip through clumsy or untrue. (small) | Cannot tell | S4 (smallest) | waits for answers R-819 (waits for your answers) | Shared | C-92 |

**Finish screen** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 12 | Workout complete screen: the link reads 'See each exercise', not 'See each exercise (4)' after a sheet that said '3... (small) | Every workout (Workout complete) | a change card already open | waits for answers R-699 (waits for your answers) | Shared | R-699 |

**Settings, backup and erase** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 19 | Privacy sentences on screens and websites are typed once by hand and not worked out from the real sharing switches and stored copies. | Weekly (message) | S2 (serious) | waits for answers R-631 (waits for your answers) | Check | A-07 |
| 20 | Privacy and legal words were written without checking where data really goes (backups, uploads, payment store), so they promise more than is true. | Weekly (backups) | S2 (serious) | waits for answers R-631 (waits for your answers) | Check | D-21 |
| 21 | Backups, exports and cloud copies each list by hand which kinds of data they include, so new tables, files, columns and photos are left out. | Weekly (Backups) | S2 (serious) | waits for answers R-632 (waits for your answers) | Check | C-09 |
| 39 | App Store iPhone pictures: 8 real iPhone captures with no Demo data bar (record message, lift chart and muscle map... | Weekly (message) | a change card already open | waits for answers R-902 (waits for your answers) | Check | R-902 |
| 43 | The backup never stops silently: waiting changes send after a sign-in, the status tells the true reason, the sign-in... | Weekly (backup) | a change card already open | in progress R-942 (in progress) | Check | R-942 |
| 55 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | Weekly (exports) | S3 (smaller) | waits for answers R-798 (waits for your answers) | Shared | D-68 |
| 70 | There is no single list of every place a person's or gym's data lives, so erase, sign-out, leave and delete are never checked to clear all of them. | Setup (erase) | S2 (serious) | waits for answers R-632 (waits for your answers) | Shared | B-06 |
| 79 | Erase never shows the app's own trouble; two plain choices (Start over on this phone / Delete my account); a sign-in... | Setup (Erase) | a change card already open | waits for answers R-680 (waits for your answers) | Check | R-680 |
| 80 | Erase and start over, later fixes: a short 'Everything erased.' bar, one red button, clearer welcome and Light or... | Setup (Erase) | a change card already open | waits for answers R-704 (waits for your answers) | Shared | R-704 |
| 97 | Gym icon on the home screen: when the phone blocks Android's question (Realme, Oppo, Vivo, Xiaomi), say so and open... | Cannot tell | a change card already open | waits for answers R-780 (waits for your answers) | Shared | R-780 |
| 98 | Gym settings, What-my-gym-sees and report cards look solid white on Android (no darker box inside) (small) | Cannot tell | a change card already open | waits for answers R-783 (waits for your answers) | Shared | R-783 |

**Profile, history and progress** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 22 | Restore, replace and undo on the phone act only on the phone's workouts, unaware of the background cloud copy and of other record types. | Weekly (undo) | S2 (serious) | waits for answers R-632 (waits for your answers) | Check | A-17 |
| 23 | The photo backup switch was moved out of reach, so members cannot turn it off. | Weekly (photo) | S2 (serious) | waits for answers R-632 (waits for your answers), R-793 (waits for your answers) | Check | A-26 |
| 34 | A camera that cannot start never crashes the app: the gym QR scanner and the photo screens say so calmly and log why | Weekly (photo) | a change card already open | waits for answers R-878 (waits for your answers) | Check | R-878 |
| 36 | iPhone 'Take a photo' with no camera (the simulator) shows the no-camera line instead of closing the app (slice 1 of... | Weekly (photo) | a change card already open | in progress R-881 (in progress) | Check | R-881 |
| 45 | The chart's opening range skips the free-plan check that later range changes run. | Weekly (chart) | S3 (smaller) | waits for answers R-769 (waits for your answers) | Shared | C-81 |
| 49 | Erase, demo load and photo delete on the phone wipe a hand-picked list of stores. | Weekly (photo) | S3 (smaller) | waits for answers R-632 (waits for your answers) | Check | A-35 |
| 50 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Weekly (Progress) | S3 (smaller) | waits for answers R-833 (waits for your answers) | Check | D-38 |
| 52 | The weigh-in typo check compares against the weigh-in being replaced. | Weekly (weigh-in) | S3 (smaller) | waits for answers R-701 (waits for your answers) | Shared | C-86 |
| 72 | Whether a member owns MettleUp Plus, its plan type, free month and staff unlock live only on the phone, with no server record checked with Google Play. | Setup (Plus) | S2 (serious) | waits for answers R-633 (waits for your answers) | Check | A-06 |
| 96 | Link a person to their gym by updated email too | Cannot tell | your find | to fix | Shared | F259, O-14 |

**Gym tab and shop** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 24 | Member app My orders shows both facts on every shop order: where it is (Ordered, Ready, Collected, Cancelled) and... | Weekly (orders) | a change card already open | waits for answers R-669 (waits for your answers) | Shared | R-669 |
| 28 | Shop bag: "Place order" never spins for good and one tap makes one order; a failed order says so and the button... | Weekly (Shop) | a change card already open | waits for answers R-784 (waits for your answers) | Shared | R-784 |
| 33 | The round chat button covers words on the Gym tab card | Weekly (Gym tab) | a change card already open | waits for answers R-872 (waits for your answers) | Check | R-872 |
| 35 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Weekly (offers) | a change card already open | waits for answers R-880 (waits for your answers) | Redo | R-880 |
| 37 | Sell membership: the desk types the discount with a reason and picks the day the rest is paid; that day drives the... | Weekly (alert) | a change card already open | waits for answers R-893 (waits for your answers) | Check | R-893 |
| 46 | A member paying the gym by UPI has no way to tell the gym. | Weekly (paying) | S3 (smaller) | waits for answers R-794 (waits for your answers) | Shared | C-88 |
| 60 | Edits and deletes on one side are not pushed to the copies held elsewhere (member app, gym mates, gym offer counts). | Weekly (offer) | S3 (smaller) | waits for answers R-802 (waits for your answers) | Shared | D-55 |
| 95 | Screens poll on fixed short timers with no back-off or stop, and static files go through the worker, using up the shared free request limit. | Cannot tell | S2 (serious) | waits for answers R-815 (waits for your answers) | Shared | D-11 |
| 99 | After checking in, 'Done' always lands on the gym page, never on an older check-in page left open underneath | Cannot tell | a change card already open | waits for answers R-835 (waits for your answers) | Shared | R-835 |
| 100 | Gym mates: Report and Block on a mate's page, then bios come back on both phones | Cannot tell | a change card already open | waits for answers R-868 (waits for your answers) | Shared | R-868 |
| 107 | Leads from the member app are sent once, thinly and unlabelled, because the lead path was built without retry, detail or a source label. | Cannot tell | S3 (smaller) | waits for answers R-818 (waits for your answers) | Shared | C-51 |

**Plus and the coach** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 27 | Release notes: up to 5 picked lines plus an optional 6th line "Stability improvements." from a flag; every place... | Weekly (pop-up) | a change card already open | waits for answers R-722 (waits for your answers) | Check | R-722 |
| 32 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | Weekly (payments) | a change card already open | waits for answers R-870 (waits for your answers) | Check | R-870 |
| 38 | MettleUp Plus can be bought on iPhone with Apple's in-app purchase, so the Plus/Basic split can go on for iPhone... | Weekly (payments) | a change card already open | in progress R-899 (in progress) | Check | R-899 |
| 40 | Plan page feel fixes found on iPhone that apply to both phones (free-month badge, what happens after the free month... | Weekly (badge) | a change card already open | waits for answers R-906 (waits for your answers) | Check | R-906 |
| 47 | Plus limits are checked separately in each screen and entry point. | Weekly (chart) | S3 (smaller) | waits for answers R-633 (waits for your answers) | Check | A-47 |
| 89 | The hidden AI coach can be switched back on without safety rules, a report button, an app-side delete confirm, a live number check or a... | Setup (privacy) | S3 (smaller) | waits for answers R-809 (waits for your answers) | Shared | A-33 |

**Notifications and pop-ups** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 31 | 0.81.0 What's new: owner's pick of 3 Dec 2026 (4 lines + Stability improvements) (small) | Weekly (What's new) | a change card already open | waits for answers R-867 (waits for your answers) | Shared | R-867 |
| 41 | The workout notification says why it paused, how long you trained, and what to do next ("Workout paused" / "No sets... | Weekly (notification) | a change card already open | waits for answers R-919 (waits for your answers) | Redo | R-919 |
| 42 | Next version's What's new draft: the owner's 5 picked lines (1, 3, 5, 10, 16) + Stability improvements (small) | Weekly (What's new) | a change card already open | in progress R-922 (in progress) | Shared | R-922 |
| 44 | Fixes are announced in What's new before they are proven on the phone that had the problem. | Weekly (What's new) | S3 (smaller) | waits for answers R-765 (waits for your answers) | Redo | A-62 |
| 57 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Weekly (badges) | S3 (smaller) | waits for answers R-799 (waits for your answers) | Check | D-57 |
| 59 | Full-screen pop-ups (phone update, watch update, free month) decide on their own when to show, so one hides or blocks another for good. | Weekly (pop-ups) | S3 (smaller) | waits for answers R-801 (waits for your answers) | Shared | C-69 |
| 65 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. (small) | Weekly (Notification) | S4 (smallest) | waits for answers R-807 (waits for your answers) | Check | A-69 |

**Start screen** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 76 | Splash screen blends with the gym logo | Setup (Splash) | your find | waits for answers R-697 (waits for your answers) | Redo | F261, O-31 |
| 77 | MettleUp logo and gym logo together at launch | Setup (logo) | your find | waits for answers R-697 (waits for your answers) | Redo | F262, O-32 |

### Watch app

**Watch and phone link** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 111 | Watch: no effort (RPE) question on warm-up sets, and the effort you pick must reach the phone | Every workout (effort) | your find, broken today | waits for answers R-689 (waits for your answers) | Redo | F226 |
| 112 | Watch: warm-up sets sync reliably with the phone | Every workout (warm-up sets) | your find, broken today | waits for answers R-666 (waits for your answers), R-689 (waits for your answers) | Redo | F245, O-01 |
| 122 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Every workout (effort) | S3 (smaller) | waits for answers R-822 (waits for your answers) | Redo | C-73 |
| 124 | The watch says what is new after it updates: a one-time 'New on your watch' card (up to 2 lines, one tap closes it)... | Weekly (What's new) | a change card already open | waits for answers R-723 (waits for your answers) | Redo | R-723 |
| 125 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Weekly (sync) | S3 (smaller) | waits for answers R-825 (waits for your answers) | Redo | D-54 |
| 127 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Setup (install) | S3 (smaller) | waits for answers R-825 (waits for your answers) | Redo | A-58 |

**Watch workout** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 113 | Heart rate keeps recording when the watch screen dims | Every workout (Heart rate) | your find, broken today | to fix | Redo | F224 |
| 114 | Watch: heart rate keeps being read while the screen is dim | Every workout (heart rate) | your find, broken today | waits for answers R-636 (waits for your answers) | Redo | F243, O-40 |
| 115 | Watch: the workout screen never leaves by itself | Every workout (workout screen) | your find, broken today | waits for answers R-636 (waits for your answers), R-666 (waits for your answers) | Redo | F244, O-05, O-40 |
| 116 | Watch: the tick works for warm-up sets typed by hand | Every workout (tick) | your find, broken today | waits for answers R-674 (waits for your answers), R-689 (waits for your answers) | Redo | F246, O-02 |
| 117 | Watch: steps on the left, heart rate on the right | Every workout (heart rate) | your find | waits for answers R-821 (waits for your answers) | Redo | F247, O-03 |
| 118 | Watch: ask for the drop set right after the main set's effort | Every workout (drop set) | your find | to fix | Redo | F248, O-04 |
| 119 | The watch's "needs MettleUp Plus" screen shows its whole message on every watch size and text size, and the locked... | Every workout (heart rate) | a change card already open | waits for answers R-730 (waits for your answers) | Redo | R-730 |
| 120 | Watch: an extra 'Next exercise' screen needs a tap before the member can log the first set of a new exercise | Every workout (the watch is worn for the workout) | a change card already open | waits for answers R-873 (waits for your answers) | Redo | R-873 |
| 121 | Untrue privacy and deletion lines in the member app made true (owner-approved words), the target box line shortened... | Every workout (target box) | a change card already open | in progress R-910 (in progress) | Redo | R-910 |
| 123 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. (small) | Every workout (the watch is worn for the workout) | S4 (smallest) | waits for answers R-824 (waits for your answers) | Redo | D-88 |
| 126 | The privacy notice (mettleup.fit/privacy, English and Hindi) is true for the iPhone app too | Setup (privacy) | a change card already open | waits for answers R-903 (waits for your answers) | Redo | R-903 |

### Admin app and HQ

**HQ dashboard** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 128 | A gym's plan, trial, branch and paid-until state is changed by many separate HQ and payment actions, each with its own logic. | Every workout (paid) | S2 (serious) | waits for answers R-826 (waits for your answers) | Shared | A-04 |
| 135 | Free-tier and paid limits have no early warning to MettleUp, so the first sign is a failure. | Every workout (paid) | S2 (serious) | waits for answers R-823 (waits for your answers) | Shared | D-15 |
| 178 | The welcome message to a new owner has no admin app address. | Weekly (message) | S3 (smaller) | to fix | Shared | C-89 |
| 181 | The open admin app and HQ ring and pop up through their own in-page code, which skips the alert settings, the device switch and the browser's... | Weekly (alert) | S3 (smaller) | to fix | Shared | C-40 |
| 186 | Terms acceptance is captured only once at join, never re-asked on change, not re-openable and not read by HQ. | Setup (Terms) | S3 (smaller) | waits for answers R-630 (waits for your answers) | Shared | D-65 |
| 191 | A background check forces sign-in when the session ends and throws away what was being typed. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | D-93 |
| 200 | Work that MettleUp must do by hand arrives through general boxes with no queue, kind or tool in HQ. | Cannot tell | S2 (serious) | to fix | Shared | C-11 |
| 218 | Un-pause sets a fixed status instead of restoring the gym's earlier one. | Cannot tell | S3 (smaller) | to fix | Shared | C-87 |
| 221 | The owner's access list and the HQ log read a fixed list of actions, so new kinds of look or change are left out. | Cannot tell | S3 (smaller) | to fix | Shared | D-58 |
| 229 | An admin or HQ tab left open keeps running the old version, because the page never checks for a new version. | Cannot tell | S3 (smaller) | to fix | Shared | C-53 |

**Admin: money and dues** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 129 | The money records have no refunded or reversed state. | Every workout (paid) | S2 (serious) | waits for answers R-826 (waits for your answers) | Shared | A-10 |
| 130 | Whether a payment is test or live is not carried with each payment. | Every workout (payment) | S2 (serious) | waits for answers R-826 (waits for your answers) | Shared | A-13 |
| 136 | Today's news stays gone after a very fast Money and back; admin tests close phones earlier tests left open (small) | Every workout (Today's) | a change card already open | waits for answers R-635 (waits for your answers) | Shared | R-635 |
| 138 | Admin app Dues list on a phone: the age reads 'due for 70 days', not a bare '70 days' (small) | Every workout (Dues) | a change card already open | waits for answers R-693 (waits for your answers) | Shared | R-693 |
| 143 | Receipts, WhatsApp messages and hints each work out their own amounts, dates and plan names instead of reading one shared calculation. | Every workout (Receipts) | S3 (smaller) | waits for answers R-859 (waits for your answers) | Shared | A-28 |
| 144 | Words about how people pay are fixed text on each screen instead of being read from the gym's one payment setting. | Every workout (desk) | S3 (smaller) | waits for answers R-851 (waits for your answers) | Shared | C-30 |
| 145 | Payment words in messages, invites and posters are fixed text and do not read the gym's online-pay switch or saved UPI ID. | Every workout (Payment) | S3 (smaller) | waits for answers R-851 (waits for your answers) | Shared | A-59 |
| 146 | GST is split only when a receipt is printed, never stored, so monthly totals and exports cannot show it. | Every workout (receipt) | S3 (smaller) | waits for answers R-836 (waits for your answers) | Shared | D-73 |
| 151 | Whether a plan has started, ended, been renewed or is still owed is worked out separately on each screen, so dues, renewals and endings disagree. | Every workout (dues) | S3 (smaller) | waits for answers R-852 (waits for your answers) | Shared | D-52 |
| 217 | Adding a GST number quietly makes every price GST-inclusive without telling the owner. | Cannot tell | S3 (smaller) | to fix | Shared | A-67 |

**Admin: assistant and AI** (8)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 131 | The assistant's add-member card does not recompute the joining fee when the plan changes. | Every workout (fee) | S2 (serious) | waits for answers R-827 (waits for your answers) | Shared | D-25 |
| 166 | Screens offer or promise things that were never built (a WhatsApp send, a trainer-teaches view, a limit-raise tool). | Weekly (offer) | S3 (smaller) | waits for answers R-631 (waits for your answers) | Shared | C-74 |
| 168 | The assistant history saves the AI's first suggestion instead of what the owner saved. | Weekly (history) | S3 (smaller) | waits for answers R-849 (waits for your answers) | Shared | A-66 |
| 182 | AI that writes offers or answers visitors is not told what it must not promise (body results, things the gym never wrote). (small) | Weekly (offers) | S4 (smallest) | to fix | Shared | A-70 |
| 192 | Personal data is put into outgoing AI requests, download files or browser storage with no shared filter that strips it. | Cannot tell | S2 (serious) | waits for answers R-861 (waits for your answers) | Shared | B-08 |
| 204 | Giving AI credits back is not tied to the task's real status, so a failed give-back leaves a task stuck and a worked task can still be refunded. | Cannot tell | S3 (smaller) | to fix | Shared | C-61 |
| 225 | Closing a sheet, panel or form, or a rewrite, throws away what was typed or spoken. | Cannot tell | S3 (smaller) | to fix | Shared | C-35 |
| 231 | The assistant's wallet check is not reset when the owner switches gym. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-90 |

**Admin: messages and alerts** (15)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 132 | The server accepts role-limited actions and values exactly as the admin app sends them. | Every workout (door) | S2 (serious) | waits for answers R-828 (waits for your answers) | Shared | A-15 |
| 137 | Admin app bell: every History card opens something you can see (F232, fix queue item 4) | Every workout (bell) | a change card already open | waits for answers R-687 (waits for your answers) | Shared | R-687 |
| 140 | A test message was left live in every gym's bell. | Every workout (bell) | S3 (smaller) | waits for answers R-831 (waits for your answers) | Shared | D-81 |
| 157 | One fixed message is used for several real situations (saved vs handed over, PIN vs code, preview vs saved, which folder). | Weekly (message) | S2 (serious) | waits for answers R-848 (waits for your answers) | Shared | C-06 |
| 158 | Help questions, team replies, alert sign-ups, quick buttons and the shop key are kept per browser or phone instead of per gym and person. | Weekly (alert) | S2 (serious) | waits for answers R-850 (waits for your answers) | Shared | C-08 |
| 163 | There is no single rule for whether a member can get an app pop-up. | Weekly (pop-up) | S2 (serious) | waits for answers R-853 (waits for your answers) | Shared | D-07 |
| 164 | Reminders and birthday wishes are assumed to reach the member's phone, with no check of Android's limits or whether the phone shows them. | Weekly (Reminders) | S2 (serious) | waits for answers R-855 (waits for your answers) | Shared | A-25 |
| 172 | Sends keep no per-member delivery or seen record, so owners, HQ and MettleUp cannot see who got or read a message. | Weekly (message) | S3 (smaller) | to fix | Shared | D-39 |
| 174 | Shown notifications and pop-ups have no 'close when the thing is done or changed' step. | Weekly (notifications) | S3 (smaller) | waits for answers R-854 (waits for your answers) | Shared | C-26 |
| 175 | There is no one rule that decides when a pop-up may ring (quiet hours, urgent kinds, the daily allowance, grouping edits). | Weekly (pop-up) | S3 (smaller) | to fix | Shared | C-39 |
| 176 | New-question and message alerts compare counts instead of ids, so a question that arrives just after another is answered makes no sound. | Weekly (message) | S3 (smaller) | to fix | Shared | B-37 |
| 177 | Screens and messages name menus, tabs and buttons by hand ('in Profile', 'tap Back up now'). | Weekly (messages) | S3 (smaller) | to fix | Shared | C-22 |
| 183 | Lines that promise a phone notification are written as always true, though delivery depends on the member's settings and the server path. (small) | Weekly (notification) | S4 (smallest) | to fix | Shared | C-94 |
| 210 | Putting a gym online copies once and does not send entries saved during the copy. | Cannot tell | S3 (smaller) | to fix | Shared | C-77 |
| 220 | Bulk work and page loads send requests one after another instead of in one batch. | Cannot tell | S3 (smaller) | to fix | Shared | D-61 |

**Admin: desk and check-in** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 133 | Pass visits do not store the pass company at check-in, so history is read from the member's current pass. | Every workout (check-in) | S2 (serious) | waits for answers R-829 (waits for your answers) | Shared | C-16 |
| 139 | Admin panel says '1 member', '1 day', '1 visit' (never '1 members'), and a member's renewal no longer adds a joining... | Every workout (fee) | a change card already open | waits for answers R-894 (waits for your answers) | Shared | R-894 |
| 141 | Door machine commands and uploads are fire-and-forget with no acknowledged queue. | Every workout (Door) | S3 (smaller) | to fix | Shared | D-53 |
| 142 | The nightly door update runs inside the admin app instead of on the server. | Every workout (door) | S3 (smaller) | waits for answers R-832 (waits for your answers) | Shared | C-79 |
| 148 | The entry-machine link was built before a trust design. | Every workout (entry-machine) | S3 (smaller) | to fix | Shared | A-48 |
| 149 | Server reads return the same answer to every caller instead of shaping it by who asks, so the desk or a stranger learns more than their role should. | Every workout (desk) | S3 (smaller) | to fix | Shared | B-36 |
| 170 | The booking sheet opens on the shown week even when it is over. | Weekly (week) | S3 (smaller) | waits for answers R-845 (waits for your answers) | Shared | C-85 |
| 196 | Member and gym status changes (leave, return, lapse, archive, pause, gym leaving) are not one state machine. | Cannot tell | S2 (serious) | to fix | Shared | A-11 |
| 205 | The rule that a member needs classes left is checked only on the screen, so the server books personal training with none left. | Cannot tell | S3 (smaller) | to fix | Shared | B-38 |
| 207 | Past pass visits read the member's current pass company instead of the one saved at the visit. | Cannot tell | S3 (smaller) | to fix | Shared | A-68 |

**Admin app** (39)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 134 | Pending items (requests, leads, prizes, stuck payments, questions) close only through their own button. | Every workout (payments) | S2 (serious) | waits for answers R-830 (waits for your answers) | Shared | D-10 |
| 147 | Who may see or do what (desk vs owner, branch access, pause rules) is decided screen by screen instead of from one permission rule. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-44 |
| 150 | Each report, tile and summary defines its own count (visits vs members, archived included, fee vs total, GST, partial weeks, cancel time). | Every workout (fee) | S3 (smaller) | waits for answers R-856 (waits for your answers) | Shared | A-29 |
| 152 | Offers, rewards and leaderboards count activity the server never verified. | Every workout (check-ins) | S3 (smaller) | to fix | Shared | A-43 |
| 155 | Disconnecting the shop does not close it on the server. | Weekly (shop) | S2 (serious) | waits for answers R-843 (waits for your answers) | Shared | C-14 |
| 160 | The nightly backup is not sized for growth, misses some tables and has never been restored for real. | Weekly (backup) | S2 (serious) | in progress R-844 (in progress) | Shared | D-19 |
| 162 | The same number (active members, ending this week, kg lifted, week goal, batch count) is counted separately on each screen, file and summary. | Weekly (week) | S2 (serious) | waits for answers R-856 (waits for your answers) | Shared | C-05 |
| 167 | Old What's new and update notes are never retired or re-checked, so they name old pages, describe things backwards and contradict each other. | Weekly (What's new) | S3 (smaller) | waits for answers R-847 (waits for your answers) | Shared | A-45 |
| 169 | Screens and saves recompute from the whole history on every open, tick or save instead of keeping running totals, and nothing times this against... | Weekly (history) | S3 (smaller) | waits for answers R-857 (waits for your answers) | Shared | D-29 |
| 171 | The quick-buttons sheet lists rows in a fixed order, ignoring the chosen order. | Weekly (order) | S3 (smaller) | waits for answers R-846 (waits for your answers) | Shared | C-84 |
| 173 | Ideas, nudges and cards do not read the shared record of what was already sent, automated or finished, so they offer the same action again. | Weekly (offer) | S3 (smaller) | waits for answers R-860 (waits for your answers) | Shared | D-40 |
| 179 | Lists and searches stop at a fixed cap without saying so, because the cap is set per query with no shared 'and N more' pattern. | Weekly (searches) | S3 (smaller) | to fix | Shared | C-56 |
| 187 | Some gym choices (set-up ticks, language) are kept in the browser, not with the gym on the server, so a new device or address loses them. | Setup (set-up) | S3 (smaller) | to fix | Shared | A-63 |
| 188 | PIN set, change and sign-in each carry their own rules and words, so a saved PIN can be followed by a wrong error and a change lock does not grow. | Setup (PIN) | S3 (smaller) | to fix | Shared | C-55 |
| 189 | Picture storage rules and upload tickets are not tied to one gym or to published pages. | Setup (logo) | S3 (smaller) | to fix | Shared | A-50 |
| 190 | The anti-robot box value is not passed on in one of the PIN reset paths. (small) | Setup (PIN) | S4 (smallest) | to fix | Shared | C-98 |
| 193 | Personal training packs are stored as membership plans and not linked to trainers, so plan readers count them and trainers never hear of them. | Cannot tell | S2 (serious) | to fix | Shared | D-18 |
| 194 | Facts are read from free-text names (plan names, friend names, exercise names) instead of fixed ids. | Cannot tell | S2 (serious) | waits for answers R-842 (waits for your answers) | Shared | A-22 |
| 198 | Screens ship before the server part they call exists live, so a missing server piece reads as 'switched off' or a feature that does nothing. | Cannot tell | S2 (serious) | to fix | Shared | D-23 |
| 199 | Each screen writes its own 'contact MettleUp / tell your gym' line, often with no number, link or fallback. | Cannot tell | S2 (serious) | to fix | Shared | C-03 |
| 201 | Two Apple review fixes for the first iPhone release: gym mates no longer see each other's bio, and both help boxes... | Cannot tell | a change card already open | waits for answers R-862 (waits for your answers) | Check | R-862 |
| 202 | Owner panel: a support-access window that opened and closed in the same minute reads '10:00-10:00' (small) | Cannot tell | a change card already open | waits for answers R-877 (waits for your answers) | Shared | R-877 |
| 203 | The demo gym re-implements real gym rules in its own fake layer, so its counts, limits and approvals drift from the real gym. | Cannot tell | S3 (smaller) | to fix | Shared | C-49 |
| 206 | The gym Pro pack switch is off and, when on, is enforced only on new rows and on the device. | Cannot tell | S3 (smaller) | to fix | Shared | A-54 |
| 208 | The friend-reward already-given check is keyed on the friend's name, not the enquiry. | Cannot tell | S3 (smaller) | to fix | Shared | C-71 |
| 209 | Seen marks, ticks, language and notes are kept in one browser or phone instead of on the server, so other devices disagree. | Cannot tell | S3 (smaller) | to fix | Shared | D-42 |
| 212 | When a feature is switched off, retired or renamed, its code paths, buttons and stored names stay behind with no gate. | Cannot tell | S3 (smaller) | to fix | Shared | A-46 |
| 213 | Counts are glued to a fixed plural word ('1 days', '1 members'), because there is no shared plural helper. | Cannot tell | S3 (smaller) | to fix | Shared | C-43 |
| 214 | Form errors, limits and reasons are shown in a top banner, a placeholder, a stale warning or not at all, instead of at the field. | Cannot tell | S3 (smaller) | to fix | Shared | C-33 |
| 215 | Some records can only be added, never edited or closed (a staff job name, a branch). | Cannot tell | S3 (smaller) | to fix | Shared | C-60 |
| 216 | Branding previews only the dark look. | Cannot tell | S3 (smaller) | to fix | Shared | D-78 |
| 222 | Help articles are written by hand apart from the screens and the help check covers only some folders, so help lags, contradicts or skips live features. | Cannot tell | S3 (smaller) | to fix | Shared | C-21 |
| 223 | Greyed-out controls show no reason, because there is no shared disabled-with-reason control. | Cannot tell | S3 (smaller) | to fix | Shared | D-41 |
| 224 | Controls are sized one by one, so many fall under the 44/48-point finger size the apps already set as a rule. | Cannot tell | S3 (smaller) | to fix | Shared | C-23 |
| 226 | Hand-made pick-one lists, toggles and folds lack the proper roles, open/closed state and arrow keys, because there is no shared choice component. | Cannot tell | S3 (smaller) | to fix | Shared | C-36 |
| 227 | Lists stop at a fixed newest-N with no paging, so counts and older items are cut off. | Cannot tell | S3 (smaller) | to fix | Shared | D-63 |
| 230 | Whole surfaces and screens (HQ, the phone app, the assistant, signed-out and newer panel pages) are left out of the automatic accessibility check. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-91 |
| 233 | Long lists draw every row and pictures are drawn full size, with no virtualising or small previews. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-86 |
| 234 | Old ForgeAI assets and generic icons are still shipped, because no check lists the brand assets in use. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-85 |

**Admin: members and gym** (15)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 153 | Admin panel: switching gym without reloading may show the old gym's Quick buttons order | Weekly (order) | your find, broken today | to fix | Shared | F334 |
| 154 | Admin panel exercise picker: does not put the common moves first like the app | Weekly (week) | your find, broken today | to fix | Shared | F338 |
| 156 | Import reads a plan's length from the first number in its name. | Weekly (Import) | S2 (serious) | waits for answers R-842 (waits for your answers) | Shared | C-15 |
| 159 | There is no single list of every table and file that holds a person's or gym's data. | Weekly (photos) | S2 (serious) | waits for answers R-632 (waits for your answers) | Shared | A-05 |
| 161 | Excel import does not record what it changed in existing members (prices, filled details, app links, measurements). | Weekly (import) | S2 (serious) | waits for answers R-842 (waits for your answers) | Shared | A-24 |
| 165 | Members can report or hide a gym mate (profile and leaderboard); the gym owner sees and acts on reports in the admin... | Weekly (profile) | a change card already open | waits for answers R-905 (waits for your answers) | Shared | R-905 |
| 180 | Logos, page photos, product photos and profile text go out to members with no rights or consent line and no report or hide step. | Weekly (photos) | S3 (smaller) | to fix | Shared | A-49 |
| 184 | Admin app Members: people who joined only in the app show in All members with an 'Only in the app' tag, and every... | Setup (joined) | a change card already open | waits for answers R-779 (waits for your answers) | Shared | R-779 |
| 185 | Reinstalling the member app no longer makes a second member in the admin panel: the same person joins up by... | Setup (installing) | a change card already open | waits for answers R-914 (waits for your answers) | Shared | R-914 |
| 195 | Copies of gym data kept on staff browsers and phones have no end date and are not wiped when the person is removed or signs out. | Cannot tell | S2 (serious) | waits for answers R-632 (waits for your answers) | Shared | A-23 |
| 197 | 'Stopped coming' counting ignores freezes, approved pauses, closed days and a new plan start, and is written by more than one rule. | Cannot tell | S2 (serious) | to fix | Shared | D-13 |
| 211 | Only the top branch list checks for unsent entries before switching. | Cannot tell | S3 (smaller) | to fix | Shared | C-76 |
| 219 | Branch-level and gym-level settings are not clearly scoped, so a change hits one branch only or a member is blocked at others. | Cannot tell | S3 (smaller) | to fix | Shared | D-71 |
| 228 | Some ways of adding a member never ask for fields that later features need (birthday, body figure). | Cannot tell | S3 (smaller) | to fix | Shared | D-59 |
| 232 | The card draws its heading only once the member app is on. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-96 |

### Server

**Server** (31)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 235 | The gym's MettleUp plan state (waiting payment, plan switch, end reminder, open pay links) is decided in several places tied to online checkout. | Weekly (payment) | S2 (serious) | waits for answers R-826 (waits for your answers) | Shared | C-12 |
| 236 | Events that need someone to act (a booking change, a payment decision, an unanswered question, a waiting join, a stopped copy) have no alert. | Weekly (payment) | S2 (serious) | to fix | Shared | C-10 |
| 237 | Sign-ins and keys have no expiry and cannot be ended from the server, and the phone session sits in backed-up storage. | Weekly (shop) | S3 (smaller) | to fix | Shared | A-42 |
| 238 | The server keeps a history of receipt changes that no screen ever shows the owner. | Weekly (history) | S3 (smaller) | to fix | Shared | B-39 |
| 239 | Automatic and system messages draw from the gym's own daily member-message cap. | Weekly (messages) | S3 (smaller) | to fix | Shared | D-75 |
| 240 | What's new notes are written by hand with no check against the real behaviour or the app they ship in. | Weekly (What's new) | S3 (smaller) | to fix | Shared | C-70 |
| 241 | The pop-up sender sends a fixed number per minute, so big gyms wait and late pop-ups are dropped. | Weekly (pop-up) | S3 (smaller) | to fix | Shared | D-74 |
| 242 | The backup's own safety (one consistent moment, a separate place) is assumed rather than built and checked. | Weekly (backup) | S3 (smaller) | to fix | Shared | C-62 |
| 243 | The nightly backup is a full readable copy, including secrets and PIN fingerprints, with no separate key and no record of who looks at it. | Weekly (backup) | S3 (smaller) | to fix | Shared | A-60 |
| 244 | Restoring a backup brings back members who deleted their account since it was taken, and nothing re-deletes them. | Weekly (backup) | S3 (smaller) | waits for answers R-632 (waits for your answers) | Shared | B-40 |
| 245 | Owner settings (AI limits, trial, offers, language, message calm, alerts, defaults) are read separately by each feature or hard-coded. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-44 |
| 246 | Pop-up sends assume success (the address is cleared, the summary claimed, the renewed address ignored) instead of confirming hand-over. (small) | Weekly (Pop-up) | S4 (smallest) | to fix | Shared | C-93 |
| 247 | Reply pop-ups put the message words on the lock screen. (small) | Weekly (pop-ups) | S4 (smallest) | to fix | Shared | C-101 |
| 248 | Keep-for limits promised in the notice are left to chance: some deletes only run when someone opens a screen and many tables have no clean-up at all. | Setup (notice) | S2 (serious) | in progress R-944 (in progress) | Shared | A-08 |
| 249 | Deleting a gym, a member leaving and Erase each list by hand what to remove. | Setup (Erase) | S2 (serious) | waits for answers R-632 (waits for your answers) | Shared | C-04 |
| 250 | Emergency access to a gym's records was built without matching the owner-facing promise or telling the owner. | Setup (consent) | S2 (serious) | to fix | Shared | C-13 |
| 251 | A gym's join code is the only thing needed to join its member app, yet it is shown on the public page and has no wrong-try limit. | Setup (join) | S3 (smaller) | to fix | Shared | A-61 |
| 252 | HQ's AI limit form sends whole defaults instead of what was changed, so a blank box becomes 0 and trial limits are overwritten. | Setup (trial) | S3 (smaller) | to fix | Shared | C-66 |
| 253 | Gym pause, unpaid lock, Pro and Plus locks and page-off are checked screen by screen, so new screens and server paths miss them. | Setup (Plus) | S3 (smaller) | to fix | Shared | D-31 |
| 254 | Invite links have no iPhone path that keeps the gym. (small) | Setup (Invite) | S4 (smallest) | to fix | Check | D-91 |
| 255 | New rules apply only to new records, with no backfill for existing members or data. | Cannot tell | S2 (serious) | to fix | Shared | D-16 |
| 256 | Rate limits and AI caps are one shared bucket per day, gym or whole product with no per-caller limit, and some endpoints answer anyone. | Cannot tell | S2 (serious) | to fix | Shared | A-03 |
| 257 | The data agreement promises every look at a gym's records is recorded and shown, but direct database reads, master-key reads and reads past a cap... | Cannot tell | S2 (serious) | to fix | Shared | A-19 |
| 258 | Jobs and lists work only on a fixed recent window, so items older than it, including ones missed during an outage, quietly vanish. | Cannot tell | S2 (serious) | in progress R-945 (in progress) | Shared | D-20 |
| 259 | Outage and key notes are posted in a public place. | Cannot tell | S3 (smaller) | to fix | Shared | C-82 |
| 260 | Database links and filters have no index and the database check never asks for index advice, so reads scan whole tables. | Cannot tell | S3 (smaller) | to fix | Shared | D-37 |
| 261 | Nightly jobs, keys, outside services and devices can stop working with only a hidden log line. | Cannot tell | S3 (smaller) | to fix | Shared | C-24 |
| 262 | Sends are marked done when they are handed over, not when they really succeed, so failures are never retried and screens say 'sent' too early. | Cannot tell | S3 (smaller) | to fix | Shared | D-43 |
| 263 | How many AI credits a task costs and when they come back is decided by the app or web caller, not by the server's ledger. | Cannot tell | S3 (smaller) | to fix | Shared | A-41 |
| 264 | AI spend is counted in some places and not others, so the monthly cost is wrong. | Cannot tell | S3 (smaller) | to fix | Shared | D-60 |
| 265 | HQ writes the Log line before the change is checked and saved. | Cannot tell | S3 (smaller) | to fix | Shared | C-75 |

### Website and store listing

**Website and store listing** (8)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 266 | Play listing draft still promises a ticking workout notification | Every workout (ticking) | your find, broken today | to fix | Shared | F331 |
| 267 | Hiding names and numbers before sending to the AI is done separately in each call. | Weekly (import) | S2 (serious) | waits for answers R-861 (waits for your answers) | Shared | A-21 |
| 268 | Website, store listing and join-page claims about product behaviour are written by hand and not re-checked when a feature changes or is retired. | Weekly (backup) | S2 (serious) | waits for answers R-631 (waits for your answers) | Shared | A-12 |
| 269 | A free plan still offers online pay of zero rupees. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-82 |
| 270 | The owner site offers in-person setup with no area limit. | Weekly (offers) | S3 (smaller) | to fix | Shared | C-78 |
| 271 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | Cannot tell | S2 (serious) | to fix | Check | A-16 |
| 272 | AI credit rules are typed by hand into the website, help, HQ and credits sheet instead of read from one price table. | Cannot tell | S2 (serious) | to fix | Shared | A-14 |
| 273 | Raw request text is logged on parse errors, so personal data can land in the server log. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-92 |

## 2. Rare problems (an odd setting or moment) (67)

### Phone app

**Active workout** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 274 | Active workout: KG and REPS boxes go thin after the phone turns | Rare (landscape) | your find, broken today | waits for answers R-690 (waits for your answers) | Check | F284 |
| 275 | Exercise search at the largest text: only half the first result shows with the keyboard open (small) | Rare (largest text) | your find, broken today | to fix | Redo | F336 |
| 276 | Largest text: the "We added the exercises from your last empty workout" note pushes the reps box and tick below the bottom bar (small) | Rare (Largest text) | your find, broken today | to fix | Check | F337 |
| 288 | Workout screen: the running total wraps instead of ending in '...', the 'WORKOUT DURATION' caption steps aside once... | Rare (narrow window) | a change card already open | waits for answers R-705 (waits for your answers) | Check | R-705 |
| 289 | Every number box keeps each key a member types slowly: weight and reps in a live workout, a machine's speed, incline... | Rare (slow) | a change card already open | waits for answers R-709 (waits for your answers) | Shared | R-709 |
| 295 | Number boxes set their own limits, so some silently drop a too-big number and others accept impossible values. | Rare (too-big) | S3 (smaller) | to fix | Shared | C-50 |

**Profile, history and progress** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 277 | Profile photo does not come back after you install the app again | Rare (stalled) | your find, broken today | in progress R-912 (waits for your answers), R-917 (in progress) | Check | F325 |
| 301 | Charts, calendars, picked swatches, best sets and chat senders carry meaning only by colour, bar height, hover or touch, with no words or shape. | Rare (by colour) | S3 (smaller) | to fix | Shared | C-38 |
| 308 | Save my history writes typed names into spreadsheet cells as-is, so a name starting with = runs as a formula. (small) | Rare (formula) | S4 (smallest) | to fix | Shared | A-72 |
| 309 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. (small) | Rare (screen readers) | S4 (smallest) | to fix | Check | C-95 |

**Sign-in and joining** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 278 | Reinstalling the app no longer adds the member twice | Rare (stalled) | your find, broken today | to fix | Check | F319 |
| 286 | Consent, opt-outs and age are not recorded. | Rare (minors) | S2 (serious) | waits for answers R-630 (waits for your answers) | Check | A-20 |
| 290 | WhatsApp verify screens: two WhatsApp buttons at once, a faint waiting dot, repeated lines, no word when the check... | Rare (slow) | a change card already open | waits for answers R-876 (waits for your answers) | Shared | R-876 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 279 | Coach screen at large text: the question box and two buttons are cut off (small) | Rare (large text) | your find, broken today | to fix | Check | F333 |
| 280 | The coach mic works only while held, which a screen reader cannot do. (small) | Rare (screen reader) | S4 (smallest) | to fix | Check | C-99 |

**Across the app** (18)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 281 | When a read fails, the code falls back to a default (empty, zero, none, all clear, paid, not demo) that looks like a true answer. | Rare (fails) | S2 (serious) | waits for answers R-634 (waits for your answers) | Check | D-04 |
| 282 | Failures are caught and either shown as 'try again' or kept only on the device, with no shared reporter that writes a log line and sends it to... | Rare (Failures) | S2 (serious) | waits for answers R-634 (waits for your answers) | Check | D-03 |
| 283 | An action fails and the user is shown nothing, or is told it worked, because the failure path has no message. | Rare (fails) | S2 (serious) | waits for answers R-634 (waits for your answers) | Check | D-08 |
| 284 | A failed read or call is drawn as an ordinary state (empty, not found, offline, switched off, nothing to do). | Rare (failed) | S2 (serious) | waits for answers R-634 (waits for your answers) | Shared | C-02 |
| 285 | Browser and phone stores have no size budget or early warning, so a full device silently drops data. | Rare (size budget) | S2 (serious) | in progress R-947 (in progress) | Shared | D-14 |
| 287 | When the app cannot read or save, it first tries again quietly; a member sees a calm message only if that fails too... | Rare (cannot read) | a change card already open | waits for answers R-691 (waits for your answers) | Shared | R-691 |
| 292 | A save or action that fails is caught and dropped with no word to the person. | Rare (fails) | S3 (smaller) | waits for answers R-634 (waits for your answers) | Shared | C-28 |
| 293 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | Rare (presses them twice) | S3 (smaller) | to fix | Check | B-27 |
| 294 | Error, refusal and hint words live as strings no test reads, so the exact words members and staff see are never checked. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-14 |
| 296 | Screens pick their error words from one catch-all guess instead of the real kind of failure. | Rare (full store) | S3 (smaller) | to fix | Shared | D-30 |
| 297 | Failures the apps catch themselves (saves, imports, sign-in, native alerts, watch crashes) are shown calmly but never reach MettleUp. | Rare (Failures) | S3 (smaller) | waits for answers R-634 (waits for your answers) | Redo | C-25 |
| 298 | Outside calls are made with no time limit, so a stalled line leaves screens waiting for ever. | Rare (time limit) | S3 (smaller) | to fix | Shared | D-64 |
| 299 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | Rare (no year) | S3 (smaller) | to fix | Check | A-36 |
| 300 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | Rare (read out) | S3 (smaller) | to fix | Check | C-31 |
| 305 | Phone, watch, older phones and the server talk without telling each other their versions. | Rare (older phones) | S3 (smaller) | to fix | Check | C-46 |
| 306 | Deletes and repairs that touch several tables run as separate steps, so a close mid-way leaves data half gone. | Rare (mid-way) | S3 (smaller) | to fix | Shared | C-67 |
| 307 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | Rare (big font) | S3 (smaller) | to fix | Check | D-48 |
| 310 | One-time repairs and import markers depend on reads that can fail and leave no trace, so repairs rerun, fail silently or delay start-up. (small) | Rare (fail) | S4 (smallest) | to fix | Shared | D-87 |

**Notifications and pop-ups** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 291 | What's new dates are stored without a year, so new-feature dots come back a year later. | Rare (without a year) | S3 (smaller) | waits for answers R-703 (waits for your answers) | Shared | B-41 |
| 302 | Each alert sets its own sound, vibration, channel importance and watch buzz. | Rare (OEM) | S3 (smaller) | to fix | Check | C-27 |
| 303 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | Rare (screen reader) | S3 (smaller) | to fix | Check | C-58 |

**Settings, backup and erase** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 304 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | Rare (Do Not Disturb) | S3 (smaller) | to fix | Check | D-51 |

### Watch app

**Watch workout** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 311 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Rare (bigger text) | S3 (smaller) | to fix | Redo | C-47 |
| 312 | The watch keeps the last heart rate when the sensor says off-wrist. | Rare (off-wrist) | S3 (smaller) | to fix | Redo | C-80 |
| 313 | Start-up recovery ignores a rest that ended seconds before. (small) | Rare (seconds before) | S4 (smallest) | to fix | Redo | C-100 |

### Admin app and HQ

**Admin app** (13)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 314 | Public or anonymous paths have no per-caller or total cap, or their cap switches off quietly when its store fails. | Rare (fails) | S2 (serious) | to fix | Shared | D-22 |
| 317 | Writes carry no once-only request id and taps are not guarded. | Rare (lost answer) | S2 (serious) | in progress R-946 (in progress), R-948 (waits for your answers, covers part of it) | Shared | D-09 |
| 319 | Sideways-scrolling rows hide items off the edge with no scroll bar, arrow or wrap. | Rare (Sideways) | S3 (smaller) | to fix | Shared | C-65 |
| 320 | Saves have no request id, version check or single-step write, so double taps, dropped connections and two desks at once save twice or undo each other. | Rare (double taps) | S3 (smaller) | to fix | Shared | A-34 |
| 322 | Form checks and refusal words on phone, panel and web forms are scattered per screen, so tests type only good values. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-10 |
| 325 | Pages ship as one big download with blocking fonts and late pictures, and nothing checks page speed on a phone. | Rare (fonts) | S3 (smaller) | to fix | Shared | D-45 |
| 326 | Hinglish covers only the screens whose words were wrapped in the language lookup, and nothing fails when a new line is left unwrapped or a... | Rare (Hinglish) | S3 (smaller) | to fix | Shared | C-19 |
| 327 | Dates and times use whatever clock is to hand (device clock, UTC, a 05:30 reset), because there is no shared India-day and server-time helper. | Rare (clock) | S3 (smaller) | to fix | Shared | C-42 |
| 328 | Date maths assumes an easy calendar: month-end starts lose days, festival lists end silently, and kept answers use the save day. | Rare (month-end) | S3 (smaller) | to fix | Shared | A-57 |
| 329 | Each input box parses numbers, phones and text itself, so Hindi digits, 'Rs.', decimal points, +91 and spaces are handled differently or wrongly. | Rare (Hindi digits) | S3 (smaller) | to fix | Shared | D-34 |
| 330 | Icon buttons, card buttons, boxes and rows get no spoken name, or one that differs from what is shown. | Rare (spoken name) | S3 (smaller) | to fix | Shared | C-20 |
| 331 | Custom boxes and buttons wipe or recolour the keyboard focus ring instead of using one shared focus style. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-45 |
| 335 | The India-day and date rules are written out by hand in many places, some on the device or world clock. (small) | Rare (clock) | S4 (smallest) | to fix | Shared | D-83 |

**Admin: money and dues** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 315 | Whether a payment link or fee ask is open, paid online, expired, cancelled or failed is not one record every screen reads. | Rare (failed) | S2 (serious) | to fix | Shared | A-09 |
| 316 | Cash taken on a desk without internet that the server later refuses (or never receives) has no proper state. | Rare (without internet) | S2 (serious) | to fix | Shared | A-18 |
| 323 | An offline or not-yet-confirmed receipt is handled differently on each payment screen, so one shows no receipt number and another lets it be sent. | Rare (offline) | S3 (smaller) | to fix | Shared | C-72 |

**HQ dashboard** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 318 | R-630 slice C (next release): desk 'No offers' mark, Add-member under-18 rule, gym terms version 2026-11-14, HQ... | Rare (under-18) | a change card already open | waits for answers R-864 (waits for your answers) | Shared | R-864 |
| 332 | Sheets, panels and page changes do not move or hold keyboard focus, because each opens and closes itself without a shared focus-trap helper. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-41 |
| 333 | Colour tokens are picked without a contrast check, so some words and badges are too faint in light or dark look. | Rare (contrast) | S3 (smaller) | to fix | Shared | C-48 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 321 | The desk's offline queue does not handle final refusals, cancels with no answer, or weak lines, and buttons are not greyed offline. | Rare (offline) | S3 (smaller) | to fix | Shared | D-56 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 324 | There is no rule that every gym-scoped call gets a test proving another gym or member is refused, and the read-everything test checks empty tables. | Rare (refused) | S3 (smaller) | to fix | Shared | A-30 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 334 | A spoken request that fails still uses up speaking time. (small) | Rare (fails) | S4 (smallest) | to fix | Shared | D-89 |

### Server

**Server** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 336 | Automatic jobs, senders and outside services have no heartbeat the outage alarm checks, and some health checks answer 'fine' when they cannot read. | Rare (cannot read) | S2 (serious) | to fix | Shared | D-06 |
| 337 | Server data grows with no per-gym size budget and no scheduled cleanup, so one gym or old data can fill the free database or store. | Rare (size budget) | S2 (serious) | to fix | Shared | D-12 |
| 338 | Server functions' refusals and edge cases are never listed, so database tests cover only the accepted case. | Rare (refusals) | S3 (smaller) | to fix | Shared | B-17 |
| 339 | The app's update check and update notes read GitHub, not the store the member installed from. | Rare (stalled) | S3 (smaller) | to fix | Shared | D-76 |
| 340 | The alerts key request to HQ has no time limit, so a slow HQ hangs it. (small) | Rare (time limit) | S4 (smallest) | to fix | Shared | B-42 |

## 3. Behind the scenes (no member sees it directly) (57)

### Phone app

**Across the app** (17)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 341 | Privacy promises are written in words but no shared test watches what actually leaves or shows. | Behind the scenes (test) | S2 (serious) | waits for answers R-631 (waits for your answers) | Shared | B-03 |
| 343 | Some tests pass while the feature is broken. | Behind the scenes (tests) | S2 (serious) | to fix | Redo | B-04 |
| 344 | After-workout card: one fixed line that never changes from workout to workout (F304), locked by a test (small) | Behind the scenes (test) | a change card already open | waits for answers R-787 (waits for your answers) | Shared | R-787 |
| 346 | Test gyms only: a 'Remove test member' button on a member's page removes that person completely from the gym, so the... | Behind the scenes (Test) | a change card already open | in progress R-915 (in progress) | Shared | R-915 |
| 347 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | Behind the scenes (before release) | S3 (smaller) | to fix | Redo | A-44 |
| 349 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | Behind the scenes (Tests) | S3 (smaller) | to fix | Check | B-16 |
| 351 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | Behind the scenes (register of) | S3 (smaller) | to fix | Check | A-31 |
| 356 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | Behind the scenes (launch checklist) | S3 (smaller) | to fix | Check | A-39 |
| 357 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Check | B-11 |
| 360 | Pages read their data once and no test changes the data while they are open, so stale numbers after an add, delete or payment go unnoticed. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-20 |
| 361 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | Behind the scenes (test) | S3 (smaller) | to fix | Check | D-28 |
| 362 | There is no dead-code check, so unused and switched-off code, some kept alive only by its own tests, piles up. | Behind the scenes (dead-code) | S3 (smaller) | to fix | Shared | D-27 |
| 364 | Small rules and helpers are copied by hand into several files and have drifted apart. | Behind the scenes (copied by hand into several files) | S3 (smaller) | to fix | Check | D-36 |
| 365 | The list of live features and the 'not live' notes are kept by hand. | Behind the scenes (live features) | S3 (smaller) | to fix | Shared | C-29 |
| 366 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | Behind the scenes (tested) | S3 (smaller) | to fix | Check | B-09 |
| 367 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Check | D-47 |
| 368 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. (small) | Behind the scenes (Tests) | S4 (smallest) | to fix | Check | D-84 |

**Settings, backup and erase** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 342 | Backup and bring-back are tested as separate words and steps, never as one round trip. | Behind the scenes (tested) | S2 (serious) | waits for answers R-632 (waits for your answers) | Check | B-07 |
| 352 | Settings are read once at start and no test flips them on and off (or while a screen is open) and checks the effect. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-28 |
| 358 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | Behind the scenes (Nothing checks) | S3 (smaller) | to fix | Check | A-38 |
| 363 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | Behind the scenes (Backlog) | S3 (smaller) | to fix | Check | A-27 |

**Notifications and pop-ups** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 345 | QA builds only: a test link that shows the REAL next What's new lines on the update screen (proof for R-867) (small) | Behind the scenes (test) | a change card already open | waits for answers R-875 (waits for your answers) | Shared | R-875 |
| 350 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | Behind the scenes (test) | S3 (smaller) | to fix | Redo | B-23 |
| 353 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | Behind the scenes (Crash reporting) | S3 (smaller) | to fix | Redo | D-67 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 348 | Gym-scoped data on the phone (logo, look, kept plan, hours, sync, what is sent) has no single owner, and no test moves a member from gym A to gym B. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-33 |
| 359 | Things decided or called worth building (teen accounts, QR location check, class booking) sit in the backlog with no owner, date or parked decision. | Behind the scenes (backlog) | S3 (smaller) | to fix | Shared | A-55 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 354 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | Behind the scenes (test) | S3 (smaller) | to fix | Check | B-25 |
| 355 | MettleUp Plus is built but its launch rules were never decided and written down. | Behind the scenes (never decided) | S3 (smaller) | to fix | Check | A-40 |

### Watch app

**Watch workout** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 369 | Watch lock cloud test (test only, no app change): a phone on Basic starts a workout and the watch keeps it; the... | Behind the scenes (test) | a change card already open | waits for answers R-724 (waits for your answers) | Redo | R-724 |

**Watch and phone link** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 370 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Behind the scenes (tests) | S3 (smaller) | to fix | Redo | B-22 |

### Admin app and HQ

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 371 | The admin panel and HQ have logic tests but no rule that every page, sheet, card and button is opened and pressed in a browser test. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-01 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 372 | Screen and server tests sign in as the owner only; there is no shared way to replay them as front desk, trainer, staff, demo or a member who left. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-02 |

**Admin app** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 373 | The sales demo's pretend server is never exercised by pressing buttons, so its acted-out actions, refusals, badges and reset are unchecked. | Behind the scenes (sales demo) | S3 (smaller) | to fix | Shared | B-34 |
| 374 | Nothing simulates the app being closed, restarted, updated, reloaded or restored part-way, so recovery paths are never run. | Behind the scenes (Nothing simulates) | S3 (smaller) | to fix | Shared | B-19 |
| 376 | Rules trim, cut or leave out what a person typed or chose without saying so, and tests lock that silence in. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-35 |
| 377 | The written journeys and the tests are kept separately and nothing ties a test's expectation to an agreed rule. | Behind the scenes (written journeys) | S3 (smaller) | to fix | Shared | B-12 |
| 379 | No product usage events are recorded anywhere central. | Behind the scenes (usage events) | S3 (smaller) | to fix | Shared | D-35 |
| 380 | Help articles quote buttons and questions by hand and nothing checks them against the screens. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Shared | A-52 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 375 | Test gyms have one branch, so anything that changes with two or more branches (tiles, imports, timings, PINs, visitors) is never tried. | Behind the scenes (Test) | S3 (smaller) | to fix | Shared | B-24 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 378 | Panel tests use a fake server that always answers, so failed saves, no internet, empty lists, loading and not-online states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-13 |

### Server

**Server** (17)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 381 | Tests run at one fixed moment, so expiry windows, day limits, midnight in India, keep times and 'after N days' rules are never exercised. | Behind the scenes (Tests) | S2 (serious) | to fix | Shared | B-05 |
| 382 | Server change files say by hand whether they are live, and nobody updates them after they are applied. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | A-56 |
| 383 | Database change files are not safe to run again and the live state is not checked against them, so re-running an old step undoes later ones. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | C-52 |
| 384 | Cloud run setup is copied by hand into each run, so fixes and versions drift. | Behind the scenes (Cloud run) | S3 (smaller) | to fix | Shared | D-72 |
| 385 | Alerts, bell lines, pop-ups and phone notifications are built in many places with no shared test of who gets them, what they say, where they open... | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-15 |
| 386 | Server functions and HQ routes are added without a rule that each has a database or route test. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-18 |
| 387 | Nightly clean-ups, scheduled runs and automatic starts are tested, if at all, on one row and only when every step works. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-31 |
| 388 | The public gym-server addresses and relay pass-through are tested only for their main page, not headers, unknown addresses or upgrades. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-32 |
| 389 | Tests start from an empty database and a single fresh path, never from last version's data, re-runs, passing time or every payment company. | Behind the scenes (Tests) | S3 (smaller) | to fix | Shared | A-53 |
| 390 | Cloud build runs pull outside code by moving versions, paste typed inputs into commands, have unlimited access passes and print account details to... | Behind the scenes (Cloud build) | S3 (smaller) | to fix | Shared | A-51 |
| 391 | The release and CI workflows' safety stops are written as workflow text with no self-test run on every push. | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | B-21 |
| 392 | CI checks can show green while testing nothing (skipped, warn-only, re-run, never triggered). | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | D-49 |
| 393 | The release checks prove only one path (last release, stock emulator, GitHub copy, phone without watch, one deploy order). | Behind the scenes (release checks) | S3 (smaller) | to fix | Shared | C-34 |
| 394 | Daily and hourly caps (questions, orders, messages, codes, crash reports, help) are each counted their own way and no test fills a cap to its edge. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-26 |
| 395 | Privileged actions write log rows but tests never read them back, and one action writes none. | Behind the scenes (log rows) | S3 (smaller) | to fix | Shared | B-29 |
| 396 | The feature map and set-up notes are hand-kept, not read from live state, so they say things are off or waiting that are live. | Behind the scenes (feature map) | S3 (smaller) | to fix | Shared | D-33 |
| 397 | The service rests on one person's accounts, domains and single-copy keys with no written way back, so losing one account or key breaks the service. | Behind the scenes (one person's accounts) | S3 (smaller) | to fix | Shared | C-18 |

## 4. Your features and ideas (not problems) (18)

### Phone app

**Routines and plans** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 398 | Guided tours for new users | Weekly (routine) | feature | to fix | Shared | F260, O-19 |

**Notifications and pop-ups** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 399 | Automatic payment reminders | Weekly (payment) | feature | to fix | Redo | F271, O-26 |

**Profile, history and progress** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 400 | Member photo required, face check only warns | Weekly (photo) | feature | to fix | Check | F272, O-38 |
| 406 | Member profile shows if the member uses the app | Rare (stalled) | feature | to fix | Check | F268, O-23 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 401 | Start with Google only and hide the Gym tab for people without a gym | Weekly (Gym tab) | idea | to fix | Check | F263, O-37 |
| 405 | A person who is a member of more than one gym | Rare (more than one gym) | feature | to fix | Shared | F264, O-18 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 402 | One QR code on the door for check-in and install | Setup (QR) | feature | to fix | Redo | F273, O-39 |

**Across the app** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 403 | Shared links carry only the app link | Cannot tell | feature | to fix | Shared | F275, O-28 |
| 404 | Link with calorie apps like Lose It | Cannot tell | idea | to fix | Shared | F278, O-33 |

### Admin app and HQ

**Admin: money and dues** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 407 | A count badge on the Dues tab | Every workout (Dues) | feature | waits for answers R-692 (waits for your answers) | Shared | F267, O-22 |

**Admin: members and gym** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 408 | Pause (vacation mode) controlled by the gym owner | Weekly (offers) | feature | to fix | Shared | F265, O-20 |
| 409 | Member search in the admin panel | Weekly (search) | feature | to fix | Shared | F266, O-21 |
| 410 | The gym sees a member's workouts only with their OK | Weekly (history) | feature | to fix | Shared | F269, O-24 |

**Admin app** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 411 | Admin panel refreshes every three seconds | Weekly (refreshes) | feature | to fix | Shared | F270, O-25 |

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 412 | HQ is told of feedback and enquiries, with automatic replies | Cannot tell | feature | to fix | Shared | F274, O-27 |

### Server

**Server** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 413 | Research TLA+ for finding logic bugs | Weekly (search) | idea | to fix | Shared | F279, O-35 |

### Website and store listing

**Website and store listing** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 414 | A watch picture on the Play listing | Cannot tell | feature | to fix | Shared | F276, O-29 |
| 415 | A 20 to 30 second promo video | Cannot tell | feature | to fix | Shared | F277, O-30 |

## Closed (16)

- A-02: closed by card R-653
- A-64: closed by card R-725
- C-01: closed by card R-653
- C-54: closed by card R-728
- D-01: closed by card R-667
- D-24: closed by card R-763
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

## Not placed (30)

- R-755 Project Tracker gets a 6th tab, Review approval: every Fix Approvals item, a comment box and an Approve button that marks it ready for release: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-756 Database tests: the pass-members test's monthly plan is dated from today, so it never expires and the CI database step goes green again: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-776 Project Tracker, Release approval tab: an 'Overall fix status' section at the very top, counted from the fix list at every rebuild: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-777 Project Tracker, Release approval: the pop-up note after Approve gets an Undo button: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-778 Project Tracker, Release approval: every item says Before, Problem, Fix; jump buttons show what he did; Claude's reply under his comment: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-789 Admin and website build stops: Google Fonts now sends a new font file address: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-790 Ranked fix list shows items as free when an open card lists them under sub_families: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-863 Release card check blocks only cards with code in this release that still owe a check before the store step: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-874 F311: test runs stop failing because the test itself is wrong: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-882 Both phones, same journeys: a machine check that every member or gym journey that differs on iPhone has the owner's yes by name: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-883 Phone test UA2 (owner size): wait for the paused header, then scroll to the 'Paused at' line: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-884 Phone test runs label every red themselves (APP BUG / WRONG TEST / CLOUD MACHINE), retry a flaky flow once, rerun cloud faults, and even out the shards...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-885 Release gate: a phone-test-only fix finishes a red round with a partial run; phone flows are tried the day they change; version bumps start the gate's runs...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-886 Phone tests: every check on a scrolling page scrolls first (bare-check baseline 353 -> 0), and the lint then refuses any bare check: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-887 Test system T-14, T-06, T-08: no-code pushes skip the heavy build check; browser tests settle before the clock moves and scroll before they check: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-889 Release approval tab: one card per problem, nothing above the jump numbers, seen and decided cards move to an archive: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-890 v0.81.0 red phone tests: journeys J4/J5 expect the desk's Yes to have checked the member in already; part u731 keeps alarm evidence; release gate needs one...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-895 Test gates: (1) CI fails a push whose app or admin-app change a cross-role journey or phone flow checks, until those are updated or named as checked; (3) a...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-896 Test gate: phone flows that wait on alarm-driven screens wait for the real thing within the alarm's allowed window, and a lint refuses a shorter fixed wait: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-897 v0.81.0 release stopped: the watch's release unit tests do not compile (WatchNewsResourceTest reads a debug-only resource); main never compiled the release...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-898 Release speed: the release waits for its proof instead of failing, card proof on main counts, and the fast checks run before each commit; every No Gaps gate...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-900 The iPhone build reaches TestFlight from GitHub: the store build is signed for the App Store without needing a registered iPhone: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-913 Main is red: a silent catch in the routine-import screen (R-902 store-sample file check) breaks the R-634 catch guard: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-918 Main's cloud test check goes green again: two gym-link page tests and one join-form test follow the R-911 page as built, and two new Play install-link...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-927 A whole phone run can no longer cancel a running one or be started for a test-only fix: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-929 Code reaches main only after its own CI passed on top of current main (land/** branches and a landing robot): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-930 The journey-word gate reads only words a person sees: not code comments, and an anchored flow target matches whole lines only: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-931 The release card check proves a 'switched off' card is really switched off, and never skips a card that this version's What's new announces: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-932 Every Android phone-test flow runs in the whole phone run, or is listed with the reason it cannot; a CI check keeps it so: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-943 The nightly iPhone run passes again: three test faults fixed (set 2 tap under the top bar, a slow screen recorder, iOS closing a backgrounded app counted as...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
