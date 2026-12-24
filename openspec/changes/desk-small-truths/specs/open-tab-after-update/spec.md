# open-tab-after-update

States that apply: signed out, owner, front desk, gym kept in one browser, offline, slow network, a form open, installed admin app. Not in this spec: member states (nothing changes in the member app).

## ADDED Requirements

### Requirement: An open tab is told about an update
The admin panel SHALL say that MettleUp was updated when the live site serves another version than the open page, and SHALL never reload by itself.

#### Scenario: the desk comes back to a tab after an update
- WHEN the panel was updated and the desk looks at a tab again that was opened more than an hour ago
- THEN the line "MettleUp was updated. Save what you are doing, then reload this page." shows at the top with the button "Reload"

#### Scenario: the tab stays in view across the update
- WHEN the tab stays in view for 75 minutes after the update
- THEN the same line shows

#### Scenario: nobody is signed in
- WHEN the sign-in page was open across an update
- THEN the same line shows there

#### Scenario: no update
- WHEN the live site serves the same version
- THEN no line shows, also after many hours

#### Scenario: the site gives no clear answer
- WHEN there is no internet, or a Wi-Fi sign-in page or an error page answers, or the new script itself is not there yet
- THEN no line shows, and the next look asks again

#### Scenario: the panel asks seldom
- WHEN a tab is in view for 3 hours, or somebody changes between tabs many times
- THEN it asks our site at most once an hour, and a hidden tab never asks

#### Scenario: the demo gym
- WHEN the demo gym is open across an update
- THEN no line shows

### Requirement: Reload is safe
The button "Reload" SHALL ask first when a form is open or work on this page is not saved, and SHALL load the page only when the site answers.

#### Scenario: something was typed on this page
- WHEN the desk typed something on this page and taps "Reload"
- THEN the question "Something on this page is not saved. Reload now? It will be lost." shows, and "Cancel" changes nothing

#### Scenario: work done by taps only
- WHEN a template of Gym timings was only tapped, a colour was picked in Branding, or an import is under review, and the desk taps "Reload"
- THEN the same question shows

#### Scenario: an import is being saved
- WHEN the members of a file are being saved
- THEN "Reload" is grey until it is done

#### Scenario: our site never answers
- WHEN our site gives no answer in 10 seconds
- THEN the words of "no internet at the tap" show, and the button works again

#### Scenario: reload works
- WHEN nothing was typed on this page and the desk taps "Reload"
- THEN the button reads "Loading…", the new version opens on the same page, the person is still signed in, and the line is gone

#### Scenario: no internet at the tap
- WHEN the site does not answer
- THEN the page is not reloaded, "The page could not be reloaded. Check the internet and try again." shows, and the next tap asks the site again

#### Scenario: a payment waits to be sent
- WHEN a payment waits on this device and the desk reloads
- THEN the payment is still there and is sent once

### Requirement: A wrong answer for a script is not kept
The site SHALL let a browser keep a file under /assets/ only together with a question each time if it is still right.

#### Scenario: a script was gone for a moment
- WHEN a browser asked for a script while its name was gone, and the name is there again
- THEN the browser asks our site again and gets the script, and the panel opens

#### Scenario: a page in the place of a script is not kept for offline use
- WHEN our site answers a script that is gone with a page
- THEN the service worker does not keep that answer, and the older files it has stay

### Requirement: A part that does not load is named as such
The panel SHALL not blame the gym's file, and SHALL offer "Reload", when a part of the page did not load.

#### Scenario: Excel import
- WHEN a good Excel file is picked and the reading part does not load
- THEN "This is not about your file. A part of this page did not load. ..." shows with "Reload"

#### Scenario: Download data
- WHEN the part that makes the file does not load
- THEN "The file was not made, because a part of this page did not load. ..." shows with "Reload", and "Last downloaded" does not change

#### Scenario: the assistant gets an answer that an old page does not know
- WHEN no card can be shown and the panel was updated
- THEN "The AI Assistant did not understand. Say it another way." shows as today, and the update line shows at the top

### Requirement: Neighbours keep working

#### Scenario: still works: a broken file is still called a broken file
- WHEN a damaged Excel file is picked and the reading part did load
- THEN "We couldn't read that file. ..." shows as today, with no "Reload"

#### Scenario: still works: the offline bar and the move bar
- WHEN the device is offline, or the panel is open at the old address
- THEN their bars show and act as today

#### Scenario: still works: a tap on an alert asks before it closes a form
- WHEN a form is open and an alert is tapped
- THEN the same question as today shows
