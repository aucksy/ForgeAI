# receipt-page Specification

## Purpose

What the receipt page of the gym panel shows, on screen and on paper: first the payment, then the membership (F470).

## Requirements

### Requirement: One receipt per payment, from the panel's own records (today)
The Receipt screen SHALL show one payment as a white paper that prints as it looks, for owners and desk staff.

#### Scenario: a receipt that is not here
- WHEN the payment is not in the gym's records
- THEN the screen says "Receipt not found" and offers "Back to Money", as today

#### Scenario: saved while the internet dropped
- WHEN the payment waits for the internet
- THEN the line "Not confirmed yet" shows above the paper and "Print" is off, as today

### Requirement: The paper is two cards (F470)
The paper SHALL show, in this order: the gym with its logo and the receipt number, the payment card, the membership card, and the
small details. The owner picked this design: "And out of the two designs, I think I like the first one, the 2 cards thingy. Just highlight the word membership also, I think. No, I think it's fine." (22 Dec 2026, 11:15 IST).

#### Scenario: a part payment with a discount and a joining fee
- WHEN Sita paid ₹2,000 by UPI on 17 Oct 2026 on a Quarterly plan of ₹4,500, discount ₹500, joining fee ₹500, with ₹1,000 paid
  on another receipt and a pay-by day of 31 Oct 2026, and the paper is opened the same day
- THEN the payment card says "Payment received", ₹2,000, "17 Oct 2026, by UPI", "₹3,000 paid of ₹4,500" and "₹1,500 due by Sat, 31 Oct 2026"
- AND the membership card says "Membership", "Quarterly", "Starts 17 Oct 2026" and "Ends 16 Jan 2027"
- AND the details say "Plan total ₹4,500 − ₹500 discount + ₹500 joining fee = ₹4,500" and "Paid on other receipts ₹1,000"

#### Scenario: paid in full
- WHEN nothing is due on the plan
- THEN the payment card says "Paid in full"
- AND when the paper is opened on a later day it says "Paid in full as on {day}"

#### Scenario: two desks took too much
- WHEN a plan of ₹1,500 has two receipts of ₹1,000, both taken while the internet was off
- THEN the payment card says "₹500 was paid above the plan total" and "Please ask the front desk about it.", never "Paid in full"
- AND the details say "Paid on other receipts ₹1,000"

#### Scenario: the last of several payments
- WHEN a plan of ₹1,500 was paid with ₹1,000 on one receipt and ₹500 on this one
- THEN the payment card says "Paid in full" and the details say "Plan total ₹1,500" and "Paid on other receipts ₹1,000"

#### Scenario: a due with no pay-by day
- WHEN money is due and the sale has no pay-by day
- THEN the payment card says the amount due "at the front desk"

#### Scenario: a receipt opened on a later day
- WHEN the paper is opened on 5 Nov 2026 for a payment of 17 Oct 2026 and money is still due
- THEN the payment card also says "This is the amount still due on 5 Nov 2026."

#### Scenario: a PT pack
- WHEN the payment is for a PT pack
- THEN the second card says "Personal training", the pack's name, the sessions, the trainer when named, and its dates

#### Scenario: a cancelled receipt
- WHEN the receipt was cancelled
- THEN the paper starts with "Cancelled: this receipt does not count" and the reason, the card says "Payment cancelled" and the amount is
  struck through
- AND it never says "Payment received", "Paid in full", what is due or "Valid without a signature"
- AND a cancelled tax invoice says "GST on this cancelled invoice", never that the amount received includes GST

#### Scenario: a cancelled plan
- WHEN the plan was cancelled with money unpaid
- THEN nothing is asked for: no due amount in the payment card, "This plan was cancelled." in the membership card, and "Not paid (plan
  cancelled)" with the amount in the details

#### Scenario: a payment with no plan
- WHEN the payment has no plan
- THEN the paper shows the payment card alone and the details, with nothing about a plan or a due

#### Scenario: an imported plan
- WHEN the plan has no name of its own
- THEN the card says "Membership" and its dates, and no name is made up

#### Scenario: an imported payment
- WHEN the plan came from an Excel import where another row of the same plan name had a higher price
- THEN no discount is shown, on the paper, in the WhatsApp receipt or on the member's page
- AND the payment card says the date alone, never "by another method"

#### Scenario: an address on several lines
- WHEN the gym typed its address on several lines
- THEN the end of the paper shows it with commas between the lines

#### Scenario: the owner's own price
- WHEN the sale used the owner's own price
- THEN the sum starts with that price and nothing on the paper says "Plan price"

#### Scenario: free days added after the sale
- WHEN 3 free days were given after the sale
- THEN "Ends" is the day as sold, "Now ends {day}" names the end with the free days, and "Extended free by 3 days (gift) to {day}" is on its own line

#### Scenario: the discount reason
- WHEN the sale has a discount reason
- THEN the reason is not on the paper

#### Scenario: the logo
- WHEN the gym has a logo in Branding
- THEN the logo is beside the gym's name on the screen and on paper
- AND with no logo, or one that does not load, the name stands alone with no empty box
- AND "Print" tapped before the logo has loaded waits for it, at most 1.5 seconds

#### Scenario: a very long gym, member and plan name on a small phone
- WHEN the names are very long on a 360 px wide phone
- THEN the page does not scroll sideways, the values wrap and no label breaks into two lines

#### Scenario: the payment's note
- WHEN the payment has a note
- THEN the details say "Note" and the note

#### Scenario: black and white print
- WHEN the paper is printed in black and white
- THEN the cancelled banner, the two cards and the details read the same, because words and lines carry the meaning

### Requirement: The payment number says something true, or it is not there (F470)
The desk SHALL be asked for a payment number only when the way of paying has one, it SHALL stay optional, and the paper SHALL name it
for the reader.

#### Scenario: the way of paying is changed after a number is typed
- WHEN the desk types a card's last 4 digits and then picks UPI, in "Collect payment" or in a sale
- THEN the box is empty again, so card digits are never saved as a UPI number

#### Scenario: a renewal paid by UPI in the app
- WHEN the desk saved a renewal the member paid by UPI in the app, so its reference is only the word "UPI"
- THEN the paper says "by UPI" and has no "Payment reference"
- AND a real number such as "UPI 4411 2093" still shows as "Payment reference"

#### Scenario: a card payment with the last 4 digits
- WHEN a card payment has the reference "4411"
- THEN the paper says "Card ending 4411"
- AND any other card reference, and 4 digits on a UPI or bank payment, still show as "Payment reference"

#### Scenario: Collect payment in cash
- WHEN the desk picks "Cash" in "Collect payment"
- THEN there is no payment number box, and no number is saved, also when one was typed before
- AND for UPI, card, bank or other the box shows with the same label as when a plan is sold

#### Scenario: still works: Collect payment saves the money
- WHEN the desk collects a due from "Dues" or from the member's page
- THEN the payment is saved with its amount, way of paying and number, and the due goes down

### Requirement: Everything around the paper stays (F470)
The Receipt screen SHALL keep its buttons, its staff-only box and every way in and out of it.

#### Scenario: the pages after the deploy
- WHEN an owner opens a receipt on the live panel after the deploy
- THEN the paper is the new one

#### Scenario: still works: a receipt opened from Money, the member's page or the "Saved" step
- WHEN the desk taps a receipt number or "Open receipt"
- THEN the same receipt opens, with the number, the member and the amount of that payment

#### Scenario: still works: the WhatsApp receipt
- WHEN the desk taps "Send on WhatsApp"
- THEN the message is the one of F455, with the same plan, dates, balance and pay-by day as the paper

#### Scenario: still works: the staff box and "Went to" never print
- WHEN the payment has a discount reason, a plan note or a UPI ID it went to
- THEN they show only under "Only your staff see this part"

#### Scenario: still works: Print gives one page
- WHEN the desk prints any receipt on A4
- THEN it is one page with nothing of the panel around it

#### Scenario: still works: a tax invoice
- WHEN the gym had a GSTIN at the sale
- THEN the paper says "Tax invoice {number}", "Total received" with the amount, the GSTIN, the place of supply, "Reverse charge: No", "GST included in the {amount}
  received · SAC 999723", the taxable value, CGST, SGST, the tax note and room to sign over "Authorised signatory"
- AND a gym with no GSTIN sees none of these

#### Scenario: still works: the logo in the header and in Branding
- WHEN the owner opens any page or saves a logo in Branding
- THEN the header's logo shows as today

#### Scenario: still works: the other two printed papers
- WHEN the owner prints the business report (the MettleUp receipt is switched off in the panel, so nobody can open it)
- THEN it looks as today, and no old print style changed

#### Scenario: still works: the help pages
- WHEN an owner opens the help article "See payments, dues and receipts (Money)"
- THEN it opens as today and says what the receipt shows
