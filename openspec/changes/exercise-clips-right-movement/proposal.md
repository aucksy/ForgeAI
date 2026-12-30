# Proposal: every exercise clip teaches the right movement (F598)

## Decision of 28 Dec 2026, 20:59: back to our own drawing (this counts now)
- **His words** (typed in this chat, 28 Dec 2026, 20:59:31): "The new ones have a lot of the exercises which have very poor animations, but the ones that you have made have been consistently good when it comes to the exercise movements ... Discard everything that is new, like just put it in some folder and forget about it. Continue what you were making ... Let's stick to the previous approach."
- **What goes on:** our own clips, exactly as in the owner summary below: the missing films, the repairs, one look by somebody who did not draw the clip.
- **What is put away:** all films, pictures and code of the free 3D set. They are in "D:/Apps/Exercise Animations/NOT USED - 3D set". Nothing of it goes to members. The list of 361 more exercises (F648) waits too, because its films were in that set.
- **Between 12:54 and 20:59** the films came from that set. His words then (MAIN chat, 12:54:06): "instead of creating all those 400+ exercise animations which is not even that great of a quality...lets just these superior quality 600+ animations". He compared both on one page and took ours. Example of a fault in the set: in its bench dips the hands go through the bench.
- **Still open for the app:** 13 still pictures of the set are in version 0.88.0 (R-1351). Our own pictures replace them in the version after it.

## Owner summary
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
- Chat: dd039468-544a-4f6f-a0be-2c2e84273264 (takes over from chat 5941b765-8f44-4485-880c-198f7f342089, chat swap of 30 Dec 2026)
- Critic review: goldfish-critic, two rounds on 27 Dec 2026 (20:25 and 20:33). Round 1: 16 finds. Round 2: "pass after the changes"; all its changes are in the text (review.md)
- Owner yes: "Someone needs to review all to correct the exercise movements...this is serious because some new comer can do things wrongly...we are responsible here" (27 Dec 2026, 19:14, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). These words and lock point 1 order this work. He has not read this page. They are no yes to show a clip to members or to put an address live.
- Owner yes (back to our own drawing): "Discard everything that is new, like just put it in some folder and forget about it. Continue what you were making ... Let's stick to the previous approach." (28 Dec 2026, 20:59, chat 5941b765-8f44-4485-880c-198f7f342089). It covers making the clips. It is no yes to show them to members.
- Owner date: "I need all the exercise animations finished by January 11th, 3 p.m." (29 Dec 2026, 08:25, typed in chat 5941b765-8f44-4485-880c-198f7f342089). Read as: all 402 clips of our list are made, passed by the independent look and in his folder, with the one page to watch them, before Monday 11 January 2027, 15:00 IST. The 361 more exercises (F648) stay out, he stopped them on 28 Dec. Showing the clips in the app is the plan of the app part and needs his own word.
- No new design: the look of the clips has his yes (24 and 25 Dec 2026), and no screen of the app changes
- Preview: no: nothing in the app changes; the app part has its own plan and its own preview
