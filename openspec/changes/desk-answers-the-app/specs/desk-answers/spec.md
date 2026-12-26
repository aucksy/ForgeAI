## ADDED Requirements

### Requirement: The desk's yes always reaches the phone
When a save of the desk lets in a person who waits in the app, the system SHALL link that person and send ONE pop-up, for every way in which the desk can do it.

#### Scenario: added with no plan
- **WHEN** the desk adds the person who waits, with their number, and sells nothing
- **THEN** the phone says "{gym} added your number to their member list. Your membership is verified." and the request at the desk is closed

#### Scenario: a plan on an old record
- **WHEN** the desk sells a plan from now on a record whose plan ended 2 years ago, and the person waits with its number
- **THEN** the phone says "Welcome! You are a member now. Your {plan} plan starts on {day}."

#### Scenario: a plan that began long ago, a longer plan, an archived record back, a pass company, the number or the name put right
- **WHEN** the desk does one of these, and the person waits
- **THEN** the phone says the line of "added with no plan", one time

#### Scenario: still works: person and plan
- **WHEN** the desk adds the person and a plan from now, in one save or in two saves within 30 seconds
- **THEN** the phone gets only "Welcome! You are a member now. ..."

#### Scenario: a plan much later
- **WHEN** the pop-up with no plan is sent, and the desk sells a plan after that
- **THEN** no second pop-up comes from here

#### Scenario: a member with a running plan
- **WHEN** the desk puts the number right for a person who has a running plan and a renewal that is sold already
- **THEN** the phone says the line of "added with no plan", never "Welcome!"

#### Scenario: an import with an old member's recycled number
- **WHEN** a gym imports its list, the people in one save and their plans in the next, and a stranger waits with the number of a member whose last plan ended more than 12 months ago
- **THEN** the stranger is not linked and gets nothing, before and after the plans came
- **AND** a person who waits and whose own plan is not that old is linked and told when the plan came

#### Scenario: taken away again at once
- **WHEN** the desk removes or archives the record within 30 seconds
- **THEN** the line that waited does not go out

#### Scenario: two people wait with one number, and the desk sells a plan
- **WHEN** the desk adds one of them with a plan from now, in one save or in two
- **THEN** only that person is linked and gets "Welcome!"

#### Scenario: two people wait with one number
- **WHEN** the desk adds one of them
- **THEN** only the person with that first name is linked and told

#### Scenario: the app was installed again
- **WHEN** the record is still used by the same person's older install that went quiet
- **THEN** the person is told

#### Scenario: still works: a member who is in
- **WHEN** the desk renews, freezes or changes a member whom nobody waits for
- **THEN** no pop-up comes from here

#### Scenario: nobody can say who it is
- **WHEN** two people on the list share the number and the name in the app fits neither, or another app member already uses the record
- **THEN** nobody is linked and nobody is told

#### Scenario: a fault
- **WHEN** the pop-up cannot be made
- **THEN** the desk's save stays, and the fault is written down

### Requirement: The desk's no to a form from the app reaches the phone
When the desk declines a "Become a member" request, the system SHALL tell the app member who sent it, one time, with the kind line only.

#### Scenario: declined
- **WHEN** the desk declines, with a reason and a note
- **THEN** the phone says "{gym} could not accept your request. Talk to the front desk if this is a mistake." and never the reason, the note or who did it

#### Scenario: two people with one number
- **WHEN** two app members wait with the number of the form
- **THEN** only the one with the first name on the form is told, also when the other one asked the desk on the same request

#### Scenario: they are on the list already
- **WHEN** the list has a record that lets this number in
- **THEN** no refusal is sent

#### Scenario: still works: "Close as not a member"
- **WHEN** the desk closes a plain "Add me to the list" request
- **THEN** the phone says "{gym} could not find your membership. Open the app to see what to do next."
