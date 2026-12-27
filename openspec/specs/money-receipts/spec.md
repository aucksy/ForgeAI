# money-receipts Specification

## Purpose

How the desk and the owner open the receipt of a payment.

## Requirements

### Requirement: Each payment says how to open its receipt
Each payment in Money > Collections and on a member's page SHALL show the words "View receipt", and a tap on them SHALL open that receipt.

#### Scenario: Money on a phone
- **WHEN** the desk taps "View receipt" under a receipt number in Money
- **THEN** the page of that receipt opens

#### Scenario: Money on a computer
- **WHEN** the owner looks at the last column of a payment in Money
- **THEN** "View receipt" stands beside "Cancel receipt", and a click opens the receipt

#### Scenario: a cancelled receipt
- **WHEN** the desk taps "View receipt" on a cancelled payment
- **THEN** the receipt opens and says that it is cancelled

#### Scenario: cancel still works
- **WHEN** the owner taps "Cancel receipt"
- **THEN** the same form opens as before
