# The pictures of the landed watch batch, read by a fresh eye (25 Dec 2026, 20:03)

For the 10 cards of the batch: R-873, R-1164, R-1170, R-1171, R-1172, R-1173, R-1175, R-1177, R-1178, R-1179.
The reader got only pictures and the moment (first week, between two sets, out of breath), not the code: 73 pictures of
the landed code c095b8d58. The single pages: wear-build 51750222977, smallest and largest watch. The real app on two
cloud watches: watch-feel 51757874884. The phone, in the owner's profile: phone round 51752994415, part uf510.

**Serious finds (a wrong set, a lost set, a member who is stuck): none proven.** The two that the reader wanted checked
first are answered in rows 1 and 2.

| # | Page | Find | Grade | Answer |
|---|---|---|---|---|
| 1 | Watch: next set (08c, 18c) | A set page with no boxes and no tick; it has the set number | P2 | Not a page of this app with this phone app. The test sends no `logFlow`, as a phone app from before the logging pages does; then the watch shows what that phone sends and cannot save a set. With the phone app of the same release the boxes are always there (K-first-set, uf510) |
| 2 | Phone: note | "Set 4 is not saved yet" stands under "Silent", without weight and reps | P2 | Made so: the note has the quiet channel, because a loud one also buzzes the watch (RestCard.kt, the note of the queue). The set is not lost: it is kept and saved when the app opens (uf510: 4 of 4). It names the set and the exercise |
| 3 | Watch: Not saved | It does not say the weight and reps again, and has no "Try again" | P2 | "Log this set on your phone" says what to do. Done is the second try: after OK the boxes have the same numbers (tests F14 and F16 of watch-first-sets), and the phone knows the set by its row, so it is never saved twice |
| 4 | Watch: How hard was it? | Nine choices stand close together | P2 | The phone has the same nine, and one page keeps it at one tap. The gaps are 6 and 8 px, measured on 7 sizes (theEffortGrid). A tap on the neighbour changes the effort by half a step, never the weight or the reps, and it can be put right on the phone |
| 5 | Watch: next set | The boxes end 19 to 23 px above the big tick on the small watch | P2 | The tick is a circle, so its top edge is far from both boxes (they stand left and right). The place is as before the batch. After "Saved", a second tap in the first moment does nothing |
| 6 | Watch: rest timer (18c) | "Next" two times, no -15 / +15 | P2 | As row 1: the page for an old phone app |
| 7 | Watch: Rest alerts question, Alarms & reminders question | Question 2 and 3 have the same title, bell and promise | P2 | **RIGHT, AND OPEN.** Repaired in R-1274 ("Alerts on time", a clock); green in ci 51791694798 and wear-build 51791691181, not on main |
| 8 | Watch: permission questions | "Allow" and "Not now" are thin, and their finger areas lie too close | P3 | **RIGHT, AND OPEN.** Better than before the batch, when "Not now" was plain words 8 dp away. Repaired in R-1274 (48 dp each), not on main |
| 9 | Watch: How hard was it? | The grey ring has no label | P3 | It empties in 4 seconds, then the page goes on by itself. The movement says it; a picture cannot |
| 10 | Watch: rest timer | Clock and countdown have the same form | P3 | The countdown is about three times as big and stands in the ring. The owner picked this page from real pictures (23 Dec 2026) |
| 11 | Watch: rest timer | -15s and +15s are grey | P3 | As picked, and as before the batch |
| 12 | Watch: next set | The reps box has no word | P3 | As picked: "kg × number". The arc on the right edge is the mark of the crown |
| 13 | Watch: next set (tip) | The tip takes a full read and stands in place of "Previous workout" | P3 | It shows only in the first workouts; "Previous workout" comes back when it is gone |
| 14 | Watch: next set (long name) | Five lines of small text over the numbers | P3 | The longest name of the list on the smallest watch; nothing touches. The numbers are the biggest thing on the page |
| 15 | Watch: Alarms & reminders question | "2 of 3" becomes "2 of 2" | P3 | Two different checks, not one walk: in the second one the rest alerts were allowed before the start, so two questions were left (K-ask-settings; WatchAsksTest.threeQuestionsCountToThree) |
| 16 | Watch: Heart rate question | After the system box the same question "1 of 3" is back | P3 | Right in that check: a workout started while the box was open, so nobody answered it. The question comes again after the workout |
| 17 | Phone: rest card | "set 2" does not say if it is done or next | P3 | It is the next set (RestWords). These words are older than the batch |
| 18 | Phone: open workout | The times do not add up | P3 | They do. The test moves the phone's clock on two times (62 and 185 minutes). 3:28 to 7:52 is 263 minutes; without the two pauses (about 61 and 184) 18 are left: 18:23. The line names the newest pause |
| 19 | Phone: open workout | "Count it" does not say what | P3 | The sentence over the button names the pause. Not changed by the batch |
| 20 | Phone: open workout | Open sets show a tick and grey numbers | P3 | As before: grey numbers are the plan, green rows are done |
| 21 | Watch: Workout saved | No sets, time or kg | P4 | Not changed by the batch |
| 22 | Watch: rest timer | "Check strap" over "bpm" | P4 | Accepted on 24 Dec 2026 (review.md, find 6): nothing jumps when the number comes back |
| 23 | Watch: Heart rate question | Uneven letters on the small watch | P4 | The font on a 1:1 picture of 384 px; the same letters stand even on the large watch |

From the review of 25 Dec, 06:19 (`openspec/changes/watch-no-set-number/pictures-review.md`), two finds on a page that
R-1177 changes are also right and open, and repaired in R-1274, not on main: "Saved" over the numbers of the next set
can be read as "this set is done" (P2), and "New exercise" is faint on the dim screen (P3).

Not judged: the system box on the large watch (`e-dialog` there is black; the small watch shows it), and what a hold
does (`e-hold` is the dim page). "Rest is over" was not in this set; its pictures were read on 25 Dec, 06:19.

**25 Dec 2026, 21:55:** finds 7 and 8 and the two finds of R-1177 above are repaired in R-1274 (ci 51791694798, wear-build
51791691181). This line lands together with that repair.
