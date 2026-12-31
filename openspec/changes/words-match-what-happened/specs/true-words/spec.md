# true-words

States: a second phone and a new or returning member read the same lines. Signed out: only the lines of the welcome in part C differ, they show at or after a sign-in. App killed mid-step: no line is kept, each is made new.

## ADDED Requirements

### Requirement: How the app says that a call failed (today)
The app SHALL keep what the member typed when a send fails, and SHALL offer another try.

#### Scenario: still works: typed text stays on the Help page, in the floating help button and on Message your gym
- **WHEN** a message to the gym, a question or a help question could not be sent
- **THEN** the typed text is still in the box, and "Send" works again

### Requirement: The internet is named only when the phone has none
A line SHALL say "Check your internet" or "No internet" for a send or a search only when the phone did not reach a server. A read of a list SHALL use one line that is true in both cases.

#### Scenario: no internet, a message to the gym
- **WHEN** the phone has no internet and the member taps "Send message"
- **THEN** she reads "Could not send. Check your internet and try again."

#### Scenario: the gym server gives no answer in time
- **WHEN** the phone has internet and the gym server does not answer a message or a question
- **THEN** she reads "Your gym did not answer, so we could not confirm that this was sent. Try again in a few minutes."

#### Scenario: a message that ends in a way the app does not know
- **WHEN** the gym server refuses a new message or a question with a word that this app does not know, or has a fault
- **THEN** she reads "Something went wrong, so we could not confirm that this was sent. Try again in a few minutes, or ask at the front desk.", and never "Check your internet"

#### Scenario: a member that the gym removed writes to the gym
- **WHEN** the gym removed her and she sends a message, a question or a reply
- **THEN** she reads "This phone is no longer joined to the gym. Join again with its code." and her text stays in the box

#### Scenario: writing back with no answer
- **WHEN** the phone has internet, she writes back in a conversation and no clear answer comes
- **THEN** she reads "We could not confirm that this was sent. Pull down, and look at the conversation before you send it again.", the app reads the conversation again by itself, and her text stays in the box

#### Scenario: writing back with no internet
- **WHEN** the phone has no internet, or loses it while she writes back in a conversation
- **THEN** she reads "We could not confirm that this was sent. Check your internet. Then look at the conversation before you send it again.", and her text stays in the box

#### Scenario: a paused gym
- **WHEN** the gym's account is paused and she sends a message, a question or a reply
- **THEN** she reads "Messages to your gym are paused for now. Please ask at the front desk."

#### Scenario: a question that could not be taken back
- **WHEN** she taps "Take back my question" and it does not work, with or without internet
- **THEN** she reads "We could not take your question back. Try again in a moment." and the button stays

#### Scenario: a question that was taken back with a lost answer
- **WHEN** the gym server took the question back but its answer was lost
- **THEN** the question says "You took this question back." and no fault shows

#### Scenario: Find my gym while our server fails
- **WHEN** the phone has internet, and the number check or the search gets no answer or a server fault with no known word
- **THEN** she reads "MettleUp did not answer. Try again in a few minutes." and never "No internet"

#### Scenario: still works: Find my gym on the Welcome and the verify page with no internet
- **WHEN** the phone has no internet
- **THEN** she reads "No internet. Connect and try again."

#### Scenario: sign-in with a number while the gym server is slow
- **WHEN** the search after the WhatsApp step gets no answer in time and the phone has internet, also on an older gym server
- **THEN** she reads "MettleUp did not answer. Try again in a few minutes."

#### Scenario: a number for the backup while our server fails
- **WHEN** she verifies her number on Settings, "Backup and restore", the phone has internet and our server gives no answer
- **THEN** she reads "MettleUp did not answer. Try again in a few minutes."

#### Scenario: the help server has a fault
- **WHEN** the help box answers with a server fault
- **THEN** she reads "MettleUp has a problem right now. Your message is still here. Try again in a few minutes."

#### Scenario: help with no internet
- **WHEN** the phone has no internet and she sends a question
- **THEN** she reads "Couldn't send. Check your internet and try again. Your message is still here."

#### Scenario: a help question with a lost answer
- **WHEN** the phone has internet and no help address answers
- **THEN** she reads "We could not confirm this was sent. Try again.", and a second send makes no second question

#### Scenario: a list that could not be read
- **WHEN** she pulls down on "Message your gym" and the read fails
- **THEN** she reads "Could not load your messages. Pull down to try again.", and the pull asks the server again

#### Scenario: still works: the unread count on the Gym tab
- **WHEN** the unread count of the gym's replies cannot be read, with or without internet
- **THEN** the red count on the Gym tab stays as it was

#### Scenario: still works: a number for the backup in Settings, Backup and restore, with no internet
- **WHEN** she verifies her number there with no internet
- **THEN** she reads "No internet. Connect and try again."

#### Scenario: still works: refusals on Message your gym
- **WHEN** the gym refuses a message with a known reason (too many, paused, full, no plan)
- **THEN** she reads the same line as today for that reason

### Requirement: The words of a kind of alert name all that it carries
The Android kind "Messages from your gym" and the switch "Messages from my gym" SHALL name news, offers and replies, and SHALL give a time that holds without instant push.

#### Scenario: the switch in Settings
- **WHEN** a member of the gym "Iron Den" opens the switch "Messages from my gym" in Settings, on or off
- **THEN** the line says "Get a pop-up when Iron Den sends news or an offer, or replies to you. It can sometimes take 15 minutes or longer."

#### Scenario: the kind in the phone's settings
- **WHEN** a member opens MettleUp's notifications in Android's settings, also after an update from an older app
- **THEN** "Messages from your gym" says "News and offers from your gym, and replies to your messages and questions"

#### Scenario: still works: the member's own choice for the kind
- **WHEN** she switched this kind off in Android before the update
- **THEN** it stays off, and its sound and its place stay as they were

#### Scenario: still works: Gym news, replies and push while the app is closed
- **WHEN** the gym sends news or a reply while the app is closed, on an app that was updated
- **THEN** one pop-up comes on the same kind, with the same sound, and a tap opens the same page as today

### Requirement: Fixed lines tell the real rule
A line that explains a feature SHALL say what the feature does for this member.

#### Scenario: the help box before a question
- **WHEN** a member opens Help and feedback
- **THEN** the first lines promise an answer in a few seconds as "often", and name "Your questions" for the answer of the team

#### Scenario: a question with no quick answer
- **WHEN** the question is saved and no quick answer comes
- **THEN** she reads "Thanks! We read every message. When we reply, you see it under \"Your questions\"."

#### Scenario: an answer from the help pages
- **WHEN** the question is saved and the help pages answer it, not the AI
- **THEN** Help and feedback shows that answer, and not the plain thanks

#### Scenario: the way to Muscle tips
- **WHEN** she opens "Why we suggest this" on a muscle tip
- **THEN** it names Settings, "More workout choices", "Muscle tips", and this path opens the page

#### Scenario: routines from Hevy or Strong
- **WHEN** she is about to pick the file
- **THEN** the line says that routines come from workouts that have their own name and that she did 3 times or more

#### Scenario: an import with no routine
- **WHEN** the import is done and no workout with its own name was done 3 times, also when the file has 60 "Evening workout"
- **THEN** she reads "We made no routines. We make one from a workout that has its own name and was done 3 times or more. You can make one on the Workout tab."

#### Scenario: badges
- **WHEN** she opens a big-day badge or the early badge
- **THEN** it says that warm-up sets do not count, or "between 4 and 7 in the morning"

#### Scenario: home programs
- **WHEN** she opens Home Upper / Lower or Calisthenics
- **THEN** the text names all the gear, and the number of days is the same as in the line above it

#### Scenario: machine steps in pounds
- **WHEN** her app is in pounds and "Machine and cable steps" is 2.5 kg
- **THEN** the row says "In pounds, the + and − buttons and the warm-up sets use steps of 5 lb on machines and cables.", and the + button of a cable exercise adds 5 lb

#### Scenario: the page for machine steps in pounds
- **WHEN** her app is in pounds and she opens "Machine and cable steps"
- **THEN** the line under the choices says that 2.5 kg counts as 5 lb and 5 kg counts as 10 lb, and that the suggested weights follow the weights she logs

#### Scenario: machine steps on Automatic in pounds
- **WHEN** her app is in pounds and the choice is Automatic
- **THEN** the row says "The app learns each machine's steps from the weights you log.", as today

#### Scenario: still works: machine steps in kilograms in Settings, Plates and bars
- **WHEN** her app is in kilograms and she picks 5 kg
- **THEN** the row and the next weight are the same as today

#### Scenario: the first-routine card
- **WHEN** a member with no routines sees "Make your first routine"
- **THEN** the button says "Skip"

#### Scenario: still works: the Workout tab of a new member
- **WHEN** she taps "Skip" on that card
- **THEN** the card stays away for good, and "Start empty workout" and "New routine" stay on the tab

### Requirement: A payment that could not be read is not "nothing to pay"
The app SHALL tell a failed payment read apart from payments that are off, SHALL keep a known amount on the screen, and SHALL offer another try with fresh data where a try can help.

#### Scenario: a known fee, then a fault
- **WHEN** the plan card shows a fee and the next read fails
- **THEN** the fee and its ways to pay stay

#### Scenario: still works: no fee is known and the payment read fails
- **WHEN** the gym's plan was just read, no fee is known and the payment read fails
- **THEN** no payment line shows, as today, also for a member who owes nothing

#### Scenario: Pay for this order while the payment server fails
- **WHEN** she taps "Pay for this order", the phone has internet and the server gives no answer
- **THEN** she reads "We could not open the payment just now. Try again in a few minutes, or pay at the desk." and the button stays

#### Scenario: Pay for this order with no internet
- **WHEN** she taps it with no internet
- **THEN** she reads "No internet. Connect and try again, or pay at the desk." and the button stays

#### Scenario: an order that the payment server refuses
- **WHEN** she taps "Pay for this order", and the desk collected or cancelled this order meanwhile, or the gym removed her
- **THEN** she reads "Ask the desk about this order." in the place of the button

#### Scenario: still works: the Plan card when payments are off
- **WHEN** the server says that payments are off, or it has no payment part
- **THEN** no payment line shows on the plan card, and an order says "Online payment is not set up at this gym yet. Pay at the desk."

#### Scenario: still works: a paid order stays paid
- **WHEN** an order shows "Paid" and the next read fails
- **THEN** it still shows "Paid"

### Requirement: Old dates say their day or year
A date or an age SHALL name the day when it is not from today, and the year when it is long ago.

#### Scenario: a workout open since another day
- **WHEN** the open workout was started on an earlier day
- **THEN** the card "Workout in progress" says "Started 3 Mar" before the name, with the year when it is another year

#### Scenario: a past workout being logged
- **WHEN** she logs a workout of an earlier day and goes back to the Workout tab
- **THEN** the card has no "Started"

#### Scenario: still works: a workout from today
- **WHEN** the open workout was started today
- **THEN** the card is the same as today

#### Scenario: photos a year apart
- **WHEN** two photos are 365 days or more apart
- **THEN** the title and the shared picture say years and months, for example "1 year 1 month apart"

#### Scenario: still works: photos less than a year apart on the Compare page
- **WHEN** two photos are 84 days apart
- **THEN** they say "12 weeks apart"

#### Scenario: an old reading on the gym widget
- **WHEN** the reading is from another day (Android)
- **THEN** it says "Last checked Mon 6:05 pm" within 6 days, "Last checked 3 Mar" after that, and with the year in another year

#### Scenario: still works: a fresh reading on the gym widget
- **WHEN** the reading is at most 30 minutes old
- **THEN** the widget says "as of 6:05 pm"

### Requirement: Words after a failure tell the truth and the right next step
When a screen, the start or a restore failed, the app SHALL promise nothing that it does not know, and SHALL name a next step that exists.

#### Scenario: a screen fails while saving fails
- **WHEN** a screen fails and the save line is up
- **THEN** she reads "Your newest sets may not be saved yet. Tap \"Try again\" and keep the app open." and never "Your workout is safe."

#### Scenario: still works: a screen fails and all is saved
- **WHEN** a screen fails and no save line is up
- **THEN** she reads "Your workout is safe." with the same buttons

#### Scenario: help on the start-up error page
- **WHEN** the app cannot start and she saved her data file
- **THEN** the page names contact@mettleup.fit as the place for help

#### Scenario: a Drive restore with one step open
- **WHEN** the restore put her data back and a small last step failed
- **THEN** she reads that her history is back, and to close MettleUp and open it again

#### Scenario: Drive needs a new sign-in
- **WHEN** Google asks for a new sign-in on the backup page
- **THEN** the line names "Unlink Google Drive" and "Find my Drive backup", the two buttons on that page

#### Scenario: Google asks for a new sign-in on the welcome
- **WHEN** Google asks for a new sign-in while the welcome looks for her Drive backup or restores it (Android)
- **THEN** she reads "Sign in with Google again, and we look for your backup.", and the button "Continue with Google" is on the screen

#### Scenario: a version with no Google Drive, on the welcome
- **WHEN** Google Drive does not work in this version and she tries it on the welcome
- **THEN** she reads "Google Drive does not work in this version of MettleUp. For help with your backup, write to contact@mettleup.fit."

#### Scenario: still works: a Drive restore on the welcome that fails for another reason
- **WHEN** the restore on the welcome fails because the phone reaches no server
- **THEN** she reads "Couldn’t reach Google Drive. Check your internet and try again." and "Restore my backup" stays

#### Scenario: bring back my workouts while our server fails
- **WHEN** the bring-back gets no answer, on her old phone or on an empty new phone
- **THEN** she reads "Could not reach MettleUp to bring your workouts back. Check your internet, or try again in a few minutes."

#### Scenario: a bring-back that fails on the phone itself
- **WHEN** the bring-back stops for a reason that is not the internet and not our server
- **THEN** she reads "Could not bring your workouts back. Try again in a few minutes."

#### Scenario: still works: the welcome after a sign-in that brings the workouts back
- **WHEN** she signs in on the welcome of a new phone and the bring-back works
- **THEN** her workouts are on the phone and no fault shows, as today

#### Scenario: still works: the line under the account in Settings, Backup and restore
- **WHEN** 2 changes wait for the internet, or all is saved
- **THEN** the line is the same as today

#### Scenario: still works: Delete my account while our server fails
- **WHEN** she confirms "Delete my account" and no answer comes
- **THEN** she reads "Could not reach MettleUp. Your workouts are safe on this phone. Check your internet, or try again in a few minutes.", and her workouts stay on the phone

### Requirement: The app reads a routine file with the new name inside
The app SHALL open a shared routine file with the old or the new inside name, and SHALL still write the old one.

#### Scenario: a file with the new name
- **WHEN** a member opens a file with the inside name "mettleup-routines"
- **THEN** its routines open like any other

#### Scenario: still works: files for older apps
- **WHEN** a member on this app shares a routine with a member on 0.86.0
- **THEN** it opens there

#### Scenario: a file that is no routine file
- **WHEN** the inside name is something else
- **THEN** she reads "That file is not a MettleUp routine file."
