## ADDED Requirements

### Requirement: The sign-in page can ask MettleUp for a call
The panel SHALL let a person who is not signed in ask for a call, with the gym's name, a mobile number and the best time.

#### Scenario: still works: the WhatsApp way
- **WHEN** an owner taps "Forgot your PIN?" and "Verify with WhatsApp"
- **THEN** it works as before, and the button for a call is not in the way

#### Scenario: an owner with no way in asks for a call
- **WHEN** an owner taps "Can’t use WhatsApp? Other ways back in", then "Ask MettleUp to call me", fills the boxes and taps "Send"
- **THEN** the page says "We got your request. We will call you.", the time they chose, and that we first call the saved number, and HQ holds one new request

#### Scenario: the number is there already
- **WHEN** the owner typed the number on the sign-in page before
- **THEN** the box "Your mobile number" holds it

#### Scenario: WhatsApp is switched off
- **WHEN** the owner taps "Forgot your PIN?"
- **THEN** the button shows at once among the other ways

#### Scenario: the login was not used for 90 days
- **WHEN** the page says that the login was not used for 90 days
- **THEN** it keeps its words and has no such button, because that number can belong to a new person

#### Scenario: a box is empty or wrong
- **WHEN** the gym's name is empty or the number has not 10 digits
- **THEN** the words stand under that box and nothing is sent

#### Scenario: Enter in a box
- **WHEN** the person presses Enter in one of these boxes
- **THEN** this request is sent, and no WhatsApp message is asked for

#### Scenario: no internet
- **WHEN** no clear answer comes back
- **THEN** the page says that we could not confirm it, keeps what they typed, and names the email address; "Send" again makes no second request

#### Scenario: Hinglish
- **WHEN** the page is in Hinglish
- **THEN** every word of the button, the boxes and the answers is in Hinglish

### Requirement: A request is saved, a script is stopped
The server SHALL save each real request without a sign-in, and SHALL never say whether a number has a gym.

#### Scenario: any number gets the same answer
- **WHEN** a request comes with a number of a real owner, and one with an unknown number
- **THEN** both answers are the same

#### Scenario: the same request two times
- **WHEN** the same request comes again within 24 hours and is still open
- **THEN** the answer is "saved" and there is one row

#### Scenario: too many from one address
- **WHEN** an 11th different request comes from one address in 24 hours
- **THEN** it is refused with words that name the email address

#### Scenario: a typed text cannot make a line of its own
- **WHEN** the gym's name holds a line break and "Number: 9999999999"
- **THEN** HQ still reads the real number

#### Scenario: still works: help and feedback
- **WHEN** requests for a call are saved
- **THEN** the limits and counts of help and feedback do not change

### Requirement: HQ shows the request first and names the saved number
HQ SHALL show the open requests on top of "Needs you" and SHALL say if the typed number is the saved number of a gym owner.

#### Scenario: a request waits
- **WHEN** one request is open
- **THEN** "Needs you" starts with "Call 1 person who cannot sign in"; a tap opens the card

#### Scenario: the number is the owner's
- **WHEN** the typed number is the owner number of a gym
- **THEN** the card names the owner and the gym, and opens that gym

#### Scenario: a flood from many addresses
- **WHEN** 100 requests came in 24 hours and an address asks for the first time
- **THEN** its request is saved

#### Scenario: the number is not a first owner's number
- **WHEN** no gym has it as the number of its first owner
- **THEN** the card says to look at all owners of the gym and to call only a number that is saved there

#### Scenario: another number is given
- **WHEN** the request holds a second number
- **THEN** the card says that anybody can type it, and it is no link to call

#### Scenario: done
- **WHEN** Aakash taps "Done" or "Not real"
- **THEN** the line goes away from "Needs you" and from the number on the menu

#### Scenario: a wrong tap
- **WHEN** Aakash taps "Put it back" on a closed card
- **THEN** the request waits again and stands on "Needs you"

#### Scenario: HQ is closed
- **WHEN** a new request comes and HQ is closed
- **THEN** the email of HQ names it, under the same hours and limit as the other lines

#### Scenario: still works: the other lines
- **WHEN** a help question, a demo request, a payment or a new gym waits
- **THEN** its line, count and email are as before; a request for a call is not also counted as feedback

#### Scenario: still works: the email of HQ
- **WHEN** a help question or a demo request waits and nobody asks for a call
- **THEN** the email of HQ has the same words, hours and limit as before

#### Scenario: still works: the nightly clean-up
- **WHEN** the nightly clean-up runs
- **THEN** feedback goes after 1 year and demo requests without a deal after 12 months, as before

#### Scenario: still works: the help article
- **WHEN** a person opens "Forgot your PIN" in Help
- **THEN** it still names WhatsApp, the 90 days and the sign-in code, and now also "Ask MettleUp to call me"

#### Scenario: after 30 days
- **WHEN** a request is older than 30 days
- **THEN** the nightly clean-up deletes it; feedback stays 1 year
