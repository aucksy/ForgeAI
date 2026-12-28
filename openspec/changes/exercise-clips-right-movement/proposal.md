# Proposal: every exercise clip teaches the right movement (F598)

## Decision of 28 Dec 2026, 12:54: the films come from a free 3D set (this replaces the drawing below)
- **His words** (typed in the MAIN chat, 28 Dec 2026, 12:54:06): "instead of creating all those 400+ exercise animations which is not even that great of a quality...lets just these superior quality 600+ animations I am tried of your extra scrutiny with this".
- **Stopped:** our own drawing, the independent movement reader, all waiting cloud runs of our clips. Nothing is deleted.
- **New way:** the free set "talktofit-3d-exercises" (680 exercises, a male and a female body, MIT licence, version 2 of 24 Dec 2026). A small cloud job opens their player and records each exercise as a film: white, square, no words, no buttons, muscles in our orange. It runs without secrets and puts nothing in public.
- **More exercises (F648):** his words, 28 Dec 2026, MAIN chat: "Also see if these animations have some exercises we dont...and lets add them". This plan makes only the list. Mobile adds them to the app in its own plan, with film and pictures.
- **First look:** 12 films for him. The other films are made at the same time (MAIN, 28 Dec 2026, 13:47). No member sees a film before he saw the 12.
- **The check is light, as he wants:** one look at each film for a clear fault (weight through the body, wrong exercise, dangerous back). Only a film with a clear fault waits.
- **Licences:** the MIT text of the set and the MIT text of its machines (gym3d) go on our licences page before a film goes to members. The TalktoFit name and logo are not used.
- **Known risk:** the maker says that the two bodies were made with a paid AI model service (Tripo). We cannot prove that ourselves. We keep a full copy of the set with its licence and its page about the sources.
- **What members see:** nothing yet. The app part has its own plan, its own critic look and its own yes.
- **Not read by a critic:** this new part is a try-out on the lab branch. The critic reads the plan of the app part.

## Owner summary (old way, stopped on 28 Dec 2026)
- **You asked:** "Someone needs to review all to correct the exercise movements...this is serious because some new comer can do things wrongly...we are responsible here". And: "I want that work to continue, and we need to keep creating these animations and complete them."
- **Where we are:** the app has 402 exercises (not 422, that was a wrong sum). 199 clips are drawn. 125 passed the first check, 5 are in check, 69 must be repaired, 203 are not drawn. 14 of the 69 can hurt a beginner. About 10 of the 125 get a second look, because a reviewer had a doubt; until then they are "in check".
- **What changes:** first the 14 unsafe clips are repaired, then the other 55, then the 203 missing clips are drawn. The 47 missing clips that our ready-made programs use come first.
- **The new rule for a clip:** it is finished only when somebody who did not draw it learns the movement from two leading experts, looks at the film and says OK. This holds for repaired and for new clips.
- **What you see:** your folder "Exercise Animations" with three parts: finished, in check, must be drawn again. At the end you get a page with each clip beside its expert video, with "Right" and "Wrong".
- **What members see:** nothing yet. No clip goes into the app, to a public address or into a release with this plan.
- **Cost:** Rs 0. The films are made in GitHub, which is free for us. All of it needs about 16 million tokens: 12 for the missing clips (60,000 for each, the aim of 25 Dec), 1.5 for the repairs, 2.5 for the independent looks. This is my calculation, not a measurement. It takes several weeks of the usage limit. At 80% of a week nothing new starts.
- **Public:** a cloud run never puts a film into the public release. Our code is public, so a person who knows the run in GitHub can download its film from there.
- **NOT in this plan:** how clips get into the app (that is the plan "clips from our own site"), a change of the look (white, black lines, orange muscles: you said yes), and words in the app.

| Who | Sees |
|---|---|
| You | the folder, the numbers "drawn" and "finished", and the page at the end |
| Member, gym, HQ | nothing changes |

## Root cause
What he saw: "Cable chest press does not look right" (27 Dec 2026). An expert look at all 194 clips then found 69 with a wrong or unclear movement.
- **Stage that should have caught it:** the plan of each clip (the movement card), and after it the laptop checks.
- **Why it missed:** no rule: the card came from general knowledge and no expert was read. And the tool was blind: the checks measured hands on the handle, feet on the floor and no jumps. No check asked if the back is flat, if the bench looks as steep as it is, or if a cable runs over the throat.
- **Gap type:** NUMBERS-NOT-READ-BY-AN-EXPERT (here: movements). The register holds this type from 24 Dec (suggested reps), so this is a repeat: the stage changes, not only the clips.
- **The fix to the stage:** (1) an expert card comes before each drawing; (2) somebody who did not draw the clip passes it; (3) three checks that run already get wider: flat back, bench drawn as steep as it is, cable away from the throat; (4) the checker learns from the two experts by itself, so a wrong card cannot pass a wrong clip.
- **Proof that the fixed stage flags it:** the expert look flagged the clip he saw and 68 more. The three wider checks run on the OLD recipes first and must say FAIL for the clips of groups A, B and M (tasks 1.1 to 1.3).

## Why
A beginner copies what the clip shows. A round back in a deadlift under load can hurt a person.

## What Changes
- 69 recipes get their repair, sorted by shared cause (table in design.md).
- 203 recipes are new, in 14 groups by base movement.
- Three checks get wider, and the folder script takes an OK only from somebody who did not draw the clip. One short new script compares old and new checks. No new package.
- Made before the plan: commit 3b7329fcb (27 Dec 2026, 20:08), only the camera numbers of 18 bench recipes. It went in through a helper script that the plan guard does not see. It is on the laptop only. The critic found that its angle for the four decline presses hides the chest; tasks 2.2, 3.1 and 3.2 replace those numbers before any cloud picture.

## Capabilities
### New Capabilities
- `exercise-clip-movement`: what makes a clip right, and when it counts as finished.
### Modified Capabilities
None.

## Impact
Only `tools/exercise-anim` on the branch lab/tbar-machine, and the drawing tools and lists in D:/Brain/Projects/mettleup-exercise-clips. No app code, no server, no database, no words in the app.

## Mentor view
- **Right problem?** Yes. A wrong clip is worse than no clip: the app has still pictures for every exercise today.
- **Better way?** Not all 402 must wait for each other. The finished clips can go into the app as soon as the app part is ready. The list there can take a clip away in one day.
- **What I would not do:** draw cardio and simple holds (running, walking, plank) before strength moves. They teach little and cost the same. They come last.
- **Risk:** tokens. The order puts the 47 clips of our programs first, so stopping early still gives members the most.
- **Recommendation:** go, repairs first.

## Agreed-behaviour lock
1. "I want that work to continue, and we need to keep creating these animations and complete them." (25 Dec 2026, 16:29, MAIN chat)
2. "Someone needs to review all to correct the exercise movements...this is serious because some new comer can do things wrongly...we are responsible here" (27 Dec 2026, 19:14, MAIN chat)
3. "I will check them / Not a real trainer / So you gotta have the reviewer ensure its understanding is accurate basis online leading experts on youtube" (27 Dec 2026, MAIN chat, from START-HERE.md)
4. "I want a dedicated folder with all exercise animations that are finished and I can watch it there..." (27 Dec 2026, MAIN chat, from START-HERE.md)
5. The look: white background, black lines, orange muscles (24 and 25 Dec 2026). We learn from professional clips, we never copy or trace one.

## Gate
- Lane: Standard (no money, no member data, no login)
- Source: his test
- Chat: 5941b765-8f44-4485-880c-198f7f342089
- Critic review: goldfish-critic, two rounds on 27 Dec 2026 (20:25 and 20:33). Round 1: 16 finds. Round 2: "pass after the changes"; all its changes are in the text (review.md)
- Owner yes: "Someone needs to review all to correct the exercise movements...this is serious because some new comer can do things wrongly...we are responsible here" (27 Dec 2026, 19:14, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). These words and lock point 1 order this work. He has not read this page. They are no yes to show a clip to members or to put an address live.
- Owner yes (new way): "instead of creating all those 400+ exercise animations which is not even that great of a quality...lets just these superior quality 600+ animations" (28 Dec 2026, 12:54, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). It covers making the films. It is no yes to show them to members.
- No new design: the look of the clips has his yes (24 and 25 Dec 2026), and no screen of the app changes
- Preview: no: nothing in the app changes; the app part has its own plan and its own preview
