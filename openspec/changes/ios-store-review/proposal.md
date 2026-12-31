# Proposal: the iPhone app passes Apple's review (change ios-store-review)

Card: R-1283. Tracker rows: F464 (parts 1 and 3; part 2 = R-1062, see question 1), T155 (part 4), F356 (part 5, added by the launch
blockers chat 21 Dec 2026), T55 (stale row, closed here). Source of the blockers: docs/ios/APP-STORE-LISTING.md
section 2 "BLOCKERS", docs/designs/R-1057.md sections 7.7, 8.1, 8.2, 8.5. Plan base: origin/main cad85052d (21 Dec 2026).

## Owner summary

**What you asked (your words, 21 Dec 2026).** "Prioritize to release the onboarding + workout journeys first so I can
launch the app." The launch check found that the iPhone app cannot go to Apple's review until these are fixed.

**My view, in 3 lines.**
1. Apple will refuse the app for two of the four (the "Delete my account" rule and full access for the reviewer), and
   the share picture is broken on every iPhone. Those three go in one change, both phones, one test round.
2. Account recovery by phone (R-1062) is not an Apple rule. It is a bigger feature with new screens and a live database
   switch. My pick: it gets its own change right after this one, so it does not hold up the review (question 1).
3. The iPhone restart after "Save to phone gallery" (F356) is not caused by our code: an iPhone system task causes it,
   and it was seen only on the test simulator. My pick: check it on a real iPhone first, build nothing yet (question 2).

**What changes for a member.**
- iPhone, account made with Apple: "Delete my account" now asks Apple to confirm (Face ID), then deletes the account
  AND removes MettleUp from her Apple ID's "Sign in with Apple" list. If Apple cannot be reached, the account is still
  deleted, and the app tells her where to remove the Apple link herself.
- Android, account that also has an Apple link (made on iPhone): the delete works as today, and the done message adds
  where to remove the Apple link (account.apple.com), because Android has no Apple sign-in.
- iPhone: a shared workout picture comes out at the size she picked (for example 1080 by 1350), filling the picture.
  Today it comes out 3 times too big with the workout squeezed into one corner. Android: no change.
- Under 18, both phones: the delete question also says Apple asks to confirm (Apple accounts on iPhone), and the Apple
  link is removed the same way. When she is signed out, the line no longer says "sign in on the phone you used before"
  (wrong since iPhone has its own sign-in). It says "We cannot delete your saved copy while you are signed out. Sign in
  so we can delete it, or write to us in Settings > Help and feedback." On iPhone it shows two buttons: "Sign in with
  Apple" and "Sign in with Google" (today the iPhone shows no button there).
- The "Erase everything" path in Settings > Your data gets the same Apple confirm and the same lines. There the Apple line is a
  notice that she closes, so that she has time to read it.

**What changes for Apple's reviewer (and Google's).** The reviewer joins the demo gym (code <demo gym code>) and types our review
number. Instead of "send a WhatsApp message" (impossible for a reviewer), the app shows a code box. The right review
code verifies the number. Only this one number gets the box, the app shows it only for the demo gym, and every use is logged
(no code in the log, kept 1 year; the privacy notice says so). A wrong code is refused; too many wrong codes pause the box. The review number
can never become a phone sign-in. Android shows the same box; telling Google Play's reviewer about it is a separate
follow-up row.

**What changes for the gym and HQ.** Crispy Curves (the demo gym) gets one list member, "Review Apple", with our review
number and a 10-year plan, so the reviewer's verify finds the gym. Nothing else changes in the panel or HQ.

**Before and after words (no new design: no new screen; see Gate).**
| Where | Today | After |
|---|---|---|
| iPhone delete question, Apple account | (only the delete line) | adds: "When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple"." (the erase and under-18 questions name their own button) |
| iPhone, Apple sheet closed at delete | (does not exist) | "We did not delete your account because you closed Apple's screen. To delete it, tap "Delete my account" again and confirm with Apple." |
| iPhone done line, Apple not reached | (does not exist) | adds: "We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple", then MettleUp, and stop using it." |
| Android done line, account with an Apple link | (does not exist) | adds: "Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple", then MettleUp, and stop using it." |
| Done line, login kept for a gym role | "Your Google sign-in stays because your gym uses it." | "Your sign-in stays because your gym uses it." |
| iPhone under-18 delete, signed out | "To delete your saved copy, sign in on the phone you used before, or write to us in Settings > Help and feedback." | "We cannot delete your saved copy while you are signed out. Sign in so we can delete it, or write to us in Settings > Help and feedback." + buttons "Sign in with Apple", "Sign in with Google" |
| Android under-18 delete, signed out | "Sign in once to delete your saved copy." | the same new line as iPhone; today's button |
| Verify step, review number only | "Open WhatsApp" button | "This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp." + box "6-digit review code" + button "Verify" (wrong code, paused, other gym and signed-out lines in design.md B3) |

**Who sees what** and **Other side**: design.md (copied there in full; 5 and 4 rows).

**Questions (my pick first).**
1. Account recovery by phone (R-1062). A: its own change, planned and built right after this one; the review goes in
   without it (my pick: Apple does not ask for it; it needs new screens with your design yes and the live switch-on of
   the R-808 server part, which would hold the review for days). B: in this change; the review waits for it.
2. iPhone restart after "Save to phone gallery" (F356). A: you check it once on your iPhone in the same TestFlight
   check (save a progress photo to the gallery, stay in Photos 1 minute, come back); build only if it restarts (my pick:
   iPhone's own task causes it and it was seen only on the busy test simulator; a blind fix cannot be proven). B: build a
   small memory fix now (free the full-size photo when the app goes to the background) and watch the nightly test.

**What only you can do (before the build can finish).**
- Apple Developer (simpleapps108 window): make one "Sign in with Apple" key for the app com.mettleup.app, then put the
  key file and its 10-letter Key ID into the "Add a key" box (APPLE_SIGNIN_KEY, APPLE_SIGNIN_KEY_ID). Without it the
  delete still works, but Apple's link is not removed, and Apple can refuse the app. About 3 minutes. After the deploy,
  a self-test on our server proves the key works with Apple; the new privacy words about Apple go live only after it says "ok" and an
  iPhone build with this change is on TestFlight.
- Pick a 6-digit review code and put it in the "Add a key" box as REVIEW_PHONE_CODE. You paste the same code into App
  Store Connect's review notes at submission.
- Your yes, naming it, for one live database change: a new table "review_number_uses" in the Cloudflare D1 database
  forgeai-web (the log of every review-code use). No member data.
- Your yes, naming it, for one clean-up while Apple reviews: if wrong codes pause the review code, we clear the wrong-code
  rows of the previous 24 hours from that same table, so that Apple's reviewer can go on. No member data.
- After the build: a 2-minute check on your iPhone (TestFlight): delete a test Apple account and see MettleUp leave
  iPhone Settings > your name > Sign-In & Security > Sign in with Apple; share one workout picture; join the demo gym
  with the review number and code. The App Store submission waits for this check.

## Mentor view

- Right problem? Yes for parts 1, 3, 4. Apple's guideline 5.1.1(v) says an app with Sign in with Apple must revoke the
  user's Apple tokens when the account is deleted; reviewers check it. Guideline 2.1 asks for full access to every
  feature: our gym verify needs a WhatsApp message from an Indian number, which no reviewer can send. T155 hits every
  iPhone member who shares a first workout, and the share picture is part of the launch journey.
- Simpler way for part 1 (taken): R-1057 planned to keep every member's Apple refresh token on our server (a new table,
  encryption, a retry list, an HQ list). Instead, the app asks Apple to confirm at the moment of delete (Apple's own
  sheet, Face ID) and our server swaps that one-time code for a token and revokes it at once. Nothing is stored, no
  database table, no retry queue, and it is what most apps do. Cost: one Face ID tap for an Apple member who deletes.
  Gap it leaves: an account deleted from Android or by email cannot revoke (no Apple sheet there); the app and the
  delete page then tell the member where to remove the link. That is rare (Apple sign-in exists only on iPhone).
- Simpler way for part 3 (taken): the review number is MettleUp's own WhatsApp business number (no real person can
  own it, nothing to configure), and the code box appears only when the server says "this is the review number".
- R-1062: not an Apple rule (checked: guidelines 2.1, 4.8, 5.1.1). It is the app side of R-808 slice 1, whose server
  part (migration 0143 and the phone-account function) is built and tested but not live, waiting for your "yes, R-808
  live" (T165). It needs new screens ("Add your phone number", the name question, where "lost access" starts), so a
  design yes, and it touches the sign-in screens that change 1a is rebuilding now. Recommendation: its own change,
  planned next (question 1).
- F356: the nightly iPhone test log names the task: "CABackingStoreCollect", an iPhone system (UIKit) task, outlived
  30 seconds while the Photos app was in front (ios.yml note, run 48081111780). MettleUp starts no such task (none of
  our iPhone packages calls it, checked). We cannot end Apple's task. Seen only on the CI simulator. Recommendation:
  real-iPhone check first (question 2).
- What we do not build: no stored Apple tokens, no HQ retry list, no Apple server-to-server notices, no new screens.
- Cost and risk: Full lane (login, member data). Three Worker routes in one new Worker file, one review route in the
  phone-code file, one D1 table, app changes in
  the delete path, the verify card and the share sheet. The changes that shared files with this one (1a, F396) are in the
  code now, so nothing waits (design.md "Shared files").

## Root cause

**T155, the iPhone share picture.**
- What went wrong: on iPhone the shared file was 3240 x 4050 pixels, with the workout only in its top-left part and 88% of it
  empty (trial run 47102381968, picture ios-58z-received-picture.png, read 3 Dec 2026; docs/changes/R-858.json, finding C).
  The iPhone part of the drawing library takes the asked size as screen points, not pixels (design.md C1). Android is right.
- Found by: our own reading of that file, not by a member. No member report is on record.
- Stage that missed it: tests and screen review, for the iPhone. Card R-858 said the picture "renders the same on the iPhone
  simulator", and the flow ios-share-r858 looked at the preview on the screen. The preview is right; only the file is wrong.
- Why: the trial copies the shared file out, but no step compares its size with the picked size. So a wrong file stays green.
- Why it then stayed open from 3 to 21 Dec 2026: the tracker row said "Fixed with T150" and no fix was on main
  (misses log, 21 Dec 2026).
- Gap type: CLAIM-WITHOUT-RUN (repeat): "the same on iPhone" was said from shared code, not from the file that a friend gets.
- Fix to that stage, in this change: test/tracker/exportSize.test.ts holds the file size for each picture size on 2x and 3x
  iPhones and on Android; the app writes a "[ForgeErr] share picture size" line when the file differs; task 6.7 opens the
  shared file itself and passes only at the picked size. For the whole type (a file that the app makes and hands to another
  app): the proof is the file, opened on each phone, never the preview.
- Proof that the fixed stage flags it: with the old size put back, 7 of the 17 tests in exportSize.test.ts fail (25 Dec
  2026). The old file, 3240 x 4050, fails the size check of 6.7. Still open: the iPhone trial with the new code (6.2).

**The two other blockers (not built yet, not a fault in something built).**
- Apple link at account delete: the rule was known and planned (R-1057 sections 7.7 and 8.1), but it stood only in the store
  listing file from 15 Dec 2026, with no tracker row until F464 on 21 Dec; stage: the split of the R-1057 plan; now tasks B1 and C1 to C8.
- Review number: the same cause and the same stage (R-1057 section 8.5, no tracker row until F464); now tasks B3, B4 and C9 to C13.

## Agreed-behaviour lock

| # | Agreed behaviour | His words / source, date |
|---|---|---|
| L1 | Deleting an account cancels the Apple sign-in at Apple (5.1.1(v)); always, also when the login is kept for a gym role | R-1057 sections 7.7 and 8.1, his plan go-ahead 14 Dec 2026 ("go ahead and follow the aisd framework and build it") |
| L2 | The delete never waits on Apple: if Apple cannot be reached, the delete still goes ahead | R-1057 section 8.2, 14 Dec 2026 |
| L3 | The under-18 delete also cancels the Apple link | R-1057 section 7.7, 14 Dec 2026 |
| L4 | Review number: one number, a fixed code kept as a Worker secret REVIEW_PHONE_CODE through the "Add a key" box, only for the demo gym <demo gym code>, every use logged; nothing else accepts a fixed code | R-1057 section 8.5; APP-STORE-LISTING.md section 2 item 3, 15 Dec 2026 |
| L5 | Apple's reviewer signs in with their own Apple ID; demo gym code <demo gym code> (Crispy Curves, a test gym) | R-1057 8.5; listing section 2, 15 Dec 2026 |
| L6 | No Apple sign-in on Android | his change, R-1057 section 9.1, 14 Dec 2026 |
| L7 | The delete keeps the workouts on the phone; the account copy is kept hidden 7 days | today's delete words (R-680), live |
| L8 | A member verifies with WhatsApp; never "check" for that step | CLAUDE.md words rule |
| L9 | Store and review notes are sent only when the blockers are done | listing section 2, 15 Dec 2026 |
| L10 | R-1057 and R-1062 ship in the same release | R-1057 section 7.10, 14 Dec 2026. Question 1 asks him to change this (R-1057 is already in the v0.85.0 tag without R-1062, so it is not kept today; iPhone has no App Store users yet). |

Searched: docs/designs/R-1057.md, docs/designs/R-808.md, docs/CLAUDE-NOTES.md (lines 452-453, 586), docs/OWNER-INBOX.md
rows F464, T155, T55, T165, F356, openspec/specs (no spec covers account delete, review access or the share picture).

## Roles and surfaces

Member (Android, iPhone), Apple's and Google's app reviewers, gym owner and desk of the demo gym only (one list member
added), HQ (nothing). Surfaces: member app, panel Worker (four routes), Cloudflare D1 forgeai-web (one table), Supabase
(read only: the auth user's identities, through the member's own sign-in), Apple's sign-in servers, legal pages, help.
No watch: the watches have no delete, verify or share picture.

## Out of scope

R-1062 account recovery (question 1). F356 code (question 2). App Store Connect submission itself (release playbook).
The Plus parts of the review notes. Stored Apple tokens and an HQ list of missed cancels. The privacy notice "iPhone"
gap and guideline 1.2 report/block (listing section 6, own rows).

## Removed or hidden

Nothing users see goes away. The iPhone under-18 line is reworded (not removed). The WhatsApp button is replaced by a
code box only for the review number, which no member owns.

## Split

One change, about 30 tasks, one release. R-1062 follows as its own change if he picks 1A.

## Gate

Lane: Full
Chat: f53e6344-7efc-43bd-8093-a9f1de8f4dfd
Built until 25 Dec 2026 in the chat ad838a12-23d2-4f33-8d21-6577c3d257a3; joined with main and finished by "Mobile Apps" since 31 Dec 2026
Source: my find (launch check R-1112, 21 Dec 2026) and member-facing bug T155; planned in the chat "iPhone store review blockers" (side session of local_99a603a3-3575-4362-a76a-288f80dad02f)
Critic review: goldfish-critic + goldfish-promises, 21 Dec 2026, 27 finds, all answered (review.md)
Preview: no: the Android app changes only in a delete line for accounts with an Apple link and the review-number box,
which no member can reach; the share picture fix is iPhone only (proven on the iPhone simulator and his TestFlight check)
No new design: no new screen, card or pop-up; one line in an existing question, one line in an existing done message,
and a code box inside the existing verify card that only the review number sees; on iPhone the under-18 signed-out
card gets the two sign-in buttons Android-style
Owner yes: "Yes, 1A, 2A" (21 Dec 2026 20:33 IST; relayed by the managing chat local_639948dd). Q1 = A (R-1062 recovery is its own change, after this one). Q2 = A (he tests F356 once on his iPhone in the TestFlight check; fix only if it restarts).
Owner yes: "Plan A, send the message to Apple today" (31 Dec 2026 09:23 IST, MAIN chat bf17a1e8-61a8-4354-99ef-6f9a0fb49e74, question 97: plan A point 3 names this change: one better iPhone version)
