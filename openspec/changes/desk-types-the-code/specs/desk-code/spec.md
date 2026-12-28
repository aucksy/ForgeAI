# Desk code: join a gym while WhatsApp is down

## ADDED Requirements

### Requirement: A new member verifies the number with one WhatsApp message (today)
The app SHALL start a try with the typed number, show the message with a 6-digit code, and join the gym only after the number is verified.

#### Scenario: still works: a member verifies with WhatsApp
- WHEN WhatsApp works and she sends the ready message
- THEN the app goes on within 5 seconds and she is in her gym, and no card shows on Today

#### Scenario: still works: verify later
- WHEN she taps "Verify later" on the waiting screen, whether the door is open or closed
- THEN the app opens, she can train, she has joined no gym, and the Gym tab offers the gym again

#### Scenario: still works: a message from another number, a changed message, five wrong messages
- WHEN one of these comes from WhatsApp
- THEN the answer in WhatsApp and on the screen is the same as before this change

### Requirement: The door is closed until WhatsApp is really down
The server SHALL take a code from the desk only while `DESK_CODE` is `on`, or is `auto` and our own watch says that WhatsApp is down, and for 30 minutes after that.

#### Scenario: as built
- WHEN `DESK_CODE` is `off`
- THEN no card shows, the route answers OFF, and the app gets no word about the desk; when WhatsApp is really down, the app still hears that it is down

#### Scenario: WhatsApp stops
- WHEN `DESK_CODE` is `auto` and one of these is true: Meta says that our number is not connected; 5 people on at least 3 networks waited 10 minutes and no message came; Meta refuses our key and 1 person waited 10 minutes
- THEN the card shows when the desk next opens the panel, opens Today more than 5 minutes after the last answer, or taps "Refresh"; on a panel that nobody touches it shows within 75 minutes

#### Scenario: a desk's yes is not a WhatsApp message
- WHEN WhatsApp is silent and the desk confirms a member
- THEN the watch still says silent, the door stays open, and the owner of MettleUp gets no "works again" message

#### Scenario: our own setting is missing
- WHEN the watch says `setup`
- THEN the door stays closed, because no phone can get a code

#### Scenario: WhatsApp is back
- WHEN the watch says that all is well again
- THEN the card stays 30 minutes and then goes when the desk next opens Today; a code sent after that gets the answer "WhatsApp works again"

#### Scenario: a short fault of our own database
- WHEN the watch says `database` or cannot be read
- THEN the door does not change

### Requirement: The desk confirms a member who stands there
The panel SHALL let an owner or front desk with a live sign-in confirm a number with the code from that member's own phone.

#### Scenario: new member, on the list
- WHEN the desk types her number and her live code, and her app is signed in or not
- THEN the card says "{name} is verified", and within 5 seconds her app is in the gym, linked to her record

#### Scenario: not on the list
- WHEN the number is on no live record of this gym
- THEN the card says so and offers "Add member" with the number filled in, and after that the same code still works while it lives

#### Scenario: wrong or ended code, or another number
- WHEN number and code do not belong together
- THEN the card asks to look at both again, nothing is confirmed, the boxes keep what was typed, and the member's live code still works

#### Scenario: two people on one number
- WHEN a mother and her son have the same number on the list
- THEN the card shows both names and asks the desk to tap the person who is there, and the app opens the plan of the person that the desk tapped

#### Scenario: a plan that ended more than 12 months ago
- WHEN only such a person has this number
- THEN the card says so and offers "Open member"; it never says that she is verified

#### Scenario: a code from another page of the app
- WHEN she started on the phone sign-in, on "Back up with your number" or on Find my gym
- THEN with the next app version the card says that the code is from another page; with an old app the page of the app shows its own error with "Try again", and nothing is linked

#### Scenario: too many tries
- WHEN a gym typed 10 wrong codes in one hour
- THEN the card says "Too many wrong codes" with the next step, and the right code of another gym still works there

#### Scenario: too many members in a short time
- WHEN a gym confirmed 40 members in one day, or one number was confirmed 3 times in one hour
- THEN the card says "We cannot verify more members at the desk right now" with the next step, and nothing is confirmed

#### Scenario: nobody signed in
- WHEN the route gets a number and a code with no live session of a gym
- THEN it says "sign in" and never looks at the code

#### Scenario: the number is in use in the app already
- WHEN this number is in use in the app already
- THEN nothing is confirmed, and the card says that only WhatsApp can verify it and that the member can train now with "Verify later"

#### Scenario: a staff person who is a trainer too
- WHEN a staff person with the "Trainer" tick opens Today
- THEN the card shows as for all other staff: the panel has two roles, owner and staff, and the tick takes nothing away

#### Scenario: paused gym
- WHEN MettleUp paused the gym
- THEN the server refuses and the card says "MettleUp has paused this gym", and nothing is confirmed; the card does not show while something saved without internet waits for this reason

#### Scenario: slow network and double tap
- WHEN the button is tapped twice, or the answer is lost and the desk taps again within 2 minutes
- THEN the member is confirmed one time and the card says that she is verified

#### Scenario: no internet at the desk
- WHEN the panel is offline
- THEN the button waits for the internet as other server buttons do, and nothing is sent later by itself

#### Scenario: two desks
- WHEN two devices send the same code at the same moment
- THEN both say that she is verified and one confirmation is kept

### Requirement: The desk's confirmation counts for that gym only
The gym server SHALL take a number that a desk confirmed only for joining and linking at the gym of that desk.

#### Scenario: her app joins another gym with it
- WHEN the desk of gym A confirmed the number and the app is on the join page of gym B
- THEN gym B does not link her; the app says that the number is not verified there and offers WhatsApp or the desk again

#### Scenario: every other use
- WHEN that confirmation is sent to any other call that takes a verified number
- THEN the answer is the same as for a number that is not verified

#### Scenario: still works: every use of a number verified with WhatsApp
- WHEN a number was verified with WhatsApp
- THEN joining, linking, finding a gym, the request to the desk, the backup with a number, and a new PIN work as before

#### Scenario: the desk takes her off the list right after the yes
- WHEN the desk confirmed her and removes her record before her app goes on
- THEN her app says that she is not on the list yet, and this yes opens nothing else

#### Scenario: her backup
- WHEN she joined with the desk's yes and no sign-in
- THEN she is in her gym, and the page says "Your backup is not on yet" with the way of today to switch it on

#### Scenario: she had the app before on another phone
- WHEN an older app record of her stands in this gym
- THEN nothing of the old record comes over by itself; the owner sees "Possible duplicate" as today

### Requirement: The owner sees who confirmed a number
The panel SHALL show at the person who confirmed the number at the desk.

#### Scenario: Joined in the app
- WHEN Meera confirmed the number of Priya
- THEN Priya's row and her page say "Number verified at the desk by Meera", and the alert "joined in the app" comes as today

#### Scenario: she verifies with WhatsApp later
- WHEN Priya verifies the same number with WhatsApp at this gym
- THEN the line goes away

### Requirement: The waiting screen says that WhatsApp is down (next app version)
The app SHALL say in plain words that WhatsApp is down, and give the way that is open.

#### Scenario: our number is not connected, door open
- WHEN she taps "Join and verify with WhatsApp"
- THEN WhatsApp does not open; the screen says "WhatsApp is not working right now" and "Show this code to the front desk", with the code in big figures

#### Scenario: WhatsApp is silent, door open
- WHEN she taps "Join and verify with WhatsApp"
- THEN WhatsApp opens as today, and under the code stands "No answer from WhatsApp? Show this code to the front desk."

#### Scenario: WhatsApp stops while she waits
- WHEN the status answer says `down`
- THEN the same screen shows within 10 seconds, with the same code

#### Scenario: WhatsApp comes back while she waits
- WHEN the status answer says it no more
- THEN the screen of today comes back, with the same code

#### Scenario: door closed
- WHEN WhatsApp is down and `DESK_CODE` is `off`
- THEN the screen says "Please try again later" and offers "Verify later"; it never names the front desk

#### Scenario: the code ended
- WHEN 10 minutes went by
- THEN "Start again" gives a new code on the same screen

#### Scenario: the app was closed, or the phone was locked, while she talks to the desk
- WHEN she opens the app again before the code ends
- THEN the same waiting screen and code are there, and when the desk confirmed meanwhile the app goes on

#### Scenario: a member who verifies on another page (Find my gym, number on the profile)
- WHEN WhatsApp is down
- THEN the first line is the same; "Show this code to the front desk" shows only where a gym is known

#### Scenario: old app
- WHEN the phone has app 0.86.0, 0.87.0 or 0.88.0
- THEN it keeps its own words, shows the code, and goes on when the desk confirmed it

#### Scenario: offline
- WHEN her phone has no internet
- THEN the line about the internet shows, not the line about WhatsApp

### States that do not apply
Plan ended and no plan: joining has no plan rule. Request pending: the request needs a verified number first. Second phone: a try belongs to one phone. Watches: they never join.
