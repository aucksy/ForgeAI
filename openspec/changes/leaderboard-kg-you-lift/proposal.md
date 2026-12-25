# The gym leaderboard shows the kg you lift

## Owner summary

**What you asked (24 Dec 2026, 20:09 IST, "All A", question 5 of the 8 PM report):** "The gym leaderboard counts only the kg on the bar, the dumbbells or the machine, never body weight."

**My view, in 3 lines:**
- Build it. The old count is uneven: a pull-up counts the whole body, a push-up counts nothing.
- It is small: the phone counts in a new way and sends the same two numbers. No server change, no new screen, no money.
- A member who trains mostly with body weight drops on the "Kg lifted" list. The "Workouts" list opens first and still counts every workout the same.

**The rule in one line:** weight typed × reps, for working sets. Pull-ups and dips count only the weight that the member adds. An assisted machine counts 0.

**Example, one day each** (an example member of 70 kg)

| Day | Old number | New number |
|---|---|---|
| Push day with dips | 5,640 kg | 3,540 kg |
| Pull day, pull-ups with +10 kg | 3,660 kg | 2,400 kg |
| Assisted pull-up day | 2,550 kg | 1,350 kg |
| Only pull-ups, push-ups and a plank | 1,680 kg, 1 workout | 0 kg, 1 workout |

The sets behind each number are in the design.

**What happens to the kg that already count:** at the first open of the new version, the phone sends its 31 days (this day and the 30 before) again by the new rule. The list covers the past 30 days, so the number is right at once. The member reads why, in What's new and on the list.

**Words that change**

| Where | Before | After |
|---|---|---|
| "Kg lifted" list, under the tabs | (no line) | "Your number here counts the weight on the bar, dumbbells or machine. Pull-ups and dips count only the weight you add. Assisted pull-ups and dips count 0." |
| "Kg lifted" list, member not on it | "You are not on the list yet. Log a workout to join." | "You are not on this list yet. Log a set with a weight to join." |
| "Kg lifted" list, empty | "No workouts logged yet. Yours will show here after your next one." | "Nobody has logged a weight yet. Log a set with a weight to start this list." |
| Panel, new challenge, goal in kg | "Total kg a member lifts in these days, counted from the app." | "Total kg that each member lifts on the days of the challenge, from the workouts saved in the app. From app version 0.87.0, pull-ups and dips count only the added weight. For these two, older versions also count body weight." |
| Panel, empty "Kg lifted" list | "Nobody to show yet. Totals appear after members train and open the MettleUp app." | "No kg to show yet. Totals appear after members save a workout with weights in the MettleUp app." |
| What's new (a line you can pick) | (new) | "On the gym leaderboard, pull-ups and dips now count only the weight you add. Your kg may be lower than before." |

**A running kg challenge, both sides of it:** a member who updates can drop below the goal. A member with an old version still counts body weight and can reach the goal sooner. The gym's panel says both, and the gym can add free days by hand.

**Old winners:** a kg challenge that is over keeps its winners with their old count on the gym's panel for up to 12 months, and "Copy this list" copies them.

**Questions for you:** none. My picks stand in the design.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member in a gym | The kg that they lifted on the "Kg lifted" list and in a kg challenge, with one line that says what counts | As today |
| Member who trains only with body weight | Their place on the "Workouts" list as today; on "Kg lifted" the line that says how to join it | Log a set with a weight |
| Member with no gym | No change | As today |
| Other members of the gym | The new number of each member | As today |
| Gym owner and staff | The new numbers on the Challenges page, and two news lines: why some went down, and that old versions still count body weight | As today |
| Trainer, HQ | No change | As today |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The member opens the new version for the first time | Gym mates, owner, staff | The member's kg by the new rule | The list; the owner also by the news on the panel | Under 60 seconds after the app opens with internet; they see it at their next look at the list |
| The member saves a workout with pull-ups | The same people | Only the added weight joins the total | The list | Under 60 seconds |
| The owner sets a kg goal | Members | Their progress, counted by the new rule | The Ranking part of the Gym tab, as today | Up to 10 minutes, as today |

## Mentor view

**Right problem?** Yes. The list is called "Kg lifted", so it must show the kg that the member lifted. Today one kind of exercise adds a number that nobody typed. The share picture, the gym mate's page and the trainer's chart already leave it out. The leaderboard is the last one.

**What a body-weight member loses, honestly.** Pull-ups and dips without a belt fall to 0 kg. A member who does only these leaves the "Kg lifted" list. That feels unfair to somebody who works hard, and I do not hide it. Two things make it bearable:
- The first list, "Workouts", counts their training in full. It opens first.
- The old rule was no fairer. Push-ups, squats without a weight, planks and runs already counted 0 kg.

**Is there a fairer simple way?** The count of workouts is that way, and it is live already. So nothing new is needed as a second order. All ready-made challenges count workouts or visits, none counts kg. A gym with many body-weight members can pick one of these.

**What I would not build now**
- A list for reps, a points system, or classes. Each needs its own rules and words. The next step is to see if members ask for one.
- A mark on the server that says by which rule a number was counted. It needs a live database change for some weeks of use.
- A rule that keeps the old count for a running kg challenge. The challenge and the list read the same days, so body weight would stand on the list for up to a month. That is against your decision, and a member with an old version would still have the better count. Only a server change could keep the two apart.

**Cost and risk:** small. The largest risk is a member in a running kg challenge whose progress goes down. See "Known limits".

**My recommendation:** build it now, for the release after the Saturday release.

## What changes

1. The phone makes the leaderboard number with the rule that the share picture already uses.
2. The first open of the new version replaces the past 31 days on the server.
3. The "Kg lifted" list, and a kg challenge while it runs, say what counts. The two empty lines of that list are true for a member with no weights.
4. The panel's kg goal says what counts and from which app version. The empty "Kg lifted" list there has true words. The owner and the staff get two news lines.
5. Two help articles say what counts.

## Known limits

- **Two rules in one list for some time.** A phone with an old version keeps sending the old count until it gets the new version. Nothing forces an update, so there is no end date. For each member, all their days change together at the first open.
- **A running kg challenge is not even for some time.** A member who updates is counted again for all its days, and can drop below a goal that was reached. A member with an old version keeps body weight in the count and can reach the goal sooner. The gym confirms each winner and can add free days by hand. The panel tells it both.
- **A challenge that ended.** A kept result never changes: its winners stay on the panel with their old count for up to 12 months, also in "Copy this list". The server keeps it at the first look at the list or the Challenges page after the end. If nobody in the gym has looked yet, the number at that first look counts.
- **An assisted exercise that was logged with a plain weight** (an old log or an import) counts that weight as lifted. The app cannot tell that it was help.
- **A reinstall.** When the gym joins a member's two entries, each day keeps the greater kg. An old count can be back until the next send of the phone, which puts it right.
- **The oldest day, older than this plan.** The server clears 32 days and the phone sends 31. After a 31-day challenge, its first day can be lost for a member who opens the app before anybody looked at the result. It needs its own row: see "Not in this change".
- **A member who types their own weight** as the weight of a pull-up in an exercise of the kind "Weight and reps" still gets it counted. The app cannot know it.

## Agreed-behaviour lock

- "The gym leaderboard counts only the kg on the bar, the dumbbells or the machine, never body weight." (owner, 24 Dec 2026, "All A").
- The list covers the past 30 days, with "Workouts" and "Kg lifted", the top 10 and your own place (owner, 26 Oct 2026). It stays.
- Names show only when the member switches it on (owner, 26 Oct 2026). It stays.
- Everyone who reaches the goal wins (owner, 26 Oct 2026), and the gym confirms each winner before the free days are added (live today). It stays.
- The paragraph on "What my gym can see" is the owner's approved text (5 Dec 2026). It stays word for word and stays true.
- Warm-ups never count, and two dumbbells count both (Phase 2). It stays.
- The member's own totals keep their rule. This plan does not touch them.

## Not in this change

| Left out | Why |
|---|---|
| The member's own numbers: Profile, history, finish screen, reports, records, badges, the Next line | Only the member sees them. A change would move every past total. |
| The gym mate's page and the trainer's chart | They already leave body weight out. One difference stays: for two dumbbells they count one, the leaderboard counts both. It is older than this plan and needs its own small change. |
| The privacy notice, the terms, the data agreement, the store texts | Each sentence stays true: "how many workouts you logged and kg you lifted". |
| A server change | A new send already replaces the old days. |
| The oldest day (the server clears from 31 days back, the phone sends from 30 days back) | The server would take the day. But the privacy notice says "each day of the last 31 days. Nothing else", and this day and 31 before it are 32. A change of the notice asks every member to tick again. That is its own decision and its own row. |

**Nothing is removed.** A member with no weights in 30 days is not on the "Kg lifted" list, as today for a member who only runs.

## Roles and surfaces

Member app on Android and iPhone (shared code). Gym panel: one hint, one empty line, two news lines, two help articles. Server, HQ, watch, website: no change. A workout from the watch is saved on the phone and counts there.

## Gate

- Lane: Full: the numbers of a member on the server are replaced at an app update, and a kg challenge can give free membership days
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: new work
- Critic review: review.md, 24 Dec 2026: a fresh critic read the plan and the code; all 10 points are answered there
- Preview: no: same layout; one number counts by a new rule and a few short lines explain it
- No new design: no new screen, card, pop-up or page; one text line under the tabs and new words in two lines that exist
- Card: R-1157 (tracker row F485; the question stands on R-856, question 5 of the 8 PM report)
- Owner yes: "All A" (24 Dec 2026, 20:09 IST), question 5 of the 8 PM report
