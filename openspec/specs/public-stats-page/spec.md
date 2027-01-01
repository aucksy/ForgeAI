# public-stats-page Specification

## Purpose

The one public page with the owner's training numbers, mettleup.fit/@aucksy: what it shows, whom it never shows, and what a visitor sees when something is wrong.

## Requirements

### Requirement: One public page shows the owner's training numbers
mettleup.fit/@aucksy MUST show the numbers of one fixed account, counted as the app counts public kilos.

#### Scenario: a visitor opens the page
- WHEN somebody opens mettleup.fit/@aucksy on a phone that is 360 wide
- THEN they see Aakash Pahuja, the total kilos, workouts, hours, the best streak of weeks, workouts each year, best lifts, 5 previous workouts and the button to the app
- AND nothing scrolls sideways

#### Scenario: the kilos agree with the app
- WHEN the page's total is read next to the account's sets, counted with the app's own rule
- THEN both are the same whole number

#### Scenario: the short address and other spellings
- WHEN somebody opens mettleup.fit/aucksy, /Aucksy, /@AUCKSY, /%40aucksy or /@aucksy/
- THEN they come to the same page

#### Scenario: a new workout
- WHEN a workout is saved in the cloud copy
- THEN the page has it at most 7 hours later

#### Scenario: another site reads the numbers
- WHEN the portfolio reads mettleup.fit/@aucksy.json
- THEN it gets the same kilos, workouts, hours and weeks as the page, and the date of the count

### Requirement: No other person can be seen
The page and the database function MUST NOT show or hint at any other account.

#### Scenario: another name
- WHEN somebody opens mettleup.fit/@ with any other name, number, email or account id
- THEN the answer is "We can't find this page" with status 404 and a way to the app
- AND the database is not asked

#### Scenario: a direct call of the database function
- WHEN somebody calls the function with the public app key
- THEN it takes no input and gives only the summary that the page shows

#### Scenario: a direct read of the row or of the helper
- WHEN somebody with the public app key, or a signed-in member, reads the page row or calls the helper function with an account id
- THEN it is refused

### Requirement: Private things never leave the database
The summary MUST NOT hold email, phone, gym, body weight, photos, notes, typed titles, typed exercise names, clock times or the account id.

#### Scenario: an account with all private things filled in
- WHEN the summary is made for an account that has a body weight, notes, typed titles, an own exercise and clock times
- THEN none of them is in the answer, and the answer has only the agreed fields

#### Scenario: pull-ups
- WHEN the account has pull-ups with body weight only
- THEN they add 0 kg

### Requirement: The page is honest when something is wrong
The page MUST show the newest good answer that is kept, or say that it did not open and offer "Try again". It MUST say "We can't find this page" only when it is switched off or the account has no workout.

#### Scenario: the database does not answer
- WHEN the database is silent and an older good answer is kept
- THEN the page shows that answer with its own date

#### Scenario: the database does not answer and nothing is kept
- WHEN the database is silent the first time
- THEN the page says that it did not open, with "Try again", status 503

#### Scenario: a slow database
- WHEN the database needs more than 3 seconds
- THEN the visitor gets the older answer, and for 60 seconds the next visitors do not wait

#### Scenario: two visitors at the first count
- WHEN a second visitor comes while the first count runs and no answer is kept
- THEN the second one sees "This page did not open" with "Try again", never "not here"

#### Scenario: one broken record
- WHEN one saved workout is broken, or has a word that the page does not know
- THEN the page leaves it out or counts it by the next rule, and shows everything else

#### Scenario: the first days of a year
- WHEN the newest workout is from the year before
- THEN no bar says "so far"

#### Scenario: the page is switched off
- WHEN the page row is not there
- THEN the address says "We can't find this page", status 404

#### Scenario: the account is deleted
- WHEN the account of the page is deleted, or its workouts are deleted and the login stays
- THEN the function says off, and no number of the account is kept in the table

### Requirement: Everything around it stays the same
Every other address, the database safety check, the backup, the clean-up and the cloud copy MUST work as before the page.

#### Scenario: still works: the member website
- WHEN somebody opens / or /gyms on mettleup.fit
- THEN / is the member website and /gyms goes to gyms.mettleup.fit, as today

#### Scenario: still works: the legal pages
- WHEN somebody opens /privacy, /terms, /refund, /delivery, /contact, /about, /data-agreement or /delete-account on mettleup.fit
- THEN the same page opens as today

#### Scenario: still works: the demo form
- WHEN a gym owner sends the free demo form (POST /api/lead)
- THEN it arrives as today

#### Scenario: still works: every other path to the panel
- WHEN somebody opens /start, /demo or any other path that does not start with /@ and is not /aucksy on mettleup.fit
- THEN it moves to the same path on app.mettleup.fit, as today

#### Scenario: still works: gyms., app., join. and the old address
- WHEN somebody opens a path on gyms., app., join. or the old address
- THEN nothing changed, also for a path that starts with /@

#### Scenario: still works: a gym link on mettleup.fit
- WHEN somebody opens mettleup.fit/j/CODE
- THEN it goes to the gym's join page as today

#### Scenario: still works: the database safety check
- WHEN the safety check of the whole database runs
- THEN it is green, with public_stats_page as the only new name that a visitor may call

#### Scenario: still works: the nightly backup and the clean-up
- WHEN the backup and the nightly clean-up run
- THEN both know the new table and work as before

#### Scenario: still works: the cloud copy
- WHEN the summary is made
- THEN no row of the cloud copy changes
