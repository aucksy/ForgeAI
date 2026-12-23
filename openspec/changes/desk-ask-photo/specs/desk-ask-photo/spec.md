# desk-ask-photo: a photo of the face with "Ask the desk to add me"

## ADDED Requirements

### Requirement: A member not on the list can ask the desk (today)
An adult member with a verified number that is not on the gym's list SHALL be able to send her name and number to the
desk with "Ask the desk to add me", from Find my gym, the Gym tab and the verify page. The Gym tab SHALL show that the
request waits until the desk answers.

#### Scenario: still works: the request goes out without a photo
- **WHEN** the member taps "Ask the desk to add me" and then "Skip for now"
- **THEN** the desk has the same request and the same alert as before this change
- **AND** the Gym tab shows "Your request is with the {gym} desk"

#### Scenario: still works: every other answer to the ask
- **WHEN** the gym added her already, closed her request, takes no requests, or she asked 3 times that day
- **THEN** she sees the same card or line as before, and no photo page opens

### Requirement: The photo page comes after the request
The app SHALL open the page "Add your photo" one time for one request, only after the server confirmed the request, and
only when the server says that it can take a photo and has none. The page SHALL never delay or stop the request.

#### Scenario: request sent (owner's case F584)
- **WHEN** an adult member taps "Ask the desk to add me" in any of the 3 places and the request is sent
- **THEN** the desk has the request before the page opens
- **AND** the page says why the gym wants a photo, who sees it, and shows "Take a photo", "Choose from gallery" and
  "Skip for now"

#### Scenario: skip
- **WHEN** she taps "Skip for now", the Android Back button, or swipes back on iPhone
- **THEN** the page closes, the request stays, and the page does not open by itself again for this request
- **AND** the Gym tab card shows "Add your photo"

#### Scenario: under 18
- **WHEN** the profile says the member is under 18
- **THEN** "Ask the desk to add me", the photo page and "Add your photo" are not shown
- **AND** the server refuses a photo without an open desk request

#### Scenario: an older server
- **WHEN** the server's answer has no word about a photo
- **THEN** no photo page opens and the Gym tab card has no photo line

#### Scenario: an older app
- **WHEN** an older app asks a server that can take photos
- **THEN** it works as before and shows no error

#### Scenario: a request from "Become a member" waits
- **WHEN** the member has an open request from the web join page
- **THEN** no photo page opens

#### Scenario: no request possible while offline
- **WHEN** the ask itself has no internet
- **THEN** she sees the "try again" of today, and no photo page opens

#### Scenario: still works: the question about notifications after a request
- **WHEN** the photo page closes in any way
- **THEN** the phone's question about notifications comes then, never on top of the photo page
- **AND** when no photo page opened, it comes at the same moment as before

### Requirement: One clear photo with a preview
The member SHALL see the photo before it is sent and SHALL be able to take another. The app SHALL send one new square
JPEG of 320 by 320 pixels with no place, time or phone model in it. The app SHALL do no face recognition.

#### Scenario: take a photo
- **WHEN** she takes a photo and taps "Use this photo"
- **THEN** the page says "Sending your photo…" and then "Photo added. {gym} can see it with your request."

#### Scenario: choose from the gallery
- **WHEN** she chooses a picture from the gallery
- **THEN** she sees the same preview, with "Choose another"

#### Scenario: nothing is sent before her yes
- **WHEN** she sees the preview and closes the page
- **THEN** nothing was sent, and the photo is deleted from the app's folder

#### Scenario: a photo that is turned
- **WHEN** the phone stores the picture on its side
- **THEN** the preview and the desk show the face upright

#### Scenario: camera refused
- **WHEN** she does not allow the camera
- **THEN** the page says so and offers "Choose from gallery" and "Open settings"

#### Scenario: no camera, or the gallery does not open
- **WHEN** the phone has no camera, or the gallery fails
- **THEN** the page says it in one sentence and offers the other way and "Skip for now"

#### Scenario: camera or gallery closed with no photo
- **WHEN** she closes the camera or the gallery without a photo
- **THEN** the page is as it was before

#### Scenario: a picture that cannot be used
- **WHEN** the picture cannot be read or stays too big
- **THEN** the page says "We could not use this photo. Please try another photo."

#### Scenario: Android closed the app behind the camera
- **WHEN** Android closes the app while the camera is open, and she comes back
- **THEN** the app opens the photo page with the preview of that photo

#### Scenario: still works: a profile photo after Android closed the app
- **WHEN** the same happens while she takes a profile photo
- **THEN** the photo is a profile photo, and the photo page does not open

#### Scenario: still works: the profile photo and its copy
- **WHEN** she sends a photo to the gym
- **THEN** her profile photo and progress photos are unchanged

### Requirement: The photo is sent again after a bad network
The app SHALL keep an accepted photo on the phone until the server answers, for at most 24 hours, and SHALL send it again
by itself. The photo SHALL not be in a backup of the phone.

#### Scenario: no internet or a slow network
- **WHEN** the send has no answer within 15 seconds
- **THEN** the page says "No internet right now. We will send your photo when you are back online."
- **AND** the app sends it when it comes to the front, starts, or the Gym tab opens

#### Scenario: the answer got lost
- **WHEN** the server stored the photo but the answer did not arrive, and the app sends it again
- **THEN** the server answers yes and keeps one photo

#### Scenario: the app was closed while sending
- **WHEN** the app is closed during the send
- **THEN** the next start sends the photo

#### Scenario: not sent in 24 hours
- **WHEN** 24 hours pass without an answer
- **THEN** the phone deletes the photo and the Gym tab card shows "Add your photo"

#### Scenario: she changes the gym or erases the app's data
- **WHEN** a photo waits and she leaves the gym, joins another, deletes her account or erases all data
- **THEN** the photo is deleted from the phone and never sent

### Requirement: The member can change or remove the photo while the request waits
The Gym tab card SHALL say if a photo is with the request and SHALL let her add, change or remove it.

#### Scenario: change the photo
- **WHEN** she taps "Change photo" and sends a new one
- **THEN** the desk sees only the new one

#### Scenario: remove the photo
- **WHEN** she taps "Remove my photo" and confirms
- **THEN** the server deletes it, the page says "Photo removed.", and the request stays

#### Scenario: remove without internet
- **WHEN** she removes the photo while offline
- **THEN** the page says "Your photo is still there. Please try again when you are online."

#### Scenario: two phones
- **WHEN** she sends a photo from two phones for the same request
- **THEN** the request has the newest photo only

### Requirement: Only that gym's team can read the photo
The photo SHALL be stored in a private table with no web address. Only a key of that gym (owner, or staff who can see its
members) SHALL read it.

#### Scenario: another gym
- **WHEN** a key of gym B asks for the photo of a request at gym A
- **THEN** the answer has no photo

#### Scenario: a member or a visitor
- **WHEN** someone calls the photo tables or the readers without a gym key
- **THEN** the server refuses

#### Scenario: a member can only reach her own request
- **WHEN** a member sends or removes a photo
- **THEN** the server uses only her own key to find the request, and no other request changes

#### Scenario: too many or too big
- **WHEN** a member sends a 6th different photo on one day, or a picture over 80,000 characters, or not a JPEG
- **THEN** the server refuses it, the stored photo stays, and the request stays

#### Scenario: HQ
- **WHEN** a person at HQ opens the gym
- **THEN** no photo is shown

### Requirement: The desk sees the photo and keeps control
The panel SHALL show the photo on the open request and on the "Add as member" form. The desk's own photo SHALL never be
replaced by a photo that a member sent.

#### Scenario: the photo comes after the request
- **WHEN** the desk has the request open and the member sends her photo
- **THEN** the row shows the photo within 70 seconds, with no second alert

#### Scenario: Add as member
- **WHEN** the desk taps "Add as member"
- **THEN** the form has the photo in its photo row, and after saving it is the member's photo

#### Scenario: the desk removes the photo on the form
- **WHEN** the desk taps "Remove photo" on the form and saves the member
- **THEN** the member has no photo

#### Scenario: the number is put on a record that exists
- **WHEN** the desk taps "Update number on this record" and that member has no photo
- **THEN** the sent photo is the member's photo

#### Scenario: the member has a desk photo already
- **WHEN** the request is accepted and the member record has a photo
- **THEN** the desk's photo stays and the sent photo is deleted

#### Scenario: the gym added her while she took the photo
- **WHEN** she taps "Use this photo" after the desk added her, within 24 hours
- **THEN** the photo is on her member record if it had none, and the page says that the gym added her

#### Scenario: the gym closed the request while she took the photo
- **WHEN** she taps "Use this photo" after the desk closed her request
- **THEN** no photo is stored, and she sees the closed card of the Gym tab

#### Scenario: still works: the desk takes, changes and removes a photo
- **WHEN** the desk uses the photo buttons on the member page or on Add member
- **THEN** they work as before

#### Scenario: still works: the desk saves when the photo step fails
- **WHEN** the copy of the photo fails on the server
- **THEN** the desk's save is kept and the member is added

#### Scenario: still works: a "Become a member" request with a photo
- **WHEN** a person sends the web join page with a photo
- **THEN** the desk sees it as before, for 30 days

### Requirement: The photo goes away by a rule
A photo SHALL stay only as long as the gym has a reason for it.

#### Scenario: accepted
- **WHEN** the gym adds her
- **THEN** the photo is on her member record until the gym removes it, and the copy with the request is deleted

#### Scenario: closed as not a member
- **WHEN** the desk taps "Close as not a member"
- **THEN** the photo is deleted at once

#### Scenario: no answer
- **WHEN** 30 days pass after the photo was sent
- **THEN** the nightly clean-up deletes it

#### Scenario: she leaves the gym
- **WHEN** she leaves the gym while the request waits
- **THEN** the photo is deleted at once

#### Scenario: she deletes her account, or the under 18 delete runs
- **WHEN** one of these happens while the request waits
- **THEN** the photo is deleted at once

#### Scenario: still works: Delete account
- **WHEN** a member with no request deletes the account
- **THEN** the result is the same as before

#### Scenario: still works: the nightly clean-up and copy
- **WHEN** the night run is over
- **THEN** both report good, and the restore drill has the same number of rows

### Requirement: The notice and the permission words say it
The privacy notice in English and Hindi SHALL name this photo, who sees it and how long it stays. "Use this photo" SHALL
be the member's yes; there is no new tick box.

#### Scenario: the notice
- **WHEN** a member opens the privacy notice
- **THEN** it names the photo sent from the app, only that gym's team, and the times above
- **AND** no line says that MettleUp never gets any photo of hers

#### Scenario: still works: one tick, one time
- **WHEN** a member with a gym opens the new version
- **THEN** she is asked once to agree to the new notice, and not again

#### Scenario: still works: scan the gym's QR
- **WHEN** a member scans the QR poster
- **THEN** the camera question has the new words and the scan works

## States that do not apply
Paused plan, expired plan with a link, active plan: these members are on the list, so they never see this request.
Signed out: the ask needs a gym link. Watches: no screen.
