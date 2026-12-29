# make-my-plan

## ADDED Requirements

### Requirement: The Workout tab after the first screens (today)
After "Start training" the app SHALL open the Workout tab, with or without a gym. A member with no routine sees the full
body-part card. A member who follows a plan or has a gym plan sees "Up next" on top and the body parts as one slim row.

#### Scenario: still works: first screens to the Workout tab
- **WHEN** a new member answers name, kg or lb, goal and experience and taps "Start training"
- **THEN** the Workout tab opens, and the first screens and their words are the same as before this change

### Requirement: The plan card shows only to a member with nothing to start from
The card SHALL show only while all of these are true: the member has no routine, follows no plan, has no gym plan, no
workout is open, and fewer than 3 workouts are finished. It has no close button. Until these reads answer, neither the
card nor the body-part card is drawn. A failed count of workouts hides the card and shows the tab as before.

#### Scenario: a new member sees the card
- **WHEN** a member who chose "Build muscle" opens the Workout tab for the first time
- **THEN** the top card reads "We make your workout plan", "Goal: Build muscle. 2 quick questions." and has the button "Make my plan"
- **AND** the card under it reads "Or pick the body parts to train" with the 6 pictures, "Empty workout" and "Next"

#### Scenario: a member with a routine sees no card
- **WHEN** a member has 1 routine or more
- **THEN** the plan card is not there and the tab looks exactly as before

#### Scenario: a member with a plan or a gym plan sees no card
- **WHEN** a member follows a plan, or has a plan from the gym
- **THEN** the plan card is not there, "Up next" is on top and the body parts are one slim row

#### Scenario: the card goes after 3 finished workouts
- **WHEN** a member with no routine finishes the third workout
- **THEN** the plan card is gone and the body-part card reads "Which body parts do you want to train?" again

#### Scenario: an open workout hides the card
- **WHEN** a workout is open
- **THEN** neither the plan card nor the body-part card shows, and "Resume workout" is on top as before

#### Scenario: no old card right after a plan is saved
- **WHEN** a plan was just saved and the Workout tab comes into view, at once or after workout 1
- **THEN** neither the plan card nor the big body-part card shows while the tab reads the new plan; then "Up next" and the slim row show

#### Scenario: the card comes back when the plan is deleted
- **WHEN** a member with fewer than 3 finished workouts deletes the plan
- **THEN** the plan card shows again

#### Scenario: a failed read never leaves an empty page
- **WHEN** the count of finished workouts cannot be read
- **THEN** the plan card is not drawn and the full body-part card shows with its old heading

### Requirement: Only the questions that nobody asked
"Make my plan" SHALL ask days a week, then the place. It SHALL ask goal and experience first only when the app picked both
for the member and the Profile still holds both picks, or when the Profile cannot be read.

#### Scenario: 2 questions for a member who answered the first screens
- **WHEN** a member who answered goal and experience taps "Make my plan"
- **THEN** "How many days a week?" shows with "1 of 2", and after a tap "Where do you train?" shows with "2 of 2"

#### Scenario: 4 questions for a member whose gym knew them
- **WHEN** a member went straight into the gym and never chose a goal
- **THEN** the card reads "4 quick questions." with no goal
- **AND** the page asks "What is your goal?" ("1 of 4"), "How much experience do you have?" ("2 of 4"), then days and place

#### Scenario: the member changed the goal in Profile
- **WHEN** a member who went straight into the gym has changed the goal or the experience in Profile
- **THEN** the card names that goal and only 2 questions come

#### Scenario: a returning member with a saved profile
- **WHEN** a member's saved profile comes back at sign-in, also when the gym knows the number
- **THEN** the profile counts as answered: with no routine on the phone the card asks 2 questions, and "We set you up as ..." does not show

#### Scenario: the hint for a beginner
- **WHEN** the experience is "New to lifting" and the days question shows
- **THEN** the row for 3 days has the label "Good for a start"; for any other experience no row has it

#### Scenario: no row looks chosen before a tap
- **WHEN** a question shows for the first time
- **THEN** no row has the accent border

#### Scenario: Basic sees the days that fit
- **WHEN** a member on Basic with no routine of their own opens the days question
- **THEN** the rows are 2, 3 and 4 days; with MettleUp Plus, the free month, a gym or an iPhone they are 2 to 6

### Requirement: Back goes one question back and nothing is saved early
The Back button on the page and the phone's back key SHALL go one question back. On the first question they leave the page.
Nothing SHALL be saved before "Start workout 1" or "Save, start later". On iPhone the swipe from the edge is off here.

#### Scenario: back from the second question
- **WHEN** the member taps Back on "Where do you train?"
- **THEN** "How many days a week?" shows again and the chosen row has the accent border

#### Scenario: back from the finished plan
- **WHEN** the member taps Back on "Your plan is ready"
- **THEN** the place question shows again

#### Scenario: leaving or closing the app mid-way saves nothing
- **WHEN** the member leaves on the first question, or the app is closed on any question or on the finished plan
- **THEN** there is no routine, the Profile is unchanged, and the plan card is on the Workout tab

### Requirement: The finished plan
After the place answer the page SHALL show "Your plan is ready", the answers in one line, the first workout open with all
its exercises (picture, name, sets and reps) and the others closed. The present plan maker SHALL make the plan, with its 60
minutes and its best split for the days. With no equipment and 5 or 6 days it SHALL make 3 full-body workouts that repeat,
because a pull day at home would have only 2 or 3 exercises. Every workout SHALL have at least 4 exercises.

#### Scenario: 3 days in a gym
- **WHEN** the answers are Build muscle, 3 days and "Gym"
- **THEN** the line reads "Build muscle · 3 days a week · Gym", "Workout 1: Full Body A" is open and "Workout 2: Full Body B" and "Workout 3: Full Body C" are closed; a tap opens a closed one

#### Scenario: home with no equipment
- **WHEN** the place is "Home, no equipment"
- **THEN** no exercise needs a weight, a bar or a machine (a chair helps for one of them), and the plan maker's note about the back is shown under the workouts

#### Scenario: 6 days at home with no equipment
- **WHEN** the answers are 6 days and "Home, no equipment"
- **THEN** the line reads "6 days a week" and there are 3 workouts: Full Body A, B and C

### Requirement: Start workout 1 and Save, start later
Both buttons SHALL save the plan as "Save and follow" of the present plan maker does: one folder, its routines, followed,
with the present default for easy weeks. An asked goal and experience SHALL go into the Profile first. "Start workout 1"
then opens workout 1; "Save, start later" opens the Workout tab.

#### Scenario: start workout 1
- **WHEN** the member taps "Start workout 1"
- **THEN** workout 1 opens with the plan's exercises, and the plan is saved and followed

#### Scenario: the weekly goal
- **WHEN** a plan of 4 days is saved
- **THEN** the Workout tab counts to 4 workouts a week; a weekly goal that the member set before wins, as now

#### Scenario: save and start later
- **WHEN** the member taps "Save, start later"
- **THEN** the Workout tab opens with "Up next: " and the first workout's name on top, the body parts as one slim row, and no plan card

#### Scenario: the asked goal lands in the Profile
- **WHEN** a member who got 4 questions chose "Get stronger" and "Intermediate" and taps either button
- **THEN** Profile shows "Get stronger" and "Intermediate", and the line "We set you up as ..." does not show again

#### Scenario: a tap or Back during a slow save
- **WHEN** the member taps a button again, "Change my answers" or Back while the plan is being saved
- **THEN** nothing happens, the first tapped button shows that it works, and one plan is saved

#### Scenario: the limit is still checked at the save
- **WHEN** a member on Basic asks for more routines than fit, from "Change my answers" with 5 or 6 days
- **THEN** the present message shows with "See your plan" and "Not now", nothing is saved, and "Not now" leaves the member on the plan

#### Scenario: saving fails
- **WHEN** the plan cannot be saved
- **THEN** "Could not save the plan. Please try again." shows, the page stays, and a new tap tries again

#### Scenario: the plan is saved but the workout does not open
- **WHEN** the plan is saved and workout 1 cannot be started
- **THEN** the message "Couldn’t start the workout" shows and the Workout tab opens with workout 1 as "Up next"; no second plan is made

### Requirement: Change my answers opens the full plan maker
"Change my answers" SHALL replace the page with "Build a plan" on its first step with the same answers chosen. "Save and
follow" and "Save" there work as today. An asked goal and experience go into the Profile when the member saves there.

#### Scenario: the answers are filled in
- **WHEN** a member with 5 days and "Gym" taps "Change my answers"
- **THEN** "Build a plan" opens on "Step 1 of 5" with the goal chosen, 5 days is chosen on step 2 and "Full gym" on step 3
- **AND** closing it opens the Workout tab with the plan card, and nothing is saved

#### Scenario: a new place or new days after "Change my answers"
- **WHEN** a member with 6 days and "Home, no equipment" taps "Change my answers", picks "Full gym" and makes the plan
- **THEN** the plan has 6 workouts, not 3; a split that the member chose there stays

#### Scenario: still works: Build a plan from Find a plan
- **WHEN** a member opens "Find a plan" and then "Build a plan"
- **THEN** it starts with the Profile's goal and experience, 3 days and "Full gym", as before

### Requirement: The neighbours stay the same
The change SHALL leave every connected journey as it was.

#### Scenario: still works: pick body parts and start
- **WHEN** a new member ticks "Chest" under the plan card and taps "Next"
- **THEN** "Pick exercises" opens with the chest exercises

#### Scenario: still works: start an empty workout
- **WHEN** a new member taps "Empty workout" under the plan card
- **THEN** the empty workout opens

#### Scenario: still works: the next workout after workout 1
- **WHEN** the member finishes workout 1 of the plan
- **THEN** the Workout tab names workout 2 of the plan as the next one

#### Scenario: still works: save a workout as a routine at Finish
- **WHEN** a new member finishes a body-part workout and taps "Save as routine and finish"
- **THEN** the routine is saved and the plan card is gone

#### Scenario: still works: a gym plan arrives
- **WHEN** a plan from the gym reaches a member who sees the plan card
- **THEN** the card goes and the gym's plan shows as today

#### Scenario: still works: the line about what the app picked
- **WHEN** a member went straight into the gym and has not used "Make my plan"
- **THEN** the line "We set you up as "New to lifting" and "Build muscle". You can change both in Profile." shows once, as today

#### Scenario: still works: Suggested weights, the chat coach and Profile
- **WHEN** a member who already chose goal and experience makes a plan with 2 questions
- **THEN** goal and experience in the Profile are unchanged, so the suggested weights, the chat coach and Profile answer as before

#### Scenario: still works: a returning member with a saved profile
- **WHEN** a member whose number the gym knows signs in and the saved profile comes back
- **THEN** the member goes straight into the gym with the saved goal and experience, as before

#### Scenario: still works: demo data
- **WHEN** the demo is loaded
- **THEN** no plan card shows

#### Scenario: still works: Android and iPhone
- **WHEN** the same steps are done on an iPhone
- **THEN** the card, the questions, the plan and both buttons are the same

#### Scenario: The next member after an erase starts with nothing ticked
- **WHEN** a member ticks "Chest", then taps "Erase all data", and the next member finishes the first screens on the same phone
- **THEN** no body part is ticked under the plan card, and "Next" stays grey until this member ticks one
