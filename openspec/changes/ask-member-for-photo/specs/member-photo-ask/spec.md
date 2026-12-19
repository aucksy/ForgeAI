## ADDED Requirements

### Requirement: Desk photos (today)
The owner and staff SHALL be able to take or upload a member's photo on the member's page and on Add member. The photo
is kept in the gym's own store and shown only inside the panel.

#### Scenario: still works: the desk takes a photo
- WHEN the owner taps "Take photo" on Sita's page and uses a photo
- THEN Sita's photo shows on her page and in the member list

### Requirement: The desk asks the member for a photo (F454)
Anyone who can take a desk photo SHALL see "Ask for a photo" on the page of a member whose app is linked to this gym
and can show the card. A tap SHALL make one open ask and, when the member has alerts, send an alert. Asks follow
design D3 and D4.

#### Scenario: the owner asks (owner's case F454)
- WHEN the owner taps "Ask for a photo" on Sita's page, and Sita's Android app has alerts on
- THEN the page says "Asked Sita for a photo on 19 Dec.", and Sita's phone shows the gym's alert "Please add your photo so the desk knows you when you come in." within 2 minutes

#### Scenario: the member gets no alert
- WHEN Sita uses an iPhone before F444, or has gym alerts off
- THEN the page says "Sita will see it when they next open the app."

#### Scenario: an ask is already open
- WHEN the owner or a second desk taps again while the ask is open
- THEN no second ask is made and nothing new is sent

#### Scenario: asked again too soon
- WHEN Sita tapped "Not now" 3 days ago
- THEN the page says "Not added yet." and "You can ask again on {day}." with no button

#### Scenario: an ask expires
- WHEN 14 days pass with no answer
- THEN the ask ends, the card goes from the app, and the button shows again

#### Scenario: a member without the app, or with an older app
- WHEN the member does not use the app, or their app is too old to show the card
- THEN no "Ask for a photo" shows, and the page says "Ravi does not use the app yet. Take the photo at the desk."

#### Scenario: no internet at the desk
- WHEN the ask cannot reach the server
- THEN the page says "That did not send. Please try again." and no ask is made

#### Scenario: the server is not updated yet, or the demo gym
- WHEN the server has no ask functions, or the panel shows the demo gym
- THEN no "Ask for a photo" shows

### Requirement: The member sends a photo from the app (F454)
A member with an open ask SHALL see the card "Add your photo for {gym}" on the Gym tab with "Take photo", "Choose from
gallery" and "Not now", and the line "{gym}'s team uses this photo to know you at the desk.". The app SHALL send only
a shrunk photo (design D7), only while the ask is open, once.

#### Scenario: Sita takes a photo
- WHEN Sita taps "Take photo", takes one and uses it
- THEN the card says "Sending…", then "Sent. Crispy Curves can now see your photo.", and the card goes

#### Scenario: Sita picks from the gallery
- WHEN Sita picks a photo from the gallery
- THEN the app sends a 400 px copy, and the same "Sent" line shows

#### Scenario: Android closes the app behind the camera
- WHEN the app restarts after the camera with the picture waiting
- THEN the Gym tab sends that picture for the gym, and the Profile photo does not change

#### Scenario: Not now
- WHEN Sita taps "Not now"
- THEN the card goes, the ask ends, and the desk's page says "Not added yet."

#### Scenario: the send fails
- WHEN the send cannot reach the server
- THEN the card says "Your photo did not send. Please try again." and keeps its buttons

#### Scenario: the send timed out but saved
- WHEN the first send saved but its answer was lost, and Sita taps again
- THEN the app reads ok and shows "Sent", with one photo saved

#### Scenario: the photo is too big
- WHEN the photo is still over 95,000 bytes at the lower quality
- THEN the card says "Your photo did not send. Please try another photo."

#### Scenario: two phones
- WHEN Sita sends from one phone and taps "Not now" on the other
- THEN the first answer wins, and the other phone's card goes at its next read

#### Scenario: a send with no open ask
- WHEN an app sends a photo with no open ask
- THEN the server refuses it and nothing is saved

#### Scenario: the alert is tapped while the app is closed
- WHEN Sita taps the alert and the app is not running
- THEN the app opens the Gym tab with the card

#### Scenario: an iPhone member
- WHEN Sita uses an iPhone
- THEN the card and the pick work the same, and the alert comes once F444 is live

#### Scenario: the member left the gym
- WHEN Sita leaves the gym while the ask is open
- THEN the ask ends and no card shows

#### Scenario: still works: her Profile photo
- WHEN Sita sends a photo to the gym
- THEN her own Profile photo on the phone does not change

### Requirement: The desk is told and keeps control of the photo (F454)
When a member sends a photo, the bell SHALL say "{first} added their photo." as an urgent alert to the admin devices
that have alerts on, and the page SHALL show the photo with "Sent by {first} from the app on {day}". A photo taken at
the desk SHALL stay until the desk picks the sent one.

#### Scenario: the photo arrives
- WHEN Sita sends her photo and the gym had no photo of her
- THEN within 70 seconds the bell says "Sita added their photo.", the admin phone shows the alert, and her page shows the photo with no reload

#### Scenario: the desk had taken a photo
- WHEN the desk took Sita's photo earlier and Sita sends one from the app
- THEN the page shows both with "Use this photo" and "Keep the current photo", and the desk photo stays until the desk taps "Use this photo"

#### Scenario: still works: other alerts
- WHEN a member asks the desk to add them, joins, or gets a gym reply
- THEN those alerts arrive as today

### Requirement: The privacy notice covers the sent photo (F454)
The privacy notice in English and Hindi SHALL say, before this ships, that a member may send a photo to their gym from
the app, who sees it, how long it is kept, the 7-day locked backup copy, and how to ask for it to be deleted.

#### Scenario: the notice is read
- WHEN a member opens the privacy notice after this ships
- THEN section 4B and section 6 name the photo sent from the app, and "What changed" names it once
