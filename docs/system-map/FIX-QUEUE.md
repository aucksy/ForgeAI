# Fix queue

Made 2026-12-13 by a script (scripts/audit/fix_queue.py, R-668 and R-706); never edit by hand, run the script again. Claude takes the top item marked "to fix" whenever a helper is free.

How it is ordered (30 Nov 2026): the Android phone app first, then the watch, then the admin app and HQ, the server and the website. Inside each, by how many members meet the problem and how often: every workout (start, log a set, rest, finish), then weekly (history, messages, shop, reminders, backup), then setup (sign-in, first run), then the ones whose words do not say. Then how much it hurts: the most dangerous audit problems (S1), your finds broken today, serious audit problems (S2), your other finds, then the smaller ones (S3, S4). S1 problems stay at the top of their part (phone, watch, admin and so on) however often members meet them. Rare problems (only with the largest text, a failed read, the phone sideways, old data, midnight and so on) come after every problem members meet; behind-the-scenes work (tests, releases, records) after those; your features and ideas last. Small fixes on one screen (words, a label, a colour) sit together, so one pass clears them.

How often and the iPhone tag are worked out by the script from short tables (the words of the problem and the files its fix touches), never typed per item. iPhone: Shared = the fix is in code both phones run; Redo = Android-only code (Health Connect, Android notifications, keyboard, back button, the Wear OS watch), the iPhone needs its own version; Check = shared code that may behave differently on an iPhone, so test it there. The iPhone list is IPHONE-CHECKLIST.md next to this page.

Open items: 315 (277 to fix, 32 in progress, 6 waiting for your answer). Closed: 142 (71 live, 71 built and waiting for the release or a live step). Not placed: 13.

| Section | Items | Phone app | Watch app | Admin app and HQ | Server | Website and store listing |
|---|---|---|---|---|---|---|
| Problems members meet | 191 | 52 | 7 | 96 | 28 | 8 |
| Rare problems (an odd setting or moment) | 55 | 26 | 3 | 21 | 5 | 0 |
| Behind the scenes (no member sees it directly) | 52 | 24 | 1 | 10 | 17 | 0 |
| Your features and ideas (not problems) | 17 | 9 | 0 | 5 | 1 | 2 |

iPhone: 245 shared, 21 redo, 49 check.

## Next 15 to fix

| Next | # | What | Where | How often | Hurts | iPhone |
|---|---|---|---|---|---|---|
| 1 | 3 | R-631 rest (next release): slice B remainder (data agreement, terms, delete-by-number page, websites, help articles... | Phone app: Across the app | Weekly (message) | a change card already open | Shared |
| 2 | 4 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | Phone app: Plus and the coach | Weekly (payments) | a change card already open | Check |
| 3 | 5 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Phone app: Gym tab and shop | Weekly (offers) | a change card already open | Redo |
| 4 | 11 | A member paying the gym by UPI has no way to tell the gym. | Phone app: Gym tab and shop | Weekly (paying) | S3 (smaller) | Shared |
| 5 | 12 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Phone app: Profile, history and progress | Weekly (Progress) | S3 (smaller) | Check |
| 6 | 13 | Money and weights are rounded in many places with different rules instead of one formatter. | Phone app: Across the app | Weekly (Money) | S3 (smaller) | Check |
| 7 | 14 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Phone app: Across the app | Weekly (History) | S3 (smaller) | Shared |
| 8 | 15 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | Phone app: Settings, backup and erase | Weekly (exports) | S3 (smaller) | Shared |
| 9 | 16 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Phone app: Across the app | Weekly (offers) | S3 (smaller) | Check |
| 10 | 17 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Phone app: Notifications and pop-ups | Weekly (badges) | S3 (smaller) | Check |
| 11 | 18 | Refreshes are throttled by a time window alone, so a real change (a pop-up tap, new workout days) waits out or is thrown away by the window. | Phone app: Across the app | Weekly (Refreshes) | S3 (smaller) | Shared |
| 12 | 19 | Full-screen pop-ups (phone update, watch update, free month) decide on their own when to show, so one hides or blocks another for good. | Phone app: Notifications and pop-ups | Weekly (pop-ups) | S3 (smaller) | Shared |
| 13 | 20 | Edits and deletes on one side are not pushed to the copies held elsewhere (member app, gym mates, gym offer counts). | Phone app: Gym tab and shop | Weekly (offer) | S3 (smaller) | Shared |
| 14 | 21 | Gym plan sync to the phone has no clear merge rule for deleted or edited folders, so trainer changes are lost or lead nowhere. | Phone app: Routines and plans | Weekly (Gym plan) | S3 (smaller) | Shared |
| 15 | 22 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | Phone app: Across the app | Weekly (sharing) | S3 (smaller) | Check |

## 1. Problems members meet (191)

### Phone app

**Active workout** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 1 | Moving up a weight reads like going backwards: "Previous 432 kg · Target 375 kg" and a reason line that explains... | Every workout (kg) | a change card already open | in progress R-955 (in progress) | Shared | R-955 |
| 2 | A fading lift (20 kg x 18, 13, 11 in 8-12) keeps its weight again; it moves up only when every set reaches the top... | Every workout (kg) | a change card already open | in progress R-1024 (in progress) | Shared | R-1024 |
| 44 | Every library exercise gets a picture in one look, and the library holds every common gym exercise | Cannot tell | a change card already open | to fix | Shared | R-869 |

**Across the app** (17)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 3 | R-631 rest (next release): slice B remainder (data agreement, terms, delete-by-number page, websites, help articles... | Weekly (message) | a change card already open | to fix | Shared | R-865 |
| 13 | Money and weights are rounded in many places with different rules instead of one formatter. | Weekly (Money) | S3 (smaller) | to fix | Check | A-32 |
| 14 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Weekly (History) | S3 (smaller) | to fix | Shared | C-59 |
| 16 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Weekly (offers) | S3 (smaller) | to fix | Check | C-32 |
| 18 | Refreshes are throttled by a time window alone, so a real change (a pop-up tap, new workout days) waits out or is thrown away by the window. | Weekly (Refreshes) | S3 (smaller) | to fix | Shared | C-57 |
| 22 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | Weekly (sharing) | S3 (smaller) | to fix | Check | D-32 |
| 23 | Members can share the gym's own workout plans outside the gym with no gym check. (small) | Weekly (share) | S4 (smallest) | to fix | Check | A-71 |
| 24 | The rule that hides a note line repeating the workout name, meant for imported workouts, runs on every workout and hides the member's own first line. (small) | Weekly (imported) | S4 (smallest) | to fix | Shared | B-43 |
| 36 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | Setup (restore) | S3 (smaller) | to fix | Check | C-68 |
| 39 | A watch update prompt hides after Back and leaves no lasting sign. | Setup (update prompt) | S3 (smaller) | to fix | Check | A-65 |
| 45 | R-978 slice 1b: the 10 smaller differences between the built member step form and the step design the owner approved... | Cannot tell | a change card already open | in progress R-995 (in progress) | Shared | R-995 |
| 46 | Screen and help words are written once and not re-checked when the feature changes, so they promise or name things that are not true. | Cannot tell | S3 (smaller) | to fix | Shared | D-26 |
| 47 | Screen words are written as fixed promises instead of being driven by the real state. | Cannot tell | S3 (smaller) | to fix | Shared | B-30 |
| 48 | Internal names (database step numbers, 'old owner key', 'gym server', system prefixes, the old brand kind) reach people. | Cannot tell | S3 (smaller) | to fix | Shared | C-37 |
| 50 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | Cannot tell | S3 (smaller) | to fix | Check | C-17 |
| 51 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. (small) | Cannot tell | S4 (smallest) | to fix | Check | C-90 |
| 52 | House style rules (never 'OK', sentence case, plain true lines) are known but not enforced, so individual lines slip through clumsy or untrue. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-92 |

**Plus and the coach** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 4 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | Weekly (payments) | a change card already open | to fix | Check | R-870 |
| 7 | MettleUp Plus can be bought on iPhone with Apple's in-app purchase, so the Plus/Basic split can go on for iPhone... | Weekly (payments) | a change card already open | in progress R-899 (in progress) | Check | R-899 |
| 9 | Plan page feel fixes found on iPhone that apply to both phones (free-month badge, what happens after the free month... | Weekly (badge) | a change card already open | in progress R-906 (partly built) | Check | R-906 |
| 35 | The hidden AI coach can be switched back on without safety rules, a report button, an app-side delete confirm, a live number check or a... | Setup (privacy) | S3 (smaller) | in progress R-809 (parked, not started), R-861 (in progress) | Shared | A-33 |

**Gym tab and shop** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 5 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Weekly (offers) | a change card already open | to fix | Redo | R-880 |
| 11 | A member paying the gym by UPI has no way to tell the gym. | Weekly (paying) | S3 (smaller) | to fix | Shared | C-88 |
| 20 | Edits and deletes on one side are not pushed to the copies held elsewhere (member app, gym mates, gym offer counts). | Weekly (offer) | S3 (smaller) | to fix | Shared | D-55 |
| 40 | Screens poll on fixed short timers with no back-off or stop, and static files go through the worker, using up the shared free request limit. | Cannot tell | S2 (serious) | to fix | Shared | D-11 |
| 42 | After checking in, 'Done' always lands on the gym page, never on an older check-in page left open underneath | Cannot tell | a change card already open | to fix | Shared | R-835 |
| 43 | Gym mates: Report and Block on a mate's page, then bios come back on both phones | Cannot tell | a change card already open | to fix | Shared | R-868 |
| 49 | Leads from the member app are sent once, thinly and unlabelled, because the lead path was built without retry, detail or a source label. | Cannot tell | S3 (smaller) | in progress R-818 (partly built) | Shared | C-51 |

**Profile, history and progress** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 6 | iPhone 'Take a photo' with no camera (the simulator) shows the no-camera line instead of closing the app (slice 1 of... | Weekly (photo) | a change card already open | in progress R-881 (in progress) | Check | R-881 |
| 12 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Weekly (Progress) | S3 (smaller) | to fix | Check | D-38 |
| 41 | Link a person to their gym by updated email too | Cannot tell | your find | to fix | Shared | F259, O-14 |

**Settings, backup and erase** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 8 | App Store iPhone pictures: 8 real iPhone captures with no Demo data bar (record message, lift chart and muscle map... | Weekly (message) | a change card already open | in progress R-902 (partly built) | Check | R-902 |
| 15 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | Weekly (exports) | S3 (smaller) | to fix | Shared | D-68 |

**Notifications and pop-ups** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 10 | Next version's What's new draft: the owner's 5 picked lines (1, 3, 5, 10, 16) + Stability improvements (small) | Weekly (What's new) | a change card already open | in progress R-922 (in progress) | Shared | R-922 |
| 17 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Weekly (badges) | S3 (smaller) | to fix | Check | D-57 |
| 19 | Full-screen pop-ups (phone update, watch update, free month) decide on their own when to show, so one hides or blocks another for good. | Weekly (pop-ups) | S3 (smaller) | to fix | Shared | C-69 |
| 25 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. (small) | Weekly (Notification) | S4 (smallest) | to fix | Check | A-69 |

**Routines and plans** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 21 | Gym plan sync to the phone has no clear merge rule for deleted or edited folders, so trainer changes are lost or lead nowhere. | Weekly (Gym plan) | S3 (smaller) | to fix | Shared | D-62 |

**Sign-in and joining** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 26 | New-terms screen gets pushed away by the "join another gym" pop-up | Setup (terms) | your find, broken today | to fix | Shared | F348 |
| 27 | People are matched by names, first words or per-sign-in accounts instead of one stable key, so the same person becomes two records or loses data. | Setup (sign-in) | S2 (serious) | waits for you R-808 (waits for your answer) | Shared | D-17 |
| 28 | Sign-in words: 'Verify with WhatsApp' and 'verified' (small) | Setup (Sign-in) | your find | in progress R-696 (partly built) | Shared | F256, O-15 |
| 31 | Explain why a first name is asked when someone signs up without a gym. (small) | Setup (first name) | your find | to fix | Shared | O-16 |
| 32 | First name and last name: two separate fields, both required. (small) | Setup (First name) | your find | to fix | Shared | O-17 |
| 33 | The gym sync sign-in card has no forgotten-password path. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | C-97 |
| 34 | Member app: a kind standard card when the gym declined the join request; "No plan yet" offers "Become a member" and... | Setup (join) | a change card already open | in progress R-1014 (in progress) | Shared | R-1014 |
| 37 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | Setup (install) | S3 (smaller) | to fix | Check | D-50 |
| 38 | Linking a member found by number or invite to the gym list happens once and is not retried, so the member waits for a QR check-in. | Setup (invite) | S3 (smaller) | to fix | Shared | D-69 |

**Start screen** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 29 | Splash screen blends with the gym logo | Setup (Splash) | your find | to fix | Redo | F261, O-31 |
| 30 | MettleUp logo and gym logo together at launch | Setup (logo) | your find | to fix | Redo | F262, O-32 |

### Watch app

**Watch workout** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 53 | Watch: steps on the left, heart rate on the right | Every workout (heart rate) | your find | to fix | Redo | F247, O-03 |
| 54 | Watch: ask for the drop set right after the main set's effort | Every workout (drop set) | your find | to fix | Redo | F248, O-04 |
| 55 | Watch: an extra 'Next exercise' screen needs a tap before the member can log the first set of a new exercise | Every workout (the watch is worn for the workout) | a change card already open | to fix | Redo | R-873 |
| 57 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. (small) | Every workout (the watch is worn for the workout) | S4 (smallest) | to fix | Redo | D-88 |

**Watch and phone link** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 56 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Every workout (effort) | S3 (smaller) | in progress R-1170 (in progress) | Redo | C-73 |
| 58 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Weekly (sync) | S3 (smaller) | to fix | Redo | D-54 |
| 59 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Setup (install) | S3 (smaller) | to fix | Redo | A-58 |

### Admin app and HQ

**Admin: money and dues** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 60 | Member app: a renewal paid online says what is still due if the price went up (small) | Every workout (paid) | your find, broken today | to fix | Shared | F366 |
| 62 | The money records have no refunded or reversed state. | Every workout (paid) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-10 |
| 63 | Whether a payment is test or live is not carried with each payment. | Every workout (payment) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-13 |
| 74 | Receipts, WhatsApp messages and hints each work out their own amounts, dates and plan names instead of reading one shared calculation. | Every workout (Receipts) | S3 (smaller) | to fix | Shared | A-28 |
| 75 | Words about how people pay are fixed text on each screen instead of being read from the gym's one payment setting. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-30 |
| 76 | Payment words in messages, invites and posters are fixed text and do not read the gym's online-pay switch or saved UPI ID. | Every workout (Payment) | S3 (smaller) | to fix | Shared | A-59 |
| 77 | GST is split only when a receipt is printed, never stored, so monthly totals and exports cannot show it. | Every workout (receipt) | S3 (smaller) | to fix | Shared | D-73 |
| 82 | Whether a plan has started, ended, been renewed or is still owed is worked out separately on each screen, so dues, renewals and endings disagree. | Every workout (dues) | S3 (smaller) | in progress R-852 (partly built) | Shared | D-52 |
| 138 | Adding a GST number quietly makes every price GST-inclusive without telling the owner. | Cannot tell | S3 (smaller) | to fix | Shared | A-67 |

**HQ dashboard** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 61 | A gym's plan, trial, branch and paid-until state is changed by many separate HQ and payment actions, each with its own logic. | Every workout (paid) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-04 |
| 68 | Free-tier and paid limits have no early warning to MettleUp, so the first sign is a failure. | Every workout (paid) | S2 (serious) | to fix | Shared | D-15 |
| 104 | The welcome message to a new owner has no admin app address. | Weekly (message) | S3 (smaller) | in progress R-1001 (in progress) | Shared | C-89 |
| 107 | The open admin app and HQ ring and pop up through their own in-page code, which skips the alert settings, the device switch and the browser's... | Weekly (alert) | S3 (smaller) | to fix | Shared | C-40 |
| 114 | A background check forces sign-in when the session ends and throws away what was being typed. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | D-93 |
| 122 | Work that MettleUp must do by hand arrives through general boxes with no queue, kind or tool in HQ. | Cannot tell | S2 (serious) | to fix | Shared | C-11 |
| 139 | Un-pause sets a fixed status instead of restoring the gym's earlier one. | Cannot tell | S3 (smaller) | to fix | Shared | C-87 |
| 142 | The owner's access list and the HQ log read a fixed list of actions, so new kinds of look or change are left out. | Cannot tell | S3 (smaller) | to fix | Shared | D-58 |
| 150 | An admin or HQ tab left open keeps running the old version, because the page never checks for a new version. | Cannot tell | S3 (smaller) | to fix | Shared | C-53 |

**Admin: assistant and AI** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 64 | The assistant's add-member card does not recompute the joining fee when the plan changes. | Every workout (fee) | S2 (serious) | in progress R-827 (partly built) | Shared | D-25 |
| 96 | The assistant history saves the AI's first suggestion instead of what the owner saved. | Weekly (history) | S3 (smaller) | to fix | Shared | A-66 |
| 108 | AI that writes offers or answers visitors is not told what it must not promise (body results, things the gym never wrote). (small) | Weekly (offers) | S4 (smallest) | to fix | Shared | A-70 |
| 115 | Personal data is put into outgoing AI requests, download files or browser storage with no shared filter that strips it. | Cannot tell | S2 (serious) | in progress R-861 (in progress) | Shared | B-08 |
| 125 | Giving AI credits back is not tied to the task's real status, so a failed give-back leaves a task stuck and a worked task can still be refunded. | Cannot tell | S3 (smaller) | to fix | Shared | C-61 |
| 146 | Closing a sheet, panel or form, or a rewrite, throws away what was typed or spoken. | Cannot tell | S3 (smaller) | to fix | Shared | C-35 |
| 152 | The assistant's wallet check is not reset when the owner switches gym. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-90 |

**Admin: messages and alerts** (15)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 65 | The server accepts role-limited actions and values exactly as the admin app sends them. | Every workout (door) | S2 (serious) | to fix | Shared | A-15 |
| 70 | "Fees due today" leaves the bell number once seen, as the admin app already shows it; a guard keeps the server and... | Every workout (Fees) | a change card already open | in progress R-1003 (in progress) | Shared | R-1003 |
| 71 | A test message was left live in every gym's bell. | Every workout (bell) | S3 (smaller) | in progress R-831 (partly built) | Shared | D-81 |
| 88 | One fixed message is used for several real situations (saved vs handed over, PIN vs code, preview vs saved, which folder). | Weekly (message) | S2 (serious) | to fix | Shared | C-06 |
| 89 | Help questions, team replies, alert sign-ups, quick buttons and the shop key are kept per browser or phone instead of per gym and person. | Weekly (alert) | S2 (serious) | to fix | Shared | C-08 |
| 92 | There is no single rule for whether a member can get an app pop-up. | Weekly (pop-up) | S2 (serious) | to fix | Shared | D-07 |
| 93 | Reminders and birthday wishes are assumed to reach the member's phone, with no check of Android's limits or whether the phone shows them. | Weekly (Reminders) | S2 (serious) | to fix | Shared | A-25 |
| 98 | Sends keep no per-member delivery or seen record, so owners, HQ and MettleUp cannot see who got or read a message. | Weekly (message) | S3 (smaller) | to fix | Shared | D-39 |
| 100 | Shown notifications and pop-ups have no 'close when the thing is done or changed' step. | Weekly (notifications) | S3 (smaller) | to fix | Shared | C-26 |
| 101 | There is no one rule that decides when a pop-up may ring (quiet hours, urgent kinds, the daily allowance, grouping edits). | Weekly (pop-up) | S3 (smaller) | to fix | Shared | C-39 |
| 102 | New-question and message alerts compare counts instead of ids, so a question that arrives just after another is answered makes no sound. | Weekly (message) | S3 (smaller) | to fix | Shared | B-37 |
| 103 | Screens and messages name menus, tabs and buttons by hand ('in Profile', 'tap Back up now'). | Weekly (messages) | S3 (smaller) | to fix | Shared | C-22 |
| 109 | Lines that promise a phone notification are written as always true, though delivery depends on the member's settings and the server path. (small) | Weekly (notification) | S4 (smallest) | to fix | Shared | C-94 |
| 131 | Putting a gym online copies once and does not send entries saved during the copy. | Cannot tell | S3 (smaller) | to fix | Shared | C-77 |
| 141 | Bulk work and page loads send requests one after another instead of in one batch. | Cannot tell | S3 (smaller) | to fix | Shared | D-61 |

**Admin: desk and check-in** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 66 | Pass visits do not store the pass company at check-in, so history is read from the member's current pass. | Every workout (check-in) | S2 (serious) | to fix | Shared | C-16 |
| 69 | Admin panel says '1 member', '1 day', '1 visit' (never '1 members'), and a member's renewal no longer adds a joining... | Every workout (fee) | a change card already open | in progress R-894 (in progress) | Shared | R-894 |
| 72 | Door machine commands and uploads are fire-and-forget with no acknowledged queue. | Every workout (Door) | S3 (smaller) | to fix | Shared | D-53 |
| 73 | The nightly door update runs inside the admin app instead of on the server. | Every workout (door) | S3 (smaller) | to fix | Shared | C-79 |
| 79 | The entry-machine link was built before a trust design. | Every workout (entry-machine) | S3 (smaller) | to fix | Shared | A-48 |
| 80 | Server reads return the same answer to every caller instead of shaping it by who asks, so the desk or a stranger learns more than their role should. | Every workout (desk) | S3 (smaller) | to fix | Shared | B-36 |
| 118 | Member and gym status changes (leave, return, lapse, archive, pause, gym leaving) are not one state machine. | Cannot tell | S2 (serious) | to fix | Shared | A-11 |
| 126 | The rule that a member needs classes left is checked only on the screen, so the server books personal training with none left. | Cannot tell | S3 (smaller) | to fix | Shared | B-38 |
| 128 | Past pass visits read the member's current pass company instead of the one saved at the visit. | Cannot tell | S3 (smaller) | to fix | Shared | A-68 |

**Admin app** (36)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 67 | Pending items (requests, leads, prizes, stuck payments, questions) close only through their own button. | Every workout (payments) | S2 (serious) | to fix | Shared | D-10 |
| 78 | Who may see or do what (desk vs owner, branch access, pause rules) is decided screen by screen instead of from one permission rule. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-44 |
| 81 | Each report, tile and summary defines its own count (visits vs members, archived included, fee vs total, GST, partial weeks, cancel time). | Every workout (fee) | S3 (smaller) | to fix | Shared | A-29 |
| 83 | Offers, rewards and leaderboards count activity the server never verified. | Every workout (check-ins) | S3 (smaller) | to fix | Shared | A-43 |
| 86 | Disconnecting the shop does not close it on the server. | Weekly (shop) | S2 (serious) | in progress R-843 (partly built) | Shared | C-14 |
| 91 | The same number (active members, ending this week, kg lifted, week goal, batch count) is counted separately on each screen, file and summary. | Weekly (week) | S2 (serious) | to fix | Shared | C-05 |
| 95 | Old What's new and update notes are never retired or re-checked, so they name old pages, describe things backwards and contradict each other. | Weekly (What's new) | S3 (smaller) | to fix | Shared | A-45 |
| 97 | Screens and saves recompute from the whole history on every open, tick or save instead of keeping running totals, and nothing times this against... | Weekly (history) | S3 (smaller) | to fix | Shared | D-29 |
| 99 | Ideas, nudges and cards do not read the shared record of what was already sent, automated or finished, so they offer the same action again. | Weekly (offer) | S3 (smaller) | to fix | Shared | D-40 |
| 105 | Lists and searches stop at a fixed cap without saying so, because the cap is set per query with no shared 'and N more' pattern. | Weekly (searches) | S3 (smaller) | to fix | Shared | C-56 |
| 110 | Some gym choices (set-up ticks, language) are kept in the browser, not with the gym on the server, so a new device or address loses them. | Setup (set-up) | S3 (smaller) | in progress R-1000 (in progress) | Shared | A-63 |
| 111 | PIN set, change and sign-in each carry their own rules and words, so a saved PIN can be followed by a wrong error and a change lock does not grow. | Setup (PIN) | S3 (smaller) | to fix | Shared | C-55 |
| 112 | Picture storage rules and upload tickets are not tied to one gym or to published pages. | Setup (logo) | S3 (smaller) | to fix | Shared | A-50 |
| 113 | The anti-robot box value is not passed on in one of the PIN reset paths. (small) | Setup (PIN) | S4 (smallest) | to fix | Shared | C-98 |
| 116 | Personal training packs are stored as membership plans and not linked to trainers, so plan readers count them and trainers never hear of them. | Cannot tell | S2 (serious) | to fix | Shared | D-18 |
| 117 | Facts are read from free-text names (plan names, friend names, exercise names) instead of fixed ids. | Cannot tell | S2 (serious) | in progress R-842 (partly built) | Shared | A-22 |
| 120 | Screens ship before the server part they call exists live, so a missing server piece reads as 'switched off' or a feature that does nothing. | Cannot tell | S2 (serious) | to fix | Shared | D-23 |
| 121 | Each screen writes its own 'contact MettleUp / tell your gym' line, often with no number, link or fallback. | Cannot tell | S2 (serious) | to fix | Shared | C-03 |
| 123 | Owner panel: a support-access window that opened and closed in the same minute reads '10:00-10:00' (small) | Cannot tell | a change card already open | to fix | Shared | R-877 |
| 124 | The demo gym re-implements real gym rules in its own fake layer, so its counts, limits and approvals drift from the real gym. | Cannot tell | S3 (smaller) | to fix | Shared | C-49 |
| 127 | The gym Pro pack switch is off and, when on, is enforced only on new rows and on the device. | Cannot tell | S3 (smaller) | to fix | Shared | A-54 |
| 129 | The friend-reward already-given check is keyed on the friend's name, not the enquiry. | Cannot tell | S3 (smaller) | to fix | Shared | C-71 |
| 130 | Seen marks, ticks, language and notes are kept in one browser or phone instead of on the server, so other devices disagree. | Cannot tell | S3 (smaller) | to fix | Shared | D-42 |
| 133 | When a feature is switched off, retired or renamed, its code paths, buttons and stored names stay behind with no gate. | Cannot tell | S3 (smaller) | to fix | Shared | A-46 |
| 134 | Counts are glued to a fixed plural word ('1 days', '1 members'), because there is no shared plural helper. | Cannot tell | S3 (smaller) | to fix | Shared | C-43 |
| 135 | Form errors, limits and reasons are shown in a top banner, a placeholder, a stale warning or not at all, instead of at the field. | Cannot tell | S3 (smaller) | to fix | Shared | C-33 |
| 136 | Some records can only be added, never edited or closed (a staff job name, a branch). | Cannot tell | S3 (smaller) | to fix | Shared | C-60 |
| 137 | Branding previews only the dark look. | Cannot tell | S3 (smaller) | to fix | Shared | D-78 |
| 143 | Help articles are written by hand apart from the screens and the help check covers only some folders, so help lags, contradicts or skips live features. | Cannot tell | S3 (smaller) | to fix | Shared | C-21 |
| 144 | Greyed-out controls show no reason, because there is no shared disabled-with-reason control. | Cannot tell | S3 (smaller) | to fix | Shared | D-41 |
| 145 | Controls are sized one by one, so many fall under the 44/48-point finger size the apps already set as a rule. | Cannot tell | S3 (smaller) | to fix | Shared | C-23 |
| 147 | Hand-made pick-one lists, toggles and folds lack the proper roles, open/closed state and arrow keys, because there is no shared choice component. | Cannot tell | S3 (smaller) | to fix | Shared | C-36 |
| 148 | Lists stop at a fixed newest-N with no paging, so counts and older items are cut off. | Cannot tell | S3 (smaller) | to fix | Shared | D-63 |
| 151 | Whole surfaces and screens (HQ, the phone app, the assistant, signed-out and newer panel pages) are left out of the automatic accessibility check. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-91 |
| 154 | Long lists draw every row and pictures are drawn full size, with no virtualising or small previews. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-86 |
| 155 | Old ForgeAI assets and generic icons are still shipped, because no check lists the brand assets in use. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-85 |

**Admin: members and gym** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 84 | Admin panel: switching gym without reloading may show the old gym's Quick buttons order | Weekly (order) | your find, broken today | to fix | Shared | F334 |
| 85 | Admin panel exercise picker: does not put the common moves first like the app | Weekly (week) | your find, broken today | to fix | Shared | F338 |
| 87 | Import reads a plan's length from the first number in its name. | Weekly (Import) | S2 (serious) | in progress R-842 (partly built) | Shared | C-15 |
| 90 | Excel import does not record what it changed in existing members (prices, filled details, app links, measurements). | Weekly (import) | S2 (serious) | in progress R-842 (partly built) | Shared | A-24 |
| 94 | Members can report or hide a gym mate (profile and leaderboard); the gym owner sees and acts on reports in the admin... | Weekly (profile) | a change card already open | to fix | Shared | R-905 |
| 106 | Logos, page photos, product photos and profile text go out to members with no rights or consent line and no report or hide step. | Weekly (photos) | S3 (smaller) | to fix | Shared | A-49 |
| 119 | 'Stopped coming' counting ignores freezes, approved pauses, closed days and a new plan start, and is written by more than one rule. | Cannot tell | S2 (serious) | to fix | Shared | D-13 |
| 132 | Only the top branch list checks for unsent entries before switching. | Cannot tell | S3 (smaller) | to fix | Shared | C-76 |
| 140 | Branch-level and gym-level settings are not clearly scoped, so a change hits one branch only or a member is blocked at others. | Cannot tell | S3 (smaller) | to fix | Shared | D-71 |
| 149 | Some ways of adding a member never ask for fields that later features need (birthday, body figure). | Cannot tell | S3 (smaller) | to fix | Shared | D-59 |
| 153 | The card draws its heading only once the member app is on. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-96 |

### Server

**Server** (28)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 156 | The gym's MettleUp plan state (waiting payment, plan switch, end reminder, open pay links) is decided in several places tied to online checkout. | Weekly (payment) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | C-12 |
| 157 | Events that need someone to act (a booking change, a payment decision, an unanswered question, a waiting join, a stopped copy) have no alert. | Weekly (payment) | S2 (serious) | to fix | Shared | C-10 |
| 158 | Sign-ins and keys have no expiry and cannot be ended from the server, and the phone session sits in backed-up storage. | Weekly (shop) | S3 (smaller) | to fix | Shared | A-42 |
| 159 | The server keeps a history of receipt changes that no screen ever shows the owner. | Weekly (history) | S3 (smaller) | to fix | Shared | B-39 |
| 160 | Automatic and system messages draw from the gym's own daily member-message cap. | Weekly (messages) | S3 (smaller) | to fix | Shared | D-75 |
| 161 | What's new notes are written by hand with no check against the real behaviour or the app they ship in. | Weekly (What's new) | S3 (smaller) | to fix | Shared | C-70 |
| 162 | The pop-up sender sends a fixed number per minute, so big gyms wait and late pop-ups are dropped. | Weekly (pop-up) | S3 (smaller) | to fix | Shared | D-74 |
| 163 | The backup's own safety (one consistent moment, a separate place) is assumed rather than built and checked. | Weekly (backup) | S3 (smaller) | to fix | Shared | C-62 |
| 164 | The nightly backup is a full readable copy, including secrets and PIN fingerprints, with no separate key and no record of who looks at it. | Weekly (backup) | S3 (smaller) | to fix | Shared | A-60 |
| 165 | Owner settings (AI limits, trial, offers, language, message calm, alerts, defaults) are read separately by each feature or hard-coded. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-44 |
| 166 | Pop-up sends assume success (the address is cleared, the summary claimed, the renewed address ignored) instead of confirming hand-over. (small) | Weekly (Pop-up) | S4 (smallest) | to fix | Shared | C-93 |
| 167 | Reply pop-ups put the message words on the lock screen. (small) | Weekly (pop-ups) | S4 (smallest) | to fix | Shared | C-101 |
| 168 | Emergency access to a gym's records was built without matching the owner-facing promise or telling the owner. | Setup (consent) | S2 (serious) | to fix | Shared | C-13 |
| 169 | A gym's join code is the only thing needed to join its member app, yet it is shown on the public page and has no wrong-try limit. | Setup (join) | S3 (smaller) | to fix | Shared | A-61 |
| 170 | HQ's AI limit form sends whole defaults instead of what was changed, so a blank box becomes 0 and trial limits are overwritten. | Setup (trial) | S3 (smaller) | to fix | Shared | C-66 |
| 171 | Gym pause, unpaid lock, Pro and Plus locks and page-off are checked screen by screen, so new screens and server paths miss them. | Setup (Plus) | S3 (smaller) | to fix | Shared | D-31 |
| 172 | Invite links have no iPhone path that keeps the gym. (small) | Setup (Invite) | S4 (smallest) | to fix | Check | D-91 |
| 173 | New rules apply only to new records, with no backfill for existing members or data. | Cannot tell | S2 (serious) | to fix | Shared | D-16 |
| 174 | Rate limits and AI caps are one shared bucket per day, gym or whole product with no per-caller limit, and some endpoints answer anyone. | Cannot tell | S2 (serious) | in progress R-861 (in progress) | Shared | A-03 |
| 175 | The data agreement promises every look at a gym's records is recorded and shown, but direct database reads, master-key reads and reads past a cap... | Cannot tell | S2 (serious) | to fix | Shared | A-19 |
| 176 | Jobs and lists work only on a fixed recent window, so items older than it, including ones missed during an outage, quietly vanish. | Cannot tell | S2 (serious) | in progress R-945 (built, waits for the release), R-962 (partly built) | Shared | D-20 |
| 177 | Outage and key notes are posted in a public place. | Cannot tell | S3 (smaller) | to fix | Shared | C-82 |
| 178 | Database links and filters have no index and the database check never asks for index advice, so reads scan whole tables. | Cannot tell | S3 (smaller) | to fix | Shared | D-37 |
| 179 | Nightly jobs, keys, outside services and devices can stop working with only a hidden log line. | Cannot tell | S3 (smaller) | to fix | Shared | C-24 |
| 180 | Sends are marked done when they are handed over, not when they really succeed, so failures are never retried and screens say 'sent' too early. | Cannot tell | S3 (smaller) | to fix | Shared | D-43 |
| 181 | How many AI credits a task costs and when they come back is decided by the app or web caller, not by the server's ledger. | Cannot tell | S3 (smaller) | to fix | Shared | A-41 |
| 182 | AI spend is counted in some places and not others, so the monthly cost is wrong. | Cannot tell | S3 (smaller) | to fix | Shared | D-60 |
| 183 | HQ writes the Log line before the change is checked and saved. | Cannot tell | S3 (smaller) | to fix | Shared | C-75 |

### Website and store listing

**Website and store listing** (8)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 184 | Play listing draft still promises a ticking workout notification | Every workout (ticking) | your find, broken today | to fix | Shared | F331 |
| 185 | Hiding names and numbers before sending to the AI is done separately in each call. | Weekly (import) | S2 (serious) | in progress R-861 (in progress) | Shared | A-21 |
| 186 | A free plan still offers online pay of zero rupees. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-82 |
| 187 | The owner site offers in-person setup with no area limit. | Weekly (offers) | S3 (smaller) | to fix | Shared | C-78 |
| 188 | The gym's QR and WhatsApp link open Google Play straight away on Android (no gym web page in between); the gym code... | Setup (QR) | a change card already open | in progress R-1013 (in progress) | Shared | R-1013 |
| 189 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | Cannot tell | S2 (serious) | to fix | Check | A-16 |
| 190 | AI credit rules are typed by hand into the website, help, HQ and credits sheet instead of read from one price table. | Cannot tell | S2 (serious) | to fix | Shared | A-14 |
| 191 | Raw request text is logged on parse errors, so personal data can land in the server log. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-92 |

## 2. Rare problems (an odd setting or moment) (55)

### Phone app

**Active workout** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 192 | Exercise search at the largest text: only half the first result shows with the keyboard open (small) | Rare (largest text) | your find, broken today | to fix | Redo | F336 |
| 193 | Largest text: the "We added the exercises from your last empty workout" note pushes the reps box and tick below the bottom bar (small) | Rare (Largest text) | your find, broken today | to fix | Check | F337 |
| 203 | Number boxes set their own limits, so some silently drop a too-big number and others accept impossible values. | Rare (too-big) | S3 (smaller) | to fix | Shared | C-50 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 194 | Coach screen at large text: the question box and two buttons are cut off (small) | Rare (large text) | your find, broken today | to fix | Check | F333 |
| 195 | The coach mic works only while held, which a screen reader cannot do. (small) | Rare (screen reader) | S4 (smallest) | to fix | Check | C-99 |

**Across the app** (12)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 196 | Browser and phone stores have no size budget or early warning, so a full device silently drops data. | Rare (size budget) | S2 (serious) | waits for you R-947 (waits for your answer) | Shared | D-14 |
| 198 | At the largest text, page titles and tabs never split a word in the middle ("Exerci / ses", "Summar / y"): the word... | Rare (largest text) | a change card already open | in progress R-985 (in progress) | Check | R-985 |
| 201 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | Rare (presses them twice) | S3 (smaller) | to fix | Check | B-27 |
| 202 | Error, refusal and hint words live as strings no test reads, so the exact words members and staff see are never checked. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-14 |
| 204 | Screens pick their error words from one catch-all guess instead of the real kind of failure. | Rare (full store) | S3 (smaller) | to fix | Shared | D-30 |
| 205 | Outside calls are made with no time limit, so a stalled line leaves screens waiting for ever. | Rare (time limit) | S3 (smaller) | to fix | Shared | D-64 |
| 206 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | Rare (no year) | S3 (smaller) | to fix | Check | A-36 |
| 207 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | Rare (read out) | S3 (smaller) | to fix | Check | C-31 |
| 212 | Phone, watch, older phones and the server talk without telling each other their versions. | Rare (older phones) | S3 (smaller) | to fix | Check | C-46 |
| 213 | Deletes and repairs that touch several tables run as separate steps, so a close mid-way leaves data half gone. | Rare (mid-way) | S3 (smaller) | to fix | Shared | C-67 |
| 214 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | Rare (big font) | S3 (smaller) | to fix | Check | D-48 |
| 217 | One-time repairs and import markers depend on reads that can fail and leave no trace, so repairs rerun, fail silently or delay start-up. (small) | Rare (fail) | S4 (smallest) | to fix | Shared | D-87 |

**Sign-in and joining** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 197 | WhatsApp verify screens: two WhatsApp buttons at once, a faint waiting dot, repeated lines, no word when the check... | Rare (slow) | a change card already open | to fix | Shared | R-876 |
| 199 | Sign in first on Android: the first screen is 'Sign in to join <gym>' (or 'Get stronger every week') with Continue... | Rare (offline) | a change card already open | in progress R-1011 (in progress) | Check | R-1011 |
| 200 | Join your gym in one step on Android (signed in): the Quiet list join screen with 'Join and verify with WhatsApp'... | Rare (offline) | a change card already open | in progress R-1023 (in progress) | Shared | R-1023 |

**Profile, history and progress** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 208 | Charts, calendars, picked swatches, best sets and chat senders carry meaning only by colour, bar height, hover or touch, with no words or shape. | Rare (by colour) | S3 (smaller) | to fix | Shared | C-38 |
| 215 | Save my history writes typed names into spreadsheet cells as-is, so a name starting with = runs as a formula. (small) | Rare (formula) | S4 (smallest) | to fix | Shared | A-72 |
| 216 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. (small) | Rare (screen readers) | S4 (smallest) | to fix | Check | C-95 |

**Notifications and pop-ups** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 209 | Each alert sets its own sound, vibration, channel importance and watch buzz. | Rare (OEM) | S3 (smaller) | to fix | Check | C-27 |
| 210 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | Rare (screen reader) | S3 (smaller) | to fix | Check | C-58 |

**Settings, backup and erase** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 211 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | Rare (Do Not Disturb) | S3 (smaller) | to fix | Check | D-51 |

### Watch app

**Watch workout** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 218 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Rare (bigger text) | S3 (smaller) | to fix | Redo | C-47 |
| 219 | The watch keeps the last heart rate when the sensor says off-wrist. | Rare (off-wrist) | S3 (smaller) | to fix | Redo | C-80 |
| 220 | Start-up recovery ignores a rest that ended seconds before. (small) | Rare (seconds before) | S4 (smallest) | to fix | Redo | C-100 |

### Admin app and HQ

**Admin app** (12)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 221 | Public or anonymous paths have no per-caller or total cap, or their cap switches off quietly when its store fails. | Rare (fails) | S2 (serious) | to fix | Shared | D-22 |
| 225 | Sideways-scrolling rows hide items off the edge with no scroll bar, arrow or wrap. | Rare (Sideways) | S3 (smaller) | to fix | Shared | C-65 |
| 226 | Saves have no request id, version check or single-step write, so double taps, dropped connections and two desks at once save twice or undo each other. | Rare (double taps) | S3 (smaller) | to fix | Shared | A-34 |
| 228 | Form checks and refusal words on phone, panel and web forms are scattered per screen, so tests type only good values. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-10 |
| 231 | Pages ship as one big download with blocking fonts and late pictures, and nothing checks page speed on a phone. | Rare (fonts) | S3 (smaller) | to fix | Shared | D-45 |
| 232 | Hinglish covers only the screens whose words were wrapped in the language lookup, and nothing fails when a new line is left unwrapped or a... | Rare (Hinglish) | S3 (smaller) | to fix | Shared | C-19 |
| 233 | Dates and times use whatever clock is to hand (device clock, UTC, a 05:30 reset), because there is no shared India-day and server-time helper. | Rare (clock) | S3 (smaller) | to fix | Shared | C-42 |
| 234 | Date maths assumes an easy calendar: month-end starts lose days, festival lists end silently, and kept answers use the save day. | Rare (month-end) | S3 (smaller) | to fix | Shared | A-57 |
| 235 | Each input box parses numbers, phones and text itself, so Hindi digits, 'Rs.', decimal points, +91 and spaces are handled differently or wrongly. | Rare (Hindi digits) | S3 (smaller) | to fix | Shared | D-34 |
| 236 | Icon buttons, card buttons, boxes and rows get no spoken name, or one that differs from what is shown. | Rare (spoken name) | S3 (smaller) | to fix | Shared | C-20 |
| 237 | Custom boxes and buttons wipe or recolour the keyboard focus ring instead of using one shared focus style. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-45 |
| 241 | The India-day and date rules are written out by hand in many places, some on the device or world clock. (small) | Rare (clock) | S4 (smallest) | to fix | Shared | D-83 |

**Admin: money and dues** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 222 | Whether a payment link or fee ask is open, paid online, expired, cancelled or failed is not one record every screen reads. | Rare (failed) | S2 (serious) | to fix | Shared | A-09 |
| 223 | Cash taken on a desk without internet that the server later refuses (or never receives) has no proper state. | Rare (without internet) | S2 (serious) | to fix | Shared | A-18 |
| 229 | An offline or not-yet-confirmed receipt is handled differently on each payment screen, so one shows no receipt number and another lets it be sent. | Rare (offline) | S3 (smaller) | to fix | Shared | C-72 |

**HQ dashboard** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 224 | R-630 slice C (next release): desk 'No offers' mark, Add-member under-18 rule, gym terms version 2026-11-14, HQ... | Rare (under-18) | a change card already open | to fix | Shared | R-864 |
| 238 | Sheets, panels and page changes do not move or hold keyboard focus, because each opens and closes itself without a shared focus-trap helper. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-41 |
| 239 | Colour tokens are picked without a contrast check, so some words and badges are too faint in light or dark look. | Rare (contrast) | S3 (smaller) | to fix | Shared | C-48 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 227 | The desk's offline queue does not handle final refusals, cancels with no answer, or weak lines, and buttons are not greyed offline. | Rare (offline) | S3 (smaller) | to fix | Shared | D-56 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 230 | There is no rule that every gym-scoped call gets a test proving another gym or member is refused, and the read-everything test checks empty tables. | Rare (refused) | S3 (smaller) | to fix | Shared | A-30 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 240 | A spoken request that fails still uses up speaking time. (small) | Rare (fails) | S4 (smallest) | to fix | Shared | D-89 |

### Server

**Server** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 242 | Automatic jobs, senders and outside services have no heartbeat the outage alarm checks, and some health checks answer 'fine' when they cannot read. | Rare (cannot read) | S2 (serious) | to fix | Shared | D-06 |
| 243 | Server data grows with no per-gym size budget and no scheduled cleanup, so one gym or old data can fill the free database or store. | Rare (size budget) | S2 (serious) | to fix | Shared | D-12 |
| 244 | Server functions' refusals and edge cases are never listed, so database tests cover only the accepted case. | Rare (refusals) | S3 (smaller) | to fix | Shared | B-17 |
| 245 | The app's update check and update notes read GitHub, not the store the member installed from. | Rare (stalled) | S3 (smaller) | to fix | Shared | D-76 |
| 246 | The alerts key request to HQ has no time limit, so a slow HQ hangs it. (small) | Rare (time limit) | S4 (smallest) | to fix | Shared | B-42 |

## 3. Behind the scenes (no member sees it directly) (52)

### Phone app

**Across the app** (15)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 247 | Some tests pass while the feature is broken. | Behind the scenes (tests) | S2 (serious) | to fix | Redo | B-04 |
| 248 | Test gyms only: a 'Remove test member' button on a member's page removes that person completely from the gym, so the... | Behind the scenes (Test) | a change card already open | in progress R-915 (in progress) | Shared | R-915 |
| 249 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | Behind the scenes (before release) | S3 (smaller) | to fix | Redo | A-44 |
| 251 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | Behind the scenes (Tests) | S3 (smaller) | to fix | Check | B-16 |
| 253 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | Behind the scenes (register of) | S3 (smaller) | to fix | Check | A-31 |
| 258 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | Behind the scenes (launch checklist) | S3 (smaller) | to fix | Check | A-39 |
| 259 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Check | B-11 |
| 262 | Pages read their data once and no test changes the data while they are open, so stale numbers after an add, delete or payment go unnoticed. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-20 |
| 263 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | Behind the scenes (test) | S3 (smaller) | to fix | Check | D-28 |
| 264 | There is no dead-code check, so unused and switched-off code, some kept alive only by its own tests, piles up. | Behind the scenes (dead-code) | S3 (smaller) | to fix | Shared | D-27 |
| 266 | Small rules and helpers are copied by hand into several files and have drifted apart. | Behind the scenes (copied by hand into several files) | S3 (smaller) | to fix | Check | D-36 |
| 267 | The list of live features and the 'not live' notes are kept by hand. | Behind the scenes (live features) | S3 (smaller) | to fix | Shared | C-29 |
| 268 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | Behind the scenes (tested) | S3 (smaller) | to fix | Check | B-09 |
| 269 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Check | D-47 |
| 270 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. (small) | Behind the scenes (Tests) | S4 (smallest) | to fix | Check | D-84 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 250 | Gym-scoped data on the phone (logo, look, kept plan, hours, sync, what is sent) has no single owner, and no test moves a member from gym A to gym B. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-33 |
| 261 | Things decided or called worth building (teen accounts, QR location check, class booking) sit in the backlog with no owner, date or parked decision. | Behind the scenes (backlog) | S3 (smaller) | to fix | Shared | A-55 |

**Notifications and pop-ups** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 252 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | Behind the scenes (test) | S3 (smaller) | to fix | Redo | B-23 |
| 255 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | Behind the scenes (Crash reporting) | S3 (smaller) | to fix | Redo | D-67 |

**Settings, backup and erase** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 254 | Settings are read once at start and no test flips them on and off (or while a screen is open) and checks the effect. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-28 |
| 260 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | Behind the scenes (Nothing checks) | S3 (smaller) | to fix | Check | A-38 |
| 265 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | Behind the scenes (Backlog) | S3 (smaller) | to fix | Check | A-27 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 256 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | Behind the scenes (test) | S3 (smaller) | to fix | Check | B-25 |
| 257 | MettleUp Plus is built but its launch rules were never decided and written down. | Behind the scenes (never decided) | S3 (smaller) | to fix | Check | A-40 |

### Watch app

**Watch and phone link** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 271 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Behind the scenes (tests) | S3 (smaller) | to fix | Redo | B-22 |

### Admin app and HQ

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 272 | The admin panel and HQ have logic tests but no rule that every page, sheet, card and button is opened and pressed in a browser test. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-01 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 273 | Screen and server tests sign in as the owner only; there is no shared way to replay them as front desk, trainer, staff, demo or a member who left. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-02 |

**Admin app** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 274 | The sales demo's pretend server is never exercised by pressing buttons, so its acted-out actions, refusals, badges and reset are unchecked. | Behind the scenes (sales demo) | S3 (smaller) | to fix | Shared | B-34 |
| 275 | Nothing simulates the app being closed, restarted, updated, reloaded or restored part-way, so recovery paths are never run. | Behind the scenes (Nothing simulates) | S3 (smaller) | to fix | Shared | B-19 |
| 277 | Rules trim, cut or leave out what a person typed or chose without saying so, and tests lock that silence in. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-35 |
| 278 | The written journeys and the tests are kept separately and nothing ties a test's expectation to an agreed rule. | Behind the scenes (written journeys) | S3 (smaller) | to fix | Shared | B-12 |
| 280 | No product usage events are recorded anywhere central. | Behind the scenes (usage events) | S3 (smaller) | to fix | Shared | D-35 |
| 281 | Help articles quote buttons and questions by hand and nothing checks them against the screens. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Shared | A-52 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 276 | Test gyms have one branch, so anything that changes with two or more branches (tiles, imports, timings, PINs, visitors) is never tried. | Behind the scenes (Test) | S3 (smaller) | to fix | Shared | B-24 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 279 | Panel tests use a fake server that always answers, so failed saves, no internet, empty lists, loading and not-online states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-13 |

### Server

**Server** (17)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 282 | Tests run at one fixed moment, so expiry windows, day limits, midnight in India, keep times and 'after N days' rules are never exercised. | Behind the scenes (Tests) | S2 (serious) | to fix | Shared | B-05 |
| 283 | Server change files say by hand whether they are live, and nobody updates them after they are applied. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | A-56 |
| 284 | Database change files are not safe to run again and the live state is not checked against them, so re-running an old step undoes later ones. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | C-52 |
| 285 | Cloud run setup is copied by hand into each run, so fixes and versions drift. | Behind the scenes (Cloud run) | S3 (smaller) | to fix | Shared | D-72 |
| 286 | Alerts, bell lines, pop-ups and phone notifications are built in many places with no shared test of who gets them, what they say, where they open... | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-15 |
| 287 | Server functions and HQ routes are added without a rule that each has a database or route test. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-18 |
| 288 | Nightly clean-ups, scheduled runs and automatic starts are tested, if at all, on one row and only when every step works. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-31 |
| 289 | The public gym-server addresses and relay pass-through are tested only for their main page, not headers, unknown addresses or upgrades. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-32 |
| 290 | Tests start from an empty database and a single fresh path, never from last version's data, re-runs, passing time or every payment company. | Behind the scenes (Tests) | S3 (smaller) | to fix | Shared | A-53 |
| 291 | Cloud build runs pull outside code by moving versions, paste typed inputs into commands, have unlimited access passes and print account details to... | Behind the scenes (Cloud build) | S3 (smaller) | to fix | Shared | A-51 |
| 292 | The release and CI workflows' safety stops are written as workflow text with no self-test run on every push. | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | B-21 |
| 293 | CI checks can show green while testing nothing (skipped, warn-only, re-run, never triggered). | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | D-49 |
| 294 | The release checks prove only one path (last release, stock emulator, GitHub copy, phone without watch, one deploy order). | Behind the scenes (release checks) | S3 (smaller) | to fix | Shared | C-34 |
| 295 | Daily and hourly caps (questions, orders, messages, codes, crash reports, help) are each counted their own way and no test fills a cap to its edge. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-26 |
| 296 | Privileged actions write log rows but tests never read them back, and one action writes none. | Behind the scenes (log rows) | S3 (smaller) | to fix | Shared | B-29 |
| 297 | The feature map and set-up notes are hand-kept, not read from live state, so they say things are off or waiting that are live. | Behind the scenes (feature map) | S3 (smaller) | to fix | Shared | D-33 |
| 298 | The service rests on one person's accounts, domains and single-copy keys with no written way back, so losing one account or key breaks the service. | Behind the scenes (one person's accounts) | S3 (smaller) | to fix | Shared | C-18 |

## 4. Your features and ideas (not problems) (17)

### Phone app

**Routines and plans** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 299 | Guided tours for new users | Weekly (routine) | feature | to fix | Shared | F260, O-19 |

**Notifications and pop-ups** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 300 | Automatic payment reminders | Weekly (payment) | feature | to fix | Redo | F271, O-26 |

**Profile, history and progress** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 301 | Member photo required, face check only warns | Weekly (photo) | feature | to fix | Check | F272, O-38 |
| 307 | Member profile shows if the member uses the app | Rare (stalled) | feature | to fix | Check | F268, O-23 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 302 | Start with Google only and hide the Gym tab for people without a gym | Weekly (Gym tab) | idea | to fix | Check | F263, O-37 |
| 306 | A person who is a member of more than one gym | Rare (more than one gym) | feature | to fix | Shared | F264, O-18 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 303 | One QR code on the door for check-in and install | Setup (QR) | feature | to fix | Redo | F273, O-39 |

**Across the app** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 304 | Shared links carry only the app link | Cannot tell | feature | to fix | Shared | F275, O-28 |
| 305 | Link with calorie apps like Lose It | Cannot tell | idea | to fix | Shared | F278, O-33 |

### Admin app and HQ

**Admin: members and gym** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 308 | Pause (vacation mode) controlled by the gym owner | Weekly (offers) | feature | to fix | Shared | F265, O-20 |
| 309 | Member search in the admin panel | Weekly (search) | feature | to fix | Shared | F266, O-21 |
| 310 | The gym sees a member's workouts only with their OK | Weekly (history) | feature | to fix | Shared | F269, O-24 |

**Admin app** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 311 | Admin panel refreshes every three seconds | Weekly (refreshes) | feature | to fix | Shared | F270, O-25 |

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 312 | HQ is told of feedback and enquiries, with automatic replies | Cannot tell | feature | to fix | Shared | F274, O-27 |

### Server

**Server** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 313 | Research TLA+ for finding logic bugs | Weekly (search) | idea | to fix | Shared | F279, O-35 |

### Website and store listing

**Website and store listing** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 314 | A watch picture on the Play listing | Cannot tell | feature | to fix | Shared | F276, O-29 |
| 315 | A 20 to 30 second promo video | Cannot tell | feature | to fix | Shared | F277, O-30 |

## Closed (142)

- A-01: waiting for release; closed by card R-631 (not live yet: 0102 (database change))
- A-02: closed by card R-653 (live: HQ deploy-hq-20261210T164930Z, admin panel deploy-panel-20261211T221012Z, phone app v0.81.0, database changes applied)
- A-05: closed by card R-632 (live: phone app v0.81.0)
- A-06: waiting for release; closed by card R-633 (not live yet: plus-check (database change))
- A-07: waiting for release; closed by card R-631 (not live yet: 0102 (database change))
- A-08: waiting for release; closed by card R-944 (not live yet: admin panel, phone app)
- A-12: waiting for release; closed by card R-631 (not live yet: 0102 (database change))
- A-17: closed by card R-632 (live: phone app v0.81.0)
- A-20: waiting for release; closed by card R-630 (not live yet: phone app)
- A-23: closed by card R-632 (live: phone app v0.81.0)
- A-26: closed by card R-632 (live: phone app v0.81.0)
- A-35: closed by card R-632 (live: phone app v0.81.0)
- A-37: waiting for release; closed by card R-795 (not live yet: phone app)
- A-47: waiting for release; closed by card R-633 (not live yet: plus-check (database change))
- A-62: closed by card R-765 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0)
- A-64: closed by card R-725 (live: phone app v0.81.0)
- B-03: waiting for release; closed by card R-631 (not live yet: 0102 (database change))
- B-06: closed by card R-632 (live: phone app v0.81.0)
- B-07: closed by card R-632 (live: phone app v0.81.0)
- B-40: closed by card R-632 (live: phone app v0.81.0)
- B-41: closed by card R-703 (live: phone app v0.81.0)
- C-01: closed by card R-653 (live: HQ deploy-hq-20261210T164930Z, admin panel deploy-panel-20261211T221012Z, phone app v0.81.0, database changes applied)
- C-02: waiting for release; closed by card R-634 (not live yet: phone app)
- C-04: closed by card R-632 (live: phone app v0.81.0)
- C-07: waiting for release; closed by card R-631 (not live yet: 0102 (database change))
- C-09: closed by card R-632 (live: phone app v0.81.0)
- C-25: waiting for release; closed by card R-634 (not live yet: phone app)
- C-28: waiting for release; closed by card R-634 (not live yet: phone app)
- C-54: closed by card R-728 (live: phone app v0.81.0)
- C-63: waiting for release; closed by card R-702 (not live yet: phone app), R-708 (live: phone app v0.81.0)
- C-64: waiting for release; closed by card R-731 (not live yet: phone app)
- C-74: waiting for release; closed by card R-631 (not live yet: 0102 (database change))
- C-81: closed by card R-769 (live: phone app v0.81.0)
- C-83: closed by card R-700 (live: phone app v0.81.0)
- C-84: closed by card R-846 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0)
- C-85: closed by card R-845 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0)
- C-86: closed by card R-701 (live: phone app v0.81.0)
- D-01: closed by card R-667 (live: tooling on main)
- D-02: waiting for release; closed by card R-630 (not live yet: phone app)
- D-03: waiting for release; closed by card R-634 (not live yet: phone app)
- D-04: waiting for release; closed by card R-634 (not live yet: phone app)
- D-05: waiting for release; closed by card R-792 (not live yet: phone app)
- D-08: waiting for release; closed by card R-634 (not live yet: phone app)
- D-09: waiting for release; closed by card R-946 (not live yet: 0142 (database change), 0144 (database change), phone app)
- D-19: closed by card R-844 (live: HQ deploy-hq-20261210T164930Z, admin panel deploy-panel-20261211T221012Z, phone app v0.81.0, database changes applied)
- D-21: waiting for release; closed by card R-631 (not live yet: 0102 (database change))
- D-24: waiting for release; closed by card R-763 (not live yet: phone app)
- D-46: closed by card R-764 (live: phone app v0.81.0)
- D-65: waiting for release; closed by card R-630 (not live yet: phone app)
- D-66: closed by card R-775 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0, watch app v0.81.0)
- D-70: closed by card R-632 (live: phone app v0.81.0)
- D-77: closed by card R-728 (live: phone app v0.81.0)
- D-79: closed by card R-728 (live: phone app v0.81.0)
- D-80: closed by card R-728 (live: phone app v0.81.0)
- F254: waiting for release; closed by card R-791 (not live yet: phone app)
- F335: waiting for release; closed by card R-998 (not live yet: admin panel, phone app)
- O-01: closed by card R-689 (live: phone app v0.81.0, watch app v0.81.0)
- O-02: closed by card R-674 (live: phone app v0.81.0, watch app v0.81.0), R-689 (live: phone app v0.81.0, watch app v0.81.0)
- O-05: closed by card R-636 (live: phone app v0.81.0, watch app v0.81.0)
- O-06: closed by card R-750 (live: phone app v0.81.0)
- O-07: waiting for release; his list says: Built; its row is redesigned in O-36
- O-08: closed by card R-707 (live: phone app v0.81.0)
- O-09: closed by card R-707 (live: phone app v0.81.0)
- O-10: closed by card R-707 (live: phone app v0.81.0)
- O-12: closed by card R-707 (live: phone app v0.81.0)
- O-13: his list says: Done (phone sign-in, 0.80.0, in Google review)
- O-22: closed by card R-692 (live: admin panel deploy-panel-20261211T221012Z)
- O-34: his list says: Not MettleUp
- O-36: closed by card R-637 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0)
- O-40: closed by card R-636 (live: phone app v0.81.0, watch app v0.81.0)
- R-635: card R-635 (live: tooling on main): Today's news stays gone after a very fast Money and back; admin tests close phones earlier tests left open
- R-638: waiting for release; card R-638 (not live yet: 0103 (database change)): Add drop set from the exercise card menu; no rest before a drop set (owner 28 Nov)
- R-648: waiting for release; card R-648 (not live yet: 0103 (database change), 0105 (database change)): A proven phone number alone finds and links a member (no first-name match)
- R-649: waiting for release; card R-649 (not live yet: 0104 (database change), 0105 (database change)): One app member = one remembered person on the gym's list (shared family numbers)
- R-657: waiting for release; card R-657 (not live yet: phone app): A new member does not get a pile of old gym messages: only fresh news from before joining shows, with no red dot and...
- R-658: waiting for release; card R-658 (not live yet: phone app): Back from WhatsApp, the check screen says "Checking..." at once and the big Open WhatsApp button goes away; only...
- R-660: waiting for release; card R-660 (not live yet: phone app): Active workout target numbers a coach would give: realistic reps after a weight step, the routine's rep range, the...
- R-669: card R-669 (live: phone app v0.81.0): Member app My orders shows both facts on every shop order: where it is (Ordered, Ready, Collected, Cancelled) and...
- R-670: card R-670 (live: admin panel deploy-panel-20261211T221012Z): Today's member news (a payment, a new member) leaves Today after the owner opens another page and comes straight...
- R-673: card R-673 (live: phone app v0.81.0): Workout screen target box follow-ups from the R-660 picture review (approval item 7: b, f, g, a, h, c) plus item 6...
- R-680: waiting for release; card R-680 (not live yet: phone app): Erase never shows the app's own trouble; two plain choices (Start over on this phone / Delete my account); a sign-in...
- R-687: waiting for release; card R-687 (not live yet: phone app): Admin app bell: every History card opens something you can see (F232, fix queue item 4)
- R-688: waiting for release; card R-688 (not live yet: phone app): F225: the workout screen shows a running total (kg lifted and sets) from the first set, so an empty workout or a new...
- R-690: card R-690 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0): Active workout: the KG and REPS boxes keep their size after the phone turns or comes back from a sideways app
- R-691: card R-691 (live: phone app v0.81.0, watch app v0.81.0): When the app cannot read or save, it first tries again quietly; a member sees a calm message only if that fails too...
- R-693: card R-693 (live: admin panel deploy-panel-20261211T221012Z): Admin app Dues list on a phone: the age reads 'due for 70 days', not a bare '70 days'
- R-698: waiting for release; card R-698 (not live yet: phone app): The next set's suggestion always beats last time, or says why it holds (F227: a body-weight squat far past its rep...
- R-699: card R-699 (live: phone app v0.81.0): Workout complete screen: the link reads 'See each exercise', not 'See each exercise (4)' after a sheet that said '3...
- R-704: card R-704 (live: phone app v0.81.0): Erase and start over, later fixes: a short 'Everything erased.' bar, one red button, clearer welcome and Light or...
- R-705: waiting for release; card R-705 (not live yet: phone app): Workout screen: the running total wraps instead of ending in '...', the 'WORKOUT DURATION' caption steps aside once...
- R-709: card R-709 (live: phone app v0.81.0): Every number box keeps each key a member types slowly: weight and reps in a live workout, a machine's speed, incline...
- R-715: waiting for release; card R-715 (not live yet: phone app): iPhone first store build: no Google sign-in or Plus buying on iPhone, a rest-over sound and buzz, no edge swipe out...
- R-716: card R-716 (live: phone app v0.81.0): iPhone Apple basics for the first store build: privacy manifest, encryption answer, minimum iOS 18.0, true...
- R-720: card R-720 (live: phone app v0.81.0): iPhone: the rest-over sound and buzz also come when the app is in the background, closed by the system or the phone...
- R-721: waiting for release; card R-721 (not live yet: phone app): MettleUp Plus for gym members only (no buying, no prices), a 4-routine limit on Basic, a "Connect your gym...
- R-722: card R-722 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0, watch app v0.81.0): Release notes: up to 5 picked lines plus an optional 6th line "Stability improvements." from a flag; every place...
- R-723: card R-723 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0, watch app v0.81.0): The watch says what is new after it updates: a one-time 'New on your watch' card (up to 2 lines, one tap closes it)...
- R-724: card R-724 (live: phone app v0.81.0, watch app v0.81.0): Watch lock cloud test (test only, no app change): a phone on Basic starts a workout and the watch keeps it; the...
- R-726: card R-726 (live: phone app v0.81.0): Finish screen: one clear line after a clearly lighter workout (short sleep or too little protein, look after both)...
- R-727: waiting for release; card R-727 (not live yet: phone app): F285: an exercise new to a routine starts with last time's numbers from any workout (PREVIOUS, the row hints, last...
- R-729: card R-729 (live: phone app v0.81.0): F293: a routine file a member opens asks before it passes Basic's 7 exercises of their own (adds what fits and names...
- R-730: card R-730 (live: phone app v0.81.0, watch app v0.81.0): The watch's "needs MettleUp Plus" screen shows its whole message on every watch size and text size, and the locked...
- R-732: card R-732 (live: phone app v0.81.0): Active workout: the Target box above the sets says only what the set rows cannot (a first time, an easy week, try a...
- R-779: card R-779 (live: admin panel deploy-panel-20261211T221012Z): Admin app Members: people who joined only in the app show in All members with an 'Only in the app' tag, and every...
- R-780: card R-780 (live: phone app v0.81.0): Gym icon on the home screen: when the phone blocks Android's question (Realme, Oppo, Vivo, Xiaomi), say so and open...
- R-781: card R-781 (live: admin panel deploy-panel-20261211T221012Z, phone app v0.81.0): One gate QR: a member already in the gym who scans the join QR gets 'Check in now' (one tap checks them in)
- R-782: waiting for release; card R-782 (not live yet: phone app): Gate QR to unlocked app: poster benefits, Play keeps the gym code, ask name and phone once, connect-gym screen...
- R-783: card R-783 (live: phone app v0.81.0): Gym settings, What-my-gym-sees and report cards look solid white on Android (no darker box inside)
- R-784: waiting for release; card R-784 (not live yet: phone app): Shop bag: "Place order" never spins for good and one tap makes one order; a failed order says so and the button...
- R-787: card R-787 (live: phone app v0.81.0): After-workout card: one fixed line that never changes from workout to workout (F304), locked by a test
- R-788: waiting for release; card R-788 (not live yet: phone app): Exercise search understands body areas: 'back' finds Lat Pulldown, 'legs' finds squats, 'core' finds planks (English...
- R-858: waiting for release; card R-858 (not live yet: phone app): The workout share picture never shows a number that gives away the member's body weight (the '+N kg more than...
- R-862: waiting for release; card R-862 (not live yet: phone app): Two Apple review fixes for the first iPhone release: gym mates no longer see each other's bio, and both help boxes...
- R-866: waiting for release; card R-866 (not live yet: admin panel, phone app): F302-F307 words (2 Dec list): 'check' becomes 'verify' on every WhatsApp verify screen (phone, panel, join page...
- R-867: card R-867 (live: phone app v0.81.0): 0.81.0 What's new: owner's pick of 3 Dec 2026 (4 lines + Stability improvements)
- R-872: waiting for release; card R-872 (not live yet: phone app): The round chat button covers words on the Gym tab card
- R-875: card R-875 (live: phone app v0.81.0): QA builds only: a test link that shows the REAL next What's new lines on the update screen (proof for R-867)
- R-878: waiting for release; card R-878 (not live yet: phone app): A camera that cannot start never crashes the app: the gym QR scanner and the photo screens say so calmly and log why
- R-891: waiting for release; card R-891 (not live yet: phone app): Connect your gym: a second button 'Connect with my phone number' that opens Find my gym, for members who cannot scan...
- R-893: waiting for release; card R-893 (not live yet: admin panel, phone app): Sell membership: the desk types the discount with a reason and picks the day the rest is paid; that day drives the...
- R-903: card R-903 (live: admin panel deploy-panel-20261211T221012Z): The privacy notice (mettleup.fit/privacy, English and Hindi) is true for the iPhone app too
- R-908: waiting for release; card R-908 (not live yet: phone app): Terms changed sheet: one title, two boxes with Learn more (owner's minimal board), and Agree closes it for good (it...
- R-910: waiting for release; card R-910 (not live yet: phone app, watch app): Untrue privacy and deletion lines in the member app made true (owner-approved words), the target box line shortened...
- R-912: waiting for release; card R-912 (not live yet: phone app): After a Play install, the app keeps looking for the gym from Google Play past the welcome, and a restored backup...
- R-914: waiting for release; card R-914 (not live yet: 0151 (database change), admin panel, phone app): Reinstalling the member app: the older of two same-name app entries shows 'Possible duplicate' with Remove older one...
- R-916: card R-916 (live: admin panel deploy-panel-20261211T221012Z): Members: an app member with no confirmed number can be added to the list (name filled in, the desk types the number)...
- R-917: waiting for release; card R-917 (not live yet: 0133 (database change), phone app): A new member who scans the gym's QR joins that gym first, verifies once with WhatsApp after joining, and is never...
- R-919: waiting for release; card R-919 (not live yet: phone app): The workout notification says why it paused, how long you trained, and what to do next ("Workout paused" / "No sets...
- R-921: card R-921 (live: admin panel deploy-panel-20261211T221012Z): Opening the quick-buttons sheet forgets the last arrow press, so a press from before Done never moves the wrong row...
- R-926: waiting for release; card R-926 (not live yet: phone app): The gym's invite poster and WhatsApp invite promise 'See your membership' instead of 'Check in with your phone', a...
- R-934: waiting for release; card R-934 (not live yet: phone app): On every page the last button and row scroll fully clear of the phone's bottom bar, with the round Help button on or off
- R-942: waiting for release; card R-942 (not live yet: phone app): The backup never stops silently: waiting changes send after a sign-in, the status tells the true reason, the sign-in...
- R-950: waiting for release; card R-950 (not live yet: admin panel, phone app): 'Not on the gym's list' offers Become a member / Renew your plan and Contact the front desk (WhatsApp, else a call)...
- R-951: waiting for release; card R-951 (not live yet: phone app): Active workout: PREVIOUS uses your latest time when this routine's own record is over 8 weeks old (F350); the...
- R-954: waiting for release; card R-954 (not live yet: phone app): Profile: each month in the workout list gets a clear heading ("December 2026", "3 workouts" under it) instead of a...
- R-957: waiting for release; card R-957 (not live yet: phone app): Every per-exercise total says "Total of all sets": the box keeps its heading after the last set; See exercises, the...
- R-961: waiting for release; card R-961 (not live yet: phone app): Card 96 split at his word: the 8-week PREVIOUS rule (F350) is switched off and goes back to the backlog; the...
- R-966: waiting for release; card R-966 (not live yet: phone app): A fresh install opens the normal welcome unless the gym link was tapped just before it; pulling down on the Gym tab...
- R-972: waiting for release; card R-972 (not live yet: phone app): R-917 verify with WhatsApp: a failed save on the phone is told (WhatsApp not opened silently); a fast double tap...
- R-974: waiting for release; card R-974 (not live yet: phone app): One WhatsApp check per tap on Find my gym, the welcome phone sign-in and Settings phone backup; a refused delete on...
- R-978: waiting for release; card R-978 (not live yet: 0153 (database change)): Gym desk: one member form everywhere, Decline that asks first with a team-only reason, and the UPI ID the money went...
- R-999: waiting for release; card R-999 (not live yet: 0154 (database change), admin panel): A gym's page, its AI helper, the join form, the renew list and the owner's assistant show every plan (up to 100) and...

## Not placed (13)

- R-1007 The bell sorts every item into Do now, Today and History, with one-verb buttons and one count everywhere (Design A): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1008 Members pick what their message is about (8 topics), not who reads it; the gym's fixed routing decides the readers, and a complaint about a person never...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1009 One door rule per gym for the check-in poster: let in and tell the desk (default), a few extra days, or send to the desk first; ended plans and late fees alike: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1010 The entry machine follows the same door rule (7-day cap under tell; one-day pass), logic and tests only, gate worker not deployed: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-882 Both phones, same journeys: a machine check that every member or gym journey that differs on iPhone has the owner's yes by name: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-885 Release gate: a phone-test-only fix finishes a red round with a partial run; phone flows are tried the day they change; version bumps start the gate's runs...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-900 The iPhone build reaches TestFlight from GitHub: the store build is signed for the App Store without needing a registered iPhone: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-927 A whole phone run can no longer cancel a running one or be started for a test-only fix: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-929 Code reaches main only after its own CI passed on top of current main (land/** branches and a landing robot): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-949 Tracker and fix queue never list a fix as open when its card's code is already in a release: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-956 iPhone test runs stop failing before the app opens: a longer start-up wait for the test robot and one automatic retry when it does not start: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-958 Deploy tooling: a commit that named the wrong card is judged under the right one, and preview links for UAT before a Worker goes live: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-960 Release approval cards keep every comment he writes and every reply, as one conversation (was: a new comment replaced the old one): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
