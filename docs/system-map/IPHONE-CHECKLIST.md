# iPhone checklist

Made 2026-12-11 by scripts/audit/fix_queue.py (R-706); never edit by hand. Target: the iPhone app ready by mid-December 2026.

Every open item in the fix queue gets one iPhone tag. Shared: the fix is in code both phones run, so the iPhone gets it free. Redo: the fix is in Android-only code (Health Connect, Android notifications, the keyboard, the back button, the Wear OS watch, Kotlin), so the iPhone needs its own version. Check: shared code that may behave differently on an iPhone (big text, sideways, scrolling, sounds, the app in the background, permissions, sharing, backup, purchases, dates, links, the launch screen), so test it on an iPhone. The tag comes from the files the fix touches (and the iPhone parity list of shared files that switch on Android), else from its words.

Open items: 244 shared, 22 redo, 53 check. This page lists the redo and check items, in queue order.

## Redo on iPhone (22)

### Phone app

**Gym tab and shop** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 7 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Android-only: notification | to fix | R-880 |

**Start screen** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 33 | Splash screen blends with the gym logo | touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt | to fix | F261, O-31 |
| 34 | MettleUp logo and gym logo together at launch | touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt | to fix | F262, O-32 |

**Active workout** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 198 | Exercise search at the largest text: only half the first result shows with the keyboard open | Android-only: keyboard | to fix | F336 |

**Across the app** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 251 | Some tests pass while the feature is broken. | touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | B-04 |
| 253 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | touches Android-only apps/mobile/android/app/src/debug/AndroidManifest.xml | to fix | A-44 |

**Notifications and pop-ups** (3)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 256 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WorkoutLive.kt | to fix | B-23 |
| 259 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | touches Android-only apps/mobile/android/app/src/main/java/com/forgeai/app/MainApplication.kt | to fix | D-67 |
| 304 | Automatic payment reminders | Android-only: reminders | to fix | F271, O-26 |

**Sign-in and joining** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 307 | One QR code on the door for check-in and install | Android-only: Android | to fix | F273, O-39 |

### Watch app

**Watch workout** (8)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 60 | Watch: steps on the left, heart rate on the right | Wear OS watch app: the Apple Watch needs its own version | to fix | F247, O-03 |
| 61 | Watch: ask for the drop set right after the main set's effort | Wear OS watch app: the Apple Watch needs its own version | to fix | F248, O-04 |
| 62 | Watch: an extra 'Next exercise' screen needs a tap before the member can log the first set of a new exercise | Wear OS watch app: the Apple Watch needs its own version | to fix | R-873 |
| 63 | Untrue privacy and deletion lines in the member app made true (owner-approved words), the target box line shortened... | Wear OS watch app: the Apple Watch needs its own version | in progress | R-910 |
| 65 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. | Wear OS watch app: the Apple Watch needs its own version | to fix | D-88 |
| 221 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-47 |
| 222 | The watch keeps the last heart rate when the sensor says off-wrist. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-80 |
| 223 | Start-up recovery ignores a rest that ended seconds before. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-100 |

**Watch and phone link** (4)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 64 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-73 |
| 66 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Wear OS watch app: the Apple Watch needs its own version | to fix | D-54 |
| 67 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Wear OS watch app: the Apple Watch needs its own version | to fix | A-58 |
| 275 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Wear OS watch app: the Apple Watch needs its own version | to fix | B-22 |

## Check on an iPhone (53)

### Phone app

**Plus and the coach** (7)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 6 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | mostly shared, but also touches Android-only apps/mobile/modules/forge-billing/android/src/main/java/com/forgeai/billing/ForgeBillingModule.kt | to fix | R-870 |
| 9 | MettleUp Plus can be bought on iPhone with Apple's in-app purchase, so the Plus/Basic split can go on for iPhone... | may differ on iPhone: Plus | in progress | R-899 |
| 11 | Plan page feel fixes found on iPhone that apply to both phones (free-month badge, what happens after the free month... | may differ on iPhone: iPhone | in progress | R-906 |
| 200 | Coach screen at large text: the question box and two buttons are cut off | may differ on iPhone: large text | to fix | F333 |
| 201 | The coach mic works only while held, which a screen reader cannot do. | may differ on iPhone: screen reader | to fix | C-99 |
| 260 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | may differ on iPhone: Plus | to fix | B-25 |
| 261 | MettleUp Plus is built but its launch rules were never decided and written down. | may differ on iPhone: Plus | to fix | A-40 |

**Profile, history and progress** (5)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 8 | iPhone 'Take a photo' with no camera (the simulator) shows the no-camera line instead of closing the app (slice 1 of... | may differ on iPhone: iPhone | in progress | R-881 |
| 15 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt | to fix | D-38 |
| 219 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. | may differ on iPhone: screen readers | to fix | C-95 |
| 305 | Member photo required, face check only warns | may differ on iPhone: photo | to fix | F272, O-38 |
| 311 | Member profile shows if the member uses the app | may differ on iPhone: installed | to fix | F268, O-23 |

**Settings, backup and erase** (5)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 10 | App Store iPhone pictures: 8 real iPhone captures with no Demo data bar (record message, lift chart and muscle map... | may differ on iPhone: iPhone | in progress | R-902 |
| 13 | The backup never stops silently: waiting changes send after a sign-in, the status tells the true reason, the sign-in... | may differ on iPhone: backup | in progress | R-942 |
| 214 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/Bridging.kt | to fix | D-51 |
| 264 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | mostly shared, but also touches Android-only apps/mobile/android/wear/build.gradle | to fix | A-38 |
| 269 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | A-27 |

**Across the app** (23)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 16 | Money and weights are rounded in many places with different rules instead of one formatter. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLog.kt | to fix | A-32 |
| 19 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/MainActivity.kt | to fix | C-32 |
| 25 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLog.kt | to fix | D-32 |
| 26 | Members can share the gym's own workout plans outside the gym with no gym check. | may differ on iPhone: share | to fix | A-71 |
| 43 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | mostly shared, but also touches Android-only apps/mobile/android/app/build.gradle | to fix | C-68 |
| 46 | A watch update prompt hides after Back and leaves no lasting sign. | may differ on iPhone: update prompt | to fix | A-65 |
| 52 | On every page the last button and row scroll fully clear of the phone's bottom bar, with the round Help button on or off | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | R-934 |
| 57 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchScreens.kt | to fix | C-17 |
| 58 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt | to fix | C-90 |
| 204 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | may differ on iPhone: share | to fix | B-27 |
| 209 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt | to fix | A-36 |
| 210 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | may differ on iPhone: read out | to fix | C-31 |
| 215 | Phone, watch, older phones and the server talk without telling each other their versions. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt | to fix | C-46 |
| 217 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | D-48 |
| 255 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | to fix | B-16 |
| 257 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | mostly shared, but also touches Android-only apps/mobile/modules/forge-billing/android/build.gradle | to fix | A-31 |
| 262 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | to fix | A-39 |
| 263 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | touches apps/mobile/src/tracker/components/WorkoutPrefsCard.tsx (switches on Android: rest-alert-settings) | to fix | B-11 |
| 267 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | mostly shared, but also touches Android-only apps/mobile/android/wear/build.gradle | to fix | D-28 |
| 270 | Small rules and helpers are copied by hand into several files and have drifted apart. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/Bridging.kt | to fix | D-36 |
| 272 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | touches apps/mobile/src/tracker/components/RestTimerBar.tsx (switches on Android: rest-alert-settings) | to fix | B-09 |
| 273 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | mostly shared, but also touches Android-only apps/mobile/android/app/src/main/AndroidManifest.xml | to fix | D-47 |
| 274 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. | may differ on iPhone: midnight | to fix | D-84 |

**Notifications and pop-ups** (4)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 20 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | to fix | D-57 |
| 28 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. | touches apps/mobile/src/shop/noticeAlertsRun.ts (switches on Android: reminders-and-gym-notices) | to fix | A-69 |
| 212 | Each alert sets its own sound, vibration, channel importance and watch buzz. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/AlertRing.kt | to fix | C-27 |
| 213 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | may differ on iPhone: screen reader | to fix | C-58 |

**Sign-in and joining** (5)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 30 | iPhone: the old sign-in behind "Used MettleUp before?" got no answer in 15 seconds | may differ on iPhone: iPhone | to fix | F335 |
| 38 | Reinstalling the member app: the older of two same-name app entries shows 'Possible duplicate' with Remove older one... | may differ on iPhone: installing | in progress | R-914 |
| 39 | A new member who scans the gym's QR joins that gym first, verifies once with WhatsApp after joining, and is never... | mostly shared, but also touches Android-only apps/mobile/android/app/src/main/res/xml/forgeai_backup_rules.xml | in progress | R-917 |
| 41 | A fresh install opens the normal welcome unless the gym link was tapped just before it; pulling down on the Gym tab... | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/** | in progress | R-966 |
| 44 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | to fix | D-50 |

**Active workout** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 199 | Largest text: the "We added the exercises from your last empty workout" note pushes the reps box and tick below the bottom bar | may differ on iPhone: Largest text | to fix | F337 |

**Gym tab and shop** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 306 | Start with Google only and hide the Gym tab for people without a gym | may differ on iPhone: Google sign | to fix | F263, O-37 |

### Server

**Server** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 179 | Invite links have no iPhone path that keeps the gym. | names iPhone | to fix | D-91 |

### Website and store listing

**Website and store listing** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 195 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | names Apple | to fix | A-16 |
