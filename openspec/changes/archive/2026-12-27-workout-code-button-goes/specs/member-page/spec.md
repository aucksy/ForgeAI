## REMOVED Requirements

### Requirement: The desk checks a workout code
**Reason**: the member app shows no workout code since 2 November 2026 (R-279); the workout offer counts by itself.
**Migration**: the owner gives free days with Freeze / extra days, reason "Gift - Extra days".

## ADDED Requirements

### Requirement: The member page has no control that needs a workout code
The gym panel SHALL show no button, sheet or sentence that asks for a workout code from the member's app.

#### Scenario: the owner opens a member
- **WHEN** an owner opens the page of a member with a plan and visits
- **THEN** the card "Training pattern" shows, and no button with the words "workout code" is on the page

#### Scenario: free days by hand
- **WHEN** the owner taps "Freeze / extra days", picks "Gift - Extra days", types 3 and saves
- **THEN** the plan ends 3 days later and the plan's note says "(Gift - extra days)"

#### Scenario: a server without the offers
- **WHEN** the page Offers opens and the server does not know the workout offer
- **THEN** the page says that the owner can give free days by hand with Freeze / extra days
