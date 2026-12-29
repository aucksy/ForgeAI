# Design: small-desk-repairs

- **D1 Three answers.** Payments can be on, off, or not read. "Not read" is a server fault (FAILED), or no answer while the gym has its member app on. Then the page has "Try again". An owner with no member app reads the old line.
- **D2 The payment link.** No answer = "No internet. Try again."; payments off = "Online payments are not switched on yet."; all else = "Could not make the payment link. Try again."
- **D3 The card number.** Only the whole number (8 digits, with or without the space) is compared, so a part of a mobile number never brings a wrong person. It is worked out from the member's id, as on the card. Two members can have one number about once in 200 gyms: then both show.
- **D4 HQ.** Opening a page still goes to the sign-in page. A save stays and says "You were signed out" with a button that opens the sign-in page in a new tab. The look of every minute says nothing.
- **D5 The logo.** Only words about the size of the file read as "over 1 MB".
