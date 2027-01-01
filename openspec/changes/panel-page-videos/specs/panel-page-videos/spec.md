# panel-page-videos

## ADDED Requirements

### Requirement: One address gives the help videos of the gym panel
The panel's server SHALL answer `GET /api/panel-videos` with the list of videos that are ready, with no sign-in, and SHALL keep nothing about the caller. All videos SHALL stand in one small file.

#### Scenario: videos are ready
- **WHEN** the panel asks for the list
- **THEN** each video has its key, pages, Hindi title, line in two languages, length and YouTube link
- **AND** the answer tells search engines not to list it

#### Scenario: an entry with no link or a wrong link
- **WHEN** an entry has no link, or a link that is not one video on YouTube
- **THEN** that entry is not in the answer, and the others are
- **AND** a wrong link makes the test of that file red

#### Scenario: another way to ask
- **WHEN** the address gets anything but GET or HEAD
- **THEN** it answers 405

### Requirement: A page with a video has a button beside its title
The gym panel SHALL show a round play button beside the title of a page that has one or more videos for this person, and nothing on a page that has none.

#### Scenario: owner, page with videos
- **WHEN** the owner opens Members and the server gives three videos for it
- **THEN** the play button stands beside "Members"
- **AND** on a computer it also says "Help videos"

#### Scenario: page with no video
- **WHEN** a page has no video
- **THEN** there is no button and no empty space

#### Scenario: another address of the same page
- **WHEN** the person opens a tab, a filter or a search of a page, for example the tab Dues of Money
- **THEN** the button is the same as on the page itself

#### Scenario: front desk
- **WHEN** the front desk opens a page whose only video is about work of the owner
- **THEN** there is no button
- **AND** on a page with both kinds, the list has only the videos of work that the desk may do

#### Scenario: the AI Assistant page
- **WHEN** the owner opens the page of the AI Assistant and it has a video
- **THEN** the button stands beside its title too, and not in the side panel

#### Scenario: a page this person cannot open
- **WHEN** the front desk opens the address of a page of the owner
- **THEN** there is no button

#### Scenario: nothing moves
- **WHEN** the answer comes after the page is drawn
- **THEN** no other part of the page moves up or down
- **AND** only a long name of one member on a phone may take a second line, once for each opening of the panel

#### Scenario: narrow phone
- **WHEN** the phone is 320 px wide
- **THEN** the title, the button and the date of Today stand on one line, and the page does not move sideways

#### Scenario: demo gym
- **WHEN** a visitor uses the demo gym
- **THEN** there is no button, and the panel does not ask for the list

### Requirement: The button opens a short list
A tap on the button SHALL open a list of the videos for this page. Each row SHALL open its video on YouTube in a new tab.

#### Scenario: open and watch
- **WHEN** the person taps the button and then a video
- **THEN** YouTube opens in a new tab, and the panel keeps the page and the list

#### Scenario: one video
- **WHEN** the page has one video
- **THEN** the list opens with one row, and every line speaks of one video ("Help video")

#### Scenario: see all
- **WHEN** the person taps "See all help videos"
- **THEN** Help and feedback opens at the card of all videos, and the videos are open

#### Scenario: close
- **WHEN** the person uses Escape or the cross
- **THEN** the list closes and the keyboard is on the button again

#### Scenario: another page
- **WHEN** the person goes to another page while the list is open
- **THEN** the list is closed there

#### Scenario: Hinglish
- **WHEN** the panel is in Hinglish
- **THEN** every line of the list is in Hinglish, and the Hindi title stays in Hindi letters

### Requirement: A bad network never disturbs the page
The panel SHALL never wait for the list of videos and SHALL never show an error about it.

#### Scenario: slow answer
- **WHEN** the answer is slow or does not come
- **THEN** the page works as always, with no button, and the next page change asks again

#### Scenario: no internet at the start
- **WHEN** the panel opens with no internet and the internet comes back
- **THEN** the button comes without a reload

#### Scenario: internet lost later
- **WHEN** the person opens the list with no internet
- **THEN** the list says first "You are offline. Connect to the internet to watch a video."

#### Scenario: YouTube is blocked
- **WHEN** the person's network blocks YouTube
- **THEN** the list, which is still open, says what to do: "Video not opening? Your Wi-Fi may block YouTube. Try mobile data."

#### Scenario: a new video while the panel stays open
- **WHEN** we add a video and the panel stays open
- **THEN** the next page change after one hour shows it, with no reload

### Requirement: Help and feedback has all the videos
The page "Help and feedback" SHALL have one card with every video that this person may see, grouped by page.

#### Scenario: all videos
- **WHEN** the owner taps "Show all 12 videos"
- **THEN** the videos stand under the name of their page, each one once

#### Scenario: three or fewer
- **WHEN** there are three videos or fewer
- **THEN** they show at once, with no "Show all" button

#### Scenario: none
- **WHEN** there is no video
- **THEN** there is no card

### Requirement: The neighbours stay as they are
The change SHALL not alter the member videos, the dots of new features, or the title bars.

#### Scenario: still works: a page title with its buttons
- **WHEN** a page with no video opens
- **THEN** its title bar is the same as before

#### Scenario: still works: the dot of a new feature
- **WHEN** a page has a dot and a video
- **THEN** both stand beside the title, the dot first

#### Scenario: still works: the two member videos
- **WHEN** the member app asks `/api/videos`
- **THEN** the answer is the same as before this change

#### Scenario: still works: a quiet panel
- **WHEN** the panel stays open and nobody uses it
- **THEN** it asks our server as often as before this change

#### Scenario: still works: asking for help
- **WHEN** the owner writes a message in Help and feedback
- **THEN** it is sent as before
