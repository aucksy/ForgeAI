# help-videos

## ADDED Requirements

### Requirement: A video row shows only with a good link
On a page where a new member stops, the video is a small round button beside the title of the thing that it explains (R-1428); in Settings it is a row. "Row" below means both. The app SHALL show it only when its link is there and is an https YouTube link. It SHALL show no error, no empty space and no waiting sign for a link that is not there. Nothing about the member goes with the ask.

#### Scenario: no internet at the first start
- **WHEN** a new member opens the app with no internet and no kept link
- **THEN** no video row and no empty space show, and every page works as before

#### Scenario: the address answers with empty links
- **WHEN** the address answers "" for both videos
- **THEN** no row shows

#### Scenario: a link is taken away
- **WHEN** a row shows and a good answer now says "" for it
- **THEN** the page she reads does not change; at the next focus of the page the row is gone, and it stays away at the next start, also offline

#### Scenario: a late answer
- **WHEN** a place (not on the first page) is on the screen with no row and the first good answer comes
- **THEN** nothing on the page moves; the row shows when the page gets the focus again

#### Scenario: a new person after the sign-in page
- **WHEN** a new person sees the sign-in page with internet and then opens "Join <gym>" after the answer came
- **THEN** the row is there from the first moment of that page

#### Scenario: the first page, first open, links live
- **WHEN** a new person comes with a gym's code or QR, with internet, and the links are live
- **THEN** the round button appears beside the title of the first page, in a place that was kept from the first moment, and the title does not move

#### Scenario: the first page without a gym
- **WHEN** a person opens the first page without a gym's code
- **THEN** no video button shows, also with live links

#### Scenario: the first page, no link
- **WHEN** the first page opens and the answer has no join link, or no answer comes
- **THEN** she sees no row, the screen reader finds none, and no button moves while she is on the page

#### Scenario: the address is not live yet
- **WHEN** the address answers 404 and no link was ever kept
- **THEN** no row and no error show, and the fault is in the log

#### Scenario: a broken answer
- **WHEN** links are kept and the answer is not JSON, misses a value, is a server error, or takes more than 5 seconds
- **THEN** the kept rows stay as they are

#### Scenario: a link that is not YouTube
- **WHEN** the answer holds a link to another site, or one that is not https
- **THEN** that row does not show, and the other video's good link still shows

#### Scenario: offline later
- **WHEN** links were kept and the member opens the app offline
- **THEN** the rows show at once; a tap opens YouTube, which says itself that there is no internet

#### Scenario: few asks
- **WHEN** several places get the focus in one start of the app
- **THEN** one ask runs at a time; none goes out for 60 minutes after a good answer; after a failed ask one more is allowed when a place gets the focus, or the app comes back, 30 seconds or more later

#### Scenario: no ask during a workout
- **WHEN** a workout is open, or no page with a video place has the focus
- **THEN** nothing is asked

#### Scenario: an older app version
- **WHEN** a member has an app from before this change
- **THEN** nothing changes for her

### Requirement: A row opens the video on YouTube
A tap SHALL open the link outside the app. Nothing plays by itself and no pop-up opens before the tap.

#### Scenario: a tap with the YouTube app
- **WHEN** the member taps a row and YouTube is installed
- **THEN** the video opens in YouTube; when she comes back and the app is still open, the same page shows with what she typed

#### Scenario: the phone closed the app meanwhile
- **WHEN** the phone closed the app while she watched
- **THEN** on the welcome with a gym's code she lands on the "Join <gym>" page of the same gym and types the number again; else on the Workout tab, and the Gym tab has her next step

#### Scenario: the YouTube app is not installed
- **WHEN** she taps and there is no YouTube app
- **THEN** the browser opens the video; if nothing can open it, the app says "Couldn’t open the video"

#### Scenario: dark and light
- **WHEN** the app is dark or light
- **THEN** the Hindi line, the English line and the play sign are easy to read, and no Hindi letter is cut or drawn as a box, on Android and iPhone

#### Scenario: the screen reader name
- **WHEN** a screen reader reaches the round button
- **THEN** its name is "Help video in Hindi, opens YouTube" and it is a button; a row in Settings says its Hindi line and its English line

#### Scenario: easy to tap
- **WHEN** a member taps the round button or just beside it
- **THEN** the video opens: the touch area is at least 48 by 48, and a long title goes over two lines beside it

### Requirement: Join video
The join video SHALL stand beside the title: on the first page with a gym's code, on the "Join <gym>" page after a QR scan, on the join card of the Gym tab with no gym, on Find my gym, on the verify page, and on the "My membership" card of a member who is not verified, not found or has no plan yet.

#### Scenario: the Gym tab with no gym
- **WHEN** a member with no gym opens the Gym tab
- **THEN** the button stands one time, beside "Join your gym", or beside the title of the remembered gym's card

#### Scenario: the page after a QR scan
- **WHEN** a new member opens "Join <gym>" by QR and her number is not verified yet
- **THEN** the button stands at the top right (in the app on the row of the back arrow); on the look for a verified number there is none

#### Scenario: the number is not on the list
- **WHEN** the verify page says that her number is not on the list, or that the desk could not find her membership
- **THEN** the button stands beside the title of that card and opens the join video

#### Scenario: one title for a number that is not on the list
- **WHEN** Find my gym (for a member in a gym) or the "My membership" card has the title "Your number is not on the list"
- **THEN** the button looks and sounds as on the other pages

#### Scenario: the My membership card
- **WHEN** the card says that she is not verified, that her number is not on the list, that the desk could not find her, or "No plan yet"
- **THEN** the button stands beside the title of the card, also when the gym takes no members online

#### Scenario: a member with a plan
- **WHEN** she has a running or an ended plan, or her request waits at the desk
- **THEN** no join row shows on the Gym tab

#### Scenario: under 18
- **WHEN** a member under 18 sees these pages
- **THEN** the same buttons show, and no word of them names the desk

### Requirement: Workout video
The workout video SHALL stand on the Workout tab until the first finished workout, and never while a workout is open.

#### Scenario: a new member
- **WHEN** a member with no finished workout and no routine opens the Workout tab
- **THEN** the button stands beside the title of the body-part card

#### Scenario: a saved routine, short layout
- **WHEN** she has no finished workout and saved routines of her own
- **THEN** the button stands beside "Routines"

#### Scenario: a followed or trainer's plan
- **WHEN** she has no finished workout and follows a plan, or her trainer sent one, so the body-part card is slim
- **THEN** the button stands beside the title of the body-part card

#### Scenario: the first finished workout
- **WHEN** she finishes her first workout and comes back to the Workout tab
- **THEN** the row is not there, and it does not flash

#### Scenario: a new phone with old workouts
- **WHEN** a member signs in on a new phone and her old workouts come back
- **THEN** the row does not show, not even for a moment while they come

#### Scenario: a workout is open
- **WHEN** a workout is open
- **THEN** no video row shows on the Workout tab or on the workout pages

### Requirement: Both videos in Help
Both videos SHALL stay in Settings, "Help and feedback", for every member.

#### Scenario: find the videos later
- **WHEN** a member with a gym and workouts opens Settings
- **THEN** "Help and feedback" has the grey line "हिंदी वीडियो · Videos in Hindi", and the page shows both rows under "Send"

#### Scenario: only one link is there
- **WHEN** one of the two links is ""
- **THEN** the page shows the other row alone; with no link, no heading and no grey line show

### Requirement: What stands near the rows stays (today)
The pages that get a row SHALL keep their buttons, words and order.

#### Scenario: still works: the first page
- **WHEN** a person opens the first page
- **THEN** the sign-in buttons, "I am under 18", "Not now", the other ways and the "Everything erased." note keep their order and place, and the restore screen has no row

#### Scenario: still works: joining by QR
- **WHEN** she scans a gym's QR on a new phone or in the app
- **THEN** the sign-in page, "Join <gym>", the main button and "Verify later" work as before

#### Scenario: still works: joining from the Gym tab
- **WHEN** a member with no gym opens the Gym tab
- **THEN** the join card, the remembered gym, "Gym added you", the perks and "Recommend MettleUp to my gym" stand and work as before

#### Scenario: still works: Find my gym
- **WHEN** she looks for her gym by number
- **THEN** the form, the no-gym card, the in-a-gym card and the WhatsApp wait are as before

#### Scenario: still works: verify and not on the list
- **WHEN** she verifies in the welcome, after a QR join or on the verify page
- **THEN** "Become a member", "Ask the desk to add me" and "Skip for now" work as before

#### Scenario: still works: the membership card
- **WHEN** a member of a gym opens the Gym tab
- **THEN** the plan, the waiting request, renew or pause and the front desk button are as before

#### Scenario: still works: the Workout tab order
- **WHEN** any member opens the Workout tab
- **THEN** Up next, the body-part card, the routines and, at the end, "Coming from Hevy or Strong?" keep their order

#### Scenario: still works: Help and feedback
- **WHEN** a member opens "Help and feedback"
- **THEN** she can type, send and read "Your questions", and the Help group has its 3 rows

#### Scenario: still works: erase and backup
- **WHEN** she erases all data, or saves a backup
- **THEN** the kept links go with the erase and are not in the backup

#### Scenario: still works: the trainer's video
- **WHEN** a trainer gave an exercise a video
- **THEN** "Watch your trainer" shows and opens as before

#### Scenario: still works: test builds and the privacy list
- **WHEN** a store build is made
- **THEN** it has no made-up link, and the privacy list names every address
