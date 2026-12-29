## ADDED Requirements

### Requirement: Errors in the screen code are reported (today)
The app SHALL send an uncaught screen-code error to MettleUp with the message, a short place, the app version and a screen label, each kind once in a run, at most 5 in a run, and nothing in a development build.

#### Scenario: still works: a screen crash is reported once
- **WHEN** a screen crashes with internet and shows "Try again"
- **THEN** one report goes out, the card shows as before, and the same crash again in that run sends nothing

#### Scenario: still works: spoken feedback tells its failure
- **WHEN** sending spoken feedback fails
- **THEN** its failure note goes out as before

#### Scenario: still works: caught errors stay off
- **WHEN** a screen catches an error by itself
- **THEN** no report goes out

### Requirement: A report waits until it is delivered
The app SHALL save each report on the phone before it sends it, and SHALL delete it only after the server took it or refused it for good.

#### Scenario: a crash with no internet
- **WHEN** the app crashes with no internet and the member opens it later with internet
- **THEN** the report goes out once at that start, with the version that crashed

#### Scenario: still no internet at the next start
- **WHEN** the next start also has no internet
- **THEN** the report stays and the member sees nothing

#### Scenario: the app is closed before the send ends
- **WHEN** the app dies while a report is being sent
- **THEN** the report is still on the phone and goes out at a later start

#### Scenario: the server is busy or down
- **WHEN** the server answers 429 or 5xx, or gives no answer
- **THEN** the report stays, the app sends no other waiting report in that run, and the next start tries again

#### Scenario: the server refuses for good
- **WHEN** the server answers 400 or 413
- **THEN** the report is deleted and never sent again

#### Scenario: another refusal
- **WHEN** the server, or a guard in front of it, answers 403, 408 or any other 4xx than 400 and 413
- **THEN** the report stays, and the next start tries again

#### Scenario: two different crashes with the same words
- **WHEN** two crashes have the same message but another place or another app version
- **THEN** both reports are kept and sent

#### Scenario: a report is never sent twice at the same time
- **WHEN** the phone part hands over a report while waiting reports are being sent
- **THEN** each report goes out once, and at most 5 waiting reports go out in one run

#### Scenario: limits on the phone
- **WHEN** there are more than 10 kinds, or a report is older than 30 days
- **THEN** the oldest goes first, and an old one is deleted without sending

#### Scenario: the clock was ahead at the crash
- **WHEN** the phone's clock was a year ahead at the crash and is right again
- **THEN** the report counts as new at the next start, and ends 30 days after it

#### Scenario: a broken or full phone file
- **WHEN** the file cannot be read or written
- **THEN** the app starts as usual, a new report is still sent directly, and the reports that wait stay whole

### Requirement: Crashes of the phone part are reported
The app SHALL report at the next start an uncaught Java or Kotlin error, a deep crash, a freeze that ended the app, a failed start, and on Android a memory stop while on screen.

#### Scenario: a Java crash on Android
- **WHEN** a phone part throws an error that nothing catches
- **THEN** the app closes as before, and the next start reports "android/java" with class and place

#### Scenario: a deep crash on Android
- **WHEN** the app dies from a deep crash on Android 12 or newer
- **THEN** the next start reports "android/native" with the signal and the place

#### Scenario: a freeze on Android
- **WHEN** the app freezes and the member taps "Close app"
- **THEN** the next start reports "android/frozen" with the place of the main thread

#### Scenario: a crash on iPhone
- **WHEN** iPhone hands over a crash report after a start
- **THEN** it goes out as "iphone/native", or "iphone/frozen" for Apple's code 0x8badf00d, in small or capital letters or as 2343432205

#### Scenario: Apple hands over a report while the app reads the last one
- **WHEN** a new report comes between reading and deleting
- **THEN** both reports go out

#### Scenario: an older Android
- **WHEN** the phone has Android 10 or older
- **THEN** Java errors are reported, and nothing else is tried

#### Scenario: a screen-code error is not told twice
- **WHEN** a fatal screen-code error also ends the phone part
- **THEN** only one report exists

#### Scenario: the update came between crash and report
- **WHEN** version A crashes and the next start is version B
- **THEN** the report says version A

#### Scenario: first start with this version
- **WHEN** the phone holds exits from before this version
- **THEN** none of them is reported

#### Scenario: the first start with this version crashes
- **WHEN** a deep crash ends the very first start of this version on Android 11 or newer
- **THEN** the first start that lives reports it, with this version, once

### Requirement: Normal ends are not crashes
The app SHALL report nothing for an end that the member or the phone wanted.

#### Scenario: the member closes the app
- **WHEN** the member swipes the app away or force-stops it
- **THEN** no report exists at the next start

#### Scenario: the phone frees memory in the background
- **WHEN** Android closes the app in the background
- **THEN** no report exists at the next start

### Requirement: A crash loop does no extra harm
The reporter SHALL never stop, hold back or crash the app.

#### Scenario: the app crashes at every start
- **WHEN** the app dies at each start
- **THEN** each start tries first to send, one kind is on the phone once, and it goes out as soon as one start lives long enough

#### Scenario: a trace that cannot be read
- **WHEN** the phone's crash trace is broken or very large
- **THEN** the report goes out without the place, and the same trace is not read again

#### Scenario: still works: gym colours at the first screen
- **WHEN** a member of a gym with colours opens the app
- **THEN** the first screen has the gym's colours

#### Scenario: still works: background notices and help replies
- **WHEN** Android wakes the app with no screen
- **THEN** notices and help replies work as before

#### Scenario: still works: rest timer, widgets and watch link start
- **WHEN** the app starts with the new part
- **THEN** the rest timer, the widgets and the watch link work as before

#### Scenario: still works: app update over the old version, size
- **WHEN** this version is installed over 0.86.0
- **THEN** it opens with all data, and the download grows by less than 1 MB

### Requirement: A report holds no member data
A report SHALL hold only kind, class or signal name, on screen or background, code places, screen label, app version and days since the crash.

#### Scenario: an error text with a name in it
- **WHEN** a Java error, an abort text or an iPhone exception holds a member's words
- **THEN** none of these words is in the saved or the sent report

#### Scenario: a path is short
- **WHEN** a screen-code error on iPhone names the script by its full path
- **THEN** the report holds the script's name and place, and not the long path before it

#### Scenario: no account, signed out, no gym
- **WHEN** a member with no account, signed out or in no gym has a crash
- **THEN** the report is the same as for others, and says none of this

#### Scenario: still works: erase removes waiting reports
- **WHEN** the member erases all data
- **THEN** no waiting report is left on the phone

#### Scenario: still works: backup files stay
- **WHEN** a report is saved or deleted
- **THEN** backup files in the same folder stay

#### Scenario: the notice says it
- **WHEN** a visitor opens the live privacy page before the app version is released
- **THEN** section 4D says, in English and Hindi, that a report can wait on the phone and that a freeze is reported, and the list of keeping times says that a report older than 30 days is not sent and is deleted at the next start

#### Scenario: still works: legal pages and data list agree
- **WHEN** the notice changes
- **THEN** the built page and the data list match it

### Requirement: The owner hears about a crash that matters
The daily check SHALL alert for a new kind, a kind that came back in a newer version, and a kind that grows, and SHALL end red when it cannot run.

#### Scenario: a repaired crash comes back
- **WHEN** a closed kind has a report from a newer version after it was closed
- **THEN** the alert opens again with one comment

#### Scenario: the same crash in the next version, places that move
- **WHEN** an "iphone/..." crash, or a deep Android crash without a function name, comes in a newer version
- **THEN** a new alert opens, and it says that this can be the same crash

#### Scenario: a newer version crashes while the alert is open
- **WHEN** an open kind has reports from a newer version, and the owner closes the alert after that check
- **THEN** later reports from that version open nothing

#### Scenario: an old version still crashes after the repair
- **WHEN** a closed kind has reports only from the same or an older version
- **THEN** nothing happens

#### Scenario: a crash spreads
- **WHEN** an open kind reaches 5, 25, 100 or 500 reports in 2 days
- **THEN** one comment for each step, and it says "at least"

#### Scenario: the check cannot run
- **WHEN** the key is missing or the list is not private
- **THEN** the run is red and nothing is posted

#### Scenario: HQ tells the kinds apart
- **WHEN** the owner opens Feedback in HQ
- **THEN** each crash row shows its label, for example "android/frozen", and the app version

#### Scenario: still works: admin panel crashes get an alert
- **WHEN** the admin panel sends a new kind of crash
- **THEN** one alert opens, as before

#### Scenario: still works: outage alerts
- **WHEN** a site is down
- **THEN** the outage alert opens and closes as before

### Requirement: The crash test exists only in test builds
The crash link SHALL work only in a build with the test word, and its reports SHALL never reach the live list.

#### Scenario: a store build gets the link
- **WHEN** someone opens mettleup://qa-crash?do=native in a store build
- **THEN** the app goes back to where it was and does not crash

#### Scenario: a planned crash in a phone test
- **WHEN** part u1139 crashes the app on purpose
- **THEN** the test stays green, and the live list has no new row

#### Scenario: a real crash on a test phone
- **WHEN** the app crashes in any cloud phone test (Device QA, conditions, journeys, store pictures, iPhone)
- **THEN** the live list has no new row and no alert opens

#### Scenario: still works: a real crash turns a test red
- **WHEN** the app crashes in a phone test with another process number
- **THEN** the run is red
