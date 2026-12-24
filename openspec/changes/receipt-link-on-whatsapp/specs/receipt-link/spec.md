# receipt-link

## ADDED Requirements

### Requirement: Private links already in this product (today)
A private link that carries a person's data SHALL use a secret made by the server, keep only its hash, and carry the secret after "#" (the "Become a member" ticket, migration 0147).

#### Scenario: still works: join links, check-in links, friend links and the old website address
- WHEN someone opens /j, /c, /f, /m or an old forgeai address after this change
- THEN each opens the same page as before

### Requirement: The desk makes a private link for one receipt
The gym server SHALL make a link with 192 random bits, keep only its hash, and give the secret once to a signed-in person of that gym.
The examples of this spec use made-up people: the gym Iron Temple with the UPI ID iron@okhdfc, and Sita Devi, who paid ₹1,000 of ₹1,700 on 19 Dec 2026 by UPI.

#### Scenario: a link is made
- WHEN the desk of Iron Temple asks for a link for Sita's receipt on 19 Dec 2026
- THEN the server gives 48 characters and the last day 18 Mar 2027 (90 days, the first one counted)
- AND the database holds only the hash of the secret, the gym, the payment and a hash of the number

#### Scenario: another gym's receipt
- WHEN a person signed in at gym B asks for a link for a payment of gym A
- THEN the server answers NOT_SAVED and makes nothing

#### Scenario: a person who left
- WHEN someone whose sign-in was ended asks for a link
- THEN the server refuses the key and makes nothing

#### Scenario: a receipt that cannot have a link
- WHEN the payment is not saved yet, is cancelled, or its member is gone or has no number
- THEN the server answers NOT_SAVED, CANCELLED or NO_MEMBER and makes nothing

#### Scenario: more than 1000 links in one day
- WHEN a gym asks for link number 1001 within 24 hours
- THEN the server answers TOO_MANY, and the desk sends today's text

### Requirement: The link opens the approved receipt
The page SHALL draw the approved two-card receipt with the same component and rules as the panel, with no app and no sign-in.

#### Scenario: a member opens the link (his reported case)
- WHEN the desk sends Sita's receipt from WhatsApp Web on Windows and Sita taps the link on her phone
- THEN within 3 seconds her browser shows the two cards: "₹1,000", "19 Dec 2026, by UPI", "₹1,000 paid of ₹1,700", "₹700 due", "Monthly", and its dates
- AND every word and number on the paper equals the panel's paper for the same payment

#### Scenario: a computer
- WHEN Sita opens the same link on a Windows or Mac computer
- THEN she sees the same receipt, also a second time and after a reload

#### Scenario: every kind of receipt
- WHEN the receipt is paid in full, paid too much, has a discount, a joining fee or free days, is for a PT pack, an imported plan, a cancelled plan or no plan, or is a tax invoice
- THEN the page's paper equals the panel's paper for each one

#### Scenario: an old receipt
- WHEN the desk opens a receipt of June 2026 and sends it on 19 Dec 2026
- THEN the link works until 18 Mar 2027 and shows the receipt with what is due today

#### Scenario: a payment added later
- WHEN Sita pays the last ₹700 and the desk adds it
- THEN the same link shows "Paid in full as on {day}" and no pay part at the next opening, or when the page comes back to the front

#### Scenario: a cancelled receipt
- WHEN the desk cancels the receipt after sending it, with the reason "Typed twice for Rahul"
- THEN the link shows "Cancelled: this receipt does not count", no pay part, and the reason nowhere on the page or in the answer

#### Scenario: print or save as PDF
- WHEN Sita taps "Print or save as PDF"
- THEN one page comes out with only the paper on it

#### Scenario: the printed page holds no secret
- WHEN she prints the page or saves it as a PDF, by the button or by the browser's own menu, with headers and footers on
- THEN the paper holds no part of the secret, and after it the page still opens the same receipt when it is loaded again

### Requirement: The link shows this receipt and nothing else
The answer SHALL hold only the fields of design D3.

#### Scenario: nothing extra in the answer
- WHEN a receipt has a staff note, a discount reason, a "Went to" UPI ID, a cancel reason, other plans and other payments
- THEN none of them, no id and no other person's data is in the answer, and a test fails when a field is added

#### Scenario: nothing private in the address, the logs or the preview
- WHEN WhatsApp makes the link's preview, or the Worker writes a log line
- THEN the preview says "Your gym receipt" and "Open this private link to see your receipt.", and the log has only a result code
- AND no name, number, amount, receipt number or secret is in the address the server receives

#### Scenario: search engines and copies
- WHEN any program opens /r or /api/receipt
- THEN the answer says noindex, no-store and no-referrer, and the page cannot be shown inside another site

### Requirement: The link ends
The link SHALL work for 90 days, and SHALL stop at once when the receipt or the member is deleted, the member's number changes, or the gym is erased.

#### Scenario: day 90 and day 91
- WHEN a link was made on 19 Dec 2026
- THEN it works on 18 Mar 2027 and says "This receipt link does not work" on 19 Mar 2027, India time

#### Scenario: the receipt or the member is deleted
- WHEN the payment row is deleted, or the member's record is deleted
- THEN the link says "This receipt link does not work"

#### Scenario: a member asked to be erased
- **WHEN** the erase step emptied the member's number, or the number is null or missing
- **THEN** each of their links shows "This receipt link does not work", also a link that is one day old

#### Scenario: an archived member
- WHEN the desk archives the member
- THEN the link still opens the receipt

#### Scenario: the same number written in another way
- WHEN the desk saves the same mobile number with spaces or +91
- THEN the link still works

#### Scenario: the number was corrected on this page or by another desk
- WHEN the desk taps for a receipt while the screen still has the old, wrong number
- THEN the server makes no link, the button goes, the screen reads the new number, and then the button sends to the new number

#### Scenario: sent to a wrong number
- WHEN the desk corrects the member's mobile number
- THEN the link sent before stops at the next opening, and a new link for the same receipt works

#### Scenario: sent again
- WHEN the desk sends the same receipt a second time
- THEN the new link works, and the first one still works until its own last day

#### Scenario: a wrong link
- WHEN someone opens a link with 48 other characters
- THEN the page says the same words as for an ended link, so nobody can tell the two apart

#### Scenario: many wrong links from one network
- WHEN 1000 wrong or ended links were opened from one network address
- THEN a good link from the same address still opens

### Requirement: Every dead end has a next step
Each state of design's table "The page's states" SHALL show its words, in English with Hinglish under it, and its next step.

#### Scenario: no internet
- WHEN Sita opens the link with no internet after the page itself was loaded, or the server does not answer in 10 seconds
- THEN the page says "We could not load your receipt" with "Try again", and "Try again" asks the server again

#### Scenario: part of the link is missing
- WHEN the address has nothing, or too few characters, after "#"
- THEN the page says "Part of this receipt link is missing" and sends the reader back to the WhatsApp message, and asks no server

#### Scenario: the page is live before the database step
- WHEN the panel is deployed and migration 0177 is not live
- THEN the page says "We could not load your receipt" and the desk still sends today's text

### Requirement: The member can pay what is due
When money is due on this plan and the gym has a UPI ID, the page SHALL offer a way to pay that works on the device in hand.

#### Scenario: paying on a phone
- WHEN ₹700 is due and Sita opens the link on Android or an iPhone
- THEN she sees "Pay ₹700 with UPI", which opens her UPI app with iron@okhdfc, ₹700 and "Balance of 2026-27-0042", and under it the UPI ID with "Copy UPI ID"

#### Scenario: paying on a computer
- WHEN ₹700 is due and she opens the link on a computer
- THEN she sees a QR code with the same payment and the UPI ID to copy, and no "Pay with UPI" button

#### Scenario: paid already, not added yet
- WHEN she paid by UPI and the desk has not added it
- THEN the page still shows ₹700 due, and says "Did you pay this ₹700 already? Do not pay again. Show your payment at the front desk, and they save it."

#### Scenario: nothing to pay
- WHEN nothing is due, the plan or the receipt is cancelled, there is no plan, or the gym has no UPI ID
- THEN there is no pay part and no UPI ID in the answer

#### Scenario: after paying
- WHEN Sita pays from the page
- THEN the page says that the gym's desk adds the payment, there is no "I have paid" button, and the panel shows nothing new until the desk adds it

### Requirement: The panel's receipt stays as it is
The panel's own receipt SHALL look, print and behave as before.

#### Scenario: still works: the desk's paper and a GST invoice look the same
- WHEN the desk opens a receipt and a tax invoice of a gym with a logo
- THEN the pictures equal those before this change, with the logo, and each prints on one page; only a cancelled plan now says "This plan was cancelled." in red above its dates, and its dates are grey

#### Scenario: still works: the logo in the panel's header and in Branding
- WHEN the owner saves or removes a logo in Branding
- THEN the header changes at once, as before

#### Scenario: still works: the QR in Collect payment and Sell, and fee pay links
- WHEN the desk opens Collect payment or Sell with UPI, or sends a fee message
- THEN the QR and the pay link carry the same UPI ID, amount and note as before

#### Scenario: still works: the installed panel and its offline start
- WHEN the panel is installed and opened with no internet
- THEN it starts as before, and the receipt page is never kept or answered by the installed panel's offline copy

#### Scenario: still works: the panel's own build, its self-hosted fonts and its security policy
- WHEN the panel is built with the second page
- THEN index.html, its fonts and its security policy are as before, and the receipt page does not load the panel's server client

#### Scenario: still works: the nightly clean-up and the list of open functions
- WHEN the nightly keep-rules job runs
- THEN links older than 90 days are deleted, every other table's rule still runs, and only the two new functions join the open list

#### Scenario: still works: the public privacy page and the data-flow list
- WHEN a reader opens the privacy page in English or Hindi
- THEN it says that a receipt message has a private link and how long it is kept, and every other section is as before

#### Scenario: still works: the help pages and What's new
- WHEN a desk person opens the help article about receipts, or What's new after the deploy
- THEN both say that the member gets a private link, and the other articles are as before
