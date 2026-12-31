# watch-rest-screen Specification

## Purpose

What a member sees on the watch between two sets: the clock of the rest, the heart rate, the steps, and the ways to end the rest. It also says when MettleUp may ask for heart rate or steps on that page, and that an answer never logs a set or ends the rest.

## Requirements

### Requirement: The rest screen while a set is logged on the watch (today)
Today the rest screen MUST show, from top to bottom: the time of day with the heart rate beside it, the exercise name, the countdown with -15 and
+15 at its sides, "Previous", the orange "Next: ..." line, and a "Skip" button. A ring around the edge shows the time left. This requirement
is the baseline. The next requirements change it.

#### Scenario: Baseline
- **WHEN** a member logs a set and the rest starts
- **THEN** the watch shows this screen until the rest ends, the member ends it, or the phone names another set

### Requirement: The rest screen shows the clock, the heart rate and the steps
The rest screen MUST show the time of day alone at the top, larger than today. It MUST show the heart rate on the left and the steps of the day on the
right, in the space where Skip was. It MUST NOT show a "Skip" button. The heart rate MUST NOT show twice.

#### Scenario: Both numbers
- **WHEN** a rest runs, the watch reads the heart rate, and it has a step count of this day
- **THEN** the heart rate is on the left and the steps are on the right, each with its mark and its name under it
- **AND** the steps have a comma for thousands ("6,420")
- **AND** no "Skip" button shows

#### Scenario: Only one number
- **WHEN** this watch can show only the heart rate or only the steps (the other one was refused, or the watch cannot measure it)
- **THEN** that number stands in the middle, and nothing marks the missing one

#### Scenario: No number
- **WHEN** both were refused, or the watch can measure neither
- **THEN** that space is empty, and the other parts do not move

#### Scenario: No steps yet
- **WHEN** steps are allowed, but the watch gave no number yet, or the number is 0
- **THEN** the right side is empty and the heart rate stays on the left

#### Scenario: The sensor searches or the strap is loose
- **WHEN** the watch has no heart rate reading yet, or it is not on the wrist
- **THEN** the left side says "Reading..." or "Check strap", as the clock row did before

#### Scenario: Big numbers on a small round watch
- **WHEN** the heart rate is 188, the steps are 28,640, the countdown is 10:00, and the watch is the smallest round size
- **THEN** nothing overlaps, nothing is cut, and the ring touches no text
- **AND** the digits of the countdown stand level with the middle of -15s and +15s, as for 1:23

### Requirement: The picked look
The top part MUST look as in option B and the lower part as in option A of the pictures of 23 Dec 2026 (run 51339177796). The empty space between the clock
and the exercise name MUST NOT be smaller than in option B.

#### Scenario: The gap under the clock
- **WHEN** the rest screen shows, bright or dim, on any watch size
- **THEN** the space between the clock and the exercise name is the space of option B, 1 px more or less

### Requirement: The member can end the rest early without Skip
Every bright rest screen MUST have one orange line that ends the rest, on the watch and on the phone, exactly as Skip did. The tap area MUST be wider and
higher than the words. It MUST NOT lie over -15, +15, the countdown, the heart rate or the steps.

#### Scenario: Tap on the next line
- **WHEN** the member taps "Next: ..." while the rest runs
- **THEN** the watch opens the next set at once, and it does not buzz for this rest
- **AND** the watch sends the end to the phone at once, and the rest ends on the phone when that message arrives

#### Scenario: Tap with the phone away
- **WHEN** the member taps "Next: ..." and the phone is out of reach
- **THEN** the rest ends on the watch at once, as with Skip today, and the watch does not buzz for it
- **AND** the watch then shows "Phone not connected" when it knows that the phone is away, else the next set, both as today

#### Scenario: The next set has no numbers
- **WHEN** the next set is known but has no weight and reps
- **THEN** the line says "Next set" ("Next: warm-up", "Next: drop set") and a tap ends the rest

#### Scenario: No set is left
- **WHEN** all sets are done and a rest still runs
- **THEN** the line says "End rest", the place of the exercise name says "All sets done", one line under the countdown says "Tap Finish on your phone", and a tap on "End rest" ends the rest

#### Scenario: The phone does not name the next set
- **WHEN** the phone has not named the next set
- **THEN** there is no line in the first 3 seconds, and after 3 seconds the line says "End rest"

#### Scenario: The line looks like something to tap
- **WHEN** the rest runs, the screen is bright and the line shows
- **THEN** a small arrow stands at its end; the dim screen shows no arrow

#### Scenario: A second tap on the effort numbers
- **WHEN** the member taps an effort number two times and the rest screen comes between the two taps
- **THEN** the rest goes on

#### Scenario: Screen reader
- **WHEN** a screen reader reads the orange line
- **THEN** it says the line and "End the rest and open the next set"

#### Scenario: A tap that does not end the rest
- **WHEN** the member taps the heart rate, the steps, the clock, the countdown or the space above the orange line
- **THEN** nothing happens

### Requirement: The dim rest screen
On the dim screen the clock, the countdown, the heart rate and the steps MUST stay in the same places, in grey, with outlines or thin text as
the other dim screens. No tap area works on the dim screen.

#### Scenario: Dim and bright
- **WHEN** the watch dims during a rest
- **THEN** no part moves, -15 and +15 go away as today, and the heart rate and the steps stay

#### Scenario: Tap on the dim screen
- **WHEN** the member taps the dim screen on the orange line
- **THEN** the screen wakes and the rest goes on

#### Scenario: No jump between bright and dim
- **WHEN** the watch goes to its own always-on dim screen, where the heart sensor is off
- **THEN** the left side is empty and the steps stay on the right, at the same place

#### Scenario: Words on the app's own dim screen
- **WHEN** the app dims the screen itself while the left side says "Reading..." or "Check strap"
- **THEN** the words stay there, in grey, as today

### Requirement: Steps come from the watch and only with permission
The step count MUST be the watch's own count of this day. The watch MUST listen to it only while its MettleUp screen is up, a workout is open, the member allowed
it, and the watch is not locked. The number MUST go away when the day changes.

#### Scenario: Steps are allowed
- **WHEN** a member who allowed steps walks between two sets
- **THEN** the number in the next rest is higher, also with the phone out of reach

#### Scenario: Past midnight
- **WHEN** the watch counted the number at 23:50 and it is 00:05 now
- **THEN** the old number does not show; the right side is empty until the watch gives a number of the new day

#### Scenario: Permission taken away later
- **WHEN** the member takes the permission away in the watch's settings
- **THEN** the steps are gone the next time MettleUp opens, the heart rate stands in the middle, and nothing asks again

#### Scenario: Watch is locked
- **WHEN** the member has no MettleUp Plus
- **THEN** the watch shows the lock screen, does not ask about steps, and does not listen to them

#### Scenario: The workout ends
- **WHEN** the workout ends or the watch app leaves the screen
- **THEN** the watch app stops listening; the number is forgotten when the workout ends, and it is there again when the screen comes back in the same workout

### Requirement: One question about steps, one time
The watch MUST ask for the steps permission by itself one time, and only while no workout is open. The answer "no" MUST change nothing else.

#### Scenario: First time after the update
- **WHEN** a member opens MettleUp on the watch with no workout open, or his workout was just saved and "Workout saved" is gone
- **THEN** the watch shows "Steps", "See your daily steps while you rest.", "Allow" and "Not now"

#### Scenario: Never in a workout
- **WHEN** a workout is open, in a set, in a rest or between sets
- **THEN** the question does not show; a rest may show the small button "Turn on", which opens nothing without a tap

#### Scenario: The workout starts while the question could show
- **WHEN** the phone opens the watch app and the workout data comes a moment later
- **THEN** the question does not show, and no tap meant for it can press Done

#### Scenario: The member says no
- **WHEN** the member taps "Not now", or "Don't allow" in the system question
- **THEN** the question never comes back, the heart rate stands in the middle, and the rest timer works as before

#### Scenario: The watch cannot count steps
- **WHEN** the watch says that it has no step count, or it gives no answer
- **THEN** no question shows

#### Scenario: A new watch
- **WHEN** a member installs the watch app for the first time
- **THEN** the questions come in this order: heart rate, rest alerts and, where it is off, Alarms & reminders, with a true number (watch-questions-wait), and at the next opening steps, with no number

### Requirement: Steps stay private
Steps MUST NOT go into any log, any file on the watch, any message to the phone, any backup, or any server. The words in the privacy notice and in the Google
Play forms MUST be true.

#### Scenario: Nothing leaves the watch
- **WHEN** the watch shows steps during a workout
- **THEN** no message to the phone, no log line and no saved file has the number

#### Scenario: The words are true
- **WHEN** a member reads the privacy notice in English or Hindi, as it stands in the files of the code
- **THEN** it says that the watch shows the steps it counted, if allowed, that MettleUp does not save or send them, and how to turn it off

#### Scenario: The store forms are true
- **WHEN** the team reads its paper of the store forms (`docs/legal/PRIVACY-AUDIT-2026-11-10.md`) before the release
- **THEN** it names the new permission, what it is for, and what the live forms said, with the date of that check

### Requirement: A new step count is not activity
A change of the step count alone MUST NOT wake the watch, make it buzz, open the app, or restart any wait before the screen dims or goes off.

#### Scenario: Only the steps change
- **WHEN** the watch counts new steps and nothing else changes
- **THEN** the number changes on the screen, and the time until the screen dims and goes off stays the same

### Requirement: Neighbours of the rest screen still work
The parts around the rest screen MUST stay as they are.

#### Scenario: still works: countdown, -15 and +15
- **WHEN** the member taps -15 or +15
- **THEN** the rest changes by 15 seconds on both devices, never to less than 1 second, and the countdown keeps its size and place

#### Scenario: still works: the exercise name and the "Saved" chip
- **WHEN** a set was just saved
- **THEN** "Saved" shows for its few seconds, then the exercise name

#### Scenario: still works: effort screen
- **WHEN** the watch asks "How hard was it?"
- **THEN** its Skip is still there and sends the set without the effort

#### Scenario: still works: rest card in the notification list
- **WHEN** the member opens the rest card on the watch
- **THEN** it still has Skip, and Skip ends the rest

#### Scenario: still works: Rest is over
- **WHEN** the rest ends by itself
- **THEN** the watch buzzes once and shows the same orange screen as today

#### Scenario: still works: the older rest screen
- **WHEN** a phone app from before 3 Nov 2026 runs a rest
- **THEN** the watch shows the older rest screen, unchanged

#### Scenario: still works: next set and not saved screens
- **WHEN** the watch shows one of these screens
- **THEN** its top row has the clock and the heart rate at the same size and place as before, and no steps

#### Scenario: still works: the phone's rest ends with the watch
- **WHEN** the member ends the rest on the watch
- **THEN** the rest timer and the rest card on the phone end too, with no bell

#### Scenario: still works: the first questions and the lock screen
- **WHEN** a member opens the watch app for the first time, or the watch is locked
- **THEN** the heart rate and rest alerts questions and the lock screen are exactly as today

#### Scenario: still works: a tap on the dim screen
- **WHEN** the member taps the dim screen anywhere
- **THEN** the screen only wakes; nothing is pressed

#### Scenario: still works: the open workout stays on screen
- **WHEN** a workout is open and steps are allowed or refused
- **THEN** MettleUp stays in front of the watch face exactly as before

### Requirement: The rest screen offers heart rate and steps that were never answered
While a rest runs, the bright rest screen MUST show one small button "Turn on" at the place of a number that this watch can give and that the member has never answered about: heart rate first, then steps. A tap MUST open the watch's own permission box, and nothing else may open it in a workout. Any answer MUST take the button away for good.

#### Scenario: O1 heart rate is on, steps were never answered
- **WHEN** a member who starts each workout on the phone is in a rest, and the watch can count steps
- **THEN** the heart rate is on the left, and "Turn on" with the footprints and "steps" is on the right

#### Scenario: O2 they tap it and allow
- **WHEN** the member taps "Turn on" and then "Allow" in the watch's own box
- **THEN** the rest goes on all the time, the button is gone, and the steps show at that place when the watch gives a number

#### Scenario: O3 they say no
- **WHEN** the member taps "Turn on" and then "Don't allow"
- **THEN** the button is gone in this rest and in each later one, and the other number stands in the middle

#### Scenario: O4 a new watch
- **WHEN** neither heart rate nor steps was ever answered
- **THEN** one button for heart rate stands in the middle; after its answer the one for steps shows

#### Scenario: O5 a second tap on Done
- **WHEN** the rest starts after a tap on Done, and a second tap comes in the first second
- **THEN** no box opens, and the rest goes on

#### Scenario: O6 the box closes with no answer
- **WHEN** a new workout, or MettleUp opened again from the watch face, closes the box
- **THEN** nothing is saved, and the button shows again in the next rest

#### Scenario: O6b they swipe the box away
- **WHEN** the member closes the box with a swipe
- **THEN** it counts as "Don't allow", as on the calm page

#### Scenario: O7 no button
- **WHEN** the screen is dim, the watch is locked, the watch cannot give that number, or no rest runs
- **THEN** no button shows

#### Scenario: O8 a double tap on the answer
- **WHEN** the member taps "Allow" or "Don't allow" two times quickly
- **THEN** the second tap does nothing: the rest goes on, no set is logged, no second box opens

#### Scenario: O9 the rest or the workout ends under the box
- **WHEN** the rest ends, or the member taps Finish on the phone, while the box is open
- **THEN** the watch buzzes at the end of the rest as always, the box stays until they answer, and then the page of that moment shows, bright

#### Scenario: O10 answered before
- **WHEN** the member said "Not now" before, or allowed it once and it is off now
- **THEN** no button shows in the rest, and the calm page has its button

#### Scenario: still works: the orange line ends the rest
- **WHEN** a button shows and the member taps the orange line
- **THEN** the rest ends, and no box opens

#### Scenario: still works: the places of heart rate and steps
- **WHEN** both are allowed, or one was refused
- **THEN** the numbers stand where they stood before

#### Scenario: still works: a workout closes the Allow box
- **WHEN** a box is open and a new workout begins on the phone
- **THEN** the box closes, the first set shows, and nothing is saved as an answer

#### Scenario: still works: the calm page and its questions
- **WHEN** no workout is open
- **THEN** the questions and the button of the calm page come as before
