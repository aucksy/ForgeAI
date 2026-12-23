# alarms (delta: whatsapp-stop-is-told)

## ADDED Requirements

### Requirement: Aakash is told when WhatsApp stops
The server SHALL look every 10 minutes if WhatsApp messages reach it, and SHALL email Aakash when they stop, without WhatsApp and without GitHub's timer.

#### Scenario: people try and no message comes
- WHEN 5 different people started to verify after the last message that we heard, each 10 minutes ago or more
- THEN the second check in a row sends one email: WhatsApp stopped, no message since when, and what to do

#### Scenario: one bad check only
- WHEN one check is bad and the next is good
- THEN no email goes

#### Scenario: it stays broken
- WHEN it is still broken 24 hours after the last email
- THEN one reminder goes, not one every 10 minutes

#### Scenario: it works again
- WHEN a new message comes after the alarm "silent", or another fault is gone 2 checks in a row
- THEN one email says that it works again and how long it was broken, for "silent" counted from the last message

#### Scenario: it works again, but the replies are still broken
- WHEN people can verify again and MettleUp still cannot answer them in WhatsApp
- THEN the "works again" email says so in one more sentence

#### Scenario: the key for the replies is good again
- WHEN Meta takes the key 2 checks in a row and people can verify, also when Meta does not say how the number is
- THEN the replies line on HQ ends and the email "works again" goes

#### Scenario: nobody tries after the alarm
- WHEN the gym is quiet after the email and no new message came
- THEN no "works again" email goes

#### Scenario: replies stopped first, then everything
- WHEN the alarm for replies was sent and later messages stop to come
- THEN the email "WhatsApp stopped" goes too, with no wait

#### Scenario: the database does not answer
- WHEN the status cannot read the database
- THEN the alarm says that WhatsApp verifying stopped

#### Scenario: test robots
- WHEN the iPhone and Android tests start tries with a number of the reserved list and never send
- THEN no alarm

#### Scenario: a real person owns a number of the reserved list
- WHEN this person starts and sends the message with the code
- THEN the person is verified as everybody else

#### Scenario: tries from before the reserved list
- WHEN a try started before 24 Dec 2026, 06:00 India time
- THEN it is never counted

#### Scenario: broken, good and broken again on one day
- WHEN the same fault comes back within 24 hours of its last email
- THEN HQ shows the red line and no second pair of emails goes for it

#### Scenario: a different fault on the same day
- WHEN a different fault comes after "works again", within 24 hours of the first email
- THEN its own email goes

#### Scenario: HQ and the email name the same time
- WHEN no message comes
- THEN HQ's "since" is the time of the last message, as in the email

#### Scenario: two people do not send their message
- WHEN only 2 people started and none sent the message
- THEN no alarm

#### Scenario: a message from a wrong number
- WHEN messages come, but from another number, without the code, too late, or as a picture
- THEN no alarm, because messages do reach us

#### Scenario: a lost setting
- WHEN a secret or a setting for WhatsApp is missing
- THEN the email says that a setting is missing

#### Scenario: switched off on purpose
- WHEN PHONE_CODES is "off"
- THEN no alarm

#### Scenario: the email does not go
- WHEN the send fails
- THEN it is tried again 10 minutes later, HQ shows the red line, and GitHub's watch, which asks the panel itself, opens its issue

#### Scenario: Meta or our panel does not answer
- WHEN the check cannot know
- THEN nothing changes and no email goes

#### Scenario: a stranger reads the status address
- WHEN anybody opens /api/whatsapp/status many times
- THEN it shows no person, number or count, and for each Cloudflare place Meta is asked at most once in 5 minutes and the rows are read at most once in 60 seconds

#### Scenario: still works: verify with WhatsApp
- WHEN a member sends the message with the code
- THEN the member is verified as before

#### Scenario: still works: the pop-ups of the same minute
- WHEN the alarm check fails or is slow
- THEN members' pop-ups and staff alerts of that minute still go

#### Scenario: still works: the read log's red line
- WHEN the direct-read record fails
- THEN its red line shows as before, also beside the new one

#### Scenario: still works: the outage watch
- WHEN the panel does not have the new address yet
- THEN the watch raises no alarm for it

#### Scenario: the status address answers with a server error
- WHEN it answers 500 or more in all 3 tries of GitHub's watch
- THEN the watch opens its issue and says that we cannot see if messages still come
