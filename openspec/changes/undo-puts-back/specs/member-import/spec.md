# Member import

## ADDED Requirements

### Requirement: Undo gives the old price back
"Undo this import" SHALL give each plan of an earlier import the price from before the undone file.

#### Scenario: a second file raised the price
- WHEN a plan costs ₹4,500, a second file says ₹7,000, and the owner undoes the second file
- THEN the plan costs ₹4,500 again, and the receipts of the second file are gone

#### Scenario: the corrected file says the same price
- WHEN a wrong file raised the price, a corrected file says the same price, and the owner undoes the wrong file
- THEN the price of the corrected file stays

#### Scenario: a price that the desk changed since
- WHEN the price is not the one that the file set
- THEN it stays

#### Scenario: two later files
- WHEN the owner undoes the second file and a third file raised the price after it
- THEN the price of the third file stays, and an undo of the third file gives the first price back

### Requirement: Undo never removes a person who is in use
"Undo this import" SHALL keep every member who uses the MettleUp app or for whom the server holds a measurement, a door number, a photo, a trainer, a session, a request, an offer or a diet plan.

#### Scenario: a member uses the app
- WHEN the file added 2 members and one of them uses the app
- THEN the page says that 1 member stays and why, and the undo removes only the other one

#### Scenario: the panel cannot see who uses the app
- WHEN the server gives no answer
- THEN nothing is removed, no question comes, and the words say what to do

#### Scenario: all that is left is in use
- WHEN the owner taps "Undo this import" and every member of the file is in use
- THEN the page says that nothing was removed, and why

#### Scenario: still works: nobody is in use
- WHEN nobody of the file is in use
- THEN the undo removes all that the file added, as before
