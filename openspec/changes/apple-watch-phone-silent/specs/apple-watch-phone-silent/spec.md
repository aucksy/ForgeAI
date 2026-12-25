# Apple Watch: the iPhone does not answer, the gym's colour, the spoken line, the tip

User states that do not apply, and why: unverified, request pending, paused membership (the watch shows only the member's own workout and of a gym only its colour); signed out shows as "no workout open". Every scenario runs in test builds only until the watch app is switched on for members. "He" = the member who trains. "In reach" = the watch can send to the iPhone now; its app may be closed.

## ADDED Requirements

### Requirement: What works before this change goes on working
The pages, the link and the other apps SHALL stay as they are where this change names nothing.

#### Scenario: still works: the pages when the iPhone answers
- WHEN the iPhone answers each set in less than 60 seconds
- THEN each page, its words and its order are the same as before, but for "Saved · Next set" and the tip

#### Scenario: still works: when the watch draws
- WHEN no set waits for the iPhone
- THEN the watch draws at the same moments as before, bright and dim, and sends nothing more

#### Scenario: still works: no lost and no double sets
- WHEN the watch sends a set one time more, and messages get lost, come two times or in the wrong order
- THEN each set is on the iPhone one time, with the numbers of the first Done

#### Scenario: still works: Saved on your watch with the iPhone away
- WHEN he taps Done and the iPhone is out of reach
- THEN "Saved on your watch" stands for 2 seconds, as before

#### Scenario: still works: the quiet line of the rest and Tap Finish on your phone
- WHEN a rest runs and the iPhone answers
- THEN the quiet line shows the numbers of the previous workout, or "Tap Finish on your phone" after the final set, in the same weight, size and place

#### Scenario: still works: the pill of the rest and Saved on your watch on the set page
- WHEN the iPhone answers a set in the rest, or a set with no rest is done while the iPhone is away
- THEN the pill says "Saved", and the set page says "Saved on your watch", the same pictures as before

#### Scenario: still works: every page with no gym is orange
- WHEN the member is in no gym, or his gym has no colour
- THEN every page is the same picture as before, but for "Saved · Next set"

#### Scenario: still works: a tap on the orange line
- WHEN he taps "Next: 62.5 kg × 8 ›"
- THEN the rest ends and the boxes open, as before

#### Scenario: still works: the crown, Done and New exercise on the first set
- WHEN the tip shows and he turns the crown, taps a box or taps Done
- THEN each does the same as without the tip, and "New exercise" stands over it as before

#### Scenario: still works: a watch app that is updated during a rest
- WHEN the new watch app starts with the files of the old one
- THEN the rest and the waiting sets are there

#### Scenario: still works: an older iPhone app and the iPhone app itself
- WHEN the iPhone app is the one from before this change
- THEN it reads each message of the watch, and nothing in it has changed

#### Scenario: still works: the picture check
- WHEN the picture job runs
- THEN it still finds the picture that is wrong on purpose, and it knows each name that the picture app knows

#### Scenario: still works: a normal iPhone build
- WHEN an iPhone build is made without the watch switch
- THEN it holds no watch app and no line of this change

### Requirement: The iPhone does not answer
When the iPhone is in reach and a set has no answer for 1 minute, the watch SHALL say "Open MettleUp on iPhone" in the rest, and on a page of its own when no set is left to do. It SHALL say that the set is safe. It SHALL NOT cover the next set, the countdown, the buttons of the rest, the orange line or "Rest over".

#### Scenario: in a rest
- WHEN a set waits for 60 seconds with the iPhone in reach and a rest runs
- THEN "Open MettleUp on iPhone" stands in the place of the previous numbers, "Saved on your watch" stands for 2 seconds in the place of the name, one time in this rest, and the countdown, both buttons and the next numbers stay

#### Scenario: one moment before
- WHEN the set waits for 59.999 seconds
- THEN nothing of it shows

#### Scenario: no set is left in the workout
- WHEN a set waits for 60 seconds with the iPhone in reach, no rest runs and no set is left
- THEN the page says "Open MettleUp on your iPhone" and "Your set is safe on your watch.", with 3 sets "Your 3 sets are safe on your watch.", and has no button

#### Scenario: all sets are done and the rest still runs
- WHEN the final set waits for 60 seconds in its rest
- THEN the quiet line stays "Tap Finish on your phone", and the pill says "Saved on your watch"

#### Scenario: the words never cover a set
- WHEN a set waits for 60 seconds and the page of the next set, the effort question, "Rest over", "Not saved", a notice, "Update your phone app" or the locked page shows
- THEN that page stays, and its taps do the same as always

#### Scenario: the answer comes
- WHEN the words show and the iPhone answers the set
- THEN they are gone at the next drawing, "Saved" shows, and the previous numbers are back

#### Scenario: two sets, one answered
- WHEN two sets wait for more than 60 seconds and the iPhone answers one of them
- THEN the words stay for the other one, and the page says "Your set is safe on your watch."

#### Scenario: the older set is answered and the newer one is fresh
- WHEN the words show for the first set, the iPhone answers it, and the second set waits for 20 seconds
- THEN the words go, and come again only when the second set has waited for 60 seconds

#### Scenario: a slow iPhone app
- WHEN the iPhone app answers after 10 to 50 seconds
- THEN the words never show, and "Saved" comes with the answer

#### Scenario: the set was saved and only the answer got lost
- WHEN the iPhone ticked the set and its answer never came
- THEN the watch sends the set one time more after 45 seconds, the iPhone gives the same answer again, the set is ticked one time, and the words never show

#### Scenario: one more sending, not a stream
- WHEN the 45 seconds are over and the iPhone stays silent
- THEN the watch sends one time more for this newest set, and not again at each drawing

#### Scenario: a member with no rest timer
- WHEN a set waits for more than 60 seconds and he taps Done on the next set, which has no rest
- THEN "Saved on your watch" stands for 2 seconds in the place of the previous numbers, and after his final set the page "Open MettleUp on your iPhone" shows

#### Scenario: he raises the arm for the first time after the minute
- WHEN the watch slept, a set waits for more than 60 seconds, the words were not there before, and he raises the arm
- THEN they do not show in the first 5 seconds, in which the watch sends the sets again

#### Scenario: he raises the arm again
- WHEN the words are there, the arm goes down and up, and the iPhone is still silent
- THEN the words stay, they do not go and come, and the pill does not come a second time in this rest

#### Scenario: the reach of the iPhone goes off and on when the watch sleeps
- WHEN the words show and "in reach" goes away and comes back within 2 seconds, with no new set
- THEN the words are back at once, and the minute does not begin again

#### Scenario: he comes back from the locker
- WHEN he logged sets with the iPhone out of reach and it comes in reach again
- THEN the words do not show in the first 60 seconds, and never when the answer comes in that time

#### Scenario: the iPhone goes out of reach
- WHEN the words show and the iPhone goes out of reach
- THEN the words go, and each new Done says "Saved on your watch", as before

#### Scenario: the workout was finished on the iPhone
- WHEN he finishes on the iPhone while a set still waits with no answer
- THEN "Workout saved" shows for 4 seconds, then "Start a workout on your phone", and from the end of the minute on "Open MettleUp on your iPhone" until the iPhone answers

#### Scenario: the iPhone app is too old
- WHEN the iPhone answered that it needs an update, and he tapped OK on that page
- THEN the words of this requirement do not show for that set

#### Scenario: the watch app starts again
- WHEN the watch app starts again with a set that waits for 10 minutes and the iPhone in reach
- THEN the words come 60 seconds after the start, when no answer came

#### Scenario: with the arm down
- WHEN the 60 seconds end while the screen is dim, in a rest or on "All sets done"
- THEN the dim page draws at that moment and shows the words, without the pill

### Requirement: Saved names the next set
On the set page the watch SHALL say "Saved · Next set", so that nobody reads "Saved" as "the set on this page is done".

#### Scenario: a set with no rest
- WHEN the iPhone answers "saved" and no rest came
- THEN "Saved · Next set" stands for 2 seconds in the place of the previous numbers, with the tick, and nothing else moves

#### Scenario: the next set is a new exercise with a long name
- WHEN the next set has a name of two lines and "New exercise · Warm-up"
- THEN the words stand in one line under it on the 40 mm watch, and no text is cut

#### Scenario: the rest page keeps its word
- WHEN the answer comes in a rest
- THEN the pill says "Saved"

#### Scenario: a tap in the first second
- WHEN "Saved · Next set" shows and he taps Done in the first second after the set changed
- THEN nothing is logged

### Requirement: The gym's colour
The watch pages SHALL take the colour of the member's gym in all places that are orange, made light enough to read: a contrast of 4.5 or more on black, bright and dim.

#### Scenario: a gym with a colour
- WHEN his gym has the colour `#1DB954`
- THEN Done, the line of the next set, the line around the glass, the ticks, the picked box, the heart and the page "Rest over" are in that green, no orange is left on any page, and all white and grey text stays

#### Scenario: a very dark colour
- WHEN his gym has the colour `#0A1F44`
- THEN the pages show the lighter blue `#3473E1`, on the dim screen `#3B72D2`, and black words on it can be read

#### Scenario: a black, white or grey gym
- WHEN his gym has the colour `#000000`, `#FFFFFF`, `#808080` or `#101214`
- THEN the orange places are white, and Done never looks like the grey Done that cannot be tapped

#### Scenario: a broken colour
- WHEN the iPhone sends "red", "#abc", "#12345G" or nothing
- THEN the pages are orange

#### Scenario: the colour changes in a workout
- WHEN the iPhone sends another colour, or none because he left the gym, while a workout is open
- THEN the pages take it at that message, and his numbers, the picked box and the rest stay

#### Scenario: after a restart with no iPhone near
- WHEN the watch app starts again and no message came
- THEN the pages have the colour of the newest message before

### Requirement: The orange line speaks the next numbers
A screen reader SHALL say the words of the orange line first, and then what a tap does.

#### Scenario: the next set has numbers
- WHEN the line says "Next: 62.5 kg × 8 ›"
- THEN the screen reader says "Next: 62.5 kg × 8. End the rest and open the next set"

#### Scenario: no set is left
- WHEN the line says "End rest ›"
- THEN the screen reader says "End the rest and open the next set"

### Requirement: The tip
The watch SHALL show "Tap a box, turn the crown" on the first set or the first warm-up of an exercise, until he changed a number 3 times or saw it on 10 exercises.

#### Scenario: a new member
- WHEN the first set of an exercise with boxes opens for the first time
- THEN the tip stands in the place of the previous numbers, in one line, and nothing else on the page moves

#### Scenario: the second set
- WHEN the second set of the exercise opens
- THEN the previous numbers show there

#### Scenario: a set with one box
- WHEN the first set has only weight or only reps
- THEN the tip shows

#### Scenario: a hold
- WHEN the first set has no box
- THEN no tip shows and nothing is counted

#### Scenario: a box is picked
- WHEN he taps a box or turns the crown
- THEN "Turn the crown" stands there, and one use is counted; more turns on the same box count nothing

#### Scenario: a number is missing
- WHEN the first set needs a number first ("Set reps first")
- THEN these words show, not the tip, and nothing is counted

#### Scenario: with the arm down
- WHEN the first set opens while the screen is dim
- THEN the previous numbers show, and nothing is counted until he raises the arm

#### Scenario: he knows it
- WHEN he changed a number 3 times, or the tip showed on 10 exercises
- THEN the previous numbers show there for ever, also after a restart; the 10th exercise keeps its tip until its first set is done
