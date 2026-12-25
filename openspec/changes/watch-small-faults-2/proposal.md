# Small faults of the Android watch app, part 2

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the faults of the audit list. This is card R-1179: the small faults of the watch that need no new decision from you.

| Moment | Before | After |
|---|---|---|
| You use pounds, the planned weight was set in kilos, and you log it on the watch with no change | 22.5 kg is saved as 22.498 kg, and 32.5 kg as 32.523 kg. The same 32.5 kg dumbbell then gives a false "Heaviest weight" record. Sets from the watch and from the phone count as two weights, so your next target can be wrong | The planned weight is saved, as with a tick on the phone |
| First set of an exercise on the watch | "Tap a number, then turn the crown" (the tap is not needed) | "Turn the crown for reps, tap for weight" |
| You tap Done and no rest follows | Done is grey and nothing says why, for up to 10 seconds | "Saving…" stands over the boxes until the phone answers |
| Heart rate, rest alerts or steps question | "Not now" looks like plain words and stands very close to "Allow" | "Not now" has an outline, is as wide as "Allow", and has three times the space above it |
| A watch set waits for the phone app, long exercise name, your text size | "Open MettleUp to save Single-Arm Overhead…" (the set number is cut) | "Set 4 is not saved yet", with the exercise name in the line under it |

A screen reader now says "Done, button, off" when Done is grey.

**Sets that are already saved with a wrong weight stay as they are**, and so does a false record that one of them gave. The app cannot know which of them you chose yourself.

**My view:** build these, the pounds first: a false record is the one fault here that says something untrue about your training. The others are small and need no new screen.

**Who sees what** and **Other side:** the two tables stand in design.md; in short, only the member sees a change, on his watch, in his saved weights and in one note on his phone.

**Cost:** 16 tasks, about 2 watch runs, 2 code runs and 1 phone run in the cloud. No database, no money. New words: the three tips, "Saving…" and the note.

**Not here, they wait for your yes:** the line that offers heart rate and alerts again after "Not now", new pictures on the rest card, long names in the rest, and a report when the watch app fails. **Its own change:** an erase on the phone that also clears the watch (`erase-clears-the-watch`).

## Mentor view
- **Right problem?** The pounds are about trust: we say "saved", and we praise a record that is none. The words and "Not now" are what a new member meets on the first day.
- **Simpler way for the pounds:** send the exact kilos to the watch and back. That needs both apps new. The phone alone can see that the number did not change.
- **Also thought of:** make the records and the targets blind to small differences. The records already ignore a difference of up to 0.0227 kg, and 32.5 kg is still over it. The number must be right where it is saved.
- **What we do not build:** a repair of old sets, two lines for the tip.
- **Risk:** the phone could take a weight that he chose for the planned one. It does so only when the watch shows the same number as the plan (Z2 and its negative tests).
- **Risk:** the tip is a little smaller than before (about 19 instead of 20 on the design plan), because it names both boxes.

## Root cause
Found by our own audit (Nov 2026), not by a member.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| Pounds change the kilos | P2: a false record at 32.5 kg, and a target that can be wrong when one exercise has sets from both the watch and the phone | The box is rounded to 0.1 lb, and the rounded number comes back as his choice | Test cases: only whole pounds were tried (100 lb), never a set planned in kilos | ROUNDED-THERE-AND-BACK |
| The tip asks for a tap | P2, first sets | The crown began to work without a tap (R-455) and the tip kept its old order | Words: only the word "dial" was changed later, nobody read the tip against what the crown does | WORDS-BEHIND-THE-CODE |
| Grey Done with no word, and no button for a screen reader | P3, each set with no rest | "Sending" had a colour and no word | User states: "waiting for the phone" was a state with no words in the design | STATE-WITH-NO-WORDS |
| "Not now" looks like words, too near to Allow | P3, first day | The first design drew it so | Screen review: read at the size of a computer screen, not of a finger | TAP-AREA-NOT-MEASURED |
| The set number is cut in the note | P3, long names | The changing part with no fixed length stands before the short one | Picture review: only short names at text 1.0 | LONG-PART-FIRST |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The watch never says which set it is ("remove the phrase set x of x") | Owner, 24 Dec 2026, R-1177 | still works: no "Set x of y" on the watch. The note with "Set 4" is on the phone |
| L2 | Rest screen: its 6 lines, no Skip button, the space above the name | Owner, F378 | not touched |
| L3 | "It's not that clearly apparent ... that someone can actually tap the numbers and change it using the dial ... keep it minimalistic" | Owner, 12 Nov 2026, R-455 | Z6: the tip names the crown and the tap, in one line |
| L4 | A grey Done says what it needs ("Set reps first") | R-674, `watch-first-sets` | still works: a grey Done with a number missing |
| L5 | "Saved" stands over the boxes for 2 seconds when no rest comes, and nothing moves | R-1177 | still works: "Saved" after "Saving…" |
| L6 | A question is asked one time, with no workout open | R-1171 | still works: the questions; Z9 changes only how it looks |
| L7 | A set is saved once, in its own workout, with the numbers that he saw, for up to 3 hours | R-1160, R-1164 | Z1, Z2, Z5, Z10 |
| L8 | No large-text tests; the owner's own phone text size (1.3) stays tested | Owner's rule | Z10 |
| L9 | Pages are calm and symmetrical | Owner | Z7, Z9 |

## Who and what
- **Roles:** member only. **Surfaces:** the Wear OS watch app; on the Android phone the saved weight of a watch set, and one note. Gym, staff, trainer and HQ see nothing.
- **iPhone:** there is no Apple Watch app yet (docs/ios/PARITY.yaml, watch-app), so nothing changes there. The pounds repair is in shared code, so a later Apple Watch gets it too.
- **Removed or hidden:** nothing. The words of the tip and of the note are replaced.

## Out of scope
- **Old sets with a wrong weight:** not repaired (see the summary).
- **The erase of the watch's copy:** the change `erase-clears-the-watch`, own card.
- **The new line after "Not now"** (rest of group A), the rest card (D), the failure report (F), long names in the rest (G): they wait for the owner.
- **48 dp for Allow and for "Not now"** (the audit's proposal): it does not fit. On the smallest watch both would need 228 of 456 px, and the title and the reason need 205. The plan gives 76 px (32 dp) from middle to middle, 57 before. The bigger tap area that Android adds by itself stays.
- **The effort numbers:** nine buttons, because the owner wants 9.5.

## Gate
- Lane: Full (a saved weight). The words and "Not now" alone would be Standard
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: new work (audit finds FN-B-truth-watch-app-a-02, FN-B-words-watch-app-02, FN-B-words-watch-app-03, FN-L9-watch-app-01, FN-L9-watch-app-04, FN-L9-watch-app-02 in part) and my find (the note, F14 of `watch-first-sets`)
- Critic review: goldfish-critic, 25 Dec 2026, on the plan before it was cut in two: 10 finds (1 P1, 3 P2, 3 P3, 3 P4), each checked in the code and answered in review.md. Finds 4 and 8 and the answer about false records change this plan, finds 7 and 10 the first two tasks
- Preview: no: the preview build has no watch app, and the changes on the phone are a saved number and the text of a note that only a watch set makes
- No new design: an outline and more space on a page that exists, and words in a line that exists; before and after are in the owner summary
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
