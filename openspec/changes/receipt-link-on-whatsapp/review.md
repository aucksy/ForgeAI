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

## Third review: the code and its privacy (a fresh reviewer), 24 Dec 2026, 09:58 IST, on c48d00315

It read files only and ran nothing. No way for a stranger to open or guess a receipt, and no secret in a log, a header or the preview.

| # | Finding | Answer |
|---|---|---|
| 1 must | The AI Assistant saves the desk's reason for free days as it is ("dengue fever"), and the link showed it | Fixed in 0177 and in `extensionWords`: only Freeze, Gift and Reward stand on a receipt. Two tests, red before |
| 2 must | The help article would be live before the link works | Fixed: `unreleased` until the panel deploy after 0177 |
| 3 must before 0177 | The privacy notice does not name the link yet | Step 6.1 now says: the notice is live first |
| 4 should | "Still due" on a plan that has not started, which the panel calls "Booked, not started" | Stays: desk-money-true asks for this sentence, and the plan's first day stands above it on the receipt |
| 5 should | No public cloud run on this commit | The private run 51492363835 was green on it (42 tests). A public run comes before landing |
| 6 small | Before 0177 the first receipt after a page load shows a short wait | Accepted: the plain message still goes, and 0177 is run first |
| 7 small | The system map row | Task 4.4 |
| 8 small | `return [];` stands in a comment of the made-up test server | Own change; no test reads it |

## Pictures: fresh-eyes-screens, 24 Dec 2026, 10:11 IST (15 pictures; every sum adds up)

| # | Grade | Finding | Answer |
|---|---|---|---|
| 1 | P2 | A cancelled receipt does not say what to do, and has no Hinglish | One line under it, in both languages |
| 2 | P2 | The made-up long gym name shows a UPI ID of another made-up gym | Test data only. The page takes the ID from the gym's own record |
| 3 | P2 | "Already paid?" confuses a person who paid one minute ago | The line names the amount that is left |
| 4 | P2 | "Invite poster" covers a button on the saved step | Repaired by F596, which lands before this |
| 5 to 8 | P2 | The send button with no internet, the number under it, its name while the link is made, its place on a phone | Stay as in the pictures he said yes to |
| 9 to 11 | P2, P3 | The dates of free days, much text under the receipt, the sum in one line | The same paper as the desk's; one change for both, later |
| 12 | P3 | "Link does not work" could say "expired" | The server gives one answer for each closed link on purpose (threat table) |

## Design check of the finished build, 24 Dec 2026

Skills loaded first: `impeccable` (critique, operate, clarify) and `ui-ux-pro-max` (priorities 1, 2, 5, 6, 8 and its checklist). A fresh reviewer read only the real pictures. Words: the member-words rules.

| No. | Level | Find | Result |
|---|---|---|---|
| 1 | P1 | Another desk cancelled the receipt: the send button went away with no word, and "Print" still printed a paper that looks valid | Repaired: "This receipt was just cancelled at another desk. Do not give it to the member.", no "Print", and the panel reads the records at once, so the red receipt shows |
| 2 | P2 | With no internet the send button went away with no reason, and "Print" became the big orange button | Repaired: "There is no internet. “Send on WhatsApp” comes back when you are connected."; "Print" stays quiet |
| 3 | P2 | A cancelled plan read like a running one | Repaired: "This plan was cancelled." in red right under the name, the dates grey |
| 4 | P2 | A cancelled receipt had no Hinglish and no next step | Was already on the page, in the card under the paper |
| 5 | P3 | The new end date is said three times | Open, backlog (it changes the approved paper) |
| 6 | P3 | "Pay with UPI" is under the first phone screen | Open: a link "Pay now" at the top changes the approved receipt, so Aakash decides |
| 7 | P3 | The Hinglish of "could not load" left out the last step | Repaired |
| 8 | P3 | "Open receipt" and "Send receipt on WhatsApp" stood side by side | Repaired: one on each line |
