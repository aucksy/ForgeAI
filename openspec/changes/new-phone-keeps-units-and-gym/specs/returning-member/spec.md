# returning-member

## ADDED Requirements

### Requirement: The unit goes with the member
The app SHALL keep the member's unit (kg or lb) in her kept profile, and SHALL show the same unit on a new phone.

#### Scenario: pounds on a new phone, Google or Apple
- **WHEN** a member who uses lb signs in with Google or Apple on a new phone
- **THEN** her weights show in lb from the first page, and Settings, "Units" shows "lb, miles"

#### Scenario: pounds on a new phone, WhatsApp number
- **WHEN** a member who uses lb signs in with her phone number and her gym is found
- **THEN** the app opens in her gym and her weights show in lb

#### Scenario: the copy comes later
- **WHEN** she signs in with no internet for the copy, and the copy comes when the app is open
- **THEN** the unit on the screen does not change now, and all weights show in lb from the next start

#### Scenario: the setup was answered before the copy came
- **WHEN** the copy fails at the sign-in, she picks kg in the setup, and the copy then says lb
- **THEN** all weights show in lb from the next start

#### Scenario: the copy comes while she types or trains
- **WHEN** the copy says lb and she types a body weight or a set in kg at that moment
- **THEN** the number is saved as kg, and a workout in progress keeps kg to its end

#### Scenario: a tap on Units
- **WHEN** she taps "lb, miles" or "kg, km" in Settings, "Units"
- **THEN** all weights change at once, and the next copy holds the new unit

#### Scenario: a member who uses pounds now updates the app
- **WHEN** a member with lb opens the new version for the first time
- **THEN** nothing changes on her phone, and the next copy says lb, one time for each install

#### Scenario: an old phone with an older profile opens the new version
- **WHEN** her name and targets were changed on another phone, and this phone uses lb
- **THEN** the kept profile has the newer name and targets, and lb

#### Scenario: the correction deletes nothing
- **WHEN** another phone chose "Start fresh" and this phone then corrects the unit
- **THEN** all workouts on this phone stay

#### Scenario: a real choice of kg on another phone
- **WHEN** phone A uses lb and she taps "kg, km" on phone B
- **THEN** each phone keeps its own unit, and no later start of phone A changes the kept unit again

#### Scenario: a real choice of kg, for a member who set up in lb
- **WHEN** she set up phone A in lb with this version, taps "kg, km" on phone B, and phone A then brings the copy back
- **THEN** phone A stays in lb and the kept unit stays kg

#### Scenario: a tap on this phone wins
- **WHEN** she tapped "kg, km" on this phone and a copy that says lb comes back
- **THEN** the unit stays kg

#### Scenario: many deletes, and the copy starts afresh
- **WHEN** this phone shows kg, her other phone uses lb, and the copy forgets its records because she deleted many workouts here
- **THEN** this phone still shows kg after the next start

#### Scenario: kg on another phone while lb still waits here
- **WHEN** lb waits for the next start of this phone and she then picks kg on another phone
- **THEN** this phone stays in kg, and her account says kg

#### Scenario: a deleted account, then an older one that says kg
- **WHEN** a member with lb deletes her account and signs in on this phone to an older account that says kg
- **THEN** this phone stays in lb and that account says lb

#### Scenario: the settings could not be read
- **WHEN** the phone cannot read its settings
- **THEN** the app opens, the copy still sends after at most 3 seconds, and no unit is written into the profile

#### Scenario: an old copy that says kg
- **WHEN** her setting is lb and the copy says kg
- **THEN** her setting stays lb

### Requirement: Profile names the gym that she joined on this phone
The app SHALL keep the name of the gym that she joined on this phone when the saved profile names another gym.

#### Scenario: another gym after "Welcome back"
- **WHEN** a returning member with saved gym A joins gym B on a new phone
- **THEN** Profile says gym B, also after a second bring-back and after a restart

#### Scenario: another gym with the WhatsApp number
- **WHEN** her phone number is found in gym B and her saved profile says gym A
- **THEN** Profile says gym B

#### Scenario: joined first, signed in second
- **WHEN** she joins gym B, and then signs in to a saved profile that says gym A
- **THEN** Profile says gym B

#### Scenario: two gyms with one number
- **WHEN** the copy brought gym A and she then picks gym B from her two gyms
- **THEN** Profile says gym B

#### Scenario: a later join, or the desk adds her later
- **WHEN** she went on with no gym, Profile says gym A from the copy, and she joins gym B a day later
- **THEN** Profile says gym B

#### Scenario: a second change of gym
- **WHEN** Profile named gym A from the copy, she joined gym B, and later she joins gym C
- **THEN** Profile says gym C

#### Scenario: two phones in two gyms
- **WHEN** her old phone is still in gym A, she joined gym B on her new phone, and the old phone brings the copy back
- **THEN** the kept profile still says gym B

#### Scenario: a typed gym name after a later bring-back
- **WHEN** she typed "My gym" on this phone, changed her bio on another phone, and the copy comes back here
- **THEN** Profile still says "My gym"

#### Scenario: a typed gym name after an older backup file
- **WHEN** she typed "My gym", is linked to gym B, and restores an older backup file with "Replace"
- **THEN** Profile and her account still say "My gym"

#### Scenario: the app stops in the middle of the bring-back
- **WHEN** the app stops after the saved profile came in and before the gym name is right
- **THEN** the next start makes it right

#### Scenario: the same gym
- **WHEN** she joins gym A again
- **THEN** Profile says gym A

#### Scenario: no join
- **WHEN** she taps "Verify later" or goes on with no gym
- **THEN** Profile keeps the saved gym name

#### Scenario: A typed gym name stays
- **WHEN** she typed a gym name in Profile on this phone and then joins a gym
- **THEN** her typed name stays

#### Scenario: An app update changes no unit and no gym name
- **WHEN** a phone in use updates the app and reads its copy one time
- **THEN** the unit stays, and the gym name in Profile stays, also when she typed it

### Requirement: Each account starts with its own unit and gym
The app SHALL start each account with its own unit and its own gym name.

#### Scenario: a different account signs in
- **WHEN** a phone was used in lb with gym A, and an account with kg and gym C signs in
- **THEN** the app shows kg and gym C, and the kept profile of this account says kg and gym C

#### Scenario: a new account signs in
- **WHEN** a phone was used in lb with gym A, and an account with no saved profile signs in
- **THEN** the app shows kg and an empty gym name, and the first copy of this account says the same

#### Scenario: a gym is joined between a sign-out and a sign-in
- **WHEN** a member of gym A signed out, gym C is joined on the phone, and then an account signs in
- **THEN** Profile and this account say gym C

### Requirement: The rest of the return stays as today
The app SHALL bring back everything else as before (today).

#### Scenario: still works: the saved profile
- **WHEN** a returning member signs in
- **THEN** her name, age, height, goal, targets, bio and link come from the saved profile

#### Scenario: still works: workouts, routines and body weight
- **WHEN** the copy comes in with lb
- **THEN** each stored number is the same kg number as before

#### Scenario: still works: new member's setup in kg and in lb
- **WHEN** a new member picks a unit in the setup
- **THEN** the app shows this unit, and her first copy holds it

#### Scenario: still works: demo data stays in kg
- **WHEN** a person loads the demo data
- **THEN** the demo member's profile says kg

#### Scenario: still works: the app starts when the profile cannot be written
- **WHEN** the write of the unit fails at start
- **THEN** the app opens as usual and the error is in the log

#### Scenario: still works: a new account after erase
- **WHEN** a member with lb erases the phone, and the app is set up again
- **THEN** the app starts in kg with an empty gym name

#### Scenario: still works: backup file and Drive backup
- **WHEN** she restores a backup file or a Drive backup
- **THEN** the profile of the file is back, with the unit of the file

#### Scenario: still works: backup restore of a member who is signed in
- **WHEN** she restores a file that says kg and her saved copy says lb
- **THEN** the file's kg shows first, and lb from the next start

#### Scenario: still works: saved workouts of two phones, Start fresh on another phone
- **WHEN** this phone corrects the unit after another phone saved workouts or chose "Start fresh"
- **THEN** the workouts on this phone are the same as before

#### Scenario: still works: two gyms with one number, a member that the desk adds later
- **WHEN** Profile has no gym name and she picks a gym, or the desk adds her
- **THEN** Profile gets the name of this gym, as before

#### Scenario: still works: "Welcome back" names her saved gym
- **WHEN** a returning member with a saved gym signs in
- **THEN** "Welcome back" shows with her saved gym's name before she joins

#### Scenario: still works: phone number sign-in
- **WHEN** a member whom the gym knows signs in with her number and has no saved profile
- **THEN** the app opens in her gym, in kg

#### Scenario: still works: coach texts, plate calculator, reports, watch and rest notification
- **WHEN** she changes the unit in Settings, "Units"
- **THEN** each of them shows the picked unit, as before

#### Scenario: still works: Verify later and Leave gym
- **WHEN** she taps "Verify later", or leaves her gym
- **THEN** the gym name in Profile stays

#### Scenario: still works: join of a gym
- **WHEN** a member with an empty gym name joins a gym
- **THEN** Profile shows this gym's name

#### Scenario: still works: Edit profile
- **WHEN** she changes her name or a daily target in Profile after the return
- **THEN** the change stays, and the next copy holds it

#### Scenario: still works: sign-out
- **WHEN** a member with lb signs out and keeps the phone's data
- **THEN** the phone stays in lb
