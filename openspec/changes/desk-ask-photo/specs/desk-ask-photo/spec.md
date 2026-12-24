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
- **WHEN** the gym added her already, closed her request, takes no requests, a "Become a member" request of hers waits, she asked
  3 times that day, or there is no internet
- **THEN** she sees the same card or line as before, and no photo page opens

### Requirement: The photo page comes after the request
The app SHALL open the page "Add your photo" one time for one request, only after the server confirmed the request, and
only when the server says that it can take a photo and has none. The page SHALL never delay or stop the request.

#### Scenario: request sent (owner's case F584)
- **WHEN** an adult member in the set-up app taps "Ask the desk to add me" (Find my gym, Gym tab or verify page) and it is sent
- **THEN** the desk has the request before the page opens, and the page opens right after it
- **AND** the page says why the gym wants a photo, who sees it, and shows "Take a photo", "Choose from gallery" and
  "Skip for now"

#### Scenario: request sent on the welcome
- **WHEN** a new member sends the request on the welcome, before the app's tabs show
- **THEN** she sees "Request sent" as today, and the page opens as the first page when the welcome has ended and the tabs show
- **AND** if a gym link, a check-in or a gym pick waits, that opens as today, and she finds "Add your photo" on the Gym tab

#### Scenario: skip
- **WHEN** she taps "Skip for now" or "Continue without a photo", goes Back, or swipes the page away on iPhone, also at the preview
- **THEN** the page closes, the request stays, nothing was sent, and no photo stays on the phone
- **AND** the Gym tab card shows "Add your photo"

#### Scenario: one time for one request
- **WHEN** she skipped, and then taps "Ask the desk to add me" again while the same request waits
- **THEN** the page does not open by itself again
- **AND** for a new request, at this gym or at another gym, it opens one time

#### Scenario: under 18
- **WHEN** the profile says the member is under 18, also when she typed her age after the ask
- **THEN** the photo page and "Add your photo" are not shown
- **AND** the server refuses a photo without an open desk request

#### Scenario: old and new versions together
- **WHEN** the server or the app is older
- **THEN** no photo page opens, the card has no photo line, and nothing shows an error
- **AND** with an older panel the photo is on her member page after "Add as member", and the desk can remove it there

#### Scenario: still works: the question about notifications after a request
- **WHEN** the photo page closes in any way
- **THEN** the phone's question about notifications comes then, never on top of the photo page
- **AND** when no photo page opened, and on the welcome, it comes at the same moment as before

### Requirement: One clear photo with a preview
The member SHALL see the photo before it is sent and SHALL be able to take another. The app SHALL send one new square
JPEG of 320 by 320 pixels with no place, time or phone model in it. The app SHALL do no face recognition.

#### Scenario: take a photo
- **WHEN** she takes a photo and taps "Use this photo"
- **THEN** the page says "Sending your photo…" and then "Your photo is added. The staff at {gym} can see it with your request."
- **AND** the preview and the desk show the face upright

#### Scenario: choose from the gallery
- **WHEN** she chooses a picture from the gallery, on iPhone also with "Limited access" or no access to Photos
- **THEN** the phone's own picker opens, the app gets only the picture that she picks, and she sees the same preview with
  "Choose another"

#### Scenario: camera permission refused
- **WHEN** she does not allow the camera, now or earlier
- **THEN** the page says "MettleUp cannot use your camera. Allow the camera in your phone's settings, or choose a photo from
  your gallery." and offers "Choose from gallery", "Open settings" and "Skip for now"

#### Scenario: no photo comes back
- **WHEN** the phone has no camera, the gallery does not open, or the picture cannot be used
- **THEN** the page says it in simple words and offers another way and "Skip for now"
- **AND** when she closes the camera or the gallery herself, the page is as it was before

#### Scenario: still works: the profile photo and the other photos
- **WHEN** she sends a photo to the gym, or Android closes the app while she takes a profile, progress, exercise, chat or workout photo
- **THEN** her profile photo and progress photos are unchanged, and a left-over photo goes only to the page that asked for it

### Requirement: A send that fails is said at once, and the phone keeps nothing
When a send fails the app SHALL keep the page open with the photo, say it, and offer "Try again" and "Continue without a
photo". The app SHALL not send a photo by itself later. After the page is closed the app SHALL keep no photo on the phone.

#### Scenario: no internet, a slow network or a server error
- **WHEN** the send has no good answer within 15 seconds
- **THEN** the page keeps the photo and says "We could not send your photo. Please try again. You can also continue without a photo and add it later on the Gym tab."
- **AND** "Try again" sends the same photo, and the desk sees it within 70 seconds

#### Scenario: a new photo cannot be sent and the request has a photo already
- **WHEN** she opened the page with "Change photo" and the send of the new photo has no good answer
- **THEN** the page says "We could not send your new photo. Please try again, or keep the photo that is with your request."
- **AND** "Keep my old photo" closes the page and sends nothing, so the photo that was with the request stays

#### Scenario: the answer got lost
- **WHEN** the server stored the photo but the answer did not arrive, or the app was closed while it was sending
- **THEN** "Try again" gets a yes and the server keeps one photo, and the next start of the app sends nothing
- **AND** the Gym tab card shows what the server has, and she can remove the photo there

#### Scenario: still works: sign out and Delete account
- **WHEN** she signs out, or a member with no request deletes the account
- **THEN** both work as before, and no photo and no left-over camera file of this page is on the phone

### Requirement: The member can change or remove the photo while the request waits
The Gym tab card SHALL say if a photo is with the request and SHALL let her add, change or remove it.

#### Scenario: change the photo
- **WHEN** she taps "Change photo" and sends a new one, on this phone or on another phone
- **THEN** the request has the newest photo only, and the desk sees it within 70 seconds

#### Scenario: remove the photo
- **WHEN** she taps "Remove my photo" and confirms, also when the gym's MettleUp plan has ended
- **THEN** the server deletes it, the page says "Your photo is removed. Your request is still with the desk.", and the desk's row
  and an open form show no photo within 70 seconds
- **AND** with no internet the page says "We could not remove your photo. The desk may still see it. Please try again."

### Requirement: Only that gym's team can see the photo
The photo SHALL be stored in a private table with no web address. The owner and every signed-in staff member of that gym
SHALL be able to see it, and nobody else.

#### Scenario: a person outside the gym's team
- **WHEN** another gym, another member, a visitor or a person at HQ asks for the photo
- **THEN** no photo is given
- **AND** a member's own key reaches only her own request, to send and to remove

#### Scenario: too many or too big
- **WHEN** a member sends a 6th different photo on one day, or a picture over 80,000 characters, or not a JPEG
- **THEN** the server refuses it, the stored photo stays, and the request stays

### Requirement: The desk sees the photo and keeps control
The panel SHALL show the photo on the open request and on the "Add as member" form. A photo that a member sent SHALL never
replace the desk's own photo, and SHALL stay away after the desk removed it.

#### Scenario: the photo comes after the request
- **WHEN** the desk has the request open and the member sends her photo
- **THEN** the row shows the photo within 70 seconds, with no second alert

#### Scenario: Add as member
- **WHEN** the desk taps "Add as member" and saves
- **THEN** the form had the photo in its photo row, and it is now the member's photo until the gym removes it
- **AND** the copy with the request is deleted after the member record has the photo

#### Scenario: the request goes to a record that exists
- **WHEN** the desk uses "Update number on this record", "Same person" or "Mark joined and open"
- **THEN** a member with no photo gets the sent photo
- **AND** a member with a desk photo keeps it, and the sent photo is deleted

#### Scenario: the desk removes the photo on the form
- **WHEN** the desk taps "Remove photo" and then saves, or then taps "Bring them back"
- **THEN** the request is marked "no photo" first, and the member gets no photo from the request, also after a reload
- **AND** a photo that she sends after that is not stored, and she sees that she can ask the front desk

#### Scenario: the desk takes its own photo on the form
- **WHEN** the desk takes a photo and saves a new member, uses "Same person" or "Bring them back", or saves again after the plan failed
- **THEN** the desk's photo is the member's photo and the sent photo is deleted

#### Scenario: the desk answers while the page is open
- **WHEN** she taps "Use this photo" or "Remove photo" after the desk added her or closed her request
- **THEN** nothing is stored or removed
- **AND** added: the page says "{gym} added you to their member list. To add or change your photo, please ask the front desk."
- **AND** closed: the page closes, and she sees the closed card of today

#### Scenario: still works: the desk takes, changes and removes a photo
- **WHEN** the desk uses the photo buttons on the member page or on Add member
- **THEN** they work as before

#### Scenario: still works: the desk saves when the photo step fails
- **WHEN** the copy of the photo fails on the server
- **THEN** the desk's save is kept, the member is added, and the sent photo stays with the request until its 30 days end

#### Scenario: still works: two desks on one request
- **WHEN** two desks answer the same request
- **THEN** the second one sees "already handled" as before, and nothing is saved twice

#### Scenario: still works: a "Become a member" request with a photo
- **WHEN** a person sends the web join page with a photo
- **THEN** the desk sees it as before, for 30 days

### Requirement: The photo goes away by a rule
A photo SHALL stay only as long as the gym has a reason for it.

#### Scenario: the request ends without a yes
- **WHEN** the desk taps "Close as not a member", or 30 days pass after the photo was sent
- **THEN** the photo is deleted, at once or by the nightly clean-up

#### Scenario: she leaves
- **WHEN** she leaves the gym or deletes her account while the request waits, also when the gym's MettleUp plan has ended, or
  the gym removes her as a test member
- **THEN** the photo is deleted at once

#### Scenario: she is found to be under 18
- **WHEN** the under 18 delete runs
- **THEN** the photo of a request that waits is deleted at once
- **AND** after the join, the member photo that came from the app is deleted too, and a photo that the desk took stays

#### Scenario: still works: the nightly clean-up and copy
- **WHEN** the night run is over
- **THEN** both report good, and the restore drill has the same number of rows

### Requirement: The notice and the permission words say it
The privacy notice in English and Hindi SHALL name this photo, who sees it, how long it stays while the request waits, and
who removes it after she was added. "Use this photo" SHALL be the member's yes; there is no new tick box.

#### Scenario: the notice
- **WHEN** a member opens the privacy notice
- **THEN** it names the photo sent from the app, that gym's team, the times while her request waits, who removes it after she was
  added, and what happens when she is found to be under 18
- **AND** the phone's questions about the camera and the photos name "a photo for your gym"

#### Scenario: still works: one tick, one time
- **WHEN** a member with a gym opens the new version
- **THEN** she is asked once to agree to the new notice, and not again
