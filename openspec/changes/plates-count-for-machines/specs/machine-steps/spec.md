## ADDED Requirements

### Requirement: Plates that are off count for machines and cables
In kilograms the app SHALL suggest only weights in steps of 5 kg for machines and cables when plates are on in "Plates and
bars", none of them is under 5 kg, and "Machine and cable steps" is on Automatic. An added plate under 1.1 kg (0.5 kg) is for
a bar only and does not count here.

#### Scenario: the reported case
- **WHEN** a member did 20 kg on a cable at the top of the reps, switches the 1.25 kg and the 2.5 kg plates off, discards the workout and starts it again
- **THEN** the next weight is 25 kg

#### Scenario: a workout that is open
- **WHEN** the member switches the small plates off while a workout is open and comes back to it
- **THEN** the next weight is 25 kg with no discard

#### Scenario: the member picks a step
- **WHEN** the small plates are off and the member picks 2.5 kg on "Machine and cable steps"
- **THEN** the next weight is 22.5 kg

#### Scenario: a stack with steps of its own
- **WHEN** the logged weights of a machine are 12, 19 and 26 kg and the small plates are off
- **THEN** the app keeps the member's own weights

#### Scenario: an odd weight, logged one time
- **WHEN** a member logged 18 kg on a machine (or 12 and 19 kg) and the small plates are off
- **THEN** the next weight is 20 kg, never 20.5 kg

#### Scenario: a Smith machine
- **WHEN** the smallest plate that is on is 5 kg
- **THEN** a Smith machine goes up 10 kg, one plate on each side, also with the name "Squat (Smith Machine)" from a Hevy file

#### Scenario: nothing changed on the page
- **WHEN** the member never changed a plate or the bar, or switched off only a big plate
- **THEN** every next weight is as before

### Requirement: One step everywhere
The + and − buttons, the warm-up sets and the dial of the watch SHALL use the same step as the next weight.

#### Scenario: the buttons after the switch
- **WHEN** the small plates are off and the member types a weight on a cable
- **THEN** the buttons say + 5 and − 5 (in pounds + 10 and − 10)

#### Scenario: a barbell
- **WHEN** the smallest plate that is on is 5 kg
- **THEN** the buttons and the watch move a barbell by 10 kg, as its next weight

#### Scenario: the workout is minimised
- **WHEN** a workout is open with its page closed and the member switches the small plates off
- **THEN** the watch and the live card get the new next weight and the new step at once

### Requirement: The page says why
On Automatic the line "Machine and cable steps" SHALL say "Most machines and cables go up 5 kg at a time, because your smaller
plates are off. Tap to change it." when the plates decide. The text over the plates SHALL name machines and cables only then
when the plates can decide for them: in kilograms and on Automatic.

#### Scenario: small plates off and on again
- **WHEN** the member switches the small plates off
- **THEN** the line changes at once, and it changes back when a small plate is on again

#### Scenario: the member picked a step
- **WHEN** "Machine and cable steps" is on 2.5 kg
- **THEN** the text over the plates names bars only
