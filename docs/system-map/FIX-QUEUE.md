# Fix queue

Made 2026-12-26 08:06 by a script (scripts/audit/fix_queue.py, R-668 and R-706); never edit by hand, run the script again. Claude takes the top item marked "to fix" whenever a helper is free.

How it is ordered (30 Nov 2026): the Android phone app first, then the watch, then the admin app and HQ, the server and the website. Inside each, by how many members meet the problem and how often: every workout (start, log a set, rest, finish), then weekly (history, messages, shop, reminders, backup), then setup (sign-in, first run), then the ones whose words do not say. Then how much it hurts: the most dangerous audit problems (S1), your finds broken today, serious audit problems (S2), your other finds, then the smaller ones (S3, S4). S1 problems stay at the top of their part (phone, watch, admin and so on) however often members meet them. Rare problems (only with the largest text, a failed read, the phone sideways, old data, midnight and so on) come after every problem members meet; behind-the-scenes work (tests, releases, records) after those; your features and ideas last. Small fixes on one screen (words, a label, a colour) sit together, so one pass clears them.

How often and the iPhone tag are worked out by the script from short tables (the words of the problem and the files its fix touches), never typed per item. iPhone: Shared = the fix is in code both phones run; Redo = Android-only code (Health Connect, Android notifications, keyboard, back button, the Wear OS watch), the iPhone needs its own version; Check = shared code that may behave differently on an iPhone, so test it there. The iPhone list is IPHONE-CHECKLIST.md next to this page.

Open items: 325 (279 to fix, 41 in progress, 5 waiting for your answer). Closed: 255 (210 live, 45 built and waiting for the release or a live step). Not placed: 14.

| Section | Items | Phone app | Watch app | Admin app and HQ | Server | Website and store listing |
|---|---|---|---|---|---|---|
| Problems members meet | 207 | 72 | 8 | 96 | 27 | 4 |
| Rare problems (an odd setting or moment) | 48 | 22 | 2 | 20 | 4 | 0 |
| Behind the scenes (no member sees it directly) | 53 | 26 | 1 | 10 | 16 | 0 |
| Your features and ideas (not problems) | 17 | 9 | 0 | 5 | 1 | 2 |

iPhone: 245 shared, 25 redo, 55 check.

## Next 15 to fix

| Next | # | What | Where | How often | Hurts | iPhone |
|---|---|---|---|---|---|---|
| 1 | 2 | The workout finish screen: one orange card instead of two parts that repeat the kg | Phone app: Finish screen | Every workout (finish screen) | your find, broken today | Shared |
| 2 | 4 | UPI payment declined by PhonePe and Paytm "for security reasons" | Phone app: Gym tab and shop | Weekly (payment) | your find, broken today | Shared |
| 3 | 6 | iPhone members get gym alerts | Phone app: Notifications and pop-ups | Weekly (alerts) | your find, broken today | Redo |
| 4 | 7 | Add member: "Photo (optional)" on the name step, with the member's own photo when they added one | Phone app: Profile, history and progress | Weekly (Photo) | your find, broken today | Check |
| 5 | 8 | A returning member sees the routines and the body-part start without scrolling | Phone app: Routines and plans | Weekly (routines) | your find, broken today | Check |
| 6 | 9 | The photo backup switch was moved out of reach, so members cannot turn it off. | Phone app: Profile, history and progress | Weekly (photo) | S2 (serious) | Check |
| 7 | 10 | R-631 rest (next release): slice B remainder (data agreement, terms, delete-by-number page, websites, help articles... | Phone app: Across the app | Weekly (message) | a change card already open | Shared |
| 8 | 11 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | Phone app: Plus and the coach | Weekly (payments) | a change card already open | Check |
| 9 | 12 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Phone app: Gym tab and shop | Weekly (offers) | a change card already open | Redo |
| 10 | 17 | A member paying the gym by UPI has no way to tell the gym. | Phone app: Gym tab and shop | Weekly (paying) | S3 (smaller) | Shared |
| 11 | 18 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Phone app: Profile, history and progress | Weekly (Progress) | S3 (smaller) | Check |
| 12 | 19 | Money and weights are rounded in many places with different rules instead of one formatter. | Phone app: Across the app | Weekly (Money) | S3 (smaller) | Check |
| 13 | 20 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Phone app: Across the app | Weekly (History) | S3 (smaller) | Shared |
| 14 | 22 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Phone app: Across the app | Weekly (offers) | S3 (smaller) | Check |
| 15 | 23 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Phone app: Notifications and pop-ups | Weekly (badges) | S3 (smaller) | Check |

## 1. Problems members meet (207)

### Phone app

**Active workout** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 1 | iPhone, live workout: typed numbers sit at the top of the KG and REPS boxes | Every workout (live workout) | your find, broken today | in progress R-1133 (in progress) | Check | F472 |
| 61 | Every library exercise gets a picture in one look, and the library holds every common gym exercise | Cannot tell | a change card already open | to fix | Shared | R-869 |

**Finish screen** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 2 | The workout finish screen: one orange card instead of two parts that repeat the kg | Every workout (finish screen) | your find, broken today | to fix | Shared | F456 |

**Plus and the coach** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 3 | The Plus plan check runs before the phone's data is ready at app start | Weekly (payments) | your find, broken today | in progress R-1132 (in progress) | Check | F462 |
| 11 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | Weekly (payments) | a change card already open | to fix | Check | R-870 |
| 13 | MettleUp Plus can be bought on iPhone with Apple's in-app purchase, so the Plus/Basic split can go on for iPhone... | Weekly (payments) | a change card already open | in progress R-899 (in progress) | Check | R-899 |
| 15 | Plan page feel fixes found on iPhone that apply to both phones (free-month badge, what happens after the free month... | Weekly (badge) | a change card already open | in progress R-906 (partly built) | Check | R-906 |
| 50 | The hidden AI coach can be switched back on without safety rules, a report button, an app-side delete confirm, a live number check or a... | Setup (privacy) | S3 (smaller) | to fix | Shared | A-33 |

**Gym tab and shop** (8)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 4 | UPI payment declined by PhonePe and Paytm "for security reasons" | Weekly (payment) | your find, broken today | to fix | Shared | F430 |
| 12 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Weekly (offers) | a change card already open | to fix | Redo | R-880 |
| 17 | A member paying the gym by UPI has no way to tell the gym. | Weekly (paying) | S3 (smaller) | to fix | Shared | C-88 |
| 26 | Edits and deletes on one side are not pushed to the copies held elsewhere (member app, gym mates, gym offer counts). | Weekly (offer) | S3 (smaller) | to fix | Shared | D-55 |
| 57 | Security find, details kept privately. | Cannot tell | S2 (serious) | to fix | Shared | D-11 |
| 59 | After checking in, 'Done' always lands on the gym page, never on an older check-in page left open underneath | Cannot tell | a change card already open | to fix | Shared | R-835 |
| 60 | Gym mates: Report and Block on a mate's page, then bios come back on both phones | Cannot tell | a change card already open | to fix | Shared | R-868 |
| 68 | Leads from the member app are sent once, thinly and unlabelled, because the lead path was built without retry, detail or a source label. | Cannot tell | S3 (smaller) | in progress R-818 (partly built) | Shared | C-51 |

**Routines and plans** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 5 | Making a routine: a "Save" button, not only "Start" | Weekly (routine) | your find, broken today | in progress R-1123 (live), R-1133 (in progress) | Check | F420 |
| 8 | A returning member sees the routines and the body-part start without scrolling | Weekly (routines) | your find, broken today | to fix | Check | F458 |
| 27 | Gym plan sync to the phone has no clear merge rule for deleted or edited folders, so trainer changes are lost or lead nowhere. | Weekly (Gym plan) | S3 (smaller) | to fix | Shared | D-62 |

**Notifications and pop-ups** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 6 | iPhone members get gym alerts | Weekly (alerts) | your find, broken today | to fix | Redo | F444 |
| 23 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Weekly (badges) | S3 (smaller) | to fix | Check | D-57 |
| 25 | Full-screen pop-ups (phone update, watch update, free month) decide on their own when to show, so one hides or blocks another for good. | Weekly (pop-ups) | S3 (smaller) | to fix | Shared | C-69 |
| 30 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. (small) | Weekly (Notification) | S4 (smallest) | to fix | Check | A-69 |

**Profile, history and progress** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 7 | Add member: "Photo (optional)" on the name step, with the member's own photo when they added one (small) | Weekly (Photo) | your find, broken today | to fix | Check | F453 |
| 9 | The photo backup switch was moved out of reach, so members cannot turn it off. | Weekly (photo) | S2 (serious) | to fix | Check | A-26 |
| 18 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Weekly (Progress) | S3 (smaller) | to fix | Check | D-38 |
| 58 | Link a person to their gym by updated email too | Cannot tell | your find | to fix | Shared | F259, O-14 |

**Across the app** (24)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 10 | R-631 rest (next release): slice B remainder (data agreement, terms, delete-by-number page, websites, help articles... | Weekly (message) | a change card already open | to fix | Shared | R-865 |
| 16 | Member import never makes up dues: a price with no paid amount asks once, ended plans never owe, and the preview... | Weekly (import) | a change card already open | in progress R-1065 (in progress) | Shared | R-1065 |
| 19 | Money and weights are rounded in many places with different rules instead of one formatter. | Weekly (Money) | S3 (smaller) | to fix | Check | A-32 |
| 20 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Weekly (History) | S3 (smaller) | to fix | Shared | C-59 |
| 22 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Weekly (offers) | S3 (smaller) | to fix | Check | C-32 |
| 24 | Refreshes are throttled by a time window alone, so a real change (a pop-up tap, new workout days) waits out or is thrown away by the window. | Weekly (Refreshes) | S3 (smaller) | to fix | Shared | C-57 |
| 28 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | Weekly (sharing) | S3 (smaller) | to fix | Check | D-32 |
| 29 | The rule that hides a note line repeating the workout name, meant for imported workouts, runs on every workout and hides the member's own first line. (small) | Weekly (imported) | S4 (smallest) | to fix | Shared | B-43 |
| 31 | Add member: the bill shows a plan price on steps 1 and 2, with no plan picked | Setup (onboarding) | your find, broken today | to fix | Shared | F452 |
| 35 | Back from the "Try again" screen drops the member inside the app with nothing | Setup (onboarding) | your find, broken today | to fix | Shared | F426 |
| 51 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | Setup (restore) | S3 (smaller) | to fix | Check | C-68 |
| 54 | A watch update prompt hides after Back and leaves no lasting sign. | Setup (update prompt) | S3 (smaller) | to fix | Check | A-65 |
| 55 | A gym that goes online half-way: a row that was removed comes back | Cannot tell | your find, broken today | to fix | Shared | F558 |
| 56 | Supabase log reading is over the free limit | Cannot tell | your find, broken today | in progress R-1177 (in progress) | Redo | F604 |
| 62 | Get back in with your phone number, and one number belongs to one account | Cannot tell | a change card already open | in progress R-1062 (partly built) | Shared | R-1062 |
| 63 | The box you type in shows above the keyboard. This part: the gym code box and its "Next" button, Android and iPhone | Cannot tell | a change card already open | in progress R-1156 (in progress) | Check | R-1156 |
| 64 | Three small rule changes: sister places in a plan, two push questions become remarks, a run in two fault rows is refused | Cannot tell | a change card already open | in progress R-1294 (in progress) | Redo | R-1294 |
| 65 | Screen and help words are written once and not re-checked when the feature changes, so they promise or name things that are not true. | Cannot tell | S3 (smaller) | to fix | Shared | D-26 |
| 66 | Screen words are written as fixed promises instead of being driven by the real state. | Cannot tell | S3 (smaller) | to fix | Shared | B-30 |
| 67 | Internal names (database step numbers, 'old owner key', 'gym server', system prefixes, the old brand kind) reach people. | Cannot tell | S3 (smaller) | to fix | Shared | C-37 |
| 69 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | Cannot tell | S3 (smaller) | to fix | Check | C-17 |
| 70 | Security find, details kept privately. (small) | Cannot tell | S4 (smallest) | to fix | Shared | A-71 |
| 71 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. (small) | Cannot tell | S4 (smallest) | to fix | Check | C-90 |
| 72 | House style rules (never 'OK', sentence case, plain true lines) are known but not enforced, so individual lines slip through clumsy or untrue. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-92 |

**Settings, backup and erase** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 14 | App Store iPhone pictures: 8 real iPhone captures with no Demo data bar (record message, lift chart and muscle map... | Weekly (message) | a change card already open | in progress R-902 (partly built) | Check | R-902 |
| 21 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | Weekly (exports) | S3 (smaller) | in progress R-1132 (in progress), R-1289 (parked, not started), R-798 (parked, not started) | Shared | D-68 |

**Sign-in and joining** (16)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 32 | iPhone App Store review: 3 blockers are not built | Setup (launch) | your find, broken today | to fix | Check | F464 |
| 33 | New-terms screen gets pushed away by the "join another gym" pop-up | Setup (terms) | your find, broken today | to fix | Shared | F348 |
| 34 | A member of one gym who opens another gym's link still sees the old join screen | Setup (join) | your find, broken today | to fix | Shared | F391 |
| 36 | The "Start again" button moves under the member's finger on the WhatsApp waiting screen | Setup (WhatsApp) | your find, broken today | to fix | Check | F441 |
| 37 | After sign-in, or after Skip, the app opens on the Workout tab with no jump through the Gym tab | Setup (sign-in) | your find, broken today | to fix | Shared | F447 |
| 38 | The phone's "Allow notifications" question comes right after the WhatsApp verify | Setup (WhatsApp) | your find, broken today | to fix | Redo | F450 |
| 40 | Sign-in words: 'Verify with WhatsApp' and 'verified' (small) | Setup (Sign-in) | your find | in progress R-696 (partly built) | Shared | F256, O-15 |
| 43 | Explain why a first name is asked when someone signs up without a gym. (small) | Setup (first name) | your find | to fix | Shared | O-16 |
| 44 | First name and last name: two separate fields, both required. (small) | Setup (First name) | your find | to fix | Shared | O-17 |
| 45 | The gym sync sign-in card has no forgotten-password path. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | C-97 |
| 46 | Join journey, groups B and C and the first-day repairs: one way to join in the app, true answers | Setup (Join) | a change card already open | in progress R-1148 (in progress) | Check | R-1148 |
| 47 | A message planned for a later day keeps its WhatsApp button after a reload | Setup (WhatsApp) | a change card already open | in progress R-1253 (in progress) | Shared | R-1253 |
| 48 | Welcome back shows only for an account that exists, and each of its buttons ends right | Setup (Welcome) | a change card already open | to fix | Shared | R-1291 |
| 49 | Two Hindi help videos: a row that opens YouTube where a new member stops, and both videos in Help and feedback | Setup (new member) | a change card already open | in progress R-1334 (in progress) | Check | R-1334 |
| 52 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | Setup (install) | S3 (smaller) | to fix | Check | D-50 |
| 53 | Linking a member found by number or invite to the gym list happens once and is not retried, so the member waits for a QR check-in. | Setup (invite) | S3 (smaller) | to fix | Shared | D-69 |

**Start screen** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 39 | No second pop-up after the gym logo is added | Setup (logo) | your find, broken today | to fix | Shared | F457 |
| 41 | Splash screen blends with the gym logo | Setup (Splash) | your find | to fix | Redo | F261, O-31 |
| 42 | MettleUp logo and gym logo together at launch | Setup (logo) | your find | to fix | Redo | F262, O-32 |

### Watch app

**Watch workout** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 73 | Watch: rate the effort of a plank (a timed set) on the watch | Every workout (effort) | your find, broken today | to fix | Redo | F511 |
| 74 | Watch: steps on the left, heart rate on the right | Every workout (heart rate) | your find | to fix | Redo | F247, O-03 |
| 76 | The active workout screen on the watch goes to the background by itself. | Every workout (active workout) | your find | to fix | Redo | O-05 |
| 78 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. (small) | Every workout (the watch is worn for the workout) | S4 (smallest) | in progress R-1163 (built, waits for the release, covers part of it), R-1175 (built, waits for the release), R-1178 (in progress), R-824 (parked, not started) | Redo | D-88 |

**Watch and phone link** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 75 | Warm-up set data (weight and reps) must sync reliably between the phone and the watch. | Every workout (Warm-up set) | your find | to fix | Redo | O-01 |
| 77 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Every workout (effort) | S3 (smaller) | to fix | Redo | C-73 |
| 79 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Weekly (sync) | S3 (smaller) | in progress R-1161 (in progress), R-825 (skipped) | Redo | D-54 |
| 80 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Setup (install) | S3 (smaller) | in progress R-1160 (in progress), R-1161 (in progress, covers part of it), R-825 (skipped) | Redo | A-58 |

### Admin app and HQ

**Admin: money and dues** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 81 | Member app: a renewal paid online says what is still due if the price went up (small) | Every workout (paid) | your find, broken today | to fix | Shared | F366 |
| 86 | The money records have no refunded or reversed state. | Every workout (paid) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-10 |
| 87 | Whether a payment is test or live is not carried with each payment. | Every workout (payment) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-13 |
| 96 | Receipts, WhatsApp messages and hints each work out their own amounts, dates and plan names instead of reading one shared calculation. | Every workout (Receipts) | S3 (smaller) | to fix | Shared | A-28 |
| 97 | Words about how people pay are fixed text on each screen instead of being read from the gym's one payment setting. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-30 |
| 98 | Payment words in messages, invites and posters are fixed text and do not read the gym's online-pay switch or saved UPI ID. | Every workout (Payment) | S3 (smaller) | to fix | Shared | A-59 |
| 99 | GST is split only when a receipt is printed, never stored, so monthly totals and exports cannot show it. | Every workout (receipt) | S3 (smaller) | to fix | Shared | D-73 |
| 103 | Whether a plan has started, ended, been renewed or is still owed is worked out separately on each screen, so dues, renewals and endings disagree. | Every workout (dues) | S3 (smaller) | in progress R-1186 (built, waits for the release), R-852 (partly built) | Shared | D-52 |
| 158 | Adding a GST number quietly makes every price GST-inclusive without telling the owner. | Cannot tell | S3 (smaller) | to fix | Shared | A-67 |

**Admin: desk and check-in** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 82 | The desk hears about an online join only after the member finishes paying | Every workout (desk) | your find, broken today | to fix | Shared | F429 |
| 83 | "Ask the desk to add me" shows Try again, and the panel gets no alert | Every workout (desk) | your find, broken today | to fix | Shared | F451 |
| 84 | A QR scan first, then the desk: the visit counts for the free days | Every workout (desk) | your find, broken today | to fix | Shared | F615 |
| 92 | Small repairs at the desk: what is typed stays, and a word or a number says what is true | Every workout (desk) | a change card already open | in progress R-1207 (in progress) | Shared | R-1207 |
| 94 | Door machine commands and uploads are fire-and-forget with no acknowledged queue. | Every workout (Door) | S3 (smaller) | to fix | Shared | D-53 |
| 95 | The nightly door update runs inside the admin app instead of on the server. | Every workout (door) | S3 (smaller) | to fix | Shared | C-79 |
| 101 | Server reads return the same answer to every caller instead of shaping it by who asks, so the desk or a stranger learns more than their role should. | Every workout (desk) | S3 (smaller) | to fix | Shared | B-36 |
| 137 | Member and gym status changes (leave, return, lapse, archive, pause, gym leaving) are not one state machine. | Cannot tell | S2 (serious) | to fix | Shared | A-11 |
| 146 | The rule that a member needs classes left is checked only on the screen, so the server books personal training with none left. | Cannot tell | S3 (smaller) | to fix | Shared | B-38 |
| 148 | Past pass visits read the member's current pass company instead of the one saved at the visit. | Cannot tell | S3 (smaller) | to fix | Shared | A-68 |

**HQ dashboard** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 85 | A gym's plan, trial, branch and paid-until state is changed by many separate HQ and payment actions, each with its own logic. | Every workout (paid) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-04 |
| 91 | Free-tier and paid limits have no early warning to MettleUp, so the first sign is a failure. | Every workout (paid) | S2 (serious) | to fix | Shared | D-15 |
| 127 | The open admin app and HQ ring and pop up through their own in-page code, which skips the alert settings, the device switch and the browser's... | Weekly (alert) | S3 (smaller) | to fix | Shared | C-40 |
| 133 | A background check forces sign-in when the session ends and throws away what was being typed. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | D-93 |
| 141 | Work that MettleUp must do by hand arrives through general boxes with no queue, kind or tool in HQ. | Cannot tell | S2 (serious) | to fix | Shared | C-11 |
| 143 | Mail to contact@mettleup.fit stands in HQ at once: saved first, passed on to Gmail, read by the owner in "Needs you"... | Cannot tell | a change card already open | in progress R-1196 (in progress) | Shared | R-1196 |
| 159 | Un-pause sets a fixed status instead of restoring the gym's earlier one. | Cannot tell | S3 (smaller) | to fix | Shared | C-87 |
| 163 | The owner's access list and the HQ log read a fixed list of actions, so new kinds of look or change are left out. | Cannot tell | S3 (smaller) | to fix | Shared | D-58 |
| 171 | An admin or HQ tab left open keeps running the old version, because the page never checks for a new version. | Cannot tell | S3 (smaller) | to fix | Shared | C-53 |

**Admin: assistant and AI** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 88 | The assistant's add-member card does not recompute the joining fee when the plan changes. | Every workout (fee) | S2 (serious) | in progress R-827 (partly built) | Shared | D-25 |
| 117 | The assistant history saves the AI's first suggestion instead of what the owner saved. | Weekly (history) | S3 (smaller) | to fix | Shared | A-66 |
| 128 | AI that writes offers or answers visitors is not told what it must not promise (body results, things the gym never wrote). (small) | Weekly (offers) | S4 (smallest) | to fix | Shared | A-70 |
| 145 | Giving AI credits back is not tied to the task's real status, so a failed give-back leaves a task stuck and a worked task can still be refunded. | Cannot tell | S3 (smaller) | to fix | Shared | C-61 |
| 167 | Closing a sheet, panel or form, or a rewrite, throws away what was typed or spoken. | Cannot tell | S3 (smaller) | to fix | Shared | C-35 |
| 173 | The assistant's wallet check is not reset when the owner switches gym. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-90 |

**Admin: messages and alerts** (14)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 89 | The server accepts role-limited actions and values exactly as the admin app sends them. | Every workout (door) | S2 (serious) | to fix | Shared | A-15 |
| 93 | A test message was left live in every gym's bell. | Every workout (bell) | S3 (smaller) | in progress R-831 (partly built) | Shared | D-81 |
| 109 | One fixed message is used for several real situations (saved vs handed over, PIN vs code, preview vs saved, which folder). | Weekly (message) | S2 (serious) | to fix | Shared | C-06 |
| 110 | Help questions, team replies, alert sign-ups, quick buttons and the shop key are kept per browser or phone instead of per gym and person. | Weekly (alert) | S2 (serious) | in progress R-850 (partly built) | Shared | C-08 |
| 113 | There is no single rule for whether a member can get an app pop-up. | Weekly (pop-up) | S2 (serious) | to fix | Shared | D-07 |
| 114 | Reminders and birthday wishes are assumed to reach the member's phone, with no check of Android's limits or whether the phone shows them. | Weekly (Reminders) | S2 (serious) | to fix | Shared | A-25 |
| 119 | Sends keep no per-member delivery or seen record, so owners, HQ and MettleUp cannot see who got or read a message. | Weekly (message) | S3 (smaller) | to fix | Shared | D-39 |
| 121 | Shown notifications and pop-ups have no 'close when the thing is done or changed' step. | Weekly (notifications) | S3 (smaller) | to fix | Shared | C-26 |
| 122 | There is no one rule that decides when a pop-up may ring (quiet hours, urgent kinds, the daily allowance, grouping edits). | Weekly (pop-up) | S3 (smaller) | to fix | Shared | C-39 |
| 123 | New-question and message alerts compare counts instead of ids, so a question that arrives just after another is answered makes no sound. | Weekly (message) | S3 (smaller) | to fix | Shared | B-37 |
| 124 | Screens and messages name menus, tabs and buttons by hand ('in Profile', 'tap Back up now'). | Weekly (messages) | S3 (smaller) | to fix | Shared | C-22 |
| 129 | Lines that promise a phone notification are written as always true, though delivery depends on the member's settings and the server path. (small) | Weekly (notification) | S4 (smallest) | to fix | Shared | C-94 |
| 151 | Putting a gym online copies once and does not send entries saved during the copy. | Cannot tell | S3 (smaller) | to fix | Shared | C-77 |
| 162 | Bulk work and page loads send requests one after another instead of in one batch. | Cannot tell | S3 (smaller) | to fix | Shared | D-61 |

**Admin app** (37)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 90 | Pending items (requests, leads, prizes, stuck payments, questions) close only through their own button. | Every workout (payments) | S2 (serious) | to fix | Shared | D-10 |
| 100 | Who may see or do what (desk vs owner, branch access, pause rules) is decided screen by screen instead of from one permission rule. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-44 |
| 102 | Each report, tile and summary defines its own count (visits vs members, archived included, fee vs total, GST, partial weeks, cancel time). | Every workout (fee) | S3 (smaller) | to fix | Shared | A-29 |
| 104 | Offers, rewards and leaderboards count activity the server never verified. | Every workout (check-ins) | S3 (smaller) | to fix | Shared | A-43 |
| 107 | Disconnecting the shop does not close it on the server. | Weekly (shop) | S2 (serious) | in progress R-843 (partly built) | Shared | C-14 |
| 112 | The same number (active members, ending this week, kg lifted, week goal, batch count) is counted separately on each screen, file and summary. | Weekly (week) | S2 (serious) | to fix | Shared | C-05 |
| 116 | Old What's new and update notes are never retired or re-checked, so they name old pages, describe things backwards and contradict each other. | Weekly (What's new) | S3 (smaller) | to fix | Shared | A-45 |
| 118 | Screens and saves recompute from the whole history on every open, tick or save instead of keeping running totals, and nothing times this against... | Weekly (history) | S3 (smaller) | to fix | Shared | D-29 |
| 120 | Ideas, nudges and cards do not read the shared record of what was already sent, automated or finished, so they offer the same action again. | Weekly (offer) | S3 (smaller) | to fix | Shared | D-40 |
| 125 | Lists and searches stop at a fixed cap without saying so, because the cap is set per query with no shared 'and N more' pattern. | Weekly (searches) | S3 (smaller) | to fix | Shared | C-56 |
| 130 | PIN set, change and sign-in each carry their own rules and words, so a saved PIN can be followed by a wrong error and a change lock does not grow. | Setup (PIN) | S3 (smaller) | to fix | Shared | C-55 |
| 131 | Picture storage rules and upload tickets are not tied to one gym or to published pages. | Setup (logo) | S3 (smaller) | to fix | Shared | A-50 |
| 132 | The anti-robot box value is not passed on in one of the PIN reset paths. (small) | Setup (PIN) | S4 (smallest) | to fix | Shared | C-98 |
| 134 | Personal training packs are stored as membership plans and not linked to trainers, so plan readers count them and trainers never hear of them. | Cannot tell | S2 (serious) | to fix | Shared | D-18 |
| 135 | Facts are read from free-text names (plan names, friend names, exercise names) instead of fixed ids. | Cannot tell | S2 (serious) | in progress R-842 (partly built) | Shared | A-22 |
| 136 | Security find, details kept privately. | Cannot tell | S2 (serious) | to fix | Shared | D-22 |
| 139 | Screens ship before the server part they call exists live, so a missing server piece reads as 'switched off' or a feature that does nothing. | Cannot tell | S2 (serious) | to fix | Shared | D-23 |
| 140 | Each screen writes its own 'contact MettleUp / tell your gym' line, often with no number, link or fallback. | Cannot tell | S2 (serious) | to fix | Shared | C-03 |
| 142 | Owner panel: a support-access window that opened and closed in the same minute reads '10:00-10:00' (small) | Cannot tell | a change card already open | to fix | Shared | R-877 |
| 144 | The demo gym re-implements real gym rules in its own fake layer, so its counts, limits and approvals drift from the real gym. | Cannot tell | S3 (smaller) | to fix | Shared | C-49 |
| 147 | The gym Pro pack switch is off and, when on, is enforced only on new rows and on the device. | Cannot tell | S3 (smaller) | to fix | Shared | A-54 |
| 149 | The friend-reward already-given check is keyed on the friend's name, not the enquiry. | Cannot tell | S3 (smaller) | to fix | Shared | C-71 |
| 150 | Seen marks, ticks, language and notes are kept in one browser or phone instead of on the server, so other devices disagree. | Cannot tell | S3 (smaller) | to fix | Shared | D-42 |
| 153 | When a feature is switched off, retired or renamed, its code paths, buttons and stored names stay behind with no gate. | Cannot tell | S3 (smaller) | to fix | Shared | A-46 |
| 154 | Counts are glued to a fixed plural word ('1 days', '1 members'), because there is no shared plural helper. | Cannot tell | S3 (smaller) | to fix | Shared | C-43 |
| 155 | Form errors, limits and reasons are shown in a top banner, a placeholder, a stale warning or not at all, instead of at the field. | Cannot tell | S3 (smaller) | to fix | Shared | C-33 |
| 156 | Some records can only be added, never edited or closed (a staff job name, a branch). | Cannot tell | S3 (smaller) | to fix | Shared | C-60 |
| 157 | Branding previews only the dark look. | Cannot tell | S3 (smaller) | to fix | Shared | D-78 |
| 160 | Security find, details kept privately. | Cannot tell | S3 (smaller) | to fix | Shared | A-48 |
| 164 | Help articles are written by hand apart from the screens and the help check covers only some folders, so help lags, contradicts or skips live features. | Cannot tell | S3 (smaller) | to fix | Shared | C-21 |
| 165 | Greyed-out controls show no reason, because there is no shared disabled-with-reason control. | Cannot tell | S3 (smaller) | to fix | Shared | D-41 |
| 166 | Controls are sized one by one, so many fall under the 44/48-point finger size the apps already set as a rule. | Cannot tell | S3 (smaller) | to fix | Shared | C-23 |
| 168 | Hand-made pick-one lists, toggles and folds lack the proper roles, open/closed state and arrow keys, because there is no shared choice component. | Cannot tell | S3 (smaller) | to fix | Shared | C-36 |
| 169 | Lists stop at a fixed newest-N with no paging, so counts and older items are cut off. | Cannot tell | S3 (smaller) | to fix | Shared | D-63 |
| 172 | Whole surfaces and screens (HQ, the phone app, the assistant, signed-out and newer panel pages) are left out of the automatic accessibility check. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-91 |
| 175 | Long lists draw every row and pictures are drawn full size, with no virtualising or small previews. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-86 |
| 176 | Old ForgeAI assets and generic icons are still shipped, because no check lists the brand assets in use. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-85 |

**Admin: members and gym** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 105 | Admin panel: switching gym without reloading may show the old gym's Quick buttons order | Weekly (order) | your find, broken today | to fix | Shared | F334 |
| 106 | Admin panel exercise picker: does not put the common moves first like the app | Weekly (week) | your find, broken today | to fix | Shared | F338 |
| 108 | Import reads a plan's length from the first number in its name. | Weekly (Import) | S2 (serious) | in progress R-842 (partly built) | Shared | C-15 |
| 111 | Excel import does not record what it changed in existing members (prices, filled details, app links, measurements). | Weekly (import) | S2 (serious) | in progress R-842 (partly built) | Shared | A-24 |
| 115 | Members can report or hide a gym mate (profile and leaderboard); the gym owner sees and acts on reports in the admin... | Weekly (profile) | a change card already open | to fix | Shared | R-905 |
| 126 | Logos, page photos, product photos and profile text go out to members with no rights or consent line and no report or hide step. | Weekly (photos) | S3 (smaller) | to fix | Shared | A-49 |
| 138 | 'Stopped coming' counting ignores freezes, approved pauses, closed days and a new plan start, and is written by more than one rule. | Cannot tell | S2 (serious) | to fix | Shared | D-13 |
| 152 | Only the top branch list checks for unsent entries before switching. | Cannot tell | S3 (smaller) | to fix | Shared | C-76 |
| 161 | Branch-level and gym-level settings are not clearly scoped, so a change hits one branch only or a member is blocked at others. | Cannot tell | S3 (smaller) | to fix | Shared | D-71 |
| 170 | Some ways of adding a member never ask for fields that later features need (birthday, body figure). | Cannot tell | S3 (smaller) | to fix | Shared | D-59 |
| 174 | The card draws its heading only once the member app is on. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-96 |

### Server

**Server** (27)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 177 | The gym's MettleUp plan state (waiting payment, plan switch, end reminder, open pay links) is decided in several places tied to online checkout. | Weekly (payment) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | C-12 |
| 178 | Events that need someone to act (a booking change, a payment decision, an unanswered question, a waiting join, a stopped copy) have no alert. | Weekly (payment) | S2 (serious) | to fix | Shared | C-10 |
| 179 | The web database is part of deleting a gym, and the gym's payments to MettleUp stay for tax | Weekly (payments) | a change card already open | in progress R-1254 (in progress) | Shared | R-1254 |
| 180 | Sign-ins and keys have no expiry and cannot be ended from the server, and the phone session sits in backed-up storage. | Weekly (shop) | S3 (smaller) | to fix | Shared | A-42 |
| 181 | The server keeps a history of receipt changes that no screen ever shows the owner. | Weekly (history) | S3 (smaller) | to fix | Shared | B-39 |
| 182 | What's new notes are written by hand with no check against the real behaviour or the app they ship in. | Weekly (What's new) | S3 (smaller) | to fix | Shared | C-70 |
| 183 | The pop-up sender sends a fixed number per minute, so big gyms wait and late pop-ups are dropped. | Weekly (pop-up) | S3 (smaller) | to fix | Shared | D-74 |
| 184 | The backup's own safety (one consistent moment, a separate place) is assumed rather than built and checked. | Weekly (backup) | S3 (smaller) | to fix | Shared | C-62 |
| 185 | The nightly backup is a full readable copy, including secrets and PIN fingerprints, with no separate key and no record of who looks at it. | Weekly (backup) | S3 (smaller) | to fix | Shared | A-60 |
| 186 | Owner settings (AI limits, trial, offers, language, message calm, alerts, defaults) are read separately by each feature or hard-coded. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-44 |
| 187 | Pop-up sends assume success (the address is cleared, the summary claimed, the renewed address ignored) instead of confirming hand-over. (small) | Weekly (Pop-up) | S4 (smallest) | to fix | Shared | C-93 |
| 188 | Reply pop-ups put the message words on the lock screen. (small) | Weekly (pop-ups) | S4 (smallest) | to fix | Shared | C-101 |
| 189 | Emergency access to a gym's records was built without matching the owner-facing promise or telling the owner. | Setup (consent) | S2 (serious) | to fix | Shared | C-13 |
| 190 | Gym pause, unpaid lock, Pro and Plus locks and page-off are checked screen by screen, so new screens and server paths miss them. | Setup (Plus) | S3 (smaller) | to fix | Shared | D-31 |
| 191 | Invite links have no iPhone path that keeps the gym. (small) | Setup (Invite) | S4 (smallest) | to fix | Check | D-91 |
| 192 | New rules apply only to new records, with no backfill for existing members or data. | Cannot tell | S2 (serious) | to fix | Shared | D-16 |
| 193 | The data agreement promises every look at a gym's records is recorded and shown, but direct database reads, master-key reads and reads past a cap... | Cannot tell | S2 (serious) | in progress R-1250 (in progress) | Shared | A-19 |
| 194 | Security find, details kept privately. | Cannot tell | S2 (serious) | to fix | Shared | D-12 |
| 195 | Jobs and lists work only on a fixed recent window, so items older than it, including ones missed during an outage, quietly vanish. | Cannot tell | S2 (serious) | in progress R-945 (built, waits for the release), R-962 (partly built) | Shared | D-20 |
| 196 | Outage and key notes are posted in a public place. | Cannot tell | S3 (smaller) | to fix | Shared | C-82 |
| 197 | Security find, details kept privately. | Cannot tell | S3 (smaller) | to fix | Shared | A-61 |
| 198 | Database links and filters have no index and the database check never asks for index advice, so reads scan whole tables. | Cannot tell | S3 (smaller) | to fix | Shared | D-37 |
| 199 | Nightly jobs, keys, outside services and devices can stop working with only a hidden log line. | Cannot tell | S3 (smaller) | to fix | Shared | C-24 |
| 200 | Sends are marked done when they are handed over, not when they really succeed, so failures are never retried and screens say 'sent' too early. | Cannot tell | S3 (smaller) | to fix | Shared | D-43 |
| 201 | How many AI credits a task costs and when they come back is decided by the app or web caller, not by the server's ledger. | Cannot tell | S3 (smaller) | to fix | Shared | A-41 |
| 202 | AI spend is counted in some places and not others, so the monthly cost is wrong. | Cannot tell | S3 (smaller) | to fix | Shared | D-60 |
| 203 | HQ writes the Log line before the change is checked and saved. | Cannot tell | S3 (smaller) | to fix | Shared | C-75 |

### Website and store listing

**Website and store listing** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 204 | Play listing draft still promises a ticking workout notification | Every workout (ticking) | your find, broken today | to fix | Shared | F331 |
| 205 | A free plan still offers online pay of zero rupees. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-82 |
| 206 | The owner site offers in-person setup with no area limit. | Weekly (offers) | S3 (smaller) | to fix | Shared | C-78 |
| 207 | The gym QR opens the join web page, not the app or Google Play | Setup (QR) | your find, broken today | to fix | Shared | F449 |

## 2. Rare problems (an odd setting or moment) (48)

### Phone app

**Active workout** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 208 | Exercise search at the largest text: only half the first result shows with the keyboard open (small) | Rare (largest text) | your find, broken today | to fix | Redo | F336 |
| 209 | Largest text: the "We added the exercises from your last empty workout" note pushes the reps box and tick below the bottom bar (small) | Rare (Largest text) | your find, broken today | to fix | Check | F337 |
| 215 | Number boxes set their own limits, so some silently drop a too-big number and others accept impossible values. | Rare (too-big) | S3 (smaller) | in progress R-1133 (in progress) | Shared | C-50 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 210 | Coach screen at large text: the question box and two buttons are cut off (small) | Rare (large text) | your find, broken today | to fix | Check | F333 |
| 211 | The coach mic works only while held, which a screen reader cannot do. (small) | Rare (screen reader) | S4 (smallest) | to fix | Check | C-99 |

**Across the app** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 212 | Browser and phone stores have no size budget or early warning, so a full device silently drops data. | Rare (size budget) | S2 (serious) | waits for you R-947 (waits for your answer) | Shared | D-14 |
| 214 | Error, refusal and hint words live as strings no test reads, so the exact words members and staff see are never checked. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-14 |
| 216 | Screens pick their error words from one catch-all guess instead of the real kind of failure. | Rare (full store) | S3 (smaller) | to fix | Shared | D-30 |
| 217 | Outside calls are made with no time limit, so a stalled line leaves screens waiting for ever. | Rare (time limit) | S3 (smaller) | to fix | Shared | D-64 |
| 218 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | Rare (no year) | S3 (smaller) | to fix | Check | A-36 |
| 219 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | Rare (read out) | S3 (smaller) | to fix | Check | C-31 |
| 224 | Phone, watch, older phones and the server talk without telling each other their versions. | Rare (older phones) | S3 (smaller) | in progress R-1132 (in progress) | Check | C-46 |
| 225 | Deletes and repairs that touch several tables run as separate steps, so a close mid-way leaves data half gone. | Rare (mid-way) | S3 (smaller) | in progress R-1132 (in progress), R-1289 (parked, not started) | Shared | C-67 |
| 226 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | Rare (big font) | S3 (smaller) | to fix | Check | D-48 |
| 229 | One-time repairs and import markers depend on reads that can fail and leave no trace, so repairs rerun, fail silently or delay start-up. (small) | Rare (fail) | S4 (smallest) | in progress R-1132 (in progress), R-1289 (parked, not started) | Shared | D-87 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 213 | WhatsApp verify screens: two WhatsApp buttons at once, a faint waiting dot, repeated lines, no word when the check... | Rare (slow) | a change card already open | to fix | Shared | R-876 |

**Profile, history and progress** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 220 | Charts, calendars, picked swatches, best sets and chat senders carry meaning only by colour, bar height, hover or touch, with no words or shape. | Rare (by colour) | S3 (smaller) | to fix | Shared | C-38 |
| 227 | Save my history writes typed names into spreadsheet cells as-is, so a name starting with = runs as a formula. (small) | Rare (formula) | S4 (smallest) | to fix | Shared | A-72 |
| 228 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. (small) | Rare (screen readers) | S4 (smallest) | to fix | Check | C-95 |

**Notifications and pop-ups** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 221 | Each alert sets its own sound, vibration, channel importance and watch buzz. | Rare (OEM) | S3 (smaller) | to fix | Check | C-27 |
| 222 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | Rare (screen reader) | S3 (smaller) | to fix | Check | C-58 |

**Settings, backup and erase** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 223 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | Rare (Do Not Disturb) | S3 (smaller) | to fix | Check | D-51 |

### Watch app

**Watch workout** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 230 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Rare (bigger text) | S3 (smaller) | to fix | Redo | C-47 |
| 231 | The watch keeps the last heart rate when the sensor says off-wrist. | Rare (off-wrist) | S3 (smaller) | in progress R-1178 (in progress), R-636 (live) | Redo | C-80 |

### Admin app and HQ

**Admin: money and dues** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 232 | Whether a payment link or fee ask is open, paid online, expired, cancelled or failed is not one record every screen reads. | Rare (failed) | S2 (serious) | to fix | Shared | A-09 |
| 233 | Cash taken on a desk without internet that the server later refuses (or never receives) has no proper state. | Rare (without internet) | S2 (serious) | to fix | Shared | A-18 |
| 239 | An offline or not-yet-confirmed receipt is handled differently on each payment screen, so one shows no receipt number and another lets it be sent. | Rare (offline) | S3 (smaller) | to fix | Shared | C-72 |

**HQ dashboard** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 234 | R-630 slice C (next release): desk 'No offers' mark, Add-member under-18 rule, gym terms version 2026-11-14, HQ... | Rare (under-18) | a change card already open | to fix | Shared | R-864 |
| 248 | Sheets, panels and page changes do not move or hold keyboard focus, because each opens and closes itself without a shared focus-trap helper. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-41 |
| 249 | Colour tokens are picked without a contrast check, so some words and badges are too faint in light or dark look. | Rare (contrast) | S3 (smaller) | to fix | Shared | C-48 |

**Admin app** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 235 | Sideways-scrolling rows hide items off the edge with no scroll bar, arrow or wrap. | Rare (Sideways) | S3 (smaller) | to fix | Shared | C-65 |
| 236 | Saves have no request id, version check or single-step write, so double taps, dropped connections and two desks at once save twice or undo each other. | Rare (double taps) | S3 (smaller) | to fix | Shared | A-34 |
| 238 | Form checks and refusal words on phone, panel and web forms are scattered per screen, so tests type only good values. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-10 |
| 241 | Pages ship as one big download with blocking fonts and late pictures, and nothing checks page speed on a phone. | Rare (fonts) | S3 (smaller) | to fix | Shared | D-45 |
| 242 | Hinglish covers only the screens whose words were wrapped in the language lookup, and nothing fails when a new line is left unwrapped or a... | Rare (Hinglish) | S3 (smaller) | to fix | Shared | C-19 |
| 243 | Dates and times use whatever clock is to hand (device clock, UTC, a 05:30 reset), because there is no shared India-day and server-time helper. | Rare (clock) | S3 (smaller) | to fix | Shared | C-42 |
| 244 | Date maths assumes an easy calendar: month-end starts lose days, festival lists end silently, and kept answers use the save day. | Rare (month-end) | S3 (smaller) | to fix | Shared | A-57 |
| 245 | Each input box parses numbers, phones and text itself, so Hindi digits, 'Rs.', decimal points, +91 and spaces are handled differently or wrongly. | Rare (Hindi digits) | S3 (smaller) | to fix | Shared | D-34 |
| 246 | Icon buttons, card buttons, boxes and rows get no spoken name, or one that differs from what is shown. | Rare (spoken name) | S3 (smaller) | to fix | Shared | C-20 |
| 247 | Custom boxes and buttons wipe or recolour the keyboard focus ring instead of using one shared focus style. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-45 |
| 251 | The India-day and date rules are written out by hand in many places, some on the device or world clock. (small) | Rare (clock) | S4 (smallest) | to fix | Shared | D-83 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 237 | The desk's offline queue does not handle final refusals, cancels with no answer, or weak lines, and buttons are not greyed offline. | Rare (offline) | S3 (smaller) | to fix | Shared | D-56 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 240 | There is no rule that every gym-scoped call gets a test proving another gym or member is refused, and the read-everything test checks empty tables. | Rare (refused) | S3 (smaller) | to fix | Shared | A-30 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 250 | A spoken request that fails still uses up speaking time. (small) | Rare (fails) | S4 (smallest) | to fix | Shared | D-89 |

### Server

**Server** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 252 | Automatic jobs, senders and outside services have no heartbeat the outage alarm checks, and some health checks answer 'fine' when they cannot read. | Rare (cannot read) | S2 (serious) | to fix | Shared | D-06 |
| 253 | Server functions' refusals and edge cases are never listed, so database tests cover only the accepted case. | Rare (refusals) | S3 (smaller) | to fix | Shared | B-17 |
| 254 | The app's update check and update notes read GitHub, not the store the member installed from. | Rare (stalled) | S3 (smaller) | to fix | Shared | D-76 |
| 255 | The alerts key request to HQ has no time limit, so a slow HQ hangs it. (small) | Rare (time limit) | S4 (smallest) | to fix | Shared | B-42 |

## 3. Behind the scenes (no member sees it directly) (53)

### Phone app

**Across the app** (17)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 256 | Tests catch what you would find, and wrong tests stop costing hours | Behind the scenes (Tests) | your find, broken today | in progress R-1066 (live), R-1067 (live), R-1068 (in progress), R-1069 (live), R-1070 (live), R-1073 (live), R-1074 (live), R-1075 (in progress), R-1076 (live), R-1077 (live), R-1089 (live), R-1090 (live), R-1091 (live) | Check | F406 |
| 257 | Some tests pass while the feature is broken. | Behind the scenes (tests) | S2 (serious) | to fix | Redo | B-04 |
| 258 | Test gyms only: a 'Remove test member' button on a member's page removes that person completely from the gym, so the... | Behind the scenes (Test) | a change card already open | in progress R-915 (in progress) | Shared | R-915 |
| 259 | After a repair of a phone test only the red tests run again | Behind the scenes (test) | a change card already open | in progress R-1293 (in progress) | Shared | R-1293 |
| 260 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | Behind the scenes (before release) | S3 (smaller) | to fix | Redo | A-44 |
| 262 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | Behind the scenes (Tests) | S3 (smaller) | to fix | Check | B-16 |
| 264 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | Behind the scenes (register of) | S3 (smaller) | to fix | Check | A-31 |
| 269 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | Behind the scenes (launch checklist) | S3 (smaller) | to fix | Check | A-39 |
| 270 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Check | B-11 |
| 273 | Pages read their data once and no test changes the data while they are open, so stale numbers after an add, delete or payment go unnoticed. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-20 |
| 274 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | Behind the scenes (test) | S3 (smaller) | to fix | Check | D-28 |
| 275 | There is no dead-code check, so unused and switched-off code, some kept alive only by its own tests, piles up. | Behind the scenes (dead-code) | S3 (smaller) | to fix | Shared | D-27 |
| 277 | Small rules and helpers are copied by hand into several files and have drifted apart. | Behind the scenes (copied by hand into several files) | S3 (smaller) | to fix | Check | D-36 |
| 278 | The list of live features and the 'not live' notes are kept by hand. | Behind the scenes (live features) | S3 (smaller) | to fix | Shared | C-29 |
| 279 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | Behind the scenes (tested) | S3 (smaller) | to fix | Check | B-09 |
| 280 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Check | D-47 |
| 281 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. (small) | Behind the scenes (Tests) | S4 (smallest) | to fix | Check | D-84 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 261 | Gym-scoped data on the phone (logo, look, kept plan, hours, sync, what is sent) has no single owner, and no test moves a member from gym A to gym B. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-33 |
| 272 | Things decided or called worth building (teen accounts, QR location check, class booking) sit in the backlog with no owner, date or parked decision. | Behind the scenes (backlog) | S3 (smaller) | to fix | Shared | A-55 |

**Notifications and pop-ups** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 263 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | Behind the scenes (test) | S3 (smaller) | to fix | Redo | B-23 |
| 266 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | Behind the scenes (Crash reporting) | S3 (smaller) | to fix | Redo | D-67 |

**Settings, backup and erase** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 265 | Settings are read once at start and no test flips them on and off (or while a screen is open) and checks the effect. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-28 |
| 271 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | Behind the scenes (Nothing checks) | S3 (smaller) | to fix | Check | A-38 |
| 276 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | Behind the scenes (Backlog) | S3 (smaller) | to fix | Check | A-27 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 267 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | Behind the scenes (test) | S3 (smaller) | to fix | Check | B-25 |
| 268 | MettleUp Plus is built but its launch rules were never decided and written down. | Behind the scenes (never decided) | S3 (smaller) | to fix | Check | A-40 |

### Watch app

**Watch and phone link** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 282 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Behind the scenes (tests) | S3 (smaller) | to fix | Redo | B-22 |

### Admin app and HQ

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 283 | The admin panel and HQ have logic tests but no rule that every page, sheet, card and button is opened and pressed in a browser test. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-01 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 284 | Screen and server tests sign in as the owner only; there is no shared way to replay them as front desk, trainer, staff, demo or a member who left. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-02 |

**Admin app** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 285 | The sales demo's pretend server is never exercised by pressing buttons, so its acted-out actions, refusals, badges and reset are unchecked. | Behind the scenes (sales demo) | S3 (smaller) | to fix | Shared | B-34 |
| 286 | Nothing simulates the app being closed, restarted, updated, reloaded or restored part-way, so recovery paths are never run. | Behind the scenes (Nothing simulates) | S3 (smaller) | to fix | Shared | B-19 |
| 288 | Rules trim, cut or leave out what a person typed or chose without saying so, and tests lock that silence in. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-35 |
| 289 | The written journeys and the tests are kept separately and nothing ties a test's expectation to an agreed rule. | Behind the scenes (written journeys) | S3 (smaller) | to fix | Shared | B-12 |
| 291 | No product usage events are recorded anywhere central. | Behind the scenes (usage events) | S3 (smaller) | to fix | Shared | D-35 |
| 292 | Help articles quote buttons and questions by hand and nothing checks them against the screens. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Shared | A-52 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 287 | Test gyms have one branch, so anything that changes with two or more branches (tiles, imports, timings, PINs, visitors) is never tried. | Behind the scenes (Test) | S3 (smaller) | to fix | Shared | B-24 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 290 | Panel tests use a fake server that always answers, so failed saves, no internet, empty lists, loading and not-online states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-13 |

### Server

**Server** (16)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 293 | Tests run at one fixed moment, so expiry windows, day limits, midnight in India, keep times and 'after N days' rules are never exercised. | Behind the scenes (Tests) | S2 (serious) | to fix | Shared | B-05 |
| 294 | Server change files say by hand whether they are live, and nobody updates them after they are applied. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | A-56 |
| 295 | Database change files are not safe to run again and the live state is not checked against them, so re-running an old step undoes later ones. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | C-52 |
| 296 | Cloud run setup is copied by hand into each run, so fixes and versions drift. | Behind the scenes (Cloud run) | S3 (smaller) | to fix | Shared | D-72 |
| 297 | Alerts, bell lines, pop-ups and phone notifications are built in many places with no shared test of who gets them, what they say, where they open... | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-15 |
| 298 | Server functions and HQ routes are added without a rule that each has a database or route test. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-18 |
| 299 | Nightly clean-ups, scheduled runs and automatic starts are tested, if at all, on one row and only when every step works. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-31 |
| 300 | The public gym-server addresses and relay pass-through are tested only for their main page, not headers, unknown addresses or upgrades. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-32 |
| 301 | Tests start from an empty database and a single fresh path, never from last version's data, re-runs, passing time or every payment company. | Behind the scenes (Tests) | S3 (smaller) | to fix | Shared | A-53 |
| 302 | The release and CI workflows' safety stops are written as workflow text with no self-test run on every push. | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | B-21 |
| 303 | CI checks can show green while testing nothing (skipped, warn-only, re-run, never triggered). | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | D-49 |
| 304 | The release checks prove only one path (last release, stock emulator, GitHub copy, phone without watch, one deploy order). | Behind the scenes (release checks) | S3 (smaller) | to fix | Shared | C-34 |
| 305 | Daily and hourly caps (questions, orders, messages, codes, crash reports, help) are each counted their own way and no test fills a cap to its edge. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-26 |
| 306 | Privileged actions write log rows but tests never read them back, and one action writes none. | Behind the scenes (log rows) | S3 (smaller) | to fix | Shared | B-29 |
| 307 | The feature map and set-up notes are hand-kept, not read from live state, so they say things are off or waiting that are live. | Behind the scenes (feature map) | S3 (smaller) | to fix | Shared | D-33 |
| 308 | The service rests on one person's accounts, domains and single-copy keys with no written way back, so losing one account or key breaks the service. | Behind the scenes (one person's accounts) | S3 (smaller) | to fix | Shared | C-18 |

## 4. Your features and ideas (not problems) (17)

### Phone app

**Routines and plans** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 309 | Guided tours for new users | Weekly (routine) | feature | to fix | Shared | F260, O-19 |

**Notifications and pop-ups** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 310 | Automatic payment reminders | Weekly (payment) | feature | to fix | Redo | F271, O-26 |

**Profile, history and progress** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 311 | Member photo required, face check only warns | Weekly (photo) | feature | to fix | Check | F272, O-38 |
| 317 | Member profile shows if the member uses the app | Rare (stalled) | feature | to fix | Check | F268, O-23 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 312 | Start with Google only and hide the Gym tab for people without a gym | Weekly (Gym tab) | idea | to fix | Check | F263, O-37 |
| 316 | A person who is a member of more than one gym | Rare (more than one gym) | feature | to fix | Shared | F264, O-18 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 313 | One QR code on the door for check-in and install | Setup (QR) | feature | to fix | Redo | F273, O-39 |

**Across the app** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 314 | Shared links carry only the app link | Cannot tell | feature | to fix | Shared | F275, O-28 |
| 315 | Link with calorie apps like Lose It | Cannot tell | idea | to fix | Shared | F278, O-33 |

### Admin app and HQ

**Admin: members and gym** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 318 | Pause (vacation mode) controlled by the gym owner | Weekly (offers) | feature | to fix | Shared | F265, O-20 |
| 319 | Member search in the admin panel | Weekly (search) | feature | to fix | Shared | F266, O-21 |
| 320 | The gym sees a member's workouts only with their OK | Weekly (history) | feature | to fix | Shared | F269, O-24 |

**Admin app** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 321 | Admin panel refreshes every three seconds | Weekly (refreshes) | feature | to fix | Shared | F270, O-25 |

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 322 | HQ is told of feedback and enquiries, with automatic replies | Cannot tell | feature | to fix | Shared | F274, O-27 |

### Server

**Server** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 323 | Research TLA+ for finding logic bugs | Weekly (search) | idea | to fix | Shared | F279, O-35 |

### Website and store listing

**Website and store listing** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 324 | A watch picture on the Play listing | Cannot tell | feature | to fix | Shared | F276, O-29 |
| 325 | A 20 to 30 second promo video | Cannot tell | feature | to fix | Shared | F277, O-30 |

## Closed (255)

- A-01: closed by card R-631 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-02: closed by card R-653 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-03: closed by card R-861 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-05: closed by card R-632 (live: phone app v0.86.0)
- A-06: waiting for release; closed by card R-633 (not live yet: plus-check (database change))
- A-07: closed by card R-631 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-08: closed by card R-944 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-12: closed by card R-631 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-14: closed by card R-1227 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z)
- A-16: closed by card R-1227 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z)
- A-17: closed by card R-632 (live: phone app v0.86.0)
- A-20: closed by card R-630 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-21: closed by card R-861 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-23: closed by card R-632 (live: phone app v0.86.0)
- A-35: closed by card R-632 (live: phone app v0.86.0)
- A-37: closed by card R-795 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- A-47: waiting for release; closed by card R-633 (not live yet: plus-check (database change))
- A-51: closed by card R-1228 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied)
- A-62: closed by card R-765 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- A-63: closed by card R-1000 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- A-64: closed by card R-725 (live: phone app v0.86.0)
- B-03: closed by card R-631 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- B-06: closed by card R-632 (live: phone app v0.86.0)
- B-07: closed by card R-632 (live: phone app v0.86.0)
- B-08: closed by card R-861 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- B-27: waiting for release; closed by card R-1141 (not live yet: phone app)
- B-40: closed by card R-632 (live: phone app v0.86.0)
- B-41: closed by card R-703 (live: phone app v0.86.0)
- C-01: closed by card R-653 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- C-02: closed by card R-634 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- C-04: closed by card R-632 (live: phone app v0.86.0)
- C-07: closed by card R-631 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- C-09: closed by card R-632 (live: phone app v0.86.0)
- C-16: waiting for release; closed by card R-829 (not live yet: phone app)
- C-25: closed by card R-634 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- C-28: closed by card R-634 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- C-54: closed by card R-728 (live: phone app v0.86.0)
- C-63: closed by card R-702 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0), R-708 (live: phone app v0.86.0)
- C-64: closed by card R-731 (live: phone app v0.86.0)
- C-66: waiting for release; closed by card R-1236 (not live yet: HQ, admin panel)
- C-74: closed by card R-631 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- C-81: closed by card R-769 (live: phone app v0.86.0)
- C-83: closed by card R-700 (live: phone app v0.86.0)
- C-84: closed by card R-846 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- C-85: closed by card R-845 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- C-86: closed by card R-701 (live: phone app v0.86.0)
- C-89: closed by card R-1001 (live: HQ deploy-hq-20261225T164619Z)
- C-100: waiting for release; closed by card R-1162 (not live yet: watch app)
- D-01: closed by card R-667 (live: tooling on main)
- D-02: closed by card R-630 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- D-03: closed by card R-634 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- D-04: closed by card R-634 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- D-05: closed by card R-792 (live: phone app v0.86.0)
- D-08: closed by card R-634 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- D-09: waiting for release; closed by card R-946 (not live yet: 0142 (database change), 0144 (database change))
- D-17: closed by card R-808 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- D-19: closed by card R-844 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- D-21: closed by card R-631 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- D-24: closed by card R-763 (live: phone app v0.86.0)
- D-46: waiting for release; closed by card R-764 (not live yet: phone app)
- D-65: closed by card R-630 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- D-66: closed by card R-775 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, watch app v0.81.0)
- D-70: closed by card R-632 (live: phone app v0.86.0)
- D-75: waiting for release; closed by card R-1251 (not live yet: phone app)
- D-77: closed by card R-728 (live: phone app v0.86.0)
- D-79: closed by card R-728 (live: phone app v0.86.0)
- D-80: closed by card R-728 (live: phone app v0.86.0)
- D-92: closed by card R-1230 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied)
- F350: closed by card R-951 (live: phone app v0.86.0), R-961 (live: phone app v0.86.0)
- F397: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F399: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F400: closed by card R-1082 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- F401: closed by card R-1206 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied)
- F402: closed by card R-1206 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied)
- F403: closed by card R-1206 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied)
- F405: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F421: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F422: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F423: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F427: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F431: closed by card R-1113 (live: admin panel deploy-panel-20261225T165424Z)
- F433: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F434: closed by card R-1082 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- F436: closed by card R-1082 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- F437: closed by card R-1081 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- F445: closed by card R-1082 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- F446: closed by card R-1082 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied)
- F580: waiting for release; closed by card R-1134 (not live yet: phone app)
- F599: waiting for release; closed by card R-1144 (not live yet: phone app)
- O-02: closed by card R-674 (live: phone app v0.86.0, watch app v0.81.0), R-689 (live: phone app v0.86.0, watch app v0.81.0)
- O-04: his list says: Done (F248, card R-638, in 0.81.0: a drop set has no rest before it, so its weight and reps come right after the effort; test r638DropSet, picture L47)
- O-06: closed by card R-750 (live: phone app v0.86.0)
- O-07: waiting for release; his list says: Built; its row is redesigned in O-36
- O-08: closed by card R-707 (live: phone app v0.86.0)
- O-09: closed by card R-707 (live: phone app v0.86.0)
- O-10: closed by card R-707 (live: phone app v0.86.0)
- O-11: closed by card R-791 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- O-12: closed by card R-707 (live: phone app v0.86.0)
- O-13: his list says: Done (phone sign-in, 0.80.0, in Google review)
- O-22: closed by card R-692 (live: admin panel deploy-panel-20261225T165424Z)
- O-34: his list says: Not MettleUp
- O-36: closed by card R-637 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0)
- O-40: closed by card R-636 (live: phone app v0.86.0, watch app v0.81.0)
- R-635: card R-635 (live: tooling on main): Today's news stays gone after a very fast Money and back; admin tests close phones earlier tests left open
- R-638: waiting for release; card R-638 (not live yet: 0103 (database change), watch app): Add drop set from the exercise card menu; no rest before a drop set (owner 28 Nov)
- R-648: waiting for release; card R-648 (not live yet: 0103 (database change), 0105 (database change)): A proven phone number alone finds and links a member (no first-name match)
- R-649: waiting for release; card R-649 (not live yet: 0104 (database change), 0105 (database change)): One app member = one remembered person on the gym's list (shared family numbers)
- R-657: card R-657 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): A new member does not get a pile of old gym messages: only fresh news from before joining shows, with no red dot and...
- R-658: card R-658 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Back from WhatsApp, the check screen says "Checking..." at once and the big Open WhatsApp button goes away; only...
- R-660: card R-660 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Active workout target numbers a coach would give: realistic reps after a weight step, the routine's rep range, the...
- R-669: card R-669 (live: phone app v0.86.0): Member app My orders shows both facts on every shop order: where it is (Ordered, Ready, Collected, Cancelled) and...
- R-670: card R-670 (live: admin panel deploy-panel-20261225T165424Z): Today's member news (a payment, a new member) leaves Today after the owner opens another page and comes straight...
- R-673: card R-673 (live: phone app v0.86.0): Workout screen target box follow-ups from the R-660 picture review (approval item 7: b, f, g, a, h, c) plus item 6...
- R-680: card R-680 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, watch app v0.81.0, database changes applied): Erase never shows the app's own trouble; two plain choices (Start over on this phone / Delete my account); a sign-in...
- R-687: card R-687 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, watch app v0.81.0): Admin app bell: every History card opens something you can see (F232, fix queue item 4)
- R-688: card R-688 (live: phone app v0.86.0): F225: the workout screen shows a running total (kg lifted and sets) from the first set, so an empty workout or a new...
- R-690: card R-690 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Active workout: the KG and REPS boxes keep their size after the phone turns or comes back from a sideways app
- R-691: card R-691 (live: phone app v0.86.0, watch app v0.81.0): When the app cannot read or save, it first tries again quietly; a member sees a calm message only if that fails too...
- R-693: card R-693 (live: admin panel deploy-panel-20261225T165424Z): Admin app Dues list on a phone: the age reads 'due for 70 days', not a bare '70 days'
- R-698: card R-698 (live: phone app v0.86.0): The next set's suggestion always beats last time, or says why it holds (F227: a body-weight squat far past its rep...
- R-699: card R-699 (live: phone app v0.86.0): Workout complete screen: the link reads 'See each exercise', not 'See each exercise (4)' after a sheet that said '3...
- R-704: card R-704 (live: phone app v0.86.0): Erase and start over, later fixes: a short 'Everything erased.' bar, one red button, clearer welcome and Light or...
- R-705: card R-705 (live: phone app v0.86.0): Workout screen: the running total wraps instead of ending in '...', the 'WORKOUT DURATION' caption steps aside once...
- R-709: card R-709 (live: phone app v0.86.0): Every number box keeps each key a member types slowly: weight and reps in a live workout, a machine's speed, incline...
- R-715: card R-715 (live: phone app v0.86.0): iPhone first store build: no Google sign-in or Plus buying on iPhone, a rest-over sound and buzz, no edge swipe out...
- R-716: card R-716 (live: phone app v0.86.0): iPhone Apple basics for the first store build: privacy manifest, encryption answer, minimum iOS 18.0, true...
- R-720: card R-720 (live: phone app v0.86.0): iPhone: the rest-over sound and buzz also come when the app is in the background, closed by the system or the phone...
- R-721: card R-721 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): MettleUp Plus for gym members only (no buying, no prices), a 4-routine limit on Basic, a "Connect your gym...
- R-722: card R-722 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, watch app v0.81.0): Release notes: up to 5 picked lines plus an optional 6th line "Stability improvements." from a flag; every place...
- R-723: card R-723 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, watch app v0.81.0): The watch says what is new after it updates: a one-time 'New on your watch' card (up to 2 lines, one tap closes it)...
- R-724: card R-724 (live: phone app v0.86.0, watch app v0.81.0): Watch lock cloud test (test only, no app change): a phone on Basic starts a workout and the watch keeps it; the...
- R-726: card R-726 (live: phone app v0.86.0): Finish screen: one clear line after a clearly lighter workout (short sleep or too little protein, look after both)...
- R-727: card R-727 (live: phone app v0.86.0): F285: an exercise new to a routine starts with last time's numbers from any workout (PREVIOUS, the row hints, last...
- R-729: card R-729 (live: phone app v0.86.0): F293: a routine file a member opens asks before it passes Basic's 7 exercises of their own (adds what fits and names...
- R-730: card R-730 (live: phone app v0.86.0, watch app v0.81.0): The watch's "needs MettleUp Plus" screen shows its whole message on every watch size and text size, and the locked...
- R-732: card R-732 (live: phone app v0.86.0): Active workout: the Target box above the sets says only what the set rows cannot (a first time, an easy week, try a...
- R-779: card R-779 (live: admin panel deploy-panel-20261225T165424Z): Admin app Members: people who joined only in the app show in All members with an 'Only in the app' tag, and every...
- R-780: card R-780 (live: phone app v0.86.0): Gym icon on the home screen: when the phone blocks Android's question (Realme, Oppo, Vivo, Xiaomi), say so and open...
- R-781: card R-781 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): One gate QR: a member already in the gym who scans the join QR gets 'Check in now' (one tap checks them in)
- R-782: card R-782 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Gate QR to unlocked app: poster benefits, Play keeps the gym code, ask name and phone once, connect-gym screen...
- R-783: card R-783 (live: phone app v0.86.0): Gym settings, What-my-gym-sees and report cards look solid white on Android (no darker box inside)
- R-784: card R-784 (live: phone app v0.86.0): Shop bag: "Place order" never spins for good and one tap makes one order; a failed order says so and the button...
- R-787: card R-787 (live: phone app v0.86.0): After-workout card: one fixed line that never changes from workout to workout (F304), locked by a test
- R-788: card R-788 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Exercise search understands body areas: 'back' finds Lat Pulldown, 'legs' finds squats, 'core' finds planks (English...
- R-858: card R-858 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): The workout share picture never shows a number that gives away the member's body weight (the '+N kg more than...
- R-862: card R-862 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Two Apple review fixes for the first iPhone release: gym mates no longer see each other's bio, and both help boxes...
- R-866: card R-866 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): F302-F307 words (2 Dec list): 'check' becomes 'verify' on every WhatsApp verify screen (phone, panel, join page...
- R-867: card R-867 (live: phone app v0.86.0): 0.81.0 What's new: owner's pick of 3 Dec 2026 (4 lines + Stability improvements)
- R-872: card R-872 (live: phone app v0.86.0): The round chat button covers words on the Gym tab card
- R-873: waiting for release; card R-873 (not live yet: phone app, watch app): Watch: an extra 'Next exercise' screen needs a tap before the member can log the first set of a new exercise
- R-875: card R-875 (live: phone app v0.86.0): QA builds only: a test link that shows the REAL next What's new lines on the update screen (proof for R-867)
- R-878: waiting for release; card R-878 (not live yet: phone app): A camera that cannot start never crashes the app: the gym QR scanner and the photo screens say so calmly and log why
- R-881: card R-881 (live: phone app v0.86.0): iPhone 'Take a photo' with no camera (the simulator) shows the no-camera line instead of closing the app (slice 1 of...
- R-891: card R-891 (live: phone app v0.86.0): Connect your gym: a second button 'Connect with my phone number' that opens Find my gym, for members who cannot scan...
- R-893: card R-893 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Sell membership: the desk types the discount with a reason and picks the day the rest is paid; that day drives the...
- R-894: card R-894 (live: admin panel deploy-panel-20261225T165424Z, database changes applied): Admin panel says '1 member', '1 day', '1 visit' (never '1 members'), and a member's renewal no longer adds a joining...
- R-903: card R-903 (live: admin panel deploy-panel-20261225T165424Z): The privacy notice (mettleup.fit/privacy, English and Hindi) is true for the iPhone app too
- R-908: card R-908 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Terms changed sheet: one title, two boxes with Learn more (owner's minimal board), and Agree closes it for good (it...
- R-910: waiting for release; card R-910 (not live yet: watch app): Untrue privacy and deletion lines in the member app made true (owner-approved words), the target box line shortened...
- R-912: card R-912 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): After a Play install, the app keeps looking for the gym from Google Play past the welcome, and a restored backup...
- R-914: card R-914 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Reinstalling the member app: the older of two same-name app entries shows 'Possible duplicate' with Remove older one...
- R-916: card R-916 (live: admin panel deploy-panel-20261225T165424Z): Members: an app member with no confirmed number can be added to the list (name filled in, the desk types the number)...
- R-917: waiting for release; card R-917 (not live yet: 0133 (database change)): A new member who scans the gym's QR joins that gym first, verifies once with WhatsApp after joining, and is never...
- R-919: card R-919 (live: phone app v0.86.0): The workout notification says why it paused, how long you trained, and what to do next ("Workout paused" / "No sets...
- R-921: card R-921 (live: admin panel deploy-panel-20261225T165424Z): Opening the quick-buttons sheet forgets the last arrow press, so a press from before Done never moves the wrong row...
- R-922: card R-922 (live: phone app v0.86.0): Next version's What's new draft: the owner's 5 picked lines (1, 3, 5, 10, 16) + Stability improvements
- R-926: card R-926 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): The gym's invite poster and WhatsApp invite promise 'See your membership' instead of 'Check in with your phone', a...
- R-934: card R-934 (live: phone app v0.86.0): On every page the last button and row scroll fully clear of the phone's bottom bar, with the round Help button on or off
- R-942: card R-942 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): The backup never stops silently: waiting changes send after a sign-in, the status tells the true reason, the sign-in...
- R-950: card R-950 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): 'Not on the gym's list' offers Become a member / Renew your plan and Contact the front desk (WhatsApp, else a call)...
- R-954: card R-954 (live: phone app v0.86.0): Profile: each month in the workout list gets a clear heading ("December 2026", "3 workouts" under it) instead of a...
- R-955: card R-955 (live: phone app v0.86.0): Moving up a weight reads like going backwards: "Previous 432 kg · Target 375 kg" and a reason line that explains...
- R-957: card R-957 (live: phone app v0.86.0): Every per-exercise total says "Total of all sets": the box keeps its heading after the last set; See exercises, the...
- R-966: card R-966 (live: phone app v0.86.0): A fresh install opens the normal welcome unless the gym link was tapped just before it; pulling down on the Gym tab...
- R-972: card R-972 (live: phone app v0.86.0): R-917 verify with WhatsApp: a failed save on the phone is told (WhatsApp not opened silently); a fast double tap...
- R-974: card R-974 (live: phone app v0.86.0): One WhatsApp check per tap on Find my gym, the welcome phone sign-in and Settings phone backup; a refused delete on...
- R-978: card R-978 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Gym desk: one member form everywhere, Decline that asks first with a team-only reason, and the UPI ID the money went...
- R-985: card R-985 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): At the largest text, page titles and tabs never split a word in the middle ("Exerci / ses", "Summar / y"): the word...
- R-995: card R-995 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): R-978 slice 1b: the 10 smaller differences between the built member step form and the step design the owner approved...
- R-998: card R-998 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): A returning member on iPhone signs back in to their own workouts with no dead end (F335)
- R-999: card R-999 (live: admin panel deploy-panel-20261225T165424Z, database changes applied): A gym's page, its AI helper, the join form, the renew list and the owner's assistant show every plan (up to 100) and...
- R-1003: card R-1003 (live: admin panel deploy-panel-20261225T165424Z, database changes applied): "Fees due today" leaves the bell number once seen, as the admin app already shows it; a guard keeps the server and...
- R-1007: card R-1007 (live: admin panel deploy-panel-20261225T165424Z): The bell sorts every item into Do now, Today and History, with one-verb buttons and one count everywhere (Design A)
- R-1011: card R-1011 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Sign in first on Android: the first screen is 'Sign in to join <gym>' (or 'Get stronger every week') with Continue...
- R-1013: card R-1013 (live: admin panel deploy-panel-20261225T165424Z): The gym's QR and WhatsApp link open Google Play straight away on Android (no gym web page in between); the gym code...
- R-1014: card R-1014 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Member app: a kind standard card when the gym declined the join request; "No plan yet" offers "Become a member" and...
- R-1023: card R-1023 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Join your gym in one step on Android (signed in): the Quiet list join screen with 'Join and verify with WhatsApp'...
- R-1024: card R-1024 (live: phone app v0.86.0): A fading lift (20 kg x 18, 13, 11 in 8-12) keeps its weight again; it moves up only when every set reaches the top...
- R-1045: card R-1045 (live: phone app v0.86.0): The 0.84 What's new shows the owner's own 4 lines plus Stability improvements
- R-1046: card R-1046 (live: phone app v0.86.0): Easy weeks start off when a member follows a program or builds a plan (R-1020 slice 3); a plan already followed...
- R-1047: card R-1047 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Approved exercise card layout for 0.85 (R-1020 card board O4/O5/O7): calmer top bar, card header, one-line totals...
- R-1052: card R-1052 (live: phone app v0.86.0): Workout screen: the small orange 'i' on a set number is gone; the 'i' on the target box stays and still opens the reason
- R-1053: card R-1053 (live: admin panel deploy-panel-20261225T165424Z): The gym's front-desk QR poster gets a new, more attractive design with real member benefits
- R-1054: card R-1054 (live: phone app v0.86.0): A member who opens the app from a gym QR or link sees the new sign-in-first screen, not the old join form (part B: a...
- R-1055: card R-1055 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Every onboarding path that leaves the app has a way back and a way on
- R-1057: card R-1057 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): Sign in with Apple on both phones, and sign-in first on iPhone, as in the approved prototype
- R-1058: card R-1058 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0): The first screen: sign-in is required, no blank wait, and the gym link goes straight to the store
- R-1059: card R-1059 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Joining a gym always checks the phone number first, on every path and both phones
- R-1060: card R-1060 (live: admin panel deploy-panel-20261225T165424Z, phone app v0.86.0, database changes applied): Find my gym finds members whose plan ended or starts later
- R-1061: card R-1061 (live: phone app v0.86.0, database changes applied): Welcome back screen while saved workouts come back by themselves
- R-1063: card R-1063 (live: phone app v0.86.0, database changes applied): iPhone words about free MettleUp Plus follow Apple's rules
- R-1064: card R-1064 (live: phone app v0.86.0): Two night-run reds on the live workout card: superset chip and rest button cut to 40 dp (U637), totals words test (U951)
- R-1071: card R-1071 (live: phone app v0.86.0): MettleUp Preview test app for the owner's test phones
- R-1072: card R-1072 (live: admin panel deploy-panel-20261225T165424Z, database changes applied): Start as a new member on the test gym
- R-1085: card R-1085 (live: admin panel deploy-panel-20261225T165424Z): Panel server part of F396: the app-link files are served as data, so a gym link can open the installed app
- R-1088: waiting for release; card R-1088 (not live yet: phone app): F438 part A: pick body parts, then the most common exercises, to start a workout
- R-1099: waiting for release; card R-1099 (not live yet: phone app): A new or changed test proves itself in a try-out before any shared run (12a)
- R-1110: waiting for release; card R-1110 (not live yet: phone app): The database link is never lost for a moment at start-up on Android (F443, TF-138)
- R-1111: card R-1111 (live: phone app v0.86.0): Member lines say "Previous", never "Last", for a workout (8 lines)
- R-1112: waiting for release; card R-1112 (not live yet: phone app): The rest of the "last workout" family says "previous" (batch 1: member app, store texts, help article)
- R-1121: card R-1121 (live: phone app v0.86.0): The Gym tab's kept membership copy is always the one the card shows (TF-121, offline declined card)
- R-1122: card R-1122 (live: HQ deploy-hq-20261225T164619Z, database changes applied): The nightly backup works again: its own 55 s limit, a one-pass copy, and the database's reason in the log (F463)
- R-1124: card R-1124 (live: admin panel deploy-panel-20261225T165424Z): "See request" in the bell opens that person's request
- R-1125: card R-1125 (live: admin panel deploy-panel-20261225T165424Z): The WhatsApp receipt names the plan (F455); the receipt's paper is two cards, payment and membership (F470)
- R-1126: waiting for release; card R-1126 (not live yet: phone app): Fake gyms made by the test robots are hidden on HQ and clean themselves up once 7 hours old (F467)
- R-1131: waiting for release; card R-1131 (not live yet: phone app): Join journey, part A: the app never loses the gym of the QR or the link, and the iPhone asks for the gym one time
- R-1146: waiting for release; card R-1146 (not live yet: phone app): Safer steps on 97 exercises: safety stops, locks, racks and help are named in the right order
- R-1149: card R-1149 (live: admin panel deploy-panel-20261225T165424Z): The exercise page shows the date of a workout of the same day, never "Previous · Today"
- R-1164: waiting for release; card R-1164 (not live yet: admin panel, phone app, watch app): The first set of a new exercise can be logged on the watch, and a watch set that the phone reads late is saved
- R-1171: waiting for release; card R-1171 (not live yet: phone app, watch app): The watch asks its questions when no workout is open: never over a set, never in place of Workout saved, with a true...
- R-1172: waiting for release; card R-1172 (not live yet: phone app, watch app): The next set on the watch takes the weight they really used, also with the phone app closed; no older message wins
- R-1180: card R-1180 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): Join answers, group A: safe test reset, a Needs you line opens the request, the instant "someone joined" alert
- R-1181: waiting for release; card R-1181 (not live yet: 0177 (database change), phone app): The member gets the real receipt on WhatsApp, by one private link
- R-1183: waiting for release; card R-1183 (not live yet: phone app): Money that is not saved is said where the desk asks for money
- R-1185: card R-1185 (live: admin panel deploy-panel-20261225T165424Z): The WhatsApp message says what the code is for
- R-1187: card R-1187 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): HQ: storage line
- R-1188: card R-1188 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): Sign-in to the gym panel: known devices
- R-1189: card R-1189 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): A tap on an alert opens that person, and a request to join starts at the step that still needs the desk
- R-1190: card R-1190 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): Invite and QR poster button at the bottom right of every page of the gym panel (F586)
- R-1191: waiting for release; card R-1191 (not live yet: phone app): A news line under "Latest from your members" on Today can be removed (F588); the photo of a new member stays when...
- R-1192: waiting for release; card R-1192 (not live yet: phone app): "View receipt" on each payment in Money and on a member's page (F587)
- R-1193: card R-1193 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): "Invite members" says how an iPhone member joins (TestFlight), and no longer "coming soon"
- R-1194: card R-1194 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): "Ask MettleUp to call me" on the sign-in page, for an owner with no way in (late mail to contact@)
- R-1195: card R-1195 (live: admin panel deploy-panel-20261225T165424Z): Counts of forms, messages and codes are taken at one moment
- R-1198: waiting for release; card R-1198 (not live yet: phone app): A normal day at the desk: six small faults
- R-1199: waiting for release; card R-1199 (not live yet: phone app): The member and the desk are told the right thing
- R-1200: waiting for release; card R-1200 (not live yet: phone app): Somebody at the gym is told, and "Turn off on this device" stays off
- R-1201: waiting for release; card R-1201 (not live yet: phone app): True amounts and true requests at the desk
- R-1202: waiting for release; card R-1202 (not live yet: phone app): Small truths at the desk
- R-1203: waiting for release; card R-1203 (not live yet: phone app): Money owed on an old plan is said in every way to renew
- R-1204: waiting for release; card R-1204 (not live yet: phone app): Gym details and Edit plan: a save sends only what this person changed
- R-1205: waiting for release; card R-1205 (not live yet: phone app): Your web page and the other forms save only what this person changed
- R-1220: card R-1220 (live: admin panel deploy-panel-20261225T165424Z): The gym QR works on every phone, also when the phone's browser asks for computer pages (F480)
- R-1221: card R-1221 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): Each gym counts by its own internet address, an unused sign-in ends after 30 days, and a planned plan change does...
- R-1223: waiting for release; card R-1223 (not live yet: phone app): When WhatsApp stops, Aakash gets an email, and HQ shows a red line (F551)
- R-1224: card R-1224 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): The owner gets an alert when MettleUp opens the gym's records; the nightly copy holds no PIN and no sign-in code (F552)
- R-1225: card R-1225 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z): Help saves every real message; only a script is stopped, and free AI answers have an end (F553)
- R-1229: card R-1229 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): The nightly copy of all gyms is made in small pieces, so it does not stop when the gyms grow (F560)
- R-1231: card R-1231 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): HQ: "Sign out of all devices" for a lost phone, and "Needs you" reads only open messages (F561, F554)
- R-1232: card R-1232 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z, database changes applied): A push company that does not answer holds no other pop-up up (F562)
- R-1239: waiting for release; card R-1239 (not live yet: HQ, admin panel): The check-in poster shows an iPhone how to get the app
- R-1243: card R-1243 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z): The new screens say the next step
- R-1245: card R-1245 (live: HQ deploy-hq-20261225T164619Z, admin panel deploy-panel-20261225T165424Z): HQ rings the owner's phone through the MettleUp app
- R-1255: waiting for release; card R-1255 (not live yet: phone app): The AI filter also hides ID numbers and mobiles with long dashes or wide gaps
- R-1256: waiting for release; card R-1256 (not live yet: phone app): When an alert rings, the open gym panel shows the new thing at once

## Not placed (14)

- R-1008 Members pick what their message is about (8 topics), not who reads it; the gym's fixed routing decides the readers, and a complaint about a person never...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1009 One door rule per gym for the check-in poster: let in and tell the desk (default), a few extra days, or send to the desk first; ended plans and late fees alike: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1010 The entry machine follows the same door rule (7-day cap under tell; one-day pass), logic and tests only, gate worker not deployed: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1044 Nightly release tests: the two whole phone runs (default and owner phone, Android 14) and the cross-role journeys start by themselves at 01:37 IST on main...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1056 Each release goes to Play internal testing only by itself; closed, open testing and production go only when he says where: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1249 Six small server repairs: the reply pop-up, the Log of HQ, speech that is refused, true words, the Razorpay check, short log lines: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-882 Both phones, same journeys: a machine check that every member or gym journey that differs on iPhone has the owner's yes by name: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-885 Release gate: a phone-test-only fix finishes a red round with a partial run; phone flows are tried the day they change; version bumps start the gate's runs...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-900 The iPhone build reaches TestFlight from GitHub: the store build is signed for the App Store without needing a registered iPhone: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-927 A whole phone run can no longer cancel a running one or be started for a test-only fix: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-929 Code reaches main only after its own CI passed on top of current main (land/** branches and a landing robot): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-949 Tracker and fix queue never list a fix as open when its card's code is already in a release: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-956 iPhone test runs stop failing before the app opens: a longer start-up wait for the test robot and one automatic retry when it does not start: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-960 Release approval cards keep every comment he writes and every reply, as one conversation (was: a new comment replaced the old one): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
