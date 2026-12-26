# family-discount

## ADDED Requirements

### Requirement: The desk gives a discount by hand (today)
On the Payment step of Sell, Renew and Add member, the desk SHALL be able to take rupees or a percent off the plan price, SHALL pick a reason, and SHALL have no limit below the plan price. Only the gym sees the reason.

#### Scenario: still works: Sell with a discount by hand and its reason
- **WHEN** the desk types a discount of ₹300 on a ₹1,500 plan and picks "Friend or family"
- **THEN** the sale is saved at ₹1,200, and the member's page says "₹300 discount · Friend or family"

#### Scenario: still works: the server takes a front desk sale
- **WHEN** the front desk saves a sale with any discount and any reason
- **THEN** the server takes it, as today

### Requirement: The owner sets one family discount
The Plans page SHALL let the owner set one family discount for all gym plans: off, a whole percent from 1 to 100, or whole rupees from ₹1 to ₹10,00,000. It SHALL be off until the owner sets it, and the panel SHALL NOT suggest a number.

#### Scenario: a new gym
- **WHEN** a gym has plans and nobody has set a family discount
- **THEN** the box on Plans says "Off", there is no link when selling, and there is no family message

#### Scenario: a gym with no plans
- **WHEN** the gym has no plans
- **THEN** the box "Family discount" is not on the page

#### Scenario: the owner sets a percent
- **WHEN** the owner picks "%", types 10 and taps "Save family discount"
- **THEN** the page says "Saved. The family discount is 10% off.", and each open desk has the new number about 15 seconds later

#### Scenario: a wrong number
- **WHEN** the owner types 0, 101, 7.5 or letters as a percent, or a sum with paise
- **THEN** nothing is saved, and the line under the box says what to type

#### Scenario: the owner switches it off
- **WHEN** the owner picks "Off" and saves
- **THEN** the link and the family message go away, and plans that were sold before keep their price

#### Scenario: a plan that costs less than the discount
- **WHEN** the family discount is ₹500 and a gym plan of ₹100 is on sale
- **THEN** the owner reads under the button which plan costs less, or how many plans, and that the front desk cannot use the discount there

#### Scenario: a message is already set to go out
- **WHEN** the owner switches the discount off or changes its number
- **THEN** a line on Plans says that a family message set for later still shows the old discount, and where to cancel it

#### Scenario: the front desk opens Plans
- **WHEN** a front desk person or a trainer opens Plans and the setting is on
- **THEN** he reads "Family discount: 10% off the plan price" and cannot change it

#### Scenario: no internet on the Plans page
- **WHEN** the owner has no internet
- **THEN** the button says so as the other buttons on this page do, and nothing is saved

#### Scenario: still works: gym details, free trial and bring a friend after a save
- **WHEN** the owner saves the family discount, or an old open tab saves the gym's name
- **THEN** the UPI ID, the free trial, the free days for a friend, and the family discount all stay as they were

#### Scenario: still works: the price list and its front desk view
- **WHEN** the owner adds or changes a plan
- **THEN** it works as today, for the front desk too

### Requirement: The desk gives the family discount with a person it picks
When the setting is on and a gym plan is picked, the Payment step SHALL show the link "Family discount" with the gym's number. The discount SHALL be given only after the desk picks a person from the gym's own list. The panel SHALL NOT guess who is family. The picked person SHALL stay until the desk removes the family discount or picks a PT plan, and the reason and the person SHALL be saved only with a discount above ₹0.

#### Scenario: a new member whose husband trains here
- **WHEN** the desk adds Meena with a ₹1,500 plan and a ₹500 joining fee, taps "Family discount (10%)", types "Ravi" and taps Ravi Kumar
- **THEN** the discount is ₹150, the total to pay is ₹1,850, and the page says "Family discount with Ravi Kumar"

#### Scenario: a discount in rupees
- **WHEN** the gym's family discount is ₹200 and the desk picks a family member
- **THEN** ₹200 comes off the plan price, and the joining fee stays

#### Scenario: the desk changes the sum
- **WHEN** the desk types another sum in the discount box after picking Ravi
- **THEN** that sum is saved, still as "Family discount" with Ravi

#### Scenario: the desk empties the discount box
- **WHEN** the desk picks Ravi and then empties the discount box
- **THEN** Ravi stays picked, a line says that no discount is given, the total is the full price, and a sale saved now has no reason and no family member

#### Scenario: the box was emptied and another sum is typed
- **WHEN** the desk emptied the box and types ₹300
- **THEN** the page still says "Family discount with Ravi Kumar", and only after "Remove family discount" does it ask for another reason

#### Scenario: the box was emptied and another plan is picked
- **WHEN** the desk emptied the box and picks another gym plan
- **THEN** the box stays empty, and no discount comes back by itself

#### Scenario: the desk picks the wrong person
- **WHEN** the desk taps "Change person" and picks another member
- **THEN** the sum stays and the name changes

#### Scenario: the desk checks before saving
- **WHEN** the desk opens "Check and save" in Sell, Renew or Add member with a family discount
- **THEN** a row says "₹150 · Family discount with Ravi Kumar", and Change goes back to Payment

#### Scenario: a discount by hand was there first
- **WHEN** the desk typed ₹300 with "Festival offer" and "Received now", and then gives the family discount
- **THEN** the gym's number and "Family discount" take its place, and "Received now" and the UPI tick are empty; removing it empties them too

#### Scenario: the picked person is the buyer
- **WHEN** the desk picks Ravi in Add member, and then says that the new person is Ravi himself
- **THEN** the family discount is taken away

#### Scenario: a second press with another person
- **WHEN** a sale was saved with Ravi, the answer was lost, and the desk picks Sita and saves again
- **THEN** the page says that the sale is already saved, and it stays with Ravi

#### Scenario: the desk takes it away
- **WHEN** the desk taps "Remove family discount"
- **THEN** the total is the full price again, and the link shows again

#### Scenario: another plan is picked
- **WHEN** the desk goes back and picks another gym plan
- **THEN** the gym's number is taken off the new price when it fits, and Ravi stays picked

#### Scenario: a PT plan
- **WHEN** the desk picks a PT plan
- **THEN** there is no family link and no family discount

#### Scenario: nobody is found
- **WHEN** no member matches what the desk typed
- **THEN** the page says how to go on: check the spelling, or type the discount by hand; when a person is already picked, it says to close the search to keep that person

#### Scenario: who is never in the search
- **WHEN** the desk searches
- **THEN** the buyer, archived members and people who come with a pass are not in it

#### Scenario: two members with the same name
- **WHEN** two members are called Ravi Kumar
- **THEN** each one shows with his own phone number

#### Scenario: the family member has no plan now
- **WHEN** the desk picks a member whose plan ended
- **THEN** an amber line says that he has no plan now, and the discount can still be given

#### Scenario: the gym's number is more than the plan price
- **WHEN** the gym's family discount is ₹500, the plan costs ₹100 and the joining fee is ₹500
- **THEN** there is no link; a line says that the family discount of ₹500 is more than this plan's price; the total and the UPI QR are ₹600

#### Scenario: a cheaper plan after the pick
- **WHEN** Ravi is picked with ₹500 off and the desk then picks a plan of ₹100
- **THEN** the box is empty, the same line shows, Ravi stays picked, and the total is the full price

#### Scenario: a plan that fits after the cheaper plan
- **WHEN** the panel emptied the box for the plan of ₹100, and the desk then picks a plan of ₹1,500
- **THEN** the gym's number stands in the box again, and it comes off the price

#### Scenario: a discount that rounds down to nothing
- **WHEN** the family discount is 1% and the plan costs ₹99, or the plan costs ₹0
- **THEN** there is no link

#### Scenario: a typed discount that comes to nothing
- **WHEN** Ravi is picked and the desk types 1% for a plan of ₹99
- **THEN** a line says that this discount comes to ₹0, so no discount is given

#### Scenario: the form is closed after one tap
- **WHEN** the desk taps the link, picks Ravi, types nothing in a box of the sale, and closes the form
- **THEN** it closes at once; after a sum typed by hand it asks first

#### Scenario: the owner types a lower price with a family member picked
- **WHEN** Ravi is picked and the owner types a lower price in "Change price"
- **THEN** the line under the box says that it counts as the family discount, and no reason is asked for

#### Scenario: part payment
- **WHEN** Meena pays ₹1,000 of the ₹1,850
- **THEN** ₹850 is still due, and the desk picks the day she pays the rest, as today

#### Scenario: no internet
- **WHEN** the desk sells with the family discount and has no internet
- **THEN** the sale waits on this device with its discount and its family member, and goes to the server once when the internet is back

#### Scenario: a phone of 360 px
- **WHEN** the desk uses a phone that is 360 px wide
- **THEN** the link, the search and the picked person fit the screen, and each button is at least 44 px high

#### Scenario: still works: Renew with no family discount
- **WHEN** the desk renews a member and does not touch the family link
- **THEN** the price, the start day and the older dues are as today, and no family member is saved

#### Scenario: still works: a request from the app opens the same form
- **WHEN** the desk opens a request to join that pays at the desk
- **THEN** the form opens at the same step as today, and the family link stands on its Payment step when the setting is on

#### Scenario: a request paid online
- **WHEN** the desk opens a request to join that was paid online
- **THEN** there is no Payment step and no family link, and the plan is saved at the price as paid

#### Scenario: still works: Add member with a plan
- **WHEN** the desk adds a member and does not touch the family link
- **THEN** the sale is saved as today, with no family member

#### Scenario: still works: a sale without internet
- **WHEN** the desk sells with no family discount and no internet
- **THEN** the sale waits and is sent once, as today

### Requirement: The next renewal offers it again
When the newest gym plan of this member, or of the person who named him, had the family discount, Renew SHALL offer it again in one tap, only while the other person has a plan that runs or is booked. It SHALL NOT be given without a tap.

#### Scenario: Meena renews
- **WHEN** Meena renews and Ravi's plan runs
- **THEN** the link says "Family discount with Ravi Kumar again (10%)", and one tap fills it in

#### Scenario: the previous renewal had no family discount
- **WHEN** Meena's newest gym plan was sold without the family discount, and an older one named Ravi
- **THEN** the link says only "Family discount (10%)"

#### Scenario: Ravi renews
- **WHEN** Ravi renews and Meena's newest gym plan was sold with the family discount for Ravi
- **THEN** the link names Meena

#### Scenario: the other person left
- **WHEN** Ravi's plan ended, or he is archived
- **THEN** the link says only "Family discount (10%)"

#### Scenario: the earlier sale was cancelled
- **WHEN** the plan that named Ravi was cancelled
- **THEN** it does not count

### Requirement: Who sees the family discount
The member's page in the panel SHALL say who the discount was for and which staff member sold the plan. The page of the family member SHALL tell the owner how often he was named. The receipt, the receipt link, the WhatsApp message and the member's app SHALL NOT show the reason or the name of another person.

#### Scenario: the owner looks at Meena's page
- **WHEN** the front desk person Asha sold the plan and the owner opens Meena's page
- **THEN** the plan says "₹150 discount · Family discount with Ravi Kumar" and "Sold by Asha"; a plan that the owner sold says his name; a plan with no saved seller name has no "Sold by" line

#### Scenario: the owner looks at Ravi's page
- **WHEN** Ravi was named in 3 family discounts that are not cancelled
- **THEN** the owner reads "Named in 3 family discounts" above his plans; the front desk does not see this line

#### Scenario: the family member was removed
- **WHEN** Ravi is no longer in the gym's records
- **THEN** the plan says "₹150 discount · Family discount"

#### Scenario: the receipt
- **WHEN** Meena gets her receipt on paper, on WhatsApp or from the link
- **THEN** it shows the discount of ₹150, and the words "Family" and "Ravi" are not on it; only the staff box under it in the panel says "Family discount"

#### Scenario: a cancelled plan or a voided payment
- **WHEN** the owner cancels Meena's plan or voids her payment
- **THEN** her sums follow the rules of today, and Ravi's plan and receipts do not change

#### Scenario: still works: receipts show the discount and never the reason
- **WHEN** a plan was sold with "Festival offer"
- **THEN** its receipts are the same as before this change

#### Scenario: still works: the plan history of older sales
- **WHEN** the owner opens a member with an older discount
- **THEN** the sum and the reason read as before, and "Sold by" stands after them when the sale has a saved name

#### Scenario: still works: the Excel of the gym's records
- **WHEN** the owner downloads the gym's records
- **THEN** the columns are the same, and "Discount reason" says "Family discount" for this sale

#### Scenario: still works: approving a renewal from the app
- **WHEN** the desk approves a renewal that a member asked for in the app
- **THEN** the plan is sold at the plan price, as today; the help article tells the desk to sell with Renew for a family discount

#### Scenario: still works: the assistant sells at the plan price
- **WHEN** the owner sells a plan through the assistant
- **THEN** it works as today, with no family discount

### Requirement: The ready message says only what the gym gives
The ready message "Couple and family" SHALL be in the list only when the family discount is on, and SHALL take the number from the setting.

#### Scenario: the setting is off
- **WHEN** the owner opens Messages & offers, Offers, and the family discount is off
- **THEN** "Couple and family" is not in the list, and the address /messages/family opens the page with no message picked

#### Scenario: the setting is on
- **WHEN** the family discount is 10% and the owner picks "Couple and family"
- **THEN** the message says 10%, there is no box to type a discount, and a line says that it comes from the Plans page

#### Scenario: no last day
- **WHEN** the owner leaves "Till" empty
- **THEN** the message has no sentence about a last day, and it can be sent; with a day, a line tells the owner to switch the discount off on Plans after it

#### Scenario: the setting goes off while the message is open
- **WHEN** another device switches the family discount off, also while the owner sends the message on WhatsApp one by one
- **THEN** the send sheet closes, the message is no longer picked and cannot be sent, and a short line says why

#### Scenario: the number changes while the message is open
- **WHEN** another device changes 10% to 15%, also after the owner changed the words by hand
- **THEN** the send sheet and the question "Send now?" close, the words say 15%, and a short line asks him to check the message

#### Scenario: still works: the other ready messages
- **WHEN** the owner uses any other ready message
- **THEN** its boxes and words are as before, also "Write my own" and a message set for later

#### Scenario: still works: Hinglish, What's new and help
- **WHEN** the panel is set to Hinglish, or a person opens What's new or a help page
- **THEN** each new line has its Hinglish, and the pages open as before
