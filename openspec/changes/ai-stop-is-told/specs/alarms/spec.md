# alarms (delta: ai-stop-is-told)

User states (new, returning, signed out, offline and so on) do not apply: only Aakash sees a change.

## ADDED Requirements

### Requirement: Aakash is told when the AI service stops
The server SHALL count how real questions to the AI end, and HQ SHALL tell Aakash when one part (the AI Assistant or Help) stops, without a test question.

#### Scenario: the AI stops
- WHEN since the last good answer of one part 2 questions failed because of the key, the credit or the model, or 5 of any cause over 10 minutes or more, in 2 looks in a row
- THEN one email and one alert go, with the part that stopped, the time of the first failed question, who feels it, the cause and the next step

#### Scenario: one key stops and the other part still answers
- WHEN the AI Assistant and Help have keys of their own, and only one key is refused
- THEN the email names that part, although the other part gets good answers

#### Scenario: both parts use one key and it stops
- WHEN the key is refused
- THEN one email names both parts, not two emails, and a good answer of either ends the key, the credit and the model for both

#### Scenario: the other part stops too
- WHEN he was told of one part, and the other stops with another cause or because of its own key
- THEN a new email goes, at most once in 24 hours for each part and cause

#### Scenario: the same fault of the service reaches the other part
- WHEN he was told of one part, and the other stops with the same cause and it is not the key
- THEN no second email goes, and the line in HQ names both

#### Scenario: the model was retired
- WHEN the service answers 404
- THEN the cause is the model, and the next step is "Tell Claude: ai alarm, model"

#### Scenario: no key is set
- WHEN there is no key at all
- THEN nothing is counted, because the AI is switched off on purpose

#### Scenario: a few failures
- WHEN one question failed because of the key, or 4 because the service was busy
- THEN nothing is sent

#### Scenario: one bad minute
- WHEN 5 questions or more fail because the service is busy or down, all within less than 10 minutes, and no other fails
- THEN nothing is sent

#### Scenario: by night
- WHEN the service is busy or down between 10 pm and 8 am
- THEN the email goes and says to look in the morning, and no phone rings; for the key, the credit and the model the phone rings

#### Scenario: something between us and the service refuses
- WHEN a 403 is not of the type permission_error
- THEN the cause is "down", not the key

#### Scenario: one bad look only
- WHEN one look is bad and the next is good
- THEN nothing is sent

#### Scenario: not a failure of the service
- WHEN the AI answers in a form that we cannot use, does not accept the form of our request, or is not asked because of a limit
- THEN it counts neither as a failure nor as a good answer

#### Scenario: the credit is used up
- WHEN the service refuses because the credit or a spending limit is used up
- THEN the email says that only Aakash can repair it, and where

#### Scenario: the cause becomes one that somebody must repair
- WHEN he was told of "busy" or "down" and the cause of that part is now the key, the credit or the model
- THEN its email goes at the next look, at most once in 24 hours for each cause

#### Scenario: it stays stopped
- WHEN 24 hours are over since the last email
- THEN one reminder goes, and it says so when no question failed since the email before it

#### Scenario: it works again
- WHEN each part that had stopped got a good answer and no question of it failed after that, in 2 looks that follow each other
- THEN one email names the parts that work again and how long it was broken

#### Scenario: one part works again and the other does not
- WHEN he was told of both, and only one got a good answer
- THEN no "works again" goes, and the line in HQ names the part that is still stopped

#### Scenario: nobody asks after the alarm
- WHEN no good answer came, or the counts cannot be read
- THEN no "works again" goes

#### Scenario: stopped again on the same day
- WHEN the same cause comes back within 24 hours of its email
- THEN HQ shows the line and no second email goes

#### Scenario: the email does not go
- WHEN the store refuses the entry, or the email is not taken
- THEN no email repeats every 10 minutes, and a refused one is tried again at the next look

#### Scenario: HQ shows it
- WHEN the AI is stopped
- THEN the bar on every page and "Needs you" show one red line, and the number in the menu counts it; with no stop there is no line

#### Scenario: a normal day
- WHEN the AI answers
- THEN no row and no entry changes

#### Scenario: switched off
- WHEN AI_ALARM is "off"
- THEN HQ does not look and shows no line

#### Scenario: a test by hand
- WHEN the entry is set by hand with test: true
- THEN the real words go once with "TEST: " and the entry is gone

#### Scenario: no words of a person
- WHEN a question fails or cannot be counted
- THEN no log line, row, entry or email holds the question, a name or a number

#### Scenario: still works: a question in Help
- WHEN the count is slow or fails
- THEN the person gets the same answer, with no wait for it

#### Scenario: still works: the AI Assistant
- WHEN an owner asks, rewrites or makes a plan
- THEN the answers, the refusals and the questions given back are as before

#### Scenario: still works: the monthly limit
- WHEN failures of the service are counted
- THEN the month rows and the limit of trial gyms are as before

#### Scenario: still works: the pop-ups of the same minute
- WHEN the AI alarm runs
- THEN it runs after the pop-ups and leaves room for them

#### Scenario: still works: the WhatsApp alarm
- WHEN WhatsApp stops
- THEN its emails, alerts and lines are as before

#### Scenario: still works: the other lines
- WHEN the AI is stopped
- THEN the other lines of "Needs you" stay as they are
