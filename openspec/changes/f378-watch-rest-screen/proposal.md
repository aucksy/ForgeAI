# The rest screen on the Android watch: heart rate and steps in place of Skip (F378)

## Owner summary

**What he asked.** 23 Dec 2026: "a change I want to make in android: I never used skip button. Remove skip button and use
that to show heart rate on left and steps on right. time at the top can get larger. designs to be approved".

**What he picked.** 23 Dec 2026, 19:15 IST: "Option A is good, but the bench press, that is the name of the exercise, is a bit closer to the time.
I like how it is done in option B, specifically the top part, the time, the exercise name. So let's do that. So take the top section, the time and
the exercise from the B, and I like the lower section in A."

**My view, in 4 lines**
- Yes, build it. The rest screen is the one he looks at most, and Skip takes the best place on it.
- A member who is ready early must still be able to go on. A tap on the orange "Next: ..." line ends the rest.
- The watch counts the steps by itself, as it does for its own step screen. So the number is live, also with the phone in a locker.
- The watch must ask for one permission ("Physical activity"). It asks one time, only when no workout is open.

**What changes for each role**
- Member with a Wear OS watch: the rest screen, and one question about steps.
- Member with an iPhone, or with no watch: nothing. The Apple Watch app copies this look (F318).
- Gym owner, staff, trainer, HQ: nothing. No gym sees steps or heart rate.

**Pictures:** real cloud pictures of the actual build, run 51339177796 on lab/f378-design. The first build of the mix gives new pictures for him.

**Who sees what**

| Who | What they see on the rest screen | What they can do |
|---|---|---|
| Heart rate and steps are both allowed | Larger clock at the top. Heart rate left, steps right. | Tap "Next: ..." to end the rest. -15 and +15 as today. |
| Steps not allowed ("Not now", "Don't allow", or taken away later), or the watch cannot count | Heart rate alone, in the middle | The same. Nothing asks again. |
| Heart rate not allowed, or no heart sensor | Steps alone, in the middle | The same |
| Neither one | An empty space there | The same |
| Steps allowed, but no number yet, or 0 steps | Heart rate left, the right side empty | The same |
| Heart sensor searches, or the strap is loose | "Reading..." or "Check strap" on the left, as today | The same |
| Dim screen | The same places, in grey, with no buttons | A wrist turn or a tap wakes the screen, as today |
| Phone in a locker or switched off | Heart rate and steps, live | The same |
| Old phone app | The same: the phone has no part in it | The same |
| Watch locked (no MettleUp Plus) | The same lock screen as today, no steps, no question about steps | The same as today |

**Other side**

| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member taps "Next: ..." on the watch | His phone | The rest ends on the phone too, as Skip does today | Watch message | 2 seconds or less |
| Member allows or refuses steps on the watch | Nobody | Nothing: the number never leaves the watch | - | - |

The time is a target for a watch in reach of the phone.

**Before and after words**

| Where | Before | After |
|---|---|---|
| Watch, rest screen | "Skip" button | Goes away (his yes, 23 Dec 2026) |
| Watch, rest screen, orange line | "Next: set 3 of 4, 62.5 kg × 8" | "Next: set 3 of 4, 62.5 kg × 8 ›" |
| Watch, rest screen, next set has no numbers | (no line) | "Next: set 1 of 3 ›" |
| Watch, rest screen, no next set, or the phone does not answer for 3 seconds | (no line; Skip was there) | "End rest ›" |
| Watch, rest screen, for a screen reader | "Skip" | "End the rest and open the next set" |
| Watch, new question | - | "Steps", "See your daily steps while you rest.", "Allow", "Not now" (no "1 of ..." line) |
| Privacy notice, "Your watch" | (nothing about steps) | "If you allow it on the watch, the watch also shows the steps it counted today, during a workout. MettleUp does not save or send your steps. You can turn this off in the watch's settings." |

The privacy notice changes in English and Hindi. It goes live with a panel deploy, before the app release. The deploy needs his yes.

**Questions:** none open. His pick is above. The steps source was decided by the main manager on 23 Dec 2026, 19:15 IST; Aakash is told and can change it.

## Mentor view

- **Right problem?** Yes. He uses the watch in each workout and never used Skip. The two numbers are what a person looks for while he rests.
- **Do most members need it?** Only members with a Wear OS watch see it. We have no count of them.
- **Why not the steps of the phone?** The phone reads steps only while the MettleUp app is in front. With the phone in a pocket the number would stand still.
- **What does it cost?** One more question on the watch. The number can differ from "Steps today" on the phone, because another device counted that one.
  The privacy notice says that the watch counts them itself.
- **Do not hide the way out.** Hevy and Strong both let a member end a rest early. So the orange line is always there, with a small arrow, and it is the
  largest line under the countdown. The phone and the rest card on the watch keep their Skip.
- **Battery:** the watch counts steps all day anyway. MettleUp only listens while its screen is open in a workout. Not measured yet.
- **Recommendation:** build it after `watch-and-phone-agree` and `watch-first-sets` are on main, because all three change the same screen file.

## Agreed-behaviour lock

| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | No Skip on the rest screen; heart rate left, steps right; larger time at the top; he sees the design first | Owner, 23 Dec 2026 (F378); also 12 Dec 2026: "I have never once used the skip button when the rest timer is on the watch app... the time can remain up there, get a bit larger" | Requirement "The rest screen shows the clock, the heart rate and the steps" |
| L2 | Top part of B, lower part of A | Owner, 23 Dec 2026, 19:15 IST | Requirement "The picked look" |
| L3 | Steps only for members who allowed it; else that side is empty | Owner, 28 Nov 2026 (F247); main manager, 23 Dec 2026 | Requirement "Steps come from the watch and only with permission". The old sides (steps left, heart right) are replaced by his 23 Dec words. |
| L4 | "During the rest time, it's not showing the exercise name" | Owner, 5 Nov 2026 (R-343) | Still works: the exercise name |
| L5 | "make the timer about 15% smaller and move it up a bit"; larger -15 and +15 | Owner, 5 Nov 2026 (R-368) | Still works: countdown and -15 / +15 keep size and place. So "time at the top" is read as the clock. |
| L6 | Heart rate also on the dim screen | Owner, 28 Nov 2026 (R-636) | Requirement "The dim rest screen" |
| L7 | The dim rest counts every second | Owner, 5 Nov 2026 (R-341) | Still works: the dim rest counts down |
| L8 | The watch is a MettleUp Plus part | F56, R-461, R-730 | Scenario "Watch is locked" |
| L9 | Ask for the steps permission one time, at a calm moment, never in the middle of a set; "no" changes nothing else | Main manager, 23 Dec 2026, 19:15 IST | Requirement "One question about steps, one time" |
| L10 | No large-text tests; his own text size stays tested | MettleUp rules | Pictures at 1.0 and at his size only |

## Who and what

- **Roles:** member only.
- **Surfaces:** the Wear OS watch app, the privacy notice on the website, the help article, the "What's new" lines.
- **Phone app:** no code change. Only one "What's new" line.
- **iPhone:** no change. There is no watch app yet. The Apple Watch app (F318, step 3) copies this rest screen. `docs/ios/PARITY.yaml`, row
  `watch-app`, gets this rest screen in its list.

## Out of scope

- Steps or a new top row on any other watch screen (R-821 stays its own item).
- The effort screen and its Skip. The Skip on the rest card in the watch's notification list. The older rest screen for phone apps from before 3 Nov 2026.
- The steps of Health Connect on the phone page "Steps today". They stay as they are and do not go to the watch.
- A step goal, a history of steps, steps for the gym.

## Removed or hidden

The "Skip" button on the rest screen goes away. His yes: "Remove skip button" (23 Dec 2026). Nothing else goes away.

## Gate

- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
- Source: new work
- Critic review: round 1 on 23 Dec 2026: 3 blockers, 11 fixes, 3 notes, all answered in review.md. Round 2 (steps from the watch) on 23 Dec 2026: 2 serious, 1 blocker, 10 fixes and notes, all answered in review.md
- Preview: no: the preview build has no watch app
- Design: real pictures of the actual build, `change f378-watch-rest-screen design, real pictures: run 51339177796` on lab/f378-design; picked by him on 23 Dec 2026, 19:15 IST: top part of B, lower part of A
- Design board: https://claude.ai/artifact/Go88gtfURJsZWYy6BMdCMb (slug 7fe9b05c-500d-43d9-b539-ea083202dc96)
- Owner yes: "Option A is good, but the bench press, that is the name of the exercise, is a bit closer to the time. I like how it is done in option B, specifically the top part, the time, the exercise name. So let's do that. So take the top section, the time and the exercise from the B, and I like the lower section in A. Once this is built and tested, let's start The Apple Watch app." (23 Dec 2026, 19:15 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
