# Change 360: MettleUp's own questions

Read together with the generic list (`~/.claude/skills/change-360/QUESTIONS.md`). These apply only to MettleUp
(phone app, watch app, owner dashboard, website, admin panel). Owner, 18 Nov 2026: generic questions stay global;
"if you have already custom questions for this project, that can go just for this project".
Answers: the change card `docs/changes/R-<n>.json` (template `docs/changes/_TEMPLATE.json`; the CI card check reads it) and, for the Full lane, the design note `docs/designs/R-<n>.md`. One card, never two.
Map: docs/system-map/ (features.json, surfaces.json, findings.jsonl); search it, never read it whole.
Bugs that reach the owner or a gym after a change: one line each in docs/ESCAPES.jsonl (date, id, what was seen,
which gate should have caught it, the check added). Framework: No Gaps v3 (owner, 27 Nov 2026; iPhone added
30 Nov 2026).

Machine lines (the change-360 hook reads these four; keep the wording):
- iPhone app: yes
- Phone app folder: apps/mobile/, packages/
- Parity list: docs/ios/PARITY.yaml
- iPhone release gate: scripts/ci/ios_gate.py

## Who and where
M1. [F] Which roles: member, gym owner, desk staff, trainer, solo user, admin (Control Room), website visitor?
M2. [F] Which surfaces: phone app on Android, phone app on iPhone, watch app, owner dashboard, website, admin panel,
    Play listing, App Store listing?
M3. Is it Free or Pro for the gym? Does a member of a Free gym ever see a Pro-only thing?
M4. Does it show only when its switch is on (gym setting, admin switch, feature flag)? Nothing switched off appears.

## Gym data and privacy
M5. [F] Could one gym see another gym's members, money or numbers? Is every new query scoped to the gym?
M6. Does testing need real member data? Only Crispy Curves (standing yes); every other gym only through its
    support window.
M7. Does any member or gym data go to an AI? Never through the free Gemini key.
M8. Could a shared picture or public number reveal a member's body weight, money or health?

## Money
M9. Does it touch the trial, the founding price, Pro, Play Billing or payments? Payments stay in test mode until he
    says "payments live".

M21. [F] For every way money arrives (desk cash, UPI, payment link, join page, shop, Play, MettleUp's own
    billing): what happens when it arrives twice, late, after the thing was cancelled or done another way, or in
    test mode? Who is told, and do dues, Today, receipts, Expenses and the AI Assistant all agree? A test payment
    never makes a real plan, receipt or alert.
## Time and data the way his members have it
M10. [F] Midnight India time, a Monday, the 1st of the month, a workout that crosses midnight.
M11. His phone size, the largest display size and font size 2.0, 360 dp width. On iPhone: the small SE
     (375 x 667 points) and the Pro Max (440 x 956), normal text and the largest accessibility text, light and dark.
M12. About 500 past workouts; long exercise and gym names; Hindi and Hinglish text.

## Phone and watch
M13. Only with a connected Wear OS watch (no watch = nothing watch-related shows)? Watch closed, out of range,
     older watch version, watch app not installed? On iPhone there is no watch app today: nothing watch-related
     shows on an iPhone (no pairing card, no "open on watch", no watch tips).
M14. Does the phone's change need a watch change to match (and a watch release on Play)?

## Words
M15. [F] Every word a member, owner or visitor reads: member-words pass, banned words for members (volume, PR,
     session), Hindi lines read aloud by Aakash, an in-app What's new line and a Play "What's new" line.
M16. Does any wording name another gym software? (Never.)

## Release and records
M17. [F] Which Maestro UAT flows cover it (happy, negative, regression, settings, interruptions, edge, time,
     phone+watch, upgrade), on Android AND on iPhone? An Android-only flow names its iPhone twin, or says
     "Android only" and why. A red test must mean a real app bug.
M17b. Every failed proof run named on the card gets one `run_faults` line (R-874): `{"run", "flow", "fault": "app"
     or "test", "why"}`. "test" = the test script was wrong (a wrong tap, a missed step, a screen guessed), not the
     app. card_check.py refuses an entry without all four. Before a whole run, run the changed flows alone first:
     iPhone `ios.yml only=<names>` (flows_to_check.py `--ios` prints them), Android `qa-device.yml only=<parts>`.
     Write flows from the screen trees in the run's artifact (iPhone `trees/`), with the shared `step-*.yaml` steps.
M18. Admin panel change: an ADMIN_NEWS entry. App change: the What's new draft.
M19. Which tracker rows (OWNER-INBOX backlog, Claude's tasks) change status?
M20. Open testing first; production about 3 days later, only with his yes. On iPhone: TestFlight first, then the
     App Store with phased release on, only with his yes.

## iPhone
The general iPhone questions are group O in QUESTIONS.md; these are MettleUp's own. Apple's rules a change can break:
APPLE-REVIEW-CHECKLIST.md in the change-360 skill folder.
M22. [F] What is this change's iPhone tag (shared, check, redo, iphone-only, none), and does the card's tag match
     the machine tag? A redo names its line in docs/ios/PARITY.yaml and its iPhone answer.
M23. [F] Does anything hidden on iPhone become reachable again? Today these are hidden on iPhone: Google sign-in,
     buying Plus, the find-a-gym card (R-715). A hidden thing reached by a new link, a deep link, a notification,
     a What's new line or a search result is a fail.
M24. [F] Does it touch the rest timer, a sound, a buzz or a workout alert? Then the card's real-iPhone list gets:
     "phone locked 90 s mid-rest: does the alert sound and buzz?" and "silent switch on: does the alert still
     reach the member the way the setting promises?". The simulator cannot prove either.
M25. [F] Do the iPhone screens use any word that only fits Android: Android, Google Play, Play Store, Wear OS,
     APK, Health Connect, back button, notification channel, "Google sign-in"? The iPhone word scan fails on each.
M26. Does it add or change a join, invite or QR link? Until the iPhone app has verified links (Associated Domains
     plus the apple-app-site-association file on app.mettleup.fit and forgeai.aakashpahuja.in), every such link
     on an iPhone opens the website. The website page must work on its own for an iPhone visitor, and say how to
     get the iPhone app.
M27. Does it add a permission, a background mode, a sign-in way, a payment or a store-listing line? Then read
     APPLE-REVIEW-CHECKLIST.md and answer every line it wakes up. Every iPhone purpose line must match
     docs/designs/R-716-permission-facts.md and every plugin that writes a line must give the same text (R-716).
     The AI coach is off, so the microphone line leaves voice typing out; if the coach comes back, add it.
M28. Does it depend on the app running in the background (a timer, an upload, a reminder)? On iPhone the app is
     paused a few seconds after the member leaves it. The card says what the member sees when they come back, and
     which part only a real iPhone can prove.
