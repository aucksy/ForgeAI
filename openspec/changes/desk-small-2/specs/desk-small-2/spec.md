# desk-small-2

States that apply: owner, front desk, trainer (the same as the front desk in these forms), no internet, Hinglish, demo gym, request paid online.

## ADDED Requirements

### Requirement: "Bring them back" keeps what was typed
The form SHALL stay open after "Bring them back", and the details typed in it SHALL be saved on that person.

#### Scenario: a new person who is archived
- WHEN the desk typed the name and number of an archived person and taps "Bring them back"
- THEN the person is on the Members list again, and the form stays open with "{name} is back on your Members list. What you typed is still here."

#### Scenario: typed details reach that person
- WHEN the desk then types an address and saves with "No plan now"
- THEN the person has the address, no second member is made, and the name, the number and the joining date are the same as before

#### Scenario: empty boxes change nothing
- WHEN the desk leaves the email box empty and the person has an email
- THEN the email stays

#### Scenario: old notes stay
- WHEN the person has notes and the desk types a new note
- THEN the new note stands on its own line under the old notes, one time, also after a second press

#### Scenario: "Yes, this is" a person on the list
- WHEN the desk links a person who is on the list and types an address
- THEN the address is saved on that person

#### Scenario: the desk stops after "Bring them back"
- WHEN the desk closes the form with the X, or with "Cancel" where it stands
- THEN the person stays on the Members list with no plan, and the request is still open

#### Scenario: the desk declines the request after "Bring them back"
- WHEN the desk taps "Decline" and confirms it
- THEN the request is declined, and the person stays on the Members list with no plan

#### Scenario: Edit member with the number of an archived person
- WHEN the desk edits one member, types the number of an archived person and taps "Bring them back"
- THEN the archived person is back, the form stays open with all typed words, the number box says "{name} already has this mobile number in Members.", and no detail goes to the person who came back

#### Scenario: the details are not saved
- WHEN the plan is saved and the details are not
- THEN "{name} is saved, but not every detail you typed was saved. Open {name}’s page, tap Edit, and type what is missing." shows with "Close"

#### Scenario: only a second try was needed
- WHEN the first save of the details fails and the second one works
- THEN the details are saved and nothing is said

#### Scenario: a joining date, a pass or the branches tick for a person on the list
- WHEN the desk changes one of these three for a person who was on the list, and it differs from what is saved
- THEN the other details are saved, these three stay as they were, and the same line shows with "Close"

#### Scenario: a gender that nobody at the desk chose
- WHEN the request filled in a gender and the person has another one saved
- THEN the saved gender stays

#### Scenario: no internet while bringing back
- WHEN the device is offline and the desk taps "Bring them back"
- THEN the reason shows at the top, the question stays, and everything typed stays in the form

### Requirement: An emergency landline is kept as typed

#### Scenario: a Delhi landline
- WHEN the desk types "011 2345 6789"
- THEN it is saved and shown as "011 2345 6789"

#### Scenario: a Bengaluru landline
- WHEN the desk types "080 2345 6789"
- THEN it is saved as "080 2345 6789", never as a mobile number

#### Scenario: a panel tab from before this version
- WHEN an old tab saves "Edit member" of a person with a landline
- THEN it refuses with its old words until the page is loaded again, and the saved number stays

#### Scenario: a mobile number with a 0 in front
- WHEN the desk types "098765 43210"
- THEN it is saved as the mobile number, as today

#### Scenario: a number that is not whole
- WHEN the desk types "12345"
- THEN "This emergency number looks wrong. Type a 10-digit mobile number, or a landline with its area code, like 011 2345 6789." shows, and in Hinglish its own line

### Requirement: Neighbours keep working

#### Scenario: still works: a request paid online is approved after "Bring them back"
- WHEN the request paid online is of an archived person
- THEN after "Bring them back" the main button approves it for that person, with one plan and one receipt, and the request is closed

#### Scenario: still works: an enquiry of an archived person is closed in one tap
- WHEN the desk makes a member of a typed enquiry that has the name and number of an archived person
- THEN "Already a member (archived)" shows, and "Bring back and mark joined" brings the person back and closes the enquiry

#### Scenario: still works: the second press sells one plan and makes nobody new
- WHEN the member was saved and the plan was not, and the desk presses again
- THEN one plan is sold to the same member, and the notes do not stand twice

#### Scenario: still works: a photo that was not saved is said with "Close"
- WHEN a new member is saved and the photo is not
- THEN today's words show with "Close"

#### Scenario: still works: saving with nothing changed sends nothing
- WHEN the desk opens "Edit member" of a person with a landline and taps "Save changes"
- THEN nothing is sent

#### Scenario: still works: a mobile reads "+91 98765 43211"
- WHEN the emergency number is a mobile
- THEN the member page shows it as today

### Requirement: The assistant offers one payment for each unpaid plan
The assistant SHALL offer one payment button for each plan that is due now, with that plan's own amount, and SHALL put the money on that plan.

#### Scenario: a member owes on two plans
- WHEN the owner asks what Dev owes, and Dev owes ₹1,000 on Gold and ₹800 on Silver
- THEN the card has "Record a payment for Gold" and "Record a payment for Silver", and no button asks for ₹1,800

#### Scenario: the button of the second plan
- WHEN the owner taps "Record a payment for Silver"
- THEN the payment card says ₹800, "For: Silver", and it can be saved

#### Scenario: two terms of one plan
- WHEN the member owes on Monthly from 1 Oct and on Monthly from 1 Nov
- THEN each button also names its first day

#### Scenario: that plan has been paid already
- WHEN the owner taps the button of a plan that owes nothing any more, and another plan still owes
- THEN the card says "Nothing is owed for this plan now. Open the member’s page to see what they still owe.", nothing can be saved, and no money goes to the other plan

#### Scenario: the owner names the plan himself
- WHEN the owner types "dev paid 800 for silver", and Dev owes on Gold and on Silver
- THEN the payment card says "For: Silver"

#### Scenario: still works: the owner names no plan, or two
- WHEN the owner types "Dev paid 800", or names two unpaid plans
- THEN the card is for the oldest unpaid plan, as today, and says which one before he saves

#### Scenario: still works: an archived member who owes
- WHEN the owner taps the line of an archived member under "Fees due"
- THEN the member's page opens, where the payment is taken, as today

#### Scenario: still works: one plan
- WHEN a member owes on one plan, or has only a booked plan
- THEN the one button "Record a payment" shows with that amount

#### Scenario: still works: money for a plan that has not started
- WHEN one plan is due now and another is booked
- THEN only the plan that is due now has a payment button

#### Scenario: still works: front desk, trainer and demo gym
- WHEN one of them uses the panel
- THEN there is no assistant, as today

### Requirement: An imported plan brings an archived member back
An archived member SHALL be on the Members list again when an import gave that person a new plan whose last day is today or later and whose first day is the day the person was archived, or later.

#### Scenario: a plan that runs
- WHEN the owner imports a file with an archived member and a new plan that ends today or later and starts on the day the person was archived, or later
- THEN the plan is saved, the person is on the Members list, and "Import finished" names the person

#### Scenario: a plan that has ended
- WHEN the plan in the file ended before today
- THEN the plan is saved and the person stays archived

#### Scenario: somebody who was archived on purpose
- WHEN the owner imports a file whose new plan for an archived member runs and started before the day that person was archived
- THEN the plan is saved, the person stays archived, the row does not promise a return, and "Import finished" says "The plan is saved, but {name} is still archived. Open their page and tap “Restore member”."

#### Scenario: blank details are filled in by the same import
- WHEN the import also fills in blank details of the archived member
- THEN the answer is the same as without them

#### Scenario: a gym with branches
- WHEN the import brought people back, or left people archived, in more than one branch
- THEN each branch has its own line, with the name of the branch in front

#### Scenario: only a second try was needed
- WHEN the first try to bring a person back fails and the second one works
- THEN the page names the person as back, and does not say "still archived"

#### Scenario: the same file again
- WHEN the person was archived again on purpose and the same file is imported once more
- THEN nothing is added and the person stays archived

#### Scenario: the person could not be brought back
- WHEN the plans are saved and the internet drops before the member is restored
- THEN the page says "The plan is saved, but {name} is still archived. Open their page and tap “Restore member”."

#### Scenario: front desk or trainer
- WHEN one of them imports the file
- THEN no plan is saved, nobody comes back, and the row does not promise it

#### Scenario: still works: undo
- WHEN the owner taps "Undo this import"
- THEN the plans and receipts of that import go, as today, and the person stays on the Members list with no plan

### Requirement: A message names a plan only with that plan's own last day
A WhatsApp message that names a plan SHALL give the last day of that plan.

#### Scenario: welcome with a next plan booked
- WHEN the member's Gold plan ends on 31 Jan and Silver is booked to 30 Apr, and the desk opens "Welcome"
- THEN the text says "Your Gold plan runs till 31 Jan 2027.", and the Hindi text gives the same day

#### Scenario: plan ending with a short plan behind it
- WHEN the running plan ends on 17 Oct and a short plan behind it ends on 27 Oct
- THEN "Plan ending" gives 27 Oct and names no plan

#### Scenario: still works: haven't seen you
- WHEN the member has a next plan booked
- THEN "Your plan runs till" gives the last day of all plans, as today

### Requirement: The UPI note names the member and the plan
The UPI QR of a payment or a sale SHALL carry the member's first name and the plan, and SHALL NOT carry a receipt number that is not given yet.

#### Scenario: a payment for a plan
- WHEN the desk shows the UPI QR for Rahul Sharma's Gold plan
- THEN the note in the UPI app is "Rahul, Gold"

#### Scenario: a name in Hindi letters
- WHEN the member's name has no English letters
- THEN the note is the plan only

#### Scenario: still works: the amount and the payee
- WHEN the member scans the QR
- THEN the UPI ID, the gym's name and the exact amount are as before

### Requirement: The desk is told when the alert sound cannot play
The panel SHALL say so in "Needs you" while the browser keeps the alert sound off, and any tap or key SHALL turn it on.

#### Scenario: nobody touched the page after a reload
- WHEN the page was loaded again and a new request comes
- THEN the pop-up shows, and the card says "Tap anywhere on this page to turn the alert sound on."

#### Scenario: a tap
- WHEN somebody then taps anywhere or presses a key
- THEN the line goes, no old sound plays, and the next request rings

#### Scenario: still works: one request, one ring
- WHEN the page was tapped, or a key was pressed, at any moment after it was loaded, on any browser (Safari too), and one new request comes
- THEN it rings one time and the line does not show

#### Scenario: still works: alerts turned off on this device
- WHEN this person turned alerts off here
- THEN nothing rings and the line does not show

### Requirement: A receipt goes out only with a sure number
The panel SHALL NOT offer to send or print a receipt while its number is not sure.

#### Scenario: the save got no answer
- WHEN the desk opens the receipt of a payment that is not confirmed
- THEN there is no "Send on WhatsApp", Print is off, and the page says "Not confirmed yet: the internet dropped while this was saved. The receipt number can still change. Print or send the receipt after this line goes away."

#### Scenario: the save is confirmed
- WHEN the payment is sent
- THEN the note goes, and Send and Print work with the sure number

#### Scenario: still works: a receipt kept on this device
- WHEN a payment was taken with no internet and has this desk's own receipt number
- THEN it can be printed at once, and "Send on WhatsApp" comes back with the internet, as today

#### Scenario: Hinglish
- WHEN the panel is in Hinglish
- THEN each new line of these requirements shows in Hinglish, except the row text "Already a member (...)" of the import, which is English today too

### Requirement: a page that sends you to MettleUp gives you the way
Each place that tells a person to contact MettleUp SHALL name a way that exists: the e-mail link and "Open Help and feedback", or the menu name "Help and feedback".

#### Scenario: a feature that is not switched on
- WHEN the owner opens Pay MettleUp and it is not ready
- THEN he sees "Need help? Email MettleUp at contact@mettleup.fit" as a link and the button "Open Help and feedback"
#### Scenario: the front desk
- WHEN the front desk or a trainer opens Trainers or Entry machines and it is not ready
- THEN they see the same link and button, and the button opens Help and feedback
#### Scenario: no internet
- WHEN there is no internet, branches are not switched on, and he taps "Open Help and feedback" in the box "Branches" in Settings
- THEN the page says that it needs the internet, and the e-mail link still works
#### Scenario: the AI Assistant is paused
- WHEN MettleUp paused the AI answers of the gym and the owner asks something
- THEN it says "AI answers are paused for your gym. Write to MettleUp from Help and feedback to turn them back on."
#### Scenario: Hinglish
- WHEN the panel is in Hinglish
- THEN the button says "Help aur feedback kholo"

### Requirement: help says how people really join and pay
The help texts SHALL be true with every switch off, and together stay under 46,500 letters.

#### Scenario: how new people pay
- WHEN somebody reads the help on the join link while online payment on joining is off
- THEN it says "They pay at the desk." and nothing about paying online
#### Scenario: facts that were missing
- WHEN somebody asks about a part payment, a second branch or the message limits
- THEN the help has one sentence on each

### Requirement: "fully paid" is said only when it is true
#### Scenario: a cancelled plan with money open
- WHEN a member has only a cancelled plan that was not fully paid
- THEN Collect payment says "{name} owes nothing now." and the member page says "Nothing due now"
#### Scenario: nobody owes money
- WHEN no plan has money due
- THEN Money, Dues says "Nobody owes money now." and the "Money owed" list says "Members who still have to pay will show here."
#### Scenario: everything is paid
- WHEN a member has a plan that is not cancelled, and all plans of the member are paid
- THEN the member page says "Fully paid", as before
#### Scenario: a member who never bought a plan
- WHEN a member has no plan, or only cancelled plans
- THEN the member page says "Nothing due now"

### Requirement: Branding names the branch
#### Scenario: two branches
- WHEN the owner opens Branding of a business with two branches
- THEN a line above "Save" names the open branch and says how to change another one
#### Scenario: one branch
- WHEN the gym has one branch
- THEN there is no such line

### Requirement: Profit says when GST is in it
No sum SHALL change.
#### Scenario: GST money in the month
- WHEN a receipt of the month was made with the gym's GST number
- THEN under Profit stands "Includes the GST you collected", and after a loss "Spent more than collected. Includes the GST you collected"
#### Scenario: an old receipt
- WHEN a receipt was saved before the panel kept the GST number with it, and the gym has a GST number today
- THEN it counts as a receipt with GST, as on its paper
#### Scenario: the AI Assistant
- WHEN the owner asks the assistant for the profit of days with such a receipt
- THEN the card also says "Includes the GST you collected"
#### Scenario: no GST
- WHEN no receipt of the month has a GST number
- THEN Profit looks as before
#### Scenario: the setting
- WHEN the owner or the front desk reads the line under GSTIN in Settings
- THEN it says that the prices then include GST

### Requirement: fees are called fees
#### Scenario: Your growth and the Monday summary
- WHEN the owner reads Your growth, its Excel file or the Monday summary
- THEN the number is called "Fees collected", and the number itself is the same as before
#### Scenario: the AI Assistant
- WHEN the owner asks the assistant how much was collected, in total, by plan or for the week
- THEN the card says "Fees collected", and only the profit card uses "Collected" for fees and shop together

### Requirement: a thank-you is not given twice without a question
The panel SHALL ask before it adds free days for a friend when days given by hand may have been the thank-you, and SHALL add the days for one friend at most one time.

#### Scenario: days were given by hand
- WHEN the owner gave a member extra days by hand after the friend joined, as a gift, with his own words under "Freeze – Other" or by the AI Assistant, and then opens "Give free days"
- THEN he is asked if those days were the thank-you, with their number and day
#### Scenario: two friends
- WHEN the owner gave 5 days by hand, two friends of the member joined, and he tapped "No, give 7 free days" for the first
- THEN for the second he is asked "{by} also got 5 extra days by hand. Was that the thank-you for {friend}?"
#### Scenario: two friends, and yes for the first
- WHEN he tapped "Yes, it is done" for the first friend
- THEN he is not asked about the same 5 days for the second friend
#### Scenario: two desks at the same time
- WHEN two panels tap "Give 7 free days" for the same friend
- THEN 7 days are added in all, and both say the same last day
#### Scenario: two desks with two answers
- WHEN one panel saved "Yes, it is done" and the other then taps "No, give 7 free days"
- THEN no day is added, and the other panel says "Marked as given"
#### Scenario: two friends with one name
- WHEN two friends with the same name joined and the first was thanked
- THEN the days for the second can be given too
#### Scenario: the mark is not shown
- WHEN somebody reads the member page, a receipt, the staff box under it or the gym's Excel file
- THEN the mark "#" with six characters is not there, and the friend's name and the days are as before
#### Scenario: yes
- WHEN he taps "Yes, it is done"
- THEN no day is added, the enquiry says that the days were given, and the button is gone
#### Scenario: no
- WHEN he taps "No, give 7 free days"
- THEN 7 days are added one time
#### Scenario: nothing to ask
- WHEN the only days by hand came more than one hour before the friend joined, or before 23 Dec 2026, or were a freeze for illness or travel, an approved pause or a prize
- THEN there is no question
#### Scenario: Hinglish
- WHEN the panel is in Hinglish
- THEN every sentence and button of this sheet is in Hinglish
#### Scenario: no internet
- WHEN there is no internet
- THEN the buttons of the sheet are grey, as before

### Requirement: removing a receipt from this device warns about the member's paper
#### Scenario: a receipt that was refused
- WHEN the owner taps "Remove from this device" on a refused receipt
- THEN the question also says "The member may have this receipt. Tell them, or tap “Save as cancelled receipt” instead."
#### Scenario: a new member with money
- WHEN the refused item is a new member with money
- THEN the question also says "The member may have a receipt for this money. Tell them first."
#### Scenario: nothing with money
- WHEN no money is in it
- THEN the question is as before

### Requirement: plan pages say how many members are in the app
#### Scenario: members in the app
- WHEN an owner, the front desk or a trainer opens Diet plans or Workout plans and 5 members joined in the app
- THEN the page says "5 members have joined your gym in the MettleUp app.", straight above the line that says when members see a plan
#### Scenario: nobody in the app
- WHEN nobody has joined in the app
- THEN the page says that nobody sees this now, and where "Invite members" is
#### Scenario: the number is not known
- WHEN the list is loading, the page opens with no internet, or the gym is not online
- THEN there is no line; a number that was read a moment before the internet went stays on the open page
#### Scenario: one member's page
- WHEN somebody opens "Body measurements" of one member
- THEN there is no such line

### Requirement: The ready message “Couple and family” is not offered
The panel SHALL NOT offer this message while a sale cannot give a family discount.

#### Scenario: the list of offers
- WHEN the owner opens Messages & offers, "Offers"
- THEN "Couple and family" is not there and the other five are
#### Scenario: an old address
- WHEN he opens an old link to that message
- THEN the page opens on "Gym news" with nothing picked
#### Scenario: a message that is already planned
- WHEN that message was planned for a later day before this change
- THEN it goes out on its day with its words

### Still works
- The sign-in page shows the support e-mail; Challenges, Gym timings, Branding and Automatic reminders keep their line about app members; "Give 7 free days" works with no question when nothing was given by hand; all columns of the growth file keep their place.

### Requirement: The assistant's profit is the profit of the Expenses page
The answer about profit SHALL count the shop orders that were handed over in the asked days, with the rule of the Expenses page.

#### Scenario: Profit of a month with a shop
- **WHEN** a gym collected ₹9,700 in fees and handed over a shop order of ₹3,000 this month, and the owner asks the assistant for this month's profit
- **THEN** the card counts ₹12,700 as collected, says "fees ₹9,700 + shop ₹3,000", and shows the same profit as the Expenses page

#### Scenario: the shop orders are not there yet
- **WHEN** the owner asks before the shop orders were loaded
- **THEN** the card also says "Shop orders are not loaded yet, so they are not counted."

#### Scenario: a shop with very many orders
- **WHEN** the panel holds 300 shop orders and the oldest was made after the first asked day
- **THEN** the card, and the tile "Collected" on Expenses, say "Only the newest 300 shop orders are counted."

#### Scenario: still works: a gym with no shop
- **WHEN** a gym has no shop order that was handed over
- **THEN** the answer has the same number as before, and no word about a shop

### Requirement: A sale shows a total and a UPI QR only for numbers that can be saved
The sale form SHALL say at once when a number cannot be saved, and SHALL NOT show a total made with a wrong discount or joining fee, or a UPI QR or payment link for a wrong sum.

#### Scenario: a discount above the plan price
- **WHEN** somebody types ₹500 off a plan of ₹100 with a joining fee of ₹500, or a percent over 100
- **THEN** "The discount cannot be more than the plan price of ₹100." shows under the box while typing, "Total to pay" shows "—", and there is no QR and no payment link

#### Scenario: a lower discount after that
- **WHEN** the discount is then changed to ₹50
- **THEN** the words go, the total is ₹550, and the QR is for ₹550

#### Scenario: more received than the total
- **WHEN** "Received now" is more than the total, also because a discount was typed after it
- **THEN** "Amount received is more than the total." shows under that box and there is no QR

#### Scenario: the front desk lowers the joining fee of a new member
- **WHEN** the front desk types ₹200 for a joining fee of ₹500
- **THEN** "The joining fee for a new member is ₹500. Only the owner can remove it." shows, with no total and no QR

#### Scenario: every form that sells a plan
- **WHEN** the plan is sold by Sell, Renew, Add member or the form of a request
- **THEN** the same rule and the same words are there, in Hinglish too

#### Scenario: still works: a free plan and a higher price
- **WHEN** the discount is as big as the price, or the owner types a price above the plan's
- **THEN** the sale can be saved as before

### Requirement: Tags in the visits list never lie on the name
A member's line in the list of the day on Visits SHALL show the whole name and the "Undo" button on a phone of 360 wide, also with two tags.

#### Scenario: a small phone
- **WHEN** a member with no plan checked in with the app, and the desk reads the list on a phone of 360
- **THEN** the tags "No membership" and "App" stand under the name, and "Undo" is fully on the screen

#### Scenario: still works: a computer
- **WHEN** the same line is read on a computer
- **THEN** the name and the tags stand on one line, as before
