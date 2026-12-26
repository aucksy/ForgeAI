# join-start

## ADDED Requirements

### Requirement: The sign-in page waits for the answer
The app SHALL keep the sign-in page until the account's copy has answered, when no gym code waits.

#### Scenario: a returning gym member signs in with no gym link
- **WHEN** she signs in with Google or Apple and her account was in a gym
- **THEN** no setup question shows first, and "Welcome back" opens

#### Scenario: a new member signs in with no gym link
- **WHEN** she signs in and the account is new
- **THEN** the setup questions open one time, after the answer, and never jump back

#### Scenario: the copy of the workouts does not come
- **WHEN** the account is known but its workouts could not be read
- **THEN** "Try again" and "Continue without waiting" show on the sign-in page, also when the phone is offline, and no line tells her to sign in later

#### Scenario: the workouts take longer than 15 seconds
- **WHEN** the account is known and the server is slow
- **THEN** the page says that it looks for her saved workouts

#### Scenario: "Try again" on a very weak signal
- **WHEN** the sign-in has no answer after 15 seconds and she taps "Try again"
- **THEN** the wait starts again: after 15 more seconds the card with "Start a workout" comes again, and the sign-in request ends after 30 seconds, so a new one can start

#### Scenario: the sign-in gets a busy answer
- **WHEN** our address answers a sign-in with "too many requests"
- **THEN** the app asks one time more at the server's own address and uses that answer; with no answer in 10 seconds the first answer stands

#### Scenario: the slow sign-in answers during setup
- **WHEN** she tapped "Start a workout" on that card, typed her name, and the sign-in then succeeds
- **THEN** she stays on her setup step and her typed name stays

#### Scenario: the slow sign-in answers during setup, and she has a saved profile with a gym
- **WHEN** the sign-in succeeds while she does the setup steps, and her account holds a profile that names a gym
- **THEN** "Welcome back" takes the place of the questions, and her new answers are not used

#### Scenario: the app was closed when "Welcome back" came
- **WHEN** the app closed at the moment that "Welcome back" took the place of the questions, and she opens it again
- **THEN** "Welcome back" shows, not the answers that she had typed

#### Scenario: she continues without waiting
- **WHEN** the copy of her workouts did not come, she taps "Continue without waiting" and answers the setup questions
- **THEN** a line under the button said that saved workouts come in by themselves; when the internet is back they come in with no tap, on Android and iPhone, her saved profile stays the one that counts, and nothing of this phone was sent before

#### Scenario: the internet comes back while she still answers the questions
- **WHEN** she tapped "Continue without waiting", and her workouts come in before she taps "Start training"
- **THEN** nothing is sent; after "Start training" her saved profile takes the place of the new answers, here and in the account

#### Scenario: a sign-in with the WhatsApp number, and the app is closed before the setup is ready
- **WHEN** her account holds a saved profile, she signed in with her WhatsApp number, the app closed before the setup was ready, and she then answers the setup questions
- **THEN** her saved profile takes the place of the new answers, here and in the account

#### Scenario: the iPhone line names the button of the page
- **WHEN** she signed in with Apple and the copy of her workouts did not come, at the first try or after "Try again"
- **THEN** the line says: Tap "Continue with Apple" to try again; with no internet it says so

#### Scenario: the app was closed before the workouts came
- **WHEN** she signed in with Google or Apple, the app closed before her workouts came, and she opens it again
- **THEN** "Try again" shows, not the setup questions

#### Scenario: a gym code comes while she signs in
- **WHEN** Play gives the gym's code after her tap on the sign-in button
- **THEN** the join page of that gym opens, not the setup questions

#### Scenario: sign-in with a gym code
- **WHEN** a gym code waits on the phone
- **THEN** the join page of that gym opens as before, without a longer wait

### Requirement: No wrong line and no lost name
The app SHALL name a gym in the setup only when there is one, and SHALL keep the name that she typed.

#### Scenario: setup with no gym
- **WHEN** the setup questions open for a person with no gym
- **THEN** no line names a gym

#### Scenario: verify later with a typed name
- **WHEN** she types her name on the join page and taps "Verify later"
- **THEN** the app is set up with that name

### Requirement: "Not your gym?" gives a choice
The app SHALL open "Join your gym" from "Not your gym? Other ways to start", in every build.

#### Scenario: she wants another gym
- **WHEN** she taps "Not your gym? Other ways to start"
- **THEN** she can scan a QR code or type a code

#### Scenario: she goes back
- **WHEN** she taps Back on "Join your gym" and gave no other code
- **THEN** the join page of her gym shows again, with the name that she typed

#### Scenario: she wants no gym
- **WHEN** she taps "Continue without a gym", also after she typed a code
- **THEN** no gym is kept, and the setup goes on with no gym

### Requirement: A second gym's button works
The app SHALL start the verify of the gym on the page, also when a check for another gym waits.

#### Scenario: a second QR while the first check waits
- **WHEN** a check for gym A waits, nothing is joined, and she taps the button on the page of gym B
- **THEN** the check of A ends, and the check of B starts with the number that she typed

#### Scenario: a join on its way
- **WHEN** gym A is joined already
- **THEN** the tap for gym B does not stop it

### Requirement: The true reason
The app SHALL say "No internet" only when no server was reached, and SHALL take the line away when the internet is back.

#### Scenario: the internet comes back
- **WHEN** a join page shows "No internet" and the internet is back
- **THEN** the line goes by itself; the words of a refusal stay

#### Scenario: "Try again" with no internet
- **WHEN** she is signed in, her saved workouts were not checked, and she taps "Try again" with no internet
- **THEN** the page says that she is signed in and that there is no internet; the line changes when the internet is back

#### Scenario: a search fails after her WhatsApp
- **WHEN** the number check or the gym search gives no answer on "Welcome back" or on the phone number page
- **THEN** her next tap with the same number searches again with no second WhatsApp, for 15 minutes

#### Scenario: the phone closed the app during "Find your gym"
- **WHEN** her check still runs and she opens the app again, with no gym link
- **THEN** "Find your gym" opens again and the check goes on, on Android and iPhone

#### Scenario: a slow server
- **WHEN** the phone is online and the server gives no answer in time
- **THEN** the words say that MettleUp or the gym did not answer, on search, on the start of the verify, number sign-in and check-in

#### Scenario: too many tries for one number
- **WHEN** the server refuses the number because of too many tries
- **THEN** the words say to wait at least an hour, and in a gym journey they name the front desk

### Requirement: The scanner and the pop-up fit the moment
The app SHALL speak about joining to a person with no gym, and SHALL show the gym icon offer only on a main page.

#### Scenario: camera refused, no gym
- **WHEN** a person with no gym refuses the camera
- **THEN** the card speaks about joining and has the button "Type a gym code"

#### Scenario: camera refused, in a gym
- **WHEN** a gym member refuses the camera
- **THEN** the check-in words stay as before

#### Scenario: the workout summary
- **WHEN** the icon offer is due and the workout summary is open
- **THEN** it waits, and comes on the next main page

### Requirement: A shared number is named
The app SHALL tell a verified member why her plan does not show, when more than one member has her number or the name is different.

#### Scenario: two members, one number
- **WHEN** the gym has her number for more than one member
- **THEN** the card says so and tells her to ask the desk for an own number

### Requirement: The neighbours of the join stay as they are
The app SHALL keep each journey that shares a changed part.

#### Scenario: still works: gym link sign-in, phone number sign-in, restore from backup
- **WHEN** she signs in from a gym link, with her number, or after a restore from the phone's backup
- **THEN** the join page, the found gym or the app opens as before

#### Scenario: still works: Verify later, returning member
- **WHEN** she taps "Verify later", or comes back to her gym
- **THEN** nothing is joined by "Verify later", and a returning member keeps her name

#### Scenario: still works: held join
- **WHEN** she taps "Not your gym?" while a join is held
- **THEN** the held join, its check and the code go

#### Scenario: still works: retry rules, check-in, gym messages
- **WHEN** the gym server does not answer, or the phone is offline
- **THEN** the same retries run, check-in says offline only when the phone is offline, and the last messages stay

#### Scenario: still works: join verify page, number sign-in, wrong number
- **WHEN** a check ends or gets a message from a wrong number
- **THEN** "Start again" shows, and after a wrong number the code stays

#### Scenario: still works: check-in scanner, notification question
- **WHEN** a gym member scans, or the notification question is due
- **THEN** the scanner has its check-in words, and the question comes on a main page
