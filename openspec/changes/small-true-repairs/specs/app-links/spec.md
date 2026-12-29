# app-links

States that do not apply here: verified, paused, request pending, plan expired, no gym. A link opens its page the same way in all of them.

## ADDED Requirements

### Requirement: A link opens its page (today)
The app SHALL open the page of the link that the phone hands it: from the app icon's shortcuts, a widget, a gym's link, a poster or an alert.

#### Scenario: a link while the app is closed (today)
- **WHEN** the app is closed and she opens a link
- **THEN** the page of this link opens

### Requirement: A new screen opens its own link
On Android the app SHALL open the link that made the newest screen, and never the link of an older screen.

#### Scenario: "Log body weight" after an older Start link
- **WHEN** a Start link was opened before, the app still runs, and she taps "Log body weight" on the app icon
- **THEN** Measures opens on body weight, and "Start Push Day A?" does not show

#### Scenario: five quick rounds
- **WHEN** the older Start link and "Log body weight" are opened one after the other, five times
- **THEN** Measures opens each time

#### Scenario: the older link is handled late
- **WHEN** two links come quickly and the app handles the older one after the new screen was made
- **THEN** the new screen opens the newer link

#### Scenario: the router asks two times
- **WHEN** the app asks for the first link of the same screen two times
- **THEN** both answers are the link of this screen

#### Scenario: two quick taps
- **WHEN** she taps the same shortcut two times fast
- **THEN** its page opens, and no older page

#### Scenario: a new screen with no link
- **WHEN** an older Start link was opened before and the app makes a new screen with no link
- **THEN** the first page opens, also when the phone still answers with the older link

### Requirement: The neighbours of a link stay as they are
The app SHALL keep all other ways to open a page (today).

#### Scenario: still works: Resume workout shortcut, Start shortcut and workout widget
- **WHEN** she uses the Resume workout shortcut, the Start shortcut or the workout widget
- **THEN** the workout opens or starts as before, and a Start link that was used before asks first

#### Scenario: still works: gym join link, check-in poster and terms page
- **WHEN** she opens a gym join link or a check-in poster, also while the terms page is open
- **THEN** the join page or the check-in page opens, and with the terms page it waits until that page is closed

#### Scenario: still works: app start with no link and share a file to import
- **WHEN** the app makes a new screen with no link, or she shares a file to it
- **THEN** no older link opens

#### Scenario: still works: iPhone links
- **WHEN** she opens a link on iPhone
- **THEN** its page opens, and the next start with no link opens nothing old

### Requirement: The update page tells the news of the version that the member gets
The app SHALL show the news lines on the update page only when they are about the version that is offered.

#### Scenario: Google Play gives an older version than GitHub
- **WHEN** Google Play offers 0.87.0 and the news file is about 0.88.0
- **THEN** the page says "Version 0.87.0 is ready" and shows no news lines

#### Scenario: Google Play gives the newest version
- **WHEN** Google Play offers 0.88.0 and the news file is about 0.88.0
- **THEN** the page shows that version and its news lines

#### Scenario: still works: update page of a copy from GitHub, "Later" and the update line
- **WHEN** a copy from GitHub finds a newer version, or the member taps "Later"
- **THEN** the page shows that version with its news, and the line on the Workout tab stays until the app is updated
