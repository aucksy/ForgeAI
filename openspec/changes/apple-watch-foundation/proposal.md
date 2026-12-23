# Apple Watch app: the foundation (F318, F185)

## Owner summary

**What he asked.** 3 Dec 2026: "the Apple Watch app can come later. Let's just first fix all the important issues." On
23 Dec 2026, 17:23 IST, he asked to start it now: "Watch Apps (and we start building apple watch app now after a change I want to
make in android: I never used skip button. Remove skip button and use that to show heart rate on left and steps on right. time at
the top can get larger. designs to be approved)" (chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217, relayed by the main manager).

**My view.** Start with the part nobody sees: a safe way for sets to travel from the watch to the iPhone. Apple can pause
or close both apps, so a set can arrive late, and today's rule would drop it without a word. Screens come next, as real pictures for his yes.

**What changes now:** nothing that a member, gym or trainer sees. The watch part is left out of every TestFlight and App
Store build until the last step of this plan.

**The target, when all four steps are done.** A member with an iPhone and an Apple Watch starts a workout on the phone.
The watch shows the next set. They turn the crown, tap Done, and rest. It works with the phone in the locker: the sets
wait on the watch and reach the phone later, each one once. Pulse and the workout go to Apple Health if they allow it.

### Who sees what

| Who | Sees after this change | Can do |
|---|---|---|
| Member with an iPhone, with or without an Apple Watch | The same app as before | The same as before |
| Member with an Android phone and watch | The same apps as before | The same as before |
| Gym owner, staff, trainer, HQ | Nothing new | Nothing new |
| Our own test build only | A plain test page on a pretend Apple Watch | Send test sets to a pretend iPhone |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A set is logged on the watch, phone near (test build) | The iPhone app | The set is ticked with the watch's numbers | Straight from the watch | 2 seconds |
| A set is logged on the watch, phone away (test build) | The iPhone app, later | The set is ticked at the time it was done | The watch sends it when the phone is near again | 10 seconds after both apps can talk |
| The phone saves, refuses or keeps a set (test build) | The watch app | The answer for that set | Straight from the phone | 2 seconds |

**No design now.** These two steps have no screen that a member sees.

### Questions for him

None is open. The Watch lane chat took these three picks on 23 Dec 2026, under his words "Never stop to ask me for a decision":
1. **Testing with no Apple Watch of our own:** one tester who has an iPhone and an Apple Watch does a 2-minute check through TestFlight. We buy
   nothing. The watch app is not released before that check.
2. **The pulse on the dim watch screen:** shown, with a still heart, as Apple's own Workout app does. He sees it on real pictures in step 3.
3. **A set that arrives after the workout is finished:** the phone keeps it and asks. It never changes a finished workout by itself.

## Mentor view

- **Right problem?** Yes. iPhone members have no watch app at all, and the website already says "Coming soon" for it.
  How many of our members wear an Apple Watch is NOT KNOWN: we hold no number for it.
- **Simpler way?** A watch app that only shows the rest timer would be faster, but the owner agreed on the same logging
  screens as Android. The safe link is needed for both, so nothing here is wasted.
- **What not to build:** starting or finishing a workout on the watch, a watch face widget, a watch app that works with no
  iPhone, and the trouble log of the Android watch (it is being removed).
- **Cost:** no money. About 140 cloud Mac minutes for step 1 and about 510 for step 2 (estimate, see design.md).
- **Risk:** each iPhone build carries a small new part that stays asleep. It is guarded by a switch and by its own tests.
- **Pushes aside:** Mac time shared with the launch work. No new step runs at night in this change.
- **Recommendation:** build it in four steps, and stop after step 1 to read the answers before any app code is written.

## The four steps

| Step | Change | What | Size | Card |
|---|---|---|---|---|
| 1 (slice 0) | this one | A throwaway test on its own branch that answers what nobody has written down | Small: 5 tasks, 1 to 2 cloud rounds of each of its two jobs | R-1165 |
| 2 (slice 1) | this one | The link, the watch's outbox, the iPhone side, the cloud build and its tests. No screen | Medium: 27 tasks | R-1166 |
| 3 (slice 2) | `apple-watch-screens` | Next set, effort, rest, rest over, not saved, nothing open, phone not near (no "exercise done" screen: a named set always opens at its weight and reps, rows F585 and F309, change `watch-weight-reps-always`; design.md there also shows the job of each screen); the rest buttons; the phone's card for a set that needs an answer. Real pictures for his yes. Waits for his yes on the Android rest screen (F378) | Large | R-1167 |
| 4 (slice 3) | `apple-watch-health-and-testflight` | Apple Health workout and pulse, buzzes, the tip, "New on your watch", opening the watch app from the phone, Plus words on iPhone, privacy words, signing, TestFlight | Large | R-1168 |

Steps 3 and 4 get their own plan, review and yes. Each step stays in the final app; only the first test is thrown away.

## Agreed-behaviour lock

Searched: the tracker, the parity list, the R-825 design and the facts file of 23 Dec 2026. His chats were NOT searched
again for this plan. "Step" says where each one is built.

| Agreed | Where it was said | Step |
|---|---|---|
| Same logging screens as Wear OS; crown changes the reps with nothing tapped; thin outlines; the first turn after waking changes nothing | Parity list, R-455, 12 Nov 2026 | 3 |
| The one-time tip shows until used 3 times or shown on 10 exercises | Parity list, R-455, 12 Nov 2026 | 4 |
| "New on your watch", at most 2 lines, from the same lines as Android | Parity list, R-723, 30 Nov 2026 | 4 |
| Pulse on the dim watch screen (said about the Android watch) | Owner, 28 Nov 2026 (from the brief) | 3 |
| No Skip button on the rest screen; pulse left, steps right (look not approved yet) | Owner, 23 Dec 2026, 17:23 IST: "Remove skip button and use that to show heart rate on left and steps on right." (F378) | 3 |
| Settings travel as settings; the workout has an id; a saved counter with an install id kept out of backups; Done freezes the set; a Done time in the future counts as now | R-825 design, sections 2 and 13 | 2 |
| The rest starts when Done was pressed on the watch | R-674 | 2 |
| Every feature on every platform; an iPhone gap needs his yes by name | Global rules; F318, 3 Dec 2026: "the Apple Watch app can come later. Let's just first fix all the important issues." | 1 to 4 |

## Scope

- **Roles:** member only. Owner, staff, trainer and HQ see and do nothing new.
- **Surfaces:** the iPhone app (asleep part), the new Apple Watch app (test builds only), the cloud build.
- **Out of scope:** any change to the Android phone-to-watch link, the Wear OS app, the server, the database in the cloud,
  the website words, the App Store listing, every screen, and the rest buttons (they come with the screens).
- **Goes away or gets hidden:** nothing.

## Impact

Files of the Mobile Apps lane get five small additions. The main manager said yes on 23 Dec 2026 to `app.json`, `WorkoutPresenceHost.tsx`,
`tickFollowUp.ts` and `eraseDevice.ts` (Mobile Apps lands first on a file it has open). `backupCoverage.ts` (three lines in its lists) still
needs that yes. `package.json` and its lock file are not touched.
The change `watch-and-phone-agree` (Wear OS, cards R-1160 to R-1163) was read on 23 Dec 2026. Both plans use the same names and the
same rule for the counter, the install id and the workout id. They share four files:
`wear-build.yml`, `watchBridge.test.ts`, `docs/ios/PARITY.yaml` and `docs/system-map/features.json`. The Wear OS change lands first.

## Gate

Lane: Full
Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
Source: new work
Critic review: goldfish-critic, 23 Dec 2026, round 1, 14 finds, all answered (review.md)
Preview: no: iPhone work, the Preview app is Android only
No new design: slices 0 and 1 have no screen that a member sees; the screens come in the next change with real pictures for his yes
Owner yes: "we start building apple watch app now after a change I want to make in android" (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
This yes covers slice 0 and slice 1, which have no screen that a member sees. Each watch screen (step 3 and later) needs his own yes on real pictures. The Android change F378 comes first.
