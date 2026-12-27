# small-server-repairs Specification

## Purpose

Small rules of our servers: replies and their pop-ups, the Log of HQ, refused speech, the Razorpay check and short log lines.

## Requirements

### Requirement: The pop-up for a team reply can be tried again
HQ MUST keep the phone's address of a help question when the pop-up did not leave, MUST tell the team that it can be tried again, and MUST NOT save the same reply two times in a row.

#### Scenario: the push service fails for a moment
- WHEN the team sends a reply and the push service answers with a passing fault
- THEN the pop-up is sent once more in the same request

#### Scenario: the push service fails two times
- WHEN the second send fails too
- THEN the reply is saved, the phone's address stays, the words stay in the box, and HQ says that "Send reply" tries the pop-up again

#### Scenario: the same reply is sent again
- WHEN the team sends the same text again after that fault
- THEN the pop-up goes out, the member reads the reply once, the address is forgotten, and the Log says "Only the pop-up was tried again"

#### Scenario: two requests at the same moment
- WHEN two replies to one question are saved at the same moment
- THEN both replies are kept, and only one pop-up goes out

#### Scenario: the address is dead
- WHEN the push service says that the address does not exist
- THEN the address is forgotten, and HQ says that the app was probably removed from that phone

#### Scenario: HQ tells the team about the pop-up
- WHEN the push service took the pop-up
- THEN HQ says "Sent. We sent a pop-up to their phone."

#### Scenario: still works: the reply in the member app
- WHEN the team sends a second, different reply
- THEN the member reads both, in order

### Requirement: The Log of HQ says what really happened
HQ MUST write a line before each change in its web database, and MUST write a second line "Not saved" when that change was refused or failed.

#### Scenario: the row is gone
- WHEN the team changes a feedback message that does not exist any more
- THEN the Log has the line of the change and a line "Not saved: Changed a feedback status" with the reason in words

#### Scenario: the database fails
- WHEN an AI limit cannot be saved
- THEN the Log has a line that says that it was not saved, and HQ shows an error

#### Scenario: the Log does not answer
- WHEN the line cannot be written
- THEN nothing is changed

#### Scenario: a phone for the alarms
- WHEN a phone or a browser is not added to the alarms, or not taken off
- THEN the Log has a line "Not saved"

#### Scenario: still works: a change in HQ
- WHEN a change is saved
- THEN the Log has one line for it

### Requirement: An owner reads a refusal before speech is paid for
The voice route of the AI Assistant MUST look at the monthly limit, the pause, the owner's questions of the day and the gym's requests of the day before it calls the voice service, and MUST give the same answer as the text route.

#### Scenario: the gym is paused
- WHEN an owner of a paused gym speaks
- THEN the owner reads that AI answers are paused, the voice service is not called, and no spoken second is counted

#### Scenario: the monthly limit of trial gyms is reached
- WHEN an owner of a trial gym speaks after that
- THEN the owner reads that the assistant rests till next month, and the voice service is not called

#### Scenario: the requests of the day are used
- WHEN an owner speaks after the gym's last request of the day
- THEN the owner reads the day's limit, the voice service is not called, and no spoken second is counted

#### Scenario: nobody can say if the gym paid
- WHEN the gym server does not say if the gym paid
- THEN the owner is not refused by the monthly limit

#### Scenario: still works: an owner speaks
- WHEN an owner of a gym that is not paused and not over a limit speaks
- THEN the words come back, and no question of the day is used by the speech itself

#### Scenario: still works: an owner types
- WHEN an owner types a request
- THEN the checks and the words are the same as before

### Requirement: The server log keeps the status and a short code
The server MUST log only the service, the status and a short error code when a voice service or an AI refuses a call (the AI Assistant, Help, spoken feedback, the matching of an import, the chat on a gym page and the English helper of HQ), and when the gym server refuses the sign-in key of the AI Assistant.

#### Scenario: another service refuses a call
- WHEN the voice service or the AI answers with an error
- THEN the log has the status and the code or "none", and nothing else of the answer

#### Scenario: the gym server answers HQ with a broken page
- WHEN the gym server answers 502 with a page that is not JSON
- THEN HQ gets an error code, and the log has no letter of the page

#### Scenario: still works: spoken feedback
- WHEN a member speaks feedback and the voice service is busy
- THEN the member reads "Too many people are speaking right now. Wait a minute and try again."

### Requirement: The cloud check of Razorpay tries again after a limit
The check MUST end with 75 when Razorpay said "too many requests" (429), also when a call throws in the middle.

#### Scenario: a throw after a 429
- WHEN a call throws and a 429 was seen
- THEN the check ends with 75, and the cloud step tries again

#### Scenario: still works: a real fault in the Razorpay check
- WHEN a call throws and no 429 was seen
- THEN the check ends with 1, and the cloud step is red
