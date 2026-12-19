## ADDED Requirements

### Requirement: Desk photos (today)
The owner and staff SHALL be able to take or upload a member's photo on the member's page and on Add member. The photo
is kept in the gym's own store and shown only inside the panel.

#### Scenario: still works: the desk takes a photo
- WHEN the owner taps "Take photo" on Sita's page and uses a photo
- THEN Sita's photo shows on her page and in the member list

### Requirement: The desk asks the member for a photo (F454)
The owner and staff SHALL see "Ask for a photo" on the page of a member who uses the app at this gym. A tap SHALL make
one open ask and send the member an alert. A member without the app SHALL get no button, and the page says "{first}
does not use the app yet. Take the photo at the desk."

#### Scenario: the owner asks (owner's case F454)
- WHEN the owner taps "Ask for a photo" on Sita's page, and Sita uses the app
- THEN the page says "Asked Sita for a photo on 19 Dec.", and Sita's phone shows "Crispy Curves asks for your photo" within 2 minutes

#### Scenario: an ask is already open
- WHEN the owner taps again while the ask is open
- THEN nothing new is sent, and the page still says when it was asked

#### Scenario: a member without the app
- WHEN the owner opens the page of a member who does not use the app
- THEN no "Ask for a photo" shows, and the page says "Ravi does not use the app yet. Take the photo at the desk."

#### Scenario: no internet at the desk
- WHEN the ask cannot reach the server
- THEN the page says "That did not send. Please try again." and no ask is made

#### Scenario: a trainer
- WHEN a trainer opens Sita's page
- THEN no "Ask for a photo" shows

### Requirement: The member sends a photo from the app (F454)
A member with an open ask SHALL see the card "Add your photo for {gym}" on the Gym tab with "Take photo", "Choose from
gallery" and "Not now", and the line "Only {gym}'s staff see this photo.". A sent photo SHALL replace the gym's photo
of that member and tell the desk.

#### Scenario: Sita takes a photo
- WHEN Sita taps "Take photo", takes one and uses it
- THEN the card says "Sending…", then "Sent. Crispy Curves can now see your photo.", and the card goes

#### Scenario: Sita picks from the gallery
- WHEN Sita taps "Choose from gallery" and picks a photo
- THEN the app sends a shrunk copy, and the same "Sent" line shows

#### Scenario: Not now
- WHEN Sita taps "Not now"
- THEN the card goes, the ask closes, and the desk's page says "Not added yet."

#### Scenario: the send fails
- WHEN the send cannot reach the server
- THEN the card says "Your photo did not send. Please try again." and keeps its buttons

#### Scenario: the alert is tapped while the app is closed
- WHEN Sita taps the alert and the app is not running
- THEN the app opens the Gym tab with the card

#### Scenario: an iPhone member
- WHEN Sita uses an iPhone
- THEN the card and the pick work the same, and the alert comes once F444 is live

#### Scenario: the member left the gym
- WHEN Sita leaves the gym while the ask is open
- THEN the ask closes and no card shows

#### Scenario: still works: her Profile photo
- WHEN Sita sends a photo to the gym
- THEN her own Profile photo on the phone does not change

### Requirement: The desk is told when the photo comes (F454)
When a member sends a photo, the panel SHALL show it on the member's page and the bell SHALL say "{first} added their
photo.", with an alert to the admin devices that have alerts on.

#### Scenario: the photo arrives
- WHEN Sita sends her photo
- THEN within 70 seconds the bell says "Sita added their photo.", the admin phone shows the alert, and her page shows the photo

#### Scenario: still works: the desk request line
- WHEN a member asks the desk to add them
- THEN the bell shows the request as today
