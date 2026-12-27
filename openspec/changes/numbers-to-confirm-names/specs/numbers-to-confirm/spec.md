# numbers-to-confirm

## ADDED Requirements

### Requirement: The card says when the first names are different
"Numbers to confirm" SHALL show one line under a request when the first name in the member app is not the first name of any member here with that number.

#### Scenario: another first name
- **WHEN** the app user "Bharat" typed the number of Asha Verma, and nobody else here has that number
- **THEN** the request shows "The names are different. Before you tap "Yes, it's theirs", ask this person for their full name and their mobile number. If they are not the member on this line, tap "No".", and both buttons work

#### Scenario: the same first name
- **WHEN** the app user "asha" typed the number of Asha Verma
- **THEN** the request has no such line

#### Scenario: a family on one number
- **WHEN** Asha Verma and Bharat Verma have the same number and the app user is "Bharat"
- **THEN** the request has no such line

#### Scenario: nothing to compare
- **WHEN** the app user gave no name, or one name is in Hindi letters and the other in English letters
- **THEN** the request has no such line

#### Scenario: still works: No
- **WHEN** the desk taps "No" on a request with the line
- **THEN** the request goes away, and no visit is saved

### Requirement: The alert names both people when the first names are different
The alert for a number typed at the check-in poster, in the bell and on the phone, SHALL say who typed and whose number it is when the first name in the member app is not the first name of any member here with that number.

#### Scenario: another first name in the alert
- **WHEN** the app user "Sonu" types the number of Rahul Verma at the poster
- **THEN** the alert says "Sonu typed Rahul's number at the check-in poster. Confirm it on Today."

#### Scenario: still works: the same first name in the alert
- **WHEN** the first names are the same, or there is nothing to compare, or a family shares the number
- **THEN** the alert says "Rahul typed their number at the check-in poster. Confirm it on Today."

#### Scenario: a finished alert opens the member
- **WHEN** the desk taps a finished alert with two names
- **THEN** Members opens at Rahul, the member who has the number
