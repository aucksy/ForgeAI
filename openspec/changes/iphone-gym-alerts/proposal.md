# Proposal: gym pop-ups reach iPhones (F444)

Tracker row: F444 (decision record R-1098, #108). Change id: iphone-gym-alerts. Group 1 (onboarding), a small change
right after 1b (desk-adds-missing-member).

## Owner summary

**What you asked (your words).**
- 17 Dec 2026, your test (R-1080 #18): your reply to a member's feedback reached the Gym tab but sent no alert.
- 18 Dec 2026 (#108, R-1098): your yes (A) to iPhone gym alerts as its own small change right after 1b.
- 18 Dec 2026: "Tell me if a second permission is required, because we have these toggles enabled by default".
  Answer: no second ask on Android. The iPhone gets its own one ask, at the same moment Android asks today.

**What I found (proven, 18 Dec 2026).**
1. No iPhone member gets any pop-up from their gym today: no reply, no offer, no plan answer, no "you joined". The
   live gym server holds 1,214 Android phone addresses for pop-ups and 0 iPhone addresses.
2. The iPhone app never saves an address, and our message sender can only talk to Google's service, which carries
   Android pop-ups. Even with an address, today's message has no visible text for an iPhone.
3. The iPhone build removes Apple's push setting on purpose (it was not needed yet), and your app's Apple ID does not
   have "Push Notifications" switched on.
4. Our privacy notice says today: "On iPhone, no code is made and pop-ups from your gym do not come". It must change.

**My view, in 3 lines.**
1. Our own gym server sends iPhone pop-ups straight to Apple, the way it sends Android ones to Google. It is free, needs
   no new company, and the message text stays with us. The first build step proves Apple accepts our server's calls.
2. The iPhone asks "Allow notifications?" once, right after the gym join, when "Messages from my gym" is on: the same
   moment Android asks. A member who already allowed alerts for a workout is not asked again.
3. The privacy notice changes in the same update as 1b's notice change, so members are asked to agree only once.

**What changes for each person.**
- An iPhone member who joins a gym: Apple's "Allow notifications" pop-up shows once after the join. If they allow it,
  every gym pop-up Android members get now reaches their iPhone too, with the gym's name and the message. A tap opens
  the right screen in the app. If the app is open, the message shows as a banner at the top.
- An iPhone member who says no: nothing pops up; the app shows the message the next time it opens, as today.
- Android members: nothing changes.
- Gym owners and staff: nothing changes in the admin app. Their replies and offers now reach iPhone members too.
  A "What's new" line tells them.

**What only you can do (about 10 minutes, once).**
1. (only you: your Apple account) Apple Developer website, Certificates, Identifiers & Profiles, Identifiers,
   com.mettleup.app: tick "Push Notifications", then Save.
2. (only you: your Apple account) Same place, Keys, the "+" button. Name: MettleUp push. Tick "Apple Push
   Notifications service (APNs)", then Configure: choose "Sandbox & Production" and "Team Scoped (All Topics)" if
   Apple asks. Continue, Register, then Download. Apple lets you download the key file only once: keep it safe. Write
   down the 10-letter Key ID on that page.
3. (only you: the key file) Put the key file and its Key ID in through the "Add a key" box (question 2).

**One more change the reviews found.** On iPhone today, "Messages from my gym" is hidden and saved off, in the join
box, on the terms sheet and in Settings. So no iPhone member could ever turn pop-ups on. This change shows that
switch on iPhone exactly as on Android: ON at the join, and in Settings, then Reminders. iPhone members who joined
before keep it OFF until they turn it on themselves. The switch's words now also name offers, as Apple requires.

**Questions (3), each with my pick. DECIDED 18 Dec 2026: 1 A, 2 A, 3 B (all my picks).**
1. How do iPhone pop-ups leave our server? This comes up now because Apple needs a different sender from Google.
   - A: our gym server sends them straight to Apple. Free. No new company. The message text stays with us. The first
     build step proves it works before anything else is built.
   - B: Expo's push service (an outside company) sends them. Free, but Expo holds your Apple key, sees every message's
     text, and needs a new Expo account and a new app setting.
   - My pick: A. If the first build step shows our server cannot reach Apple, the build stops and asks you about B.
2. How does the Apple key file go into the "Add a key" box? This comes up now because the box takes only one line,
   and Apple's key file has 6 lines.
   - A: I add a "Pick a file" button to the "Add a key" box, so you pick the downloaded file and the box sends it,
     unchanged, to the gym server's secret store. About 30 minutes of my work, a change to your own key tool.
   - B: you open the file in Notepad, copy only its middle lines into one line, and paste that. No tool change, but
     easy to get wrong, and a wrong key fails only when the first pop-up is sent.
   - My pick: A. It is safer, and the next multi-line key (any Apple or Google key file) uses it too.

3. Do gym owners have to agree to their data agreement again? This comes up now because the agreement lists the
   companies that carry gym messages (today only Google), and it promises owners "We tell you in the admin app before
   we add a new company that sees your records." Apple now carries pop-ups to iPhones.
   - A: every owner agrees again in the admin app, as in December. Needs one small database change that you name.
   - B: we tell owners in the admin app at least 7 days before the App Store update, and add Apple to the list with a
     date. No new agreement tap and no database change.
   - My pick: B. It keeps the promise exactly as written, and owners are not stopped again.

**What it costs.** No money. The build is one app release (TestFlight first) and one update of the gym server. The
"Add a key" change is about 30 minutes.

**Proof you will see.** Your iPhone (TestFlight build) shows Apple's pop-up after you open your gym with "Messages from
my gym" on. Then your reply from the admin app pops up on that iPhone within 2 minutes, with a picture and the live
server's record of the send, both dated.

## Mentor view

- Doing it now is right: 1b tells members "the desk added your number" with a pop-up, and half of a gym's members can
  be on iPhone. Without this change, they never hear it.
- Push back on one part of the ask: "the bell shows how many are unread" is not in this change (your yes: Group 3).
- Do not build a second Android ask: Android already asks once after the join (#108).
- Do not add a background check on iPhone: Apple delivers the pop-up itself; the app reads fresh data when it opens.
- Risk to watch: Apple accepts our server's calls only over its newer connection type; task 1.1 proves it first, so
  no time is spent on a sender that cannot work.

## Agreed-behaviour lock

- L1 Same moments, one ask: the iPhone asks once after the gym join (and when "Messages from my gym" turns on later in
  Gym settings), exactly where Android asks today. Never at app start, never twice in one app run.
- L2 Same pop-ups as Android: every member pop-up kind Android gets, iPhone gets, with the same words.
- L3 Android unchanged: Android's ask, address, sender path and words do not change.
- L4 One privacy re-ask: the notice lines ride with 1b's notice update when both ship in the same app release.
- L5 Nothing goes to members until his "release"; the gym server update goes first, then the TestFlight build.

## Root cause

Push was built for Android only (R-900, Nov 2026): the iPhone app skips saving an address (pushToken.ts:33,123),
the sender speaks only Google's message format with no visible text (deploy/hq/push.js:98-143), the iPhone release
build deletes Apple's push setting (.github/workflows/ios-release.yml:104-115), and the notice says iPhones get no
pop-ups (docs/legal/privacy.body.html:95). No check flagged "a member journey exists on Android only" (global rule 7).

## What changes

- Gym server (deploy/hq): a sender for Apple next to the Google one; it picks by the address's shape.
- Member app (apps/mobile): the iPhone saves its address and asks at the join; banners show while the app is open.
- iPhone build: Apple's push setting stays in (production).
- Privacy notice (English and Hindi) and its data list; the member and owner "What's new" lines.
- His key tool: a "Pick a file" option (question 2, A).

## Out of scope

- The bell's count of unread gym replies (Group 3, his yes 18 Dec).
- A second Android ask (none needed).
- A background catch-up job on iPhone.

## Removals

- Removed: the iPhone release step "Drop the unused push entitlement (R-900)". Members see nothing removed.
- Removed: the notice sentence "On iPhone, no code is made and pop-ups from your gym do not come", replaced by the
  new lines (design D10). It is a correction of a statement, not a feature members lose.

## Linked changes, in order

1. onboarding-signup-fixes (1a), 2. gym-links-open-the-app (F396), 3. desk-adds-missing-member (1b), 4. this change.
The privacy notice update is shared with 1b (L4).

## Gate

- Lane: Full (notifications, member data)
- Source: his test 17 Dec 2026 (R-1080 #18) and his yes 18 Dec 2026 (#108, R-1098)
- Chat: local_2181c11d (planning side session of local_3a80703d); build chat 5e3e4618-cfcd-40ba-b6c6-b87335bbb4b3 (build-f444, 21 Dec 2026); the switch and the landing: ad838a12-23d2-4f33-8d21-6577c3d257a3 (25 Dec 2026)
- Preview: yes: it changes what an iPhone member sees (the iPhone preview is the TestFlight build)
- Critic review: review.md
- Design board: none (no new screen; Apple's own pop-up and the existing banner)
- Owner yes: "F444: all my picks" (18 Dec 2026 13:55 IST, main chat 7b8d92ef-fd93-48f7-90dc-a3f4be129f29)
- No new design: no new screen; Apple's own pop-up and the existing banner (Design board: none)

- Ask moment changed (19 Dec 2026, R-1103 #4, 1b F450): his test found the "Allow notifications" question right
  after the verify. 1b removes the 3 join asks; `askGymMessages()` (src/shop/gymMessagesAsk.ts) asks after a desk or join request
  is sent, or after the first finished workout; the Gym settings switch stays. The iPhone follows the same moments (spec "The iPhone asks once", task
  2.1, design D6). This is the change of #108 item 2 that his words ask for.