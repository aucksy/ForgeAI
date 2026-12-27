# desk-forms

## ADDED Requirements

### Requirement: A form with typed words asks before it closes
The member form, the sale form, Collect payment and Add enquiry SHALL ask one question before they close, when words were typed or a save may still go through, and only then.

#### Scenario: the cross, Escape and Cancel (the reported case)
- **WHEN** the desk typed a number and a name in Add member and taps the cross, presses Escape, or taps Cancel
- **THEN** the form asks "Close this form? What you typed and did not save will be lost." and nothing in the form can be used

#### Scenario: keep typing
- **WHEN** the desk taps "Keep typing", the cross or Escape at the question
- **THEN** the same step stands with the same words, and the keyboard is back in the last box

#### Scenario: nothing typed
- **WHEN** nothing was typed, or the desk only tapped a plan, a day, "Full" or a way to pay
- **THEN** the form closes at once

#### Scenario: a request filled the form
- **WHEN** a join request or an enquiry filled the boxes and the desk typed nothing
- **THEN** the form closes at once

#### Scenario: a save that may still go through
- **WHEN** a sale with nothing received, a member or an enquiry got no answer
- **THEN** the question says that the last save may still go through, also when nothing is typed

#### Scenario: a payment that got no answer
- **WHEN** a sale with money or a payment got no answer
- **THEN** the form closes with no question, because the payment is kept on the device

#### Scenario: the plan is missing
- **WHEN** the member is saved and the plan is refused
- **THEN** the question says "{name} is saved. The plan is not. Close this form?"

#### Scenario: the amount went out
- **WHEN** the desk typed an amount in Collect payment and sent it to the member's app
- **THEN** the form closes at once

#### Scenario: still works: other pop-ups
- **WHEN** the desk closes any other pop-up
- **THEN** it closes at once, as before
