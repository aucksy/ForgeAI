# Fix queue

Made 2026-12-24 by a script (scripts/audit/fix_queue.py, R-668 and R-706); never edit by hand, run the script again. Claude takes the top item marked "to fix" whenever a helper is free.

How it is ordered (30 Nov 2026): the Android phone app first, then the watch, then the admin app and HQ, the server and the website. Inside each, by how many members meet the problem and how often: every workout (start, log a set, rest, finish), then weekly (history, messages, shop, reminders, backup), then setup (sign-in, first run), then the ones whose words do not say. Then how much it hurts: the most dangerous audit problems (S1), your finds broken today, serious audit problems (S2), your other finds, then the smaller ones (S3, S4). S1 problems stay at the top of their part (phone, watch, admin and so on) however often members meet them. Rare problems (only with the largest text, a failed read, the phone sideways, old data, midnight and so on) come after every problem members meet; behind-the-scenes work (tests, releases, records) after those; your features and ideas last. Small fixes on one screen (words, a label, a colour) sit together, so one pass clears them.

How often and the iPhone tag are worked out by the script from short tables (the words of the problem and the files its fix touches), never typed per item. iPhone: Shared = the fix is in code both phones run; Redo = Android-only code (Health Connect, Android notifications, keyboard, back button, the Wear OS watch), the iPhone needs its own version; Check = shared code that may behave differently on an iPhone, so test it there. The iPhone list is IPHONE-CHECKLIST.md next to this page.

Open items: 401 (303 to fix, 92 in progress, 6 waiting for your answer). Closed: 145 (9 live, 136 built and waiting for the release or a live step). Not placed: 16.

| Section | Items | Phone app | Watch app | Admin app and HQ | Server | Website and store listing |
|---|---|---|---|---|---|---|
| Problems members meet | 272 | 119 | 10 | 104 | 29 | 10 |
| Rare problems (an odd setting or moment) | 56 | 28 | 3 | 21 | 4 | 0 |
| Behind the scenes (no member sees it directly) | 56 | 28 | 1 | 10 | 17 | 0 |
| Your features and ideas (not problems) | 17 | 9 | 0 | 5 | 1 | 2 |

iPhone: 292 shared, 30 redo, 79 check.

## Next 15 to fix

| Next | # | What | Where | How often | Hurts | iPhone |
|---|---|---|---|---|---|---|
| 1 | 2 | The workout finish screen: one orange card instead of two parts that repeat the kg | Phone app: Finish screen | Every workout (finish screen) | your find, broken today | Shared |
| 2 | 8 | UPI payment declined by PhonePe and Paytm "for security reasons" | Phone app: Gym tab and shop | Weekly (payment) | your find, broken today | Shared |
| 3 | 10 | After "Got it", the membership card no longer shows that the plan is paused | Phone app: Gym tab and shop | Weekly (message) | your find, broken today | Shared |
| 4 | 12 | "Take back my request" for a plan pause: looks like plain text, no feedback, no confirmation | Phone app: Across the app | Weekly (alerts) | your find, broken today | Shared |
| 5 | 14 | iPhone members get gym alerts | Phone app: Notifications and pop-ups | Weekly (alerts) | your find, broken today | Redo |
| 6 | 15 | Add member: "Photo (optional)" on the name step, with the member's own photo when they added one | Phone app: Profile, history and progress | Weekly (Photo) | your find, broken today | Check |
| 7 | 16 | A returning member sees the routines and the body-part start without scrolling | Phone app: Routines and plans | Weekly (routines) | your find, broken today | Check |
| 8 | 17 | Privacy and legal words were written without checking where data really goes (backups, uploads, payment store), so they promise more than is true. | Phone app: Settings, backup and erase | Weekly (backups) | S2 (serious) | Check |
| 9 | 18 | R-631 rest (next release): slice B remainder (data agreement, terms, delete-by-number page, websites, help articles... | Phone app: Across the app | Weekly (message) | a change card already open | Shared |
| 10 | 19 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | Phone app: Plus and the coach | Weekly (payments) | a change card already open | Check |
| 11 | 20 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Phone app: Gym tab and shop | Weekly (offers) | a change card already open | Redo |
| 12 | 23 | App Store iPhone pictures: 8 real iPhone captures with no Demo data bar (record message, lift chart and muscle map... | Phone app: Settings, backup and erase | Weekly (message) | a change card already open | Check |
| 13 | 24 | Plan page feel fixes found on iPhone that apply to both phones (free-month badge, what happens after the free month... | Phone app: Plus and the coach | Weekly (badge) | a change card already open | Check |
| 14 | 37 | A member paying the gym by UPI has no way to tell the gym. | Phone app: Gym tab and shop | Weekly (paying) | S3 (smaller) | Shared |
| 15 | 38 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Phone app: Profile, history and progress | Weekly (Progress) | S3 (smaller) | Check |

## 1. Problems members meet (272)

### Phone app

**Active workout** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 1 | iPhone, live workout: typed numbers sit at the top of the KG and REPS boxes | Every workout (live workout) | your find, broken today | in progress R-1133 (in progress) | Redo | F472 |
| 3 | Moving up a weight reads like going backwards: "Previous 432 kg · Target 375 kg" and a reason line that explains... | Every workout (kg) | a change card already open | in progress R-955 (in progress) | Shared | R-955 |
| 4 | A fading lift (20 kg x 18, 13, 11 in 8-12) keeps its weight again; it moves up only when every set reaches the top... | Every workout (kg) | a change card already open | in progress R-1024 (in progress) | Shared | R-1024 |
| 5 | Workout screen: the small orange 'i' on a set number is gone; the 'i' on the target box stays and still opens the reason | Every workout (Workout screen) | a change card already open | in progress R-1052 (in progress) | Shared | R-1052 |
| 6 | Two night-run reds on the live workout card: superset chip and rest button cut to 40 dp (U637), totals words test (U951) | Every workout (live workout) | a change card already open | in progress R-1064 (in progress) | Shared | R-1064 |
| 103 | Every library exercise gets a picture in one look, and the library holds every common gym exercise | Cannot tell | a change card already open | to fix | Shared | R-869 |
| 107 | F438 part A: pick body parts, then the most common exercises, to start a workout | Cannot tell | a change card already open | in progress R-1088 (in progress) | Shared | R-1088 |

**Finish screen** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 2 | The workout finish screen: one orange card instead of two parts that repeat the kg | Every workout (finish screen) | your find, broken today | to fix | Shared | F456 |

**Plus and the coach** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 7 | The Plus plan check runs before the phone's data is ready at app start | Weekly (payments) | your find, broken today | in progress R-1132 (in progress) | Redo | F462 |
| 19 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | Weekly (payments) | a change card already open | to fix | Check | R-870 |
| 22 | MettleUp Plus can be bought on iPhone with Apple's in-app purchase, so the Plus/Basic split can go on for iPhone... | Weekly (payments) | a change card already open | in progress R-899 (in progress) | Check | R-899 |
| 24 | Plan page feel fixes found on iPhone that apply to both phones (free-month badge, what happens after the free month... | Weekly (badge) | a change card already open | to fix | Check | R-906 |
| 84 | iPhone words about free MettleUp Plus follow Apple's rules | Setup (Plus) | a change card already open | in progress R-1063 (in progress) | Check | R-1063 |
| 92 | The hidden AI coach can be switched back on without safety rules, a report button, an app-side delete confirm, a live number check or a... | Setup (privacy) | S3 (smaller) | in progress R-809 (parked, not started), R-861 (in progress) | Shared | A-33 |

**Gym tab and shop** (13)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 8 | UPI payment declined by PhonePe and Paytm "for security reasons" | Weekly (payment) | your find, broken today | to fix | Shared | F430 |
| 9 | Gym tab loads in pieces (QR check-in first, then Verify membership replaces it) | Weekly (Gym tab) | your find, broken today | in progress R-1081 (in progress) | Check | F433 |
| 10 | After "Got it", the membership card no longer shows that the plan is paused | Weekly (message) | your find, broken today | to fix | Shared | F403 |
| 11 | Member gets no alert for a gym message, and the bell shows no count | Weekly (alert) | your find, broken today | in progress R-1082 (in progress) | Check | F436 |
| 20 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Weekly (offers) | a change card already open | to fix | Redo | R-880 |
| 28 | The Gym tab's kept membership copy is always the one the card shows (TF-121, offline declined card) | Weekly (Gym tab) | a change card already open | in progress R-1121 (in progress) | Check | R-1121 |
| 31 | A news line under "Latest from your members" on Today can be removed (F588); the photo of a new member stays when... | Weekly (news) | a change card already open | in progress R-1191 (in progress) | Check | R-1191 |
| 37 | A member paying the gym by UPI has no way to tell the gym. | Weekly (paying) | S3 (smaller) | to fix | Shared | C-88 |
| 46 | Edits and deletes on one side are not pushed to the copies held elsewhere (member app, gym mates, gym offer counts). | Weekly (offer) | S3 (smaller) | to fix | Shared | D-55 |
| 98 | Security find, details kept privately. | Cannot tell | S2 (serious) | to fix | Shared | D-11 |
| 101 | After checking in, 'Done' always lands on the gym page, never on an older check-in page left open underneath | Cannot tell | a change card already open | to fix | Shared | R-835 |
| 102 | Gym mates: Report and Block on a mate's page, then bios come back on both phones | Cannot tell | a change card already open | to fix | Shared | R-868 |
| 115 | Leads from the member app are sent once, thinly and unlabelled, because the lead path was built without retry, detail or a source label. | Cannot tell | S3 (smaller) | to fix | Shared | C-51 |

**Across the app** (34)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 12 | "Take back my request" for a plan pause: looks like plain text, no feedback, no confirmation (small) | Weekly (alerts) | your find, broken today | to fix | Shared | F401 |
| 18 | R-631 rest (next release): slice B remainder (data agreement, terms, delete-by-number page, websites, help articles... | Weekly (message) | a change card already open | to fix | Shared | R-865 |
| 27 | Member import never makes up dues: a price with no paid amount asks once, ended plans never owe, and the preview... | Weekly (import) | a change card already open | in progress R-1065 (in progress) | Shared | R-1065 |
| 30 | "See request" in the bell opens that person's request | Weekly (bell) | a change card already open | in progress R-1124 (in progress) | Shared | R-1124 |
| 32 | "View receipt" on each payment in Money and on a member's page (F587) (small) | Weekly (payment) | a change card already open | in progress R-1192 (in progress) | Shared | R-1192 |
| 34 | Help saves every real message; only a script is stopped, and free AI answers have an end (F553) | Weekly (message) | a change card already open | in progress R-1225 (in progress) | Shared | R-1225 |
| 35 | HQ: "Sign out of all devices" for a lost phone, and "Needs you" reads only open messages (F561, F554) | Weekly (messages) | a change card already open | in progress R-1231 (in progress) | Shared | R-1231 |
| 39 | Money and weights are rounded in many places with different rules instead of one formatter. | Weekly (Money) | S3 (smaller) | to fix | Check | A-32 |
| 40 | A workout's name is worked out separately on each screen and copy (History, trainer, Health Connect, gym plan), so renames do not travel. | Weekly (History) | S3 (smaller) | to fix | Shared | C-59 |
| 42 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | Weekly (offers) | S3 (smaller) | to fix | Check | C-32 |
| 44 | Refreshes are throttled by a time window alone, so a real change (a pop-up tap, new workout days) waits out or is thrown away by the window. | Weekly (Refreshes) | S3 (smaller) | to fix | Shared | C-57 |
| 48 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | Weekly (sharing) | S3 (smaller) | to fix | Check | D-32 |
| 49 | The rule that hides a note line repeating the workout name, meant for imported workouts, runs on every workout and hides the member's own first line. (small) | Weekly (imported) | S4 (smallest) | to fix | Shared | B-43 |
| 51 | Add member: the bill shows a plan price on steps 1 and 2, with no plan picked | Setup (onboarding) | your find, broken today | to fix | Shared | F452 |
| 56 | Back from the "Try again" screen drops the member inside the app with nothing | Setup (onboarding) | your find, broken today | to fix | Shared | F426 |
| 83 | Welcome back screen while saved workouts come back by themselves | Setup (Welcome) | a change card already open | in progress R-1061 (in progress) | Shared | R-1061 |
| 89 | The gym QR works on every phone, also when the phone's browser asks for computer pages (F480) | Setup (QR) | a change card already open | in progress R-1220 (in progress) | Shared | R-1220 |
| 93 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | Setup (restore) | S3 (smaller) | to fix | Check | C-68 |
| 96 | A watch update prompt hides after Back and leaves no lasting sign. | Setup (update prompt) | S3 (smaller) | to fix | Check | A-65 |
| 97 | A gym that goes online half-way: a row that was removed comes back | Cannot tell | your find, broken today | to fix | Shared | F558 |
| 104 | R-978 slice 1b: the 10 smaller differences between the built member step form and the step design the owner approved... | Cannot tell | a change card already open | in progress R-995 (in progress) | Shared | R-995 |
| 105 | Find my gym finds members whose plan ended or starts later | Cannot tell | a change card already open | in progress R-1060 (in progress) | Shared | R-1060 |
| 106 | Get back in with your phone number, and one number belongs to one account | Cannot tell | a change card already open | to fix | Shared | R-1062 |
| 108 | Member lines say "Previous", never "Last", for a workout (8 lines) | Cannot tell | a change card already open | in progress R-1111 (in progress) | Shared | R-1111 |
| 109 | The nightly copy of all gyms is made in small pieces, so it does not stop when the gyms grow (F560) | Cannot tell | a change card already open | in progress R-1229 (in progress) | Shared | R-1229 |
| 110 | The check-in poster shows an iPhone how to get the app | Cannot tell | a change card already open | in progress R-1239 (in progress) | Check | R-1239 |
| 111 | The new screens say the next step | Cannot tell | a change card already open | in progress R-1243 (in progress) | Shared | R-1243 |
| 112 | Screen and help words are written once and not re-checked when the feature changes, so they promise or name things that are not true. | Cannot tell | S3 (smaller) | to fix | Shared | D-26 |
| 113 | Screen words are written as fixed promises instead of being driven by the real state. | Cannot tell | S3 (smaller) | to fix | Shared | B-30 |
| 114 | Internal names (database step numbers, 'old owner key', 'gym server', system prefixes, the old brand kind) reach people. | Cannot tell | S3 (smaller) | to fix | Shared | C-37 |
| 116 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | Cannot tell | S3 (smaller) | to fix | Check | C-17 |
| 117 | Security find, details kept privately. (small) | Cannot tell | S4 (smallest) | to fix | Shared | A-71 |
| 118 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. (small) | Cannot tell | S4 (smallest) | to fix | Check | C-90 |
| 119 | House style rules (never 'OK', sentence case, plain true lines) are known but not enforced, so individual lines slip through clumsy or untrue. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-92 |

**Routines and plans** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 13 | Making a routine: a "Save" button, not only "Start" | Weekly (routine) | your find, broken today | in progress R-1123 (in progress), R-1133 (in progress) | Check | F420 |
| 16 | A returning member sees the routines and the body-part start without scrolling | Weekly (routines) | your find, broken today | to fix | Check | F458 |
| 47 | Gym plan sync to the phone has no clear merge rule for deleted or edited folders, so trainer changes are lost or lead nowhere. | Weekly (Gym plan) | S3 (smaller) | to fix | Shared | D-62 |

**Notifications and pop-ups** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 14 | iPhone members get gym alerts | Weekly (alerts) | your find, broken today | to fix | Redo | F444 |
| 25 | Next version's What's new draft: the owner's 5 picked lines (1, 3, 5, 10, 16) + Stability improvements (small) | Weekly (What's new) | a change card already open | in progress R-922 (in progress) | Shared | R-922 |
| 36 | A push company that does not answer holds no other pop-up up (F562) | Weekly (pop-up) | a change card already open | in progress R-1232 (in progress) | Redo | R-1232 |
| 43 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | Weekly (badges) | S3 (smaller) | to fix | Check | D-57 |
| 45 | Full-screen pop-ups (phone update, watch update, free month) decide on their own when to show, so one hides or blocks another for good. | Weekly (pop-ups) | S3 (smaller) | to fix | Shared | C-69 |
| 50 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. (small) | Weekly (Notification) | S4 (smallest) | to fix | Check | A-69 |

**Profile, history and progress** (5)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 15 | Add member: "Photo (optional)" on the name step, with the member's own photo when they added one (small) | Weekly (Photo) | your find, broken today | to fix | Check | F453 |
| 21 | iPhone 'Take a photo' with no camera (the simulator) shows the no-camera line instead of closing the app (slice 1 of... | Weekly (photo) | a change card already open | in progress R-881 (in progress) | Check | R-881 |
| 33 | The owner gets an alert when MettleUp opens the gym's records; the nightly copy holds no PIN and no sign-in code (F552) | Weekly (alert) | a change card already open | in progress R-1224 (in progress) | Shared | R-1224 |
| 38 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | Weekly (Progress) | S3 (smaller) | to fix | Check | D-38 |
| 99 | Link a person to their gym by updated email too | Cannot tell | your find | to fix | Shared | F259, O-14 |

**Settings, backup and erase** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 17 | Privacy and legal words were written without checking where data really goes (backups, uploads, payment store), so they promise more than is true. | Weekly (backups) | S2 (serious) | to fix | Check | D-21 |
| 23 | App Store iPhone pictures: 8 real iPhone captures with no Demo data bar (record message, lift chart and muscle map... | Weekly (message) | a change card already open | to fix | Check | R-902 |
| 26 | Easy weeks start off when a member follows a program or builds a plan (R-1020 slice 3); a plan already followed... | Weekly (weeks) | a change card already open | in progress R-1046 (in progress) | Shared | R-1046 |
| 29 | The nightly backup works again: its own 55 s limit, a one-pass copy, and the database's reason in the log (F463) | Weekly (backup) | a change card already open | in progress R-1122 (in progress) | Check | R-1122 |
| 41 | Demo workouts are not flagged in one place, so widgets, exports and counts treat them as real. | Weekly (exports) | S3 (smaller) | in progress R-1132 (in progress), R-798 (parked, not started) | Shared | D-68 |
| 100 | Gym icon on the home screen: when the phone blocks Android's question (Realme, Oppo, Vivo, Xiaomi), say so and open... | Cannot tell | a change card already open | in progress R-780 (partly built) | Shared | R-780 |

**Sign-in and joining** (35)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 52 | "Try again" after the WhatsApp step does nothing, even after the desk adds the member | Setup (WhatsApp) | your find, broken today | in progress R-1082 (in progress) | Check | F400 |
| 53 | iPhone App Store review: 3 blockers are not built | Setup (launch) | your find, broken today | to fix | Check | F464 |
| 54 | New-terms screen gets pushed away by the "join another gym" pop-up | Setup (terms) | your find, broken today | to fix | Shared | F348 |
| 55 | A member of one gym who opens another gym's link still sees the old join screen | Setup (join) | your find, broken today | to fix | Shared | F391 |
| 57 | After the email code, the member's name is not filled in (small) | Setup (verification) | your find, broken today | in progress R-1081 (in progress) | Check | F397 |
| 58 | Returning member: the second screen says "Verify your gym membership to unlock MettleUp Plus" (small) | Setup (Verify) | your find, broken today | in progress R-1081 (in progress) | Check | F399 |
| 59 | No "Saving your workouts to this number" line after the WhatsApp step (small) | Setup (WhatsApp) | your find, broken today | in progress R-1081 (in progress) | Check | F421 |
| 60 | No flash of an "Open WhatsApp" screen after "Start verification" | Setup (WhatsApp) | your find, broken today | in progress R-1081 (in progress) | Check | F422 |
| 61 | The gym logo pop-up never shows during sign-up | Setup (logo) | your find, broken today | in progress R-1081 (in progress) | Check | F423 |
| 62 | Name, phone and email boxes offer the phone's saved details everywhere (small) | Setup (sign-up) | your find, broken today | in progress R-1081 (in progress) | Check | F427 |
| 63 | After a half-done sign-up, the Gym tab shows one join card, and the old returning-member path goes | Setup (sign-up) | your find, broken today | in progress R-1081 (in progress) | Check | F437 |
| 64 | The "Start again" button moves under the member's finger on the WhatsApp waiting screen | Setup (WhatsApp) | your find, broken today | to fix | Check | F441 |
| 65 | After verifying, the member lands on the Workout tab, not the Gym tab | Setup (verifying) | your find, broken today | in progress R-1082 (in progress) | Check | F445 |
| 66 | After sign-in, or after Skip, the app opens on the Workout tab with no jump through the Gym tab | Setup (sign-in) | your find, broken today | to fix | Shared | F447 |
| 67 | The phone's "Allow notifications" question comes right after the WhatsApp verify | Setup (WhatsApp) | your find, broken today | to fix | Redo | F450 |
| 68 | "Verify with WhatsApp" shows at once what happens | Setup (Verify) | your find, broken today | to fix | Check | F580 |
| 70 | People are matched by names, first words or per-sign-in accounts instead of one stable key, so the same person becomes two records or loses data. | Setup (sign-in) | S2 (serious) | waits for you R-808 (waits for your answer) | Shared | D-17 |
| 71 | Sign-in words: 'Verify with WhatsApp' and 'verified' (small) | Setup (Sign-in) | your find | to fix | Shared | F256, O-15 |
| 72 | Explain why a first name is asked when someone signs up without a gym. (small) | Setup (first name) | your find | to fix | Shared | O-16 |
| 73 | First name and last name: two separate fields, both required. (small) | Setup (First name) | your find | to fix | Shared | O-17 |
| 74 | The gym sync sign-in card has no forgotten-password path. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | C-97 |
| 77 | Member app: a kind standard card when the gym declined the join request; "No plan yet" offers "Become a member" and... | Setup (join) | a change card already open | in progress R-1014 (in progress) | Shared | R-1014 |
| 78 | A member who opens the app from a gym QR or link sees the new sign-in-first screen, not the old join form (part B: a... | Setup (QR) | a change card already open | in progress R-1054 (in progress) | Check | R-1054 |
| 79 | Every onboarding path that leaves the app has a way back and a way on | Setup (onboarding) | a change card already open | in progress R-1055 (in progress) | Shared | R-1055 |
| 80 | Sign in with Apple on both phones, and sign-in first on iPhone, as in the approved prototype | Setup (Sign in) | a change card already open | in progress R-1057 (in progress) | Check | R-1057 |
| 81 | The first screen: sign-in is required, no blank wait, and the gym link goes straight to the store | Setup (sign-in) | a change card already open | in progress R-1058 (in progress) | Check | R-1058 |
| 82 | Joining a gym always checks the phone number first, on every path and both phones | Setup (Joining) | a change card already open | in progress R-1059 (in progress) | Shared | R-1059 |
| 85 | Every way to join a gym leads to the same journey, and the app never loses the gym of the QR | Setup (join) | a change card already open | in progress R-1131 (in progress) | Shared | R-1131 |
| 86 | Join answers, group A: safe test reset, a Needs you line opens the request, the instant "someone joined" alert | Setup (Join) | a change card already open | in progress R-1180 (in progress) | Shared | R-1180 |
| 87 | The WhatsApp message says what the code is for (small) | Setup (WhatsApp) | a change card already open | in progress R-1185 (in progress) | Shared | R-1185 |
| 88 | "Invite members" says how an iPhone member joins (TestFlight), and no longer "coming soon" (small) | Setup (Invite) | a change card already open | in progress R-1193 (in progress) | Check | R-1193 |
| 90 | Each gym counts by its own internet address, an unused sign-in ends after 30 days, and a planned plan change does... | Setup (sign-in) | a change card already open | in progress R-1221 (in progress) | Shared | R-1221 |
| 91 | When WhatsApp stops, Aakash gets an email, and HQ shows a red line (F551) | Setup (WhatsApp) | a change card already open | in progress R-1223 (in progress) | Shared | R-1223 |
| 94 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | Setup (install) | S3 (smaller) | to fix | Check | D-50 |
| 95 | Linking a member found by number or invite to the gym list happens once and is not retried, so the member waits for a QR check-in. | Setup (invite) | S3 (smaller) | to fix | Shared | D-69 |

**Start screen** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 69 | No second pop-up after the gym logo is added | Setup (logo) | your find, broken today | to fix | Shared | F457 |
| 75 | Splash screen blends with the gym logo | Setup (Splash) | your find | to fix | Redo | F261, O-31 |
| 76 | MettleUp logo and gym logo together at launch | Setup (logo) | your find | to fix | Redo | F262, O-32 |

### Watch app

**Watch workout** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 120 | Watch: after a new suggested weight, the member can still set weight and reps | Every workout (reps) | your find, broken today | to fix | Redo | F585 |
| 121 | Watch: steps on the left, heart rate on the right | Every workout (heart rate) | your find | to fix | Redo | F247, O-03 |
| 122 | Watch: ask for the drop set right after the main set's effort | Every workout (drop set) | your find | to fix | Redo | F248, O-04 |
| 123 | The watch's "needs MettleUp Plus" screen shows its whole message on every watch size and text size, and the locked... | Every workout (heart rate) | a change card already open | in progress R-730 (partly built) | Redo | R-730 |
| 124 | Watch: an extra 'Next exercise' screen needs a tap before the member can log the first set of a new exercise | Every workout (the watch is worn for the workout) | a change card already open | to fix | Redo | R-873 |
| 126 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. (small) | Every workout (the watch is worn for the workout) | S4 (smallest) | to fix | Redo | D-88 |
| 128 | No watch welcome screen; the watch card shows a big watch picture | Setup (welcome) | your find, broken today | in progress R-1082 (in progress) | Redo | F446 |

**Watch and phone link** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 125 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Every workout (effort) | S3 (smaller) | to fix | Redo | C-73 |
| 127 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Weekly (sync) | S3 (smaller) | to fix | Redo | D-54 |
| 129 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Setup (install) | S3 (smaller) | to fix | Redo | A-58 |

### Admin app and HQ

**Admin: money and dues** (11)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 130 | Member app: a renewal paid online says what is still due if the price went up (small) | Every workout (paid) | your find, broken today | to fix | Shared | F366 |
| 132 | The app says "request sent" without knowing if the payment went through (small) | Every workout (payment) | your find, broken today | in progress R-1113 (in progress) | Shared | F431 |
| 136 | The money records have no refunded or reversed state. | Every workout (paid) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-10 |
| 137 | Whether a payment is test or live is not carried with each payment. | Every workout (payment) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-13 |
| 143 | Money that is not saved is said where the desk asks for money | Every workout (desk) | a change card already open | in progress R-1183 (in progress) | Shared | R-1183 |
| 148 | Receipts, WhatsApp messages and hints each work out their own amounts, dates and plan names instead of reading one shared calculation. | Every workout (Receipts) | S3 (smaller) | to fix | Shared | A-28 |
| 149 | Words about how people pay are fixed text on each screen instead of being read from the gym's one payment setting. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-30 |
| 150 | Payment words in messages, invites and posters are fixed text and do not read the gym's online-pay switch or saved UPI ID. | Every workout (Payment) | S3 (smaller) | to fix | Shared | A-59 |
| 151 | GST is split only when a receipt is printed, never stored, so monthly totals and exports cannot show it. | Every workout (receipt) | S3 (smaller) | to fix | Shared | D-73 |
| 155 | Whether a plan has started, ended, been renewed or is still owed is worked out separately on each screen, so dues, renewals and endings disagree. | Every workout (dues) | S3 (smaller) | in progress R-1186 (in progress), R-852 (parked, not started) | Shared | D-52 |
| 215 | Adding a GST number quietly makes every price GST-inclusive without telling the owner. | Cannot tell | S3 (smaller) | to fix | Shared | A-67 |

**Admin: desk and check-in** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 131 | The desk hears about an online join only after the member finishes paying | Every workout (desk) | your find, broken today | to fix | Shared | F429 |
| 134 | "Ask the desk to add me" shows Try again, and the panel gets no alert | Every workout (desk) | your find, broken today | to fix | Shared | F451 |
| 140 | Pass visits do not store the pass company at check-in, so history is read from the member's current pass. | Every workout (check-in) | S2 (serious) | to fix | Shared | C-16 |
| 144 | A tap on an alert opens that person, and a request to join starts at the step that still needs the desk | Every workout (desk) | a change card already open | in progress R-1189 (in progress) | Shared | R-1189 |
| 146 | Door machine commands and uploads are fire-and-forget with no acknowledged queue. | Every workout (Door) | S3 (smaller) | to fix | Shared | D-53 |
| 147 | The nightly door update runs inside the admin app instead of on the server. | Every workout (door) | S3 (smaller) | to fix | Shared | C-79 |
| 153 | Server reads return the same answer to every caller instead of shaping it by who asks, so the desk or a stranger learns more than their role should. | Every workout (desk) | S3 (smaller) | to fix | Shared | B-36 |
| 194 | Member and gym status changes (leave, return, lapse, archive, pause, gym leaving) are not one state machine. | Cannot tell | S2 (serious) | to fix | Shared | A-11 |
| 203 | The rule that a member needs classes left is checked only on the screen, so the server books personal training with none left. | Cannot tell | S3 (smaller) | to fix | Shared | B-38 |
| 205 | Past pass visits read the member's current pass company instead of the one saved at the visit. | Cannot tell | S3 (smaller) | to fix | Shared | A-68 |

**Admin: messages and alerts** (15)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 133 | Admin app on an Android phone gets no alert for a new join | Every workout (desk) | your find, broken today | in progress R-1082 (in progress) | Check | F434 |
| 139 | The server accepts role-limited actions and values exactly as the admin app sends them. | Every workout (door) | S2 (serious) | to fix | Shared | A-15 |
| 145 | A test message was left live in every gym's bell. | Every workout (bell) | S3 (smaller) | to fix | Shared | D-81 |
| 162 | One fixed message is used for several real situations (saved vs handed over, PIN vs code, preview vs saved, which folder). | Weekly (message) | S2 (serious) | to fix | Shared | C-06 |
| 163 | Help questions, team replies, alert sign-ups, quick buttons and the shop key are kept per browser or phone instead of per gym and person. | Weekly (alert) | S2 (serious) | to fix | Shared | C-08 |
| 166 | There is no single rule for whether a member can get an app pop-up. | Weekly (pop-up) | S2 (serious) | to fix | Shared | D-07 |
| 167 | Reminders and birthday wishes are assumed to reach the member's phone, with no check of Android's limits or whether the phone shows them. | Weekly (Reminders) | S2 (serious) | to fix | Shared | A-25 |
| 172 | Sends keep no per-member delivery or seen record, so owners, HQ and MettleUp cannot see who got or read a message. | Weekly (message) | S3 (smaller) | to fix | Shared | D-39 |
| 174 | Shown notifications and pop-ups have no 'close when the thing is done or changed' step. | Weekly (notifications) | S3 (smaller) | to fix | Shared | C-26 |
| 175 | There is no one rule that decides when a pop-up may ring (quiet hours, urgent kinds, the daily allowance, grouping edits). | Weekly (pop-up) | S3 (smaller) | to fix | Shared | C-39 |
| 176 | New-question and message alerts compare counts instead of ids, so a question that arrives just after another is answered makes no sound. | Weekly (message) | S3 (smaller) | to fix | Shared | B-37 |
| 177 | Screens and messages name menus, tabs and buttons by hand ('in Profile', 'tap Back up now'). | Weekly (messages) | S3 (smaller) | to fix | Shared | C-22 |
| 182 | Lines that promise a phone notification are written as always true, though delivery depends on the member's settings and the server path. (small) | Weekly (notification) | S4 (smallest) | to fix | Shared | C-94 |
| 208 | Putting a gym online copies once and does not send entries saved during the copy. | Cannot tell | S3 (smaller) | to fix | Shared | C-77 |
| 219 | Bulk work and page loads send requests one after another instead of in one batch. | Cannot tell | S3 (smaller) | to fix | Shared | D-61 |

**HQ dashboard** (9)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 135 | A gym's plan, trial, branch and paid-until state is changed by many separate HQ and payment actions, each with its own logic. | Every workout (paid) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | A-04 |
| 142 | Free-tier and paid limits have no early warning to MettleUp, so the first sign is a failure. | Every workout (paid) | S2 (serious) | to fix | Shared | D-15 |
| 180 | The open admin app and HQ ring and pop up through their own in-page code, which skips the alert settings, the device switch and the browser's... | Weekly (alert) | S3 (smaller) | to fix | Shared | C-40 |
| 188 | A background check forces sign-in when the session ends and throws away what was being typed. (small) | Setup (sign-in) | S4 (smallest) | to fix | Shared | D-93 |
| 198 | Work that MettleUp must do by hand arrives through general boxes with no queue, kind or tool in HQ. | Cannot tell | S2 (serious) | to fix | Shared | C-11 |
| 200 | HQ: storage line | Cannot tell | a change card already open | in progress R-1187 (in progress) | Shared | R-1187 |
| 216 | Un-pause sets a fixed status instead of restoring the gym's earlier one. | Cannot tell | S3 (smaller) | to fix | Shared | C-87 |
| 220 | The owner's access list and the HQ log read a fixed list of actions, so new kinds of look or change are left out. | Cannot tell | S3 (smaller) | to fix | Shared | D-58 |
| 228 | An admin or HQ tab left open keeps running the old version, because the page never checks for a new version. | Cannot tell | S3 (smaller) | to fix | Shared | C-53 |

**Admin: assistant and AI** (7)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 138 | The assistant's add-member card does not recompute the joining fee when the plan changes. | Every workout (fee) | S2 (serious) | to fix | Shared | D-25 |
| 170 | The assistant history saves the AI's first suggestion instead of what the owner saved. | Weekly (history) | S3 (smaller) | to fix | Shared | A-66 |
| 181 | AI that writes offers or answers visitors is not told what it must not promise (body results, things the gym never wrote). (small) | Weekly (offers) | S4 (smallest) | to fix | Shared | A-70 |
| 189 | Personal data is put into outgoing AI requests, download files or browser storage with no shared filter that strips it. | Cannot tell | S2 (serious) | in progress R-861 (in progress) | Shared | B-08 |
| 202 | Giving AI credits back is not tied to the task's real status, so a failed give-back leaves a task stuck and a worked task can still be refunded. | Cannot tell | S3 (smaller) | to fix | Shared | C-61 |
| 224 | Closing a sheet, panel or form, or a rewrite, throws away what was typed or spoken. | Cannot tell | S3 (smaller) | to fix | Shared | C-35 |
| 230 | The assistant's wallet check is not reset when the owner switches gym. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-90 |

**Admin app** (38)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 141 | Pending items (requests, leads, prizes, stuck payments, questions) close only through their own button. | Every workout (payments) | S2 (serious) | to fix | Shared | D-10 |
| 152 | Who may see or do what (desk vs owner, branch access, pause rules) is decided screen by screen instead of from one permission rule. | Every workout (desk) | S3 (smaller) | to fix | Shared | C-44 |
| 154 | Each report, tile and summary defines its own count (visits vs members, archived included, fee vs total, GST, partial weeks, cancel time). | Every workout (fee) | S3 (smaller) | to fix | Shared | A-29 |
| 156 | Offers, rewards and leaderboards count activity the server never verified. | Every workout (check-ins) | S3 (smaller) | to fix | Shared | A-43 |
| 160 | Disconnecting the shop does not close it on the server. | Weekly (shop) | S2 (serious) | to fix | Shared | C-14 |
| 165 | The same number (active members, ending this week, kg lifted, week goal, batch count) is counted separately on each screen, file and summary. | Weekly (week) | S2 (serious) | to fix | Shared | C-05 |
| 169 | Old What's new and update notes are never retired or re-checked, so they name old pages, describe things backwards and contradict each other. | Weekly (What's new) | S3 (smaller) | to fix | Shared | A-45 |
| 171 | Screens and saves recompute from the whole history on every open, tick or save instead of keeping running totals, and nothing times this against... | Weekly (history) | S3 (smaller) | to fix | Shared | D-29 |
| 173 | Ideas, nudges and cards do not read the shared record of what was already sent, automated or finished, so they offer the same action again. | Weekly (offer) | S3 (smaller) | to fix | Shared | D-40 |
| 178 | Lists and searches stop at a fixed cap without saying so, because the cap is set per query with no shared 'and N more' pattern. | Weekly (searches) | S3 (smaller) | to fix | Shared | C-56 |
| 184 | Invite and QR poster button at the bottom right of every page of the gym panel (F586) | Setup (Invite) | a change card already open | in progress R-1190 (in progress) | Shared | R-1190 |
| 185 | PIN set, change and sign-in each carry their own rules and words, so a saved PIN can be followed by a wrong error and a change lock does not grow. | Setup (PIN) | S3 (smaller) | to fix | Shared | C-55 |
| 186 | Picture storage rules and upload tickets are not tied to one gym or to published pages. | Setup (logo) | S3 (smaller) | to fix | Shared | A-50 |
| 187 | The anti-robot box value is not passed on in one of the PIN reset paths. (small) | Setup (PIN) | S4 (smallest) | to fix | Shared | C-98 |
| 190 | Personal training packs are stored as membership plans and not linked to trainers, so plan readers count them and trainers never hear of them. | Cannot tell | S2 (serious) | to fix | Shared | D-18 |
| 191 | Facts are read from free-text names (plan names, friend names, exercise names) instead of fixed ids. | Cannot tell | S2 (serious) | to fix | Shared | A-22 |
| 192 | Security find, details kept privately. | Cannot tell | S2 (serious) | to fix | Shared | D-22 |
| 196 | Screens ship before the server part they call exists live, so a missing server piece reads as 'switched off' or a feature that does nothing. | Cannot tell | S2 (serious) | to fix | Shared | D-23 |
| 197 | Each screen writes its own 'contact MettleUp / tell your gym' line, often with no number, link or fallback. | Cannot tell | S2 (serious) | to fix | Shared | C-03 |
| 199 | Owner panel: a support-access window that opened and closed in the same minute reads '10:00-10:00' (small) | Cannot tell | a change card already open | to fix | Shared | R-877 |
| 201 | The demo gym re-implements real gym rules in its own fake layer, so its counts, limits and approvals drift from the real gym. | Cannot tell | S3 (smaller) | to fix | Shared | C-49 |
| 204 | The gym Pro pack switch is off and, when on, is enforced only on new rows and on the device. | Cannot tell | S3 (smaller) | to fix | Shared | A-54 |
| 206 | The friend-reward already-given check is keyed on the friend's name, not the enquiry. | Cannot tell | S3 (smaller) | to fix | Shared | C-71 |
| 207 | Seen marks, ticks, language and notes are kept in one browser or phone instead of on the server, so other devices disagree. | Cannot tell | S3 (smaller) | to fix | Shared | D-42 |
| 210 | When a feature is switched off, retired or renamed, its code paths, buttons and stored names stay behind with no gate. | Cannot tell | S3 (smaller) | to fix | Shared | A-46 |
| 211 | Counts are glued to a fixed plural word ('1 days', '1 members'), because there is no shared plural helper. | Cannot tell | S3 (smaller) | to fix | Shared | C-43 |
| 212 | Form errors, limits and reasons are shown in a top banner, a placeholder, a stale warning or not at all, instead of at the field. | Cannot tell | S3 (smaller) | to fix | Shared | C-33 |
| 213 | Some records can only be added, never edited or closed (a staff job name, a branch). | Cannot tell | S3 (smaller) | to fix | Shared | C-60 |
| 214 | Branding previews only the dark look. | Cannot tell | S3 (smaller) | to fix | Shared | D-78 |
| 217 | Security find, details kept privately. | Cannot tell | S3 (smaller) | to fix | Shared | A-48 |
| 221 | Help articles are written by hand apart from the screens and the help check covers only some folders, so help lags, contradicts or skips live features. | Cannot tell | S3 (smaller) | to fix | Shared | C-21 |
| 222 | Greyed-out controls show no reason, because there is no shared disabled-with-reason control. | Cannot tell | S3 (smaller) | to fix | Shared | D-41 |
| 223 | Controls are sized one by one, so many fall under the 44/48-point finger size the apps already set as a rule. | Cannot tell | S3 (smaller) | to fix | Shared | C-23 |
| 225 | Hand-made pick-one lists, toggles and folds lack the proper roles, open/closed state and arrow keys, because there is no shared choice component. | Cannot tell | S3 (smaller) | to fix | Shared | C-36 |
| 226 | Lists stop at a fixed newest-N with no paging, so counts and older items are cut off. | Cannot tell | S3 (smaller) | to fix | Shared | D-63 |
| 229 | Whole surfaces and screens (HQ, the phone app, the assistant, signed-out and newer panel pages) are left out of the automatic accessibility check. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-91 |
| 232 | Long lists draw every row and pictures are drawn full size, with no virtualising or small previews. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-86 |
| 233 | Old ForgeAI assets and generic icons are still shipped, because no check lists the brand assets in use. (small) | Cannot tell | S4 (smallest) | to fix | Shared | D-85 |

**Admin: members and gym** (14)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 157 | Admin panel: switching gym without reloading may show the old gym's Quick buttons order | Weekly (order) | your find, broken today | to fix | Shared | F334 |
| 158 | Admin panel exercise picker: does not put the common moves first like the app | Weekly (week) | your find, broken today | to fix | Shared | F338 |
| 159 | Admin panel says what each member request is, and the member hears at once when it is approved (small) | Weekly (notification) | your find, broken today | to fix | Shared | F402 |
| 161 | Import reads a plan's length from the first number in its name. | Weekly (Import) | S2 (serious) | to fix | Shared | C-15 |
| 164 | Excel import does not record what it changed in existing members (prices, filled details, app links, measurements). | Weekly (import) | S2 (serious) | to fix | Shared | A-24 |
| 168 | Members can report or hide a gym mate (profile and leaderboard); the gym owner sees and acts on reports in the admin... | Weekly (profile) | a change card already open | to fix | Shared | R-905 |
| 179 | Logos, page photos, product photos and profile text go out to members with no rights or consent line and no report or hide step. | Weekly (photos) | S3 (smaller) | to fix | Shared | A-49 |
| 183 | Admin app Members: people who joined only in the app show in All members with an 'Only in the app' tag, and every... | Setup (joined) | a change card already open | in progress R-779 (partly built) | Shared | R-779 |
| 193 | Copies of gym data kept on staff browsers and phones have no end date and are not wiped when the person is removed or signs out. | Cannot tell | S2 (serious) | to fix | Shared | A-23 |
| 195 | 'Stopped coming' counting ignores freezes, approved pauses, closed days and a new plan start, and is written by more than one rule. | Cannot tell | S2 (serious) | to fix | Shared | D-13 |
| 209 | Only the top branch list checks for unsent entries before switching. | Cannot tell | S3 (smaller) | to fix | Shared | C-76 |
| 218 | Branch-level and gym-level settings are not clearly scoped, so a change hits one branch only or a member is blocked at others. | Cannot tell | S3 (smaller) | to fix | Shared | D-71 |
| 227 | Some ways of adding a member never ask for fields that later features need (birthday, body figure). | Cannot tell | S3 (smaller) | to fix | Shared | D-59 |
| 231 | The card draws its heading only once the member app is on. (small) | Cannot tell | S4 (smallest) | to fix | Shared | C-96 |

### Server

**Server** (29)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 234 | The gym's MettleUp plan state (waiting payment, plan switch, end reminder, open pay links) is decided in several places tied to online checkout. | Weekly (payment) | S2 (serious) | waits for you R-826 (waits for your answer) | Shared | C-12 |
| 235 | Events that need someone to act (a booking change, a payment decision, an unanswered question, a waiting join, a stopped copy) have no alert. | Weekly (payment) | S2 (serious) | to fix | Shared | C-10 |
| 236 | Sign-ins and keys have no expiry and cannot be ended from the server, and the phone session sits in backed-up storage. | Weekly (shop) | S3 (smaller) | to fix | Shared | A-42 |
| 237 | The server keeps a history of receipt changes that no screen ever shows the owner. | Weekly (history) | S3 (smaller) | to fix | Shared | B-39 |
| 238 | Automatic and system messages draw from the gym's own daily member-message cap. | Weekly (messages) | S3 (smaller) | to fix | Shared | D-75 |
| 239 | What's new notes are written by hand with no check against the real behaviour or the app they ship in. | Weekly (What's new) | S3 (smaller) | to fix | Shared | C-70 |
| 240 | The pop-up sender sends a fixed number per minute, so big gyms wait and late pop-ups are dropped. | Weekly (pop-up) | S3 (smaller) | to fix | Shared | D-74 |
| 241 | The backup's own safety (one consistent moment, a separate place) is assumed rather than built and checked. | Weekly (backup) | S3 (smaller) | to fix | Shared | C-62 |
| 242 | The nightly backup is a full readable copy, including secrets and PIN fingerprints, with no separate key and no record of who looks at it. | Weekly (backup) | S3 (smaller) | to fix | Shared | A-60 |
| 243 | Owner settings (AI limits, trial, offers, language, message calm, alerts, defaults) are read separately by each feature or hard-coded. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-44 |
| 244 | Pop-up sends assume success (the address is cleared, the summary claimed, the renewed address ignored) instead of confirming hand-over. (small) | Weekly (Pop-up) | S4 (smallest) | to fix | Shared | C-93 |
| 245 | Reply pop-ups put the message words on the lock screen. (small) | Weekly (pop-ups) | S4 (smallest) | to fix | Shared | C-101 |
| 246 | Emergency access to a gym's records was built without matching the owner-facing promise or telling the owner. | Setup (consent) | S2 (serious) | to fix | Shared | C-13 |
| 247 | HQ's AI limit form sends whole defaults instead of what was changed, so a blank box becomes 0 and trial limits are overwritten. | Setup (trial) | S3 (smaller) | in progress R-1236 (in progress) | Shared | C-66 |
| 248 | Gym pause, unpaid lock, Pro and Plus locks and page-off are checked screen by screen, so new screens and server paths miss them. | Setup (Plus) | S3 (smaller) | to fix | Shared | D-31 |
| 249 | Invite links have no iPhone path that keeps the gym. (small) | Setup (Invite) | S4 (smallest) | to fix | Check | D-91 |
| 250 | New rules apply only to new records, with no backfill for existing members or data. | Cannot tell | S2 (serious) | to fix | Shared | D-16 |
| 251 | Rate limits and AI caps are one shared bucket per day, gym or whole product with no per-caller limit, and some endpoints answer anyone. | Cannot tell | S2 (serious) | in progress R-861 (in progress) | Shared | A-03 |
| 252 | The data agreement promises every look at a gym's records is recorded and shown, but direct database reads, master-key reads and reads past a cap... | Cannot tell | S2 (serious) | to fix | Shared | A-19 |
| 253 | Security find, details kept privately. | Cannot tell | S2 (serious) | to fix | Shared | D-12 |
| 254 | The database link is never lost for a moment at start-up on Android (F443, TF-138) | Cannot tell | a change card already open | in progress R-1110 (in progress) | Shared | R-1110 |
| 255 | Outage and key notes are posted in a public place. | Cannot tell | S3 (smaller) | to fix | Shared | C-82 |
| 256 | Security find, details kept privately. | Cannot tell | S3 (smaller) | to fix | Shared | A-61 |
| 257 | Database links and filters have no index and the database check never asks for index advice, so reads scan whole tables. | Cannot tell | S3 (smaller) | to fix | Shared | D-37 |
| 258 | Nightly jobs, keys, outside services and devices can stop working with only a hidden log line. | Cannot tell | S3 (smaller) | to fix | Shared | C-24 |
| 259 | Sends are marked done when they are handed over, not when they really succeed, so failures are never retried and screens say 'sent' too early. | Cannot tell | S3 (smaller) | to fix | Shared | D-43 |
| 260 | How many AI credits a task costs and when they come back is decided by the app or web caller, not by the server's ledger. | Cannot tell | S3 (smaller) | to fix | Shared | A-41 |
| 261 | AI spend is counted in some places and not others, so the monthly cost is wrong. | Cannot tell | S3 (smaller) | to fix | Shared | D-60 |
| 262 | HQ writes the Log line before the change is checked and saved. | Cannot tell | S3 (smaller) | to fix | Shared | C-75 |

### Website and store listing

**Website and store listing** (10)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 263 | Play listing draft still promises a ticking workout notification | Every workout (ticking) | your find, broken today | to fix | Shared | F331 |
| 264 | Hiding names and numbers before sending to the AI is done separately in each call. | Weekly (import) | S2 (serious) | in progress R-861 (in progress) | Shared | A-21 |
| 265 | Website, store listing and join-page claims about product behaviour are written by hand and not re-checked when a feature changes or is retired. | Weekly (backup) | S2 (serious) | to fix | Shared | A-12 |
| 266 | A free plan still offers online pay of zero rupees. | Weekly (offers) | S3 (smaller) | to fix | Shared | D-82 |
| 267 | The owner site offers in-person setup with no area limit. | Weekly (offers) | S3 (smaller) | to fix | Shared | C-78 |
| 268 | The gym QR opens the join web page, not the app or Google Play | Setup (QR) | your find, broken today | to fix | Shared | F449 |
| 269 | The gym's QR and WhatsApp link open Google Play straight away on Android (no gym web page in between); the gym code... | Setup (QR) | a change card already open | in progress R-1013 (in progress) | Shared | R-1013 |
| 270 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | Cannot tell | S2 (serious) | in progress R-1227 (in progress) | Check | A-16 |
| 271 | AI credit rules are typed by hand into the website, help, HQ and credits sheet instead of read from one price table. | Cannot tell | S2 (serious) | in progress R-1227 (in progress) | Shared | A-14 |
| 272 | Raw request text is logged on parse errors, so personal data can land in the server log. (small) | Cannot tell | S4 (smallest) | in progress R-1230 (in progress) | Shared | D-92 |

## 2. Rare problems (an odd setting or moment) (56)

### Phone app

**Active workout** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 273 | Exercise search at the largest text: only half the first result shows with the keyboard open (small) | Rare (largest text) | your find, broken today | to fix | Redo | F336 |
| 274 | Largest text: the "We added the exercises from your last empty workout" note pushes the reps box and tick below the bottom bar (small) | Rare (Largest text) | your find, broken today | to fix | Check | F337 |
| 283 | Approved exercise card layout for 0.85 (R-1020 card board O4/O5/O7): calmer top bar, card header, one-line totals... | Rare (clock) | a change card already open | in progress R-1047 (in progress) | Check | R-1047 |
| 286 | Number boxes set their own limits, so some silently drop a too-big number and others accept impossible values. | Rare (too-big) | S3 (smaller) | in progress R-1133 (in progress) | Shared | C-50 |

**Sign-in and joining** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 275 | The word "Checking" on the phone number step should be "Verifying" (phone app and web) (small) | Rare (Hinglish) | your find, broken today | in progress R-1081 (in progress) | Check | F405 |
| 279 | WhatsApp verify screens: two WhatsApp buttons at once, a faint waiting dot, repeated lines, no word when the check... | Rare (slow) | a change card already open | to fix | Shared | R-876 |
| 281 | Sign in first on Android: the first screen is 'Sign in to join <gym>' (or 'Get stronger every week') with Continue... | Rare (offline) | a change card already open | in progress R-1011 (in progress) | Check | R-1011 |
| 282 | Join your gym in one step on Android (signed in): the Quiet list join screen with 'Join and verify with WhatsApp'... | Rare (offline) | a change card already open | in progress R-1023 (in progress) | Shared | R-1023 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 276 | Coach screen at large text: the question box and two buttons are cut off (small) | Rare (large text) | your find, broken today | to fix | Check | F333 |
| 277 | The coach mic works only while held, which a screen reader cannot do. (small) | Rare (screen reader) | S4 (smallest) | to fix | Check | C-99 |

**Across the app** (12)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 278 | Browser and phone stores have no size budget or early warning, so a full device silently drops data. | Rare (size budget) | S2 (serious) | waits for you R-947 (waits for your answer) | Shared | D-14 |
| 280 | At the largest text, page titles and tabs never split a word in the middle ("Exerci / ses", "Summar / y"): the word... | Rare (largest text) | a change card already open | in progress R-985 (in progress) | Check | R-985 |
| 284 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | Rare (presses them twice) | S3 (smaller) | to fix | Check | B-27 |
| 285 | Error, refusal and hint words live as strings no test reads, so the exact words members and staff see are never checked. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-14 |
| 287 | Screens pick their error words from one catch-all guess instead of the real kind of failure. | Rare (full store) | S3 (smaller) | to fix | Shared | D-30 |
| 288 | Outside calls are made with no time limit, so a stalled line leaves screens waiting for ever. | Rare (time limit) | S3 (smaller) | to fix | Shared | D-64 |
| 289 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | Rare (no year) | S3 (smaller) | to fix | Check | A-36 |
| 290 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | Rare (read out) | S3 (smaller) | to fix | Check | C-31 |
| 295 | Phone, watch, older phones and the server talk without telling each other their versions. | Rare (older phones) | S3 (smaller) | in progress R-1132 (in progress) | Check | C-46 |
| 296 | Deletes and repairs that touch several tables run as separate steps, so a close mid-way leaves data half gone. | Rare (mid-way) | S3 (smaller) | in progress R-1132 (in progress) | Shared | C-67 |
| 297 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | Rare (big font) | S3 (smaller) | to fix | Check | D-48 |
| 300 | One-time repairs and import markers depend on reads that can fail and leave no trace, so repairs rerun, fail silently or delay start-up. (small) | Rare (fail) | S4 (smallest) | in progress R-1132 (in progress) | Shared | D-87 |

**Profile, history and progress** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 291 | Charts, calendars, picked swatches, best sets and chat senders carry meaning only by colour, bar height, hover or touch, with no words or shape. | Rare (by colour) | S3 (smaller) | to fix | Shared | C-38 |
| 298 | Save my history writes typed names into spreadsheet cells as-is, so a name starting with = runs as a formula. (small) | Rare (formula) | S4 (smallest) | to fix | Shared | A-72 |
| 299 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. (small) | Rare (screen readers) | S4 (smallest) | to fix | Check | C-95 |

**Notifications and pop-ups** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 292 | Each alert sets its own sound, vibration, channel importance and watch buzz. | Rare (OEM) | S3 (smaller) | to fix | Check | C-27 |
| 293 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | Rare (screen reader) | S3 (smaller) | to fix | Check | C-58 |

**Settings, backup and erase** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 294 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | Rare (Do Not Disturb) | S3 (smaller) | to fix | Check | D-51 |

### Watch app

**Watch workout** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 301 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Rare (bigger text) | S3 (smaller) | to fix | Redo | C-47 |
| 302 | The watch keeps the last heart rate when the sensor says off-wrist. | Rare (off-wrist) | S3 (smaller) | to fix | Redo | C-80 |
| 303 | Start-up recovery ignores a rest that ended seconds before. (small) | Rare (seconds before) | S4 (smallest) | to fix | Redo | C-100 |

### Admin app and HQ

**Admin: money and dues** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 304 | Whether a payment link or fee ask is open, paid online, expired, cancelled or failed is not one record every screen reads. | Rare (failed) | S2 (serious) | to fix | Shared | A-09 |
| 305 | Cash taken on a desk without internet that the server later refuses (or never receives) has no proper state. | Rare (without internet) | S2 (serious) | to fix | Shared | A-18 |
| 312 | An offline or not-yet-confirmed receipt is handled differently on each payment screen, so one shows no receipt number and another lets it be sent. | Rare (offline) | S3 (smaller) | to fix | Shared | C-72 |

**HQ dashboard** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 306 | R-630 slice C (next release): desk 'No offers' mark, Add-member under-18 rule, gym terms version 2026-11-14, HQ... | Rare (under-18) | a change card already open | to fix | Shared | R-864 |
| 321 | Sheets, panels and page changes do not move or hold keyboard focus, because each opens and closes itself without a shared focus-trap helper. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-41 |
| 322 | Colour tokens are picked without a contrast check, so some words and badges are too faint in light or dark look. | Rare (contrast) | S3 (smaller) | to fix | Shared | C-48 |

**Admin app** (12)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 307 | Panel server part of F396: the app-link files are served as data, so a gym link can open the installed app | Rare (stalled) | a change card already open | in progress R-1085 (in progress) | Shared | R-1085 |
| 308 | Sideways-scrolling rows hide items off the edge with no scroll bar, arrow or wrap. | Rare (Sideways) | S3 (smaller) | to fix | Shared | C-65 |
| 309 | Saves have no request id, version check or single-step write, so double taps, dropped connections and two desks at once save twice or undo each other. | Rare (double taps) | S3 (smaller) | to fix | Shared | A-34 |
| 311 | Form checks and refusal words on phone, panel and web forms are scattered per screen, so tests type only good values. | Rare (refusal) | S3 (smaller) | to fix | Shared | B-10 |
| 314 | Pages ship as one big download with blocking fonts and late pictures, and nothing checks page speed on a phone. | Rare (fonts) | S3 (smaller) | to fix | Shared | D-45 |
| 315 | Hinglish covers only the screens whose words were wrapped in the language lookup, and nothing fails when a new line is left unwrapped or a... | Rare (Hinglish) | S3 (smaller) | to fix | Shared | C-19 |
| 316 | Dates and times use whatever clock is to hand (device clock, UTC, a 05:30 reset), because there is no shared India-day and server-time helper. | Rare (clock) | S3 (smaller) | to fix | Shared | C-42 |
| 317 | Date maths assumes an easy calendar: month-end starts lose days, festival lists end silently, and kept answers use the save day. | Rare (month-end) | S3 (smaller) | to fix | Shared | A-57 |
| 318 | Each input box parses numbers, phones and text itself, so Hindi digits, 'Rs.', decimal points, +91 and spaces are handled differently or wrongly. | Rare (Hindi digits) | S3 (smaller) | to fix | Shared | D-34 |
| 319 | Icon buttons, card buttons, boxes and rows get no spoken name, or one that differs from what is shown. | Rare (spoken name) | S3 (smaller) | to fix | Shared | C-20 |
| 320 | Custom boxes and buttons wipe or recolour the keyboard focus ring instead of using one shared focus style. | Rare (keyboard focus) | S3 (smaller) | to fix | Shared | C-45 |
| 324 | The India-day and date rules are written out by hand in many places, some on the device or world clock. (small) | Rare (clock) | S4 (smallest) | to fix | Shared | D-83 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 310 | The desk's offline queue does not handle final refusals, cancels with no answer, or weak lines, and buttons are not greyed offline. | Rare (offline) | S3 (smaller) | to fix | Shared | D-56 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 313 | There is no rule that every gym-scoped call gets a test proving another gym or member is refused, and the read-everything test checks empty tables. | Rare (refused) | S3 (smaller) | to fix | Shared | A-30 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 323 | A spoken request that fails still uses up speaking time. (small) | Rare (fails) | S4 (smallest) | to fix | Shared | D-89 |

### Server

**Server** (4)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 325 | Automatic jobs, senders and outside services have no heartbeat the outage alarm checks, and some health checks answer 'fine' when they cannot read. | Rare (cannot read) | S2 (serious) | to fix | Shared | D-06 |
| 326 | Server functions' refusals and edge cases are never listed, so database tests cover only the accepted case. | Rare (refusals) | S3 (smaller) | to fix | Shared | B-17 |
| 327 | The app's update check and update notes read GitHub, not the store the member installed from. | Rare (stalled) | S3 (smaller) | to fix | Shared | D-76 |
| 328 | The alerts key request to HQ has no time limit, so a slow HQ hangs it. (small) | Rare (time limit) | S4 (smallest) | to fix | Shared | B-42 |

## 3. Behind the scenes (no member sees it directly) (56)

### Phone app

**Across the app** (18)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 329 | Tests catch what you would find, and wrong tests stop costing hours | Behind the scenes (Tests) | your find, broken today | in progress R-1066 (in progress), R-1067 (live), R-1068 (in progress), R-1069 (built, waits for the release), R-1070 (in progress), R-1073 (live), R-1074 (live), R-1075 (in progress), R-1076 (live), R-1077 (in progress), R-1089 (in progress), R-1090 (in progress), R-1091 (in progress) | Check | F406 |
| 330 | Some tests pass while the feature is broken. | Behind the scenes (tests) | S2 (serious) | to fix | Redo | B-04 |
| 331 | Test gyms only: a 'Remove test member' button on a member's page removes that person completely from the gym, so the... | Behind the scenes (Test) | a change card already open | in progress R-915 (in progress) | Shared | R-915 |
| 332 | MettleUp Preview test app for the owner's test phones | Behind the scenes (test) | a change card already open | in progress R-1071 (in progress) | Redo | R-1071 |
| 334 | A new or changed test proves itself in a try-out before any shared run (12a) | Behind the scenes (test) | a change card already open | in progress R-1099 (in progress) | Shared | R-1099 |
| 335 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | Behind the scenes (before release) | S3 (smaller) | to fix | Redo | A-44 |
| 337 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | Behind the scenes (Tests) | S3 (smaller) | to fix | Check | B-16 |
| 339 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | Behind the scenes (register of) | S3 (smaller) | to fix | Check | A-31 |
| 344 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | Behind the scenes (launch checklist) | S3 (smaller) | to fix | Check | A-39 |
| 345 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Check | B-11 |
| 348 | Pages read their data once and no test changes the data while they are open, so stale numbers after an add, delete or payment go unnoticed. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-20 |
| 349 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | Behind the scenes (test) | S3 (smaller) | to fix | Check | D-28 |
| 350 | There is no dead-code check, so unused and switched-off code, some kept alive only by its own tests, piles up. | Behind the scenes (dead-code) | S3 (smaller) | to fix | Shared | D-27 |
| 352 | Small rules and helpers are copied by hand into several files and have drifted apart. | Behind the scenes (copied by hand into several files) | S3 (smaller) | to fix | Check | D-36 |
| 353 | The list of live features and the 'not live' notes are kept by hand. | Behind the scenes (live features) | S3 (smaller) | to fix | Shared | C-29 |
| 354 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | Behind the scenes (tested) | S3 (smaller) | to fix | Check | B-09 |
| 355 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Check | D-47 |
| 356 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. (small) | Behind the scenes (Tests) | S4 (smallest) | to fix | Check | D-84 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 333 | Start as a new member on the test gym | Behind the scenes (test) | a change card already open | in progress R-1072 (in progress) | Shared | R-1072 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 336 | Gym-scoped data on the phone (logo, look, kept plan, hours, sync, what is sent) has no single owner, and no test moves a member from gym A to gym B. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-33 |
| 347 | Things decided or called worth building (teen accounts, QR location check, class booking) sit in the backlog with no owner, date or parked decision. | Behind the scenes (backlog) | S3 (smaller) | to fix | Shared | A-55 |

**Notifications and pop-ups** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 338 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | Behind the scenes (test) | S3 (smaller) | to fix | Redo | B-23 |
| 341 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | Behind the scenes (Crash reporting) | S3 (smaller) | to fix | Redo | D-67 |

**Settings, backup and erase** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 340 | Settings are read once at start and no test flips them on and off (or while a screen is open) and checks the effect. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-28 |
| 346 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | Behind the scenes (Nothing checks) | S3 (smaller) | to fix | Check | A-38 |
| 351 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | Behind the scenes (Backlog) | S3 (smaller) | to fix | Check | A-27 |

**Plus and the coach** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 342 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | Behind the scenes (test) | S3 (smaller) | to fix | Check | B-25 |
| 343 | MettleUp Plus is built but its launch rules were never decided and written down. | Behind the scenes (never decided) | S3 (smaller) | to fix | Check | A-40 |

### Watch app

**Watch and phone link** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 357 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Behind the scenes (tests) | S3 (smaller) | to fix | Redo | B-22 |

### Admin app and HQ

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 358 | The admin panel and HQ have logic tests but no rule that every page, sheet, card and button is opened and pressed in a browser test. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-01 |

**Admin: desk and check-in** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 359 | Screen and server tests sign in as the owner only; there is no shared way to replay them as front desk, trainer, staff, demo or a member who left. | Behind the scenes (tests) | S2 (serious) | to fix | Shared | B-02 |

**Admin app** (6)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 360 | The sales demo's pretend server is never exercised by pressing buttons, so its acted-out actions, refusals, badges and reset are unchecked. | Behind the scenes (sales demo) | S3 (smaller) | to fix | Shared | B-34 |
| 361 | Nothing simulates the app being closed, restarted, updated, reloaded or restored part-way, so recovery paths are never run. | Behind the scenes (Nothing simulates) | S3 (smaller) | to fix | Shared | B-19 |
| 363 | Rules trim, cut or leave out what a person typed or chose without saying so, and tests lock that silence in. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-35 |
| 364 | The written journeys and the tests are kept separately and nothing ties a test's expectation to an agreed rule. | Behind the scenes (written journeys) | S3 (smaller) | to fix | Shared | B-12 |
| 366 | No product usage events are recorded anywhere central. | Behind the scenes (usage events) | S3 (smaller) | to fix | Shared | D-35 |
| 367 | Help articles quote buttons and questions by hand and nothing checks them against the screens. | Behind the scenes (nothing checks) | S3 (smaller) | to fix | Shared | A-52 |

**Admin: members and gym** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 362 | Test gyms have one branch, so anything that changes with two or more branches (tiles, imports, timings, PINs, visitors) is never tried. | Behind the scenes (Test) | S3 (smaller) | to fix | Shared | B-24 |

**Admin: assistant and AI** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 365 | Panel tests use a fake server that always answers, so failed saves, no internet, empty lists, loading and not-online states are never seen. | Behind the scenes (tests) | S3 (smaller) | to fix | Shared | B-13 |

### Server

**Server** (17)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 368 | Tests run at one fixed moment, so expiry windows, day limits, midnight in India, keep times and 'after N days' rules are never exercised. | Behind the scenes (Tests) | S2 (serious) | to fix | Shared | B-05 |
| 369 | Server change files say by hand whether they are live, and nobody updates them after they are applied. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | A-56 |
| 370 | Database change files are not safe to run again and the live state is not checked against them, so re-running an old step undoes later ones. | Behind the scenes (change files) | S3 (smaller) | to fix | Shared | C-52 |
| 371 | Cloud run setup is copied by hand into each run, so fixes and versions drift. | Behind the scenes (Cloud run) | S3 (smaller) | to fix | Shared | D-72 |
| 372 | Alerts, bell lines, pop-ups and phone notifications are built in many places with no shared test of who gets them, what they say, where they open... | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-15 |
| 373 | Server functions and HQ routes are added without a rule that each has a database or route test. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-18 |
| 374 | Nightly clean-ups, scheduled runs and automatic starts are tested, if at all, on one row and only when every step works. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-31 |
| 375 | The public gym-server addresses and relay pass-through are tested only for their main page, not headers, unknown addresses or upgrades. | Behind the scenes (tested) | S3 (smaller) | to fix | Shared | B-32 |
| 376 | Tests start from an empty database and a single fresh path, never from last version's data, re-runs, passing time or every payment company. | Behind the scenes (Tests) | S3 (smaller) | to fix | Shared | A-53 |
| 377 | Cloud build runs pull outside code by moving versions, paste typed inputs into commands, have unlimited access passes and print account details to... | Behind the scenes (Cloud build) | S3 (smaller) | in progress R-1228 (in progress) | Shared | A-51 |
| 378 | The release and CI workflows' safety stops are written as workflow text with no self-test run on every push. | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | B-21 |
| 379 | CI checks can show green while testing nothing (skipped, warn-only, re-run, never triggered). | Behind the scenes (CI) | S3 (smaller) | to fix | Shared | D-49 |
| 380 | The release checks prove only one path (last release, stock emulator, GitHub copy, phone without watch, one deploy order). | Behind the scenes (release checks) | S3 (smaller) | to fix | Shared | C-34 |
| 381 | Daily and hourly caps (questions, orders, messages, codes, crash reports, help) are each counted their own way and no test fills a cap to its edge. | Behind the scenes (test) | S3 (smaller) | to fix | Shared | B-26 |
| 382 | Privileged actions write log rows but tests never read them back, and one action writes none. | Behind the scenes (log rows) | S3 (smaller) | to fix | Shared | B-29 |
| 383 | The feature map and set-up notes are hand-kept, not read from live state, so they say things are off or waiting that are live. | Behind the scenes (feature map) | S3 (smaller) | to fix | Shared | D-33 |
| 384 | The service rests on one person's accounts, domains and single-copy keys with no written way back, so losing one account or key breaks the service. | Behind the scenes (one person's accounts) | S3 (smaller) | to fix | Shared | C-18 |

## 4. Your features and ideas (not problems) (17)

### Phone app

**Routines and plans** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 385 | Guided tours for new users | Weekly (routine) | feature | to fix | Shared | F260, O-19 |

**Notifications and pop-ups** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 386 | Automatic payment reminders | Weekly (payment) | feature | to fix | Redo | F271, O-26 |

**Profile, history and progress** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 387 | Member photo required, face check only warns | Weekly (photo) | feature | to fix | Check | F272, O-38 |
| 393 | Member profile shows if the member uses the app | Rare (stalled) | feature | to fix | Check | F268, O-23 |

**Gym tab and shop** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 388 | Start with Google only and hide the Gym tab for people without a gym | Weekly (Gym tab) | idea | to fix | Check | F263, O-37 |
| 392 | A person who is a member of more than one gym | Rare (more than one gym) | feature | to fix | Shared | F264, O-18 |

**Sign-in and joining** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 389 | One QR code on the door for check-in and install | Setup (QR) | feature | to fix | Redo | F273, O-39 |

**Across the app** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 390 | Shared links carry only the app link | Cannot tell | feature | to fix | Shared | F275, O-28 |
| 391 | Link with calorie apps like Lose It | Cannot tell | idea | to fix | Shared | F278, O-33 |

### Admin app and HQ

**Admin: members and gym** (3)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 394 | Pause (vacation mode) controlled by the gym owner | Weekly (offers) | feature | to fix | Shared | F265, O-20 |
| 395 | Member search in the admin panel | Weekly (search) | feature | to fix | Shared | F266, O-21 |
| 396 | The gym sees a member's workouts only with their OK | Weekly (history) | feature | to fix | Shared | F269, O-24 |

**Admin app** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 397 | Admin panel refreshes every three seconds | Weekly (refreshes) | feature | to fix | Shared | F270, O-25 |

**HQ dashboard** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 398 | HQ is told of feedback and enquiries, with automatic replies | Cannot tell | feature | to fix | Shared | F274, O-27 |

### Server

**Server** (1)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 399 | Research TLA+ for finding logic bugs | Weekly (search) | idea | to fix | Shared | F279, O-35 |

### Website and store listing

**Website and store listing** (2)

| # | What | How often | Hurts | State | iPhone | Sources |
|---|---|---|---|---|---|---|
| 400 | A watch picture on the Play listing | Cannot tell | feature | to fix | Shared | F276, O-29 |
| 401 | A 20 to 30 second promo video | Cannot tell | feature | to fix | Shared | F277, O-30 |

## Closed (145)

- A-01: closed by card R-631 (live: tooling on main)
- A-02: waiting for release; closed by card R-653 (no commit names the card, so it cannot be proven live)
- A-05: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- A-06: waiting for release; closed by card R-633 (no commit names the card, so it cannot be proven live)
- A-07: closed by card R-631 (live: tooling on main)
- A-08: waiting for release; closed by card R-944 (no commit names the card, so it cannot be proven live)
- A-17: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- A-20: waiting for release; closed by card R-630 (no commit names the card, so it cannot be proven live)
- A-26: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- A-35: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- A-37: waiting for release; closed by card R-795 (no commit names the card, so it cannot be proven live)
- A-47: waiting for release; closed by card R-633 (no commit names the card, so it cannot be proven live)
- A-62: waiting for release; closed by card R-765 (no commit names the card, so it cannot be proven live)
- A-63: waiting for release; closed by card R-1000 (no commit names the card, so it cannot be proven live)
- A-64: waiting for release; closed by card R-725 (no commit names the card, so it cannot be proven live)
- B-03: closed by card R-631 (live: tooling on main)
- B-06: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- B-07: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- B-40: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- B-41: waiting for release; closed by card R-703 (no commit names the card, so it cannot be proven live)
- C-01: waiting for release; closed by card R-653 (no commit names the card, so it cannot be proven live)
- C-02: waiting for release; closed by card R-634 (no commit names the card, so it cannot be proven live)
- C-04: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- C-07: closed by card R-631 (live: tooling on main)
- C-09: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- C-25: waiting for release; closed by card R-634 (no commit names the card, so it cannot be proven live)
- C-28: waiting for release; closed by card R-634 (no commit names the card, so it cannot be proven live)
- C-54: waiting for release; closed by card R-728 (no commit names the card, so it cannot be proven live)
- C-63: waiting for release; closed by card R-702 (no commit names the card, so it cannot be proven live), R-708 (no commit names the card, so it cannot be proven live)
- C-64: waiting for release; closed by card R-731 (no commit names the card, so it cannot be proven live)
- C-74: closed by card R-631 (live: tooling on main)
- C-81: waiting for release; closed by card R-769 (no commit names the card, so it cannot be proven live)
- C-83: waiting for release; closed by card R-700 (no commit names the card, so it cannot be proven live)
- C-84: waiting for release; closed by card R-846 (no commit names the card, so it cannot be proven live)
- C-85: waiting for release; closed by card R-845 (no commit names the card, so it cannot be proven live)
- C-86: waiting for release; closed by card R-701 (no commit names the card, so it cannot be proven live)
- C-89: waiting for release; closed by card R-1001 (no commit names the card, so it cannot be proven live)
- D-01: closed by card R-667 (live: tooling on main)
- D-02: waiting for release; closed by card R-630 (no commit names the card, so it cannot be proven live)
- D-03: waiting for release; closed by card R-634 (no commit names the card, so it cannot be proven live)
- D-04: waiting for release; closed by card R-634 (no commit names the card, so it cannot be proven live)
- D-05: waiting for release; closed by card R-792 (no commit names the card, so it cannot be proven live)
- D-08: waiting for release; closed by card R-634 (no commit names the card, so it cannot be proven live)
- D-09: waiting for release; closed by card R-946 (no commit names the card, so it cannot be proven live)
- D-19: waiting for release; closed by card R-844 (no commit names the card, so it cannot be proven live)
- D-20: waiting for release; closed by card R-945 (no commit names the card, so it cannot be proven live)
- D-24: waiting for release; closed by card R-763 (no commit names the card, so it cannot be proven live)
- D-46: waiting for release; closed by card R-764 (no commit names the card, so it cannot be proven live)
- D-65: waiting for release; closed by card R-630 (no commit names the card, so it cannot be proven live)
- D-66: closed by card R-775 (live: tooling on main)
- D-70: waiting for release; closed by card R-632 (no commit names the card, so it cannot be proven live)
- D-77: waiting for release; closed by card R-728 (no commit names the card, so it cannot be proven live)
- D-79: waiting for release; closed by card R-728 (no commit names the card, so it cannot be proven live)
- D-80: waiting for release; closed by card R-728 (no commit names the card, so it cannot be proven live)
- F350: waiting for release; closed by card R-951 (no commit names the card, so it cannot be proven live), R-961 (no commit names the card, so it cannot be proven live)
- O-01: waiting for release; closed by card R-689 (no commit names the card, so it cannot be proven live)
- O-02: waiting for release; closed by card R-674 (no commit names the card, so it cannot be proven live), R-689 (no commit names the card, so it cannot be proven live)
- O-05: waiting for release; closed by card R-636 (no commit names the card, so it cannot be proven live)
- O-06: waiting for release; closed by card R-750 (no commit names the card, so it cannot be proven live)
- O-07: waiting for release; his list says: Built; its row is redesigned in O-36
- O-08: waiting for release; closed by card R-707 (no commit names the card, so it cannot be proven live)
- O-09: waiting for release; closed by card R-707 (no commit names the card, so it cannot be proven live)
- O-10: waiting for release; closed by card R-707 (no commit names the card, so it cannot be proven live)
- O-11: waiting for release; closed by card R-791 (no commit names the card, so it cannot be proven live)
- O-12: waiting for release; closed by card R-707 (no commit names the card, so it cannot be proven live)
- O-13: his list says: Done (phone sign-in, 0.80.0, in Google review)
- O-22: waiting for release; closed by card R-692 (no commit names the card, so it cannot be proven live)
- O-34: his list says: Not MettleUp
- O-36: waiting for release; closed by card R-637 (no commit names the card, so it cannot be proven live)
- O-40: waiting for release; closed by card R-636 (no commit names the card, so it cannot be proven live)
- R-635: waiting for release; card R-635 (no commit names the card, so it cannot be proven live): Today's news stays gone after a very fast Money and back; admin tests close phones earlier tests left open
- R-638: waiting for release; card R-638 (no commit names the card, so it cannot be proven live): Add drop set from the exercise card menu; no rest before a drop set (owner 28 Nov)
- R-648: waiting for release; card R-648 (no commit names the card, so it cannot be proven live): A proven phone number alone finds and links a member (no first-name match)
- R-649: waiting for release; card R-649 (no commit names the card, so it cannot be proven live): One app member = one remembered person on the gym's list (shared family numbers)
- R-657: waiting for release; card R-657 (no commit names the card, so it cannot be proven live): A new member does not get a pile of old gym messages: only fresh news from before joining shows, with no red dot and...
- R-658: waiting for release; card R-658 (no commit names the card, so it cannot be proven live): Back from WhatsApp, the check screen says "Checking..." at once and the big Open WhatsApp button goes away; only...
- R-660: waiting for release; card R-660 (no commit names the card, so it cannot be proven live): Active workout target numbers a coach would give: realistic reps after a weight step, the routine's rep range, the...
- R-669: waiting for release; card R-669 (no commit names the card, so it cannot be proven live): Member app My orders shows both facts on every shop order: where it is (Ordered, Ready, Collected, Cancelled) and...
- R-670: waiting for release; card R-670 (no commit names the card, so it cannot be proven live): Today's member news (a payment, a new member) leaves Today after the owner opens another page and comes straight...
- R-673: waiting for release; card R-673 (no commit names the card, so it cannot be proven live): Workout screen target box follow-ups from the R-660 picture review (approval item 7: b, f, g, a, h, c) plus item 6...
- R-680: waiting for release; card R-680 (no commit names the card, so it cannot be proven live): Erase never shows the app's own trouble; two plain choices (Start over on this phone / Delete my account); a sign-in...
- R-687: waiting for release; card R-687 (no commit names the card, so it cannot be proven live): Admin app bell: every History card opens something you can see (F232, fix queue item 4)
- R-688: waiting for release; card R-688 (no commit names the card, so it cannot be proven live): F225: the workout screen shows a running total (kg lifted and sets) from the first set, so an empty workout or a new...
- R-690: waiting for release; card R-690 (no commit names the card, so it cannot be proven live): Active workout: the KG and REPS boxes keep their size after the phone turns or comes back from a sideways app
- R-691: waiting for release; card R-691 (no commit names the card, so it cannot be proven live): When the app cannot read or save, it first tries again quietly; a member sees a calm message only if that fails too...
- R-693: waiting for release; card R-693 (no commit names the card, so it cannot be proven live): Admin app Dues list on a phone: the age reads 'due for 70 days', not a bare '70 days'
- R-698: waiting for release; card R-698 (no commit names the card, so it cannot be proven live): The next set's suggestion always beats last time, or says why it holds (F227: a body-weight squat far past its rep...
- R-699: waiting for release; card R-699 (no commit names the card, so it cannot be proven live): Workout complete screen: the link reads 'See each exercise', not 'See each exercise (4)' after a sheet that said '3...
- R-704: waiting for release; card R-704 (no commit names the card, so it cannot be proven live): Erase and start over, later fixes: a short 'Everything erased.' bar, one red button, clearer welcome and Light or...
- R-705: waiting for release; card R-705 (no commit names the card, so it cannot be proven live): Workout screen: the running total wraps instead of ending in '...', the 'WORKOUT DURATION' caption steps aside once...
- R-709: waiting for release; card R-709 (no commit names the card, so it cannot be proven live): Every number box keeps each key a member types slowly: weight and reps in a live workout, a machine's speed, incline...
- R-715: waiting for release; card R-715 (no commit names the card, so it cannot be proven live): iPhone first store build: no Google sign-in or Plus buying on iPhone, a rest-over sound and buzz, no edge swipe out...
- R-716: waiting for release; card R-716 (no commit names the card, so it cannot be proven live): iPhone Apple basics for the first store build: privacy manifest, encryption answer, minimum iOS 18.0, true...
- R-720: waiting for release; card R-720 (no commit names the card, so it cannot be proven live): iPhone: the rest-over sound and buzz also come when the app is in the background, closed by the system or the phone...
- R-721: waiting for release; card R-721 (no commit names the card, so it cannot be proven live): MettleUp Plus for gym members only (no buying, no prices), a 4-routine limit on Basic, a "Connect your gym...
- R-722: waiting for release; card R-722 (no commit names the card, so it cannot be proven live): Release notes: up to 5 picked lines plus an optional 6th line "Stability improvements." from a flag; every place...
- R-723: waiting for release; card R-723 (no commit names the card, so it cannot be proven live): The watch says what is new after it updates: a one-time 'New on your watch' card (up to 2 lines, one tap closes it)...
- R-724: waiting for release; card R-724 (no commit names the card, so it cannot be proven live): Watch lock cloud test (test only, no app change): a phone on Basic starts a workout and the watch keeps it; the...
- R-726: waiting for release; card R-726 (no commit names the card, so it cannot be proven live): Finish screen: one clear line after a clearly lighter workout (short sleep or too little protein, look after both)...
- R-727: waiting for release; card R-727 (no commit names the card, so it cannot be proven live): F285: an exercise new to a routine starts with last time's numbers from any workout (PREVIOUS, the row hints, last...
- R-729: waiting for release; card R-729 (no commit names the card, so it cannot be proven live): F293: a routine file a member opens asks before it passes Basic's 7 exercises of their own (adds what fits and names...
- R-732: waiting for release; card R-732 (no commit names the card, so it cannot be proven live): Active workout: the Target box above the sets says only what the set rows cannot (a first time, an easy week, try a...
- R-781: waiting for release; card R-781 (no commit names the card, so it cannot be proven live): One gate QR: a member already in the gym who scans the join QR gets 'Check in now' (one tap checks them in)
- R-782: waiting for release; card R-782 (no commit names the card, so it cannot be proven live): Gate QR to unlocked app: poster benefits, Play keeps the gym code, ask name and phone once, connect-gym screen...
- R-783: waiting for release; card R-783 (no commit names the card, so it cannot be proven live): Gym settings, What-my-gym-sees and report cards look solid white on Android (no darker box inside)
- R-784: waiting for release; card R-784 (no commit names the card, so it cannot be proven live): Shop bag: "Place order" never spins for good and one tap makes one order; a failed order says so and the button...
- R-787: waiting for release; card R-787 (no commit names the card, so it cannot be proven live): After-workout card: one fixed line that never changes from workout to workout (F304), locked by a test
- R-788: waiting for release; card R-788 (no commit names the card, so it cannot be proven live): Exercise search understands body areas: 'back' finds Lat Pulldown, 'legs' finds squats, 'core' finds planks (English...
- R-858: waiting for release; card R-858 (no commit names the card, so it cannot be proven live): The workout share picture never shows a number that gives away the member's body weight (the '+N kg more than...
- R-862: waiting for release; card R-862 (no commit names the card, so it cannot be proven live): Two Apple review fixes for the first iPhone release: gym mates no longer see each other's bio, and both help boxes...
- R-866: waiting for release; card R-866 (no commit names the card, so it cannot be proven live): F302-F307 words (2 Dec list): 'check' becomes 'verify' on every WhatsApp verify screen (phone, panel, join page...
- R-867: waiting for release; card R-867 (no commit names the card, so it cannot be proven live): 0.81.0 What's new: owner's pick of 3 Dec 2026 (4 lines + Stability improvements)
- R-872: waiting for release; card R-872 (no commit names the card, so it cannot be proven live): The round chat button covers words on the Gym tab card
- R-875: waiting for release; card R-875 (no commit names the card, so it cannot be proven live): QA builds only: a test link that shows the REAL next What's new lines on the update screen (proof for R-867)
- R-878: waiting for release; card R-878 (no commit names the card, so it cannot be proven live): A camera that cannot start never crashes the app: the gym QR scanner and the photo screens say so calmly and log why
- R-891: waiting for release; card R-891 (no commit names the card, so it cannot be proven live): Connect your gym: a second button 'Connect with my phone number' that opens Find my gym, for members who cannot scan...
- R-893: waiting for release; card R-893 (no commit names the card, so it cannot be proven live): Sell membership: the desk types the discount with a reason and picks the day the rest is paid; that day drives the...
- R-894: waiting for release; card R-894 (no commit names the card, so it cannot be proven live): Admin panel says '1 member', '1 day', '1 visit' (never '1 members'), and a member's renewal no longer adds a joining...
- R-903: waiting for release; card R-903 (no commit names the card, so it cannot be proven live): The privacy notice (mettleup.fit/privacy, English and Hindi) is true for the iPhone app too
- R-908: waiting for release; card R-908 (no commit names the card, so it cannot be proven live): Terms changed sheet: one title, two boxes with Learn more (owner's minimal board), and Agree closes it for good (it...
- R-910: waiting for release; card R-910 (no commit names the card, so it cannot be proven live): Untrue privacy and deletion lines in the member app made true (owner-approved words), the target box line shortened...
- R-912: waiting for release; card R-912 (no commit names the card, so it cannot be proven live): After a Play install, the app keeps looking for the gym from Google Play past the welcome, and a restored backup...
- R-914: waiting for release; card R-914 (no commit names the card, so it cannot be proven live): Reinstalling the member app: the older of two same-name app entries shows 'Possible duplicate' with Remove older one...
- R-916: waiting for release; card R-916 (no commit names the card, so it cannot be proven live): Members: an app member with no confirmed number can be added to the list (name filled in, the desk types the number)...
- R-917: waiting for release; card R-917 (no commit names the card, so it cannot be proven live): A new member who scans the gym's QR joins that gym first, verifies once with WhatsApp after joining, and is never...
- R-919: waiting for release; card R-919 (no commit names the card, so it cannot be proven live): The workout notification says why it paused, how long you trained, and what to do next ("Workout paused" / "No sets...
- R-921: waiting for release; card R-921 (no commit names the card, so it cannot be proven live): Opening the quick-buttons sheet forgets the last arrow press, so a press from before Done never moves the wrong row...
- R-926: waiting for release; card R-926 (no commit names the card, so it cannot be proven live): The gym's invite poster and WhatsApp invite promise 'See your membership' instead of 'Check in with your phone', a...
- R-934: waiting for release; card R-934 (no commit names the card, so it cannot be proven live): On every page the last button and row scroll fully clear of the phone's bottom bar, with the round Help button on or off
- R-942: waiting for release; card R-942 (no commit names the card, so it cannot be proven live): The backup never stops silently: waiting changes send after a sign-in, the status tells the true reason, the sign-in...
- R-950: waiting for release; card R-950 (no commit names the card, so it cannot be proven live): 'Not on the gym's list' offers Become a member / Renew your plan and Contact the front desk (WhatsApp, else a call)...
- R-954: waiting for release; card R-954 (no commit names the card, so it cannot be proven live): Profile: each month in the workout list gets a clear heading ("December 2026", "3 workouts" under it) instead of a...
- R-957: waiting for release; card R-957 (no commit names the card, so it cannot be proven live): Every per-exercise total says "Total of all sets": the box keeps its heading after the last set; See exercises, the...
- R-966: waiting for release; card R-966 (no commit names the card, so it cannot be proven live): A fresh install opens the normal welcome unless the gym link was tapped just before it; pulling down on the Gym tab...
- R-972: waiting for release; card R-972 (no commit names the card, so it cannot be proven live): R-917 verify with WhatsApp: a failed save on the phone is told (WhatsApp not opened silently); a fast double tap...
- R-974: waiting for release; card R-974 (no commit names the card, so it cannot be proven live): One WhatsApp check per tap on Find my gym, the welcome phone sign-in and Settings phone backup; a refused delete on...
- R-978: waiting for release; card R-978 (no commit names the card, so it cannot be proven live): Gym desk: one member form everywhere, Decline that asks first with a team-only reason, and the UPI ID the money went...
- R-998: waiting for release; card R-998 (no commit names the card, so it cannot be proven live): A returning member on iPhone signs back in to their own workouts with no dead end (F335)
- R-999: waiting for release; card R-999 (no commit names the card, so it cannot be proven live): A gym's page, its AI helper, the join form, the renew list and the owner's assistant show every plan (up to 100) and...
- R-1003: waiting for release; card R-1003 (no commit names the card, so it cannot be proven live): "Fees due today" leaves the bell number once seen, as the admin app already shows it; a guard keeps the server and...
- R-1007: waiting for release; card R-1007 (no commit names the card, so it cannot be proven live): The bell sorts every item into Do now, Today and History, with one-verb buttons and one count everywhere (Design A)
- R-1045: waiting for release; card R-1045 (no commit names the card, so it cannot be proven live): The 0.84 What's new shows the owner's own 4 lines plus Stability improvements
- R-1053: waiting for release; card R-1053 (no commit names the card, so it cannot be proven live): The gym's front-desk QR poster gets a new, more attractive design with real member benefits
- R-1125: waiting for release; card R-1125 (no commit names the card, so it cannot be proven live): The WhatsApp receipt names the plan (F455); the receipt's paper is two cards, payment and membership (F470)
- R-1126: waiting for release; card R-1126 (no commit names the card, so it cannot be proven live): Fake gyms made by the test robots are hidden on HQ and clean themselves up once 7 hours old (F467)

## Not placed (16)

- R-1008 Members pick what their message is about (8 topics), not who reads it; the gym's fixed routing decides the readers, and a complaint about a person never...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1009 One door rule per gym for the check-in poster: let in and tell the desk (default), a few extra days, or send to the desk first; ended plans and late fees alike: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1010 The entry machine follows the same door rule (7-day cap under tell; one-day pass), logic and tests only, gate worker not deployed: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1044 Nightly release tests: the two whole phone runs (default and owner phone, Android 14) and the cross-role journeys start by themselves at 01:37 IST on main...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1050 Release 100x faster, end faulty tests: pre-push guards for old words and fixed dates, automatic fix-me list for flaky tests, no large-text tests, release...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1051 Start-up: a database link that went stale no longer stops the app ('MettleUp could not start'); the app opens a fresh link by itself: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-1056 Each release goes to Play internal testing only by itself; closed, open testing and production go only when he says where: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-882 Both phones, same journeys: a machine check that every member or gym journey that differs on iPhone has the owner's yes by name: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-885 Release gate: a phone-test-only fix finishes a red round with a partial run; phone flows are tried the day they change; version bumps start the gate's runs...: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-900 The iPhone build reaches TestFlight from GitHub: the store build is signed for the App Store without needing a registered iPhone: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-927 A whole phone run can no longer cancel a running one or be started for a test-only fix: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-929 Code reaches main only after its own CI passed on top of current main (land/** branches and a landing robot): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-949 Tracker and fix queue never list a fix as open when its card's code is already in a release: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-956 iPhone test runs stop failing before the app opens: a longer start-up wait for the test robot and one automatic retry when it does not start: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-958 Deploy tooling: a commit that named the wrong card is judged under the right one, and preview links for UAT before a Worker goes live: a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
- R-960 Release approval cards keep every comment he writes and every reply, as one conversation (was: a new comment replaced the old one): a card that matches no source item and changes no app code (touches none, or its files are all scripts and docs): audit or tool work, not a fix
