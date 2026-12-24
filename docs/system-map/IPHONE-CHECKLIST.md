# iPhone checklist

Made 2026-12-24 by scripts/audit/fix_queue.py (R-706); never edit by hand. Target: the iPhone app ready by mid-December 2026.

Every open item in the fix queue gets one iPhone tag. Shared: the fix is in code both phones run, so the iPhone gets it free. Redo: the fix is in Android-only code (Health Connect, Android notifications, the keyboard, the back button, the Wear OS watch, Kotlin), so the iPhone needs its own version. Check: shared code that may behave differently on an iPhone (big text, sideways, scrolling, sounds, the app in the background, permissions, sharing, backup, purchases, dates, links, the launch screen), so test it on an iPhone. The tag comes from the files the fix touches (and the iPhone parity list of shared files that switch on Android), else from its words.

Open items: 292 shared, 30 redo, 79 check. This page lists the redo and check items, in queue order.

## Redo on iPhone (30)

### Phone app

**Active workout** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 1 | iPhone, live workout: typed numbers sit at the top of the KG and REPS boxes | Android-only: Android | in progress | F472 |
| 273 | Exercise search at the largest text: only half the first result shows with the keyboard open | Android-only: keyboard | to fix | F336 |

**Plus and the coach** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 7 | The Plus plan check runs before the phone's data is ready at app start | Android-only: Android | in progress | F462 |

**Notifications and pop-ups** (5)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 14 | iPhone members get gym alerts | Android-only: Android | to fix | F444 |
| 36 | A push company that does not answer holds no other pop-up up (F562) | Android-only: push | in progress | R-1232 |
| 338 | Phone and watch notifications and reminders are posted from several services and no test posts one and reads back its words, lock-screen content... | touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WorkoutLive.kt | to fix | B-23 |
| 341 | Crash reporting covers only the JavaScript side and sends only when online, and its alert ignores repeats, so native and offline crashes are missed. | touches Android-only apps/mobile/android/app/src/main/java/com/forgeai/app/MainApplication.kt | to fix | D-67 |
| 386 | Automatic payment reminders | Android-only: reminders | to fix | F271, O-26 |

**Gym tab and shop** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 20 | The app finds a person's membership in the gym lists by itself and offers, by notification, to connect their gym... | Android-only: notification | to fix | R-880 |

**Sign-in and joining** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 67 | The phone's "Allow notifications" question comes right after the WhatsApp verify | Android-only: notifications | to fix | F450 |
| 389 | One QR code on the door for check-in and install | Android-only: Android | to fix | F273, O-39 |

**Start screen** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 75 | Splash screen blends with the gym logo | touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt | to fix | F261, O-31 |
| 76 | MettleUp logo and gym logo together at launch | touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt | to fix | F262, O-32 |

**Across the app** (3)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 330 | Some tests pass while the feature is broken. | touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | B-04 |
| 332 | MettleUp Preview test app for the owner's test phones | touches Android-only apps/mobile/android/app/build.gradle | in progress | R-1071 |
| 335 | Google Play rules (target version, unused permissions, Android 15 bars, outside update path, trader status) are not checked before release. | touches Android-only apps/mobile/android/app/src/debug/AndroidManifest.xml | to fix | A-44 |

### Watch app

**Watch workout** (10)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 120 | Watch: after a new suggested weight, the member can still set weight and reps | Wear OS watch app: the Apple Watch needs its own version | to fix | F585 |
| 121 | Watch: steps on the left, heart rate on the right | Wear OS watch app: the Apple Watch needs its own version | to fix | F247, O-03 |
| 122 | Watch: ask for the drop set right after the main set's effort | Wear OS watch app: the Apple Watch needs its own version | to fix | F248, O-04 |
| 123 | The watch's "needs MettleUp Plus" screen shows its whole message on every watch size and text size, and the locked... | Wear OS watch app: the Apple Watch needs its own version | in progress | R-730 |
| 124 | Watch: an extra 'Next exercise' screen needs a tap before the member can log the first set of a new exercise | Wear OS watch app: the Apple Watch needs its own version | to fix | R-873 |
| 126 | Screens hold the processor or screen awake and redraw too often, and battery use is never measured. | Wear OS watch app: the Apple Watch needs its own version | to fix | D-88 |
| 128 | No watch welcome screen; the watch card shows a big watch picture | Wear OS watch app: the Apple Watch needs its own version | in progress | F446 |
| 301 | Text is sized in fixed pixels or with a fake scaling test, so it ignores the person's bigger text setting. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-47 |
| 302 | The watch keeps the last heart rate when the sensor says off-wrist. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-80 |
| 303 | Start-up recovery ignores a rest that ended seconds before. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-100 |

**Watch and phone link** (4)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 125 | The watch keeps its own copy of set-entry rules (required weight, effort choices) instead of getting them from the phone. | Wear OS watch app: the Apple Watch needs its own version | to fix | C-73 |
| 127 | The watch keeps its own copies of phone settings and workout state with no sync rule, so switches and dedupe windows drift from the phone. | Wear OS watch app: the Apple Watch needs its own version | to fix | D-54 |
| 129 | The phone-watch link rests on assumptions (one install signal, the newest row, a counter that only rises) that break in real use. | Wear OS watch app: the Apple Watch needs its own version | to fix | A-58 |
| 357 | The watch app has almost no screen or service tests, so its buttons, taps, phone hand-off and sensors are never driven. | Wear OS watch app: the Apple Watch needs its own version | to fix | B-22 |

## Check on an iPhone (79)

### Phone app

**Gym tab and shop** (5)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 9 | Gym tab loads in pieces (QR check-in first, then Verify membership replaces it) | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F433 |
| 11 | Member gets no alert for a gym message, and the bell shows no count | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F436 |
| 28 | The Gym tab's kept membership copy is always the one the card shows (TF-121, offline declined card) | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | in progress | R-1121 |
| 31 | A news line under "Latest from your members" on Today can be removed (F588); the photo of a new member stays when... | may differ on iPhone: photo | in progress | R-1191 |
| 388 | Start with Google only and hide the Gym tab for people without a gym | may differ on iPhone: Google sign | to fix | F263, O-37 |

**Routines and plans** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 13 | Making a routine: a "Save" button, not only "Start" | may differ on iPhone: iPhone | in progress | F420 |
| 16 | A returning member sees the routines and the body-part start without scrolling | may differ on iPhone: scrolling | to fix | F458 |

**Profile, history and progress** (6)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 15 | Add member: "Photo (optional)" on the name step, with the member's own photo when they added one | may differ on iPhone: Photo | to fix | F453 |
| 21 | iPhone 'Take a photo' with no camera (the simulator) shows the no-camera line instead of closing the app (slice 1 of... | may differ on iPhone: iPhone | in progress | R-881 |
| 38 | Progress maths use fixed calendar windows and ignore the member's real training span (join date, partial weeks, long breaks, easy weeks). | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt | to fix | D-38 |
| 299 | Calendar day cells read their raw date ('2026-11-03') to screen readers, because each calendar builds its own label instead of one spoken-date helper. | may differ on iPhone: screen readers | to fix | C-95 |
| 387 | Member photo required, face check only warns | may differ on iPhone: photo | to fix | F272, O-38 |
| 393 | Member profile shows if the member uses the app | may differ on iPhone: installed | to fix | F268, O-23 |

**Settings, backup and erase** (6)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 17 | Privacy and legal words were written without checking where data really goes (backups, uploads, payment store), so they promise more than is true. | may differ on iPhone: backups | to fix | D-21 |
| 23 | App Store iPhone pictures: 8 real iPhone captures with no Demo data bar (record message, lift chart and muscle map... | may differ on iPhone: iPhone | to fix | R-902 |
| 29 | The nightly backup works again: its own 55 s limit, a one-pass copy, and the database's reason in the log (F463) | may differ on iPhone: backup | in progress | R-1122 |
| 294 | The app reads only its own switches, not the phone's notification, channel, Do Not Disturb or battery settings. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/Bridging.kt | to fix | D-51 |
| 346 | Nothing checks the apps' libraries for known security holes, so flagged spreadsheet, navigation, sharing and watch libraries ship. | mostly shared, but also touches Android-only apps/mobile/android/wear/build.gradle | to fix | A-38 |
| 351 | Backlog, feature list and planning notes are kept by hand and never re-derived from code and switches. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | A-27 |

**Plus and the coach** (8)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 19 | MettleUp Plus buying: four review points to fix before payments go live (split from R-633) | mostly shared, but also touches Android-only apps/mobile/modules/forge-billing/android/src/main/java/com/forgeai/billing/ForgeBillingModule.kt | to fix | R-870 |
| 22 | MettleUp Plus can be bought on iPhone with Apple's in-app purchase, so the Plus/Basic split can go on for iPhone... | may differ on iPhone: Plus | in progress | R-899 |
| 24 | Plan page feel fixes found on iPhone that apply to both phones (free-month badge, what happens after the free month... | may differ on iPhone: iPhone | to fix | R-906 |
| 84 | iPhone words about free MettleUp Plus follow Apple's rules | may differ on iPhone: iPhone | in progress | R-1063 |
| 276 | Coach screen at large text: the question box and two buttons are cut off | may differ on iPhone: large text | to fix | F333 |
| 277 | The coach mic works only while held, which a screen reader cannot do. | may differ on iPhone: screen reader | to fix | C-99 |
| 342 | Which features are free, Plus, gym member or Pro is decided in several places and no shared test checks who gets each lock. | may differ on iPhone: Plus | to fix | B-25 |
| 343 | MettleUp Plus is built but its launch rules were never decided and written down. | may differ on iPhone: Plus | to fix | A-40 |

**Across the app** (24)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 39 | Money and weights are rounded in many places with different rules instead of one formatter. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLog.kt | to fix | A-32 |
| 42 | 'Not now', 'Skip' and close on cards and offers hide them for good without saying where to find them again. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/MainActivity.kt | to fix | C-32 |
| 48 | Member choices (units, hidden exercises, machine steps, goals, snoozes, sharing) are read separately by each feature, so newer features miss them. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLog.kt | to fix | D-32 |
| 93 | Old paths (the ForgeAI app, the Drive restore) are retired by date without a plan for the people still on them. | mostly shared, but also touches Android-only apps/mobile/android/app/build.gradle | to fix | C-68 |
| 96 | A watch update prompt hides after Back and leaves no lasting sign. | may differ on iPhone: update prompt | to fix | A-65 |
| 110 | The check-in poster shows an iPhone how to get the app | may differ on iPhone: iPhone | in progress | R-1239 |
| 116 | Small controls and tappable rows are drawn as plain text with no shared tap-row or text-button style, so they do not look tappable. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchScreens.kt | to fix | C-17 |
| 118 | Screen text is typed in each screen instead of one shared word list, so the same thing has two, three or four names across screens and apps. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt | to fix | C-90 |
| 280 | At the largest text, page titles and tabs never split a word in the middle ("Exerci / ses", "Summar / y"): the word... | may differ on iPhone: largest text | in progress | R-985 |
| 284 | Save, start and share buttons each handle busy state on their own and no test ever presses them twice. | may differ on iPhone: share | to fix | B-27 |
| 289 | Dates and ages of readings are shown as day-and-month, time-only or raw day counts with no year or day, and a page's open line never refreshes. | mostly shared, but also touches Android-only apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt | to fix | A-36 |
| 290 | Results, errors and new answers appear without being read out (or are read out again every minute), because there is no shared announce line. | may differ on iPhone: read out | to fix | C-31 |
| 295 | Phone, watch, older phones and the server talk without telling each other their versions. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt | in progress | C-46 |
| 297 | Buttons and titles are fixed to one line, and no test renders them at big font on a narrow phone. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt | to fix | D-48 |
| 329 | Tests catch what you would find, and wrong tests stop costing hours | may differ on iPhone: permission | in progress | F406 |
| 337 | Tests always say yes and go forward; Cancel, Back, Not now and backing out are never pressed. | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | to fix | B-16 |
| 339 | Outside icons, pictures, sounds, code packages and Hevy pages are used without a register of where they came from and what their licence asks. | mostly shared, but also touches Android-only apps/mobile/modules/forge-billing/android/build.gradle | to fix | A-31 |
| 344 | The iPhone app is built on Android-only assumptions with no iPhone launch checklist. | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | to fix | A-39 |
| 345 | Phone tests never make a save, read or server call fail, so failed saves, load errors, empty pages and no-internet states are never seen. | touches apps/mobile/src/tracker/components/WorkoutPrefsCard.tsx (switches on Android: rest-alert-settings) | to fix | B-11 |
| 349 | Many screens and services have no test that runs them, only tests that look for words in the code, so breakage goes unseen. | mostly shared, but also touches Android-only apps/mobile/android/wear/build.gradle | to fix | D-28 |
| 352 | Small rules and helpers are copied by hand into several files and have drifted apart. | mostly shared, but also touches Android-only apps/mobile/android/wear/src/main/java/com/forgeai/wear/Bridging.kt | to fix | D-36 |
| 354 | The phone app's rules are tested as data but there is no rule that every screen, sheet, card and button is opened and pressed in a device test. | touches apps/mobile/src/tracker/components/RestTimerBar.tsx (switches on Android: rest-alert-settings) | to fix | B-09 |
| 355 | Taps and links are pointed at screens by hand, and nothing checks they open the place their words name. | mostly shared, but also touches Android-only apps/mobile/android/app/src/main/AndroidManifest.xml | to fix | D-47 |
| 356 | Tests wait on real time or read today's date, so they fail on slow machines or around midnight, or skip silently. | may differ on iPhone: midnight | to fix | D-84 |

**Notifications and pop-ups** (4)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 43 | Read marks, badges and tray pop-ups are set by side signals (background counts, pushes) rather than by the member actually opening the item. | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | to fix | D-57 |
| 50 | Notification channels and their words were set once and not updated as new kinds of pop-up were added to them. | touches apps/mobile/src/shop/noticeAlertsRun.ts (switches on Android: reminders-and-gym-notices) | to fix | A-69 |
| 292 | Each alert sets its own sound, vibration, channel importance and watch buzz. | mostly shared, but also touches Android-only apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/AlertRing.kt | to fix | C-27 |
| 293 | Undo bars and saved notes vanish on a fixed short timer, and one is hand-made, so screen reader users and slow readers miss them. | may differ on iPhone: screen reader | to fix | C-58 |

**Sign-in and joining** (19)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 52 | "Try again" after the WhatsApp step does nothing, even after the desk adds the member | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F400 |
| 53 | iPhone App Store review: 3 blockers are not built | may differ on iPhone: iPhone | to fix | F464 |
| 57 | After the email code, the member's name is not filled in | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F397 |
| 58 | Returning member: the second screen says "Verify your gym membership to unlock MettleUp Plus" | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F399 |
| 59 | No "Saving your workouts to this number" line after the WhatsApp step | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F421 |
| 60 | No flash of an "Open WhatsApp" screen after "Start verification" | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F422 |
| 61 | The gym logo pop-up never shows during sign-up | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F423 |
| 62 | Name, phone and email boxes offer the phone's saved details everywhere | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F427 |
| 63 | After a half-done sign-up, the Gym tab shows one join card, and the old returning-member path goes | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F437 |
| 64 | The "Start again" button moves under the member's finger on the WhatsApp waiting screen | may differ on iPhone: iPhone | to fix | F441 |
| 65 | After verifying, the member lands on the Workout tab, not the Gym tab | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F445 |
| 68 | "Verify with WhatsApp" shows at once what happens | may differ on iPhone: scrolls | to fix | F580 |
| 78 | A member who opens the app from a gym QR or link sees the new sign-in-first screen, not the old join form (part B: a... | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | R-1054 |
| 80 | Sign in with Apple on both phones, and sign-in first on iPhone, as in the approved prototype | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | R-1057 |
| 81 | The first screen: sign-in is required, no blank wait, and the gym link goes straight to the store | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | R-1058 |
| 88 | "Invite members" says how an iPhone member joins (TestFlight), and no longer "coming soon" | may differ on iPhone: iPhone | in progress | R-1193 |
| 94 | Whether someone is new is guessed from install or join dates, so long-time members get new-member treatment and new ones get upgrade notes. | touches apps/mobile/src/shop/gymReminders.ts (switches on Android: reminders-and-gym-notices) | to fix | D-50 |
| 275 | The word "Checking" on the phone number step should be "Verifying" (phone app and web) | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | F405 |
| 281 | Sign in first on Android: the first screen is 'Sign in to join <gym>' (or 'Get stronger every week') with Continue... | touches apps/mobile/src/app/_layout.tsx (switches on Android: gym-connect-onboarding) | in progress | R-1011 |

**Active workout** (2)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 274 | Largest text: the "We added the exercises from your last empty workout" note pushes the reps box and tick below the bottom bar | may differ on iPhone: Largest text | to fix | F337 |
| 283 | Approved exercise card layout for 0.85 (R-1020 card board O4/O5/O7): calmer top bar, card header, one-line totals... | touches apps/mobile/src/tracker/components/RestTimerBar.tsx (switches on Android: rest-alert-settings) | in progress | R-1047 |

### Admin app and HQ

**Admin: messages and alerts** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 133 | Admin app on an Android phone gets no alert for a new join | names iPhone | in progress | F434 |

### Server

**Server** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 249 | Invite links have no iPhone path that keeps the gym. | names iPhone | to fix | D-91 |

### Website and store listing

**Website and store listing** (1)

| # | What | Why | State | Sources |
|---|---|---|---|---|
| 270 | Words about which watch and phone apps exist are written by hand and not tied to what is really released. | names Apple | in progress | A-16 |
