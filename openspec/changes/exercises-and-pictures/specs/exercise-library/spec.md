# exercise-library (delta: exercises-and-pictures)

## Purpose

The built-in list of exercises in the member app: its rows, names, search words, steps and pictures, how it reaches a phone at
first set-up, at an app update and at a restore, and what the other surfaces show of it.

User states that do not apply: unverified, verified, paused, request pending, plan expired. The library is the same for every
member, with or without a gym. Both T-bar pictures (chest-supported and standing) are in the app since the owner's yes of
25 Dec 2026, about 09:47 (design D14); the counts below include them.
An "own exercise" is one the member made in the "New exercise" form, or one that a plan or routine file made for them. A row from an
import or from the chat coach has no muscles saved, so it is not an own exercise.

## ADDED Requirements

### Requirement: The library is bundled with the app (today)
Every library exercise SHALL come with the app itself, with a fixed key, name, muscles, equipment, way of logging and two to
four written steps, and SHALL work without internet and without an account.

#### Scenario: still works: exercise list
- **WHEN** a member opens Profile, then "Exercises", signed in, signed out or offline
- **THEN** every library exercise is listed by name with its small picture where it has one, and all exercises listed before
  the update are still there

#### Scenario: still works: exercise picker
- **WHEN** a member taps "Add exercise" in a workout or in the routine editor and searches
- **THEN** old and new exercises are found and one tap adds the exercise

#### Scenario: still works: exercise detail page
- **WHEN** a member opens Barbell Bench Press
- **THEN** Summary, History and How to show the same content as before this change, with the "Start" and "End" pictures

### Requirement: An app update brings the library up to date once (today)
When the bundled library version is higher than the version stored on the phone, the app SHALL add missing library rows and
link older rows in one database step, then store the new version. A member's own exercise SHALL never be changed by it.

#### Scenario: the app is closed in the middle of the library update
- **WHEN** the phone closes the app before the step has finished
- **THEN** nothing of the step is kept, the stored version stays 2, and the next start does the whole step again

#### Scenario: the library update fails
- **WHEN** the library update ends with an error at the start of the app
- **THEN** the app opens as usual with the old list, the error is logged as "[ForgeErr] library update failed", and the next start
  tries again

#### Scenario: the release run checks the library update
- **WHEN** the release run updates a release with library version 2 to a build with version 3, and "Pendulum Squat" is not found
- **THEN** the check "library" is FAIL and the release is not published

#### Scenario: a second start changes nothing
- **WHEN** the app starts again after the library update to version 3
- **THEN** no exercise row is added, renamed or removed

### Requirement: The library has the 20 new exercises
The library SHALL have 422 exercises: the 402 of today with unchanged keys and names, and the 20 rows of `new-rows.json`.

#### Scenario: new install has all 422
- **WHEN** a new member installs the app and finishes the first set-up, online or offline
- **THEN** the phone holds 422 library exercises, each once, and library version 3

#### Scenario: the standing T-bar row machine has its own row and no chest pad
- **WHEN** a member searches "standing t bar", "standing t bar row" or "standing t bar row machine"
- **THEN** the first result is "Standing T-Bar Row Machine"
- **AND** its steps say to stand on the platform and never name a chest pad, and its page shows a "Start" and an "End" picture

#### Scenario: a new exercise is logged like its neighbours
- **WHEN** a member adds Single-Arm Machine Row to a workout
- **THEN** each set takes weight and reps, the weight step is 5 kg, and the exercise counts for the upper back

#### Scenario: negative: no key or name appears twice
- **WHEN** the library is generated from the part files
- **THEN** a repeated key, or a name that differs only in capital letters, stops the generator with an error

### Requirement: An update from library version 2 to 3 keeps everything the member has
The update SHALL add the new exercises and SHALL NOT change any workout, set, routine or own
exercise, or any rest time, records start date, hidden exercise or "never give me" list.

#### Scenario: update with 500 workouts, routines, own exercises and exercise settings
- **WHEN** a phone with library version 2, 500 workouts, 6 routines, 3 own exercises, 5 rest times, 2 records
  start dates, 3 hidden exercises and 2 exercises on the "never give me" list gets the new app
- **THEN** all sets, routines, own exercises and these settings are the same as before, the 20 new exercises are in the list, and
  the stored version is 3

#### Scenario: an own exercise with a new library name, same phone
- **WHEN** the member made an own "Pendulum Squat" with 12 sets and then updates
- **THEN** their own exercise keeps its name, muscles and 12 sets, no second "Pendulum Squat" is added, and the other 19 are
  added

#### Scenario: swap to a name the member already has
- **WHEN** a member with an own "Pendulum Squat", or "pendulum squat" in small letters, picks Pendulum Squat in a swap list in a
  workout, in a routine or in the plan builder
- **THEN** their own exercise is used, no second one is added, no "Could not swap" message shows, and the saved plan has the exercise

#### Scenario: an imported exercise with a new library name
- **WHEN** a "Pendulum Squat" came from a Hevy import or from the chat coach, not from the member's own form, no other row holds the
  key `pendulum_squat`, and the member updates
- **THEN** it becomes the library exercise and keeps its history

#### Scenario: an imported exercise with a longer name
- **WHEN** an older Hevy import made "Pendulum Squat (Machine)" and the member updates
- **THEN** both exercises are in the list, and "Merge into…" in the menu of the imported one joins them with its history

#### Scenario: an own exercise that the library now has frees a place
- **WHEN** a member on Basic has 7 own exercises, one of them named "Pendulum Squat", and updates
- **THEN** 6 of the 7 free places are used, and the member can make one more

#### Scenario: still works: opening a routine file
- **WHEN** that member opens a routine file that holds one exercise the app does not know
- **THEN** the app adds it without the question about the 7 free places, because one place is free

#### Scenario: negative: a swap list never offers what is already there
- **WHEN** an own "Pendulum Squat" is in a routine or workout and the member opens the swap list of Hack Squat there
- **THEN** Pendulum Squat is not in the list

### Requirement: The name repair never undoes the library update
When an older app saved a library exercise under its raw key, the update SHALL give that row the library name and facts. When
the name is taken, the row SHALL get "<name> 2", then "<name> 3". The library update SHALL finish in every one of these cases.

#### Scenario: a raw name is repaired
- **WHEN** a phone holds a linked row named "plate_loaded_t_bar_row" with 3 sets, and the app updates
- **THEN** the row is named "Standing T-Bar Row Machine", has the library's muscles, equipment, weight step and way of logging,
  and keeps its 3 sets

#### Scenario: the name is already taken by an own exercise
- **WHEN** the same phone also has an own "Standing T-Bar Row Machine" with 5 sets
- **THEN** the own exercise is unchanged with 5 sets, the repaired row is "Standing T-Bar Row Machine 2" with 3 sets, the other 19
  new exercises are added, and the stored version is 3

#### Scenario: a repaired exercise that counts for both sides
- **WHEN** a phone holds a linked row named "single_arm_machine_row" with one set of 20 kg x 10, and the app updates
- **THEN** the row is named "Single-Arm Machine Row", and the set counts as 400 kg, as on a phone that always had the new version

#### Scenario: negative: other names are left alone
- **WHEN** a row is an own exercise, also one named exactly "pendulum_squat", or an import gave it a name such as "Pull Up"
- **THEN** the repair changes neither its name nor its facts

### Requirement: A copy or plan from another phone still opens
A cloud copy, a gym plan or a routine file SHALL open whether its exercises are older or newer than the app on the phone.

#### Scenario: restore from an old cloud copy on a new phone
- **WHEN** a member restores a copy made with library version 2 on a new phone that has version 3
- **THEN** all workouts are back, the 422 library exercises are there once each, and routines are back

#### Scenario: restore from the cloud copy or a new backup file joins an own exercise
- **WHEN** that cloud copy, or a new backup file, holds an own "Pendulum Squat" with 12 sets
- **THEN** the 12 sets are in the history of the library "Pendulum Squat" and no second one is made

#### Scenario: an own exercise that counts the total keeps its weight after a restore
- **WHEN** the copy or the backup file holds an own "Single-Arm Machine Row" that counts the weight as typed, with one set of 100 kg x 10, and the member
  restores it on a phone whose library "Single-Arm Machine Row" counts per side
- **THEN** that set still counts 1,000 kg in history, totals and records, not 2,000 kg, and a set that had its own counting keeps that one

#### Scenario: an own exercise that counts per side keeps its weight after a restore
- **WHEN** the copy holds an own "Pendulum Squat" that counts per side, with one set of 60 kg x 8, and the library one counts the weight as typed
- **THEN** that set still counts 960 kg after the restore, not 480 kg

#### Scenario: a second restore gives the same numbers
- **WHEN** the phone saves its new copy after such a restore, and the member restores again, on this phone or on a third one
- **THEN** every set counts the same weight as before, and no set is there twice

#### Scenario: a new workout of the other phone keeps its counting
- **WHEN** one phone logs the library "Single-Arm Machine Row" per side, and another phone of the same account has the member's own exercise of that name
- **THEN** the workout counts the same weight on both phones

#### Scenario: a backup file brings a library exercise that the member counts as typed
- **WHEN** a backup file holds the library "Single-Arm Machine Row" that the member set to "weight as typed", with one set of 100 kg x 10, and the member brings it with
  "Add" or "Replace" to a phone that has their own exercise of that name
- **THEN** that set still counts 1,000 kg, not 2,000 kg

#### Scenario: the counting of an own exercise changes in the same restore
- **WHEN** two phones each made an own "Garage Row", one of them now counts per side, and a third phone gets both in one run
- **THEN** the sets of each phone count the same weight as before

#### Scenario: a counting changed on purpose stays
- **WHEN** the member changes the counting of the exercise after a restore, logs a workout, and restores again
- **THEN** the exercise keeps the counting the member chose, and every set counts the same weight as before

#### Scenario: still works: records after a restore
- **WHEN** such an own "Single-Arm Machine Row" had a best weight of 100 kg, and the member logs 50 kg x 10 per side after the restore
- **THEN** the record log still says 100 kg, and the best of the new counting is 50 kg, not a doubled old set

#### Scenario: still works: routines after a restore
- **WHEN** a routine holds the own exercise with a target of 100 kg x 10, and the last empty workout held it with 3 sets
- **THEN** both open with the library exercise, the target is still 100 kg x 10, and the 3 sets are there

#### Scenario: negative: same counting, nothing is written
- **WHEN** the own exercise and the library exercise count the same way, or the copy holds no own exercise with a library name
- **THEN** the restore writes no counting on any set

#### Scenario: restore from an old-style backup file keeps an own exercise
- **WHEN** a member restores an old-style backup file that holds an own "Pendulum Squat" with 12 sets
- **THEN** it stays their own exercise with 12 sets, no second "Pendulum Squat" is made, and the other 421 library exercises are
  there once each

#### Scenario: an older app gets a gym plan with a new exercise
- **WHEN** a phone with library version 2 opens a gym plan that names "Pendulum Squat"
- **THEN** the plan opens, and the exercise is the member's own exercise with that name

#### Scenario: that phone updates afterwards
- **WHEN** the member then gets the new app
- **THEN** the plan still opens with the same "Pendulum Squat", its history is kept, no second copy is made, and it stays
  without our picture

### Requirement: Exercises show how to do them with start and end pictures
78 more exercises SHALL show pictures: the 21 older and 8 new ones listed in design D5, the 37 older and 10 new ones with our own
pictures listed in design D10, D11 and D13, the Chest-Supported T-Bar Row and the Standing T-Bar Row Machine. 406 of 422
exercises then have a picture. Of the other 16, the 5 older ones with the old grey line drawing SHALL keep it, and 11 SHALL show their written steps and no empty picture frame. A late picture SHALL NOT hold up the exercises.

#### Scenario: a new picture pair
- **WHEN** a member opens Smith Machine Romanian Deadlift
- **THEN** the first picture shows the man standing tall with the label "Start", and the second shows him bent with "End"

#### Scenario: an exercise that had no picture shows its own start and end picture
- **WHEN** a member opens Decline Oblique Crunch or Iso-Lateral Chest Press, or any other of the 47 exercises in design D10, D11 and D13, online or offline
- **THEN** the page shows our own picture of the start with the label "Start" and our own picture of the end with the label "End"
- **AND** the exercise list shows the small picture of the same man, not the old grey line drawing
- **AND** the exercise pop-up shows both pictures in turn, a screen reader says "Moving demo of the exercise", and there is no drawing credit

#### Scenario: a wrong picture of the bought library is replaced by our own
- **WHEN** a member opens Fire Hydrant, or any other of the 9 exercises in design D13 (b), online or offline
- **THEN** the page, the list and the pop-up show our own picture (Fire Hydrant: the bent leg opens to the side), and the old library picture is not in the app

#### Scenario: a wrong picture of our own is drawn again
- **WHEN** a member opens Weighted Chin-Up, or any other of the 13 exercises in design D13 (c)
- **THEN** the page, the list and the pop-up show the new picture, with the same labels as before ("Start" and "End"; Knee Plank "Hold")

#### Scenario: two exercises show the start first
- **WHEN** a member opens Barbell Hip Thrust or Seated Knee Tuck
- **THEN** "Start" shows the hips low (Barbell Hip Thrust) or the legs out straight (Seated Knee Tuck), and "End" shows the hips up or the knees pulled in

#### Scenario: Zottman Curl keeps its line drawing
- **WHEN** a member opens Zottman Curl
- **THEN** its page has no Start and End picture, and the list and the pop-up show the old line drawing with its credit, as before this change

#### Scenario: the two T-bar machines show their own pictures
- **WHEN** a member opens Chest-Supported T-Bar Row or Standing T-Bar Row Machine, online or offline
- **THEN** the page shows our own "Start" and "End" pictures in the dark style of the other pictures: the man lies on the chest pad on the first machine, and stands
  with no pad on the second
- **AND** the list shows the small picture of the same man, and the muscles stand in words on the page, as for every exercise

#### Scenario: negative: an exercise without pictures
- **WHEN** a member opens Swimming or Single-Leg Seated Leg Curl
- **THEN** the page shows the written steps and no picture frame

#### Scenario: the weight in the picture is in the steps
- **WHEN** a member opens Weighted Russian Twist, whose picture shows a kettlebell
- **THEN** step 2 reads "Hold a plate, dumbbell, kettlebell or medicine ball in front of your chest."

#### Scenario: a Smith machine exercise says how to set the stops, unhook and hook the bar
- **WHEN** a member opens "How to" of one of the five new Smith machine exercises
- **THEN** the steps say to set the safety stops first and then to unhook the bar, and the last step says to hook the bar back
- **AND** the last step of Smith Machine Bulgarian Split Squat reads "Finish the reps and hook the bar back. Then change legs."

#### Scenario: a machine with a safety lock or a belt says when to use it
- **WHEN** a member opens "How to" of V-Squat Machine, Pendulum Squat or Plate-Loaded Decline Chest Press
- **THEN** the first two say to stand up tall before releasing the safety and end with "Lock the safety before you step off."
- **AND** the third says "Fasten the seat belt if there is one." before the press

#### Scenario: the credits say what we changed
- **WHEN** a member opens Credits
- **THEN** the RepDB entry says "Exercise pictures" and "Resized and recoloured for the app."

### Requirement: The caption under a single picture says what it is
A single picture of a moving exercise SHALL say "During the exercise". A single picture of a real hold SHALL say "Hold".

#### Scenario: a moving exercise with one picture
- **WHEN** a member opens Treadmill Run, or any of the 10 in design D6
- **THEN** the caption is "During the exercise" and a screen reader says "Treadmill Run, during the exercise"

#### Scenario: still works: a real hold
- **WHEN** a member opens Plank, Dead Hang, Copenhagen Plank, RKC Plank or Wall Sit
- **THEN** the caption is "Hold" and a screen reader says "Hold position of <name>"

#### Scenario: a still picture is not called a moving demo
- **WHEN** the exercise pop-up shows only one frame
- **THEN** a screen reader says "Picture of the exercise"; with two frames it still says "Moving demo of the exercise"

### Requirement: Search finds the new exercises by everyday words
Search SHALL put the exercise in design D4 first for each search word listed there, on a new phone and on an updated one.

#### Scenario: the owner's case: the T-bar machine at his gym is first
- **WHEN** a member searches "t bar row machine", "t bar machine", "plate loaded", "plate loaded t bar" or "plate loaded t bar row"
- **THEN** the first result is "Chest-Supported T-Bar Row"
- **AND** its steps say to lie face down on the angled pad, and its page shows a "Start" and an "End" picture; "t bar row" still opens
  T-Bar Row

#### Scenario: the first two answers: plate load
- **WHEN** a member has typed "plate load"
- **THEN** the first two results are Plate-Loaded Decline Chest Press and Plate-Loaded Incline Chest Press

#### Scenario: the first two answers: plate loaded
- **WHEN** a member types "plate loaded"
- **THEN** the first two results are Chest-Supported T-Bar Row and Plate-Loaded Decline Chest Press

#### Scenario: the first two answers: plate loaded t bar
- **WHEN** a member types "plate loaded t bar"
- **THEN** Chest-Supported T-Bar Row is the first and the only result

#### Scenario: the first two answers: t bar
- **WHEN** a member types "t bar" or "t bar row"
- **THEN** the first two results are T-Bar Row and Chest-Supported T-Bar Row

#### Scenario: the first two answers: t bar row machine
- **WHEN** a member types "t bar row machine"
- **THEN** the first two results are Chest-Supported T-Bar Row and Standing T-Bar Row Machine

#### Scenario: the first two answers: standing t bar
- **WHEN** a member types "standing t bar"
- **THEN** Standing T-Bar Row Machine is the first and the only result

#### Scenario: each new exercise is found by its name and other names
- **WHEN** a member types the name or any other name of one of the 20
- **THEN** that exercise is the first result

#### Scenario: machine words
- **WHEN** a member types a word from the table in design D4, such as "plate loaded hack squat" or "smith rdl"
- **THEN** the first result is the exercise in that table

#### Scenario: an updated phone finds the right machine first
- **WHEN** a phone that had library version 2 is updated and the member types "t bar row machine", "plate loaded" or "neutral grip pulldown"
- **THEN** Chest-Supported T-Bar Row is first for the first two, and Neutral-Grip Lat Pulldown for the third
- **AND** the update has added the new words of design D4 to the words stored on the phone and has taken out the retired one, and words that
  a merge added are still found

#### Scenario: the chat coach knows the new words on an updated phone
- **WHEN** a phone that had library version 2 is updated and the member writes "plate loaded 40 kg x 10" to the chat coach
- **THEN** the set is saved on Chest-Supported T-Bar Row, as on a new phone
- **AND** the same is true for "t bar row machine 40 kg x 10" and "t-bar row machine 40 kg x 10"

#### Scenario: still works: search
- **WHEN** a member types back, chest, legs, core, squat, row, lat pulldown, leg curl, hack squat, rdl, shoulder press, front squat or
  cable fly
- **THEN** the first result is the same as before this change

### Requirement: Behind-the-Neck Lat Pulldown is found by search and never suggested
The app SHALL list Behind-the-Neck Lat Pulldown in search and in the exercise list, and SHALL NOT offer it in a swap list or
a focus suggestion. The chat coach SHALL pick it only when the words say neck or behind. Its first step SHALL be the warning.

#### Scenario: found by search
- **WHEN** a member types "behind the neck pulldown"
- **THEN** it is the first result; for "lat pulldown" it may be the second
- **AND** its first step reads "Choose a light weight. If your shoulders or neck are stiff or sore, do Lat Pulldown instead."

#### Scenario: the chat coach takes "lat pull" as Lat Pulldown
- **WHEN** a member writes "lat pull 40 kg x 12" to the chat coach
- **THEN** the set is saved on Lat Pulldown; with "behind the neck pulldown" it is saved on Behind-the-Neck Lat Pulldown

#### Scenario: negative: five swap lists without it
- **WHEN** a member opens the swap list of Close-Grip Lat Pulldown, Kneeling Cable Pulldown, Reverse-Grip Lat Pulldown,
  Single-Arm Cable Row or Single-Arm Lat Pulldown
- **THEN** Behind-the-Neck Lat Pulldown is not in the list, and the list still has 4 exercises

#### Scenario: negative: focus suggestions without it
- **WHEN** the app picks the best exercises for the lats
- **THEN** Behind-the-Neck Lat Pulldown is never one of them, however many are asked for

### Requirement: "Go easy on" leaves out new exercises that load the sore area
The ten sore-area entries in design D3 SHALL be applied everywhere the app suggests exercises.

#### Scenario: ten new exercises and their sore areas
- **WHEN** a member picked a sore shoulder, elbow, wrist, lower back or knee
- **THEN** the new exercises listed for that area in design D3 are not suggested to them

#### Scenario: still works: plan builder, quick workout and focus block
- **WHEN** a member with no sore area builds a plan, a quick workout or a focus block
- **THEN** each one is made without an error, and only exercises that fit the member's equipment are used

### Requirement: Every other place that shows an exercise keeps working
The other screens and surfaces SHALL show a new exercise by its name, and SHALL show old exercises as before.

#### Scenario: still works: workout
- **WHEN** a member does a workout with one old and one new exercise, with rest timers, and finishes it, online or offline
- **THEN** both are saved with all sets, and the finish screen names both

#### Scenario: still works: workout history
- **WHEN** a member opens a past workout from before the update, and one with a new exercise
- **THEN** both show the right names, sets and weights

#### Scenario: still works: workout share
- **WHEN** a member shares a workout with a new exercise to gym mates or as a picture
- **THEN** the name of the exercise is shown, also on a phone with the older app, which shows no picture for it

#### Scenario: still works: routines
- **WHEN** a member opens a routine made before the update, and adds a new exercise to it
- **THEN** the old exercises are unchanged and the new one is saved in the routine

#### Scenario: still works: swap lists
- **WHEN** a member opens the swap list of T-Bar Row in a workout or a routine
- **THEN** the list shows 4 exercises, and one tap swaps the exercise

#### Scenario: still works: live workout card picture
- **WHEN** a workout is open and the member looks at the live workout card on the lock screen
- **THEN** Smith Machine Romanian Deadlift shows its small picture, Pendulum Squat shows the card without a picture and without an
  error, and Barbell Bench Press shows the same picture as before

#### Scenario: still works: In use screen
- **WHEN** a member opens the In use screen during a rest
- **THEN** it says "Machine" for Standing T-Bar Row Machine, "Cable" for Neutral-Grip Lat Pulldown and "EZ bar" for EZ Bar Upright Row,
  and the same words as before for old exercises

#### Scenario: still works: body map
- **WHEN** a member logs one working set of Single-Arm Machine Row and nothing else in 7 days, and opens the body map
- **THEN** the upper back, lats, biceps and rear shoulders have the lightest shade, and no other muscle is lit

#### Scenario: still works: muscle totals
- **WHEN** a member logs one working set of Single-Arm Machine Row, with weight and reps for one side
- **THEN** the muscle totals count 1 set for the upper back and half a set each for the lats, biceps and rear shoulders
- **AND** one set of Barbell Bench Press counts the same as before this change

#### Scenario: still works: import with "Same as?"
- **WHEN** a member imports a Hevy or Strong file that has "Pendulum Squat (Machine)" and "Seated Cable Row - V Grip (Cable)"
- **THEN** the import suggests Pendulum Squat for the first and Seated Cable Row for the second, and nothing is joined before the member
  says yes

#### Scenario: still works: guess on the New exercise form
- **WHEN** a member types "pendulum squat" or "Wall Plank Hold" in the New exercise form
- **THEN** the form guesses quads and machine for the first, and abs, bodyweight and time for the second, as before

#### Scenario: still works: Android watch
- **WHEN** a workout with a new exercise is open on the phone and a watch is connected
- **THEN** the watch shows the exercise name in full or cut as other long names are, and logs a set

#### Scenario: still works: gym panel plan view
- **WHEN** a trainer opens a member's plan or the exercise list in the gym panel
- **THEN** it shows the same exercises as before this change, and none of the 20 is offered yet

#### Scenario: website count
- **WHEN** a visitor opens the member page of the website after the release is public on Play and out on iPhone, in English or Hindi
- **THEN** it says 422 exercises
