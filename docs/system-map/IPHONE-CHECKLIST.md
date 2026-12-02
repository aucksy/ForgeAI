# iPhone checklist

Made 2026-12-02 by scripts/audit/fix_queue.py (R-706); never edit by hand. Target: the iPhone app ready by mid-December 2026.

Every open item in the fix queue gets one iPhone tag. Shared: the fix is in code both phones run, so the iPhone gets it free. Redo: the fix is in Android-only code (Health Connect, Android notifications, the keyboard, the back button, the Wear OS watch, Kotlin), so the iPhone needs its own version. Check: shared code that may behave differently on an iPhone (big text, sideways, scrolling, sounds, the app in the background, permissions, sharing, backup, purchases, dates, links, the launch screen), so test it on an iPhone. The tag comes from the files the fix touches (and the iPhone parity list of shared files that switch on Android), else from its words.

Open items: 273 shared, 31 redo, 69 check. This page lists the redo and check items, in queue order.

## Redo on iPhone (31)

### Phone app

**Across the app** (4)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 14 | Timed work (receipts, rest alarms, hold countdowns, quiet installs) runs only while a screen is open or the app is in front. | touches Android-only apps/mobile/android/wear/src/main/AndroidManifest.xml | in progress | D-66 |
| 256 | Failures the apps catch themselves (saves, imports, sign-in, native alerts, watch crashes) are shown calmly but never reach MettleUp. | touches Android-only apps/mobile/android/wear/src/main/AndroidManifest.xml | to fix | C-25 |
| 302 | Some tests pass while the feature is broken. | touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | B-04 |
| 305 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | touches Android-only apps/mobile/android/app/src/debug/AndroidManifest.xml | to fix | A-44 |

**Notifications and pop-ups** (4)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 26 | Fixes are announced in What's new before they are proven on the phone that had the problem. | touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/AlertRing.kt | in progress | A-62 |
| 308 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WorkoutLive.kt | to fix | B-23 |
| 311 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | touches Android-only apps/mobile/android/app/src/main/java/com/forgeai/app/MainApplication.kt | to fix | D-67 |
| 357 | Automatic payment reminders | Android-only: reminders | to fix | F271, O-26 |

**Start screen** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 56 | Splash screen blends with the gym logo | touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt | waits for answers | F261, O-31 |
| 57 | MettleUp logo and gym logo together at launch | touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt | waits for answers | F262, O-32 |

**Sign-in and joining** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 360 | One QR code on the door for check-in and install | Android-only: Android | to fix | F273, O-39 |

### Watch app

**Watch and phone link** (7)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 83 | Watch: no effort (RPE) question on warm-up sets, and the effort you pick must reach the phone | Wear OS watch app: the Apple Watch needs its own version | in progress | F226 |
| 84 | Watch: warm-up sets sync reliably with the phone | Wear OS watch app: the Apple Watch needs its own version | in progress | F245, O-01 |
| 93 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-73 |
| 95 | The watch says what is new after it updates: a one-time 'New on your watch' card (up to 2 lines, one tap closes it)... | Wear OS watch app: the Apple Watch needs its own version | in progress | R-723 |
| 96 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Wear OS watch app: the Apple Watch needs its own version | to fix | D-54 |
| 97 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Wear OS watch app: the Apple Watch needs its own version | to fix | A-58 |
| 328 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Wear OS watch app: the Apple Watch needs its own version | to fix | B-22 |

**Watch workout** (13)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 85 | Heart rate keeps recording when the watch screen dims | Wear OS watch app: the Apple Watch needs its own version | to fix | F224 |
| 86 | Watch: heart rate keeps being read while the screen is dim | Wear OS watch app: the Apple Watch needs its own version | in progress | F243, O-40 |
| 87 | Watch: the workout screen never leaves by itself | Wear OS watch app: the Apple Watch needs its own version | in progress | F244, O-05, O-40 |
| 88 | Watch: the tick works for warm-up sets typed by hand | Wear OS watch app: the Apple Watch needs its own version | in progress | F246, O-02 |
| 89 | Watch: steps on the left, heart rate on the right | Wear OS watch app: the Apple Watch needs its own version | to fix | F247, O-03 |
| 90 | Watch: ask for the drop set right after the main set's effort | Wear OS watch app: the Apple Watch needs its own version | to fix | F248, O-04 |
| 91 | The 'Add my watch's screen log' switch is gone from Help and feedback and the Feedback button; the watch stops... | Wear OS watch app: the Apple Watch needs its own version | in progress | R-695 |
| 92 | The watch's "needs MettleUp Plus" screen shows its whole message on every watch size and text size, and the locked... | Wear OS watch app: the Apple Watch needs its own version | in progress | R-730 |
| 94 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. | Wear OS watch app: the Apple Watch needs its own version | to fix | D-88 |
| 271 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-47 |
| 272 | The watch keeps the last heart rate when the sensor says off-wrist. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-80 |
| 273 | Start-up recovery ignores a rest that ended seconds before. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-100 |
| 327 | Watch lock cloud test (test only, no app change): a phone on Basic starts a workout and the watch keeps it; the... | Wear OS watch app: the Apple Watch needs its own version | in progress | R-724 |

## Check on an iPhone (69)

### Phone app

**Sign-in and joining** (6)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 1 | New data flows, outside companies and stored items ship without anyone updating the privacy notice or terms. | mostly shared, but also touches Android-only apps/mobile/android/app/src/main/res/xml/forgeai_backup_rules.xml | to fix | A-01 |
| 61 | iPhone Apple basics for the first store build: privacy manifest, encryption answer, minimum iOS 18.0, true... | may differ on iPhone: iPhone | in progress | R-716 |
| 63 | Gate QR to unlocked app: poster benefits, Play keeps the gym code, ask name and phone once, connect-gym screen... | touches apps/mobile/src/tracker/phone/native.ts (switches on Android: native-loaders) | in progress | R-782 |
| 64 | Restore, erase and sign-in do not cover every piece of member state, so some choices survive or are lost. | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | to fix | D-70 |
| 67 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | to fix | D-50 |
| 244 | Consent, opt-outs and age are not recorded. | may differ on iPhone: sharing | to fix | A-20 |

**Across the app** (27)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 5 | The same number (counts, records, kg, weeks, money) is worked out by separate rules in different places, so screens disagree. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | D-05 |
| 13 | Work the phone does in the background has no durable outbox. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/RestActionReceiver.kt | in progress | D-46 |
| 22 | iPhone: the rest-over sound and buzz also come when the app is in the background, closed by the system or the phone... | may differ on iPhone: iPhone | in progress | R-720 |
| 30 | Text typed by members, desk staff or outside files is pasted into AI prompts as trusted facts with no fence. | touches apps/mobile/src/tracker/components/WorkoutPrefsCard.tsx (switches on Android: rest-alert-settings) | to fix | A-37 |
| 33 | Money and weights are rounded in many places with different rules instead of one formatter. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLog.kt | to fix | A-32 |
| 38 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/MainActivity.kt | to fix | C-32 |
| 44 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLog.kt | to fix | D-32 |
| 45 | Members can share the gym's own workout plans outside the gym with no gym check. | may differ on iPhone: share | to fix | A-71 |
| 66 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | mostly shared, but also touches Android-only apps/mobile/android/app/build.gradle | to fix | C-68 |
| 69 | A watch update prompt hides after Back and leaves no lasting sign. | may differ on iPhone: update prompt | to fix | A-65 |
| 80 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchScreens.kt | to fix | C-17 |
| 81 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt | to fix | C-90 |
| 239 | When a read fails, the code falls back to a default (empty, zero, none, all clear, paid, not demo) that looks like a true answer. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/OfflineTick.kt | to fix | D-04 |
| 240 | Failures are caught and either shown as 'try again' or kept only on the device, with no shared reporter that writes a log line and sends it to... | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt | to fix | D-03 |
| 252 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | may differ on iPhone: share | to fix | B-27 |
| 258 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt | to fix | A-36 |
| 259 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | may differ on iPhone: read out | to fix | C-31 |
| 264 | Phone, watch, older phones and the server talk without telling each other their versions. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt | to fix | C-46 |
| 266 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | D-48 |
| 309 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | mostly shared, but also touches Android-only apps/mobile/modules/forge-billing/android/build.gradle | to fix | A-31 |
| 314 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | to fix | A-39 |
| 315 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | touches apps/mobile/src/tracker/components/WorkoutPrefsCard.tsx (switches on Android: rest-alert-settings) | to fix | B-11 |
| 319 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | mostly shared, but also touches Android-only apps/mobile/android/wear/build.gradle | to fix | D-28 |
| 322 | Small rules and helpers are copied by hand into several files and have drifted apart. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/Bridging.kt | to fix | D-36 |
| 324 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | touches apps/mobile/src/tracker/components/RestTimerBar.tsx (switches on Android: rest-alert-settings) | to fix | B-09 |
| 325 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | mostly shared, but also touches Android-only apps/mobile/android/app/src/main/AndroidManifest.xml | to fix | D-47 |
| 326 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. | may differ on iPhone: midnight | to fix | D-84 |

**Active workout** (6)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 7 | Active workout: a cleaner second row under the exercise name | touches apps/mobile/src/tracker/components/RestTimerBar.tsx (switches on Android: rest-alert-settings) | in progress | F250, O-36 |
| 9 | Workout screen target box follow-ups from the R-660 picture review (approval item 7: b, f, g, a, h, c) plus item 6... | touches apps/mobile/src/tracker/phone/sleepLink.ts (switches on Android: sleep-link) | in progress | R-673 |
| 11 | iPhone first store build: no Google sign-in or Plus buying on iPhone, a rest-over sound and buzz, no edge swipe out... | may differ on iPhone: iPhone | in progress | R-715 |
| 12 | The forgotten-workout pause depends on the app being open and on timers that are only opened, so the workout keeps counting. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/OfflineTick.kt | in progress | C-64 |
| 237 | Active workout: KG and REPS boxes go thin after the phone turns | may differ on iPhone: phone turns | in progress | F284 |
| 248 | Workout screen: the running total wraps instead of ending in '...', the 'WORKOUT DURATION' caption steps aside once... | touches apps/mobile/src/tracker/components/RestTimerBar.tsx (switches on Android: rest-alert-settings) | in progress | R-705 |

**Settings, backup and erase** (9)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 16 | Privacy sentences on screens and websites are typed once by hand and not worked out from the real sharing switches and stored copies. | mostly shared, but also touches Android-only apps/mobile/android/app/src/main/res/xml/forgeai_backup_rules.xml | to fix | A-07 |
| 17 | Privacy and legal words were written without checking where data really goes (backups, uploads, payment store), so they promise more than is true. | may differ on iPhone: backups | to fix | D-21 |
| 18 | Backups, exports and cloud copies each list by hand which kinds of data they include, so new tables, files, columns and photos are left out. | may differ on iPhone: Backups | to fix | C-09 |
| 21 | Erase, delete, backup and restore all use one list of where a person's data lives | may differ on iPhone: backup | in progress | R-632 |
| 59 | Erase never shows the app's own trouble; two plain choices (Start over on this phone / Delete my account); a sign-in... | may differ on iPhone: Restore | in progress | R-680 |
| 263 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/Bridging.kt | to fix | D-51 |
| 301 | Backup and bring-back are tested as separate words and steps, never as one round trip. | may differ on iPhone: Backup | to fix | B-07 |
| 316 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | mostly shared, but also touches Android-only apps/mobile/android/wear/build.gradle | to fix | A-38 |
| 321 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | A-27 |

**Profile, history and progress** (8)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 19 | Restore, replace and undo on the phone act only on the phone's workouts, unaware of the background cloud copy and of other record types. | may differ on iPhone: Restore | to fix | A-17 |
| 20 | The photo backup switch was moved out of reach, so members cannot turn it off. | may differ on iPhone: photo | to fix | A-26 |
| 31 | Erase, demo load and photo delete on the phone wipe a hand-picked list of stores. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/AmbientDiag.kt | to fix | A-35 |
| 32 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt | to fix | D-38 |
| 52 | Whether a member owns MettleUp Plus, its plan type, free month and staff unlock live only on the phone, with no server record checked with Google Play. | mostly shared, but also touches Android-only apps/mobile/modules/forge-billing/android/src/main/java/com/forgeai/billing/ForgeBillingModule.kt | to fix | A-06 |
| 268 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. | may differ on iPhone: screen readers | to fix | C-95 |
| 358 | Member photo required, face check only warns | may differ on iPhone: photo | to fix | F272, O-38 |
| 364 | Member profile shows if the member uses the app | may differ on iPhone: installed | to fix | F268, O-23 |

**Routines and plans** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 23 | MettleUp Plus for gym members only (no buying, no prices), a 4-routine limit on Basic, a "Connect your gym... | may differ on iPhone: Plus | in progress | R-721 |

**Plus and the coach** (5)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 24 | Release notes: up to 5 picked lines plus an optional 6th line "Stability improvements." from a flag; every place... | may differ on iPhone: plus | in progress | R-722 |
| 29 | Plus limits are checked separately in each screen and entry point. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/WearSync.kt | to fix | A-47 |
| 269 | The coach mic works only while held, which a screen reader cannot do. | may differ on iPhone: screen reader | to fix | C-99 |
| 312 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | may differ on iPhone: Plus | to fix | B-25 |
| 313 | MettleUp Plus is built but its launch rules were never decided and written down. | may differ on iPhone: Plus | to fix | A-40 |

**Notifications and pop-ups** (4)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 39 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | touches apps/mobile/src/lib/helpReplyAlert.ts (switches on Android: reminders-and-gym-notices) | to fix | D-57 |
| 47 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. | touches apps/mobile/src/shop/noticeAlertsRun.ts (switches on Android: reminders-and-gym-notices) | to fix | A-69 |
| 261 | Each alert sets its own sound, vibration, channel importance and watch buzz. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/AlertRing.kt | to fix | C-27 |
| 262 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | may differ on iPhone: screen reader | to fix | C-58 |

**Gym tab and shop** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 359 | Start with Google only and hide the Gym tab for people without a gym | may differ on iPhone: Google sign | to fix | F263, O-37 |

### Server

**Server** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 218 | Invite links have no iPhone path that keeps the gym. | names iPhone | to fix | D-91 |

### Website and store listing

**Website and store listing** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 234 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | names Apple | to fix | A-16 |
