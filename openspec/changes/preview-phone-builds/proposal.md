# Proposal: a "MettleUp Preview" test app on his test phones before the long cloud tests (F408)

## Owner summary

**What you asked (17 Dec 2026, typed):** "I want to explore the possibility of me being able to test the Android app
on one of my phones before the cloud runs takes all its time." And: "I'm okay for you to give me GitHub links that I
can just click and download the apps on my father's or mother's phone ... Give me the actual apps quicker so I can find
the real user experience flaws. And before the actual cloud run starts, we fix those first."

**My view, in 3 lines.**
1. Good idea. Your own eyes on a real phone find feel problems that tests do not. Fixing them before the 2-hour cloud
   run saves a whole run each time.
2. The test app is a separate app, "MettleUp Preview", with a blue icon. It sits beside the real MettleUp and never
   touches it: it never offers the real app as an update, and its Google Drive backups go to their own folder.
3. Only changes that alter what a member sees on Android get a preview. Server, panel and test-only changes skip it.

**What changes for you.**
- When a change has something to see, the build chat sends you a link in about 15 minutes (estimate), with a short
  "what to try" list. You open the link on your father's or mother's phone and tap Install (or Update).
- You reply "looks good", or say what is wrong. The fix comes as a new build on the same link.
- Only your "looks good" lets the long cloud phone tests start. While you are away, the change lands as today and its
  preview link waits on your Release approval tab.
- The first link comes right after this lands: today's main app, so you can test onboarding at once.
- Use a test Google account in the preview, not one used with the real app.

**What a preview app can and cannot do on the live servers.** It is the real member app with another name, so it
talks to the real servers. It CAN make real MettleUp accounts (sign-in is Google only, as in the store app), verify gym
memberships with WhatsApp (real messages, the same cost as your tests today), join gyms, save workouts to the cloud,
back up to its own Google Drive folder "MettleUp Preview", and send feedback and crash reports. A join at a real gym
reaches that gym's owner, so join only Crispy Curves. It CANNOT change server code or the database layout, touch the
real app on Google Play, buy MettleUp Plus (no Google Play), offer the real app as an update, or open gym join links
(those open the real app or the web page).

**Who sees what and the other side:** see design.md. Members and gym owners see nothing new.

**Design:** no new design (no screen changes). The preview app shows the same screens; only its name and icon differ.

**Time and money.** About half a day of build in the cloud. Rs 0: the repo is public, so GitHub's machines and download
links are free.

**Questions (each with my pick).**
1. Google sign-in in the preview needs one free Firebase entry with the fingerprint of the key that signs the
   preview. Which key?
   - A (my pick): a private preview key. You run one line once (about 1 minute). It makes the key and stores it
     straight into GitHub; nobody sees it. Only our cloud builds can sign the preview.
   - B: the public test key. Nothing for you to run. But anyone could build a fake look-alike app that signs people
     in to MettleUp with Google and reads their data. I do not recommend it.
   Either way the release key is never used.
2. The new working rule "a change with something to see goes to your preview first; your 'looks good' starts the
   long tests": hard rule, normal rule, or only these cards? My pick: normal rule, so urgent fixes and away nights
   can skip it with a written reason.

## Why

He still finds many real feel problems himself after the cloud tests pass. Each one then costs another full cloud run
(about 2 hours) after the fix. A real-phone build in about 15 minutes, before the long tests, moves his finds to the
front.

## What Changes

- A new cloud workflow builds "MettleUp Preview" (Android id com.mettleup.app.preview) from any push to a branch named
  preview/<change id>, signs it with the preview key, checks it, and puts it on one GitHub pre-release named
  "preview" as mettleup-preview-<change id>.apk. It can also be started by hand for main.
- The Android build learns one switch (mettleupPreview): own id suffix, name "MettleUp Preview", blue icon, no Android
  backup. Without the switch nothing changes.
- Two small app guards that act only in the preview build: no update card; Drive backups in "MettleUp Preview".
- google-services.json gains the preview app's entry (Firebase), so Google sign-in and push work there.
- The build process: a change whose Gate says "Preview: yes" goes to preview/<id> first; it moves to land/<id> only
  after his "looks good", with a new commit that records it. The land robot is not changed: it never sees preview/
  branches.
- A short guide for him: how to install, test accounts only, what the preview can and cannot do.

## Mentor view

- Right problem: yes. His own test finds came after green cloud runs (his words). The cost of a find rises with each
  stage it passes; a 15-minute build before a 2-hour run is the cheapest place to catch feel problems.
- Do most people need it: only him. That is fine: it is a tool for the person who signs off quality.
- Simpler way: (a) Firebase App Distribution: needs a Google sign-in on each test phone and a service key in GitHub
  secrets; no gain over a GitHub link he already accepted. (b) Install the emulator test app: it runs only on the cloud
  emulator, not on phones. (c) The same app id as the real app: the parents' phones could never also hold the Play
  app, and Android backup would mix test and real data. A separate id is cleaner.
- What not to build: an iPhone preview (TestFlight needs his Apple keys and a review per group; his test phones are
  Android), a watch preview, and a preview for every push (only changes with something to see).
- Risk: a preview could reach a real member, or pull the real app onto a test phone. Guarded: pre-releases are never
  "latest", the release tools skip pre-releases and non-v tags, and the preview never shows the update card. Signing
  with the public test key would let a look-alike app use MettleUp's Google sign-in; the private key closes that.
  The critic's other finds (review.md) are fixed in the plan.
- Recommendation: build it as planned with the private key; F395 (reset a test member) goes in the same batch so each
  test starts clean.

## Agreed-behaviour lock

- Download links from GitHub (his words above, 17 Dec 2026, this chat's brief).
- Test phones are his father's and mother's phones; his own phone is NOT used (brief, 17 Dec 2026).
- Onboarding is the first journey he tests (brief, 17 Dec 2026).
- Cost Rs 0 (brief, 17 Dec 2026).
- His finds are fixed before the long cloud run starts: "before the actual cloud run starts, we fix those first"
  (17 Dec 2026). Becomes the "Preview yes" gate (spec: preview-builds, "His looks good starts the long tests").
- Release keystore and release secrets are his: never created, printed or used (MettleUp rules, Build and ship). The
  preview key is a separate key he makes himself (Question 1).
- Never a PR; code lands through land/ (global rule 14).

## Out of scope

- iPhone preview builds, watch builds, App Links (gym join links opening the preview), Play install referrer, MettleUp
  Plus purchases in the preview.
- A machine stop that refuses a land/ push before his "looks good", and a branch filter in the land robot: the land
  robot and the pre-push check are owned by the testing-framework chat (F406) and are being changed now. The exact
  request is left in that chat's notes.
- Telling preview crash or feedback reports apart on the server (a preview crash shows the live version number).

## Removals

None. Nothing users see goes away.

## Capabilities

- New: `preview-builds`.

## Impact

Android build file and five new Android files, two Firebase files, two app files (update card, Drive folder) and one
helper, one new workflow, one helper script and its test, two app tests, the guide, the system map,
openspec/config.yaml and the project rules (after his yes on Question 2).

## Gate

- Lane: Standard
- Source: new work (F408, his ask 17 Dec 2026)
- Chat: 44cff6d5-e187-467a-93ea-a8345c2ce441 (plan); build chat df196188-eb84-4efa-b976-aa95b6c5267c
- Preview: no: this change alters no member screen (it builds the tool; its two app guards act only in the preview)
- Preview key: private ("Okay, let's go with the private key idea." 17 Dec 2026 10:16, laptop clock)
- Critic review: goldfish-critic, 17 Dec 2026: 1 serious + 4 A + 7 B + 2 C; every A and B fixed or written down in the plan (review.md)
- No new design: no screen changes; build tooling only
- Owner yes: "Okay, let's go with the private key idea. I don't totally understand the situation, but I'll go with what you recommend here." (then: "Yeah, it can be a normal rule, ..."; 17 Dec 2026 10:16, laptop clock; chat 44cff6d5-e187-467a-93ea-a8345c2ce441). Rule: normal; his ask for a way that sessions cannot forget it is answered in openspec/config.yaml and the project rules (the Gate line in every plan) plus a machine stop that waits for his yes on its exact text.
