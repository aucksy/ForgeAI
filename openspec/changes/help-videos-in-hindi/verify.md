# Verify: help-videos-in-hindi (R-1334)

Fresh verifier, 25 Dec 2026, on commit 21bd08546. The code, the tests, the flows and the pictures were opened and read. Every phone run used made-up links; nothing is live.

Short names for the proof:

- **Android** = part u1131g on e3d14c913, green: default 51756687267, owner phone setting 51756714892. Flow `apps/mobile/qa/uat-gym-tab-join.yaml`, pictures rel-r1131g-*.
- **iPhone** = trial ios-r1131-gym on e3d14c913, green: 51756730761. Flow `apps/mobile/qa/ios-gym-tab-join.yaml`, pictures ios-r1131g-*.
- **CI** = run 51764013594 on d5edab5e5, green. No file in apps, packages, deploy, scripts or .github changed after it.
- **rules** = `test/lib/helpVideos.test.ts` (38 tests); **store** = `test/lib/helpVideosStore.test.ts` (33); **places** = `test/lib/helpVideoPlaces.test.ts` (20, a check of the source text).
- After e3d14c913 the only app source change is the order of one test link in `_layout.tsx`.
- "Code level" = tests and code reading only; not seen on a phone.

## Scenarios

| Scenario | Proof | Result |
|---|---|---|
| no internet at the first start | Code level: store "broken or missing gives no link", "a failed ask keeps the place, and the come-back 30 seconds later fills it". On the first page the kept place is an invisible gap at the end of the page until she leaves it (see the notes) | PASS |
| the address answers with empty links | rules "keeps two good links, and two empty ones"; store "no link: the place stays until the page is left; the next time there is no row and no place". Both flows, links off: no row on "My membership" | PASS |
| a link is taken away | store "a link taken away is saved as empty, and the next run offline shows none", "keeps the links it took, and has the new ones at its next focus". Both flows: links off, the row is gone when the tab opens again | PASS |
| a late answer | Code level: store "keeps the links it took, and has the new ones at its next focus" | PASS |
| a new person after the sign-in page | Code level: places "first page: a new person’s phone asks after the page is drawn, one time"; the row's first draw reads the links already in the store (useHelpVideoLinksWelcome) | PASS |
| the first page, first open, links live | Code level: store "first open, links live: the place is kept from the first draw, then the row stands in it". The invisible row has the same words, so the same size. A test build never asks, so no phone run shows this; look at it when the links are live (task 5.5) | PASS |
| the first page, no link | Code level: store "no link: the place stays until the page is left; the next time there is no row and no place"; places "the invisible place of the first page is hidden from touch, the screen reader and the phone tests" | PASS |
| the address is not live yet | Code level: store "404 with nothing kept: no link", and "404: the kept links stay, and the fault is in the log" | PASS |
| a broken answer | Code level: store "%s: the kept links stay, and the fault is in the log" (404, 500, not JSON, a missing value), "a body that never ends stops after 5 seconds" | PASS |
| a link that is not YouTube | Code level: rules "a link that is not https YouTube becomes empty, and the other link stays"; store "a link that is not YouTube is dropped with a warning, and the other one stays" | PASS |
| offline later | Code level: store "no internet: the kept links stay, one quiet line", "is in the store before the ask ends". What YouTube says offline is YouTube's own page | PASS |
| few asks | Code level: store "3 places give 1 ask", "none for 60 minutes after a good answer", "after a failure: none at 29 seconds, one at 30 when a place gets the focus", "after a failure: one at 30 seconds when the app comes back, never for the notification shade" | PASS |
| no ask during a workout | Code level: store "none while a workout is open, also one that only hydrate finds", "none with no place in focus" | PASS |
| an older app version | The changed files: under deploy/ only one line in the help check's list (NO_HELP_SCREENS); no server answer and no database file changed | PASS |
| a tap with the YouTube app | Seen: the device logs of both Android runs show the youtu.be link opening the YouTube app after the tap, and the app comes back. Missing: that the SAME page shows with what she typed. The flow opens Help again by a link when the row is not there, and types nothing before the tap. No tap was run on an iPhone | OPEN |
| the phone closed the app meanwhile | Missing: any test or run of this. `test/onboarding/heldAppResume.test.ts` is about a waiting WhatsApp message, not about a video. By the code the gym's code is kept 7 days and is taken only later | OPEN |
| the YouTube app is not installed | places "checks the link before it opens it, and says so when nothing can open it" only reads the source text. Both Android phones had YouTube. Missing: a run without it (the browser opens), and the message | OPEN |
| dark and light | Seen, letters whole and both lines easy to read: Android light (00, 0a, 0b, 1, 2c, 3, 4, 5), Android dark (5b, 6, 6b), iPhone dark (00, 0a, 0b, 1, 2c, 3, 5, 6, 6b). Missing: an iPhone picture on the light look; the run was all dark | OPEN |
| the screen reader name | rules "are exactly those of the plan"; places "is the app’s LinkRow with a play sign, a test name and both lines in its spoken name"; LinkRow sets that name and the role button. No voice was heard | PASS |
| the Gym tab with no gym | Pictures 0b on all three: one row under the join card. Remembered gym, code level: places "Gym tab with no gym: after the join card, before the perks" | PASS |
| the page after a QR scan | Pictures 2c on all three: the last thing, under the main button and "Join later" (the words of a number verified a moment ago). Not verified, and no row on the verified look, code level: places ""Join <gym>": the last thing, under "Verify later", never on the verified look" | PASS |
| the number is not on the list | Pictures 3 on all three: under "Skip for now" with the right words. "Could not find", code level: rules "yes for the number form, for "not on the list" and for "could not find"" | PASS |
| one title for a number that is not on the list | Pictures 1 (which gym: join words), 4 on Android (not verified: join words), 5 and 6 (not on the list: the other words) | PASS |
| the My membership card | Pictures 4 on Android and 5 on all three. "Could not find her" and "No plan yet", code level: rules "yes: %s" (6 answers). No rule about online joining stands before the row | PASS |
| a member with a plan | Code level: rules "no: %s" (running, coming and ended plan, a pass, both waiting requests) | PASS |
| under 18 | Code level: no row rule reads the age; rules "promise nothing about the desk and use no banned word" | PASS |
| a new member | Pictures 0a on all three: directly under the body-part card; "Routines" under it in the owner setting and iPhone pictures | PASS |
| a saved routine, short layout | Code level: places "stands under the body-part card, or under the two buttons of the short layout, never with an open workout" | PASS |
| a followed or trainer's plan | BodyPartCard.tsx, slim card: the button stands beside its row. bodyPartCardHelp.test.ts, 31 Dec 2026, draws the card (red on the code before the repair, green after it) | PASS |
| the first finished workout | rules "a finished workout hides it, also while more workouts come"; the workout is saved before the open workout ends. Missing: a phone run that finishes a first workout and looks at the tab, also for the flash | OPEN |
| a new phone with old workouts | rules "no workout: waits while the old ones come, else shows"; places "draws nothing until the count is known, and reads the "still coming" mark before the count" only reads the source text. Missing: a run of a sign-in that brings old workouts back | OPEN |
| a workout is open | Code level: rules "an open workout waits, whatever the count"; places "no workout page names a video row" | PASS |
| find the videos later | Pictures 6b: heading, line and both rows under "Send". The grey line in Settings, code level: places "the row in Settings has the grey line only with a link" (no picture of the Settings list) | PASS |
| only one link is there | Code level: places "the Help section: no link gives nothing, one link gives one row"; each row draws only with its own link | PASS |

## Neighbours ("still works", one for each row of the impact map)

All test files named here are green in CI. Only `r1057SignIn` was edited (the new stand-in name).

| Scenario | Proof | Result |
|---|---|---|
| still works: the first page | Pictures 00 on all three: sign-in buttons, "I am under 18" and the other ways in order, the row last. signFirst, r1057SignIn, laterNoteToast, restoreGate; places "first page: the last thing under the sign-in buttons, not on the restore screen and not on "Try again"" | PASS |
| still works: joining by QR | Both flows, step 7: the gym's link opens "Join <gym>", "Verify later" goes on, the main button joins. The welcome after a scan on a new phone, code level: joinQuiet, joinQuietLateName, joinQuietNetBack, heldAppResume, r1059JoinVerified | PASS |
| still works: joining from the Gym tab | Pictures 0b, 7; both flows, steps 1 to 4 and 7. "Gym added you" and "Recommend", code level: r1060GymDoor, pendingGymDoor | PASS |
| still works: Find my gym | Pictures 1 and 6; both flows, steps 1 and 6. The WhatsApp wait, code level: r782ConnectGym | PASS |
| still works: verify and not on the list | Pictures 3; both flows find "Become a member" and "Ask the desk to add me", and "Skip for now" goes on. verifyShows, comeBack, r1055ComeBack | PASS |
| still works: the membership card | Pictures 4 and 5. Plan, waiting request, renew or pause, code level: membership, r966MembershipRecheck; the change only adds the row | PASS |
| still works: the Workout tab order | Pictures 0a. Code level: f438PlanB, f438RoutinesFirst, f438Neighbours, f438SwitcherBottom | PASS |
| still works: Help and feedback | Pictures 6b: the box, "Send", the rows, then "Your questions" (iPhone). feedback, helpHistory, releaseA, iphoneSettings | PASS |
| still works: erase and backup | Code level: eraseCoverage, backupCoverage; the key is not in KEPT_META_KEYS. See the notes for the copy in memory | PASS |
| still works: the trainer's video | Code level: gymWod "opens only https YouTube links"; trainerVideo.ts and the exercise page are not changed | PASS |
| still works: test builds and the privacy list | store "each workflow that makes a test build has the stand-in, and app.json has none", "a store build has no stand-in"; r1057SignIn; apps/dashboard/test/legal/dataFlows.test.ts | PASS |

## Tasks still open

| Task | What is missing | Result |
|---|---|---|
| 5.2 | the landing phone round; it still runs | OPEN |
| 5.4 | the live read of https://app.mettleup.fit/api/videos: the server part is not deployed | OPEN |
| 5.5 | both live links, the right video behind each, and the under-18 words of the join video | OPEN |

## Notes: where the text and the app differ a little

- "no internet at the first start" says no empty space. On the first page the place of the row stays kept (an invisible gap at the end) until she leaves it. The scenarios of the first page and design D3 want this; the two texts should agree.
- "still works: erase and backup": the erase removes the saved copy, but the running app keeps the links in memory until it is closed. They are public links with no member data.
- After a QR join with a number verified a moment ago, the second button says "Join later", not "Verify later". That was so before this change.
