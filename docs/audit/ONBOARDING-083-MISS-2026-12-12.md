# Why 0.83.0 does not have the onboarding you approved (12 Dec 2026)

Asked by the owner, 12 Dec 2026 ~11:03 IST, after testing 0.83.0 on his father's phone (fresh install, not on the
Crispy Curves list, gym QR scanned): "Why don't we have the screens we finalized on the prototype?"
Diagnosis only. No app code changed, nothing released, no card opened.

## 1. What he saw, and what he approved

| | What 0.83.0 shows (his father's phone) | What he approved (prototype, scenario D) |
|---|---|---|
| First screen after install | "Join Crispy Curves", gym code 3A9DE2, one "Your name" box, OPTIONAL FEATURES with 3 switches, 18+ box, Join gym | Step 3 of 18, "Sign in": "Sign in to join Crispy Curves", gym logo, sign in with Google first (Apple or Google on iPhone) |
| Next screen | (verify number) | Step 4 "Join your gym" (the "Quiet list" look): First name + Last name filled from Google, phone number, one "Additional benefits" switch with "Review benefits" that opens the 3 switches and the small print, then "Join and verify with WhatsApp" in one step |
| Not on the list | "Your number is not on the list", Become a member, Contact the front desk | Same (this part IS in 0.83.0) |

The 0.83.0 first screen is the 5 Dec R-917 design (apps/mobile/src/onboarding/components/GymFirstJoin.tsx, last
changed 5 Dec, commits 13807b604 and 856b65680).

**The prototype:** https://claude.ai/artifact/WbAp9WdZUZLZuVCBKPsfan (slug ef9e5b51-e9e0-4e88-a59b-28d3bc1c096f),
live version 1796836800-d909, published 9 Dec 2026 22:50 IST. Scenario D path, 18 steps:
desk, play, **signFirst**, **joinW**, wa, checking, notOnList, jp1, jp2, jpPhoto, jp3, jpDone, payPage, jpDone, gym,
adminEnq, notif, gym. The prototype's own menu says: "Version 2 (6 Dec 2026): your sign-in-first idea. Everyone signs
in with Google first (iPhone: Apple or Google) ... This is for the version after 0.82.0." 0.83.0 is that version.

## 2. What went wrong (short)

1. **Only the second half of scenario D was ever built.** On 9 Dec his build yes covered the whole prototype. It was
   written into one card, R-950, which covers only "Not on the list" and after (steps 7-18). Steps 3-4 (sign in
   first, the new join screen) never got a card, a backlog row, a branch or a line of code. **Proven.**
2. **Nobody told him.** On 10 Dec, when he froze 0.83.0, the reply listing "what 0.83.0 will have" named only R-950
   as "New onboarding". It never said the sign-in-first screens were not built. The same morning a reply said the
   Google sign-in "comes back with this fix", which is true only for an old link, not for a QR scanned today. **Proven.**
3. **The release card pointed him at screens 0.83 did not have.** Release approval card 93 (R-950) linked the
   prototype with "play D, D2 and B" and said "The app part comes with 0.83.0". Scenario D starts with the sign-in
   screen. **Proven.**
4. **No check compares a release with the approved design.** The release tests and the 12 Dec onboarding audit
   checked the built screens against their own cards (the 5 Dec R-917 design), never against the prototype.
   **Proven.**
5. **The approval lived only in chat notes, and a script trimmed them.** His 6 Dec approvals were saved only in
   docs/CLAUDE-NOTES.md. trim_notes.py moved them to the archive on 10 Dec (12:46 and 23:11 IST), the same day the
   0.83 scope was fixed. **Proven** (commits below). That this is WHY the chat forgot is my judgement, not proven.

## 3. Timeline with proof

Times are IST, read from the chat transcripts (timestamps are exact; the notes' "~" times are sometimes off).

| When | What | Proof |
|---|---|---|
| 5 Dec 17:31 | He asks for a clickable onboarding prototype that looks exactly like the app | Chat 7f322364, his words: "Build me a prototype for the onboarding journey, but it needs to look exactly the way the app is today" |
| 5 Dec 19:54 | R-917 gym-first join screen built (the screen 0.83 shows) | Commits 13807b604, 856b65680 |
| 6 Dec 10:31 | His idea: sign in with Google/Apple first, phone number verifies the gym | Chat 7f322364: "on the first page when they launched the app, he asked them to continue with their Google or Apple" |
| 6 Dec 11:20 | Yes to the 4 answers (skip the link page, iPhone loses gym code, last name 1 letter, poster words) | Chat 7f322364: "Yes to all" |
| 6 Dec 11:38 | Yes again, asks for it in the prototype | Chat 7f322364: "Yes to all. Show me on the prototype how it's going to look." |
| 6 Dec 11:50 | Asks for "Additional benefits" with one main switch and "Review benefits" | Chat 7f322364, his words |
| 6 Dec 12:09 | Picks the join screen design | Chat 7f322364: "I will go with Quiet list .. just ensure it works on iPhone too" (board https://claude.ai/artifact/6Zbu6QLj7Qc8EdMXGBv5ju) |
| 6 Dec 12:16 | Notes record it: "Build it NEXT release (not 0.82.0)" | Commit c7a25a5ee (docs/CLAUDE-NOTES.md) |
| 9 Dec 22:12 | Asks to see the whole not-on-list journey in the prototype before building | Chat 70b71f32: "I want to see this updated in the prototype before you build it" |
| 9 Dec 22:47 | Build yes | Chat 70b71f32 (queued message): "You can update the prototype but now you can get to building it on good with what we have." |
| 9-10 Dec | R-950 card written for scenarios D, D2, B, but only the not-on-list parts. Its note even says "R-696 itself, the app's welcome name boxes, is NOT built yet" | docs/changes/R-950.json approved_by; docs/designs/R-950.md B9 |
| 10 Dec 10:23 | He tests 0.82 on his mother's phone: "I know we don't have the new one there ... I did not get to see the Google sign at all" | Chat 70b71f32 |
| 10 Dec 10:29 | Freeze: "we will not really plan any other changes in this version ... fix and test everything that we've already done including the new ones ... give me an overview of ... the new onboarding journey" | Chat 70b71f32 |
| 10 Dec 10:31 | Reply: "What version 0.83.0 will have: 1. New onboarding: joining your gym (the plan from last night)" = R-950 only. No word that sign-in-first is missing | Chat 70b71f32 |
| 10 Dec 10:32 | Reply: "The missing Google sign-in was a side effect of this. It comes back with this fix." (R-966: only for an old link) | Chat 70b71f32 |
| 10 Dec 12:46 | His Quiet list approval trimmed out of the live notes into the archive | Commit 698148f2d |
| 10 Dec 23:11 | "onboarding/join screen (Quiet list, next release)" trimmed into the archive; Release approval card 93 archived | Commit e1865998b |
| 11 Dec 16:37 | v0.83.0 tagged on 3513f10ef. Its What's new: R-951 x2, R-791, R-950, R-966. Nothing about sign-in | apps/mobile/src/lib/whatsNew.ts at v0.83.0 |
| 12 Dec | He tests 0.83.0 and finds the 5 Dec join screen | His report |

**Code proof (v0.83.0 and today's main):** the words "Sign in to join", "Additional benefits", "Review benefits" and
"Unlock MettleUp Plus" appear in no file under apps/mobile/src. There is no Sign in with Apple code at all. No branch
on origin holds this work (git branch -r, git ls-remote). No card in docs/changes and no row in docs/OWNER-INBOX.md
or docs/review-approval*.json names the sign-in-first journey or the Quiet list screen.

## 4. Was the freeze the cause?

Partly. His 10 Dec words froze 0.83.0 to "everything that we've already done". The sign-in-first screens were never
done, so the freeze kept them out. But the freeze is not the root cause: the work was never carded before the freeze,
and he was never told it was out. He clearly believed it was in ("I know we don't have the new one there" about
0.82, "if this is not fixed in 83"). **Proven** from his words; the missing "plainly told" is proven by the 10 Dec
10:31 reply.

## 5. Root cause in the process, and the same family elsewhere

**Root cause:** an approval of a whole prototype has no machine record. The card system records what a card builds,
not what he approved. So a prototype approval that turns into one card for half of it loses the other half silently,
and every later check (release UAT, audits, What's new, the tracker) compares the app with the cards, never with the
approval.

**Same family (approved, never built, while things said otherwise):**

| Item | His yes | State today | Proof |
|---|---|---|---|
| Sign in first (Google; Apple on iPhone), "Sign in to join <gym>" | 6 Dec 11:20 / 11:38, 9 Dec 22:47 | Not built, no card | Section 3 |
| Join screen "Quiet list": First + Last name, phone, one "Additional benefits" switch, join and verify in one step | 6 Dec 11:50, 12:09 | Not built, no card | Section 3 |
| QR / WhatsApp link skips the gym page and opens the app or Play directly | 6 Dec 11:20 "Yes to all" (point 1) | Not built: on Android /j/<CODE> still shows the gym page (deploy/panel/appLink.js; 12 Dec audit picture r911-link-android-en.png) | appLink.js header |
| First + Last name in the app (R-696) | His 27 Nov list (O-17), and "First and Last name everywhere" in prototype v2.7 (9 Dec) | Card R-696 still "waiting"; tracker row F256 says "waits for your answers H1-H10" though the prototype settled the name part | docs/changes/R-696.json, OWNER-INBOX F256 |

Not in this family (honest states): F328 scenario G ("plan only, build later", Planned); R-978 admin onboarding v2
(approved 10 Dec, in progress, member parts openly "out of 0.83").

**One more slip (noted only):** on 12 Dec the main chat told him 0.83 matched his approval after checking only the
5 Dec R-917 design. (The 0.83.0 What's new top 5 was picked by the releaser while he slept, but he approved them on
11 Dec ~11:30 IST: "Keep all 5", docs/CLAUDE-NOTES.md release record. Not a slip.)

## 6. Fix path (recommendation; he decides the release)

**My view:** build the approved journey as the next app version, in this order. The target is already approved in
the prototype, so no new design round is needed except where noted.

1. **Card A (Android, biggest value):** "Sign in to join <gym>" as the first screen with Google, the gym taken from
   the QR; then the Quiet list join screen (First + Last name from Google, phone, Additional benefits switch with
   Review benefits, 18+), join and verify with WhatsApp in one step; the not-on-list part (R-950) already follows.
   Includes the prototype's edge scenarios: no internet at first launch (N), reinstall with the same Google (H),
   number on another account (M).
2. **Card B (iPhone):** Sign in with Apple (no code exists today; Apple requires it when Google is offered), Apple's
   hidden name opens a name sheet (approved iPhone board). Lost Google account recovery by phone (L).
3. **Card C (links):** QR and WhatsApp invite skip the gym page on Android (approved 6 Dec).
4. **Card D (process, small):** a design ledger: each approved prototype or board gets one row per screen
   (approved, card, built, in version). The release check refuses a tag when a screen approved for that version has
   no built card, and release UAT puts the built screen next to the approved prototype screen.

**Size (a guess, not measured):** Card A is a large change to the first-run flow and accounts (several days with its
tests and UAT); Card B adds a new native sign-in and Apple review; C and D are small. Card A alone could ship first.

**0.83.0:** keep it on internal testing; it is a good build of the workout fixes and the not-on-list journey, but it
is not his onboarding. Two choices for him: (1) put 0.83.0 to production for the workout fixes and start real users
only on the next version with Card A; or (2) hold production until the next version carries Card A. My pick: (2),
because people who start without signing in have no backup identity. Nothing is released without his words.
