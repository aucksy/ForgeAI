# R-1330: totals stay right after a move to a new phone (change id: library-counting-restored)

## Owner summary
- **What goes wrong today:** a member gets the workouts back from the MettleUp account, and some totals are wrong, mostly double: Dumbbell Curl, 24 kg x 10, shows 480 kg, not 240 kg.
- **Who is hit:** members who brought workouts in from Hevy, and members who changed "Counting" on an exercise. It happens on a new phone, and also on the same phone after a reinstall or "Start over".
- **Why:** the phone knows how the weight of each exercise counts (one dumbbell, or two). The account copy does not hold that.
- **The repair:** the account copy gets one small list with it. A phone that gets the workouts back uses the list, for exercises that have no sets on it yet.
- **When it protects:** after the update, once the member opens the app with internet. Nothing to tap. A phone lost before that is not protected.
- **What members see:** no new screen, button or word. No total on a phone that is in use changes by itself.
- **One rare case stays:** a member already moved to phone B, logged there with the double total, and then opens the old phone A one more time after the update. A third phone then shows B's workouts with the other total. Card R-1332 is for them.
- **Not repaired now:** phones whose totals are already wrong stay wrong. The member can correct one workout at a time (open it, Edit, Counting) and should keep the old phone. Card R-1332 is for them.
- **Also repaired:** the same fault in the backup file, and exercises whose added weight disappeared after a restore.
- **Cost:** no money, no server change. **My view:** build it now; every phone lost before the update loses this for good.

## Mentor view
- Right problem? Yes: doubled totals in the first minute on a new phone cost trust, and a Hevy import sets this by itself, so the member has no hint of the cause.
- Smaller is better: the first plan also sent all affected workouts again. That could bring back deleted workouts, and could put a wrong total over a right one. This plan sends no workout again and never changes a set in the account.
- Not built: a search for wrong totals. An imported workout has no mark, so the app would sometimes "repair" right totals.

## Root cause
The plan of the account copy (tracker #50) listed own exercises and rest times, but not what a phone can change on a LIBRARY exercise. The backup file, made one day later, has that list ("libraryEdits"); nobody compared the two.
Type: "data that only the phone knows is missing in one of the copies". Fix for the type: task 4.2, a test that names every such column for both copies.

## Agreed behaviour that stays
- The newest edit wins; no workout twice; what was deleted here stays deleted here (R-1132). Changing "Counting" never changes old sets.
- An own exercise keeps its counting after a restore (R-1260, D12). Old app versions keep working with the same account.
- Frozen: `src/engine/*`, `src/db/schema.ts`. No database column, no server change, no change of the backup file's format.

## What changes
1. One small item in the account copy (kind `p`, id `count`): for each library exercise that this member counts or logs another way than the library: how, and when that was changed.
2. A bring-back uses it only for an exercise that has no sets on this phone.
3. The backup file: with "Replace" and with "Add", the file's sets keep the total they had in the file, and this phone's own sets keep theirs.
4. A background bring-back writes nothing while a workout runs.

## Roles and surfaces
Member on Android and iPhone (one shared code): totals, records, charts, week and month reports, share picture, and the leaderboard numbers sent from this phone. Watches: no code. Owner, staff, trainer: only the leaderboard numbers. HQ: nothing. Nothing users see goes away.

## Who sees what
| Role or state | Sees and can do |
|---|---|
| Member, one phone, never restored | the same totals. Without internet, Settings can count one more waiting change until the copy is sent |
| New phone, reinstall or "Start over" after the update was opened once with internet | every total as before; the exercise goes on counting as before |
| The same, but the update was never opened | as today: these totals can be wrong |
| New phone first, the old phone gets the update later | as today: these totals stay wrong on the new phone (R-1332). A phone that restores after that is right for what the old phone logged |
| Two phones in use that count differently | as today; no total changes by itself |
| Already wrong before the update | stays wrong; one workout at a time can be corrected (Edit, Counting) |
| Signed out, no account, demo data, under 18 | no change |

## Other side
| Action | Who must know | What they see | How fast |
|---|---|---|---|
| Member restores | gym leaderboard | the right kg for the days it covers | at this phone's next leaderboard send |
| Member changes Counting on phone 1 | phone 2 | only an exercise without sets there takes it | at phone 2's next bring-back |

## Known limits
- Two phones that both hold sets of one exercise and count it differently: the workouts of the other phone can show another total here, as today. NEW with this change: a third phone takes the newest list, so it can show the workouts of the phone without that setting with the other total (20 kg x 10: 200, not 400).
- Two phones that send this list in the same second: one of the two can be written over; the phone sends its row again at its next real change.
- A file restored with "Replace" that names another counting than the account's newer workouts: those can be read the file's way, as today. The restore is this member's newest choice, so a later new phone reads them that way too.
- Undo of a file restore whose workouts were already copied: by reading the code, those workouts can come back from the account at the next copy. That is so today and is not part of this card.
- Changes made before the update have no known time. When two phones differ on such a one, the first phone that sent it wins in the list; a change made after the update always wins over it.
- A member changes the setting of an exercise that has no sets on this phone, and the account's list has an older row for it: the next bring-back puts the older setting back. The newer one was never told, because a setting is told only with a first set.
- Changes made while signed out get the time of the sign-in, not the time of the change: nobody looked in between.
- A phone whose date runs ahead: its change can win for up to one day over a change that another phone made without knowing of it. The server allows an item to be one day ahead.

## Later
**R-1332, phones that are already wrong (outline)**
1. Who: a restore made by an app version before this change; sets without a counting, exercise counted the library's way.
2. The old phone alive: after this change its list is in the account. That is the only sure source.
3. On the wrong phone, "Bring back my workouts" finds a list that differs from this phone for an exercise with sets.
4. It then asks the member: "Dumbbell Curl: 24 kg x 10. Is that 240 kg or 480 kg?" Never by itself.
5. The answer is written on this phone's sets of that exercise that have no counting of their own.
6. These sets then go up as a real edit of the member: the newest edit wins, on every phone.
7. The old phone gone: the same question from the Counting menu ("also change my old sets").
8. Needs a design and his yes (a new question on a screen).
9. A count first: how many members have an import and a restore before this release.
10. The help article for hit members belongs to that card.

**R-1331, the rest of the family (outline):** hidden exercises (they fit the same list as one more place in a row), marks of moved imported workouts, weekly goal, plates and weight steps. Not in this change.

## Gate
Lane: Full
Chat: planning helper of MAIN; MAIN writes its own session id here
Source: my find
Critic review: 25 Dec 2026 08:33, "repair plan first"; the smaller plan: 25 Dec 2026 08:59, "build with these changes", all 10 are in (table at the end of design.md)
Preview: no: no screen changes; only numbers after a restore
No new design: no screen, word or layout in the app changes
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues" (23 Dec 2026 17:23). No screen, word or layout changes; the release itself needs his "release".
