# Review: onboarding-signup-fixes (change 1a)

Reviewers: goldfish-critic (fresh, read-only, 17 Dec 2026 ~21:30) and goldfish-promises (result below when it lands).
Each finding has the plan's fix. "Fixed in" names the file of this change that now holds it.

## goldfish-critic

Verdict: not ready to build. Two of the owner's bugs would come back, one case was built on behaviour that cannot
happen, and the Play link switch could block Android members at the gym QR.

### SERIOUS (suspected): the Play link switch and the TestFlight limit

- `deploy/panel/appLink.js:15` and `wrangler.jsonc:79` say the Android Play switch stays off "until app 0.83.0+ is the
  production Android app"; `appLink.test.mjs:256-259` pins it off. No task reads the public Play version or checks a
  normal member can open the listing. Releases so far go to Play internal testing. If the public listing is older or
  closed, every Android scan ends on a dead or old Play page, and in-app browsers lose the fallback page.
- iPhone: the TestFlight tester limit 5 -> 1,000 is only a question. The 6th iPhone member would see "This beta is full".
- Fix: a gate task before the Worker deploy reads the Play production version and track, and the TestFlight limit; the
  switch flips only when both pass; the test is updated. Fixed in: tasks.md 4.0, 4.1; design.md D12; proposal Q1.

### A (hurts a person)

- A1 F397 cause was wrong (proven by code). The gym-colour redraw does not fire during sign-up (`gymTheme.ts:130, 211,
  236-238`; no gym link before the proof). Real cause: Google sign-in marks the account signed in
  (`accountStore.ts:216`) before its reads finish (`:222`); the welcome draws the join screen at once
  (`signFirst.ts:120`, `WelcomeScreen.tsx:956-963`); the join screen reads the name once (`JoinQuiet.tsx:144-146`);
  the name arrives later (`WelcomeScreen.tsx:1024-1026`) and is ignored. The Google stand-in sets both together, so
  every test flow passed. Fix: the join screen takes a name that arrives later while the member has not typed; a test
  whose fake sign-in sets the account first and the name after. Fixed in: design.md D1, tasks.md 1.1, proposal Root
  cause F397.
- A2 "carries on from the step left" cannot happen (proven). Back or "Verify later" drops the held join and the saved
  WhatsApp step (`joinVerified.ts:41`, `gymFirstApi.ts:486-496`); `resumeHeld` restores as a welcome join
  (`gymFirstApi.ts:463`) but the invite screen shows the waiting card only for app joins (`InviteScreen.tsx:225`) and
  drops it on close (`:279-285`); the invite screen's name read has the same timing bug (`InviteScreen.tsx:110-125,
  325, 333`). Fix: the pending gym card resumes the join screen with the saved name and number, and the WhatsApp step
  only while its saved check is still open. Fixed in: design.md D10, tasks.md 1.9, gym-tab-door spec.
- A3 F405 family incomplete (proven). Still the old word: `join-online.html:170, 372, 392, 483`;
  `WhatsAppVerify.tsx:58-63, 108, 215, 235`; `ForgotPin.tsx:270`; `changeNumber.ts:21, 28`; `hinglish.ts:200-217`.
  Task 3.3's test only checked listed keys. The summary said "Verifying your number…" for the panel while the design
  table said "Verifying your message…". The panel e2e specs assert old words: `e2e/r448-uat` (346, 365, 382, 421,
  429), `r658-uat` (67, 71), `r658-life-uat` (35, 37), `whatsapp-code-uat` (214, 236), `whatsapp-verify-uat` (186,
  301), `r653-*`. Fix: a scan test over the whole files (not listed keys), every line above in the words table, the
  e2e specs updated in the same commit. Fixed in: design.md words table, tasks.md 3.2-3.4.
- A4 the Gym section loading gate does not hold: Shop part may open first and the 4-second cap runs out unseen; one
  shared store never resets; hours, "Message your gym" and Diet plan still pop in; switched-off cards must report
  ready; start point undecided. Fix: the gate is per gym and per visit of the Gym part, starts when the Gym part
  draws, includes hours, "Message your gym" and Diet plan, and a card that does not fetch reports ready on first draw.
  Fixed in: design.md D9, tasks.md 1.8.
- A5 help article says "unlock MettleUp Plus" for everyone; iPhone members read help (lock L8). Fix: the help line
  names no tier ("verify your gym membership to unlock what your gym gives you"). Fixed in: tasks.md 1.12.

### B (words, tidy-up)

- B1 the backup note can be wrong: the flag is set at the 20-second cap but sign-in continues
  (`gymFirstApi.ts:665-671`). Fix: the note shows only when the sign-in itself ends in failure. Fixed in: D6, 1.5.
- B2 "Opening WhatsApp" phase: iPhone's "Open in WhatsApp?" prompt keeps the app inactive, not background; Android
  without WhatsApp opens a browser. Fix: inactive counts as left; the browser case keeps today's "Open WhatsApp"
  return path; the scenario is reworded to what can pass. Fixed in: D4, member-signup spec, 1.6.
- B3 "No new design" doubtful (empty Gym tab layout changes). Decision: the change reuses existing cards and one text
  link; it stays "No new design", and the critic's point goes to the owner summary as a named change he approves.
- B4 Who sees what, iPhone QR row contradicted the iPhone spec. Fixed in: design.md Who sees what.
- B5 Hinglish twins read "check ho raha hai" and "check ho gaya". Fix: exact lines in the words table. Fixed in: 3.2.

### C (later)

- C1 logo offer fires only when the phone's summary closes; a watch-finished workout never offers. Fix now: the bump
  happens when a finished workout is saved (any source), not on the summary unmount. Fixed in: D7, 1.7.
- C2 cards hidden at zero opacity are read by TalkBack. Fix now: hidden cards also get
  `accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"`. Fixed in: 1.8.

Not read by the critic: finish.tsx, GymIconOffer.tsx, MembershipCard.tsx, VerifyMembership.tsx in full, the system map.

## goldfish-promises

### SERIOUS / A

- P1 (proven) Sending iPhones to the TestFlight link breaks our own store rule: docs/ios/APP-STORE-LISTING.md:124-130
  "Until all three are done, the iPhone build goes to INTERNAL TestFlight only"; none of the three is built. The public
  link carries iPhone 0.83.0 (older than sign-in required and Apple sign-in). TestFlight builds expire after 90 days.
  Apple rule 2.2: test builds may not be given "in exchange for compensation" (members pay the gym; suspected). Fix: no
  TestFlight redirect; iPhone keeps today's page until APP_STORE_URL is set; owner question Q1 with A/B and my pick.
  Fixed in: design.md D12, gym-join-link spec, tasks.md 4.1, proposal Q1 and L2.
  OWNER DECISION, 17 Dec 2026 (proposal Gate): he overrides this finding. iPhones go to the TestFlight public link until
  the App Store; the 3 items move to the backlog (F439) as App Store blockers; he accepts the 90-day limit. The store
  note docs/ios/APP-STORE-LISTING.md now says so. Remaining safety in the plan: the link is set only after a build
  with this change passes Beta App Review (task 4.3), the tester limit is his question 1, and P3 applies again
  (task 3.4). The payment point (rule 2.2): the app itself is free and members pay the gym, not Apple or us for the
  app; low risk, accepted with his decision.
- P2 (proven) The iPhone heading "unlock every MettleUp feature" and lead "free" promise what does not exist:
  memberPlan.ts:23, iPhone answers "everything open" while IPHONE_PAYMENTS_LIVE is off; plusWords.ts:5 rule. Today's
  iPhone lead (JoinQuiet.tsx:312) is already false. Fix: iPhone "Verify your gym membership" / "Link the app to {gym}
  with one WhatsApp message." Fixed in: design.md D3, member-signup spec, proposal summary.
- P3 TestFlight is not in the privacy notice. Applies again after his 17 Dec decision. Fixed in: tasks.md 3.4.

### B

- P4 (proven) Android Chrome QR scans lose the web "Become a member" page (a money path; JOIN_PAY live). Fix: named
  as a removal and owner question Q3 (my pick yes: the app's own "Become a member" opens the same page); in-app
  browsers and iPhone keep the page. Fixed in: proposal Removals and Q3, design.md D12, gym-join-link spec.
- P5 (proven) Help text named "MettleUp Plus" for all and promised the Apple name. Fix: "The join screen asks you to
  verify your gym membership. If Google or Apple shared your name, it is filled in." Fixed in: tasks.md 1.12.
- P6 (proven) The website says the iPhone app is "coming soon" (get-app.html:7, member-site/index.html:276,
  home/index.html:784). No longer contradicts the plan: iPhone keeps the page (P1 fix). No change.
- P7 (proven) Missing boxes: phone ProfileCard.tsx:634; names edit-profile.tsx:374, InviteScreen.tsx:393,
  find-gym.tsx:338, WelcomePhone.tsx:396; the test read a fixed list. Fix: boxes added; the test walks all .tsx.
  Fixed in: design.md D8, tasks.md 1.6, member-signup spec.

### C

- P8 (proven) Old word also in helpArticles.js:237 and privacy.body.html:183, :188 (and line 237's "not online" is false
  while JOIN_PAY is live). Fix: added to the words table and task 3.2.
- P9 (suspected) Removing "Used MettleUp before?" may cut old phone-number accounts. Fix: still-works scenario and UAT
  step for the restore screen's phone button (SignFirst.tsx:449). Fixed in: member-signup spec, design impact map,
  tasks.md 5.1.

Personal data: nothing new reaches the server; the pending gym now keeps the typed name on this phone only (never the
number). Money: no money taken; only P4. Words for his yes: "unlock MettleUp Plus" and "{gym} members get MettleUp Plus
free while their plan is active." (matches terms "at least 7 days after", terms.body.html:31): in the owner summary.

## member-words pass (17 Dec 2026, Gemini gemini-4-argon, style only; facts checked after)

Taken: Android lead says "gym plan"; iPhone lead "Send one WhatsApp message to verify your number and link the app to
{gym}."; the slow line names WhatsApp ("Still waiting for your WhatsApp message…") in the app, web page and panel.
Kept against Gemini: the owner's own heading "Verify your gym membership to unlock MettleUp Plus" (lock L4); "Join a
different gym" (matches the "Join {gym}" card); busy labels ending in "…" (standard pattern).
