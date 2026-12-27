# Store truth

## ADDED Requirements

### Requirement: The order list holds every open order
The gym's order list SHALL hold each order that is not handed over or cancelled, and the newest 300 of all orders.

#### Scenario: an old open order
- WHEN an order is still open and 305 newer orders came after it
- THEN the list shows it, and the desk can hand it over or cancel it

#### Scenario: old closed orders
- WHEN an order is handed over and 300 newer ones came after it
- THEN the list does not show it, as before
