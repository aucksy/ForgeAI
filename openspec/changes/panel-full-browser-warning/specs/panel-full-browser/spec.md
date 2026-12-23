# panel-full-browser

## ADDED Requirements

### Requirement: Waiting payments come first on a full device
While switch A is on, the panel SHALL keep payments, new members and check-ins that wait to be sent, and give up its offline copy of the gym when both do not fit.

#### Scenario: Baseline before this change (today)
- **WHEN** the browser has no room and the panel saves a new offline copy
- **THEN** the old copy is already deleted, the new one is not saved, and the screen says nothing

#### Scenario: A new copy does not fit
- **WHEN** switch A is on and the new offline copy does not fit
- **THEN** the older copy on the device stays and opens without internet

#### Scenario: A payment without internet does not fit
- **WHEN** switch A is on, the internet is down, and Sunita takes ₹1,500 on a full device
- **THEN** the offline copy gives way, the payment is kept with its receipt number, and it is marked "Waiting to send"

#### Scenario: Even that is not enough
- **WHEN** the payment does not fit after the offline copy gave way
- **THEN** the sheet stays open, says the payment was not saved, and no receipt number is shown as taken

#### Scenario: The browser is asked to keep the data
- **WHEN** switch A is on and an online gym's panel starts in Chrome, Edge or Safari
- **THEN** the browser is asked once to keep this site's data for good, and nothing shows on screen

#### Scenario: Firefox is not asked
- **WHEN** the panel starts in Firefox, which shows its own question for this
- **THEN** it is not asked

### Requirement: The desk is told that the device is out of space
While switch B is on, the panel SHALL show a line at the top of every page as long as this device's offline copy could not be kept for lack of space.

#### Scenario: Out of space with internet
- **WHEN** the offline copy does not fit and the internet works
- **THEN** within 15 seconds the top of every page says "This device is out of space. What you save still goes online. If the internet goes, this page may not open here." with the button "How to free up space"

#### Scenario: Out of space without internet
- **WHEN** the offline copy gave way to a payment and the internet is down
- **THEN** the line says "This device is out of space. Keep this page open until the internet is back." under the "Offline" line

#### Scenario: A front desk person and a trainer
- **WHEN** a front desk person or a trainer uses the full device
- **THEN** they see the same line and the same steps as the owner

#### Scenario: Room is made
- **WHEN** they free up space, open "How to free up space" and tap "Try again"
- **THEN** a new offline copy is saved at once, the sheet says "There is room again. This page will open without internet.", and the line at the top is gone

#### Scenario: Still no room
- **WHEN** they tap "Try again" and it does not fit
- **THEN** the sheet says "Still out of space. Delete more files, then try again." and the line stays

#### Scenario: It clears by itself
- **WHEN** a later save of the offline copy fits
- **THEN** the line is gone within 15 seconds without a tap

#### Scenario: Another failure
- **WHEN** the offline copy fails for a reason that is not lack of space, such as a private window
- **THEN** no line shows

#### Scenario: Two devices
- **WHEN** the desk computer is out of space and the owner's phone is not
- **THEN** only the desk computer shows the line

### Requirement: The owner sees receipts that never arrived
While switch B is on, the panel SHALL show the owner of an online gym every receipt number of a device's own series that is missing below a later one made over 24 hours ago.

#### Scenario: One receipt is missing
- **WHEN** receipts 2026-27/D1-0001 and 2026-27/D1-0003 arrived, 2026-27/D1-0002 did not, and D1-0003 was made over 24 hours ago
- **THEN** "Needs you" says "1 receipt did not arrive" and Today shows "Receipts that did not arrive" with 2026-27/D1-0002 and what to do

#### Scenario: Less than a day old
- **WHEN** D1-0003 was made 23 hours ago
- **THEN** nothing shows

#### Scenario: The missing receipt arrives
- **WHEN** the old device opens the panel with internet and sends D1-0002
- **THEN** the card and the line are gone on every device within 15 seconds

#### Scenario: The owner marks it done
- **WHEN** the owner taps "Done, hide this"
- **THEN** the card says "Hidden." with "Show again", the count goes down, and no other device of the owner shows it after 15 seconds

#### Scenario: Marked by mistake
- **WHEN** the owner taps "Show again" before leaving the page
- **THEN** the numbers and the count are back

#### Scenario: A new gap after "Done"
- **WHEN** another number goes missing later
- **THEN** only the new number shows

#### Scenario: Marking done without internet
- **WHEN** the internet is down
- **THEN** the button is greyed out with the panel's usual "needs the internet" reason

#### Scenario: Front desk and trainer
- **WHEN** a front desk person or a trainer opens Today
- **THEN** neither the card nor the line in "Needs you" shows

#### Scenario: Many missing receipts
- **WHEN** 14 receipts are missing
- **THEN** the card names the first 10 and says "and 4 more"

#### Scenario: No receipt is missing
- **WHEN** every number of every device arrived, or no device ever took a payment without internet
- **THEN** Today looks as it does now

### Requirement: A gym kept in one browser is warned before it is full
While switch B is on, the panel SHALL warn the owner of a gym that is not online when its saved size reaches 4 million characters.

#### Scenario: Almost full
- **WHEN** the gym's saved size is 4 million characters or more
- **THEN** the top of every page says "This browser is almost full. Your gym is kept only in this browser. Put it online, so new members and payments always fit." with the button "Put my gym online", which opens Settings, "Sign-in & data"

#### Scenario: Small gym
- **WHEN** the saved size is below 4 million characters
- **THEN** no line shows

#### Scenario: Demo gym
- **WHEN** the gym is a demo gym
- **THEN** no line shows, because a demo gym is never put online

### Requirement: Nothing changes while a switch is off
The panel SHALL behave exactly as today for the part whose switch is off.

#### Scenario: Both off
- **WHEN** both switches are off
- **THEN** the offline copy, the waiting list, the top line and Today work as today

#### Scenario: A on, B off
- **WHEN** only switch A is on
- **THEN** the data is protected and no new word shows on any screen

### Requirement: Neighbours still work
The panel SHALL keep the parts next to this change as they are.

#### Scenario: still works: work without internet on a device with room
- **WHEN** a payment, a new member and a check-in are made without internet and the page is opened again
- **THEN** all three are there, and each is sent once when the internet is back

#### Scenario: still works: a refused receipt
- **WHEN** the gym server refuses a waiting receipt
- **THEN** the owner still gets "Save as cancelled receipt" and "Remove from this device"

#### Scenario: still works: sign-out and Clear offline copy
- **WHEN** someone signs out, or the owner taps "Clear offline copy"
- **THEN** the copy is gone from the device and no "out of space" line shows

#### Scenario: still works: the other "Needs you" lines
- **WHEN** plan requests, join requests, check-in numbers, desk requests, shop orders, questions and messages wait
- **THEN** each has its line, its count and its sound as before

#### Scenario: still works: gym details
- **WHEN** the owner changes the gym's name or phone after marking receipts done
- **THEN** the receipts stay hidden, and the name on member apps and receipts is the new one
