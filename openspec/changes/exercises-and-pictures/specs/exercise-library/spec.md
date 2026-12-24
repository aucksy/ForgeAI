# exercise-library (delta: exercises-and-pictures)

## Purpose

The built-in list of exercises in the member app: its rows, names, search words, steps and pictures, how it reaches a phone at
first set-up, at an app update and at a restore, and what the other surfaces show of it.

User states that do not apply: unverified, verified, paused, request pending, plan expired. The library is the same for every
member, with or without a gym. Counts below assume the T-bar picture is ready; without it read the table in design D9.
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

#### Scenario: the owner's case: the T-bar row machine is first and has no chest pad
- **WHEN** a member searches "t bar row machine" or "plate loaded"
- **THEN** the first result is "Plate-Loaded T-Bar Row"
- **AND** its steps say to stand on the foot plate and never name a chest pad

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
- **WHEN** a "Pendulum Squat" came from a Hevy import or from the chat coach, not from the member's own form, and the member updates
- **THEN** it becomes the library exercise and keeps its history

### Requirement: The name repair never undoes the library update
When an older app saved a library exercise under its raw key, the update SHALL give that row the library name and facts. When
the name is taken, the row SHALL get "<name> 2", then "<name> 3". The library update SHALL finish in every one of these cases.

#### Scenario: a raw name is repaired
- **WHEN** a phone holds a linked row named "plate_loaded_t_bar_row" with 3 sets, and the app updates
- **THEN** the row is named "Plate-Loaded T-Bar Row", has the library's muscles, equipment, weight step and way of logging,
  and keeps its 3 sets

#### Scenario: the name is already taken by an own exercise
- **WHEN** the same phone also has an own "Plate-Loaded T-Bar Row" with 5 sets
- **THEN** the own exercise is unchanged with 5 sets, the repaired row is "Plate-Loaded T-Bar Row 2" with 3 sets, the other 19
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
30 more exercises SHALL show pictures: the 21 older and 8 new ones listed in design D5, and the Plate-Loaded T-Bar Row. 358 of
422 exercises then have a picture. Of the other 64, the 25 older ones with the old grey line drawing SHALL keep it,
and 39 SHALL show their written steps and no empty picture frame.

#### Scenario: a new picture pair
- **WHEN** a member opens Smith Machine Romanian Deadlift
- **THEN** the first picture shows the man standing tall with the label "Start", and the second shows him bent with "End"

#### Scenario: negative: an exercise without pictures
- **WHEN** a member opens Iso-Lateral Chest Press or V-Squat Machine
- **THEN** the page shows the written steps and no picture frame

#### Scenario: the weight in the picture is in the steps
- **WHEN** a member opens Weighted Russian Twist, whose picture shows a kettlebell
- **THEN** step 2 reads "Hold a plate, dumbbell, kettlebell or medicine ball in front of your chest."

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
Search SHALL put the exercise in design D4 first for each search word listed there.

#### Scenario: each new exercise is found by its name and other names
- **WHEN** a member types the name or any other name of one of the 20
- **THEN** that exercise is the first result

#### Scenario: machine words
- **WHEN** a member types a word from the table in design D4, such as "plate loaded hack squat" or "smith rdl"
- **THEN** the first result is the exercise in that table

#### Scenario: still works: search
- **WHEN** a member types back, chest, legs, core, squat, row, lat pulldown, leg curl, hack squat, rdl or shoulder press
- **THEN** the first result is the same as before this change

### Requirement: Behind-the-Neck Lat Pulldown is found by search and never suggested
The app SHALL list Behind-the-Neck Lat Pulldown in search and in the exercise list, and SHALL NOT offer it in a swap list or
a focus suggestion.

#### Scenario: found by search
- **WHEN** a member types "behind the neck pulldown"
- **THEN** it is the first result; for "lat pulldown" it may be the second

#### Scenario: negative: five swap lists without it
- **WHEN** a member opens the swap list of Close-Grip Lat Pulldown, Kneeling Cable Pulldown, Reverse-Grip Lat Pulldown,
  Single-Arm Cable Row or Single-Arm Lat Pulldown
- **THEN** Behind-the-Neck Lat Pulldown is not in the list, and the list still has 4 exercises

#### Scenario: negative: focus suggestions without it
- **WHEN** the app picks the best exercises for the lats
- **THEN** Behind-the-Neck Lat Pulldown is never one of them, however many are asked for

### Requirement: "Go easy on" leaves out new exercises that load the sore area
The nine sore-area entries in design D3 SHALL be applied everywhere the app suggests exercises.

#### Scenario: nine new exercises and their sore areas
- **WHEN** a member picked a sore shoulder, elbow, lower back or knee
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

#### Scenario: still works: live workout card picture
- **WHEN** a workout is open and the member looks at the live workout card on the lock screen
- **THEN** Smith Machine Romanian Deadlift shows its small picture, Pendulum Squat shows the card without a picture and without an
  error, and Barbell Bench Press shows the same picture as before

#### Scenario: still works: In use screen
- **WHEN** a member opens the In use screen during a rest
- **THEN** it says "Machine" for Plate-Loaded T-Bar Row, "Cable" for Neutral-Grip Lat Pulldown and "EZ bar" for EZ Bar Upright Row,
  and the same words as before for old exercises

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
- **WHEN** a visitor opens the member page of the website after the release, in English or Hindi
- **THEN** it says 422 exercises
