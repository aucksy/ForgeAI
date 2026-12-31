# names-for-verified (R-1427)

## Owner summary

A person who scans a gym's poster and joins, but does not verify the number, could read the names on the gym's leaderboard and the workouts that members share. Only members who switched sharing on were seen. Since 30 December 2026, 20:03, such a person sees only the own row. A verified member, and a person on the gym's list, sees everything as before. It cost nothing: one small database step, no new app, no new panel.

Nothing is removed from a member. No question for you.

### Who sees what

| Who | Leaderboard | A gym mate's workouts |
|---|---|---|
| Verified with WhatsApp, or on the gym's list | as before | as before |
| Joined, not verified, has workouts | the own row, the own place, the own challenge number | "This member is not sharing their workouts right now." |
| Joined, not verified, no workouts | "No workouts logged yet. Yours will show here after your next one." | the same line |
| Left the gym | refused, as before | refused, as before |
| Owner, desk, HQ | no change | no change |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| A person verifies the number later | that person | all names and shared workouts | the next look at the page | at once |

## Mentor view

Right problem: the app promises "other members see your name", and a stranger with a poster is not a member. Simpler way: take the names away for all; that would take a page from true members. This step uses the rule that the plan, the diet and the check-in have already (0121, 0208).

## Agreed-behaviour lock

- R-133, 0037: only members who switch their name on are on the leaderboard. Stays.
- 0040: only members who share are readable by gym mates. Stays.
- 0223: visit challenges show each person the own number. Stays.

## Root cause

- What happened: "joined with the gym's code" was taken as "is a member of the gym".
- Stage that missed it: "Who sees what". The plans of 0037 and 0040 had no row for a person who joined and is not verified.
- Type: a stranger reads what is meant for members. Same family, looked at on 28 December 2026: plan, diet and check-in ask for a verified person already.

## Gate

Lane: Full
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8, taken over on 30 Dec 2026 (chat swap) by e2744821-a99c-4af6-b39c-9b21261fe330
Source: order of the main chat, 28 Dec 2026, 09:59 IST; tracker card R-1427
Owner yes: "Yes, put it live" (29 Dec 2026, 20:28:56 IST, main chat, to the question about the next gym panel, HQ, 0224 and 0225 on 30 December after 20:00) and "Yes" (30 Dec 2026, 06:28:18 IST, question 90)
Critic review: openspec/changes/names-for-verified/review.md (30 Dec 2026)
No new design: no screen changes
Preview: no: no change in the Android app
