## ADDED Requirements

### Requirement: The saving in "Longer plan saves money" is true
The panel SHALL hold both send buttons, and say the right sum, when the typed saving is higher than the months times the price of the 1-month plan, less the offer price.

#### Scenario: S1 the saving is too high
- **WHEN** the 1-month plan "Monthly" costs ₹1,500 and the owner types 3 months, ₹4,000 and a saving of ₹900
- **THEN** a line says that a member saves ₹500, not ₹900, and "Send in the app" and "WhatsApp one by one" cannot be tapped

#### Scenario: S2 the saving is right or lower
- **WHEN** he types ₹500 or ₹400 in place of ₹900
- **THEN** the line goes away and the message can be sent

#### Scenario: S3 the offer saves nothing
- **WHEN** the price is ₹4,500 or more for these 3 months
- **THEN** the line says that it saves nothing

#### Scenario: S4 no plan to compare with
- **WHEN** the gym has no active 1-month plan, or only a personal training one
- **THEN** nothing is said and the message can be sent

#### Scenario: S5 the words were changed by hand
- **WHEN** the owner rewrote the message and a too high saving stands in it, from the box or written by hand
- **THEN** the line stays, also when he changes the box, and says "Change it in the message."; with a true number, or none, it goes away
