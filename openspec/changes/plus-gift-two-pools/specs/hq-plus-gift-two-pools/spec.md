# hq-plus-gift-two-pools

## ADDED Requirements

### Requirement: HQ shows both pools
The card "Plus for life" SHALL show for each phone type the places in use, the free places and the given gifts, and one line for the sleeping gifts. One switch SHALL start and stop both pools.

#### Scenario: the card
- **WHEN** Aakash opens System with 49 Android gifts of which 12 sleep, and 3 iPhone gifts
- **THEN** the card says first, in bold, if the offer is on or off, then "Android: 37 of 200 places in use, 163 free.", "iPhone: 3 of 200 places in use, 197 free.", "12 gifts are paused, because these members now have a gym plan. Their places are free for others." and "Gifts given in all: Android 49 of 400, iPhone 3 of 400."

#### Scenario: no gift sleeps
- **WHEN** no gift member has a running gym plan
- **THEN** the line about paused gifts does not show

#### Scenario: starting the offer
- **WHEN** he taps "Start the offer"
- **THEN** the card asks "Start the offer? Members who finish 4 workouts get MettleUp Plus for life. People with a gym plan or pass, and gym staff, cannot get it until that ends: they have Plus from the gym. Free places now: 163 on Android, 197 on iPhone."

#### Scenario: HQ cannot read the numbers
- **WHEN** the gym server does not answer
- **THEN** the card says "HQ could not read this. Try again." with a "Try again" button that reads fresh numbers

#### Scenario: no names
- **WHEN** HQ reads the offer
- **THEN** the answer has numbers only, and nothing about a person

#### Scenario: still works: the HQ of today with the new file
- **WHEN** the new database file is live and the new HQ is not
- **THEN** the card says "40 of 400 places given. 360 left.", and the switch works

#### Scenario: still works: the new HQ before the file
- **WHEN** the new HQ is live and the database file is not
- **THEN** the card, the alerts at 180 and 200 and the page's Android card work as today, and "Change the gift limit" does not show

#### Scenario: still works: the switch and its log line
- **WHEN** he starts or stops the offer
- **THEN** the HQ log has one line with his sign-in

### Requirement: He can change the limit in HQ
The card SHALL let Aakash change the most gifts that each phone type gives for all time, and SHALL refuse a number below the gifts that are given or below the 200 places.

#### Scenario: a bigger limit
- **WHEN** he taps "Change the gift limit", types 600 and taps "Save the limit"
- **THEN** the card says "Gifts given in all: Android 49 of 600, iPhone 3 of 600.", and the HQ log has one line with the old number, the new number and his sign-in

#### Scenario: a number that does not fit
- **WHEN** 49 Android gifts are given and he types 199, a part of a number or nothing
- **THEN** the card says "Type a whole number from 200 to 100,000.", and nothing changes

#### Scenario: a gift is given while he types
- **WHEN** the number is below the given gifts at the moment of the save
- **THEN** the server refuses, and the card says "The limit is not saved. It is still 400. Try again." with fresh numbers

#### Scenario: the limit is bigger after all gifts were given
- **WHEN** he heard "all 400 gifts are given" and makes the limit 600
- **THEN** members get the gift again while places are free, and the alerts start again

### Requirement: HQ rings for each phone type
HQ SHALL ring Aakash's phone and send the email one time at 180 places in use, at 200, when 20 of the 400 gifts are left, and when all 400 are given; and when 30 places are free again after 200. Each alert SHALL name the phone type.

#### Scenario: 180 Android places at day
- **WHEN** the 180th Android place is in use at 15:00 India time
- **THEN** within 10 minutes the alert says "Plus for life on Android: 180 of 200 places are in use"

#### Scenario: 180 places at night
- **WHEN** this happens at 23:30 India time
- **THEN** the alert comes after 08:00

#### Scenario: 200 places
- **WHEN** no Android place is free
- **THEN** within 10 minutes, also at night, the alert says "Plus for life on Android: all 200 places are in use"

#### Scenario: places come back
- **WHEN** he heard "all 200 places are in use" and 30 places are free later
- **THEN** the alert says "Plus for life on Android: 30 places are free again", and the next 180 and 200 ring again

#### Scenario: members come and go around 200
- **WHEN** the free places go from 0 to 5 and back to 0
- **THEN** no new alert comes

#### Scenario: many gifts given, few places in use
- **WHEN** 385 Android gifts are given and 285 of them sleep
- **THEN** one alert says "Plus for life on Android: 20 of 400 gifts are left" with the true number (15), and no alert says that few places are left

#### Scenario: no place is free after "20 gifts are left"
- **WHEN** he heard that few gifts are left, and sleeping gifts wake up until 200 places are in use
- **THEN** one alert says "Plus for life on Android: all 200 places are in use"

#### Scenario: no limit
- **WHEN** the pools have no upper limit
- **THEN** no alert speaks of a limit, and the card has no "at most"

#### Scenario: both pools ring in one look
- **WHEN** both phone types reach 180 in the same 10 minutes
- **THEN** both alerts go out, and the members' pop-ups are not late

#### Scenario: 400 gifts
- **WHEN** the 400th Android gift is given
- **THEN** the alert says "Plus for life on Android: all 400 gifts are given", and HQ says nothing more about this pool

#### Scenario: the two pools do not disturb each other
- **WHEN** the iPhone pool is full and the Android pool reaches 180
- **THEN** both alerts come, each one time

#### Scenario: still works: the other HQ alarms
- **WHEN** the look at this offer fails or is slow
- **THEN** the other alarms and the pop-ups go out as before

### Requirement: Only the server reads the pools
The database SHALL refuse each direct read, write or call of the pools and of the look at gym plans from a phone or a website.

#### Scenario: a signed-in member calls the new functions
- **WHEN** a signed-in or signed-out caller calls the look at the phone type, the gym plan, the sleeping gifts or the free places
- **THEN** the database refuses

#### Scenario: the public answer
- **WHEN** a visitor reads the public answer that the page uses
- **THEN** it holds two yes/no values and no number
