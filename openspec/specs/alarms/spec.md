# alarms Specification

## Purpose

TBD - created by archiving change payment-answer-is-told. Update Purpose after archive.

## Requirements

### Requirement: The owner is told what MettleUp answered to a payment
When MettleUp confirms a payment for the gym plan, or says that it could not, each owner of that gym SHALL get one line in the bell, and a pop-up at once where alerts are on. Nobody else SHALL get it.

#### Scenario: confirmed
- WHEN HQ confirms a payment of ₹1,499
- THEN the owner's bell says "MettleUp confirmed your payment of ₹1,499 for Pro. Your plan is paid until <date>." as news, and the pop-up has the title "Your MettleUp plan payment"

#### Scenario: could not be confirmed
- WHEN HQ says that it could not confirm the payment
- THEN the owner's bell shows it under "Do now" with "See why", which opens Pay MettleUp with the reason, and it counts until the owner sends a payment again or takes it away, for 30 days at most (the bell keeps 30 days)

#### Scenario: corrected already
- WHEN HQ refuses a wrong reference and the owner sent a later payment that waits or is confirmed
- THEN no line comes for the wrong one

#### Scenario: the page is open
- WHEN MettleUp answers while Pay MettleUp is on the screen, and the owner comes back to it or taps "See why"
- THEN the page shows the answer without a reload

#### Scenario: sent again
- WHEN the owner sends the payment details again
- THEN the refused line is in History as done

#### Scenario: the desk and the trainer
- WHEN HQ answers
- THEN the desk and the trainer see no line and get no pop-up

#### Scenario: the alert cannot be made
- WHEN the alert fails
- THEN the answer of HQ is saved, and the failure is written down for HQ

#### Scenario: still works: the answer of HQ is saved
- WHEN HQ confirms or refuses a payment
- THEN the plan, the date and the status are as before

#### Scenario: still works: other alerts
- WHEN another alert comes
- THEN its title, its place in the bell and its people are as before

#### Scenario: still works: Pay MettleUp page
- WHEN the owner opens Pay MettleUp
- THEN the page shows the same steps, prices and payments as before

### Requirement: The AI Assistant says when a message goes out
When an owner confirms a message with a time, the AI Assistant SHALL say when it goes out, and SHALL NOT say that it was sent.

#### Scenario: a message for later
- WHEN the owner confirms a message for tomorrow at 8:00 am
- THEN the card says "Goes out <day>, 8:00 am to <n> in the app."

#### Scenario: members without the app
- WHEN some members of the group do not have the app
- THEN the card has the WhatsApp button, and says that on the day it is in Messages & offers, under “Sent in the app”; for a group, on this phone or computer only

#### Scenario: still works: message sent now
- WHEN the owner confirms a message without a time
- THEN the card says "Sent to <n> in the app." as before

### Requirement: A lost connection does not take an AI credit for nothing
The AI Assistant MUST finish a task that is paid already without a new credit, when the owner tries the same card again.

#### Scenario: the internet drops while it saves
- WHEN the credit is taken, the save fails, and the credit cannot be given back
- THEN the card says that the next try will not use another credit
- AND the next try saves the work and takes no credit

#### Scenario: the answer of the payment was lost
- WHEN the server took the credit but its answer did not arrive, and the owner tries again
- THEN the work is saved, and the card does not say "This was done already."

#### Scenario: still works: AI task saved once
- WHEN the owner confirms a task with good internet, or taps two times
- THEN one credit is taken and the work is saved one time, as before

### Requirement: Aakash is told when a part of MettleUp stops
HQ SHALL ask the website, the gym panel, the gym server, the member sign-in and the join page every 10 minutes from its own timer, and SHALL email Aakash when one of them does not answer. It SHALL count each part alone.

#### Scenario: a part stops
- WHEN one part gives no good answer in 2 checks in a row, each asked twice
- THEN one email names the part, since when, and what to tell Claude

#### Scenario: the join page opens but cannot find gyms
- WHEN the page behind a gym's QR code opens, but the gym server gives it no answer
- THEN the join page counts as bad

#### Scenario: a part that fails now and then
- WHEN 3 of the 6 newest checks of a part are bad, but never 2 in a row
- THEN the "is down" email goes at the third bad one

#### Scenario: two parts, one bad check each
- WHEN the website fails in one check and the gym server in the next
- THEN no email goes

#### Scenario: one bad check only
- WHEN one check is bad and the next 6 are good
- THEN no email goes and the entry is gone

#### Scenario: a slow first answer
- WHEN the first ask fails and the second, 5 seconds later, is good
- THEN the check counts as good

#### Scenario: a big fault after a small one
- WHEN the member sign-in was told as down at 09:00 and the gym panel stops at 10:00
- THEN a new email about the gym panel goes after its second bad check

#### Scenario: it stays broken
- WHEN a part is still down 24 hours after its email
- THEN one reminder goes, not one every 10 minutes

#### Scenario: it works again
- WHEN a part is good in 2 checks in a row after its email
- THEN one email says that it works again and how long it was down, counted to the first good check

#### Scenario: a second stop in the evening
- WHEN a part stops again more than 2 hours after its "is down" email
- THEN a new email goes after its second bad check

#### Scenario: a second stop within 2 hours
- WHEN a part stops again within 2 hours of its "is down" email and stays bad
- THEN the new email goes at the first check after the 2 hours

#### Scenario: the email could not be sent
- WHEN Cloudflare refuses the email
- THEN the next check with the same result tries again

#### Scenario: KV does not answer
- WHEN the entry cannot be read or written
- THEN no email goes, one log line says why, and the pop-ups still go

#### Scenario: the gym server hangs
- WHEN a call to the gym server before the pop-ups never answers
- THEN the check starts 20 seconds after the run began

#### Scenario: a test by hand
- WHEN the entry is `{ "test": true }`
- THEN two emails with "TEST: " go once, and the entry is gone

#### Scenario: still works: the pop-ups of the same minute
- WHEN the check runs in the same minute as the pop-ups
- THEN the pop-ups go first and never more than the free number of calls is used

#### Scenario: still works: the read log
- WHEN a minute that ends in 3 comes
- THEN the read log runs as before and the outage check does not

#### Scenario: still works: the WhatsApp alarm
- WHEN its switch is not "off" and a minute that ends in 5 comes
- THEN the WhatsApp alarm runs as before

#### Scenario: still works: the nightly backup's status
- WHEN the outage entry is in the same store as the backup's entries
- THEN /backup/status answers as before

#### Scenario: still works: GitHub's outage issue
- WHEN GitHub's watch runs by its timer and a part is down
- THEN it opens its issue as before, with true words about how often it runs

#### Scenario: still works: the public read gives no gym
- WHEN the check asks the gym server with the public key
- THEN the answer is an empty list, with no gym and no member

### Requirement: A job that fails in silence is written down and told
When the gym server hides an error so that a save can go on, it SHALL write down the name of the job and the error code, and nothing about a gym or a person. HQ SHALL show it and SHALL email Aakash at most once a day about it.

#### Scenario: an alert cannot be made
- WHEN a member joins and the bell alert fails
- THEN the member is in, one row holds "_alert" and its code, and HQ shows a line within an hour

#### Scenario: many failures
- WHEN the same job fails hundreds of times in an hour
- THEN at most 200 rows an hour are written for that job, another job still gets its row, no save waits for another, and one email goes that day

#### Scenario: a later database file forgets the line
- WHEN a new file replaces one of these functions without the call
- THEN the database test goes red and names the function

#### Scenario: no failure any more
- WHEN 48 hours went by after the last one
- THEN the line in HQ is gone

#### Scenario: still works: the save goes through
- WHEN an alert fails while a person saves something
- THEN the save is there, as before

#### Scenario: still works: alerts come as before
- WHEN nothing fails
- THEN each bell alert and pop-up is made with the same words, and no row is written

#### Scenario: still works: storage line
- WHEN the hourly look runs
- THEN HQ shows the same storage lines as before

### Requirement: Aakash is told when pop-ups to phones stop
HQ SHALL tell Aakash when no pop-up can leave for 10 minutes because of our key or of Google, with one email each time it starts.

#### Scenario: Google refuses the key
- WHEN Google gives no pass, and still none 10 minutes later
- THEN HQ shows a red line with the time and the reason, and one email goes

#### Scenario: one bad minute
- WHEN Google fails for one minute
- THEN nothing is told

#### Scenario: it works again
- WHEN the pass comes again
- THEN the red line is gone, at the latest 55 minutes later

#### Scenario: Google takes the key but sends nothing
- WHEN Google refuses our key for pop-ups two times, in the every-minute run or in the one that a message starts at once
- THEN he is told, and only a pop-up that left ends it

#### Scenario: still works: help question email
- WHEN a gym asks for help
- THEN the email goes with the same words as before

### Requirement: Aakash is told when somebody waits and HQ is closed
HQ SHALL look every 10 minutes at the things that wait in "Needs you" and SHALL email Aakash when there is more of a kind than he was told. The email SHALL hold counts only.

#### Scenario: a gym asks for help
- WHEN a help question comes in at 11:30
- THEN one email says "1 help question waiting for your reply" with a link to HQ, and no name, number or question

#### Scenario: more within the hour
- WHEN two more things come in within an hour after an email
- THEN they come together in one email when the hour is over

#### Scenario: at night
- WHEN something comes in at 22:30
- THEN the email goes at about 8:07 the next morning

#### Scenario: answered, then a new one
- WHEN he answers the question and later another one comes in
- THEN a new email goes

#### Scenario: a new gym
- WHEN a gym starts that no test robot made
- THEN one email says "1 new gym to check", also when old gyms were deleted in the same hour

#### Scenario: test robots
- WHEN the test robots make gyms or ask their test question
- THEN no email goes

#### Scenario: feedback to read
- WHEN only new feedback comes in
- THEN no email goes, and it stands as a line in the next one

#### Scenario: a part cannot be read
- WHEN the gym server does not answer
- THEN the other parts still go, and nothing is told two times

#### Scenario: the email could not be sent
- WHEN Cloudflare refuses the email
- THEN the next look tries again

#### Scenario: still works: pop-ups go first
- WHEN the look falls in a minute with pop-ups
- THEN the pop-ups go out before it

#### Scenario: still works: storage line
- WHEN the hourly storage job runs
- THEN HQ shows the same storage lines as before

#### Scenario: still works: Needs you
- WHEN HQ is open and something new comes in
- THEN the sound, the pop-up and the number on the menu come as before
