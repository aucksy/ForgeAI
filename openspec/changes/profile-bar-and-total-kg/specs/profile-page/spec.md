# Profile page

## ADDED Requirements

### Requirement: Order of the Profile tab (today)
The Profile tab SHALL show, from the top: name and numbers, the chart, the line about the next workout, "Your progress", Calendar, Badges, and the workouts by month.

#### Scenario: still works: Chart and next-workout line
- WHEN a member with workouts opens Profile
- THEN the chart and the line about the next workout stand above "Your progress", as before

#### Scenario: still works: Calendar row, Badges row
- WHEN the bar is closed, and WHEN it is open
- THEN Calendar and Badges stand under it and open their pages with one tap

### Requirement: The progress pages stand in one bar
The app SHALL show Charts, Exercises, Records, Body and the reports in one bar with the name "Your progress", and SHALL show them only when the bar is open.

#### Scenario: Profile after a start of the app
- WHEN a member starts the app and opens Profile
- THEN the bar says "Your progress" and "Charts, exercises, records, body and reports", and no row shows under it

#### Scenario: open and close
- WHEN the member taps the bar
- THEN the rows show at once under it, and the arrow, which pointed down, points up
- AND a second tap hides them again

#### Scenario: back from a page
- WHEN the member opened the bar, opened Charts and goes back
- THEN the bar is still open, and the page stands where it was

#### Scenario: another tab and back
- WHEN the member opened the bar, goes to Workout and comes back to Profile
- THEN the bar is still open

#### Scenario: app closed and started again
- WHEN the member opened the bar, closes the app fully and starts it again
- THEN the bar is closed

#### Scenario: new member with no workout
- WHEN a member without a workout opens the bar
- THEN Charts, Exercises, Records and Body show, and the line "Your monthly report and year in review show here after your first workout."

#### Scenario: reports come later than the page
- WHEN the member opens the bar before the reports are read
- THEN the four rows show at once, and the report rows come at the end of the list

#### Scenario: no internet
- WHEN the phone is offline
- THEN the bar and its rows work, because all of it is on the phone

#### Scenario: screen reader
- WHEN a screen reader stands on the bar
- THEN it says "Your progress. Charts, exercises, records, body and reports", that it is a button, and if it is open or closed

States that do not apply: signed out, verified, gym plan, request pending, second phone. The bar needs no account and no gym, and its state is not saved.

### Requirement: The pages in the bar work as before
Each row SHALL open the same page as before, and Back SHALL return to Profile.

#### Scenario: still works: Charts page
- WHEN the member opens the bar and taps Charts
- THEN the page Charts opens with "Last 7 days"

#### Scenario: still works: Exercises page, Records page, Body page
- WHEN the member taps Exercises, Records or Body in the open bar
- THEN that page opens

#### Scenario: still works: Monthly report
- WHEN the member taps a report in the open bar
- THEN that report opens, and it can be shared as a picture

#### Scenario: still works: Back button
- WHEN the member goes back from one of these pages
- THEN Profile shows, also when the page was opened from a link

#### Scenario: still works: Help page
- WHEN a member reads the help about records, exercises or body weight on the old or the new app
- THEN the steps lead to the page
