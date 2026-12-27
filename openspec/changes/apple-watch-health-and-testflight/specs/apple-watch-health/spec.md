# Apple Watch: heart rate, steps and the buzz

User states that do not apply, and why: unverified, request pending, paused membership (the watch shows only the member's own workout, never gym data); signed out = no workout open. "He" = the member who trains.

## ADDED Requirements

### Requirement: What works before this change goes on working
Before this change the Apple Watch app shows the workout, but it leaves the screen 2 minutes after the arm goes down, does not buzz by itself, has empty places for heart rate and steps, and is always orange. Everything else that works before this change SHALL work after it as before.

#### Scenario: still works: the Android watch opens at a start
- WHEN this change is on main and an Android member starts a workout
- THEN his Wear OS watch opens one time as before, also after Finish it is not opened again, and no file of the Wear OS app has changed

#### Scenario: still works: a normal iPhone build
- WHEN an iPhone build is made without the watch switch
- THEN its list of parts does not name `ForgeRestWatchHealth`, it holds no Apple Health code, no Apple Health right and no watch app, and the app looks and works as before

#### Scenario: still works: the settings pages
- WHEN an Android member, or an iPhone member without the watch link, opens Settings
- THEN "Phone and watch" and "Your watch" are as before

#### Scenario: still works: the Android watch's news
- WHEN a release is built
- THEN the Wear OS watch gets the same "New on your watch" lines as before

#### Scenario: still works: the pages without numbers
- WHEN there is no heart rate, no step count and the iPhone answers each set
- THEN every page is the same picture as in the change apple-watch-screens

#### Scenario: still works: no gym, the orange pages
- WHEN the member is in no gym, or his gym has no colour
- THEN every page has the orange of MettleUp, the same picture as in the change apple-watch-screens

#### Scenario: still works: the iPhone's rest alert
- WHEN a rest ends on an iPhone with no Apple Watch
- THEN "Rest is over" comes one time, as before, and "Time's up" of a plank too

#### Scenario: still works: no lost and no double sets
- WHEN a session starts, ends or breaks while sets travel, or the other app is one version older and does not know the new fields
- THEN each set reaches the phone one time

### Requirement: MettleUp stays on the watch in a workout
With the permission to add workouts to Apple Health, the watch app SHALL stay in front from the start of a workout until its end.

#### Scenario: a long rest with the arm down
- WHEN a workout is open, he allowed it, and his arm hangs for 5 minutes
- THEN MettleUp is still there, dimmed, and bright when he raises the arm

#### Scenario: a watch whose screen goes dark
- WHEN the watch has no Always-on screen, or Low Power Mode is on, and his arm hangs in a rest
- THEN the screen is dark, the session goes on, the buzz comes at the end, and MettleUp is there when he raises the arm

#### Scenario: a break
- WHEN the workout is paused on the phone, and later goes on
- THEN the session is paused and goes on, and the break does not count in Apple Health

#### Scenario: a workout of 3 hours
- WHEN he trains for 3 hours and logs a set at least every 60 minutes
- THEN the session runs the whole time, and Apple Health gets one workout with the phone's start and end

#### Scenario: nobody touches it any more
- WHEN there is no set, no touch and no message with something new for 60 minutes, also in a pause and with the arm down
- THEN the session ends by itself, nothing is saved yet, and the watch asks the phone how the workout ended

#### Scenario: he walks around at home
- WHEN the phone goes away and comes back many times and nothing in the workout changed
- THEN this does not count as use, and the 60 minutes go on

#### Scenario: he comes back after 60 minutes
- WHEN the session ended by itself and he logs a set or touches a box in the same workout
- THEN MettleUp stays on the screen again, and Apple Health still gets one workout, after Finish

#### Scenario: a forgotten workout stays quiet
- WHEN the session ended after the 60 minutes, and the phone comes near again or he only opens the app
- THEN no session starts and the watch measures nothing

#### Scenario: the workout is closed and no answer comes
- WHEN the workout is not open any more and the phone does not say within 10 seconds how it ended
- THEN the session ends, MettleUp lets the screen go, and the watch asks the phone later

#### Scenario: a session that does not start
- WHEN Apple gives an error that is not another workout app
- THEN logging goes on without a session, and the watch tries again only when MettleUp comes to the front, 3 times at most in this workout

#### Scenario: another workout app
- WHEN Apple's Workout app starts a workout of its own in the first 10 minutes of the workout
- THEN MettleUp goes on with its sets, without heart rate, does not stop the other app again in this workout, and adds nothing to Apple Health for it

#### Scenario: another workout app after his lifting
- WHEN he lifted for 10 minutes or more and then starts another workout app, for example for cardio, before he taps Finish
- THEN MettleUp does not stop that app, and after Finish Apple Health gets his workout from its start to the moment at which the other app began, or to his Finish when that came first

#### Scenario: he likes the other workout app more
- WHEN another workout app took over in the first 10 minutes of 2 workouts in a row
- THEN MettleUp starts no session any more, until he taps "Turn on heart rate and steps" and Continue

#### Scenario: the watch app dies
- WHEN the watch app ends in the middle of a workout and starts again
- THEN it takes the running session back

#### Scenario: no permission
- WHEN he was never asked, left the question, said no on Apple's page, or switched it off later
- THEN no session starts, no other workout app is stopped, logging and rest work as before, and MettleUp leaves the screen 2 minutes after the arm goes down

#### Scenario: half a yes
- WHEN he switched heart rate and steps on in Apple's page, but left Workouts off
- THEN no session starts and it is as with no permission, and Apple's page had told him that Workouts keeps MettleUp on the screen

#### Scenario: locked
- WHEN the member has no MettleUp Plus
- THEN no session starts, Apple Health gets nothing, and the watch shows "Watch app is part of MettleUp Plus"

### Requirement: Apple Health gets what MettleUp saved
Apple Health SHALL get one strength workout for each workout that had a session and that the phone saved, with the phone's start and end. It SHALL get nothing for a workout that was thrown away.

#### Scenario: he taps Finish on the iPhone
- WHEN the phone says "saved" while the session runs
- THEN the session ends, "Workout saved" shows, and Apple Health has one strength workout that is as long as the one in MettleUp, with heart rate and energy

#### Scenario: he opens the watch 10 minutes late
- WHEN the workout began at 18:00 on the phone and he opens MettleUp on the watch at 18:10
- THEN the workout in Apple Health begins at 18:00

#### Scenario: he throws the workout away
- WHEN the phone says that the workout was not saved
- THEN the session ends and Apple Health gets no workout

#### Scenario: Finish while the phone is away
- WHEN he finishes at 19:00 on the phone in another room, and the phone is near again at 19:40
- THEN the workout in Apple Health ends at 19:00

#### Scenario: a forgotten workout
- WHEN he finishes 3 hours later and picks an earlier end on the phone
- THEN Apple Health has that earlier end

#### Scenario: thrown away, and the phone app starts again
- WHEN he throws the workout away while the watch is out of reach, and the phone app is closed and opened before they meet
- THEN the watch asks, the phone says "not saved", and Apple Health gets no workout

#### Scenario: the watch app was dead at Finish
- WHEN the session was lost by a crash or an empty battery and the workout was saved on the phone
- THEN the watch adds it later, one time, with the phone's start and end

#### Scenario: the watch is locked
- WHEN Apple Health does not take the workout, because the watch is off the wrist
- THEN the watch tries again when it is open, and there is still one workout

#### Scenario: erase or start over
- WHEN he erases the phone app during a workout
- THEN the session ends, and Apple Health gets nothing

### Requirement: The heart rate on the watch is the one of now
In an open workout with a session the watch SHALL show the heart rate at the top left on the page of the next set, on "How hard was it?", in the rest, and on the pages about a set that was not saved, bright and dim. A number SHALL show in white for 7 seconds after it was measured and in grey until 10 seconds, and never longer. After it "Reading…" SHALL show, and after 60 seconds without a number "Check strap". Without a session nothing SHALL show in this place.

#### Scenario: a steady pulse
- WHEN he allowed it and a new heart rate comes at least every 7 seconds
- THEN the newest number stands in white with a full heart on the set page, on the effort question and in the rest, at the same place on each

#### Scenario: a pulse that stops for a moment
- WHEN the newest number is 132 and no new one comes
- THEN 132 is grey with an empty heart from 7 to 10 seconds, then "Reading…" shows, and the next number shows at once in white

#### Scenario: a screen reader and a grey number
- WHEN a grey 132 shows
- THEN the screen reader says "last reading 132 beats per minute"

#### Scenario: a loose strap
- WHEN numbers came in this workout or in an earlier one, and none came for 60 seconds
- THEN "Check strap" shows until a number comes

#### Scenario: the question was never answered
- WHEN he was never asked, or left the question, and trains
- THEN the place is empty on the set page, on the effort question and in the rest, and no word says that something is missing

#### Scenario: heart rate was refused
- WHEN he left Workouts on and heart rate off on Apple's page
- THEN "Reading…" shows for 60 seconds in his first workout, then the place is empty in this and in each later workout, and MettleUp stays on the screen as with a yes

#### Scenario: heart rate is switched off later
- WHEN he switches heart rate off in the Settings after workouts with numbers
- THEN "Reading…" and "Check strap" show until the end of the next whole workout, and in the workout after it the place is empty

#### Scenario: a pause
- WHEN the workout is paused on the phone
- THEN the last number goes after 10 seconds and the place is empty until the workout goes on

#### Scenario: the dim screen
- WHEN his arm hangs in a workout with a session
- THEN the number shows with a heart of thin lines that does not move, and the watch asks to draw again at each new number and at 7, 10 and 60 seconds after the newest one

#### Scenario: pages without a heart rate
- WHEN "Rest over", "All sets done", "Workout saved", the locked page or the question shows
- THEN no heart rate stands on it

#### Scenario: nothing leaves the watch
- WHEN heart rate or steps show
- THEN no message to the phone, no file of MettleUp and no log line holds these numbers

### Requirement: Steps of the day in the rest
While he rests, the watch SHALL show his steps of the day in the lowest row, when a number is known at the start of the rest. It SHALL NOT show the steps of another day.

#### Scenario: steps are known
- WHEN he allowed steps and a rest starts
- THEN his steps of the day stand under the previous numbers with the word "steps", and the number can grow in this rest

#### Scenario: the number comes late
- WHEN no number is known at the start of the rest and one comes 5 seconds later
- THEN this rest stays without the row, nothing on the page moves, and the next rest has it

#### Scenario: midnight
- WHEN the day changes during a workout
- THEN the steps of the day before never show as steps of the new day

#### Scenario: only one is allowed
- WHEN he switched only steps off in Apple's page
- THEN the heart rate shows, the row of the steps is not there, and no word says that something is missing

### Requirement: One buzz
At the end of a rest he SHALL feel one buzz on the wrist, not two. With no session and no alert of the iPhone, an app that is not in front cannot buzz: this is a known limit.

#### Scenario: MettleUp in front
- WHEN a rest ends and MettleUp is in front and bright, or dim or dark with a session
- THEN the watch buzzes one time at the end, also when no page is drawn at that moment, and the phone's alert for this rest shows nothing on the watch

#### Scenario: dim without a session
- WHEN a rest ends, he never allowed Apple Health, the screen is dim, and the iPhone is locked and near
- THEN the phone's alert "Rest is over" buzzes on the wrist, and MettleUp adds no buzz and does not hold the alert back, also when he raises his arm for it

#### Scenario: the iPhone will not ring
- WHEN a session runs, another app is in front, and the iPhone has no alert for this rest (notifications refused, or a rest that only the watch knows)
- THEN MettleUp buzzes one time

#### Scenario: another alert of MettleUp
- WHEN "Time's up" of a plank, or the alert of a newer rest, comes while MettleUp is in front
- THEN it shows and buzzes as before

#### Scenario: another app in front, phone near
- WHEN a rest ends, another app is in front on the watch, and the iPhone is locked
- THEN the phone's alert "Rest is over" buzzes on the wrist, and MettleUp adds no buzz

#### Scenario: another app in front, phone away
- WHEN a rest ends, a session runs, and the phone is away
- THEN MettleUp buzzes one time

#### Scenario: he ended the rest himself
- WHEN he taps the orange line
- THEN there is no buzz

#### Scenario: he shortens the rest to its last second
- WHEN 3 seconds are left and he taps −15s
- THEN the rest ends 1 second later with "Rest over" and one buzz

#### Scenario: an old alert of the phone
- WHEN he ended or moved the rest on the watch, or a newer rest runs there, MettleUp is in front, and the iPhone did not hear it in time
- THEN the phone's alert for the old end shows nothing on the watch

#### Scenario: the set was ticked on the phone first
- WHEN the rest ended, the watch buzzed, and the phone then says that this rest began earlier
- THEN there is no second buzz, but when that rest still runs on the phone, its true end gets a buzz of its own

#### Scenario: +15s on the phone and the watch is behind
- WHEN he taps +15s on the phone and its alert comes to the watch before its message
- THEN the alert shows and buzzes, and MettleUp adds no buzz

#### Scenario: the phone's clock is a little ahead
- WHEN the rest runs out on a phone whose clock is up to 2 seconds ahead
- THEN the watch counts it as run out, not as ended by hand, and he feels one buzz

#### Scenario: the iPhone lies open beside him
- WHEN a rest ends while the workout stands open on the iPhone, so that the iPhone hides its own alert
- THEN with a session the watch buzzes one time, also when another app is in front; without a session the iPhone rings, and the watch tries to buzz when MettleUp is in front

#### Scenario: the rest was moved
- WHEN he taps +15s two times and the rest ends
- THEN there is one buzz, at the new end

#### Scenario: the arm was down for long
- WHEN the app could not run at the end and comes back more than 5 seconds later
- THEN it does not buzz late; the page shows the next set

#### Scenario: Do Not Disturb is on
- WHEN a rest ends in a Focus, with the value of "Ring through Do Not Disturb" in the phone's message on or off
- THEN MettleUp asks for the same one buzz as without a Focus, and the iPhone's alert is Time Sensitive as before; if the watch really buzzes then is written down from the check of test version 2, and the help article says it when it does not

### Requirement: One question
The watch SHALL ask for heart rate and steps with no workout open, never over a set, with one button, "Continue", that opens Apple's own page.

#### Scenario: the words of the question
- WHEN the question shows
- THEN it says "Heart rate and steps", "See both while you rest. Apple will ask you next.", "While you train, MettleUp stops other workout apps." and "Continue", and it has no "Not now"

#### Scenario: the first workout of a new member
- WHEN he never opened the watch app and starts a workout on the iPhone
- THEN he sees his first set and no question; the question comes after "Workout saved" has gone

#### Scenario: he opens the app himself
- WHEN no workout is open and the app is in front for 3 seconds
- THEN the question shows

#### Scenario: Continue
- WHEN he taps Continue
- THEN Apple's own page opens, and the question never comes back, also when he switches everything off there

#### Scenario: he leaves the question
- WHEN he closes the question with the crown and did not tap Continue
- THEN it comes back at the next calm opening of the app, 3 times in all, then never by itself, and the places stay empty

#### Scenario: he changes his mind
- WHEN he left the question and no workout is open
- THEN "Start a workout on your phone" has the text "Your rest timer shows up here." and the button "Turn on heart rate and steps", and a tap opens the question again

#### Scenario: a workout starts during the question
- WHEN our question is open and a workout starts on the iPhone
- THEN the set shows at once, and the question comes back later

#### Scenario: a workout starts during Apple's page
- WHEN Apple's own page is open and a workout starts on the iPhone
- THEN Apple's page stays until he closes it, and then the set shows

#### Scenario: a locked member is not asked
- WHEN the member has no MettleUp Plus
- THEN the question does not show; it comes at the next calm moment after he has Plus

### Requirement: It opens by itself
With "Open MettleUp on my watch" on, the start of a workout on the iPhone SHALL open the watch app. It SHALL NOT open it at any other time, except one time after Finish while the question was never answered. This comes after test version 2.

#### Scenario: a start
- WHEN he starts a workout on the iPhone and the watch app is installed
- THEN the watch app comes to the front and shows the first set

#### Scenario: the switch is off
- WHEN he switched "Open MettleUp on my watch" off
- THEN the watch does not open by itself, and shows the workout when he opens it

#### Scenario: an old workout is opened again
- WHEN the iPhone app restarts with an open workout
- THEN the watch app is not opened again

#### Scenario: a locked member starts a workout
- WHEN he has no MettleUp Plus
- THEN the watch app does not open by itself

#### Scenario: the watch app was gone at Finish
- WHEN he was never asked, the switch is on, and he taps Finish with his arm down
- THEN the phone opens MettleUp on the watch one more time, and the question comes after "Workout saved"

#### Scenario: he left the question 3 times
- WHEN he left the question 3 times, or answered Apple's page, or the switch is off, and he taps Finish
- THEN the phone does not open the watch app

#### Scenario: the line about heart rate on the iPhone
- WHEN he opens "Your watch" in the iPhone app's settings
- THEN it says "Open MettleUp on your watch to turn on heart rate and steps." until Apple's page was answered, and after it "No heart rate on your watch?" and where the switch is

#### Scenario: the watch app is not installed
- WHEN he opens "Your watch" in the iPhone app's settings
- THEN the page says "On your iPhone, open the Watch app and install MettleUp."

### Requirement: New on your watch
After an update with lines for the watch, the app SHALL show them one time, with no workout open.

#### Scenario: after an update
- WHEN the new version has 1 or 2 lines for the watch and no workout is open
- THEN "New on your watch" shows them, and "Got it" closes the page for ever

#### Scenario: nothing new for this watch
- WHEN the version has no line, or only lines for Android
- THEN no page shows

### Requirement: Each test version and the release need his yes
No build with the watch app SHALL go to TestFlight, and no word about an Apple Watch app SHALL reach members, before Aakash says so.
The scenarios "test version 1" and "a normal upload before the public release" are built and proven in R-1275 (`apple-watch-first-test-build`), not here.

#### Scenario: test version 1
- WHEN test version 1 is built
- THEN it goes to him only, it holds the pages, the link and the icon, and no Apple Health code

#### Scenario: test version 2
- WHEN test version 2 is built
- THEN it goes to him only, after his yes to the question page and to the button "Turn on heart rate and steps", and it adds heart rate, steps, the buzz, the session and the workout in Apple Health, and nothing else

#### Scenario: the code is on main
- WHEN the code of this change is on main and a normal release is built
- THEN the iPhone app has no watch app, and the website and MettleUp Plus still say nothing new about an Apple Watch

#### Scenario: a normal upload before the public release
- WHEN a TestFlight build with the watch app exists and a normal iPhone build without it is uploaded
- THEN the upload goes on and warns that it removes the watch app from his watch

#### Scenario: an upload without the watch app after the public release
- WHEN the public release had the watch app and an upload has none
- THEN the upload stops and says why
