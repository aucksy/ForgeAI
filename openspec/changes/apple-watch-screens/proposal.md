# Apple Watch app: the screens (F318, R-1167)

## Owner summary

**What he asked.**
- 23 Dec 2026, 17:23 IST: "Watch Apps (and we start building apple watch app now after a change I want to make in android: I never used skip
  button. Remove skip button and use that to show heart rate on left and steps on right. time at the top can get larger. designs to be approved)"
- 23 Dec 2026, 19:15 IST, about the Android rest screen: "Option A is good, but the bench press, that is the name of the exercise, is a bit closer
  to the time. I like how it is done in option B, specifically the top part, the time, the exercise name. So let's do that. So take the top section,
  the time and the exercise from the B, and I like the lower section in A. Once this is built and tested, let's start The Apple Watch app."
- 23 Dec 2026, 22:39 IST: the watch always opens a set at its weight and reps, "in Android watch I mean, and then also the iPhone watch app".

- 24 Dec 2026, 10:42 IST, after the first pictures: "I looked at the Apple Watch designs, and they are too crammed up. A lot of those screenshots has information that is way too crammed up. I suspect that you did not use your actual design skills from Claude Design, MCP, or whatever it is, and you just had any agent casually design anything, and that is bullshit. I have a rule against it. I want to remove the phrase set x of x to reduce the amount of information. So whenever we show the previous and then next, it says what set number it is. That can go. That is not that useful. People can see that in the phone. So we can save some space. But for Apple Watch, make it less crammed. Have a good design in place."

**So the first look is not approved.** The 5 key screens are designed again (design.md section 4a, task A.15): next set, new exercise, rest, rest over, How hard was it. The other pages follow the look he picks. "Set 2 of 4" leaves both watches; "Warm-up", "Drop set" and "New exercise" stay.
The time options are gone: only Apple's clock. Two looks followed, A and B; he refused B on 24 Dec 2026, about 17:40 (L13). **Now there is one look, round 3** (design.md section 4b): the first next-set page with more space, equal space over and under on each page, and the rest on one page with the heart rate and the steps.

**My view, in 3 lines**
- Copy the screens he already picked. Change only what a rectangular screen and Apple's own clock force us to change.
- Show him real pictures first (part A). Nothing is joined to the phone before his yes.
- The time cannot get larger on an Apple Watch: Apple draws it. The countdown gets the room: compared with the screen, it is about 3 tenths larger than on Android.

**What changes for each role**
- Member with an iPhone and an Apple Watch: nothing yet. The app reaches members only with step 4 (Apple Health and TestFlight).
- Everybody else: nothing.

**What he will see:** each page of round 3 beside his first page, on the small watch (40 mm) and the usual one (46 mm). One question: is this the look? The first question, a clock of our own on the rest page, is closed: only Apple's clock.

### Who sees what

| Who | Sees after this change | Can do |
|---|---|---|
| Aakash | Real pictures of the watch screens in 2 watch sizes | Say yes, or say what to change |
| Member with an iPhone | The same app as before | The same as before |
| Member with an Android phone and watch | The same apps as before | The same as before |
| Gym owner, staff, trainer, HQ | Nothing new | Nothing new |
| Our own test build (after his yes) | The working watch screens on a pretend Apple Watch | Log sets, change the rest, turn the crown |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Set logged on the watch, phone near | The iPhone app | The set is ticked | Watch link | 2 seconds |
| Set logged on the watch, phone away | The iPhone app, later | The set is ticked with the time of Done | Watch link, when both can talk | 10 seconds after that |
| -15s, +15s or the end of the rest on the watch | The iPhone app | The rest timer shows the same end | Watch link | 2 seconds |
| The phone could not save a set | The member, on the watch | "Not saved", with the numbers of the set | It stays until he taps OK | When the phone answers |

**Pictures:** they come from part A. **Questions for him:** only one, together with the pictures: A or B for the time.

## Mentor view

- **Right problem?** Yes. iPhone members have no watch app. How many of them wear an Apple Watch is NOT KNOWN: we hold no number.
- **Simpler way?** A watch app with only a rest timer would be faster. He agreed on the same logging screens as Android, so we copy them.
- **What not to build:** starting or finishing a workout on the watch, a watch face widget, a second clock of our own, extra settings on the watch.
- **Cost:** no money. About 30 cloud Mac minutes for one round of pictures, and about 490 for the working screens (estimates, design.md section 10).
- **Risk:** small text on the smallest watch. One line goes 1 point under Apple's advice there (design.md section 3).
- **Pushes aside:** Mac time of the launch work. Part A waits when a launch run waits.
- **Recommendation:** make the pictures now, and build the working screens only after his yes and after the link is on main.

## The two parts

| Part | What | May start | Lands on main |
|---|---|---|---|
| A, pictures | The real screens with sample numbers, photographed on a cloud Mac in 3 sizes. Branch `lab/apple-watch-design` | Before his yes: its only result is pictures for his yes | Never as it is |
| B, the working screens | The same screens joined to the link: crown, buttons, rest, dim screen, start and end of a workout | After his yes on the pictures, and after `apple-watch-foundation` is on main | Yes, switched off as the foundation is |

## Agreed-behaviour lock

| # | Agreed | Where | Becomes |
|---|---|---|---|
| L1 | No Skip on the rest screen; heart rate left, steps right; a larger time; he sees the design first | Owner, 23 Dec 2026, 17:23 IST | Requirement "The rest screen" |
| L2 | The top part of B, the lower part of A; clear space between the time and the exercise name | Owner, 23 Dec 2026, 19:15 IST | Requirement "The rest screen" |
| L3 | A named set always opens at its weight and reps. No screen with only the next numbers and an arrow | Owner, 23 Dec 2026, 22:39 IST | Requirement "A named set opens at its weight and reps" |
| L4 | The crown changes the reps when nothing is tapped (the weight on a set with weight only); thin outlines; the first turn after waking changes nothing | Parity list, R-455, 12 Nov 2026 | Requirement "The crown" |
| L5 | One vibration for each value | Owner, 5 Nov 2026 (R-360) | Requirement "The crown" |
| L6 | The dim rest shows the real counter | Owner, 5 Nov 2026 (R-341) | Requirement "The dim screen". Apple limits it; design.md section 6 |
| L7 | Heart rate also on the dim screen | Owner, 28 Nov 2026 (R-636) | Requirement "The dim screen" |
| L8 | "Rest over" for 5 seconds, then the next set; the effort question for 4 seconds | R-674, R-355 | Requirements "The rest screen" and "The effort question" |
| L9 | The watch is a MettleUp Plus part | F56, R-461, R-730 | Scenario "locked" |
| L10 | No large-text tests | MettleUp rules | Pictures at the normal text size only |
| L11 | The one-time tip, "New on your watch", buzzes, Apple Health | Foundation plan | Step 4, not here |
| L12 | "Set x of y" leaves every watch page; no page is "crammed up" | Owner, 24 Dec 2026, 10:42 IST | design.md 4b |
| L13 | Look B is refused. The first next-set page with more air; smaller boxes; equal space over and under; heart rate back at the top left; pills away from the ring; the rest on one page tried with heart rate and steps, two pages only if it does not fit | Owner, 24 Dec 2026, about 17:40 IST | design.md 4b; tasks A.17 and A.18 |

His chats were NOT searched again for this plan. The words above come from the brief, the two Android plans and the foundation plan.

## Scope

- **Roles:** member only. **Surfaces:** the Apple Watch app (test builds only); in part B also a small part of the iPhone app that takes the rest buttons.
- **Out of scope:** heart rate and steps from Apple Health and their permission, buzzes, the tip, "New on your watch", opening the watch app from the
  phone, signing, TestFlight (all step 4); any change to the Wear OS app; the server; the website; the App Store page.
- **Needed before members get the app, and not in this change:** the phone's card for a set that needs an answer ("1 set from your watch", "Add it",
  "Leave it out"). The foundation plan put it in step 3. It is a phone screen with its own pictures and its own yes, so it gets its own small change,
  `watch-set-needs-answer`, before step 4.
- **Goes away or gets hidden:** nothing.

## Gate

Lane: Full
Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
Source: new work
Critic review: goldfish-critic, 24 Dec 2026: 8 blockers, 11 fixes, 1 note, all answered in review.md
Preview: no: iPhone and Apple Watch work, the Preview app is Android only
Design board: https://claude.ai/artifact/XUfgxg53PuzuVxCifrro6c (slug f6cf15a2-7d8a-481e-bcdf-1827281c6ff5)
Board step: real pictures of a try/ run; his words "Yes, change it" (24 Dec 2026, 21:03 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217).
Owner yes: "1A 2A" (24 Dec 2026, 20:43 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
What it covers: 2A = yes to "Do we build the new Apple Watch pages from the two picture sheets?" The sheets are `apple-watch-round3-46mm.png` and `apple-watch-round3-40mm.png` of run 51607566257 (commit 2953d71c4). The 6 small changes are in this yes: the orange ring is no longer round the top left corner; "Warm-up 1 of 2" is "Warm-up"; before a warm-up set the rest page says "Warm-up: 20 kg × 10"; the previous line leaves "kg" out where it does not fit; no "bpm"; the tip is "Tap a box, turn the crown". The words and the numbers of the live pages stay exactly as on these two sheets. 1A is the answer to another question.
His words to start the Apple Watch app, which are not a yes to this look: "we start building apple watch app now after a change I want to make in android" (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217).
Pictures only: "1A 2wait 3A 4A 5A" (24 Dec 2026 09:19, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217).
What it means: 5A = a chat may build a new screen on a picture-only branch (lab/ or try/, never land/ or build/) before his yes, for pictures only. This is a new design. Part A gives nothing to a member and nothing to main. Part B could not start without his "Owner yes" line; it stands above since 24 Dec 2026.
The night rule for part A: "The first Apple Watch screens may be built on a lab branch; take real pictures and keep them for the morning." (main manager, 23 Dec 2026, 22:20 IST; not his words).
Part B may start: his yes is above.
