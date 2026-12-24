# desk-money

## ADDED Requirements

### Requirement: Money owed is counted over every plan that is not cancelled (today)
The panel SHALL count what a member owes over all plans that are not cancelled, archived members and PT packs included, and SHALL show money totals to the owner only.

#### Scenario: still works: the Money badge and archived members who owe
- **WHEN** an archived member owes ₹2,000 on a started plan
- **THEN** the Money badge, the Dues tab, the Dues list and All branches count them

### Requirement: Money for a plan that has not started is booked, not due
The panel SHALL leave an unpaid plan that has not started out of every "due" number, list and reminder, and SHALL show it apart as "Booked, not started". From the plan's first day, or from its pay-by day if that comes first, it SHALL count as due.

#### Scenario: only a booked plan (the reported case)
- **WHEN** Arjun owes ₹1,500 on a plan that starts on 1 Jan 2027, with no pay-by day or a later one
- **THEN** "Fees due" does not hold his ₹1,500 and its sub line says "Booked, not started: ₹1,500"; "Has dues", "Money to collect", "Came in today", the Monday summary, the assistant's list and All branches leave him out; WhatsApp offers him no "Fees reminder"

#### Scenario: one started plan and one booked plan
- **WHEN** a member owes ₹1,000 on a started plan and ₹1,500 on a booked plan
- **THEN** "Has dues", the row on the Dues page and the WhatsApp reminder with its UPI link say ₹1,000; the Dues row has "Booked, not started: ₹1,500" under the amount; and the "Dues" tile on their page says ₹1,000 with "Still to pay. Booked, not started: ₹1,500"

#### Scenario: the pay-by day comes before the plan starts
- **WHEN** the plan starts on 1 Jan 2027 and its pay-by day is 20 Dec 2026
- **THEN** the money is due, 3 days old, in "Up to 30 days", and WhatsApp offers the "Fees reminder"

#### Scenario: the plan starts today
- **WHEN** the unpaid plan starts on 23 Dec 2026
- **THEN** the money is in "Fees due" and "Has dues" on that day

#### Scenario: part paid booked plan
- **WHEN** ₹500 of ₹1,500 is paid on a booked plan
- **THEN** "Booked, not started" says ₹1,000

#### Scenario: cancelled booked plan
- **WHEN** the booked plan is cancelled
- **THEN** its money is in no number

#### Scenario: Today and the Dues page say the same number
- **WHEN** the owner taps "Fees due" on Today
- **THEN** "Total due" on the Dues page with the filter "All" is the same amount and the same number of members, and the booked money stands beside it

#### Scenario: the filter "Booked, not started" on the Dues page
- **WHEN** the owner picks it
- **THEN** the list holds every member with booked money, also one who owes on a started plan too, each with the booked amount; one tile only is named "Booked, not started", and it is the sum of these rows

#### Scenario: only booked money is left
- **WHEN** no member owes on a started plan and one plan is booked and unpaid
- **THEN** "Money to collect" on Today says "Nothing to collect now", and never "Everyone has paid"

#### Scenario: the app's own reminder before the pay-by day
- **WHEN** a booked plan has a pay-by day in 3 days and the gym did not change its reminders
- **THEN** the member app reminds the member, as today, and WhatsApp in the panel still offers no "Fees reminder"

#### Scenario: a member pays early
- **WHEN** Arjun comes to pay before his plan starts
- **THEN** "Collect payment" is on his page and takes the money

#### Scenario: front desk staff
- **WHEN** a staff member opens Today
- **THEN** there is no "Fees due" tile, and "Has dues" follows the same rule

#### Scenario: no internet
- **WHEN** the panel has no internet
- **THEN** the same rule is used on the records of this device

#### Scenario: still works: Your numbers and the assistant without booked plans
- **WHEN** no plan of the gym is booked
- **THEN** "Fees due" in Your numbers, its line, list and Excel file, and the assistant's answer to "who owes", are the same as before

#### Scenario: still works: the fees reminder of a started plan
- **WHEN** a member owes ₹1,500 on a started plan
- **THEN** the English and the Hindi message are letter for letter as before

### Requirement: Renew shows what is owed on other plans
The sale form SHALL show the money that the member still owes on other plans, before the sale is saved, and SHALL NOT say "Nothing due" while there is such money. Money for another plan that has not started SHALL stand in its own row, "Booked, not started", and never under "Still due".

#### Scenario: paid in full while an older plan is owed (the reported case)
- **WHEN** Meena owes ₹1,000 on her older plan and the desk types ₹1,500 of ₹1,500 for the new one
- **THEN** the form says "This plan is paid in full" and "Still due on their other plans ₹1,000", with the line how to take it, and never "Nothing due"; "Check and save" shows the ₹1,000 too

#### Scenario: part paid while an older plan is owed
- **WHEN** she pays ₹500 of ₹1,500
- **THEN** the form says "Still due on this plan ₹1,000" and "Still due on their other plans ₹1,000"

#### Scenario: the other plan is booked
- **WHEN** she owes nothing on a started plan and ₹1,500 on a plan that has not started, and pays the new plan in full
- **THEN** the form says "This plan is paid in full" and "Booked, not started ₹1,500", with no "Still due on their other plans" and no hint line; "Check and save" shows the booked row too

#### Scenario: a cancelled older plan
- **WHEN** the only other unpaid plan is cancelled
- **THEN** the form is as today

#### Scenario: still works: Renew and the member form with no older due
- **WHEN** the member owes nothing else, or is a new person in the member form
- **THEN** Renew and the member form say "Paid in full" and "Nothing due", or "Still due", as today

### Requirement: A saved payment names its receipt on every page
The panel SHALL say the receipt number after each payment taken in "Collect payment", and SHALL say when the payment is saved only on this device.

#### Scenario: a payment from the Dues page, online
- **WHEN** the desk saves ₹1,000 on the Dues page
- **THEN** the page says "Payment saved. Receipt <number>." with the number of that receipt

#### Scenario: a payment from the Dues page with no internet
- **WHEN** the device has no internet
- **THEN** the page says "Payment saved on this device. Receipt <number>. It goes online when the internet is back."

#### Scenario: still works: collecting on the member's page, receipts and Excel
- **WHEN** the desk saves a payment on the member's page, opens the receipt, or downloads the Excel file of the Dues page with no booked plan
- **THEN** the words, the receipt and the rows and amounts of the Excel file are as before; only the name of its amount column is new: "Unpaid (INR)", not "Amount due (INR)"

### Requirement: A member who booked their next plan is renewed
The panel SHALL treat a member with a running gym plan and a later gym plan that is not cancelled as renewed, for any length of gap. The last day of the running plan SHALL stay true on every page.

#### Scenario: a renewal after a gap (the reported case)
- **WHEN** Riya's plan ends on 25 Dec 2026 and her next plan starts on 2 Jan 2027
- **THEN** she is "Active", also when the new plan is not paid; she is in no "Ending" tile, not in "Talk to these members", "Expiring", the menu badge, the "ending" message group, "Renewals due", All branches or the assistant's ending list; WhatsApp offers no "Plan ending"; her page says "renewed, starts 2 Jan 2027" and "Valid till 25 Dec 2026"

#### Scenario: the booked plan is cancelled
- **WHEN** the desk cancels the plan of 2 Jan
- **THEN** she is "Expiring" again at once

#### Scenario: only a PT pack starts later
- **WHEN** her later plan is a PT pack
- **THEN** she is still "Expiring"

#### Scenario: in the gap
- **WHEN** today is between the two plans
- **THEN** she is "Upcoming" and her page says when the plan starts, as today

#### Scenario: a renewed member who stopped coming
- **WHEN** Riya has a booked renewal and has not come as she used to
- **THEN** "Losing the habit" can list her

#### Scenario: past days in Renewals due
- **WHEN** a member's plan ended on 10 Oct, they came back on 10 Dec, and the owner picks October
- **THEN** they are in the list, as today

#### Scenario: still works: a normal member's state, days left and cover
- **WHEN** a member has one running plan, or a renewal that starts the next day
- **THEN** state, days left, "valid till", and the entry machine's answer are as before

#### Scenario: still works: Losing the habit leaves out members who end
- **WHEN** a member's plan ends in 3 days with no renewal
- **THEN** only the renewal list has them

#### Scenario: still works: a pass member is never ending
- **WHEN** a pass member has an old plan that ends in 3 days
- **THEN** no page counts them as ending

### Requirement: "In the next 7 days" is one count
Today, the Monday summary, All branches, Messages and the assistant SHALL count last days from today to 7 days from today, both included. A line that said "this week" SHALL say "in the next 7 days".

#### Scenario: a plan that ends in exactly 7 days
- **WHEN** a plan ends on 30 Dec 2026
- **THEN** Today, the Monday summary, All branches (each branch, the total and the list), Messages and the assistant all count it

#### Scenario: a plan that ends in 8 days
- **WHEN** a plan ends on 31 Dec 2026
- **THEN** none of them counts it

#### Scenario: still works: Messages and the assistant reach members who really end
- **WHEN** the owner opens the group "Plans ending within 7 days", or asks the assistant whose plan ends soon
- **THEN** it holds the same members as the count on Today

### Requirement: "Send to their app" promises only what is true
The panel SHALL NOT send a fee request for a member whom the app cannot reach, and SHALL say so. It SHALL use the same rule as the automatic birthday wish: the person that the server remembers for a proven number.

#### Scenario: the member has no app (the reported case)
- **WHEN** the app list is read and no app member has this number
- **THEN** the button is grey, the line says "This cannot reach <name> in the MettleUp app. Show the UPI QR, or take the payment here.", and no request goes to the server

#### Scenario: the member has the app
- **WHEN** an app member has this proven number, also with another first name, and the server remembers this member or nobody else on the list has the number
- **THEN** the request is sent, the words are as today, and the member sees it under My membership within 60 seconds

#### Scenario: not sure
- **WHEN** the app list is still loading or could not be read
- **THEN** the button works and the words after it start with "Sent. If <name> has the MettleUp app"

#### Scenario: two members share the number
- **WHEN** two members of the list have the number and the server remembers neither of them
- **THEN** the button is grey and no request goes to the server

#### Scenario: still works: birthday wishes
- **WHEN** a member has a birthday
- **THEN** the panel says who gets the automatic wish as before

#### Scenario: still works: Collect payment, Renew and a Shop order with the UPI QR or a payment link
- **WHEN** the desk uses the UPI QR or a payment link in Collect payment or Renew, or the pay sheet of a Shop order
- **THEN** each works as before

### Requirement: No empty "Pay online" box
The panel SHALL show the "Pay online" box only when it holds something for this person.

#### Scenario: staff, gym with no UPI ID and no payment company
- **WHEN** staff opens "Collect payment" or Renew
- **THEN** there is no "Pay online" box

#### Scenario: owner, the same gym
- **WHEN** the owner opens them
- **THEN** the box says "Add your gym’s UPI ID in Settings to show a UPI QR here." with "Open payments"

#### Scenario: a UPI ID is added
- **WHEN** the owner saves a UPI ID
- **THEN** staff see the box with "Show UPI QR"

### Requirement: Words and help follow
The panel SHALL carry the new words in both languages where the screen has both.

#### Scenario: still works: Hinglish, What's new and the help pages
- **WHEN** the panel is in Hinglish, and the help pages are opened
- **THEN** each new line has its Hinglish twin, no unused line stays, and the help pages load
