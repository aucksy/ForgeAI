# Free days of a challenge

## ADDED Requirements

### Requirement: The winners are fixed at noon of the next day
The server SHALL fix the winners of a challenge at 12:00 India time on the day after its last day, and not before.

#### Scenario: a workout sent the next morning
- WHEN a member saved the 12th workout without internet on the last day, and the phone sends it at 09:00 the next day, after somebody looked at the challenge
- THEN the member is a winner

#### Scenario: a workout sent after noon
- WHEN the phone sends it at 12:30 the next day, after the winners were fixed
- THEN the member is not a winner, and the app shows a number below the goal

#### Scenario: the member looks between the end and noon
- WHEN a member with 12 of 12 opens the app at 09:00 the next day
- THEN the app says that the goal is reached, also when a new challenge started that day

#### Scenario: the owner looks between the end and noon
- WHEN the owner opens Challenges at 09:00 the next day
- THEN the page says when the winners are fixed, and it shows no Give and no Cancel

#### Scenario: the first day of a 31-day challenge
- WHEN a phone sends its numbers on the day after a 31-day challenge
- THEN the workout of the first day still counts

#### Scenario: a new challenge starts the next day
- WHEN another challenge starts on the day after the end
- THEN the winners of the ended one are fixed all the same, and the owner sees both challenges in the morning

### Requirement: A new phone keeps the count
The count of a member SHALL NOT go down because a new install took over the entry, or because two entries were joined. On the same install the phone SHALL be the truth.

#### Scenario: a new phone without old workouts
- WHEN a member with 9 workouts joins again, signed in, on a new phone that has none, and logs one workout on a day without one
- THEN the count is 10

#### Scenario: a number verified on the new phone joins two entries
- WHEN the old entry with 9 workouts joins into the new one, and the new phone sends its numbers
- THEN the count is still 9 or more

#### Scenario: a wrong workout made on the new phone
- WHEN a member deletes a workout that the new phone made, or gives it another date
- THEN it leaves the count, or counts one time, at the next look

#### Scenario: a workout on the day of the change
- WHEN 11 of 12 old workouts are back on the new phone and the member trains on the day of the change
- THEN the missing old workout still counts

#### Scenario: a push and a join at the same moment
- WHEN the new phone sends its days while its number is being verified
- THEN the old numbers stay

#### Scenario: the same workouts on the new phone
- WHEN the new phone has the old workouts back and sends them
- THEN no workout counts two times, and from then on these days follow this phone

#### Scenario: a workout deleted on a later day
- WHEN a member deletes a workout of an earlier day on the phone that logged it
- THEN it leaves the challenge and the leaderboard at the next look, as before this change

#### Scenario: a workout deleted on the same day
- WHEN a member deletes a workout of today
- THEN the count goes down by one

#### Scenario: a workout finished some seconds after the app opened
- WHEN the app sends the days, and the member taps Finish 10 seconds later
- THEN the workout is in the challenge and the leaderboard at once; only the same days sent again within 15 seconds are skipped

#### Scenario: a workout moved to another day
- WHEN a member changes the day of a workout from Monday to Tuesday on the same phone
- THEN it counts one time

#### Scenario: a wrong weight put right
- WHEN a member changes 500 kg to 50 kg in a workout of yesterday
- THEN the kg go down, and the number of workouts stays

#### Scenario: a new phone in a paused gym
- WHEN the member joins on the new phone while the gym is paused, and the gym is on again later
- THEN the count is as before

#### Scenario: known limit: a phone set up from its own backup
- WHEN a new phone is set up from a backup that has the key of the entry (Android with Google), and the workouts made after the backup are not on it
- THEN these workouts leave the count until the phone has them again, as before this change

### Requirement: One person wins one time
A person of the gym's list SHALL stand on the list of winners at most one time and SHALL get the free days at most one time.

#### Scenario: two phones in use
- WHEN one person uses two phones with two app entries, and both reach the goal
- THEN the list shows one line, and Give adds the days one time

#### Scenario: the workouts are on two phones
- WHEN 7 days are on one phone and 5 other days on the second one
- THEN the person has 12

#### Scenario: two people on one number
- WHEN a father and a son share a number, and both are known
- THEN each has an own line

#### Scenario: a person known only later
- WHEN two lines turn out to be one person after the winners were fixed
- THEN the second Give adds nothing and says why

#### Scenario: the second entry verifies after the first Give
- WHEN the owner gave the days to the old entry, and then the new phone verifies the number and the two entries join
- THEN Today names no winner, Give adds nothing, and the plan has the days one time

#### Scenario: the first line was marked by hand
- WHEN the first entry was marked as given by hand, and the second entry of the same person verifies while both are in use
- THEN Give for the second line adds nothing

#### Scenario: the other phone after noon
- WHEN the person opens the app on the second phone after the winners were fixed
- THEN that phone also says that the goal is reached

### Requirement: Pass members are not promised free days
A member with a pass and no membership that runs SHALL take part, and SHALL NOT read about free days or get a prize message.

#### Scenario: a pass member reaches the goal
- WHEN a Fitpass member with a known number reaches 12 of 12
- THEN the app says that the goal is reached, and names no free days

#### Scenario: the owner sees the pass member
- WHEN the owner checks the winners
- THEN the line says that the member comes with a pass and there are no free days to give, with no Give, and no number on the page counts that line as waiting

#### Scenario: a pass and a membership
- WHEN the pass member also has a membership that runs
- THEN the app names the free days, and Give adds them to the membership

#### Scenario: an old pass mark on a paying member
- WHEN a member with a pass company on the page had a membership that ended one day before the end of the challenge
- THEN the app names the free days, and the owner sees the line as waiting

#### Scenario: a pass member buys a membership after the end
- WHEN the membership starts after the winners were fixed, also when Give was tapped before
- THEN the owner can give the days

#### Scenario: a winner who can not get the days yet
- WHEN Give is called for a winner with an ended plan or a number that is not verified
- THEN the message says that the prize is for a gym membership and what is still needed, and it does not say "You won"

#### Scenario: an old panel gives to a pass member
- WHEN Give is called for a pass member all the same
- THEN no day is added and no message goes out

### Requirement: The owner is told about winners
The owner SHALL get one alert for each challenge with waiting winners, and a line on Today until no winner waits.

#### Scenario: three winners
- WHEN a challenge with free days ended and 3 members won
- THEN the owner gets one alert between 12:00 and 12:10 the next day, and Today says "3 challenge winners to check"

#### Scenario: more members reached the goal than wait
- WHEN 5 members reached the goal, one of them comes with a pass and one is a second phone of another winner
- THEN the alert says that 3 winners wait for their free days, and the page says that 5 reached the goal and 3 wait

#### Scenario: nobody won, or no free days
- WHEN no line waits
- THEN no alert and no line

#### Scenario: the front desk
- WHEN the desk or a trainer opens the panel
- THEN there is no alert and no line on Today

#### Scenario: all winners are done
- WHEN the last waiting winner got the days or was skipped
- THEN the alert is closed and the line on Today goes

#### Scenario: the alert could not be made
- WHEN the alert fails
- THEN the next run makes it, and there is one alert

#### Scenario: a paused gym
- WHEN the gym is paused at noon
- THEN the winners are fixed at noon all the same, and the owner is told after the gym is on again

### Requirement: Give works again
A winner who could not get the days SHALL be given them later with one tap.

#### Scenario: a late renewal
- WHEN the membership of a winner had ended, and the member renews
- THEN Today shows the line again, up to 365 days after the end, and Give adds the days and tells the member

#### Scenario: a late verification
- WHEN a winner verifies the number after the first Give
- THEN Give adds the days

#### Scenario: Give when it is still not possible
- WHEN Give is called again and there is still no plan
- THEN the line stays, and the member gets no second message

#### Scenario: two taps
- WHEN Give is tapped on two devices at the same time
- THEN the days are added one time

#### Scenario: Give all asks first
- GIVEN two or more winners who wait for the owner
- WHEN the owner taps "Give all" and then "Cancel" in the question
- THEN nobody gets a day

#### Scenario: A skip asks first
- GIVEN a winner who waits for the owner
- WHEN the owner taps "Skip" and then "Cancel" in the question
- THEN nothing changes and the winner still waits
- AND only "OK" in the question skips the winner, because a skip is final

### Requirement: Days by hand are asked about
The panel SHALL ask before Give when the member got free days by hand since the challenge was made (or since its first day, when that is later).

#### Scenario: it was the reward
- WHEN the owner answers "Yes, it is done"
- THEN no day is added, the line says "7 free days given by hand.", and "Undo" brings it back

#### Scenario: the days have the word "medical"
- WHEN the owner gave 7 days with the reason that the form had picked, after the challenge was made
- THEN the panel asks all the same

#### Scenario: it was something else
- WHEN the owner answers "No"
- THEN the days are added

#### Scenario: Give all with one such member
- WHEN 3 winners wait and one of them got days by hand
- THEN 2 get the days, and the page says that one is left

#### Scenario: the records can not be read
- WHEN the internet fails before the question
- THEN nothing is given and the page says so

### Requirement: The owner sees how the count was made
The list of winners of a workout challenge SHALL show on how many days the workouts were.

#### Scenario: many workouts on few days
- WHEN a member logged 12 workouts on 4 days
- THEN the owner reads "12 workouts on 4 days"

#### Scenario: the same line months later
- WHEN the owner opens the list 100 days after the end
- THEN it still says "12 workouts on 4 days"

### Requirement: The copied list has names and results only
"Copy this list" SHALL copy the name of the challenge, its days, its goal, and each winner's name and result. Everything else about a winner SHALL stay on the page.

#### Scenario: the owner copies the list for the members' group
- WHEN the owner taps "Copy this list" on a challenge with winners
- THEN each line reads like "1. Aditi Rao, 12 workouts"
- AND the text has no mobile number, no plan, and not who waits, got the days or was skipped

#### Scenario: still works: the desk sees the number
- WHEN the owner opens the list of winners
- THEN the mobile number and the state of each winner are on the page, as before

### Requirement: The same workouts are not paid twice without a question
The panel SHALL ask before a workout offer and a challenge with free days run at the same time.

#### Scenario: a challenge beside an offer
- WHEN a workout offer runs and the owner starts a challenge with free days, by the form or by "Turn on"
- THEN the panel asks first, and "Cancel" starts nothing

#### Scenario: an offer beside a challenge
- WHEN a challenge with free days runs or is planned and the owner starts an offer
- THEN the panel asks first

#### Scenario: a challenge without free days
- WHEN the challenge gives no free days
- THEN there is no question

### Requirement: The owner types the numbers
The owner SHALL be able to give 0 to 365 free days for a goal that can be reached, and SHALL be asked one time before more than 30.

#### Scenario: 7 free days for 12 workouts
- WHEN the owner types 12 workouts, 31 days and 7 free days
- THEN the challenge starts with these numbers, without a question

#### Scenario: a big number
- WHEN the owner types 45 free days and saves
- THEN the panel asks "Each member with a gym membership who reaches the goal gets 45 (forty-five) free days. Is that right?", and "Cancel" saves nothing

#### Scenario: the edges
- WHEN the owner types 365 free days, and then 366
- THEN 365 is saved after the question, and 366 is refused with the reason

#### Scenario: a goal nobody can reach
- WHEN the owner types 22 workouts for 7 days
- THEN the panel and the server refuse it, and the panel says that 21 is the most

#### Scenario: more than 60 free days in an app of today
- WHEN a member with 0.87.0 reaches the goal of a challenge with 100 free days
- THEN the app says that the goal is reached and names no number

#### Scenario: 100 free days are given
- WHEN the owner gives 100 free days to a winner
- THEN the plan ends 100 days later, one time

### Requirement: A challenge can start in the past
The owner SHALL be able to start a challenge up to 21 days back, and the workouts since that day SHALL count.

#### Scenario: from 30 December
- WHEN the owner saves on 20 January a challenge from 30 December to 29 January
- THEN it runs at once, a workout of 30 December counts, and the panel said "Workouts since 30 Dec count" before the save

#### Scenario: one day too far
- WHEN the first day is 22 days back
- THEN the panel and the server refuse it

#### Scenario: it would be over already
- WHEN the last day is before today
- THEN it is refused

#### Scenario: a finished challenge used the days
- WHEN a finished challenge ran on one of the days
- THEN the new one is refused, and the panel names the first free day

### Requirement: A running challenge can be replaced in one step
The owner SHALL be able to end the running challenge and start a new one in one step, and SHALL see before it what happens to the members in the old one.

#### Scenario: what the owner sees first
- WHEN 9 members take part, 2 reached the old goal of 3 free days, and the owner opens "Replace this challenge"
- THEN the form says that the old one ends, that 9 take part, and that 2 do not get its 3 free days

#### Scenario: replaced with a later one in the way
- WHEN the new one runs until 29 January, a later one is 22 January to 4 February, and the owner keeps "Move the later challenge"
- THEN the old one is ended, the new one runs, and the later one is 6 February to 19 February, and the form says why it does not start on 30 January

#### Scenario: the winners still see their free days before the moved one starts
- WHEN the new one ended on 29 January and the later one was moved
- THEN no other challenge runs from 30 January to 5 February, so the app shows the finished one and its free days on those 7 days

#### Scenario: the later one is cancelled
- WHEN the owner picks "Cancel the later challenge"
- THEN the later one is cancelled, and nothing else is

#### Scenario: a refusal changes nothing
- WHEN the server refuses the new challenge
- THEN the old one still runs and the later one has its old days

#### Scenario: two taps, two devices
- WHEN Replace is sent two times
- THEN there is one new challenge, and the second answer changes nothing

#### Scenario: a later challenge was added on another device
- WHEN the later ones in the way are not the ones the owner saw
- THEN nothing changes and the panel says to look again

#### Scenario: the member sees the new challenge
- WHEN the running challenge was replaced
- THEN each member with the app gets one message, and the card shows the new goal with the workouts since the new first day

#### Scenario: a member who had reached the old goal
- WHEN 2 members had reached the goal of the challenge that is replaced
- THEN these 2, and nobody else, get one message that it was ended and that their workouts count in the new one

#### Scenario: the answer is lost
- WHEN Replace worked and the internet failed before the answer
- THEN the page shows the new challenge as saved, and a second tap makes no second one

#### Scenario: a moved challenge far ahead is changed
- WHEN a later challenge was moved to 70 days ahead and the owner changes only its goal
- THEN it is saved

#### Scenario: a new challenge while one runs
- WHEN the owner uses "New challenge" on days of the running one
- THEN the form offers "Replace" and does not only refuse

#### Scenario: the desk and the trainer
- WHEN the desk or a trainer opens Challenges or calls the function
- THEN there is no Replace button, and the server refuses the call

### Requirement: Older parts keep working
Every member app since 0.87.0 and the panel of before SHALL work with the new server, and the new panel SHALL work with the server of before.

#### Scenario: still works: the new panel before the file
- WHEN the panel is live and 0236 or 0237 is not
- THEN Challenges and Today work as before, with the limits of before and no Replace button

#### Scenario: still works: a visits challenge
- WHEN a visits challenge runs
- THEN each number is the same as before

#### Scenario: still works: the leaderboard
- WHEN a member opens the leaderboard
- THEN ranks and numbers are as before

#### Scenario: still works: a reinstall joins up
- WHEN a member joins again
- THEN there is one entry, and no new bell line

#### Scenario: still works: give, skip and mark
- WHEN the owner gives, skips or marks a winner as before
- THEN the plan, the note and the message are as before

#### Scenario: still works: the workout offer
- WHEN a gym runs a workout offer
- THEN counting, giving and the reward line on Today are as before

#### Scenario: still works: the other alerts
- WHEN another alert is made
- THEN it shows, rings and closes as before

#### Scenario: still works: turn on, change, turn off
- WHEN the owner uses a ready-made challenge or the form
- THEN it works as before

#### Scenario: still works: the other lines of Today
- WHEN Today shows other jobs
- THEN their order, words and buttons are as before

#### Scenario: still works: leaving deletes the numbers
- WHEN a member leaves the gym
- THEN the days are deleted

#### Scenario: still works: the 62-day clean-up
- WHEN a day is older than 62 days
- THEN it is deleted, also when the phone does not send it any more

#### Scenario: still works: the prize messages
- WHEN the owner gives the days to many winners on one day
- THEN each winner gets one message with a pop-up, and the 10 messages of the gym stay free

#### Scenario: still works: the message about a new challenge
- WHEN the owner starts a challenge without a replace
- THEN each member with the app gets one message, as before

#### Scenario: still works: a pause request
- WHEN a member has an open pause request and gets challenge days
- THEN the request still waits, and Approve still gives the pause
