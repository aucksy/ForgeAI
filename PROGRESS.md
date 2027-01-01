# ForgeAI progress

## Waiting for release (R-266: tag only when the owner says "release")
Cleaned 16 Nov 2026 (R-597): every line whose work is inside tag v0.78.0 (checked with git: each R-number's
commits are ancestors of v0.78.0, none after) moved to "## Done", block "0.73.0 to 0.78.0 RELEASED". Below: only what
is on main after v0.78.0.
R-667 (D-01, 29 Nov 2026): a tag or an upload is NOT shipped. A version moves to "## Done ... RELEASED" only when
docs/release/store-truth.json (the 6-hourly machine read of Google Play, store-truth.yml) shows it live; until then it
stays here, marked "tagged, not live yet". A release run's last step prints what each Play track really holds.
- iPhone set tick that did not take (20 Dec), CLEARED, verdict CLOUD (TF-104 family): in run 50267464113 the simulator's test touch screen was removed mid-tap (backboardd 10:52:43.340 "cancel -- digitizer did disappear", testmanagerd "service canceled"), so the app got a cancelled touch, not a tap; a real finger never does this. Re-run of ios-rest-alert on main 3 times, all parts green on the big iPhone (runs 50589605346, 50589613968, 50589618818). The small iPhone does not run this flow in ios.yml, so it was not tried there.
- R-1208 (F221; openspec/changes/checkin-by-location; Android and iPhone): check-in by location. Not released: it waits for his yes on
  the pictures, and the phone runs are not done yet.
  What's new draft: "If your gym uses check-in by location, each workout you save at the gym also saves your visit, so 'Check in' is gone from the Gym tab. Not logging a workout? Scan the QR poster with your phone's camera."
- iPhone keyboard with no Done bar (20 Dec), CLEARED as a test fault, verdict WRONG_TEST (TF-183, run 50579614474, f438b-routine): the app never draws a Done bar on set number boxes; the "Done" in step-272 sits in the keyboard's own window with no app id (drawn by iOS, shown only sometimes). The red came from tapping "Finish workout" at a spot hidden above the keyboard (step-833: laid out at y 570-626, list cut at about 533, keyboard from 638), so the tap hit empty space. Flow fix already on lab/f438-routines-first (58bdc4ea6). Open for the product chat, not a blocker: on iPhone the set number pad has no Done key, so after a tick the keyboard stays until the member taps a blank spot.

### Next phone release after 0.85.0 (What's new draft; nothing tagged)
- R-1425, R-1431 (openspec/changes/plus-for-life; Android; the iPhone app shows no gift page yet): the page "MettleUp Plus is yours" has an orange
  card with the logo, a small PLUS and the member's name. It has the usual price beside "You pay ₹0", and "See 2 more". On "Your plan",
  "Active" stands beside the plan name. His yes: 31 Dec 2026, 15:07 IST. Not released: it waits for the phone runs of the landing.
  No line in What's new: only a member who gets the gift sees it.
- F671 (Android and iPhone): the tabs of the Gym tab stay under the title while the page moves.
  What's new draft: "In Gym, the tabs now stay at the top while you scroll."
- R-1402 (openspec/changes/gym-feed; Android and iPhone): the Gym tab has Feed, Shop and My gym. With one switch a member shows
  their workouts to members of the same gym who also share, and sees theirs; the ranking is a part of Feed. His yes: 31 Dec 2026,
  15:07 IST. Not released: it waits for the server file 0239 (his yes on the live evening), both report pages live with one test
  report seen by the desk and in HQ, the new papers, and the phone runs. If one of them is missing, `_feed_live()` is `false`
  before the tag and the app goes out with the feed hidden.
  What's new draft, with the button "Open Feed": "Share your workouts in Gym, then Feed, and see what gym mates train. They see your name, photo, profile and workouts."
- R-1432 (F679, F680; openspec/changes/profile-bar-and-total-kg; Android and iPhone): on Profile the pages Charts, Exercises,
  Records, Body and the reports stand in one bar "Your progress", closed at the start of the app; each workout says "Total kg
  lifted", and its page says how the number is made. Not released: it waits for his pictures and for the phone runs.
  What's new draft: "Each workout now says "Total kg lifted". Open a workout to see how it adds up."
  What's new draft, with the button "Open Profile" (/profile): "Your Profile is shorter: tap "Your progress" to open Charts,
  Exercises, Records, Body and Reports."
- 0.88.0 STOPPED (29 Dec 2026, 14:39), nothing went to Google; all of it goes out in 0.89.0. The first tag v0.88.0 stood on a
  commit with a red check (TF-572, TF-577) and is deleted: tag object 9f6e9b3be5862e994619856e18c8194199a22914, commit
  3ff0ff03230dee9f46f7ea0aa0dd6b123c402bc2, no release and no file on it, only the failed build run 52474167050.
- 0.88.0 (29 Dec 2026, 12:35): the release code is e63ed56ac. Whole check 52448584662, u1208d 52447851791 and 52447881204,
  unight 52447910284 and 52447946889, phone conditions 52447838989: all green at the first try. Two tries of release.py
  stopped (12:12 the check of its card commit still ran; 12:33 the pause file went off and on, so two commits had the same
  tree and phone_gate.py read "0 files" as no proof). Only papers came on main after e63ed56ac.
- 0.88.0 (28 Dec 2026, 23:30): the What's new entry is in apps/mobile/src/lib/whatsNew.ts with Claude's pick of 5 lines: check-in
  without a QR scan, another WhatsApp number, the week of the plan, added kg on the leaderboard, the machine step on the watch.
  The owner can change the pick at the release. No version line and no tag before his go. The internal test track replaces
  the Preview app for this version (his order, 28 Dec 2026, 22:56:54).
- R-1157 (openspec/changes/leaderboard-kg-you-lift; Android and iPhone): the leaderboard shows the kg you lift. The panel goes
  live first (news entry `pending-leaderboard-kg`, two help articles). Its words name app version 0.88.0: when the release
  has another number, change it there first. Cloud and phone runs not done yet.
  What's new draft (his pick at release): "On the gym leaderboard, pull-ups and dips now count only the weight you add. Your kg may be lower than before."
  with `go: { label: 'Open the leaderboard', href: '/shop', section: 'board' }`.
- R-1410 (F653, openspec/changes/help-button-no-black-bar; Android and iPhone): no empty bar above the bottom tabs. Pages run
  to the bottom; the round Help button rests over the page and goes away while you scroll down. iPhone pictures are owed before the next TestFlight.
- R-1414 (F657, openspec/changes/plates-count-for-machines; Android and iPhone): plates that are off under Settings, "Plates and
  bars", count for machines and cables too. With no plate under 5 kg the next weight goes 20, 25, 30 kg, never 22.5. A Smith
  machine goes up by one plate on each side. The + and − buttons and the watch use the same step. A pick on "Machine and cable
  steps" wins. Known limit: a light cable goes from 5 to 10 kg; pick 2.5 kg there.
  What's new draft: "Your gym has no small plates? Turn them off in "Plates and bars" and your next weights for machines follow too."
- R-1406 (F649, openspec/changes/make-my-plan; Android and iPhone): a new member gets "We make your workout plan" on the
  Workout tab. Phone runs and his yes to the pictures: not done yet.
  What's new draft: "New here? Tap "Make my plan" on the "Workout" tab, answer a few questions and get your workout plan."
  with `go: { label: 'Open Workout', href: '/workout' }`.
- R-1301, R-1302, R-1303 (openspec/changes/phone-true-words, server-fault-words, small-true-parts; Android and iPhone, the widget on
  Android only): words and small parts that are now true. For the version after 0.89.0, with R-1277 and R-1300. The code is green with
  all five together (ci.yml 52677545878). The phone parts are green (31 Dec 2026, the last ones 52911574695 and 52911629820).
  - "Renew at the desk" shows the price of each plan. Button and page names are the real ones.
  - A fault of our server no longer reads as "no internet". The row "What my gym can see" is there with no answer of the gym too.
  - A shared routine text carries the rep ranges that the member sees. "Open Profile" opens "Your profile". The widget "Gym right now"
    says what its tap does. The screen reader reads results and the days of the monthly report.
  - What's new draft: "When you renew your plan, you now see the price of each plan."
- R-1300 (openspec/changes/phone-small-faults-2; Android and iPhone, the reminders on Android only): four small repairs. For the version
  after 0.89.0, with R-1277. Its phone part u1300 is green (52911574695, 52911629820).
  - The question "Send your report to the gym?" names all that the file holds. After a restore with workout reminders on, the member
    hears when the phone blocks them. The second "Not now" on a suggestion reads "Don't show again". Two "OK" buttons read "Close".
  - What's new draft: "When you bring back a backup on a new phone, the app now tells you if your phone blocks your workout reminders."
- R-1277 (openspec/changes/phone-small-faults-1; audit D-32, A-26, D-68, D-47, C-59, A-65; Android and iPhone, the photo card, the widget
  and the watch row on Android only): six small groups of the audit. For the version after 0.89.0. The phone parts are green (31 Dec 2026).
  - "What my gym can see" always shows in Settings, and each switch that is on shows there, with no leaderboard and with no internet.
  - A member who still has "Include photos in my backup" on gets its card on "Backup and restore". The demo stays out of the history
    file, the gym's report and the text for an AI. The gym widget opens what its words say. A plan's folder takes the trainer's new
    name. A shared routine carries the rep ranges that the member sees. "Build a plan" and "Make my plan" leave out hidden exercises.
  - The help article "What your gym can see" names no app version for this change.
  What's new drafts (his pick at release): "You can now always turn off what you share with your gym, even with no internet." with
  `go: { label: 'What my gym can see', href: '/settings/gym-sees' }`; "When your trainer renames your plan, you see the new name.";
  "The plan builder no longer picks exercises that you have hidden."; and with `androidOnly: true`: "Settings tells you when your watch
  has an older version of MettleUp." and "Did you turn on photos in your phone's backup? You can turn it off again under Backup and
  restore."
- R-1143 part A: the goal of the plan on the Workout tab, and the trainer's new bests follow the phone. What's new: "When
  you follow a ready plan or a plan that you built, Up next shows your week: "This week: 1 of 3 workouts"."
  - With no own goal, Settings says "From your plan: 3 a week", not "Off", and the Weekly goal page says that the number comes from
    the plan.
  - Goes into the admin app's What's new on the day of the app release that has R-1143 part A, not before: "New bests in My
    members now follow the member's app. A new member's bests count from the second workout with an exercise. When a member
    taps "Start records fresh", the bests of that exercise start again too, but the strength score still counts the older
    sets."
- R-1143 part B: one answer about a muscle counts on Up next and on Charts; tips, swaps and Quick workout offer only what
  fits; the machine step counts at the keyboard and on the watch. What's new: "When you put a muscle tip away, Charts stops
  showing it too." and "The plus and minus buttons now use the step that you chose for machines." and, with
  `androidOnly: true` (an iPhone has no watch app): "Your watch now uses the step that you chose for machines."
  Function change to tell the owner: with the switch "Muscle tips" off, Charts does not show "Balance check"; a new
  sentence under the switch says so (task 2.3, 26 Dec).
- R-1143 part C (Android and iPhone): the kg that gym mates see, and the kg a week that the phone sends for the trainer, count
  with the same rule as the leaderboard (R-1157), so it ships with R-1157 or after it, never before. The phone run
  (uat-rel-r862-mate.yaml) is not done yet. What's new: "The kg lifted that your gym mates see now counts both dumbbells, as
  your own app does." No line in the admin app's What's new: no screen there shows this number.
- R-1139: the new privacy notice must be live before the app version with crash reports of the phone part.
- F350: With Same routine, Previous shows your newest numbers when you have not done the exercise in that routine for
  8 weeks. (R-1151, openspec/changes/previous-is-the-newest; Android and iPhone; cloud and phone runs not done yet.)
  What's new draft: "With Same routine, Previous shows your newest numbers when you have not done the exercise in that routine for 8 weeks."
- R-1152 (F327, first part) photo-addresses (openspec/changes/photo-addresses; Android and iPhone, the same code), built on
  build/photo-addresses, not on main yet: progress, workout, exercise and profile photos stay in place when the iPhone
  gives the app a new folder (an app update, or a new iPhone set up from an iCloud Backup). iPhone trial not done yet.
  What's new draft: "Your photos now stay in place after an app update, and on a new iPhone set up from your iCloud Backup."
- R-1278 (openspec/changes/gym-choices-stay; Android and iPhone; for 0.88.0): gym settings after set-up. The switches of the
  join page stay when the set-up ends. Phone run green (52257286184). What's new: in "Small fixes".
- R-1340 (openspec/changes/new-phone-keeps-units-and-gym; Android and iPhone; first in the version after 0.87.0): on a new
  phone the app keeps kg or lb, and the gym that the member is in now. Phone runs not done yet.
  What's new draft: "When you sign in on a new phone, the app keeps your kg or lb."
- R-1341 (openspec/changes/join-lost-answer-says-so; Android and iPhone): when the gym does not answer during the join, the
  card says so and has a "Try again" button. Phone runs not done yet.
  What's new draft: "When your gym does not answer during the join, the app says so and you can try again."
- R-1330 (openspec/changes/library-counting-restored; Android and iPhone; for 0.88.0), joined on build/counting-088, not on main yet:
  the account copy also holds how a member counts and logs library exercises ("as typed" or two dumbbells), so a new phone
  shows the same totals, records and week; a backup file keeps its own.
  What's new draft: "Your totals stay the same when you get your workouts back on a new phone."
- R-1347 (audit D-76; openspec/changes/small-true-repairs; Android): the update page shows the news only when they are about the
  version that Google Play gives. No line in What's new.
- R-1407 (F650, TF-558; openspec/changes/setup-waits-its-turn; Android and iPhone; for 0.89.0, NOT in 0.88.0): a big save of the
  app (setup, import, restore, erase) takes the write place of the database first and waits up to about 3 seconds for it. Before,
  a small save at the same moment broke it with "database is locked", and a new member who had just joined was asked "Kilograms
  or pounds?". A small save stays as it is (it never waits, so it cannot land after an erase). Phone runs not done yet.
  What's new draft: "After you join your gym, the app opens your Workout page and does not ask extra questions."
- R-1342 (TF-213; openspec/changes/small-true-repairs; Android): a new screen opens its own link, never the link of an
  older one. Phone runs not done yet.
  What's new draft, with `androidOnly: true`: "The shortcuts on the app icon always open the right page."
- R-1343 (F490; the same change; Android and iPhone): the card about a stopped backup and "Backup and restore" change in the
  moment the app learns it. Phone runs not done yet.
  What's new draft: "The Workout page tells you at once when your backup stops."
- R-1270 erase-clears-the-watch (openspec/changes/erase-clears-the-watch, find FN-L4-watch-app-01; Android phone and Wear OS watch):
  "Erase all data" on the phone also clears the watch: the workout, the rest, a waiting set, the gym's colour, the screen diary.
  What's new draft, with `androidOnly: true`: "On your watch, your workout and your gym's look now go away too when you erase all
  data on your phone."
- R-1405 (F617; openspec/changes/plus-for-life; Android and iPhone): the first 200 members who finish 4 workouts get MettleUp
  Plus free for life. The offer is off until he taps "Start the offer" in HQ. Order: database 0228 (needs his yes naming it), then
  HQ, then the app. The terms, the privacy notice and the help article are in the next panel deploy. Cloud, phone and database
  runs not done yet. No line in What's new and none in the Play text, because the offer is off at the release (D20).
- R-1409 (F652; openspec/changes/plus-gift-two-pools; server, HQ, gym panel; no app change): 200 places for Android and 200 for
  iPhone, a place is free while the member has a gym plan, at most 400 gifts for each phone type (his "A", 29 Dec 2026, 22:44:18
  IST), changed in HQ. Built and tested; the live step (HQ, panel, then file 0231) waits for his own yes.
- R-870 (openspec/changes/plus-buying-safe; Android, iPhone and server; for the version after 0.89.0): MettleUp Plus goes to the account
  that paid, and a store that is silent never means "owns nothing". Buying stays OFF for everybody, so no member sees anything new and
  there is no line in What's new. File 0229 and the function plus-check are NOT live and NOT for the evening of 31 Dec 2026: they need his
  yes naming 0229. What must be true before payments: docs/release/payments-live-blockers.md.
- **R-870 (F56), the new prices of MettleUp Plus, 31 Dec 2026.** 99 rupees a month, 599 a year, 2,499 once for life (his words; before: 149 and 999). One place holds them (packages/theme memberPlan.ts). Buying stays off, so no member sees them. The 3 products in Google Play have these prices as drafts. The 3 products in App Store Connect still have the old prices: change them before the iPhone sells Plus.
- R-1353 (openspec/changes/second-tap-stays; Android and iPhone; for the version after 0.89.0): a quick second tap on a pop-up never opens
  the page behind it. Proved on the phone (U436, UH). No own line in What's new: "Small fixes" covers it.
- R-1354 (docs/changes/R-1354.json; Android and iPhone; for 0.89.0, NOT in 0.88.0): our own drawn pictures take the place of the 13
  pictures of the 3D set, so all exercise pictures have one look again; the two 3D cards on Credits go away. Step 1 of
  "Single-Arm Cable Hammer Curl" now says to face the pulley, as the picture shows. Phone pictures not read yet.
  What's new draft: "13 exercises have new pictures in the same style as the others."
- R-1412 watch-rest-offers (F655; Wear OS watch; for the version after 0.89.0): a rest shows a small button "Turn on" at the place of a
  heart rate or steps that were never answered; one tap opens the watch's own question. Cloud watches green (watch-feel 52593566902).
  "Turn on" for the heart rate has not been tried on a real watch.
  What's new draft, with `androidOnly: true`: "On your watch, tap "Turn on" while you rest to see your heart rate or steps, if one
  of them is missing."
- R-1351 (docs/changes/R-1351.json; Android and iPhone; for 0.88.0): 13 exercises have new start and end pictures, made with a
  free 3D set; the Credits page names the set. The other pictures stay as they are.
  What's new draft: "13 exercises have new 3D pictures that show the main muscle in orange."
- R-1133, one tag (Android and iPhone): the body part under an exercise is the same word in a routine and in a workout. 168 of
  402 exercises show another word in the routine than before. The picture with the longest names (part `u637`) is not read yet.
  What's new draft: "Each exercise now shows the same body part in your routine and in your workout."
- R-1098 (iPhone): gym pop-ups through Apple are in the code with the switch OFF. No What's new line until the switch goes on.
- R-1334, R-1428, R-1426 (openspec/changes/help-videos-in-hindi; Android and iPhone; his "B" of 31 Dec 2026, 08:40 IST): a small round
  button beside the page title opens a Hindi video on YouTube where a new member stops: how to join (first page only with a gym's
  code, "Join <gym>", Gym tab with no gym, Find my gym, the verify page, "My
  membership") and how to start a workout (Workout tab until the first finished workout); both stay in Settings, "Help and
  feedback". No link at app.mettleup.fit/api/videos = no row. Phone runs not done yet.
  What's new draft, GOES IN ONLY WHEN BOTH LINKS ARE LIVE (task 5.5): "You can now watch 2 short videos in Hindi, about
  joining your gym and starting a workout, in Settings → "Help and feedback"." Button: "Open Help and feedback", /settings/feedback.
- R-1131, two repairs (24 Dec 2026): on the Gym tab "Bring a friend" can no longer lie on "Verify with WhatsApp"; on
  iPhone the phone-number pad has its "Done" button also when "Find my gym" opens a second time. iPhone trial not done yet.
  What's new draft: "On the Gym tab, every card and button now stays in its place."
- R-1144 (F599), Android: the welcome of a gym comes one time on a phone, also after a leave and a new join; none for a
  member who is on the gym's list for 7 days or more.
  What's new draft: "Your gym now welcomes you only once, also when you leave and join again."
- R-1141 part 0: the menu of a workout on Profile works again after Repeat or Edit.
  What's new draft: "On Profile, Repeat, Edit and Save as routine now work each time you use them."
- R-1141 part A: a workout note that starts with the workout's name shows whole.
  What's new draft: "Your workout notes now always show in full."
- R-1141 part B: two quick taps open one share list, make one copy and start one payment. No What's new line.
- R-1136 alerts-and-changes-in-time, part 1 (openspec/changes/alerts-and-changes-in-time; Android and iPhone): a changed
  workout plan, diet plan or measurement shows at once after the gym's alert, a deleted plan comes back only after a tap
  on the alert of its change, and an alert goes once its message was read in the app. Phone runs not done yet.
  What's new draft: "When your gym changes your workout plan, tap the alert and you see the new plan at once."
  What's new draft (part 2, built 24 Dec 2026, phone runs still to come): "If your phone blocks an alert, Settings now tells you and
  takes you to the right switch." This line gets `androidOnly: true`: an iPhone has no switch for one kind of alert.
- R-1145: the words on a screen match what happened (openspec/changes/words-match-what-happened; Android and iPhone).
  Phone runs not done yet.
  What's new draft: "When a message to your gym does not go through, the app now tells you if it is your internet or if the
  gym did not answer."
- R-1142 (openspec/changes/slow-line-never-hangs; Android and iPhone): each wait on a slow internet line has an end, and
  the words name the true reason. Phone runs not done yet.
  What's new draft: "On a weak internet line, check-in no longer keeps you waiting. The app tells you, and you can try again."
- R-1140 (openspec/changes/found-member-gets-linked; Android and iPhone): a member who verified on a bad line is linked to
  the gym when the line is back, and the terms page stays in front. Phone runs not done yet. No What's new line.
- R-1132 (openspec/changes/data-holds-full-phone; Android and iPhone): a delete, a record repair or a routine copy is whole or does not happen, a failed read changes nothing, and Settings tells the truth on a full phone. Cloud runs not done yet. No What's new line.
- R-1147 (openspec/changes/names-and-numbers-agree; Android and iPhone, Health Connect is Android only): names and numbers
  agree: true plates in the plate calculator, the same weight on each screen and picture, a fair monthly report for new
  members, and a renamed workout keeps its new name in Health Connect. Phone runs not done yet. The help article "Ask an AI
  app about your workouts" has one new sentence: it goes live with the next panel deploy after the app release.
  What's new draft: "The plate calculator now shows each plate with its true weight, like 1.25 kg. Your weights read the same
  on every screen and on the pictures that you share."
- R-1131 help article "Join your gym in the app" (names the card "Which gym do you train at?" and its two buttons): goes live only with a panel deploy after the app release that has the card.
- R-1133 routine-save-number-boxes (F420, F472, C-50), built on build/routine-save, not on main yet: a new routine has "Save
  routine" as its main button; on iPhone a typed number sits in the middle of its box; a treadmill box takes only a number
  that is saved; body fat takes 1 to 75. Android and iPhone.
  What's new draft: "New routine: a Save routine button." At that app release, step 4 of the help article "Make, edit and
  start a routine" names "Save routine"; until then its words are true for the app that members have.
- R-1146 (F613) safe-exercise-steps (openspec/changes/safe-exercise-steps; Android and iPhone, same text file): safer steps
  on 97 exercises (safety stops, locks, racks, a spotter, how to get off), and a test that reads every exercise.
  What's new draft: "Safer steps for 97 exercises. They now say how to set the safety stops, lock the machine and put the bar back."
- R-1082/R-1099 1b desk-adds-missing-member (openspec/changes/desk-adds-missing-member, F445, task 7.12): after a
  verify the app opens on the Workout tab with "Your {gym} membership is verified." (Android and iPhone).
  What's new draft (member-words): 'After you verify your gym membership, the app now opens on the Workout tab, ready for your workout.'
- F444 iphone-gym-alerts (openspec/changes/iphone-gym-alerts, tasks 3.2, 3.3): gym pop-ups reach iPhones through
  Apple's push service (Android unchanged); notice lines ride 1b's notice update (no second date move).
  What's new draft (member-words): 'Messages from your gym now pop up on iPhones too, as they do on Android. To get them, keep "Messages from my gym" on when you join a gym, and allow notifications if the app asks.'
- R-1160/R-1161/R-1162 watch-and-phone-agree (openspec/changes/watch-and-phone-agree; Android phone app and Wear OS watch):
  "Your watch and your phone now agree. Done on the watch always saves the set you finished. The
  watch stays quiet at the start of a workout when you turn off 'Open MettleUp on my watch'."
  (The release task runs these words through the member-words skill before a member reads them.)
- R-1173 f378-watch-rest-screen (openspec/changes/f378-watch-rest-screen, F378; Wear OS watch only, NOT on main yet): the
  rest screen has a large clock, the heart rate left, the steps of the day right and no Skip; a tap on the bottom line ends the rest.
  Before the release: the panel deploy with the new privacy words (task 3.8 sets its date), the "Health apps" form in Play
  (task 2.6). In the release: copy the 14 files of
  openspec/changes/watch-no-set-number/site-pictures to apps/dashboard/public/member-site (the website shows the new screen only then).
- R-1178 watch-heart-rate-is-now (openspec/changes/watch-heart-rate-is-now, audit rows C-80 and D-88; Wear OS watch only, NOT on
  main yet): a heart rate that the sensor itself marks as bad no longer shows as a good one. No What's new line: the member has nothing
  to do.
- R-1179 watch-small-faults-2 (openspec/changes/watch-small-faults-2; Android phone and Wear OS watch, NOT on main yet):
  "In pounds, a planned set logged on the watch keeps its exact weight."
- R-1274 watch-small-faults-3 (openspec/changes/watch-small-faults-3; Wear OS watch and shared code of the Android phone app, NOT on main yet):
  "Said Not now on your watch? With no workout open, one button turns rest alerts, heart rate or steps on again."
  (The release task runs these words through the member-words skill before a member reads them.)
- R-1177 watch-no-set-number (openspec/changes/watch-no-set-number, F604; Wear OS watch only, NOT on main yet):
  "The Android watch no longer says which set it is. The phone still does. With no rest, the watch says Saved after Done."
  No line in the What's new draft 0.87.0: it has 3 watch lines and the watch shows 2; the owner can pick this one at the release.
- R-873 watch-weight-reps-always (openspec/changes/watch-weight-reps-always, F309 and F585; Wear OS watch only, NOT on main yet): the
  watch opens each set at its weight and reps, also the first one of the next exercise ("New exercise" in the set line). The screen
  "Next exercise" with the arrow is gone. What's new line: in whatsNew.ts, version 0.87.0.
  What's new: whatsNew.ts holds the 5 lines picked for 0.87.0 (26 Dec 2026), hidden until app.json has that version. The
  watch line is "On your watch, the rest screen can show your heart rate and your daily steps." The owner can pick others.
- R-1170 watch-small-faults (openspec/changes/watch-small-faults; Wear OS watch, and the old note on the Android phone; NOT on main yet):
  "The watch now has 9.5 for how hard a set was."
  (The release task runs these words through the member-words skill before a member reads them.)
  Also in it, with no line for members: one buzz after -15s near the end of a rest; a set outlives the watch app for 10 minutes;
  a new workout takes away the note of an older watch set; no effort question for a timed or distance set (the answer was lost).
- R-1171 watch-questions-wait (openspec/changes/watch-questions-wait; Wear OS watch only, NOT on main yet):
  "On your watch, your first set shows at once. MettleUp asks its questions after your workout."
  (The release task runs these words through the member-words skill before a member reads them.)
  Also in it, with no line for members: MettleUp stays in front in a workout while alerts are not allowed; a late rest alarm
  still buzzes up to 5 minutes after the end.
- R-1172 watch-numbers-carry (openspec/changes/watch-numbers-carry; Android phone and Wear OS watch, NOT on main yet):
  "On the watch, the next set now starts with the weight you really used."
  (The release task runs these words through the member-words skill before a member reads them.)
  Also in it, with no line for members: the newer message always wins on the watch; a rest that was ended on the watch stays
  ended.
- R-1175 watch-kept-sets (openspec/changes/watch-kept-sets; Android phone and Wear OS watch, NOT on main yet):
  "A set logged on the watch is no longer lost when the phone app closes in the middle of saving it."
  (The release task runs these words through the member-words skill before a member reads them.)
- R-1164 watch-first-sets (openspec/changes/watch-first-sets; Android phone app and Wear OS watch):
  "You can now log a new exercise from your watch. Set the weight and reps with the crown, then tap Done. It also works
  when MettleUp is closed on your phone."
  (The release task runs these words through the member-words skill before a member reads them.)

### F438 part A (pick-exercises-by-body-part), on preview/pick-exercises-by-body-part, NOT on main yet
- F438 A MEMBER APP: the Workout tab asks "Which body parts do you want to train?" (6 picture tiles in the gym's colour,
  "Next", "Start empty workout" link); "Pick exercises" lists the most common exercises first with pictures and
  starts the workout with 3 sets each; members who start 2 of their previous 3 workouts from a routine, follow a plan
  or have a trainer plan keep "Up next" on top with the slim row "Pick body parts for a different workout"; a first
  workout ever shows "Do your set, then tap this box."; the remembered empty workout's line reads "We added the
  exercises you did on <day>.". Android and iPhone (one code base). "Create “<name>”" on "Pick exercises" opens the
  new-exercise form after "Resume workout" too (it adds to the open workout; build fix 18 Dec, pickSafeCreate).
  With no pick, the Pick screen's button reads "Start workout", greyed out and off, like the card's "Next" (his
  "Yes, same fix", 18 Dec; was "Pick exercises to start"). Built on the laptop, in the next batch push.
  Preview app built 18 Dec (run 50278083057). Waits for: his "looks good", land/, CI, UAT, verify.
  What's new draft (task 7.3, his pick at release): "Pick body parts on the Workout tab, then tap the exercises you
  want. Common ones come first, with pictures." (107 characters; in whatsNew.ts as the DRAFT entry 0.86.0, hidden
  until app.json reaches that version; the Gemini style pass is still owed, the main chat sends the final words).
- F438 B MEMBER APP (first-workout-to-routine, on preview/pick-exercises-by-body-part with part A): a workout not
  started from a routine, with a new set of exercises and fewer than 4 own routines, gets "Save as routine and finish"
  and "Just finish" on the Finish sheet (name box: the body parts, "Chest & Arms"); the summary shows "Saved as a
  routine" with "Rename", or after "Just finish" with no own routines "Will you do these exercises again?"; the
  Routines section says "You did these exercises on <day>." until the routine is started once, and a member with no
  own routines sees "<Weekday>’s workout" with "Do it again" / "Save as routine"; the "Make your first routine" card
  is no longer drawn (his pick A, 18 Dec). Android and iPhone. 39 flow taps accept "Just finish"
  (scripts/qa/f438_finish_taps.py). Built on the laptop, in the next Preview batch. Waits for: UAT flows (tasks 6.x),
  preview, his "looks good", land/, CI, verify. What's new draft: "When you finish a workout, you can save it as a
  routine. Next time, start the same exercises in one tap."

### 0.79.0, phone + watch (APPROVED: his "release", 15 Nov 2026 ~22:20 IST, R-592; 16 Nov: "Take best decisions
yourself to release whatever is pending", R-594b). What's new written (apps/mobile/src/lib/whatsNew.ts, entry 0.79.0
dated 16 Nov, 6 lines, 493 of 500 Play characters, R-597); the release commit only sets app.json to 0.79.0.
- R-598 MEMBER APP: the Workout tab's "Coming from Hevy or Strong?" card says "Everything stays on this phone." only to members NOT signed in (a signed-in member's workouts are copied to the MettleUp account; same check as the copy, useAccount account != null). Words unchanged. Test switcherLine. No What's new line.
- R-596 MEMBER APP: THE WATCH UPDATE POP-UP WAITS FOR A WATCH THAT IS OUT OF REACH (owner, 16 Nov 2026: "I do want
  the watch app new update pop issue fixed"; review G4; notes R-596). It showed for a paired watch out of reach,
  whose one button could only say "Your watch is not connected". Now it waits, reads again (20 s, then every 2 min
  for ~30 min, and on every return to the app) and shows once the watch is connected. Tests watchUpdate /
  watchUpdateCard; phone part u438 (flow uat-rel-r438-a step 1b). No What's new line (it fixes the 0.79.0 pop-up).
- R-586 MEMBER APP: "MESSAGE YOUR GYM" ASKS "WHO SHOULD READ IT?" (owner, 15 Nov 2026, "yes messages"; notes R-586).
  Question: "Gym owner" or one trainer by name (the member's own trainer first); Feedback and Complaint: "Gym owner"
  or "Gym admin" (owner + front desk, never trainers). Each message shows "To: ...". Only on a server with 0096
  (APPLIED LIVE 15 Nov, R-591); without it the page is R-549's. A question to a trainer no longer needs a running paid
  plan (R-505 lifted, owner asked for "any" trainer). 0f0ba3a8; phone UAT ed888aef (part ugym), 5128f5dc (flow 14).
  Panel words ("To: ...", desk lines): the next panel deploy (panel block below). What's new 0.79.0 line 1.
- R-590 MEMBER APP: GYM MESSAGES AND "REST IS OVER" RING ON PHONES THAT STRIP THE CHANNEL'S SOUND (his OPPO CPH2873,
  ColorOS; notes R-590). Native AlertRing (forge-rest) plays the phone's notification sound once after a gym message,
  and the member's own "Rest sound" after "Rest is over", only when the phone took the channel's sound; never on a
  phone that kept it (Pixel, Samsung, the emulator), never on silent, vibrate or Do Not Disturb, never twice in 4 s.
  No app can give the pop-up (banner) back. 9be93756, 5bcd48fe, 74fd779a. NOT PROVEN on his OPPO: after release, a gym
  reply with the app closed should ring, and a rest that ends with the phone locked should play the rest sound.
  What's new 0.79.0 line 3.
- R-583 MEMBER APP: A TAPPED NOTIFICATION OPENS ITS PAGE (15 Nov 2026; notes R-583). Before, only the Workout tab, the
  Gym tab, the inbox and Ask opened; a gym reply, the MettleUp team's reply, orders, diet and measures opened nothing.
  lib/alertRoute.ts, test test/lib/alertRoute.test.ts. 10e4b902. What's new 0.79.0 line 4.
- R-575 PHONE + WATCH: "YOUR WATCH APP HAS AN UPDATE" FINDS THE WATCH APP ON EVERY BRAND (15 Nov 2026; notes R-575).
  The phone reads several signals with retries and says why in the watch log (WatchSignalRead, WearWire); the watch
  app advertises itself again (its capability had been shrunk away). e2f60223, fa963d98. Needs both new apps. No
  What's new line (0.77.0 announced the pop-up).
- R-577 WATCH: THE LARGEST TEXT NO LONGER SHRINKS THE BIG NUMBERS (owner "Option 1", 15 Nov 2026; notes R-577). At
  font 1.3 the rest countdown was 23 % smaller and weight/reps 10 %; now Density.toSp. Render gate on 9 watch sizes
  (Pixel, Galaxy, OnePlus, TicWatch) plus a small-round emulator UAT leg. 8a381e30, b82a5f0b, e9e6b8fb, 83ebbfb1.
  What's new 0.79.0 line 6 (starts "Your watch", so the phone's watch update card lists it too).
- R-587 MEMBER APP: NEW WELCOME SCREENS AND PHONE-NUMBER-FIRST SIGN-IN (owner, 15 Nov 2026; notes R-587). 2 welcome
  screens, 3 with a Wear OS watch; the first sign-in screen shows only "Continue with your phone number" and "Try
  another way"; a member found by the number goes straight in, and the number is not kept (G5, a83c3372). 0093 APPLIED
  LIVE (R-582). 3d5a2bdd .. a83c3372; part A flow f7e0ef90. No What's new line (only a new install sees it).
- R-581 MEMBER APP: NO NEW-FEATURE DOTS ON A FIRST INSTALL (15 Nov 2026; notes R-581). 99812f62. No What's new line.
- F217 + F218 MEMBER APP (0.78.0 review, 26d2a2d6, 64a2d548): Plus pages stay shut while Plus is off; trainers' charts
  use the member's start date from the gym's own list once 0092 is live (NOT LIVE; until then the app reads it as
  missing and keeps the old date). No What's new line.
- R-561 item 6 MEMBER APP: a check-in challenge shows "5 of 12 visits" (e5b9cbdb). Hidden until 0091 is live (NOT
  LIVE; older apps show no card for one). No What's new line.
- R-580 EVERY MOBILE NUMBER BOX KEEPS ONLY THE 10 DIGITS (owner, 15 Nov 2026; notes R-580). A keyboard's own-number
  suggestion, an autofill or a paste ("+91 98765 43210", "0091 ...", "(+91) 98765-43210", Hindi digits) becomes
  9876543210; typing one key at a time is unchanged (an 11th key is ignored). One shared rule,
  packages/theme/src/indianMobile.ts; no length limit on any phone box (it cut long autofills first). MEMBER APP:
  welcome sign-in by phone, Find my gym, Check in, Staff door, the welcome and Profile mobile (any country kept).
  PANEL (deploy): every admin-app mobile box; join-online, friend, home and gym pages; panel + HQ Workers.
  Tests: apps/mobile/test/lib/indianMobile.test.ts, apps/dashboard/test/crm/mobileNumber.test.ts,
  deploy/panel/mobileRule.test.mjs, e2e mobile-number-uat.spec.mjs, phone flow u203 step 5b (rel-f203-5b).
  What's new: left out of 0.79.0 (6-line limit; members rarely notice it).
- R-572 MEMBER APP: "NEW EXERCISE" / "EDIT EXERCISE" REDESIGNED (owner, 15 Nov 2026, "Yes go with A"; notes R-572).
  The name on top, one "Details" card of rows (tap a row, a sheet changes that one thing), one "Add photo or video"
  card whose + opens gallery / photo / video, and Save pinned at the bottom. Every old rule kept. No database change.
  src/app/library/new.tsx, src/tracker/components/exerciseForm/*; test test/tracker/exerciseFormChoices.test.ts;
  phone flows phase2-c (part c), v0280-j (j), uat-g (ug), uat-rel-look (ulook), sub-exercise-pick.yaml.
  What's new 0.79.0 line 5: '"New exercise" is simpler: tap a row, like "Main muscle", to change it.'
- R-576 MEMBER APP: THE TARGET BOX ALWAYS BEATS THE PREVIOUS TOTAL, AND AN UNUSUAL TARGET SAYS WHY (owner, 15 Nov
  2026; notes R-576). Previous = every working set last time; the target = exactly what the rows suggest; not above
  it -> 1 rep at a time on the first sets (at most 2 a set). Only a 6+ week break aims lower. Any unusual target gets a
  plain reason in the box, a standing-out "i", and a small "i" on the rows it is about. His Hip Thrust after 29 days:
  380 kg against 360 (was 310). R1's 21-41 day cut removed. No database change. Phone part u576 (+ u454 flow b).
  What's new 0.79.0 line 2: 'In a workout, "Today's target" now always beats your previous workout. If it can't, tap "i" to see why.'
- RELEASE STEP, PUBLIC BETA (owner #96 "A = now", 14 Nov 2026): every version goes to Play open testing first and to production about 3 days later. Done at 0.78.0 (R-560): set up the open-testing track in Play Console (countries, feedback email) and make play-upload send the AAB to it; the watch follows the phone tracks.

### Next phone release after 0.81.0 (next Sunday; he approves on Saturday)
- R-698 MEMBER APP: THE NEXT SET'S SUGGESTION ALWAYS BEATS LAST TIME, OR SAYS WHY IT HOLDS (F227, repeat bug; owner
  H1/H2/H3 = a, 5 Dec ~23:15 IST). Body-weight exercises at the top of their reps now ask for one more rep on each
  set (holds +5 s) plus "or try a harder version"; workouts started without a routine and exercises added mid-workout
  now get a suggestion when there is history (never done = none; correcting a past workout = none); assisted lifts
  count "no help" only at exactly 0. Commits e1a087920, fbc9c27b8, 386cc17d1, 78cf9a6fd, a1625b62f, c5a0d38f1; UAT
  part u698. Card docs/changes/R-698.json. Suggested What's new (member English, for his top-5 pick):
  W4 "When every set of a body-weight exercise reaches its top reps, the app now asks for one more rep on each set,
  or 5 more seconds on a hold, and suggests a harder version."
  W5 "Workouts you start without a routine, and exercises you add during a workout, now get a suggested weight and
  reps if you have done those exercises before."
- R-910 follow-up MEMBER APP (Android): NO PHONE NOTIFICATION SAVES A SET (owner, 5 Dec 2026 chat: "during the rest,
  it should just show the minus 15, plus 15 and skip button ... remove this button [Complete set] altogether"). Rest
  card: only "−15 s", "+15 s", "Skip"; its line drops "Next: " (G5 A1: cut off at his text size). "Rest is over" and
  the live workout card: no buttons; a tap opens the app (unlock first). Watch unchanged (keeps Complete set). Also the
  owner-approved trainer-sharing line on "What my gym can see" ("Yes to new line", 5 Dec): "...MettleUp deletes what
  your trainers can see as soon as your phone is online." Card docs/changes/R-910.json. Suggested What's new (member
  English, for his top-5 pick): "The rest timer notification now has only −15 s, +15 s and Skip. When rest ends, tap
  it to log your set in the app."
- R-910 more (5 Dec 2026): the opened-out rest notification puts the time, the full exercise name and the rest
  line on their own lines (largest text cut the name; runs 47528894016, 47528896481). Gym-mates caption ("Yes, use
  it", ~20:05 IST): "If you switch this off or leave the gym, MettleUp deletes what your gym mates can see as soon
  as your phone is online." (run 47530089305). Privacy notice (website, goes live with the next admin-site deploy;
  "Yes, same wording", ~21:10 IST): gym mates, trainer summary, questions to a trainer and machine use now say
  MettleUp deletes it as soon as your phone is online (English + Hindi).
- R-908 MEMBER APP: short "We've updated our terms" sheet (owner board 5 Dec 2026, "Yes to both" ~10:15 IST, words
  "Yes, approve" ~10:40): one title and line, "Optional features" (3 switches, Learn more each; news hidden on iPhone,
  busy machines only when the gym has it on), the agree box with its Learn more, Continue dimmed until ticked, no
  "Not now". Bug fix: after Agree the sheet came back (Android 0.81.0): the start-up check runs once per open, never
  over itself, and Continue/back close only the sheet's copies. Commits 57d790428 (tests first), 85c9b1050. Card
  docs/changes/R-908.json. Suggested What's new (member English, for his top-5 pick): "The terms screen is now short
  and simple, and it closes for good when you agree."

### Next phone release after 0.80.0 (What's new draft 0.81.0; nothing tagged)
- R-638 MEMBER APP: "ADD DROP SET" (owner items 4b, 8a, 8c, 29 Nov 2026; notes R-638, card docs/changes/R-638.json).
  Exercise ⋯ menu "Add drop set" (under "Add warm-up sets") adds one drop row after the last set. No rest before a drop
  set; the line under the set says "Drop set next · no rest". Watch + notification: "Set 4 of 4 · drop". Superset: stays
  on A's drop set, then B. 8b (Rest button on the line) not built. Phone part u638; test test/tracker/r638DropSet.test.ts.
  What's new 0.81.0: 'In a workout, tap ⋯ on an exercise, then “Add drop set”. No rest timer runs before it.'

### Panel and server only (a deploy or a live step, NOT the phone release)
- R-1312, built, whole cloud run green (26 Dec), not live: the fee alert and the fee reminder count money that was paid online and has no receipt yet
  (online payments are switched off, so nobody is affected today). Joined with the next panel on 27 Dec. Live steps, each with his yes: database change 0210 (after
  0191; it does not need 0194 to 0209), then an HQ deploy.
- NEXT PANEL + HQ DEPLOY (his "yes panel deploy", 15 Nov 2026; coordinator plan R-592 / R-594b; must be live before
  or with the phone release, review blocker 2 in R-594): R-586 panel words ("To: ...", desk lines, Complaints button),
  R-593 Today (handled alerts leave Today and show "Done" in the bell; AI card fits every phone; "Not seen for 10+
  days" no longer counts a member who joined today; idea rows name members and have "See who"), and ADMIN_NEWS_PENDING
  'pending-today-handled' moved into ADMIN_NEWS. The live panel is d2928aaa (R-589).
- R-1264 fewer-calls-from-a-desk (25 Dec 2026, built, NOT LIVE; openspec/changes/fewer-calls-from-a-desk): an open panel asks the
  gym server directly for "anything new?"; our own server is the second way. R-1264: no news entry, nothing visible. Needs one
  panel deploy with his yes, after the panel of 27 December.
- R-844 NIGHTLY BACKUP (9 Dec 2026, card docs/changes/R-844.json): code built, NOT LIVE. 0135_backup_one_moment.sql
  (one-moment read, bytea as base64; needs "yes 0135"), deploy/hq backup.js (parts written as they arrive, web database
  copy, R2 in the SECOND Cloudflare account via r2s3.js, old days deleted), backupWatch.js (one HQ "Needs you" line:
  60% / 80% full, restore check late or never run or failed), restore.mjs (--r2, --web, format 2). Live order: his
  click "Add R2 subscription" in the second account -> Claude makes the bucket + token + secrets -> his yes for 0135
  and an HQ deploy. First real restore drill (staging) right after; row in docs/BACKUP-RESTORE.md.
- R-595 DIRECT-READ RECORD: 0097 NOT LIVE (needs "yes 0097") plus a scoped Supabase logs token as HQ secret
  SUPABASE_LOGS_TOKEN, then an HQ deploy (notes R-595).
- SWITCHED OFF, waiting for his word (no phone release needed): gym web pages (switch GYM_PAGES; editor R-529, admin
  news 'pending-gym-web-pages'), the web page AI chat (F208, 0094 NOT LIVE, PAGE_AI off), pay now online when joining
  (JOIN_PAY off), MettleUp Plus (F56, MEMBER_PLAN_GATE_ON false, admin news 'pending-plus-lock'), check-in challenges
  (0091 NOT LIVE), member start day (0092 NOT LIVE).
- OPS + WEBSITES, launch audit 3 Nov (ops #1, #3, #5, #7, #10; owner #3). The backup is live; the other parts were not re-checked on 16 Nov (R-597):
  - Nightly backup (ac9e5b29, 15fb7016): migration 0052 hq_backup_snapshot() (APPLIED LIVE 4 Nov, HQ deployed d158fba5) + deploy/hq/backup.js inside HQ's 03:00 cron (before the clean-up) -> Cloudflare KV binding BACKUP, 15-day expiry. /backup/status (public, fresh or not) read by the watch outage check. Restore: scripts/backup/restore.mjs; CI database job runs scripts/backup/ci_drill.sh (copy -> wipe -> restore -> identical fingerprints). Switch-on: KV namespace create (id into deploy/hq/wrangler.jsonc), apply 0052, deploy HQ; then the privacy notice's backup line (7 -> 15 days, Cloudflare keeps copies) BEFORE or with it. docs/BACKUP-RESTORE.md.
  - Monitoring facts (3 Nov, Actions API): watch.yml outage job ran 32 times 29 Oct-3 Nov, every 3-8 h (not every 10 min; GitHub drops busy cron slots), all green; no phone alert. Daily crash job runs but skips: "CLOUDFLARE_API_TOKEN secret ... is not set yet". Proposed: free UptimeRobot (5 min, phone app) for outages; the token for crashes.
  - gyms.mettleup.fit (a84f3498, waits for an admin-site deploy): footer Privacy / Terms / Data agreement / contact@mettleup.fit (member page's .foot-bar); "Trainers see each member's weekly progress (members can turn it off)" ticked (F109 in 0.70.0); footnote no longer says workouts never leave the phone. UAT: e2e/gyms-site-uat.spec.mjs (390 + 1280 px, CI artifact dashboard-uat-pictures).
  - Play (a84f3498): public/delete-account.html (Play account-deletion page; /delete-account kept on mettleup.fit + gyms by hosts.js) and docs/launch/PLAY-DATA-SAFETY-2026-11-03.md (Data safety rows, FULL5 store line, terms 7/9 and privacy trainer-summary gaps). Wording = owner's yes; not submitted.
  - docs/LAUNCH-PLAN.md statuses refreshed 4 Nov (1ccf03a8).
- landing-train part 9 (R-1091, his yes "yes go with A", 18 Dec 2026): the cancel guard is ON on his laptop, outside
  the repo: C:\Users\Aakash Pahuja\.claude\hooks\cancel_guard.py (tests: test_cancel_guard.py in the same folder) and
  its PreToolUse entry (Bash|PowerShell, after qa_dispatch_guard.py, 25 s) in C:\Users\Aakash Pahuja\.claude\settings.json.
  A land/ phone run is cancelled only with python scripts/ci/cancel_run.py <run id> --who <who> --why "<reason>".

## History
The old Done list, the B2B2C build diary (July to December) and the early lessons moved to
docs/history/PROGRESS-history-to-2026-12-16.md on 16 Dec 2026. Search it; do not read it whole.
