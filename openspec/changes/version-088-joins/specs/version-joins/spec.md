## ADDED Requirements

### Requirement: A join of approved parts loses nothing
When parts with their own plans come together in one version, the joined version SHALL keep the behaviour of each part. Where two parts changed the same behaviour, the plan of the join SHALL name what stays and why.

#### Scenario: two repairs of the same words
- **WHEN** the server gives no answer in time in the number search and the phone has internet
- **THEN** the member reads "MettleUp did not answer. Try again in a moment."

#### Scenario: the phone has no internet
- **WHEN** the start of "Verify with WhatsApp" fails and the phone itself has no internet
- **THEN** the member reads "No internet. Connect and try again."

#### Scenario: half an answer to a sign-in
- **WHEN** the answer to a sign-in begins and then stops
- **THEN** the sign-in ends after its limit, and the person can try again

#### Scenario: a test is red only on the joined branch
- **WHEN** a test file is green on both sides and red after the join
- **THEN** the join is not saved until the cause is found and repaired

#### Scenario: a part is not ready
- **WHEN** a part that people can see has no "Preview yes" that its own plan asks for
- **THEN** the joined branch does not go to a land/ branch with that part

#### Scenario: a part behind a closed switch
- **WHEN** a part waits for its "Preview yes" behind a switch that is off in the code
- **THEN** a member sees nothing of it on any phone, a test holds the switch off, and the switch opens only after that yes

#### Scenario: an update with a workout open
- **WHEN** a member with 0.87.0 updates while a workout is open
- **THEN** the workout is there with each set, and the terms page waits until it ends

#### Scenario: an update with no internet
- **WHEN** a member updates and opens the app with no internet
- **THEN** the app opens, and the workouts are there

#### Scenario: the app waits for the panel
- **WHEN** the panel with the new notice is not live
- **THEN** the app version does not go out

#### Scenario: still works: sign-in with a number
- **WHEN** a person verifies a number with WhatsApp on the welcome
- **THEN** the app finds the gym and opens the join, as in 0.87.0

#### Scenario: still works: joining a gym by QR
- **WHEN** a new member scans the gym's QR code and verifies the number
- **THEN** the member is in the gym, and the Workout tab opens

#### Scenario: still works: a gym link and a records rebuild that wait for internet
- **WHEN** both wait on the phone and the gym gives no answer
- **THEN** the records are rebuilt, and the gym link stays for the next try

#### Scenario: still works: the terms page after an update
- **WHEN** a member updates to this version
- **THEN** the terms page opens one time and names each new change of the notice, and after it comes the page that the member wanted

#### Scenario: still works: "What's new" of the panel and the help articles
- **WHEN** an owner opens the panel after the deploy
- **THEN** "What's new" shows the line on Apple first and the lines of 26 December under it, and each help article opens

#### Scenario: still works: pop-ups that HQ sends and mail to the contact address
- **WHEN** HQ sends a pop-up, or a person writes to the contact address
- **THEN** both arrive as before the join

#### Scenario: still works: the live gym server
- **WHEN** a phone with 0.87.0 or 0.88.0 calls the gym server
- **THEN** each call gets the same answer as before the join

#### Scenario: still works: the release check
- **WHEN** the release check reads the joined commit
- **THEN** it counts each phone test that the version needs, and a missing one stops the release
