# R-728 examples table (change-360 G3 examples check)

Made by a Python twin of the four rules (scratch script r728_examples.py, run 30 Nov 2026), because this laptop cannot run the app's TypeScript (no heavy work here; the local test runner is broken). The same answers are locked against the real code in apps/mobile/test/tracker/r728ProgressTruth.test.ts, which runs in cloud CI. Histories: empty, one workout, many, a long break, a custom exercise, the edge of day in India (Asia/Kolkata). Settings: Units kg and lb (Strength line), Progress range 7 and 30 days (body map).

## D-79 Ready today: the line under a tapped Chest (today Wed 4 Nov 2026, 17:30 India)

| History | Setting | Today's line | After R-728 | Compared with (which workout counts) |
|---|---|---|---|---|
| empty: nothing logged | - | Chest is ready. (no line about sets) | same | no workout in the last 3 days |
| one workout: Tue 6 sets | - | Your last workout gave it 6 sets. | Your workout yesterday gave it 6 sets. | the workout whose rest ends last (2026-11-03); newest workout is 2026-11-03 with 6 sets |
| many: Tue 6 sets (20:00), Wed 1 set (07:30) | - | Your last workout gave it 6 sets. | Your workout yesterday gave it 6 sets. | the workout whose rest ends last (2026-11-03); newest workout is 2026-11-04 with 1 set |
| many: Mon 6 sets, Tue 2 sets, Wed 3 sets | - | Your last workout gave it 3 sets. | Your workout today gave it 3 sets. | the workout whose rest ends last (2026-11-04); newest workout is 2026-11-04 with 3 sets |
| long break: last chest workout 10 days ago | - | Chest is ready. (no line about sets) | same | no workout in the last 3 days |
| custom exercise: own floor press, 4 sets today | - | Your last workout gave it 4 sets. | Your workout today gave it 4 sets. | the workout whose rest ends last (2026-11-04); newest workout is 2026-11-04 with 4 sets |
| edge of day: started Tue 23:30, ended Wed 00:40 (India), 5 sets | - | Your last workout gave it 5 sets. | Your workout yesterday gave it 5 sets. | the workout whose rest ends last (2026-11-03); newest workout is 2026-11-03 with 5 sets |
| edge of day: started Wed 00:10 (India), 3 sets | - | Your last workout gave it 3 sets. | Your workout today gave it 3 sets. | the workout whose rest ends last (2026-11-04); newest workout is 2026-11-04 with 3 sets |

## D-80 Charts > Strength score: the line under the chart

Body weight on each point is the newest weigh-in on or before that day; months before the first weigh-in use the first one (services/analytics.ts, unchanged).

| History (month-end points) | Units | Scores drawn | Today's line | After R-728 | Compared with |
|---|---|---|---|---|---|
| empty: no weigh-in, no lifts | kg | no score | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| empty: no weigh-in, no lifts | lb | no score | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| one workout: Bench 100 (Nov), weigh-in 80 | kg | 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| one workout: Bench 100 (Nov), weigh-in 80 | lb | 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| many: Bench grows 90 -> 100, weight flat 80 | kg | 75 / 79 / 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| many: Bench grows 90 -> 100, weight flat 80 | lb | 75 / 79 / 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| many: Deadlift logged first in Nov (120) | kg | 83 / 73 | (no line) | Down from 83 at the end of October: Deadlift is now part of the score. | the last two points with a score (month ends, the last is today) |
| many: Deadlift logged first in Nov (120) | lb | 83 / 73 | (no line) | Down from 83 at the end of October: Deadlift is now part of the score. | the last two points with a score (month ends, the last is today) |
| many: Squat + Deadlift first, weight 80 -> 84 | kg | 83 / 64 | (no line) | Down from 83 at the end of September: Barbell Squat and Deadlift are now part of the score, and body weight went up from 80 kg to 84 kg. | the last two points with a score (month ends, the last is today) |
| many: Squat + Deadlift first, weight 80 -> 84 | lb | 83 / 64 | (no line) | Down from 83 at the end of September: Barbell Squat and Deadlift are now part of the score, and body weight went up from 176.4 lb to 185.2 lb. | the last two points with a score (month ends, the last is today) |
| long break: no lifting Aug-Nov, weight 80 -> 86 | kg | 83 / 81 / 79 / 78 | (no line) | Down from 79 at the end of October: body weight went up from 84 kg to 86 kg. | the last two points with a score (month ends, the last is today) |
| long break: no lifting Aug-Nov, weight 80 -> 86 | lb | 83 / 81 / 79 / 78 | (no line) | Down from 79 at the end of October: body weight went up from 185.2 lb to 189.6 lb. | the last two points with a score (month ends, the last is today) |
| long break: weight went down 86 -> 80 | kg | 78 / 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| long break: weight went down 86 -> 80 | lb | 78 / 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| custom exercise: own 'Incline Bench (Smith)' 70 first in Nov | kg | 83 / 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| custom exercise: own 'Incline Bench (Smith)' 70 first in Nov | lb | 83 / 83 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| first weigh-in in Nov (78); Bench 100 since Aug | kg | 85 / 85 / 85 / 85 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| first weigh-in in Nov (78); Bench 100 since Aug | lb | 85 / 85 / 85 / 85 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| edge of day: weigh-in 31 Oct 23:50 India (80 -> 83) | kg | 80 / 80 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |
| edge of day: weigh-in 31 Oct 23:50 India (80 -> 83) | lb | 80 / 80 | (no line) | (no line) | the last two points with a score (month ends, the last is today) |

## D-77 body map (Progress); Ready today uses the same rule with rest states

| Sets this range | Range | Today (colour and tap) | After R-728 | Not trained line (unchanged) | Compared with |
|---|---|---|---|---|---|
| empty | 7 days | Front shoulders cap level 0: tap opens Front shoulders (0 sets); Rear shoulders cap level 0: tap opens Rear shoulders (0 sets) | tap opens Front shoulders (0 sets); tap opens Rear shoulders (0 sets); no note | Not trained: Front shoulders, Side shoulders, Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| empty | 30 days | Front shoulders cap level 0: tap opens Front shoulders (0 sets); Rear shoulders cap level 0: tap opens Rear shoulders (0 sets) | tap opens Front shoulders (0 sets); tap opens Rear shoulders (0 sets); no note | Not trained: Front shoulders, Side shoulders, Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Lateral Raise x 4 | 7 days | Front shoulders cap level 2: tap opens Front shoulders (0 sets); Rear shoulders cap level 2: tap opens Rear shoulders (0 sets) | tap opens Side shoulders (4 sets); tap opens Side shoulders (4 sets); note shows | Not trained: Front shoulders, Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Lateral Raise x 4 | 30 days | Front shoulders cap level 1: tap opens Front shoulders (0 sets); Rear shoulders cap level 1: tap opens Rear shoulders (0 sets) | tap opens Side shoulders (4 sets); tap opens Side shoulders (4 sets); note shows | Not trained: Front shoulders, Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Lateral Raise x 12 | 7 days | Front shoulders cap level 4: tap opens Front shoulders (0 sets); Rear shoulders cap level 4: tap opens Rear shoulders (0 sets) | tap opens Side shoulders (12 sets); tap opens Side shoulders (12 sets); note shows | Not trained: Front shoulders, Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Lateral Raise x 12 | 30 days | Front shoulders cap level 2: tap opens Front shoulders (0 sets); Rear shoulders cap level 2: tap opens Rear shoulders (0 sets) | tap opens Side shoulders (12 sets); tap opens Side shoulders (12 sets); note shows | Not trained: Front shoulders, Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Rear Delt Fly x 4 | 7 days | Front shoulders cap level 0: tap opens Front shoulders (0 sets); Rear shoulders cap level 2: tap opens Rear shoulders (4 sets) | tap opens Front shoulders (0 sets); tap opens Rear shoulders (4 sets); no note | Not trained: Front shoulders, Side shoulders | the cap's colour = the higher of its own head and side shoulders |
| Rear Delt Fly x 4 | 30 days | Front shoulders cap level 0: tap opens Front shoulders (0 sets); Rear shoulders cap level 1: tap opens Rear shoulders (4 sets) | tap opens Front shoulders (0 sets); tap opens Rear shoulders (4 sets); no note | Not trained: Front shoulders, Side shoulders | the cap's colour = the higher of its own head and side shoulders |
| Overhead Press x 4 | 7 days | Front shoulders cap level 2: tap opens Front shoulders (4 sets); Rear shoulders cap level 1: tap opens Rear shoulders (0 sets) | tap opens Front shoulders (4 sets); tap opens Side shoulders (2 sets); note shows | Not trained: Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Overhead Press x 4 | 30 days | Front shoulders cap level 1: tap opens Front shoulders (4 sets); Rear shoulders cap level 1: tap opens Rear shoulders (0 sets) | tap opens Front shoulders (4 sets); tap opens Side shoulders (2 sets); note shows | Not trained: Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Overhead Press x 6 + Lateral Raise x 6 | 7 days | Front shoulders cap level 3: tap opens Front shoulders (6 sets); Rear shoulders cap level 3: tap opens Rear shoulders (0 sets) | tap opens Front shoulders (6 sets); tap opens Side shoulders (9 sets); note shows | Not trained: Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Overhead Press x 6 + Lateral Raise x 6 | 30 days | Front shoulders cap level 1: tap opens Front shoulders (6 sets); Rear shoulders cap level 1: tap opens Rear shoulders (0 sets) | tap opens Front shoulders (6 sets); tap opens Side shoulders (9 sets); note shows | Not trained: Rear shoulders | the cap's colour = the higher of its own head and side shoulders |
| Face Pull x 3 + Lateral Raise x 8 | 7 days | Front shoulders cap level 3: tap opens Front shoulders (0 sets); Rear shoulders cap level 3: tap opens Rear shoulders (3 sets) | tap opens Side shoulders (8 sets); tap opens Side shoulders (8 sets); note shows | Not trained: Front shoulders | the cap's colour = the higher of its own head and side shoulders |
| Face Pull x 3 + Lateral Raise x 8 | 30 days | Front shoulders cap level 1: tap opens Front shoulders (0 sets); Rear shoulders cap level 1: tap opens Rear shoulders (3 sets) | tap opens Side shoulders (8 sets); tap opens Rear shoulders (3 sets); note shows | Not trained: Front shoulders | the cap's colour = the higher of its own head and side shoulders |
| Cable Y-Raise x 5 | 7 days | Front shoulders cap level 2: tap opens Front shoulders (0 sets); Rear shoulders cap level 2: tap opens Rear shoulders (2.5 sets) | tap opens Side shoulders (5 sets); tap opens Side shoulders (5 sets); note shows | Not trained: Front shoulders | the cap's colour = the higher of its own head and side shoulders |
| Cable Y-Raise x 5 | 30 days | Front shoulders cap level 1: tap opens Front shoulders (0 sets); Rear shoulders cap level 1: tap opens Rear shoulders (2.5 sets) | tap opens Side shoulders (5 sets); tap opens Rear shoulders (2.5 sets); note shows | Not trained: Front shoulders | the cap's colour = the higher of its own head and side shoulders |
| custom: own band pull-apart x 4 + Lateral Raise x 4 | 7 days | Front shoulders cap level 2: tap opens Front shoulders (0 sets); Rear shoulders cap level 2: tap opens Rear shoulders (4 sets) | tap opens Side shoulders (4 sets); tap opens Rear shoulders (4 sets); note shows | Not trained: Front shoulders | the cap's colour = the higher of its own head and side shoulders |
| custom: own band pull-apart x 4 + Lateral Raise x 4 | 30 days | Front shoulders cap level 1: tap opens Front shoulders (0 sets); Rear shoulders cap level 1: tap opens Rear shoulders (4 sets) | tap opens Side shoulders (4 sets); tap opens Rear shoulders (4 sets); note shows | Not trained: Front shoulders | the cap's colour = the higher of its own head and side shoulders |

## C-54 Before and after share sheet: every pick

| Pair | Slot | Photo tapped | Today | After R-728 | Compared with |
|---|---|---|---|---|---|
| Before Jan 10, After Sep 1 | tap Before | Jan 10 | Before Jan 10, After Sep 1 | Before Jan 10, After Sep 1 | photo day, then the time it was added |
| Before Jan 10, After Sep 1 | tap Before | Jun 10 08:00 | Before Jun 10 08:00, After Sep 1 | Before Jun 10 08:00, After Sep 1 | photo day, then the time it was added |
| Before Jan 10, After Sep 1 | tap Before | Jun 10 19:00 | Before Jun 10 19:00, After Sep 1 | Before Jun 10 19:00, After Sep 1 | photo day, then the time it was added |
| Before Jan 10, After Sep 1 | tap Before | Sep 1 | Before Sep 1, After Jan 10  WRONG: newer is Before | Before Jan 10, After Sep 1 (that photo is greyed out: already in the other slot) | photo day, then the time it was added |
| Before Jan 10, After Sep 1 | tap After | Jan 10 | Before Sep 1, After Jan 10  WRONG: newer is Before | Before Jan 10, After Sep 1 (that photo is greyed out: already in the other slot) | photo day, then the time it was added |
| Before Jan 10, After Sep 1 | tap After | Jun 10 08:00 | Before Jan 10, After Jun 10 08:00 | Before Jan 10, After Jun 10 08:00 | photo day, then the time it was added |
| Before Jan 10, After Sep 1 | tap After | Jun 10 19:00 | Before Jan 10, After Jun 10 19:00 | Before Jan 10, After Jun 10 19:00 | photo day, then the time it was added |
| Before Jan 10, After Sep 1 | tap After | Sep 1 | Before Jan 10, After Sep 1 | Before Jan 10, After Sep 1 | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap Before | Jan 10 | Before Jan 10, After Jun 10 19:00 | Before Jan 10, After Jun 10 19:00 | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap Before | Jun 10 08:00 | Before Jun 10 08:00, After Jun 10 19:00 | Before Jun 10 08:00, After Jun 10 19:00 | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap Before | Jun 10 19:00 | Before Jun 10 19:00, After Jun 10 08:00  WRONG: newer is Before | Before Jun 10 08:00, After Jun 10 19:00 (that photo is greyed out: already in the other slot) | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap Before | Sep 1 | Before Jun 10 19:00, After Sep 1 | Before Jun 10 19:00, After Sep 1 | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap After | Jan 10 | Before Jan 10, After Jun 10 08:00 | Before Jan 10, After Jun 10 08:00 | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap After | Jun 10 08:00 | Before Jun 10 19:00, After Jun 10 08:00  WRONG: newer is Before | Before Jun 10 08:00, After Jun 10 19:00 (that photo is greyed out: already in the other slot) | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap After | Jun 10 19:00 | Before Jun 10 08:00, After Jun 10 19:00 | Before Jun 10 08:00, After Jun 10 19:00 | photo day, then the time it was added |
| Before Jun 10 08:00, After Jun 10 19:00 | tap After | Sep 1 | Before Jun 10 08:00, After Sep 1 | Before Jun 10 08:00, After Sep 1 | photo day, then the time it was added |
