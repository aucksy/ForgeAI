# plus-for-life

## ADDED Requirements

### Requirement: Who has MettleUp Plus (today)
The app SHALL work out Plus on the phone in this order: staff, gym plan, bought, free month, Basic. A phone keeps the free month's first day, and the
server shares it between accounts of the same phone number.

#### Scenario: a new member with no gym (today)
- **WHEN** a member with no gym opens the app on day 10 of the free month
- **THEN** every feature is open and Settings says "MettleUp Plus, free month: 21 days left"

### Requirement: Four finished workouts give Plus for life
The server SHALL give MettleUp Plus for life to a signed-in member when 4 of the member's own finished workouts count, the offer is on and a place is left.

#### Scenario: the 4th workout with a place left
- **GIVEN** the offer is on, 63 places are left and the member has 3 workouts that count
- **WHEN** the member finishes the 4th workout with internet
- **THEN** the server keeps the gift for the account, 62 places are left, and the phone knows it within 2 seconds on a normal network

#### Scenario: a member with no gym and a member with a gym
- **WHEN** a member with no gym and a member with a gym plan each finish the 4th workout
- **THEN** the member with no gym gets the gift; the gym member hears nothing of it until the gym plan ends (changed 30 Dec 2026, plus-gift-two-pools D15)

#### Scenario: workouts from before this version
- **GIVEN** a member finished 6 workouts in the app before this version and is signed in
- **WHEN** the member starts the new version with internet while places are left
- **THEN** the member gets the gift at that start

#### Scenario: a workout with sets logged on the watch
- **WHEN** the member logs the sets of the 4th workout on the watch and taps "Finish" on the phone
- **THEN** it counts like any other live workout

#### Scenario: a new phone
- **GIVEN** a member with 4 counted workouts signs in on a new phone while places are left
- **WHEN** the workouts are brought back from the account
- **THEN** the app asks again at once and the member gets the gift

#### Scenario: signed out or no account
- **WHEN** a member with no account finishes 4 workouts
- **THEN** the app says nothing about the offer and sends nothing
- **AND WHEN** the member signs in later while places are left
- **THEN** on Android those workouts count and the member gets the gift at the sign-in; on iPhone only workouts from the account's first day count

### Requirement: Only the member's own finished workouts count
The app SHALL count a workout only when it was done live in the app, sets logged on the watch included, finished with at least one done set, on or after the member's first day.

#### Scenario: imported workouts do not count
- **GIVEN** a member imported 200 workouts from another app and finished 1 workout here
- **WHEN** the app asks the server
- **THEN** 1 workout counts and there is no gift, also when an imported workout has the name of one of the member's routines

#### Scenario: typed-in past workouts do not count
- **WHEN** a member adds 4 workouts with "Log a past workout", or changes the start time of a workout by hand
- **THEN** those workouts do not count

#### Scenario: one bad workout does not block the gift
- **WHEN** one of a member's 5 counted workouts has the same start as another one
- **THEN** the other 4 count and the member gets the gift

#### Scenario: demo and thrown-away workouts do not count
- **WHEN** a member has demo workouts, or throws a workout away
- **THEN** they do not count

#### Scenario: repeating an imported workout counts
- **WHEN** a member repeats an imported workout and finishes it in the app
- **THEN** it counts

#### Scenario: two workouts on one day count as two
- **WHEN** a member finishes 2 workouts on the same day
- **THEN** both count

#### Scenario: an account younger than its workouts
- **WHEN** a new account sends 4 workouts that started before the account's first day and before its free month
- **THEN** the server gives no gift and takes no place

### Requirement: Never more than the number of places
The server SHALL give each place once, also when many phones ask at the same moment.

#### Scenario: two phones ask for the last place at the same moment
- **GIVEN** 1 place is left
- **WHEN** two members ask at the same moment
- **THEN** one gets the gift, the other gets "full", and 200 places are taken

#### Scenario: the same member asks from two phones
- **WHEN** one account asks from two phones at the same moment
- **THEN** one place is taken and both phones get the same gift

#### Scenario: place 201
- **GIVEN** all places are taken
- **WHEN** a member finishes the 4th workout
- **THEN** there is no gift and no celebration, and the free month goes on
- **AND** a member who saw the promise line reads "All 200 places for MettleUp Plus for life are taken." on that finish page; a member who never saw it reads nothing

#### Scenario: a deleted account does not free a place
- **WHEN** a member with the gift deletes the account
- **THEN** the number of taken places stays the same

#### Scenario: the offer is off
- **WHEN** the offer is off and a member finishes the 4th workout
- **THEN** no place is taken and nothing shows
- **AND WHEN** the offer is started later
- **THEN** the member gets the gift at the next ask

#### Scenario: test accounts and test builds
- **WHEN** an account with one of the owner's test numbers finishes 4 workouts
- **THEN** it gets the gift and no place is taken
- **AND** a test build of the app never asks the live server

### Requirement: One gift for each person
The server SHALL give one gift for each account and each verified phone number.

#### Scenario: a new account with the same number
- **GIVEN** a member with the gift makes a second account with the same phone number
- **WHEN** the second account opens the app
- **THEN** it has Plus for life, no new place is taken, and the celebration does not show again

#### Scenario: a changed or recycled number
- **WHEN** a gift member changes the phone number in the app and another person gets the old number
- **THEN** the member keeps the gift and the other person does not get it
- **AND** when the member never changed the number in the app, the next owner of that number also gets the gift, and no place is taken (accepted, 29 Dec 2026)

#### Scenario: another account with another number
- **WHEN** an account with another number asks with 1 workout
- **THEN** it gets no gift

### Requirement: The gift stays for life
The app SHALL keep every Plus feature open for a gift member until the member deletes the account.

#### Scenario: a new phone or a new install
- **WHEN** a gift member installs the app again or signs in on another phone
- **THEN** Plus is open again within 10 seconds after the sign-in

#### Scenario: the member leaves the gym or the plan ends
- **WHEN** a gift member leaves the gym, or the gym plan and its 7 extra days end
- **THEN** Plus stays open and Settings says "MettleUp Plus, free for life"

#### Scenario: a deleted workout
- **WHEN** a gift member deletes one of the 4 workouts, or taps "Start fresh"
- **THEN** the gift stays

#### Scenario: a long time with no internet
- **WHEN** a gift member uses the app for 200 days with no internet
- **THEN** Plus stays open

#### Scenario: sign-out and another account
- **WHEN** a gift member signs out, or another person signs in on the phone
- **THEN** the gift does not count for the other person, and it is back at the member's next sign-in

#### Scenario: the member deletes the account
- **WHEN** a gift member opens "Delete my account"
- **THEN** the question also says "You also lose MettleUp Plus for life."
- **AND WHEN** the member confirms
- **THEN** the gift row is gone from the server, also when the sign-in is kept for a gym or staff role, and also for the under-18 delete

#### Scenario: delete and sign in again
- **GIVEN** a gift member deleted the account and the workouts are still on the phone
- **WHEN** the member signs in again
- **THEN** the old workouts do not count, there is no gift and no place is taken

#### Scenario: a late answer after a sign-out
- **WHEN** the answer comes after the member signed out or another person signed in
- **THEN** the phone throws the answer away

### Requirement: A quiet line shows the way
The app SHALL show one line on the finish page after a counted workout number 1, 2 or 3, and only while the server says that the offer is open. A member who saw this line SHALL be told one time when all places are taken.

#### Scenario: after the first workout
- **GIVEN** the server said "open" on this phone less than 24 hours ago
- **WHEN** the member finishes the first workout that counts
- **THEN** the finish page says "3 more workouts and MettleUp Plus is yours, free for life. 200 places."

#### Scenario: after the third workout
- **WHEN** the member finishes the third workout that counts, with the same answer
- **THEN** the line says "1 more workout and MettleUp Plus is yours, free for life. 200 places."

#### Scenario: no fresh answer
- **WHEN** the previous answer is 24 hours old or older, is "full" or "off", is for another account, or fewer than 10 places are left
- **THEN** the promise line does not show

#### Scenario: all places are taken and the member saw the promise
- **GIVEN** the member saw the promise line on this phone
- **WHEN** the member finishes the next workout that counts and the server says "full", also when the answer comes after the page was drawn
- **THEN** the finish page says "All 200 places for MettleUp Plus for life are taken."
- **AND WHEN** the member finishes one more workout
- **THEN** no line shows

#### Scenario: all places are taken and the member never saw the promise
- **WHEN** the server says "full" to a member who never saw the line, to another account on the phone, or on iPhone; or the offer is off, or 9 places are left
- **THEN** no line shows

### Requirement: A celebration, once
The app SHALL show the full page "MettleUp Plus is yours." once for each gift, after the finish page and never over it. The page SHALL start with a closed gift, "You have a gift" and the button "Open your gift"; the opened gift is the celebration.

#### Scenario: Done on the finish page after the 4th workout
- **GIVEN** the gift is on the phone
- **WHEN** the member taps "Done" on the finish page
- **THEN** the closed gift shows
- **AND WHEN** the member taps "Open your gift"
- **THEN** the page shows "MettleUp Plus is yours.", "Free for life." and "You finished 4 workouts.", and its "Done" opens the Workout tab

#### Scenario: a second quick tap on "Open your gift"
- **WHEN** the member taps the same place again before "Done" can be read (the first 1.9 seconds)
- **THEN** nothing happens, and the page stays open

#### Scenario: the member leaves the closed gift
- **WHEN** the member uses the back key of the phone while the gift is still closed
- **THEN** the page does not come again while the app runs, and it comes again at the next start of the app; Plus is open

#### Scenario: saving and sharing come first
- **WHEN** the finish page asks "Update routine?", saves a routine or shares a picture
- **THEN** the celebration waits until the member leaves the finish page

#### Scenario: no internet at the 4th finish
- **WHEN** the member finishes the 4th workout with no internet
- **THEN** the finish page works as always
- **AND WHEN** the app starts or comes to the front with internet and a place is left
- **THEN** the celebration shows over the tab, once

#### Scenario: the app is closed during the celebration
- **WHEN** the phone closes the app while the celebration is on the screen
- **THEN** it does not show again, and Plus is open

#### Scenario: a second phone
- **WHEN** a gift member who saw the page signs in on a second phone
- **THEN** the page does not show there

#### Scenario: a late answer meets another pop-up
- **WHEN** the gift arrives while a confirm box, the gym logo offer, the verify ask, the restore choice, the terms page, an app update or watch update pop-up or a workout is open, or the welcome screen shows
- **THEN** the celebration waits until it is closed

#### Scenario: a member with gym Plus
- **WHEN** a member with a gift that is on the phone already joins a gym before the page was shown
- **THEN** the page also says "It stays yours when your gym plan ends."

#### Scenario: less motion
- **WHEN** the phone asks for less motion
- **THEN** the page shows its end picture with no movement

#### Scenario: large display
- **WHEN** the page opens at 360 x 800 dp with text 1.0, and on a large display with text 1.3
- **THEN** no word is cut and "Done" is on the screen without a scroll

### Requirement: The gift is said everywhere the plan is said
The app SHALL say "free for life" for a gift member on every plan surface and show no price and no count-down.

#### Scenario: Plan page and Settings
- **WHEN** a gift member with no gym plan opens Settings and then "Plan"
- **THEN** the row says "MettleUp Plus, free for life", the page says "MettleUp Plus is yours, free for life. Every feature is open.", Plus is marked "Active", and no price, no count-down and no "Connect your gym membership" card shows

#### Scenario: the pill and the watch
- **WHEN** a member on Basic gets the gift
- **THEN** the PLUS pill shows on the Workout tab and the watch opens at once

#### Scenario: joining a gym with the gift
- **WHEN** a gift member joins a gym
- **THEN** the join pages do not say that joining unlocks MettleUp Plus, and the Plan page shows no card "Link your membership"

### Requirement: iPhone keeps the place quietly
On iPhone the server SHALL count and keep the gift in the same way, and the app SHALL show no word about it while Plus is not on iPhone.

#### Scenario: the 4th workout on iPhone
- **WHEN** a member finishes the 4th workout on iPhone
- **THEN** a place is taken, no lines and no page show, and every feature is open as today

#### Scenario: the same member on Android, or when Plus starts on iPhone
- **WHEN** that member signs in on Android, or Plus starts on iPhone
- **THEN** the celebration shows once

### Requirement: The member card is orange with dark words
The member card (on the gift page and on Your plan) SHALL be orange. Its logo, its small PLUS label and all its words SHALL have one dark ink with a contrast of 4.5 or more at every place of the card.

#### Scenario: the card in the dark and the light app
- **WHEN** a member opens the gift page or Your plan, in the dark or the light app
- **THEN** the card is the same orange, with a small PLUS label at the top right and no big PLUS, and each word is easy to read

#### Scenario: a long name
- **WHEN** the name of the member is long
- **THEN** the name stays inside the card, and it does not touch the PLUS label or the line "One of our first members"

### Requirement: The member card says no number of members
The member card (on the gift page and on Your plan) SHALL show the logo, the PLUS label, the member's name, "One of our first members" and the day of the gift as "Since 30 Dec 2026" (a day alone reads as the day it ends). It SHALL NOT say "the first 200 members" (plus-gift-two-pools: a place can come back). It SHALL NOT say "Free for life": the headline and the line under the card say it.

#### Scenario: the card of a member who got a place that came back
- **WHEN** a member opens the gift or Your plan
- **THEN** the card says "One of our first members" with the day of the gift, and a screen reader says the same words

#### Scenario: a long name
- **WHEN** the name does not fit on one line of the card
- **THEN** it goes on to a second line (a very long one to a third) in letters of the same size, and no letter is cut

#### Scenario: no name in the profile
- **WHEN** the profile has no name
- **THEN** "One of our first members" stands in the place and the size of the name, with the day of the gift under it, and it stands on the card only once

#### Scenario: the card on Your plan
- **WHEN** a gift member opens Your plan at text 1.0 and at text 1.3
- **THEN** the card is as wide as the cards under it, its small words follow the text setting, and no word is cut

### Requirement: The gift page says each thing one time
The gift page SHALL show 4 tiles and a button "See N more", where N is the count of the lines of the Plus list that the tiles do not say. The price SHALL have the label "One-time price" and SHALL show only while Plus for life is really on sale on this phone.

#### Scenario: open the rest on Android
- **WHEN** a gift member taps "See 2 more"
- **THEN** only "The 1-rep max and plate calculators" and "As many exercises of your own as you like" open, right under the 4 tiles, and the button under them says "See less"

#### Scenario: Plus for life is not on sale
- **WHEN** the gift page opens while Plus for life cannot be bought on this phone
- **THEN** no price and no "One-time price" show

### Requirement: The papers say the same
The terms, the privacy notice and the help article SHALL say who gets the offer, what "for life" means, that it is one for each person and that it can stop before 200.

#### Scenario: a member reads the terms
- **WHEN** a member opens the terms, section 3a
- **THEN** they say: the first 200 members, 4 workouts finished live, no imported or typed-in workouts, one for each person, for as long as MettleUp Plus exists, the offer can stop earlier, and a given gift stays

### Requirement: Nothing else changes
The change SHALL leave every connected journey as it is.

#### Scenario: still works: every other plan
- **WHEN** a member has staff, gym, bought, free month or Basic and no gift
- **THEN** every plan word, lock and limit is the same as before: Settings, watch lock, charts, routines, own exercises, calculators and what the gym panel shows

#### Scenario: still works: the free month
- **WHEN** a member with no gift opens the app on day 1, 26 and 31
- **THEN** the free month counts as before, also after a new install

#### Scenario: still works: signing in and the gym unlock
- **WHEN** a member with no gift signs in, or a gym links the member
- **THEN** the free month and the gym plan open the same features at the same moment as before

#### Scenario: still works: the free-month pop-ups
- **WHEN** a member with fewer than 4 workouts reaches the last 5 days, or the first day after the free month
- **THEN** each pop-up shows once as before, at most 8 seconds after the start

#### Scenario: no free-month pop-up just before the gift
- **GIVEN** the free month has ended, the pop-up was not shown yet and the member has 4 counted workouts
- **WHEN** the member starts the app and places are left
- **THEN** the celebration shows and "Your free month has ended" does not

#### Scenario: still works: finishing a workout
- **WHEN** a member with no gift taps "Done", "View history" or the back arrow on the finish page
- **THEN** the same page opens as before

#### Scenario: still works: the gym logo offer
- **WHEN** a member gets the gift and joins a gym before the celebration is closed
- **THEN** the gym logo offer comes after the celebration is closed

#### Scenario: still works: verify after a join
- **WHEN** a gift member joins a gym that has not linked the member yet
- **THEN** "Verify your gym membership" shows as for every other member

#### Scenario: still works: the other pop-ups
- **WHEN** an app update, a watch update or the terms page is due
- **THEN** it shows as before, never under or over the celebration

#### Scenario: still works: bringing workouts back
- **WHEN** a member signs in on a new phone
- **THEN** the workouts come back as before

#### Scenario: still works: deleting the account
- **WHEN** a member with no gift deletes the account
- **THEN** the same words show and the same data goes

#### Scenario: still works: old app versions
- **WHEN** an older version asks the server for the plan day
- **THEN** the answer is the same as before

#### Scenario: still works: the watch lock
- **WHEN** a member on Basic with no gift opens the watch app
- **THEN** the watch says that it is part of Plus, as before

#### Scenario: still works: papers and copies agree
- **WHEN** the website copies of the terms and the privacy notice are checked
- **THEN** they are the same as the source files
