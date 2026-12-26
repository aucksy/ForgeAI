## ADDED Requirements

### Requirement: Help and feedback answers questions (today)
The page "Help and feedback" SHALL let every signed-in person of a gym, and the gym of "Start demo" on the welcome page, write to MettleUp and read the answers.

#### Scenario: still works: asking for help
- **WHEN** a person writes a message and taps "Send"
- **THEN** the message goes to MettleUp and the answer or the thanks shows, as before the videos

#### Scenario: still works: a trainer's video link
- **WHEN** a trainer puts a YouTube link on an exercise
- **THEN** it is saved as before, and a link that is not YouTube is refused as before

### Requirement: Hindi help videos on Help and feedback
The page "Help and feedback" SHALL show one row for each help video that has a YouTube link, for every role, and nothing for a video that has none.

#### Scenario: Both videos are ready
- **WHEN** the owner, a front desk person, a trainer or the gym of "Start demo" opens "Help and feedback" and both links are set
- **THEN** the card "Hindi videos for new members" shows two rows, first joining, then the first workout, each with a Hindi line, an English line and the buttons "Watch on YouTube" and "Send to a member on WhatsApp"

#### Scenario: Only one video is ready
- **WHEN** only one link is set
- **THEN** the card shows only that row, and its title and line speak of one video

#### Scenario: No video is ready
- **WHEN** both links are empty, or the address is not live, answers an error, or answers a page
- **THEN** there is no card, no empty space and no error text

#### Scenario: A link that is not YouTube
- **WHEN** the address gives a link to another site, a link without https, or something that is not text
- **THEN** that row does not show

#### Scenario: The sales demo
- **WHEN** a visitor opens "Help and feedback" at /demo
- **THEN** the page says "This works in your own gym", as before, with no card

#### Scenario: Watch a video
- **WHEN** a person taps "Watch on YouTube"
- **THEN** the YouTube link opens in a new tab or the YouTube app, and the panel stays as it was, with the typed message

#### Scenario: Send a video to a member
- **WHEN** a person taps "Send to a member on WhatsApp"
- **THEN** WhatsApp opens with the Hindi message and the link of that video and no person picked; nothing is sent until the person taps send in WhatsApp

#### Scenario: The panel is in Hinglish
- **WHEN** the panel language is Hinglish
- **THEN** the title, the line, the small lines and the buttons are in Hinglish, and the big lines stay in Hindi letters

#### Scenario: An online gym without internet
- **WHEN** the internet drops in an online gym and comes back
- **THEN** the page says "Help and feedback needs the internet", as before, and then the page and the card come back

#### Scenario: A gym kept in one browser without internet
- **WHEN** the page is opened with no internet, and the internet comes back, and drops again
- **THEN** no card shows at first, the card comes without a new load of the page, and then it stays

#### Scenario: What's new waits for the videos
- **WHEN** no link is set
- **THEN** What's new says nothing about the videos; the deploy that sets the first link brings the line

#### Scenario: A phone 360 wide and a computer
- **WHEN** the page is read at 360 x 800 dark and 1280 x 800 light
- **THEN** no text is cut, nothing goes past the screen, and each button is at least 44 high
