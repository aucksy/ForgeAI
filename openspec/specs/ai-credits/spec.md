# ai-credits Specification

## Purpose

TBD - created by archiving change credit-words-are-true. Update Purpose after archive.

## Requirements

### Requirement: The words about AI credits match the server
Every page that says what uses AI credits SHALL name each task that costs a credit, and the answers to members.

#### Scenario: Prices from one list
- **WHEN** a person reads the home page or the About page
- **THEN** the free credits and the packs are the numbers of the one price list, and no line says that credits are used only for tasks

#### Scenario: A new task that costs a credit
- **WHEN** a builder adds a task with a price
- **THEN** a test is red until the pages name it

#### Scenario: Credits sheet in Hinglish
- **WHEN** an owner reads the credits sheet in Hinglish
- **THEN** the row for 1 credit is in Hinglish and names all 7 tasks

#### Scenario: Check-in poster on an iPhone
- **WHEN** a member opens the check-in poster page on an iPhone
- **THEN** it says that the iPhone app is coming soon and that the front desk can check them in
