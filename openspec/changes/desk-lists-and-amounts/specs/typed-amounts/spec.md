# typed-amounts

## ADDED Requirements

### Requirement: The assistant's money boxes read what was typed
The assistant's card SHALL keep the typed text, read it with the panel's one reader of rupees, and block saving when it cannot be read.

#### Scenario: pasted with Rs. (the reported case)
- **WHEN** someone types or pastes "Rs. 1500", "₹1,500", "1500/- only", "1500 Rs", "1500 rupees", "1.5k", "१५००" or "1,500"
- **THEN** the amount is ₹1,500

#### Scenario: typed with paise
- **WHEN** someone types 1499.50 key by key
- **THEN** the box shows 1499.50 and the amount is ₹1,499.50

#### Scenario: cannot be read
- **WHEN** the box holds "1500 cash", "1499.", "1499 50", "500 500" or "15,00"
- **THEN** the save button is blocked at once; after the box is left the line "This amount cannot be read. Type it like 1500 or 1499.50." shows one time; after "Done changing" both stay, and "Change something" shows the typed text again

#### Scenario: emptied
- **WHEN** "Paid now" is empty
- **THEN** it means nothing now, as before; an empty "Amount" says that it must be more than ₹0, as before

#### Scenario: still works, a normal sale
- **WHEN** someone types 1500
- **THEN** the same receipt is saved as before

### Requirement: Another plan brings its own fee
The assistant's card SHALL take price and joining fee from the picked plan by the rule of the Sell form.

#### Scenario: new member, another plan (the reported case)
- **WHEN** the draft has Gold with a joining fee of ₹500 and the desk picks Silver with none
- **THEN** the price shown and saved has no joining fee

#### Scenario: new member, a plan with a fee
- **WHEN** the desk picks Gold in place of Silver
- **THEN** the price has the ₹500

#### Scenario: a renewal
- **WHEN** a member who had a plan renews and the desk picks a plan with a joining fee
- **THEN** no joining fee is added

#### Scenario: no plan
- **WHEN** the desk picks "No plan yet"
- **THEN** price and joining fee are 0

### Requirement: Ready offers never multiply a price
The ready offer messages SHALL read prices, savings and discounts with the same reader.

#### Scenario: a price with .00 (the reported case)
- **WHEN** the owner types 1499.00
- **THEN** the message says ₹1,499

#### Scenario: a discount in percent
- **WHEN** the owner types 10.0 or "10%" with %
- **THEN** the message says 10%; for 10.5, 150 or "₹10" the line "Type a whole number from 1 to 100." shows and nothing can be sent

#### Scenario: a price that cannot be read
- **WHEN** the owner types "abc" or a price above ₹10,00,000
- **THEN** the box says that the amount cannot be read (above ₹10,00,000: "This amount is too high. Type ₹10,00,000 or less."), and nothing can be sent

#### Scenario: still works, whole rupees
- **WHEN** the owner types 1500
- **THEN** English and Hindi messages are as before

### Requirement: The import reads a decimal comma
The Excel import SHALL read "1499,50" and "1499,5" as ₹1,499.50.

#### Scenario: a decimal comma
- **WHEN** a price cell holds the text "1499,50"
- **THEN** the price is ₹1,499.50, not ₹1,49,950

#### Scenario: still works, commas that group
- **WHEN** a cell holds "1,500", "150,000", "1,00,000" or "Rs. 1,500/-"
- **THEN** the amount is as before
