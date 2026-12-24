# exercise-steps

The written steps on the page of an exercise and in the "how to" sheet of a workout.

## ADDED Requirements

### Requirement: The steps make the weight safe
The steps of each library exercise SHALL name the stop, bar, lock, rack or helper that keeps a heavy weight off the member, where the exercise has one, in the order that the member uses it.

#### Scenario: Smith machine
- **WHEN** a member reads the steps of a Smith machine exercise with the bar over or on the body
- **THEN** the safety stops are set before the bar is unhooked, and the bar is hooked back at the end

#### Scenario: a machine with a safety lock
- **WHEN** a step tells the member to release a lock
- **THEN** a later step tells them to lock it before they get out

#### Scenario: one leg at a time
- **WHEN** a member reads a split squat with a bar, or the single-leg press
- **THEN** the bar is hooked or racked, or the plate is locked, before the member changes legs

#### Scenario: a bar over the face or the neck
- **WHEN** a member reads a barbell bench press
- **THEN** the first step names safety bars or a spotter

#### Scenario: an arm exercise with a bar over the face or the head
- **WHEN** a member reads a skull crusher, a pullover or an overhead extension with a bar
- **THEN** the first step says to start light, and the steps name a spotter for a heavy bar

### Requirement: Nothing else of the exercise changes
An update of the steps SHALL NOT change saved workouts, names, search, muscles, pictures or suggestions.

#### Scenario: still works: the steps show with their numbers
- **WHEN** a member opens an exercise page or the "how to" sheet on a phone that is 360 wide
- **THEN** 2 to 4 numbered steps show, each complete, with no cut text

#### Scenario: still works: everything else of an exercise is the same
- **WHEN** the app is updated
- **THEN** the member's sets, notes, own photos and suggestions of that exercise are as before
