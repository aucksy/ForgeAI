# Review of receipt-link-on-whatsapp (F484)

Reviewer: goldfish-critic (fresh, read only), 23 Dec 2026, on 71f6a5c0d. It ran nothing. Result: 17 findings. Its answer: safe to build after these fixes.

| # | Finding | Answer |
|---|---|---|
| 1 serious | A working link could go to the member's old, wrong number | Fixed. The server gets the number and answers PHONE_CHANGED; the screens use the live number (D2, D11) |
| 2 must | The limit on wrong links would lock out good links | Fixed. No limit; good links always open (D7) |
| 3 serious | A printed page could show the secret address | Fixed. The secret leaves the address while it prints, and the margin is 0 (D8) |
| 4 must | The UPI payment named a receipt that is already paid | Fixed. "Balance of ...", and a line "If you have already paid, do not pay again" (D8, D9) |
| 5 must | "Removed" does not exist in the panel; an archived member's link was not decided | Fixed. Archived: the link keeps working. The desk cannot stop one link: under Known limits and told to the owner |
| 6 should | The threat table forgot WhatsApp's web address and the desk's history | Fixed in the table |
| 7 must | An old test goes red | Fixed. Named in 3.1 with its new text |
| 8 must | The made-up server gives a wrong answer for a new call | Fixed. Switch in support.mjs, off as standard (5.1) |
| 9 must | Styles were left to the builder | Fixed (D8 Styles) |
| 10 should | The way back would show the admin sign-in page | Fixed (D13) |
| 11 should | The same number in another form ended the link | Fixed (D2, D3) |
| 12 should | A deleted plan row was not covered | Fixed (D3) |
| 13 should | The link through WhatsApp on Windows and Mac is not proven | Stays open until the first real send (6.3); under Known limits. Nobody sends a test message without the owner |
| 14 small | Printing can be missing in some browsers | Fixed. No button there (D8) |
| 15 should | Two security policies could go out | Fixed, with a test (D7, 2.1) |
| 16 small | An old offline helper can keep the page | Under Known limits |
| 17 should | The owner was not asked about the lines that leave the message | Fixed. One question in the owner summary, and one line on the yes list |

## Second review: privacy and promises (goldfish-promises), 23 Dec 2026

It read files only and ran nothing. 12 findings, 6 of them block. The security core is sound.

| # | Finding | Answer |
|---|---|---|
| 1 block | A link of an erased member can still open; a null number can let it open | Fixed. Null, empty or missing number = ENDED, `is distinct from` (D3), three checks (1.1), the erase step (4.5), a scenario |
| 2 block | Help and notice can go live before the link exists | Fixed. 0177 live first (6.1 before 5.4), a stop line in 6.2, the way back in D13 |
| 3 block | The new notice date breaks two app tests, and members are asked to tick again | Fixed. 4.3 raises the version with its tests; one date together with F378, so members tick one time |
| 4 block | Wrong section number, and another Hindi word for section | Fixed. 4E, and the word that the notice uses |
| 5 block | No named yes for the lines that leave the message | A Gate line waits for his words; until then only lab/ |
| 6 block | The help article is too long and misses the safety line | Fixed. A new short article 'send-a-receipt' |
| 7 | The print test can pass with a printed secret | Fixed. A red control first, decoded text (5.2), one real print (6.3) |
| 8 | The notice does not say how to stop a link; desk messages also go from computers | Fixed in both languages |
| 9 | A shared computer keeps the link in its history | One line on computers, with a check |
| 10 | Under 18 was missing | Fixed. The data-flow row says "keep"; a threat row |
| 11 | A desk person who left can open sent links | Known limit; the owner summary says it |
| 12 | The desk line promised a link that never comes; the made-up server was too kind | Fixed. State none with no line; the server compares the number |
