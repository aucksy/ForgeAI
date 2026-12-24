# desk-messages

## ADDED Requirements

### Requirement: The fees reminder names UPI only when the gym can take it
The panel SHALL write "or on UPI" in the fees reminder only when the message also has the UPI lines.

#### Scenario: no UPI ID (the reported case)
- **WHEN** Rahul owes ₹1,500 and the gym has no UPI ID
- **THEN** the message says "Hi Rahul, ₹1,500 of your fees is due. Please pay at the front desk." and has no word about UPI, in English, Hindi and both

#### Scenario: the owner adds a UPI ID
- **WHEN** the owner saves a UPI ID and the desk opens the message again
- **THEN** the message says "or on UPI" and has the UPI ID and the pay link

#### Scenario: a UPI ID that cannot be read
- **WHEN** the saved UPI ID gives no pay lines
- **THEN** the message is the one without UPI

#### Scenario: still works: a gym with a UPI ID
- **WHEN** the gym has a UPI ID
- **THEN** the reminder is word for word as before

