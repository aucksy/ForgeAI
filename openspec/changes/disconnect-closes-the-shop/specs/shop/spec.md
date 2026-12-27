# Shop

## ADDED Requirements

### Requirement: A disconnected shop takes no orders
"Disconnect the shop" SHALL close the shop on the server before the browser forgets it, and SHALL NOT forget it while an order is open.

#### Scenario: no open order
- WHEN the owner taps "Disconnect" and no order is open
- THEN every product is off sale on the server, a member's order is refused, and the browser forgets the shop

#### Scenario: an open order
- WHEN 1 order is not handed over
- THEN the products go off sale, the box says "1 order is still open. …", and the shop stays connected

#### Scenario: an order comes in at the same moment
- WHEN a member's order is saved while the products go off sale
- THEN the box says that 1 order is open and that the products are off sale already, and the shop stays connected

#### Scenario: no internet
- WHEN the internet goes after the first product
- THEN the box says so and that some products are off sale already, the shop stays connected, and the next tap finishes it

#### Scenario: the shop is gone from the server
- WHEN the server does not know the key
- THEN the browser forgets the shop, as today

#### Scenario: still works: the gym's own records
- WHEN the shop is disconnected
- THEN members, plans, payments and check-ins in the browser are as before
