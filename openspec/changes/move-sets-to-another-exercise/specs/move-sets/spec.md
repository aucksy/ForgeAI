# move-sets

## ADDED Requirements

### Requirement: Swap leaves the done sets where they are (today)
"Swap exercise" SHALL put another exercise in the workout and leave the ticked sets on the old one. It is hidden in a finished workout.

#### Scenario: Swap after a tick (today)
- **WHEN** 2 of 3 sets are ticked and the member swaps the exercise
- **THEN** the old exercise keeps the 2 sets and the new one gets 1 open set

### Requirement: After a move every number is as if the sets were logged on the right exercise
After a move, every number in the app SHALL be the same as if the member had logged those sets on the right exercise from the start, and the wrong exercise SHALL be the same as if they were never logged there. The only exceptions are the rows of "Where the one rule cannot be reached" in calculations.md.

#### Scenario: Both look-alikes are in the routine
- **WHEN** 60 kg x 8, 8, 7 is ticked on Incline Dumbbell Press and moved to Incline Barbell Press
- **THEN** the barbell shows 3 done sets with the same effort numbers and marks, the dumbbell shows its 3 open sets with its own Previous, and with MettleUp Plus its own suggested weight, and nothing is typed again

#### Scenario: Path A equals path B
- **WHEN** the same sets are logged on the right exercise (A), and logged on the wrong one and moved (B), in every row of examples.md
- **THEN** the exercises on screen, the saved rows, the records, Previous and the suggestion of the next workout, the kilo and muscle numbers and the share text are equal

#### Scenario: A false record goes and a true one comes
- **WHEN** the moved sets were a best on the wrong exercise and are a best on the right one
- **THEN** the medal, the record and the badge of the wrong exercise go, the right exercise has them, and no pop-up shows at the move

#### Scenario: A true record later in the same workout
- **WHEN** the wrong exercise had its pop-up for the moved sets and the member then sets a true best on it
- **THEN** the pop-up shows, also when a normal set of that exercise stayed ticked

#### Scenario: Counting for each hand
- **WHEN** a set of 40 kg x 10 goes from two dumbbells to a barbell, in a running or a finished workout
- **THEN** it stays 40 kg x 10 and counts 400 kg, not 800

#### Scenario: A running challenge that counts kg follows the right exercise
- **WHEN** the gym has a challenge that counts kg and still runs, and 40 kg x 10 of one of its days (at most 31 days ago) goes from two dumbbells to a barbell
- **THEN** after the next share that day counts 400 kg in the challenge, not 800, as if the set had been logged right, and "You hit the goal" with its free days comes or goes with the new total

#### Scenario: A challenge that is over stays as it is
- **WHEN** the last day of a kg challenge has passed, its result is kept, and a set of one of its days is then moved
- **THEN** the result, the winners and their free days stay as they are

#### Scenario: Assisted and added weight
- **WHEN** 10 kg x 6 goes from an assisted exercise to one with added weight, or back
- **THEN** it is 10 kg added weight there, or 10 kg help, and never a minus weight on the wrong kind

#### Scenario: The suggestion after a moved set in a finished workout
- **WHEN** the moved sets reached the top of the rep range on the right exercise, and its rest length is another one
- **THEN** the next suggestion is the same as if they had been logged there, and an old planned rest never holds the weight back

#### Scenario: A failure set in one of the two routines
- **WHEN** a workout is running, and the routine of the wrong exercise has a failure set and that of the right one has none, or the other way
- **THEN** each exercise keeps the types of its routine; a type that the member set goes along

#### Scenario: Easy week
- **WHEN** the sets are moved in an easy week
- **THEN** no record is set, and the next Previous is the workout before the easy week

#### Scenario: Pounds
- **WHEN** the member uses pounds and moves 135 lb x 8
- **THEN** the right exercise shows 135 lb x 8

### Requirement: The member chooses the sets and the exercise
The exercise menu SHALL show "Move sets to another exercise" when the exercise has a ticked set, in a running, a finished and a past workout, for every member, with and without MettleUp Plus. The sheet SHALL choose all ticked sets and no exercise.

#### Scenario: The way in
- **WHEN** no set of the exercise is ticked
- **THEN** the line is not in the menu

#### Scenario: A member on Basic, without MettleUp Plus
- **WHEN** a member on Basic moves 3 ticked sets, or taps Undo
- **THEN** it works as with Plus and nothing is locked; both exercises show their own Previous, and in place of a suggested weight stands the present line about MettleUp Plus

#### Scenario: The button says what happens
- **WHEN** no exercise is chosen, no set is chosen, or 3 sets and an exercise are chosen
- **THEN** the button says "Choose an exercise" (off), "Choose at least 1 set" (off), or "Move 3 sets" (on)

#### Scenario: The right exercise is easy to find
- **WHEN** the sheet opens on Incline Dumbbell Press and the workout or its routine has Incline Barbell Press
- **THEN** it stands first; one that is only in the routine has the label "In your routine", and "Choose another exercise" opens the full list with search

#### Scenario: An exercise that cannot take the sets
- **WHEN** the other exercise is logged by time, or has no weight and the sets have one
- **THEN** it is faded with the reason, and a tap in the full list shows the reason and leaves the list open

#### Scenario: A drop set from "Add drop set"
- **WHEN** set 1 and an added drop set are done, sets 2 and 3 are open between them, and set 1 is moved
- **THEN** the drop goes with set 1

#### Scenario: A typed set that is not ticked on the wrong exercise
- **WHEN** the member moves 3 done sets and a 4th set there has typed numbers and no tick
- **THEN** the 4th set stays with its numbers

#### Scenario: Some sets only, and drop sets
- **WHEN** the member takes set 1 out and moves the others, one of them with a drop set
- **THEN** set 1 stays done on the old exercise and the drop goes with its set

#### Scenario: The right exercise is not in the workout
- **WHEN** the member picks it from the full list
- **THEN** it stands right after the wrong one with the moved sets done, and its rows are at least as many as the wrong one had

#### Scenario: The right exercise has done sets
- **WHEN** it has a set of 18:20 and sets of 18:05 and 18:10 arrive
- **THEN** they stand in the order of lifting; in a finished workout the moved sets stand last

#### Scenario: Numbers typed but not ticked on the right exercise
- **WHEN** an open set there has typed numbers
- **THEN** it stays as it is

### Requirement: The member can take the move back
A bar SHALL show "3 sets moved to Incline Barbell Press" with "Undo". Undo SHALL give exactly the state from before.

#### Scenario: Move and undo
- **WHEN** the member taps Undo
- **THEN** both exercises, their order, notes, supersets and the running rest are the same as before the move

#### Scenario: A question about a number is open
- **WHEN** the app asks to look at the number of a set and the set is moved
- **THEN** the question goes, because it was about the best of the wrong exercise

#### Scenario: A set is ticked before Undo, also from the watch
- **WHEN** anything in the workout changes while the bar shows
- **THEN** the bar goes, nothing is lost, and the menu can move the sets back

#### Scenario: The phone closes the app after the move
- **WHEN** the workout is opened again
- **THEN** the sets are on the right exercise, and the menu can move them back

#### Scenario: Offline
- **WHEN** the phone has no network
- **THEN** the move and Undo work the same

#### Scenario: Two taps on the button
- **WHEN** the member taps "Move 3 sets" twice, or "Finish" while the app still works on the move
- **THEN** the button is off after the first tap, the sets move once, and no set is lost or saved on both exercises

#### Scenario: The sets change while the sheet is open
- **WHEN** a chosen set was unticked meanwhile
- **THEN** only the sets that are still ticked move; with none left the sheet says "These sets changed. Look at the list, then move them again."

### Requirement: It works in a finished workout
In a finished or past workout the moved sets SHALL be taken out, an exercise with no set left SHALL leave the workout, and nothing is saved before "Save changes".

#### Scenario: The owner's workout of 31 December
- **WHEN** the member opens the finished workout, taps "Edit workout", moves the 3 sets to Incline Barbell Press and saves
- **THEN** the workout shows the barbell with the 3 sets and no dumbbell, and records and Previous of both are right

#### Scenario: Sets that are typed and not ticked
- **WHEN** the member logs a past workout, types 3 sets on the wrong exercise and ticks none
- **THEN** the menu has the line, and the 3 sets can be moved, because Save would keep them

#### Scenario: The right exercise stands twice in the routine
- **WHEN** the finished workout has the heavy Bench only, and the back-off sets were logged on Dumbbell Bench
- **THEN** the second Bench of the routine is in the list, and the moved sets do not join the heavy one

#### Scenario: The routine cannot be read
- **WHEN** the routine is deleted or the read fails
- **THEN** the sheet shows this workout's exercises and "Choose another exercise", with no message

#### Scenario: A note on an exercise that leaves the workout
- **WHEN** all sets of an exercise with a note are moved in a finished workout
- **THEN** the note stands on the right exercise, under a note that is there already

#### Scenario: Not the newest workout of the right exercise
- **WHEN** a newer workout has the right exercise
- **THEN** the next Previous stays the newer one, and a record of the newer one that is beaten by the moved set goes

#### Scenario: Leave without saving
- **WHEN** the member goes back and taps "Discard"
- **THEN** the saved workout is unchanged

#### Scenario: The second card is the right one
- **WHEN** the finished workout has the right exercise twice
- **THEN** both stand in the list with their place in the workout, and the sets go to the chosen one only

### Requirement: The difference between Swap and Move is clear
The Swap sheet SHALL say, only when sets are ticked, that these sets stay and where the member can move them.

#### Scenario: Swap with done sets
- **WHEN** the member opens "Swap exercise" on an exercise with ticked sets
- **THEN** one line says: The sets you did stay on Incline Dumbbell Press. To move them, use "Move sets to another exercise" in the menu.

#### Scenario: Sets moved to the exercise of a swap
- **WHEN** the member swapped after ticking and then moves all sets to the new exercise
- **THEN** the old exercise leaves, the new one has as many sets as were planned (2 done and 1 open after 2 of 3), and "Update routine?" says nothing about sets

### Requirement: The neighbours of a move stay right
Everything that follows the workout SHALL show the state after the move.

#### Scenario: still works: the outline, the phone notification and both watches name the next set
- **WHEN** the sets are moved
- **THEN** all of them name the next open set after the newest tick, within 1 second on the phone, and the watch follows with the notification

#### Scenario: still works: a late "Done" from the watch or the notification
- **WHEN** "Done" arrives for a set that was moved
- **THEN** no set is ticked twice or unticked, and no message says that nothing was saved, because the set is saved

#### Scenario: "Done" for the open set that the watch showed before the move
- **WHEN** the watch shows a set of the right exercise, 2 sets are moved there and 1 set stays open, and the member then logs the set they did on the watch
- **THEN** the open set of that exercise is ticked once, with the numbers from the watch, also when the tap comes late or twice

#### Scenario: "Done" on the notification after the suggestion changed
- **WHEN** the same happens with the button of the notification
- **THEN** the app opens on the open set and saves nothing that the member did not see

#### Scenario: "Done" when no set is open there any more
- **WHEN** the moved sets filled all sets of the right exercise and "Done" arrives for one of the old open sets, on time or late, with the app open, in the background or closed
- **THEN** nothing is ticked, and the app says: This set is not saved

#### Scenario: still works: the running rest
- **WHEN** a rest runs at the move
- **THEN** it goes on with the same end, names the new next set, and unticking the moved set stops it

#### Scenario: still works: "Update routine?" at Finish
- **WHEN** all sets went to the look-alike in the same routine
- **THEN** the question does not show because of the move

#### Scenario: still works: supersets
- **WHEN** one of the two exercises is in a superset
- **THEN** the superset stays, and a new exercise stands after the whole superset

#### Scenario: still works: the finish page, history, charts, the feed of gym mates and the shared picture
- **WHEN** the workout is finished after a move
- **THEN** they show the right exercise and its numbers only

#### Scenario: still works: the trainer, the leaderboard and a trainer's plan
- **WHEN** a finished workout is saved after a move
- **THEN** the phone sends the workout again as after any edit, and the plan of the trainer is unchanged

#### Scenario: still works: gym visits, a challenge that counts workouts or visits, the workout offer and Plus for life
- **WHEN** sets are moved
- **THEN** the number of workouts and visits is the same, so none of the four changes

#### Scenario: still works: the cloud copy, a second phone and a backup
- **WHEN** the workout is copied or restored after a move
- **THEN** the right exercise has the sets there too

#### Scenario: still works: swap, remove, and undo of a deleted set
- **WHEN** the member uses them on either exercise
- **THEN** they work as today
