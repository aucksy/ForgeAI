# Spec: gym-reminders

## ADDED Requirements

### Requirement: A closed day moves the reminder

The app SHALL never set "We haven't seen you" or the "almost there" reminder of a workout offer for a morning on which the gym is closed.

#### Scenario: The gym is closed on Sunday
- **WHEN** the reminder is due on a Sunday and the gym marked Sunday as closed
- **THEN** it comes on Monday at 9:30 am

#### Scenario: A special day is closed
- **WHEN** the gym marked the due day as a closed special day
- **THEN** the reminder comes on the next open morning

#### Scenario: No opening hours
- **WHEN** the gym gave no opening hours
- **THEN** the reminder comes on its day, as before

#### Scenario: Closed for a week
- **WHEN** the gym is closed on 7 days in a row
- **THEN** no such reminder comes in these days, and it is planned again at the next read of the gym

#### Scenario: The plan or the offer ends first
- **WHEN** the next open morning is after the last day of the plan or of the workout offer
- **THEN** the reminder does not come

#### Scenario: The hours arrive together with the reminders
- **WHEN** a new phone opens the Gym tab for the first time and the gym is closed on Sunday
- **THEN** no such reminder is set for that Sunday

#### Scenario: Other reminders on a closed day
- **WHEN** the gym is closed and the plan ends on that day
- **THEN** "Your plan ends today" comes, as before

### Requirement: An approved pause is respected

The app SHALL never set "We haven't seen you" or the "almost there" reminder for a morning in an approved pause, and it SHALL count again from the last day of the pause.

#### Scenario: In the pause
- **WHEN** the gym said yes to a pause and it runs
- **THEN** neither of the two reminders comes

#### Scenario: After "Got it"
- **WHEN** the member tapped "Got it" on the approved pause
- **THEN** the pause still counts until its last day

#### Scenario: One pause runs, another is booked
- **WHEN** a pause runs in January and another is approved for March
- **THEN** neither of the two reminders comes in both pauses

#### Scenario: A reminder that was due before the pause
- **WHEN** the reminder was due before the pause and did not come
- **THEN** it does not come on the first morning after the pause; the count starts on the last day of the pause

#### Scenario: The gym takes the pause back
- **WHEN** the server says that there is no pause any more
- **THEN** the count is again from the last visit

#### Scenario: The read fails
- **WHEN** the phone cannot read the pause
- **THEN** the kept pause still counts

#### Scenario: After the pause
- **WHEN** the pause is over and the member does not come for the number of days that the gym chose
- **THEN** the reminder comes with that number of days

#### Scenario: A pause that waits or was refused
- **WHEN** the gym did not answer the request, or said no
- **THEN** the reminder comes as before

### Requirement: A new plan starts the count again

The app SHALL count the days from the first day of the current plan when the plan came after a gap and began later than the last visit.

#### Scenario: Back after a long break
- **WHEN** the last visit was 150 days ago and a new plan began yesterday
- **THEN** no "We haven't seen you" comes today

#### Scenario: Renewed with no gap
- **WHEN** a member who does not come renews a monthly plan with no gap
- **THEN** the count stays on the last visit and no second reminder comes for the same absence

#### Scenario: Never visited
- **WHEN** the gym has no visit of the member
- **THEN** no "We haven't seen you" comes, as before

#### Scenario: Nothing comes two times
- **WHEN** a member already got the reminder for this absence before the update
- **THEN** it does not come again after the update

### Requirement: The neighbours stay

The app SHALL keep every other rule of the reminders from the gym.

#### Scenario: still works: gymReminders
- **WHEN** nothing changed since the phone set its reminders
- **THEN** the phone does not set them again

#### Scenario: still works: plan ends, fee due, birthday, welcome and offer reward
- **WHEN** one of them is due on a closed day or in a pause
- **THEN** it comes on its day, as before

#### Scenario: still works: GymSettings, MembershipCard and PlanEndsCard
- **WHEN** the member switches the reminders off or on, or opens the plan card
- **THEN** the reminders go or come, and the card shows the plan, as before

#### Scenario: still works: erase, leave the gym and background read
- **WHEN** the member erases the phone or leaves the gym
- **THEN** no reminder and no kept pause stays, and the background read asks no gym

#### Scenario: still works: GymHoursScreen, ShopScreen and PlanRequestPanel
- **WHEN** the member opens the Gym tab, the hours page or the pause card
- **THEN** each shows the same as before, and two asks at the same time give one call
