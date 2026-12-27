# member-import Specification

## Purpose

What an import of a member list takes from the file of a gym, and what it never takes: an ID number.

## Requirements

### Requirement: No ID number leaves the gym's own file
The member import MUST NOT save an Aadhaar or PAN number on a member when it is written in a usual way (any script; spaces, dashes of any length, dots or slashes between the groups; for an Aadhaar number commas or low lines too), and MUST NOT copy one into the file of skipped rows, also not inside the reason.

#### Scenario: Hindi digits
- WHEN a note says "Aadhaar २३४५ ६७८९ ०१२४"
- THEN the member's note says "Aadhaar [ID number removed]" and the row says that an ID number was left out

#### Scenario: dots or slashes
- WHEN the number is written 2345.6789.0124 or 2345/6789/0124
- THEN it is cut out too, also with a space around each mark, and also when its last group looks like a year (2345/6789/1904)

#### Scenario: long dashes, commas or low lines
- WHEN a cell says "2345–6789–0124", "2345,6789,0124" or "ABCPE–1234–F"
- THEN it is cut out, and the AI is not shown it

#### Scenario: right after another number
- WHEN a note says "1500 2345 6789 0124"
- THEN it reads "1500 [ID number removed]"

#### Scenario: a row that was fixed on the screen
- WHEN the owner types the right mobile for a skipped row and adds it
- THEN the ID number in its note is cut out as well

#### Scenario: the file of skipped rows
- WHEN a skipped row has an ID number in its own box, and one inside a note
- THEN "[ID number removed]" stands in both places, and also in the reason when that quotes the number

#### Scenario: a column of ID numbers with a typing error in it
- WHEN one number in the Aadhaar column has a wrong digit and its row is skipped
- THEN the file has no number of that column

#### Scenario: PAN with a space
- WHEN a cell says "ABCPE 1234 F"
- THEN it is cut out, and the AI is not shown it

#### Scenario: a receipt number or fees that look alike
- WHEN a note says "2025/2026/0124", "2025 - 2026 - 0124", "2500/3000/2500", "3500/1250/2250", "1000 2000 1000 1000", "DEEPA/1500/M" or "STEPS 8000 A DAY"
- THEN it stays as it was typed

#### Scenario: other long numbers
- WHEN a cell has a mobile, a date or an amount
- THEN it stays as it was typed

#### Scenario: still works: importing members from Excel
- WHEN each example file of the import tests is read
- THEN mobiles, dates, amounts and names come in as before

#### Scenario: still works: AI matches the columns
- WHEN the AI is shown the columns
- THEN it sees dates, money and plan names as before

#### Scenario: still works: the photo at the desk
- WHEN the desk takes and keeps a photo
- THEN the steps and buttons are as before

#### Scenario: still works: the data agreement page
- WHEN an owner has accepted the agreement
- THEN nothing asks them to accept it again

#### Scenario: still works: the file of skipped rows
- WHEN the owner opens the file of skipped rows
- THEN the columns are "Row", "Why skipped", and then the columns of the old file

### Requirement: Words about a photo and about our server are true
Each line that says who sees a member's photo, or where records are kept, MUST be true for the backup copies too.

#### Scenario: the photo at the desk
- WHEN the desk opens the camera for a member
- THEN the line says that the gym's staff see the photo, that other members do not, that the member sees it on their card, and that MettleUp keeps it with the gym's records

#### Scenario: a person who never signed in
- WHEN a member of an old app version reads "Delete your MettleUp account"
- THEN the page says that our server also has what the app sent for their gym, and when each part is deleted

#### Scenario: the short notice for members
- WHEN a gym copies the notice below the data agreement
- THEN it says that the main database is in Mumbai and that the backup copies are kept in many countries
