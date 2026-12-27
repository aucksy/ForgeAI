## ADDED Requirements

### Requirement: The iPhone asks once, at the same moment as Android
The iPhone app SHALL show Apple's "Allow notifications" pop-up at the same moments as Android (1b F450): once, right
after a desk request or a join request is sent, or after the first finished workout in a gym, with "Messages from my
gym" on, or when that switch turns on in Gym settings, and never twice in one app run. A join or a verify asks
nothing.

#### Scenario: iPhone desk request with messages on (owner's case F444)
- WHEN an iPhone member sends "Ask the desk to add me" with "Messages from my gym" on, and Apple can still ask
- THEN Apple's pop-up shows once, and after "Allow" the app saves the phone's address as 'ios'

#### Scenario: messages off
- WHEN an iPhone member joins or sends a desk request with "Messages from my gym" off
- THEN no pop-up shows and no address is saved

#### Scenario: allowed before for a workout
- WHEN the member allowed rest alerts earlier
- THEN no second pop-up shows, and the address is saved as 'ios'

#### Scenario: said no
- WHEN the member taps "Don't Allow", or Apple can no longer ask
- THEN no address is saved, the "Notifications are off" hint shows under the switch, and the app shows gym messages when it opens

#### Scenario: allowed later in iPhone Settings
- WHEN the member allows notifications in iPhone Settings and returns to the app
- THEN the address is saved at that return

#### Scenario: iPhone member already in a gym
- WHEN an iPhone member who joined before this update opens Settings, then Reminders, or the terms sheet
- THEN "Messages from my gym" shows, starting OFF, and turning it on asks Apple's pop-up once

#### Scenario: switch turned on later
- WHEN the member turns "Messages from my gym" on in Gym settings
- THEN Apple's pop-up shows if Apple can still ask, and the address is saved after "Allow"

#### Scenario: never asked, switch already on
- WHEN an iPhone member with "Messages from my gym" on was never asked, and opens Settings, then Reminders
- THEN a row says that messages do not pop up yet, and a tap on it shows Apple's pop-up

#### Scenario: agreed on the terms sheet
- WHEN an iPhone member taps "Continue" on the terms sheet with "Get news from your gym" on, and Apple can still ask
- THEN the sheet closes and Apple's pop-up shows once

#### Scenario: still works: Android asks once
- WHEN an Android member sends a desk request with "Messages from my gym" on
- THEN Android's own pop-up shows once, as 1b F450 says, and the address is saved as 'android'

### Requirement: Gym pop-ups on iPhone wait behind a switch
Every normal build SHALL keep gym pop-ups on iPhone switched off until his yes to the preview, and not before 12 January 2027.

#### Scenario: The switch is off: an iPhone works as before
- WHEN a member uses an iPhone with a normal build, joins a gym, agrees to the terms, or opens Settings
- THEN no gym message makes the iPhone ask for notifications, no push address is read or saved, Settings has no "Reminders" row, the joins and the terms sheet show no "Get news from your gym", and that choice is saved off

#### Scenario: The switch changes nothing on Android
- WHEN the switch is off or on
- THEN an Android phone asks, saves its address, shows the choices and shows pop-ups as before

### Requirement: The server sends gym pop-ups to iPhones through Apple
The gym server SHALL send every member pop-up kind that Android gets to an iPhone address through Apple, with the
same title and line.

#### Scenario: a gym reply reaches the iPhone (owner's case F436)
- WHEN the owner replies to an iPhone member's message and the member allowed notifications
- THEN the iPhone shows a pop-up with the gym's name and the reply within 2 minutes

#### Scenario: Apple says the address is dead
- WHEN Apple answers 410, or 400 with BadDeviceToken, Unregistered or DeviceTokenNotForTopic
- THEN the server drops that address, as it does for a dead Android address

#### Scenario: Apple's token has run out
- WHEN Apple answers 403 ExpiredProviderToken or InvalidProviderToken
- THEN the server makes a new token and tries once more, and only a refusal of the new token stops Apple sends for that run

#### Scenario: Google refuses our key
- WHEN the Google key is missing or refused, and the Apple key works
- THEN iPhones still get their messages and member notes, only the Google addresses are skipped, and the owner's alarm still starts

#### Scenario: the Apple key is missing on the server
- WHEN the server has no Apple key, or Apple answers 429 or 5xx
- THEN that iPhone pop-up is lost and logged, the member sees the message in the app at the next open, and Android pop-ups go as before

#### Scenario: an Apple address never goes to Google
- WHEN any Google send path (member notes, gym notices, help replies) meets an iPhone address
- THEN it does not send it and does not drop it, and the help reply goes to Apple

#### Scenario: still works: Android pop-ups
- WHEN the gym replies to an Android member
- THEN the pop-up goes through Google's service with the same words as before

### Requirement: The iPhone shows and opens the pop-up like Android
The iPhone app SHALL show a gym pop-up as a banner while the app is open, and a tap SHALL open the same screen as on
Android.

#### Scenario: app open
- WHEN a gym pop-up arrives while the iPhone app is open
- THEN it shows as a banner with sound (no sound during a live workout, as Android), and no app badge

#### Scenario: app open, switch off or another gym
- WHEN a gym pop-up arrives while the iPhone app is open, and "Messages from my gym" is off or the member is not in that gym
- THEN no banner shows

#### Scenario: tap opens the right screen
- WHEN the member taps a gym reply pop-up
- THEN the app opens that conversation with the gym

#### Scenario: still works: rest alerts on iPhone
- WHEN a rest timer ends during a workout
- THEN the rest alert shows as today

### Requirement: The address follows the member's choices
The app SHALL keep an iPhone address only while the member is in the gym, has "Messages from my gym" on, allows
notifications and has accepted the terms.

#### Scenario: switch off or leave the gym
- WHEN the member turns "Messages from my gym" off or leaves the gym
- THEN the address is removed, as on Android

#### Scenario: switch off without internet
- WHEN an iPhone member turns "Messages from my gym" off with no internet
- THEN the iPhone stops taking pop-ups at once, and the server forgets the address when the app reaches it

#### Scenario: leaves the gym without internet
- WHEN an iPhone member leaves the gym with no internet
- THEN the iPhone stops taking pop-ups at once, and starts again when the member joins a gym

#### Scenario: terms not ticked yet
- WHEN the member has not ticked the new terms
- THEN no address is saved until they tick

### Requirement: The privacy notice tells the truth
The privacy notice SHALL say that Apple carries gym pop-ups to iPhones, with one re-ask shared with 1b when both ship
in the same app release.

#### Scenario: notice updated
- WHEN the app release with this change ships
- THEN the notice (English and Hindi) and the data list name Apple for iPhone pop-ups, and members are asked to agree once

### Requirement: Live proof
What the live server does SHALL be proven by dated live reads after the deploy and his pictures from his iPhone.

#### Scenario: live iPhone pop-up
- WHEN his TestFlight iPhone allows notifications and the owner replies
- THEN the live read shows an 'ios' address and the note sent within 2 minutes, and his picture shows the pop-up
