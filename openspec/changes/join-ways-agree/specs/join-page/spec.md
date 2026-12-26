# join-page

## ADDED Requirements

### Requirement: Each way to the join page shows what the join page can do
The gym link and the gym's web page SHALL show "Become a member" exactly when the join page has a plan or a free trial to pick.

#### Scenario: only a free trial
- **WHEN** a person opens the gym link of a gym with a free trial and no plan
- **THEN** "Become a member" is there and opens the form

#### Scenario: nothing to pick
- **WHEN** a person opens the web page of a gym with no plan and no free trial
- **THEN** there is no "Become a member" button, and "Ask a question" is there

#### Scenario: the gym server gives no answer
- **WHEN** the question about the plans fails
- **THEN** the web page is as before

#### Scenario: still works: a gym with plans
- **WHEN** a person opens the web page or the gym link of a gym with plans
- **THEN** "Become a member" is there, and no second question goes to the gym server for the web page

#### Scenario: still works: paused gym
- **WHEN** the gym is paused
- **THEN** no page shows "Become a member"

#### Scenario: the owner of a gym with only a free trial
- **WHEN** the gym has a free trial and no plan
- **THEN** the panel shows the join link, the poster and the free trial switch

#### Scenario: the trial has just been switched on
- **WHEN** the join page said "no" and the owner switches the free trial on
- **THEN** the join page shows the form within 30 seconds

### Requirement: The join page says the true reason
The join page SHALL name the missing internet and the expired verification as the reason.

#### Scenario: no internet after WhatsApp
- **WHEN** the phone has no internet 20 seconds after the person came back from WhatsApp
- **THEN** the page says "Your phone has no internet right now" and that a sent message does not have to go again, and no button asks to send again; when the internet is back the page asks at once and stays quiet for 20 seconds

#### Scenario: the 10 minutes end with no internet
- **WHEN** the code ends while the phone has no internet, and the internet comes back within 5 minutes
- **THEN** the page asks one more time and takes a message that came in time

#### Scenario: the verification has expired
- **WHEN** the person taps Next or Send with a verification that is too old
- **THEN** the page says "Your verification has expired. Please verify your number with WhatsApp again.", in Hindi with the same meaning

#### Scenario: a wrong link
- **WHEN** a person opens a link with a wrong code
- **THEN** "This gym link does not work." stands there one time, with "Ask the gym for a new link."

#### Scenario: a dark page
- **WHEN** the phone is in dark mode and the gym has a dark colour
- **THEN** the words that are links have a contrast of 4.5 to 1 or more

### Requirement: The member website gives an iPhone only the iPhone way
mettleup.fit SHALL not show Google Play words or steps on an iPhone or iPad.

#### Scenario: iPhone
- **WHEN** a person opens mettleup.fit on an iPhone
- **THEN** the TestFlight note with its link is there, and no Google Play line, step or button

#### Scenario: still works: Android and computer
- **WHEN** a person opens mettleup.fit on an Android phone or a computer
- **THEN** all is as before
