# help-videos Specification

## Purpose

Where people find the two Hindi help videos, and what they see while a video is not ready.

## Requirements

### Requirement: One address gives the links of the help videos
The panel's server SHALL answer `GET /api/videos` with `{"join": <link or "">, "workout": <link or "">}`, with no sign-in, and SHALL keep nothing about the caller. The two links SHALL stand in one small file.

#### Scenario: no link is set
- **WHEN** the app asks `/api/videos` and no link is set
- **THEN** the answer is 200 and `{"join":"","workout":""}`

#### Scenario: a link is set
- **WHEN** the link of video A is set
- **THEN** `join` holds that link, and `workout` is still ""
- **AND** the answer may be kept for 10 minutes

#### Scenario: a link that is not a YouTube link
- **WHEN** someone writes a link that is not https, or not one video on YouTube, or longer than 300 letters
- **THEN** the answer gives "" for it, and the test of that file is red

#### Scenario: another way to ask
- **WHEN** the address gets anything but a read (GET or HEAD)
- **THEN** it answers 405

### Requirement: The gym link page shows the join video
The page of the gym link SHALL show one row that opens video A on YouTube, under its main button, only while the link is set.

#### Scenario: Android phone
- **WHEN** a person opens the gym link page on an Android phone and the link is set
- **THEN** the row stands under "Join in the app" and its help line, with a big Hindi line and a small line in the language of the page
- **AND** a screen reader says both lines as one link

#### Scenario: the page language changes
- **WHEN** the person taps "Hinglish" or "English"
- **THEN** the small line changes and the big Hindi line stays

#### Scenario: a computer
- **WHEN** the page opens on a computer
- **THEN** the row stands under the store buttons and opens a new tab

#### Scenario: the gym server does not answer
- **WHEN** the page says that it cannot reach the gym
- **THEN** the row stands under "Try again", and "Join in the app" is still there on an Android phone

#### Scenario: Join opened nothing
- **WHEN** the tap on "Join in the app" opened nothing and the page shows what to do by hand
- **THEN** those lines and the gym code stand directly under the button, and the row stands under the gym code

#### Scenario: no row
- **WHEN** the link is not set, or the gym code is wrong, or the visitor has an iPhone while the iPhone app is not out
- **THEN** there is no row and no empty space

### Requirement: The help knows the videos
The help SHALL hold one article with the videos that are set, for members and gym staff, and no such article while both links are empty.

#### Scenario: both links are set
- **WHEN** someone asks the help for a video in Hindi
- **THEN** the article names both videos, each with its link

#### Scenario: a question about a watch
- **WHEN** someone asks how to connect a watch
- **THEN** the video article is not the answer

#### Scenario: one link is set
- **WHEN** only one link is set
- **THEN** the article names only that video
