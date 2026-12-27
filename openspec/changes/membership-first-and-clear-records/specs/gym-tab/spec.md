# gym-tab

States that do not apply here: signed out, a second phone and an app that is closed in the middle of a step. The parts of the Gym tab depend only on the gym and its product list.

## ADDED Requirements

### Requirement: The parts of the Gym tab (today)
The Gym tab of a member in a gym SHALL have the parts "My gym" and "Ranking", and the part "Shop" only while the gym lists a product and its plan includes the shop. A part that the member picked SHALL stay open until the app is closed.

#### Scenario: Gym with the Shop off
- **WHEN** a member of a gym that lists no product opens the Gym tab
- **THEN** the parts are "My gym" and "Ranking", "My gym" is open, and there is no bag and no "Shop"

#### Scenario: No gym
- **WHEN** a member with no gym opens the Gym tab
- **THEN** the page says "Join your gym", as before, with no parts

#### Scenario: Her pick stays
- **WHEN** she picks "Shop", opens the Workout tab and comes back to the Gym tab
- **THEN** "Shop" is still open

#### Scenario: The phone changes to dark while My gym is open
- **WHEN** she tapped "Browse the shop" earlier, then picked "My gym", and the phone changes from light to dark
- **THEN** "My gym" is still open

### Requirement: My gym comes first
With the gym's Shop on, the parts SHALL stand in the order "My gym", "Shop", "Ranking", and the Gym tab SHALL open on "My gym".

#### Scenario: Gym with the Shop on
- **WHEN** a member of a gym that sells things opens the app new and taps the Gym tab
- **THEN** the parts are "My gym", "Shop", "Ranking" in this order, "My gym" is open, and "My membership" is the first card

#### Scenario: The product list comes while she reads
- **WHEN** she looks at "My gym" and the first product list arrives
- **THEN** the part "Shop" appears and "My gym" stays open

#### Scenario: The gym turns its Shop off
- **WHEN** she is on "Shop" and the gym no longer lists a product
- **THEN** "My gym" opens and "Shop" is gone

#### Scenario: No internet
- **WHEN** she opens the app with no internet and the phone kept the product list
- **THEN** the order is the same and "My gym" is open

#### Scenario: Screen reader
- **WHEN** a member with a screen reader opens the Gym tab
- **THEN** it reads "My gym", selected, then "Shop", then "Ranking"

#### Scenario: The line under the gym's name
- **WHEN** the Shop is on and she goes from "My gym" to "Shop" and to "Ranking"
- **THEN** the line says "Your gym", then "Pay at the desk", then "Your gym"

#### Scenario: The one-time note about the shop
- **WHEN** a member who had the old "Shop" tab, and never closed the note, opens the Gym tab
- **THEN** the note "Your gym’s shop is now in the Gym tab, under “Shop”." stands on "My gym", "Got it" closes it for good, and it does not stand on "Shop"

### Requirement: Asked parts still open
A tap that asks for one part SHALL open that part, also when another part was picked before.

#### Scenario: Browse the shop
- **WHEN** she opens the empty bag from "My gym" and taps "Browse the shop"
- **THEN** the Gym tab shows "Shop"

#### Scenario: Browse the shop from a bag that a product page opened
- **WHEN** she opens the bag from a product, takes the last product out and taps "Browse the shop"
- **THEN** the Gym tab shows "Shop" with the list of products, not the product page

#### Scenario: Back from a page of the shop that a link opened
- **WHEN** a link opens a product, the bag or "My orders" with no page behind it, and she taps the back arrow at the top
- **THEN** the Gym tab shows "Shop" (the phone's own Back closes the app, as before)

#### Scenario: Asked for the Shop while it is off
- **WHEN** "Shop" is asked for and the gym lists no product
- **THEN** "My gym" shows

#### Scenario: still works: the gym reminder tap
- **WHEN** "Shop" was picked and she taps a reminder of her gym
- **THEN** the Gym tab opens on "My gym"

#### Scenario: still works: the What's new button to a part
- **WHEN** she taps a What's new button that names "Ranking"
- **THEN** the Gym tab opens on "Ranking"

#### Scenario: still works: joining a gym
- **WHEN** a member who browsed the shop of one gym joins another gym that sells things and then opens the Gym tab
- **THEN** "My gym" is open

#### Scenario: still works: the gym with its Shop off
- **WHEN** the Shop is off and she has past orders
- **THEN** the row "My orders" stands on "My gym", as before

#### Scenario: still works: Renew my plan
- **WHEN** her plan ended and she taps "Renew my plan" under the locked question to a trainer
- **THEN** "My gym" opens at its top with the plans to pick

#### Scenario: still works: the plan end card on the Workout tab
- **WHEN** "Shop" was picked and she taps the card that says when her plan ends
- **THEN** the Gym tab opens on "My gym" with her plan

#### Scenario: still works: the gym's logo full size
- **WHEN** she taps the gym's logo on "My gym"
- **THEN** the logo opens full size, and the X closes it

#### Scenario: still works: the bell and the bag
- **WHEN** the Shop is on and she is on "My gym"
- **THEN** the bell with its count and the bag stand at the top right, as before

#### Scenario: still works: ordering from the shop
- **WHEN** she opens "Shop", puts a product into the bag and places the order
- **THEN** "Order 12 placed. Pay at the desk when you collect it." shows with her order number, and the desk sees the order as before

#### Scenario: still works: an order message
- **WHEN** she taps the message that her order is ready
- **THEN** "My orders" opens

#### Scenario: still works: the note about Progress on Profile
- **WHEN** a member who had the old Progress tab opens Profile
- **THEN** "Progress is now on your Profile, below the chart." shows until "Got it"
