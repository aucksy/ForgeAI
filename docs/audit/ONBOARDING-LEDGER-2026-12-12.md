# Onboarding screen ledger: approved prototypes vs origin/main (12 Dec 2026)

Owner, 12 Dec 2026: "Please ensure you analyze the latest onboarding prototype to ensure nothing is missed out. And
if you're still able to find gaps that needs to be filled in, do take care of those as well."
Read-only. Code read at origin/main 979de15ee. No app code changed. For builders: file names are fine here.

## Sources (latest versions, checked today)

| What | Link / version | Note |
|---|---|---|
| Member prototype | https://claude.ai/artifact/WbAp9WdZUZLZuVCBKPsfan v1796836800-d909 (9 Dec 22:50 IST) | Approved 9 Dec 22:47 ("go with what we have"). Uses the SECOND `SC` block; v2.3 splice removes `verify` after `joinW` in A, B, C, D, F, M, O and `findFound` in G, P. |
| Admin prototype v2 | https://claude.ai/artifact/PAd5tJdW2WAWs6CgtFzekt v1796923599-4758 (10 Dec 17:26 UTC) | His "Yes, all 3" (10 Dec night) on its 3 decisions. Flows, bell, Today, Enquiries, Gym details, decline, renew. |
| Add member redesign | https://claude.ai/artifact/QYEyDKkuCn2yVWExTL9DPc v1796926077-5d22 ("Add member: redesign (11 Dec)", 10 Dec 18:07 UTC) | NEWER than admin v2. His "I'm good with it" + "Yes, go live" 11 Dec. It replaces admin v2's one-page form with a step form. Built as R-978 (live), gaps in R-995. |
| Join screen board | https://claude.ai/artifact/6Zbu6QLj7Qc8EdMXGBv5ju (Quiet.dc.html + QuietIphone.dc.html) | His pick 6 Dec 12:09 "Quiet list". iPhone rules: Apple hides name -> name sheet; number pad has no Done key. |
| Later owner decisions | docs/CLAUDE-NOTES-ARCHIVE.md "10 Dec 2026 night: he approved admin prototype v2 decisions" | (1) joining a gym needs a checked number, "Verify later" only for non-gym browsing; (2) member receipt has no UPI ID; (3) declined member gets a kind standard line. |

Status words: **BUILT-SAME**, **BUILT-DIFFERENT** (what differs is said), **MISSING**. "Outside" = a screen outside
the app (Play, WhatsApp, a web page); its row says what OUR side must do.

## Table 1. MEMBER prototype, screen by screen

Scenario families: QR (A, B, C, D, D2, F, M, O), iPhone (P, I), no QR (G, K), return (H, L), edge (E, N).

| # | Prototype screen (key words, buttons) | Scenarios | What origin/main does today | Status | Card |
|---|---|---|---|---|---|
| M1 | desk: gym poster, "Scan with your phone camera / Get the MettleUp app / Tap Join", "Or type gym code" | A B C D D2 E M P I | Admin poster (JoinCode.tsx, R-782); words match the prototype's "today" poster | BUILT-SAME | R-782 (done) |
| M2 | waInvite: desk's WhatsApp "Join <gym> in the MettleUp app ... Tap to join: app.mettleup.fit/j/<code> ... verify this number with one WhatsApp message" | F | Admin "Invite members" WhatsApp exists; the message text is the older one (no "verify this number" line) | BUILT-DIFFERENT (words) | no card |
| M3 | QR / invite opens Google Play straight away (no web page in between); Play keeps the gym code | A B C D D2 F M | deploy/panel/appLink.js: /j/<CODE> on Android still shows the gym link page; its button opens the app or Play with the referrer. App reads the referrer (installReferrer.ts) | BUILT-DIFFERENT (extra page; approved 6 Dec to skip it) | no card (083-MISS "Card C") |
| M4 | appStore: QR on iPhone opens the App Store straight away; gym code lost | P | APP_STORE_URL empty -> "iPhone app coming soon" page. Switch exists (wrangler var) | MISSING until iPhone app is public | no card |
| M5 | link (back-up page): "Join <gym> on MettleUp", "Join in the app", Hinglish button; iPhone: "iPhone app coming soon" | O I | gymPage.js / join.html (R-911) | BUILT-SAME (prototype's own note: add "Notify me on WhatsApp" later for iPhone) | R-911 (done) |
| M6 | signFirst: logo, gym face, "Sign in to join <gym>", "Your workouts are saved to your account...", 18+ and terms tick, Continue with Google (+ Apple; Apple first on iPhone), "Lost access to your old account? Use your phone number" | ALL except E, I | Fresh install with a gym code opens GymFirstJoin.tsx (R-917, 5 Dec): "Join <gym>", one "Your name" box, Optional features (3 switches), 18+ box, Join gym. No sign-in first. Google exists only under "Other ways to start" (WelcomeGoogle.tsx). No Apple code anywhere. No "Lost access" link. String "Sign in to join" in no file | MISSING | no card (083-MISS "Card A"/"Card B") |
| M7 | signFirst offline: "You're offline", "Start a workout now", "Try again"; later sign-in saves the workout | N | Nothing: no offline state on any first screen; "You're offline" / "Start a workout now" in no file | MISSING | no card |
| M8 | joinW (Quiet list): gym logo, "Join <gym>", "Verify your membership and get MettleUp Plus free while your plan is active."; Name row (First + Last, "From your Google account. One letter is fine for the last name."); Phone +91 ("Use the number you gave the gym. Your gym sees your name."); "Additional benefits" one switch + "Review benefits" (3 switches, small print, leaderboard line); "Not your gym? Other ways to start"; button "Join and verify with WhatsApp", link "Join now, verify later" | A B C D D2 F G M O P | GymFirstJoin.tsx: one name box, 3 separate switches ON by default under "Optional features", separate verify screen after join (verify-gym.tsx, "Verify your gym membership"). "Additional benefits", "Review benefits", "Join and verify" in no file. Last name box exists nowhere in the app | BUILT-DIFFERENT (old R-917 screen; 2 steps not 1; one name box; no single benefits switch) | no card |
| M8a | joinW, verified state (G, P): "Membership verified. MettleUp Plus is free while your plan is active.", phone row locked "Verified", button "Join <gym>" | G P | find-gym.tsx "You are a member of <gym>" -> InviteScreen join card | BUILT-DIFFERENT (separate "found" screen; prototype v2.3 removed it) | no card |
| M8b | joinW "Join now, verify later" | QR family | gymFirst.ts / VerifyMembership.tsx "Verify later" joins with an unchecked number. **Owner decision 10 Dec: joining needs a checked number; "Verify later" only for browsing.** So the prototype link itself is retired | CONFLICT (see section 4) | R-978 note "member-app slice", no card |
| M9 | joinSwitch: "Joining as <name> Change", "You're in Iron Den now. Switching takes you out of Iron Den on this phone.", "Switch to <gym>", "Stay at Iron Den" | E | gymFirst.ts + app/_layout.tsx "Switch to" / "Stay at" (R-917) | BUILT-DIFFERENT (old R-917 terms block; then a second verify step) | no card (F324 backlog) |
| M10 | wa: WhatsApp to MettleUp "MettleUp code 482913. After you send this, go back to the MettleUp app." | all verify paths | phoneSignIn / gymFirst WhatsApp hand-off; phoneInbound.js | BUILT-SAME | R-658 (done) |
| M11 | checking: "Checking your number… This takes a few seconds." + "Start again" | all verify paths | WaCheckWaiting.tsx: "Checking your number", then "We have not got your message yet" + "Open WhatsApp again" | BUILT-DIFFERENT (extra slow state; fine, keep) | R-876 |
| M12 | opening: "Opening <gym>…" then Gym tab | A B C E F H L O P | BrandOpening.tsx; lands on Gym tab (audit N6: not on Workout) | BUILT-SAME | none |
| M13 | gym (active plan): Gym header, My membership "Monthly Gold, Ends ... days left", Pause my plan, Check in, Message your gym, Bring a friend | A F O P G | MembershipCard.tsx, gymTab.ts | BUILT-SAME | none |
| M14 | gym (no plan): "No plan yet", "<gym> has no plan for you on record. Ask the desk.", "Become a member" (only when the gym takes members online) | C | membership.ts "No plan yet"; "Become a member" on the card only via the not-on-list path | BUILT-DIFFERENT (check the button shows on the no-plan card) | R-950 (partly) |
| M15 | gym (not verified): "Unlock MettleUp Plus free / Verify with the phone number you gave <gym> ... / Verify with WhatsApp" | joinLater path | VerifyMembership card, older words; "Unlock MettleUp Plus" in no file | BUILT-DIFFERENT (words) | no card |
| M16 | notOnList: header "Verify your membership", "Your number is not on the list", number + Change, "New here? Become a member. Already a member? Ask the desk to add this number.", Become a member, Contact the front desk (WhatsApp) / Call the front desk / none, "Skip for now"; under 18: no Become a member | D D2 | frontDesk.ts + VerifyMembership.tsx; under18 hides Become (notOnListButtons) | BUILT-SAME | R-950 (in 0.83.0) |
| M17 | waDesk: WhatsApp to the GYM's number, "Hi <gym>, please add my number ... Name: First Last, Number" | D2 (and B renew) | frontDesk.ts message; uses the gym phone set in setup | BUILT-SAME (but name is one box in the app, so "First Last" is whatever was typed) | R-950 |
| M18 | jp1 join page step 1: First name, Last name (both needed, from the profile), "Mobile number ✓ Number verified" locked, Gender (skip) | D | join-online.html: First/Last, "Number verified", Change number | BUILT-SAME | R-950 / R-513 |
| M19 | jp2 plan + start date; joining fee only when the gym set one | D | join-online.html + selfJoin.js | BUILT-SAME | R-513 / R-950 |
| M20 | jpPhoto: "Add a photo of your face" Recommended, Take / Gallery / Skip, "Only <gym> sees your photo..." | D | join-online.html photo step | BUILT-SAME | R-950 |
| M21 | jp3: summary, How you pay (gym setup: card+UPI / UPI ID only / none), "18 or older: confirmed in the MettleUp app", health tick, "By sending, you agree to <gym>'s rules", Send / Send and pay | D | join-online.html: "18 or older: confirmed" present | BUILT-SAME | R-950 |
| M22 | jpDone + payPage: "Sent to <gym>", pay now / UPI ID + "I have paid" / pay at desk; gym payment page or UPI app | D | join-online.html, joinPay.js, pay.js ("I have paid", UPI ID) | BUILT-SAME | R-950 |
| M23 | gym, waiting: "Waiting for <gym> to confirm", "You paid..." / "Pay at the desk on your first visit..." | D | frontDesk.ts waitingTitle + joinWaitingFrom | BUILT-SAME | R-950 |
| M24 | notif: "Welcome! You are a member now. Your <plan> plan starts on <date>." Tap -> Gym tab active | D | migration 0147 sends it on Make member | BUILT-SAME | R-950 |
| M25 | gym, plan ended: "Your plan has ended", "Renew my plan" sheet (plan, Pay now / Pay at the desk, "No joining fee"), "Take back my request", Contact the front desk | B | planRequest.ts, renewPay.ts, PlanEndsCard / MembershipCard | BUILT-SAME | R-950 |
| M26 | gym door (no gym): "Join your gym", "Verify with my phone number", Scan QR, Type a gym code, "With your gym in the app" 3 perks, "No gym? ... Recommend MettleUp to my gym" | G K | JoinGymCard / connect-gym.tsx: "Connect your gym ... Keep every MettleUp Plus feature" (audit N8), Find my gym, Scan, Type code; Recommend exists in recommendGym.ts | BUILT-DIFFERENT (words, perks list, button order) | no card |
| M27 | setup1 / setup2: Kilograms or pounds; Goal and experience; "Start training" | G K | WelcomeScreen.tsx steps ("Step 1 of 3", includes a name step) | BUILT-DIFFERENT (3 steps not 2; name step) | R-696 (waiting) |
| M28 | findNone: "Your gym is not on MettleUp yet", Recommend MettleUp to my gym, Try another number, Not now, "Everything else works without a gym" | K | "We did not find your number at a gym on MettleUp" + "Set up the app" / "Try another number" (audit N3) | BUILT-DIFFERENT (reads as a failure; no Recommend) | no card |
| M29 | accountFound: "Welcome back, <name>", "Your 212 workouts, your profile photo and your membership at <gym> come back", Bring back my workouts / Not now | H | restoreAsk.ts + RestoreChoiceHost.tsx "We found your MettleUp account" / "Bring back my workouts" (after Google or phone sign-in) | BUILT-DIFFERENT (reached from "Other ways to start", not from the first screen; gym comes back only if phone matches; photo F325) | F325 (backlog) |
| M30 | restoring: "Bringing back your backup…" | H L | welcomeStart.ts | BUILT-SAME | none |
| M31 | verify (recover mode): "Use your phone number / Use the number you verified on MettleUp before..." | L | "Used MettleUp before? Bring back your workouts" -> WelcomePhone.tsx phone sign-in finds the account by number | BUILT-DIFFERENT (entry is not "Lost access..." on the sign-in screen) | R-998 (iPhone only) |
| M32 | recoverAsk: "Check it's you", first name on the account, "3 tries a day", "We also send an email to the old address" | L | Nothing: phone proof alone opens the account; no question, no email to the old address | MISSING | no card |
| M33 | recoverPick: "Pick your new sign-in", Google (+ Apple on iPhone) | L | Nothing | MISSING | no card |
| M34 | numberTaken: "This number is on another account", "Sign in with that account" / "Use another number", "You are still in <gym>" | M | Nothing: no app message; server rule for one number = one account is R-808 (0143 written, NOT applied) | MISSING | R-808 (waiting, on hold) |
| M35 | workout tab: "We set you up as New to lifting and Build muscle ... Open Profile / Got it"; Start empty workout | A ... | StraightInNoteCard.tsx; 4 cards stack (audit N5) | BUILT-SAME (prototype says Workout tab is simplified) | R-934 / N5 |
| M36 | profile: name, "Your gym", "What your gym sees" (same 3 switch names), "Ways back into your account" (Google · email; Phone · verified / "Add a phone number"; "If you lose one, the other gets you back in") | all | ProfileCard.tsx (phone row from R-966), settings/gym-sees.tsx exists; "Ways back into your account" in no file | BUILT-DIFFERENT (no two-keys block) | no card |
| M37 | gymSees: "What your gym sees", 3 rows with one-line captions, "The same 3 names as on the join screen" | settings | app/settings/gym-sees.tsx + termsReask.ts words | BUILT-SAME (check names match the new join screen once built) | R-908 (done) |
| M38 | signin "Keep your workouts safe" (backup sign-in after "Verify later") + skip sheet + Profile "Back up your workouts" card | (LATER in G; NEW on gym "Verify later" paths) | BackupReminderCard.tsx, backupWords.ts ("Back up now"); R-942 | BUILT-DIFFERENT (sign-in-first makes this mostly unneeded; keep the reminder for N offline) | R-942 |
| M39 | start "How do you want to use MettleUp?" | none (marked LATER) | Not built | MISSING by design (LATER) | none |
| M40 | intro1 / intro2 / welcomeToday / todayPhone / todayNotFound / joinToday / connect / camera | Z only (today's app, for comparison) | Exist today (IntroSlides.tsx, WelcomeScreen.tsx, connect-gym.tsx, PosterScanner) | Not part of the target; the new first screen must REPLACE the welcome for QR arrivals | n/a |
| M41 | Prototype menu "Phone: iPhone" + iPhone sign-in (Apple first, Apple hides name -> name sheet) | P, any on iPhone | No Sign in with Apple; no name sheet | MISSING | no card (083-MISS "Card B") |

## Table 2. ADMIN prototype v2 (+ the 11 Dec Add member redesign), screen by screen

| # | Prototype screen (key words, buttons) | Scenarios | What origin/main does today | Status | Card |
|---|---|---|---|---|---|
| D1 | Main: bell panel "Your gym": "Riya Sharma asked to become a member and paid online", "Karan ... to collect at the desk", "Aman Verma joined your gym in the MettleUp app. No membership yet", renew paid, "paid ₹2,000 in the app for his dues. Receipt made · Nothing to do" | A B J R H | Bell exists (bellGroups.ts, alertInbox.ts); being redesigned (Do now / Today / History) | BUILT-DIFFERENT (new bell design pending) | R-1007 (waiting) |
| D2 | N2 Today: "Joined online · 2 waiting" cards; "Requests from the app · 1 waiting" | A B R | JoinedOnlineCard on Today | BUILT-SAME (shape) | R-950 / R-978 |
| D3 | N3 Enquiries: Waiting / Done / Declined tabs, rows "Joined online · Paid · Approve" / "Not paid yet" / "Web page · Call back" | A B X | Enquiries.tsx; Decline tab added by R-978 | BUILT-SAME (check a "Declined" tab exists, R-978 hides Mark lost on requests) | R-978 (done) |
| D4 | A1 request, paid in app: Mobile "Checked on WhatsApp", plan, Payment locked "UPI, in the app", "Check that ₹4,500 shows in your bank or UPI app, then approve", Decline left, "Add member, ₹4,500 paid in the app" | A | R-978 one member form (step form per the 11 Dec redesign) | BUILT-DIFFERENT (step form, the newer approved design; 10 small gaps) | R-978 (done) + R-995 (waiting) |
| D5 | A2 member page: toast "Riya is a member now. We sent her a message in the app.", Membership card with "Went to <UPI ID> Desk only", "Receipt IT-0142 · in her app", Send receipt on WhatsApp, Print | A B | MemberDetail + "Went to" (R-978). "Receipt · in her app": receipts in the member app are NOT built | BUILT-DIFFERENT (no in-app receipt; R-995 item 1 "Saved" screen) | R-995; in-app receipt: no card |
| D6 | A3 / B4 receipt WhatsApp: "Hi Riya, thank you for joining ... We received ₹4,500, paid by UPI in the app. Your receipt IT-0142: mettleup.fit/r/7KQ2" (no UPI ID) | A B | WhatsApp receipt exists (no reference, no UPI ID) | BUILT-SAME (check the receipt link) | R-978 |
| D7 | B1 request, not paid: discount ₹/%, Received now, Paid by, Pay the rest by + "In 3 / 7 / 15 days", "If they use the MettleUp app, the app reminds them too", "Still due", "Add member, ₹2,000 still due" | B | R-978 step form with pay-by day | BUILT-SAME (per redesign) | R-978 |
| D8 | B2 cash / C1 UPI / D1 part payment / E1 confirm nothing paid | B C D E | R-978; R-995 item 3 (cash still shows reference + Pay online box) | BUILT-DIFFERENT (small) | R-995 |
| D9 | X-Decline: confirm, 3 reasons, team-only note, money tick, member gets a kind standard line | X (any request) | R-978: Decline asks first, reasons, note; server file 0153 returns a declined flag. Member app does NOT read it (no "joinDeclined" in apps/mobile) and still shows the wrong "different number" line | BUILT-DIFFERENT (desk done; member side MISSING) | R-978 desk; member side no card |
| D10 | SP1 same person: "Rahul Sharma already has this number", "Same person, link them" | SP | R-978 (box under the number; redesign wants a full step, R-995 item 2) | BUILT-DIFFERENT | R-995 |
| D11 | J1 Members list + J2 "Add to list": app member who joined with no membership | J | R-978 one form on "Add to list" | BUILT-SAME | R-978 |
| D12 | R1 renew request paid online -> approve | R | R-950 renew pay + desk approve; "Received now / Paid by" on Renew | BUILT-SAME | R-950 |
| D13 | H1/H2 dues paid in the app -> receipt made, nothing to do | H | memberPay.ts / pay.js dues | BUILT-SAME (check "Receipt made · Nothing to do" bell words) | R-950 |
| D14 | S1-S3 ONE Gym details page: name, logo, phone (+ WhatsApp switch), address, map pin, timings, UPI ID, Join online switch, web page with preview | S | Separate Settings > Gym details, Branding, Timings, Web page; phone step from R-950. UPI ID stored twice. No "Join online" switch | MISSING (slice 2) | no card |
| D15 | G2/G3 "The money has not come" (said UPI paid but not in bank) | G | Not built | MISSING (slice 3) | no card |
| D16 | K0/K1/K3 walk-in / link bell (person used the join link at the desk) | K | Not built as drawn | MISSING (slice 3) | no card |
| D17 | P2 family on one phone (two members, one number) | P2 | Duplicate number blocks the save; check-in takes the oldest member | MISSING (slice 3) | no card |
| D18 | U2 staff rights: desk may Decline, owner voids | U | auth/permissions.ts STAFF_MAY | BUILT-SAME | R-978 |
| D19 | Audit card / Gaps section | - | Its gaps are rows D14-D17 here | - | - |
| D20 | Set up your gym ticks (new gym) | new gym | R-1000 (ticks per gym) and R-1001 (sign-in code message with address) | BUILT (live per his 12 Dec yes) | R-1000, R-1001 |

## Table 3. GAPS neither prototype covers (a real first member or first gym would hit them)

| # | Gap | Who | Mark |
|---|---|---|---|
| G1 | **No Sign in with Apple.** Apple rule: an app that offers Google sign-in must offer Apple too, so sign-in-first on iPhone cannot pass review without it | iPhone member | blocks |
| G2 | **Sign-in-first with no Google account on the phone** (cheap Android phones, work phones, children's phones). Prototype has only Google/Apple. Need a phone-number sign-in on the same screen | member | blocks |
| G3 | **Google sign-in has no cloud test past the 18+ tick** (audit N4). The new first screen would rest on an untested button | member | blocks if broken |
| G4 | **Under 18 at sign-in.** Prototype hides "Become a member" for under 18 but sign-in itself needs "18 or older". A 16-year-old member of the gym has no way in at all | member | blocks |
| G5 | **Recycled phone number** (Indian operators reissue numbers). Scenario M assumes the other account is hers. A stranger's old account on her number: she must not see or recover it. Recovery question (M32) is the only guard and it is not built | member | blocks (privacy) |
| G6 | **Gym with no plans, or Join online off, or no gym phone.** "Become a member" must hide; "Contact the front desk" hides when no phone; then notOnList has only "Skip for now". Needs one kind line ("Ask at the front desk") so it is not a dead end. Server has `joinOpen` but no "Join online" switch for the owner (D14) | member + new gym | confuses |
| G7 | **Offline after sign-in but before join** (WhatsApp sent, no signal to check). Prototype covers offline only at first launch | member | confuses |
| G8 | **WhatsApp not installed, or a different number on WhatsApp than the SIM.** Verify assumes WhatsApp on this phone with this number | member | blocks |
| G9 | **Declined member in the app.** Desk side done (R-978); the app shows the wrong "your gym has a different number" line | member | confuses |
| G10 | **Join screen while the "join another gym" pop-up or new-terms screen is up** (F348, C-69): two full screens fight | member | blocks |
| G11 | **QR joiner lands on the Gym tab, no way to train** (audit N6); and **no first routine for a gym member with no assigned plan** (N7) | member | confuses |
| G12 | **Same person, second sign-in way** (Google on one phone, phone number on another) makes two records (R-808 on hold, R-914 slice 2) | member | blocks (looks like lost workouts) |
| G13 | **Large text / small phone**: join button below the fold on the current join screen; the Quiet list must keep the button above the keyboard (iPhone board rule) | member | confuses |
| G14 | **Hindi / Hinglish** in the app's new sign-in and join screens: the link page has Hinglish, the app has none planned | member | cosmetic |
| G15 | **New gym's first day**: set-up checklist not on Today (N9), nine equal steps (N10), import guesses plan length (C-15), join code has no wrong-try limit (A-61) | new gym | confuses / blocks (C-15, A-61) |
| G16 | **Member receipt in the app** ("Receipt · in her app") is promised on the desk screen but not built | member | confuses |
| G17 | **iPhone keeps no gym code** (P): the phone-number find is the only route; if her number is not on the list she lands on "No gym found" though she scanned a real gym's QR | iPhone member | confuses |

## 4. Conflicts between the prototypes and later owner decisions (newer wins)

| # | Conflict | Older | Newer (wins) |
|---|---|---|---|
| C1 | "Join now, verify later" on the join screen | Member prototype v2.3 (6-9 Dec) | Owner 10 Dec night, decision 1: joining a gym needs a checked number. Remove the link from the join screen; keep "Verify later" only for non-gym browsing |
| C2 | Desk "Add member" as one long page | Admin prototype v2 (10 Dec 17:26 UTC) | "Add member: redesign (11 Dec)" step form, approved 11 Dec ("Yes, go live"), built as R-978 |
| C3 | After Approve: straight to the member page with a toast | Admin v2 (A2) | Redesign shows a "Saved" screen first (R-995 item 1). Still open: needs his pick |
| C4 | Member sees "Paid by UPI" with the UPI ID? | Member prototype B renew line, admin v2 A2 "Went to" | Decision 2: UPI ID desk only; member receipt never shows it |
| C5 | Declined member | Member prototype has no decline screen | Decision 3: kind standard line, no reason. Needs a member screen (no prototype picture yet) |
| C6 | "18 or older" ticked once at sign-in vs join page | Member prototype jp3 says "confirmed in the MettleUp app" | Fine IF the app's sign-in carries the tick; today the tick is on GymFirstJoin, so the page claim holds only after the new first screen keeps it |
| C7 | "Verify membership" bottom sheet / separate verify step | R-917 build (5 Dec) | Member prototype v2.3: one join screen does both |

## 5. Proposed build order (cards). Android first, iPhone after. No two builders share files.

| Order | Card | Screens (Table 1/2 rows) | Files it owns | Notes |
|---|---|---|---|---|
| 1 | **ON-A Sign in first (Android)** | M6, M7, M29 entry, M36 two-keys block | onboarding/components/WelcomeScreen.tsx, WelcomeGoogle.tsx, new onboarding/components/SignFirst.tsx, onboarding/welcomeStart.ts, cloud/account*.ts (Google only), app/_layout.tsx first-screen routing, components/settings/ProfileCard.tsx | Includes G2 (phone sign-in on the same screen), G3 (a cloud Google test with a test account or a mock), G4 under-18 path, offline (N) |
| 2 | **ON-B Quiet list join + verify in one step (Android)** | M8, M8a, M8b (no "verify later" for joining), M9, M15, M26, M28, M27 name step | onboarding/components/GymFirstJoin.tsx (replace), onboarding/gymFirst.ts, gymFirstApi.ts, shop/VerifyMembership.tsx, shop/InviteScreen.tsx, shop/joinName.ts, app/find-gym.tsx, app/verify-gym.tsx, app/connect-gym.tsx, components/settings/JoinGymCard.tsx | Starts after ON-A merges the routing (shares _layout.tsx otherwise). Absorbs R-696 (First + Last name). Keep R-950 files (frontDesk.ts) untouched |
| 3 | **ON-C Member side of decline + no-plan card** | D9 member half, M14, G6, G9 | shop/membership.ts, shop/MembershipCard.tsx, shop/frontDesk.ts | Small. Reads 0153's flag. Can run in parallel with ON-B (different files) |
| 4 | **ON-D Links skip the gym page (Android)** | M3, M2 invite words | deploy/panel/appLink.js, worker.js, gymPage.js, apps/dashboard invite WhatsApp words | Server-only; parallel with ON-A/B |
| 5 | **ON-E One number, one account + recovery** | M32, M33, M34, G5, G12 | supabase/migrations (0143 family), cloud/phoneAccount.ts, onboarding/phoneSignIn*.ts, new recover screens | Needs R-808 off hold (his call) and a privacy line. After ON-A |
| 6 | **ON-F iPhone: Sign in with Apple + name sheet + App Store link** | M41, M4, G1, G17 | native Apple sign-in module, cloud/apple*.ts (new), ios config, APP_STORE_URL var | After ON-A/ON-B land; R-998 (iPhone returning member) merges into it or lands first |
| 7 | **ADM-1 R-995 design gaps** | D4, D5, D8, D10 | apps/dashboard member step form | Already carded; needs his pick on C3 |
| 8 | **ADM-2 One Gym details page + Join online switch** | D14, G6 owner side | apps/dashboard Settings/branding/timings/web page, a server change for the switch | Admin slice 2 |
| 9 | **ADM-3 Money has not come, walk-in link bell, family phone** | D15, D16, D17 | apps/dashboard, check-in lookup by number | Admin slice 3; family phone needs its own design check |
| 10 | **ON-G In-app receipt** | D5, G16 | shop/ receipts (new), server read | After ADM-1 |
| 11 | **REL Design ledger release check** | process | scripts/ci release check | 083-MISS "Card D": a tag is refused while a screen approved for that version has no built card |

Parallel safe pairs: ON-A with ON-C, ON-D, ADM-1, ADM-2. ON-B waits for ON-A's routing change.
