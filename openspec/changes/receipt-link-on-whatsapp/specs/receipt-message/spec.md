# receipt-message

## ADDED Requirements

### Requirement: The WhatsApp receipt carries one private link (F484)
When the gym server gives a link, "Send on WhatsApp" and "Send receipt on WhatsApp" SHALL open WhatsApp with the short message of design D10. Nothing is sent until the desk presses Send in WhatsApp.

#### Scenario: a part payment at a gym with a UPI ID (his reported case)
- WHEN the desk taps "Send on WhatsApp" on Sita's receipt of ₹1,000 for Monthly (₹1,700), 19 Dec 2026
- THEN WhatsApp opens on Sita's chat with exactly:
  "Hi Sita, we received your ₹1,000 on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042."
  "Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027."
  "₹700 is still due on this plan. You can pay it by UPI when you open the receipt."
  "Open your full receipt here: https://app.mettleup.fit/r#{48 characters}"
  "Anyone with this link can see your receipt, so keep it private. It works until 18 Mar 2027."
  "Thank you!" and the gym's sign line
- AND the message has no upi:// address and one link only

#### Scenario: the same from every device
- WHEN the desk uses WhatsApp Web, the Windows app, the Mac app, Android or an iPhone
- THEN the button opens the same message with the same link, in one tap and with no pop-up warning

#### Scenario: paid in full
- WHEN nothing is due
- THEN the message has no line about money that is due

#### Scenario: no UPI ID
- WHEN ₹700 is due on the plan, ₹800 on other plans, and the gym has no UPI ID
- THEN the message says "₹700 is still due on this plan." and "Other dues: ₹800. You can pay this at the front desk."

#### Scenario: older dues
- WHEN Sita also owes ₹800 on an older plan and the gym has a UPI ID
- THEN the message adds "Other dues: ₹800. You can pay this at the front desk, or by UPI to iron@okhdfc."

#### Scenario: free days, a PT pack, an imported plan, a cancelled plan, no plan
- WHEN the plan has free days until 25 Jan 2027, is a PT pack, has no name of its own, or is cancelled, or the payment has no plan
- THEN the plan line ends with " It now ends on 25 Jan 2027.", starts with "Your PT pack:", has only the dates, is "This plan was cancelled.", or is not there

#### Scenario: the desk knows what it sends
- WHEN the link is ready
- THEN under the button the desk reads "This sends Sita a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until 18 Mar 2027."

### Requirement: The button never waits for the link longer than 4 seconds
When there is no link, the button SHALL send the plain message of F455, word for word.

#### Scenario: the link is being made
- WHEN the Receipt screen opens and the server has not answered yet
- THEN the button is grey and says "Making the receipt link…", for at most 4 seconds

#### Scenario: the server is slow or fails
- WHEN no link comes in 4 seconds
- THEN the button sends the plain message, the desk reads "The receipt link is not ready yet. Wait a few seconds for it, or tap the button now to send the receipt as plain text.", and the link is used as soon as it comes

#### Scenario: a payment that still waits to be sent
- WHEN the payment, the member or the plan was saved with no internet and has not reached the server
- THEN the button sends the plain message, and the short one within 5 seconds after the record is sent

#### Scenario: no internet
- WHEN the desk has no internet
- THEN the Receipt screen has no send button, says "There is no internet. “Send on WhatsApp” comes back when you are connected.", keeps "Print" in its quiet look, and the "Saved" step sends the plain message with no new line, as before

#### Scenario: the database step is not live, a gym kept in this browser, the demo
- WHEN the server has no owner_receipt_link, or the gym has no server
- THEN the button and the message are exactly those before this change, with no new line and no error

#### Scenario: another desk cancelled the receipt
- WHEN the server answers CANCELLED
- THEN there is no send button and no "Print", the desk reads "This receipt was just cancelled at another desk. Do not give it to the member.", and the panel reads the records again at once: then the red receipt shows, with "Print"

#### Scenario: opening the same receipt twice
- WHEN the desk leaves the receipt and opens it again in the same tab
- THEN the same link is used and no second one is made

#### Scenario: still works: the plain receipt message
- WHEN there is no link
- THEN the message equals the one of F455 in every case: part paid, paid in full, paid too much, older dues, PT pack, imported plan, cancelled plan

#### Scenario: still works: the gym's other WhatsApp messages (fee and renewal messages, welcome message, birthday message)
- WHEN the desk sends any of them
- THEN each has the words it had before

#### Scenario: still works: the Saved step and the short note on the member's page
- WHEN a member is added by hand, or an online or a desk request is approved
- THEN the "Saved" step and the note show the same lines and buttons, and "Send receipt on WhatsApp" sends the short message with the link

#### Scenario: still works: Print, the staff box and the no internet view of the Receipt screen
- WHEN the desk opens a receipt, prints it, or loses the internet
- THEN the staff box, "Print" and the "Not confirmed yet" line behave as before, and the new line never prints

#### Scenario: still works: the panel in Hinglish shows the desk's new lines
- WHEN the panel is in Hinglish
- THEN the 7 new desk lines are in Hinglish
