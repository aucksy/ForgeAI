# member-choices

All choices are on the phone, so signed out, offline and no gym are the same.

## ADDED Requirements

### Requirement: One answer about a muscle counts in both places
"Not now", "I skip this on purpose" and "Keep as is" SHALL stop the advice about this muscle on Up next and on Charts for the same time.

#### Scenario: skip on Up next
- **WHEN** a member taps "I skip this on purpose" on the calves tip
- **THEN** the Balance check on Charts does not name the calves

#### Scenario: Not now on Charts
- **WHEN** a member taps "Not now" on "Calves" in the Balance check
- **THEN** for 4 weeks no calves tip shows on Up next, and Settings names the calves under "Muscles you asked to skip"

#### Scenario: a part of a bigger group
- **WHEN** a member taps "Not now" on "Quads" in the Balance check
- **THEN** no legs tip shows, and the Balance check can still name the hamstrings

#### Scenario: a bigger group and its parts
- **WHEN** a member taps "I skip this on purpose" on the legs tip
- **THEN** later no quads, hamstrings or glutes tip shows on Up next, and the Balance check names none of them

#### Scenario: Bring back
- **WHEN** the member taps "Bring back" in Settings
- **THEN** both places can show the muscle again, with no restart; "Bring back" also works when the switch "Muscle tips" is off, and then both places show the muscle again after the switch is on

#### Scenario: Not now from before the update
- **WHEN** a member tapped "Not now" on Charts with the old app
- **THEN** Charts and Up next stay quiet about it until its day, and Settings names it under "Muscles you asked to skip"

#### Scenario: the Muscle tips switch is off
- **WHEN** the member turned "Muscle tips" off
- **THEN** no tip shows on the Workout tab, and Charts does not show the Balance check; an older 8-week swap that still runs is shown until its end

#### Scenario: still works: Settings brings back a second Not now
- **WHEN** a member taps "Not now" on a tip for the second time
- **THEN** the tip stays away until "Bring back", and "Not now" on Charts is always 4 weeks

#### Scenario: still works: Charts shows the Balance check without a swap
- **WHEN** a muscle gets much less than the others
- **THEN** the card shows its numbers and "Not now", and an 8-week swap from before shows "Keep it" and "Go back" also when the switch is off

### Requirement: Tips and swaps offer only what fits
A tip, a swap in a workout, a swap on a routine and Quick workout SHALL never offer an exercise that the member hid, and a tip SHALL follow the equipment, the sore areas and the "never give me" list of the plan.

#### Scenario: a hidden exercise
- **WHEN** the member hid Standing Calf Raise and no routine trains the calves
- **THEN** the tip offers another calf exercise

#### Scenario: Quick workout
- **WHEN** a member hid Standing Calf Raise and makes a quick workout for the legs
- **THEN** the quick workout does not have it

#### Scenario: a plan with dumbbells only
- **WHEN** the plan has only dumbbells and no routine trains the back
- **THEN** the tip offers a back exercise with dumbbells, never Lat Pulldown

#### Scenario: nothing fits
- **WHEN** no exercise fits
- **THEN** no tip shows

#### Scenario: still works: a swap in a workout and on a routine, nothing hidden
- **WHEN** a member with no hidden exercise opens the swap list
- **THEN** the list is the same as before

#### Scenario: still works: Quick workout, nothing hidden
- **WHEN** a member with no hidden exercise makes a quick workout
- **THEN** it has the same exercises as before

#### Scenario: still works: Up next shows no tip in a trainer's plan
- **WHEN** the routine comes from the trainer or a ready program
- **THEN** no tip shows

### Requirement: The machine step counts at the keyboard too
The plus and minus buttons, their text, the warm-up sets and the watch SHALL use the member's step for machines and cables.

#### Scenario: 5 kg steps
- **WHEN** the member chose 5 kg and taps plus at 50 kg on a machine
- **THEN** the buttons say "− 5" and "+ 5", the box shows 55, and the warm-up sets of this exercise are in steps of 5 kg

#### Scenario: the watch
- **WHEN** the member chose 5 kg and turns the dial on an Android watch for a set on a machine
- **THEN** one step is 5 kg, and a change of the setting during the workout counts at once

#### Scenario: still works: the keyboard bar and warm-ups on Automatic
- **WHEN** the setting is Automatic, or the exercise uses a barbell or dumbbells
- **THEN** plus, minus, their text and warm-ups work as before

#### Scenario: still works: "Complete set" with the app closed
- **WHEN** a member taps "Complete set" on the card while the app is closed
- **THEN** the set is saved with the same weight and reps as before

#### Scenario: still works: the watch on Automatic
- **WHEN** the setting is Automatic, or the exercise uses a barbell or dumbbells
- **THEN** one step on the watch is the exercise's own step, as before
