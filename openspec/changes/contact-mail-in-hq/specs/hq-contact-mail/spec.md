## ADDED Requirements

### Requirement: Mail to contact@ goes to Gmail (today)
Cloudflare SHALL pass each email to contact@mettleup.fit on to the owner's Gmail. When Gmail refuses for a time, only the sender's server tries again.

#### Scenario: still works: the copy in Gmail
- **WHEN** an email with a file of 3 MB comes in
- **THEN** Gmail gets the whole email with the whole file, once

### Requirement: Each email is saved, passed on, and then read
The mail Worker SHALL save sender and subject first, then forward the email, then fill in the text. It SHALL never answer or refuse an email by itself.

An email has no user state: signed in, verified, paused and the like make no difference. Offline and slow network are the "again" scenarios.

#### Scenario: an email comes in
- **WHEN** a person writes to contact@mettleup.fit
- **THEN** HQ has sender, subject and text, and Gmail has the copy

#### Scenario: Gmail refuses
- **WHEN** the forward fails
- **THEN** HQ has sender, subject and text, the card says "Gmail has not taken the copy yet. Files are only in that copy.", and the sender's server gets a temporary error with our own words, never those of Gmail

#### Scenario: a final error stops the plan
- **WHEN** the live test on hq-check@mettleup.fit shows that a stopped run gives the sender a final error (5xx)
- **THEN** the rule of contact@mettleup.fit is not changed

#### Scenario: the same email comes again
- **WHEN** the sender's server sends the same email again, also in the same second
- **THEN** there is one row and one alert, and after "copy sent" no second forward, also when a limit was reached in between

#### Scenario: two different emails with one Message-ID
- **WHEN** a second email has the same Message-ID and another subject
- **THEN** both are saved

#### Scenario: saving fails
- **WHEN** the database gives an error or no answer within 5 seconds
- **THEN** the email is forwarded, the sender gets no error, and the log says "not saved" without an address or a word of the email

#### Scenario: the text cannot be read
- **WHEN** reading fails or the run is stopped after the copy was sent
- **THEN** the row stays with sender, subject and its kind, and the card says "HQ has no text of this email. It is in the copy in Gmail."

### Requirement: Only plain words are kept
The mail Worker SHALL keep plain text of at most 4,000 letters, never a file and never HTML, and SHALL switch off Cloudflare's own log line for each run.

#### Scenario: an email with only HTML
- **WHEN** the email has a script, a style and a link
- **THEN** HQ shows the words only, and nothing in them can be tapped

#### Scenario: a very big email
- **WHEN** an email of 10 MB comes in
- **THEN** at most its first 64 KB are read, and the run is not stopped for processor time

#### Scenario: a subject cannot make a line of its own
- **WHEN** the subject holds a line break and "Proven: yes"
- **THEN** the card still shows the real result

### Requirement: A sender is never called proven without proof
HQ SHALL show "Sender not proven" unless Cloudflare's own first result says `dmarc=pass` for the domain of the one address that the card shows. Robots and senders that failed the check SHALL not ring and SHALL not be hidden.

#### Scenario: a forged name that passes another check
- **WHEN** the From header names a gym owner and only the envelope of another domain passes
- **THEN** the email rings, and the card says "Sender not proven"

#### Scenario: a second address in the From header
- **WHEN** the From header holds an owner's address in round brackets, or two different addresses
- **THEN** the address in brackets is never shown as the sender, and an email with two addresses is "Sender not proven"

#### Scenario: a hostile header
- **WHEN** a header holds thousands of quote marks or brackets that never close
- **THEN** it is read in one pass, and the email is saved and passed on as any other

#### Scenario: the sender failed the check
- **WHEN** Cloudflare's result says that the check failed
- **THEN** the email stands in the quiet line, with no sound, no pop-up and no part in the red number

#### Scenario: a false check result
- **WHEN** the email carries a second result header that says "pass"
- **THEN** it does not count

#### Scenario: a robot
- **WHEN** a bounce message, an automatic answer or an email from a no-reply address comes in, readable or not
- **THEN** it stands in the quiet line, the card has no "Answer", and nothing is sent back

### Requirement: A flood does not fill HQ or the database
The mail Worker SHALL count and save in one step, with limits for one address, one domain, one day and in all, apart for persons and for others. The forward SHALL go on.

#### Scenario: too many from one address or domain
- **WHEN** the 11th email of one envelope address or the 21st of one own domain comes in 24 hours
- **THEN** it is only forwarded, and an email of another sender is saved

#### Scenario: forged emails in the name of an owner
- **WHEN** 20 emails with an owner's address in the From header came from another envelope address
- **THEN** the real owner's email is saved and rings

#### Scenario: a flood of quiet emails
- **WHEN** 50 emails of robots or failed senders came in 24 hours
- **THEN** the next one is not saved, and an email of a person is saved and rings

#### Scenario: HQ is full
- **WHEN** 200 emails of persons came in 24 hours, 400 wait, or HQ keeps 3,000 emails or 4 million letters
- **THEN** within 10 minutes "Needs you" shows "HQ can take no more emails now. New ones may be only in Gmail. Delete some to make room.", and the email of HQ says it one time, not at night

#### Scenario: closed emails take no place
- **WHEN** 399 emails of persons wait and 1,000 are closed
- **THEN** the next one is saved

#### Scenario: a long list
- **WHEN** HQ keeps more than 500 emails
- **THEN** the list shows 500, waiting ones of persons first, and says "Showing the first 500 emails."

#### Scenario: HQ open the whole day
- **WHEN** HQ keeps 3,000 emails and is open
- **THEN** one look at "Needs you" reads the waiting ones only, and all of them at most one time in 10 minutes

### Requirement: The owner sees, answers and closes an email in HQ
HQ SHALL show each open email under "Needs you" within 60 seconds while HQ is open.

#### Scenario: HQ is open
- **WHEN** an email of a person comes in
- **THEN** "Needs you" shows "Answer 1 email to contact@mettleup.fit" after the calls, with the sound and the pop-up, and a tap opens the card

#### Scenario: HQ is closed
- **WHEN** an email of a person comes in and HQ is closed
- **THEN** the email of HQ names the count, under its hours and its one-hour limit, without sender or subject

#### Scenario: a request for a call does not wait for the hour
- **WHEN** the email of HQ went out 10 minutes ago for an email and an owner now asks for a call
- **THEN** the next look sends one more, but not from 10 pm to 8 am

#### Scenario: the owner answers
- **WHEN** he taps "Answer" on an email with the subject "Refund"
- **THEN** his mail program opens with one answer address and "Re: Refund", and the card stays open

#### Scenario: the answer goes to another address
- **WHEN** the email asks for answers at another address
- **THEN** the card says so before he taps "Answer"

#### Scenario: no good address
- **WHEN** the answer address is empty or like "a%40x.com%2Cb@y.com"
- **THEN** there is no "Answer", and the card says "This email has no address to answer to."

#### Scenario: done, and a wrong tap
- **WHEN** he taps "Done" or "Not real", and then "Put it back"
- **THEN** the line and the red number go down, and then up again

#### Scenario: a person asks us to delete their email
- **WHEN** he taps "Delete" and says yes
- **THEN** the row is gone, and only an email can be deleted this way

#### Scenario: a count cannot be read
- **WHEN** the count of emails cannot be read
- **THEN** "Needs you" says that one part could not be counted

### Requirement: Emails go away in time, and the privacy page says it
HQ SHALL delete emails after 1 year, robots 30 days after they came, and "Not real" ones 30 days after the tap.

#### Scenario: an old email marked "Not real"
- **WHEN** an email of 60 days ago is marked "Not real"
- **THEN** it is there for 30 more days and can be put back

#### Scenario: nobody looked
- **WHEN** the clean-up runs on day 31
- **THEN** robots are gone, and an unread email of a person or a failed sender is still there, until 1 year

#### Scenario: the privacy page
- **WHEN** a person opens the privacy page in English or Hindi before the rule of contact@ is changed
- **THEN** it says what we keep of an email, where, and for how long

### Requirement: The neighbours stay as they are
The change SHALL not alter other parts of HQ, the panel or the member app.

#### Scenario: still works: the other lines and lists
- **WHEN** a call, a help question, a demo request, a payment, a new gym or feedback waits
- **THEN** its words, count and order are as before, and no email stands under "Everything", "New" or another status

#### Scenario: still works: the email of HQ
- **WHEN** a help question waits and nobody writes or asks for a call
- **THEN** the email of HQ comes at the same times as before

#### Scenario: still works: the nightly clean-up
- **WHEN** the clean-up runs
- **THEN** feedback goes after 1 year, requests for a call after 30 days, demo requests without a deal after 12 months

#### Scenario: still works: the nightly backup
- **WHEN** HQ keeps 3,000 emails with 4 million letters
- **THEN** the nightly copy of the web database is made, with all its tables

#### Scenario: still works: help and feedback
- **WHEN** 250 emails are saved in a day
- **THEN** the limits of help and feedback have not changed

#### Scenario: still works: sorting feedback
- **WHEN** the feedback scripts run
- **THEN** they show and mark feedback as before, and never an email

#### Scenario: still works: the deploy check
- **WHEN** the panel, HQ, the gate or the mail Worker is deployed
- **THEN** the check runs first, and an unknown name is refused

#### Scenario: still works: the terms question
- **WHEN** the privacy page has the new lines about emails and calls, and keeps its date of 21 Dec 2026
- **THEN** the member app asks nobody again, and it asks once when that date changes, as before

#### Scenario: the way back
- **WHEN** the rule of contact@ is set back to the old address
- **THEN** new emails go to Gmail as before, and saved ones stay in HQ
