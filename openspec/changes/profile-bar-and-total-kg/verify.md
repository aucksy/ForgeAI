# Proof: profile-bar-and-total-kg (F679, F680)

## 5.1 Quick check
Green on 737d44fdb (run 53025848977). It runs again on the joined commit before the landing.

## 5.2 Phones (31 December 2026, app of 737d44fdb and its parents)
| What | Run | Result |
|---|---|---|
| Android, the owner's phone settings: bar closed, open, closed again, back from Charts, after a restart (part U199) | 53009111586, group 9-uat-f | PASS, pictures rel-f199-01 to 17 read |
| Android, the owner's phone settings: "Total kg lifted: 240" and the help line on the page of a workout (part U1330) | 53009111586, group 10-uat-g | PASS, picture rel-r1330-help-line read |
| Android: the list and the page after a workout (part U673 e) | 53009111586, group 6-uat-c | PASS; 2,810 kg is the same in the list, on the orange card and in the sets (380 + 2,430) |
| Android, default phone, the same groups | 53009045093 | 6-uat-c and 10-uat-g PASS; 9-uat-f red only from the PIN of another part (TF-657) |
| iPhone: first screens, save to gallery, whole words | 53009454984, 53027569334 | PASS, pictures read |

The arrow changed after these runs (see 5.4): new pictures come with the landing's phone run.

## 5.4 Fresh reader (1 January 2027, saw only the pictures)
- "Total kg lifted", from the list alone: "all the weight I moved". After the page of the workout: "weight × reps, added over all sets". This is right: the words repair the confusion of F680.
- The bar: "the arrow tells me it opens a new page, but it unfolds in place. Calendar has the same arrow". FIXED: the arrow points down when closed and up when open (design D1, spec "open and close").
- Not changed, for the owner's list: the opened rows are tall; "2 lifts beat their best" on the orange card beside "Records 5" in the list; "Every target met" with fewer kg than previous; the help button covers a part of a card.
