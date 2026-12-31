# Profile: one bar "Your progress", and "Total kg lifted" on each workout (change id: profile-bar-and-total-kg, rows F679 and F680)

## Mentor view
- F680 is right. "Kg lifted" can be read as "the weight I lifted". It is all sets added up. One more word repairs that. I also add one short line on the page of a workout that shows how the number is made, because a word alone does not teach it.
- F679 is right. The five cards push the workouts far down, and most visits to Profile are for the workouts. One bar gives that room back.
- What it costs: Charts, Exercises, Records, Body and the reports are one tap deeper on the first visit. So the bar says what is inside, and it stays open until the app closes. The numbers at the top of Profile (workouts, records) stay in sight, but they are not buttons, so the page Records is one tap deeper too.
- What not to build: no setting for it, no memory of the bar over days, no new words for the charts. A chart over many weeks is not one workout, so its words do not change.
- My recommendation: build both as he asked.

## Owner summary
**What you asked (31 December 2026, 14:40):** "in the profile section, we have multiple cards under your progress section. I want all those cards collapsed, and your progress can be a expendable kind of a bar or something. And maybe we can use better words than your progress, or maybe your progress is fine. I don't know. You can decide. Secondly, on the same profile section, for each workout that we are showing, we are showing kg lifted, which should be total kg lifted. Today, a user got confused about what that is."

**What a member sees after it:**
- Profile has one bar, "Your progress". Under the name it says "Charts, exercises, records, body and reports". A tap opens it, a second tap closes it. The bar is closed when the app starts.
- Calendar and Badges stay where they are, outside the bar.
- Each workout says "Total kg lifted" (or "Total lb lifted").
- The page of a workout says how the number is made: "Total kg lifted is weight × reps, all sets added up. Example: 60 kg × 10 reps = 600 kg." Under it stand only the facts that are true for that workout, for example "Both dumbbells count: two of 20 kg are 40 kg." or "Warm-up sets do not count." The longest version, with a warm-up, two dumbbells, one side at a time, pull-ups and an assisted machine, is seven short sentences; most workouts show two or three. One of the pictures shows the longest version.

**Decided by me, because you said "You can decide":** the name stays "Your progress".

**Who sees what**

| Who | Sees | Can do | Why |
|---|---|---|---|
| Member with workouts | The closed bar, then Calendar, Badges and the workouts with "Total kg lifted" | Open the bar, open each page in it | The workouts come sooner, and the number is clear |
| New member with no workout | The closed bar; inside, the four rows and the line about the monthly report | Open the bar | Same place from the first day |
| Member who counts in pounds | "Total lb lifted", example in lb | The same | Own unit |
| Gym mate who opens a member's profile | "Total kg lifted" on each workout, and once "Body weight is not counted." | Read | Same words on both phones; body weight is private, so that number leaves it out |
| Owner, staff, trainer, HQ | Nothing new | Nothing | Their pages show weeks, not one workout |

**Other side**

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| A member opens or closes the bar | Nobody | Nothing | Not told | Never leaves the phone |
| A member gets the new app version | The member | "What's new": the two lines | In the app | At the first start of the new version |

**NOT in this plan:** the words on the share picture ("KG LIFTED"), on the charts, the reports, the gym ranking, the challenge and the gym panel. The page of one exercise keeps "Kg lifted", because it is one part of a workout. The small workout card in Calendar and in the history list shows only the number, "12,480 kg", with no label; it stays as it is. The text that a member copies into a chat and the facts line after a workout stay as they are.

**Pictures:** you see real pictures of both before the release, together with the other pages of the next app version.

**Questions:** none.

## Root cause
What he saw: a member read "Kg lifted 2,340" on a workout and did not understand the number. Stage that should have caught it: the words step (design, member words). Why it missed: the words were read by people who know how the number is made, and the check asked "is this word plain?", never "what does a new reader think this number is?". Each word is plain, but the pair can mean two things: the weight on the bar, or all sets added up. The page also gave no place to look it up. Type: NUMBER-WITH-TWO-MEANINGS (new in the gap register; it is wider than this case: it can happen with each number that is a sum, an average or a best). Repair of the stage: when a screen shows a number, the word check asks a fresh reader "say in your own words what this number is, and how you would work it out", and a wrong answer means other words or one line of help. Proof: the same question on the old words "Kg lifted 2,340" gives two answers (the heaviest weight, or all sets together), so the step flags it; on the new words with the example line it gives one. The row is in the gap register.

## Agreed-behaviour lock
| He said | Date, place | In the specs |
|---|---|---|
| "I want all those cards collapsed, and your progress can be a expendable kind of a bar" | 31 Dec 2026 14:40, MAIN chat, F679 | profile-page: The progress pages stand in one bar |
| "maybe your progress is fine. I don't know. You can decide." | the same | The bar is named "Your progress" |
| "for each workout that we are showing, we are showing kg lifted, which should be total kg lifted" | the same, F680 | workout-total: One workout's number is named as a total |
| "Let's remove the progress section, put it somewhere inside the profile"; the chart stays on top | 8 Nov 2026, R-403 (F199) | profile-page: order of the page stays; still works: chart and next-workout line |
| Profile keeps Calendar with "Log a past workout" | Release A, A6 | Calendar stays outside the bar |
| kg stands once on the page after a workout, in the orange card | 19 Dec 2026, R-1103 #11 (F438) | still works: orange card |
| Never "volume", never "Last" or "Today" for a workout | standing word rules | All new words |
| Share picture never counts body weight (R-858) | 26 Nov 2026 | Out of scope: the picture does not change |

## Impact
- Member app only (Android and iPhone, the same code). No database, no server, no watch.
- Nothing goes away. The cards fold behind one bar, which is his own order.
- The help pages for members get words that are right for the old and the new app.

## Capabilities
### New Capabilities
- `profile-page`: what stands on the Profile tab, and the bar "Your progress".
- `workout-total`: how the app names and explains the kg of one workout.

## Gate
- Lane: Standard
- Chat: f53e6344-7efc-43bd-8093-a9f1de8f4dfd
- Source: member report (a member did not understand "kg lifted"), told by the owner on 31 Dec 2026
- Owner yes: "I want all those cards collapsed, and your progress can be a expendable kind of a bar or something." (31 Dec 2026 14:40, MAIN chat bf17a1e8-61a8-4354-99ef-6f9a0fb49e74; F680 in the same message)
- No new design: the bar has the look of the app's own fold rows and of the Calendar row under it, no page gets another layout, and he sees real pictures before the release
- Preview: no: the next app version has one set of pictures for all its pages (order of MAIN, 31 Dec 2026), and this change is part of it
- Critic review: goldfish-critic, 31 Dec 2026, PASS AFTER REPAIRS, all 20 answered in review.md
