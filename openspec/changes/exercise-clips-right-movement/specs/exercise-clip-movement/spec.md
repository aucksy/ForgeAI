# exercise-clip-movement

User states: no member, owner of a gym or HQ user sees anything of this change, so the states (new, signed out, offline, no gym and the others) do not apply. The users here are Aakash and the chat that draws.

## ADDED Requirements

### Requirement: A clip is finished only after an independent pass
A clip SHALL count as finished only when somebody who did not draw it learned the movement from two leading experts by themselves, compared the film with it, and wrote OK for all 9 points of the checklist.

#### Scenario: A repaired clip passes
- **WHEN** a repaired clip has a new version number and the independent look says OK
- **THEN** again.jsonl holds one line with the file, its fingerprint, the verdict, who looked, who drew and both sources, and the folder shows the clip under "Finished"

#### Scenario: The checker does not lean on the card of the drawer
- **WHEN** the independent look starts
- **THEN** the checker first writes its own start, end and must-not lines from the app's steps and both source links, and only after that opens the film and the card; a difference between the two cards is not OK

#### Scenario: The film is judged, not five pictures
- **WHEN** a clip is judged
- **THEN** the checker sees 12 frames over the whole loop, 24 frames for a movement with phases, and for each loaded hinge, squat or row also an exact side view at the lowest point

#### Scenario: A film made again under the same number
- **WHEN** the film in READY is not the film of the OK (another fingerprint), or a newer version of the clip is there
- **THEN** the old OK does not count and the clip is "In check now"

#### Scenario: A doubt about a finished clip
- **WHEN** any reviewer wrote a safety doubt about a clip that is "Finished"
- **THEN** the clip goes back to "In check now" until a second look answers that doubt

#### Scenario: A repaired clip does not pass
- **WHEN** the independent look says FIX or DANGER
- **THEN** the clip stays under "Must be drawn again" with the reason, and the next version is looked at again

#### Scenario: The one who drew it says OK
- **WHEN** only the chat that drew the clip looked at it
- **THEN** the clip stays under "In check now"

#### Scenario: Only one expert is found
- **WHEN** no second leading expert with form advice is found for a base movement
- **THEN** the card says so in one line, the safest version is drawn, and the clip is on the list "one source" for his own look

#### Scenario: The app's steps and the experts differ
- **WHEN** the steps in the app say something else than the expert card
- **THEN** the clip follows the app's steps when they are safe; when they are not safe, the clip waits and MAIN gets one line, because the words of the app are not part of this change

### Requirement: The movement is safe to copy
Each clip SHALL show a flat back under load, straight wrists, supported bodies and no cable near the throat, in every frame.

#### Scenario: Back in a hinge
- **WHEN** a deadlift, a good morning or a squat is measured
- **THEN** the spine is at least 2.5 degrees flatter than in the standing body and is bent forward at no joint, and with a weight in the hands the shoulder joints stay at least 6 mm behind the spine line; a row is judged by an exact side view at its lowest point

#### Scenario: Cable near the neck
- **WHEN** a loaded cable runs from one side of the body to the other in front of it
- **THEN** it stays at least 9 cm (a hand width) from the skin of the neck in every frame

#### Scenario: Limits come from an expert
- **WHEN** a limit of a check does not fit a repaired movement
- **THEN** the limit changes only with an expert source, written in the CARDS.md of the tool before the next measuring

### Requirement: The picture shows what is meant
The camera SHALL show the set-up as it is.

#### Scenario: Flat, incline and decline bench
- **WHEN** a clip has a lying or leaning body on a bench
- **THEN** the bench is drawn at most 17 degrees more upright than it is, a flat bench at most 31 degrees head-down, a decline at least 10 degrees head-down, and in a chest clip the chest faces the camera (at least 0.2 of straight on); these numbers never replace the look at the picture

#### Scenario: The main muscle is seen
- **WHEN** the clip is at the start, half-way and at the end
- **THEN** the main muscle is orange and not hidden by a plate, a post or an arm in at least two of the three

### Requirement: What was right stays right
A change for one clip SHALL not change another clip.

#### Scenario: still works: the 125 clips that passed
- **WHEN** a drawing tool or a check changes
- **THEN** all relatives of the changed tool are built again and only the recipes named in the task differ in Git, and each passed recipe that uses a changed check gives the same results before and after, apart from the new line

#### Scenario: still works: the clip files for the app
- **WHEN** a new version goes to READY
- **THEN** its name is `<key>.v<N>.mp4` with a key from the app's list of 402, it is square, white and has no sound, and the older version is kept under "parked"

#### Scenario: still works: his folder
- **WHEN** make_folder.py has run after a group
- **THEN** the three numbers together are the number of films in READY, and WATCH ALL.html opens with the same numbers

#### Scenario: still works: other cloud work
- **WHEN** clips are made in the cloud
- **THEN** at most 20 machines run for them, no phone run starts, nothing lands on main, and the public release "exercise-clips" has the same files as before the run (names, sizes and dates)

#### Scenario: Usage of the week reaches 80 percent
- **WHEN** the weekly usage is at 80 percent or more
- **THEN** no new group starts, the group in work is saved in STATE.md, and at 90 percent the work stops

### Requirement: Films come from the free 3D set
From 28 Dec 2026 the exercise films SHALL be recorded from the MIT set "talktofit-3d-exercises", and one light look SHALL be enough for a film. Where this differs from the requirements above, this one counts.

#### Scenario: A film from the 3D set
- **WHEN** an exercise of the set is recorded
- **THEN** the film is square and white, shows one full movement that repeats without a jump, has no words, buttons, name or logo, shows the working muscles in our orange, and nothing of the body or the equipment is cut off

#### Scenario: First look
- **WHEN** the 12 first films are ready
- **THEN** they are in one folder with one page that plays them all; the other films may be made at the same time (MAIN, 28 Dec 2026, 13:47), and no member sees any film before he saw the 12

#### Scenario: One exercise, one film
- **WHEN** one of our 402 exercises gets a film
- **THEN** the film shows the same exercise with the same equipment; when the set has no such exercise, ours is marked as missing and gets no film of another exercise

#### Scenario: The main muscle is clear in a list
- **WHEN** the list picture of a film is shown at 120 px
- **THEN** it is the moment that shows most of the main muscle, the main muscle has the full orange and the helpers less than half of it; when their view hides the main muscle, the camera takes the smallest turn that shows clearly more

#### Scenario: Old workouts stay right
- **WHEN** new exercises of the set come into the library
- **THEN** they are only added: no exercise of ours changes its name or its key; stretches go into the stretch group and never into a planned strength workout; an exercise with the mark "not for beginners" is never proposed by the app

#### Scenario: No doubles in the library
- **WHEN** an exercise of the set is not one of our 402 by name
- **THEN** it is listed as "real new" only when none of ours has the same movement with the same equipment; else it is "same as ours" and only its name is used, as a search word

#### Scenario: A clear fault
- **WHEN** the light look finds a weight that goes through the body, the wrong exercise or a dangerous back
- **THEN** only that film waits and all others go on

#### Scenario: Licence before members
- **WHEN** a film of the set goes to members
- **THEN** the licence texts of the set and of gym3d are on our licences page first
