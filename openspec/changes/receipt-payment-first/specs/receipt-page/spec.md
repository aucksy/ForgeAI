# receipt-page

## ADDED Requirements

### Requirement: One receipt per payment, from the panel's own records (today)
The Receipt screen SHALL show one payment as a white paper that prints as it looks, for owners and desk staff.

#### Scenario: a receipt that is not here
- WHEN the payment is not in the gym's records
- THEN the screen says "Receipt not found" and offers "Back to Money", as today

#### Scenario: saved while the internet dropped
- WHEN the payment waits for the internet
- THEN the line "Not confirmed yet" shows above the paper and "Print" is off, as today

### Requirement: The paper shows the payment first (F470)
The paper SHALL show, in this order: the gym with its logo, the receipt number and date, the amount paid, what is still due, the
plan and its dates, how the total is made, and the small facts. NOT APPROVED: the owner rejected
this order and look (22 Dec 2026, after 10:40 IST, main release chat): "Dude, no one showed me the reciept design. Who picked the design A? And honestly, do not like either of the design. It's still a fucking long list of items to read. It has to be more intuitive, clear separation between the payment and the membership, and important bit easier to read first and then the details." The cases below stay; the order and words wait for his yes.

#### Scenario: a part payment with a discount and a joining fee
- WHEN Sita paid ₹2,000 by UPI on 17 Oct 2026 on a Quarterly plan of ₹4,500, discount ₹500, joining fee ₹500, with ₹1,000 paid
  on another receipt and a pay-by day of 31 Oct 2026, and the paper is opened the same day
- THEN the big amount is ₹2,000, under it "Received from Sita Devi" and "Paid on 17 Oct 2026 by UPI. Received by Sunita Verma."
- AND the box says "₹1,500 is still due on this plan" and "Pay the rest by Sat, 31 Oct 2026."
- AND the sum reads Plan price ₹4,500, Discount − ₹500, Joining fee (one time) + ₹500, Plan total ₹4,500, Paid on this receipt
  ₹2,000, Paid on other receipts ₹1,000, Still due on 17 Oct 2026 ₹1,500

#### Scenario: paid in full
- WHEN nothing is due on the plan
- THEN the box says "Paid in full. Nothing is due on this plan." with clear space above it
- AND the sum ends in "Still due on {day}" ₹0
- AND when the paper is opened on a later day the box says "Paid in full as on {day}. Nothing is due on this plan."

#### Scenario: two desks took too much
- WHEN a plan of ₹1,500 has two receipts of ₹1,000, both taken while the internet was off
- THEN the box says "₹500 was paid above the plan total" and "Please ask the front desk about it.", never "Paid in full"
- AND the sum ends in "Paid above the plan total" ₹500

#### Scenario: a due with no pay-by day
- WHEN money is due and the sale has no pay-by day
- THEN the box says "Please pay it at the front desk."

#### Scenario: a receipt opened on a later day
- WHEN the paper is opened on 5 Nov 2026 for a payment of 17 Oct 2026 and money is still due
- THEN the box also says "This is the amount still due on 5 Nov 2026."

#### Scenario: a PT pack
- WHEN the payment is for a PT pack
- THEN the paper says "PT pack details", "PT pack name", the sessions, the trainer when named, "PT pack total" and, when paid,
  "Nothing is due on this PT pack."

#### Scenario: a cancelled receipt
- WHEN the receipt was cancelled
- THEN the paper starts with "Cancelled: this receipt does not count" and the reason, the amount is struck through, there is no
  due box and no "Paid on this receipt" row
- AND the lines say "Was received from {name}" and "It was entered as paid on {date} by {method}."
- AND it never says "Valid without a signature" and never "For {gym}"
- AND a cancelled tax invoice says "GST on this cancelled invoice", never that the amount received includes GST

#### Scenario: a cancelled plan
- WHEN the plan was cancelled with money unpaid
- THEN there is no due box, "Plan details" says "This plan was cancelled." and the sum ends in "Not paid (plan cancelled)"

#### Scenario: a payment with no plan
- WHEN the payment has no plan
- THEN the paper shows the payment, one row "Payment received" with the amount, and the small facts, with no due box and no plan

#### Scenario: an imported plan
- WHEN the plan has no name of its own
- THEN "Plan name" says "Membership"

#### Scenario: the owner's own price
- WHEN the sale used the owner's own price
- THEN the sum says "Price before discount" or "Price", never "Plan price"

#### Scenario: free days added after the sale
- WHEN 3 free days were given after the sale
- THEN "Ends on" is the day as sold and "Extended free by 3 days (gift) to {day}" is on its own line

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
- THEN the paper says "Note: {note}" in the small lines

#### Scenario: black and white print
- WHEN the paper is printed in black and white
- THEN the cancelled banner, the due box and the sum read the same, because words and lines carry the meaning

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
- THEN the paper says "Tax invoice", "Total received" over the amount, the GSTIN, the place of supply, "Reverse charge: No", "GST included in the {amount}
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
- THEN it opens as today and says what the receipt shows first
