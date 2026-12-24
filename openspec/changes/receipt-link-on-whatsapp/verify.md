# Verify: the real receipt on WhatsApp by one private link (F484, card R-1181)

- Date and time: 24 Dec 2026, 18:35 to 18:42 IST
- Commit: cf1f6dc8d (main). Run: 51588253610. The receipt link's own code, tests, database file and plan are the ones of that commit.
- Proved by: a fresh helper, not the builder. I ran no test. I read the code, the tests, the six job logs and all 46 pictures, 1 PDF and 14 message texts.
- **Database file 0177 is not live, so the live rows are open until it is.**
- PASS = a green test or a picture shows what THEN says. OPEN = a part of THEN has no proof yet; the part is named. FAIL = the proof shows something else.

Where the tests are:
- DB = supabase/tests/0177_receipt_links.sql, "RESULT PASS (77 checks)" in database.txt. The name after DB is the label of the check.
- W = deploy/panel/receiptLink.test.mjs, tests ok 558 to 567 in panel.txt.
- U = apps/dashboard/test/crm/f484ReceiptLink.test.ts, 59 tests green in panel.txt.
- B = apps/dashboard/test/crm/receiptBundle.test.ts, 7 tests green in panel.txt.
- DESK = e2e/f484-receipt-link.spec.mjs. PAGE = e2e/f484-receipt-page.spec.mjs. Both green on phone and computer in journeys1of3.txt.
- Pictures: f484-... in the folder f484final. "phone/computer" = both sizes read.

## 1. receipt-link

| Scenario | Proof | What I saw | Result |
| --- | --- | --- | --- |
| still works: join links, check-in links, friend links and the old website address | panel.txt ok 57, 58, 256 to 259, 266, 269, 326; W "the Worker: the page and the call at their addresses on app.mettleup.fit; the neighbours stay as they are" | /j, /c, /f, /m and the old addresses go where they went. /receipts and /r/abc do not get the new page | PASS |
| a link is made | DB 1made, 1keys, 1endsOn, 1columns, 1hashes | 48 characters, last day = today + 89. Only hashes, gym, payment and time are kept. 19 Dec + 89 days = 18 Mar 2027 | PASS |
| another gym's receipt | DB 2othergym, 2norow | NOT_SAVED, no new row | PASS |
| a person who left | DB 2key-t177-desk-ended, 2norow | BAD_KEY, no new row | PASS |
| a receipt that cannot have a link | DB 2unknown, 2deleted, 2cancelled, 2nomember, 2nophone, 2norow | NOT_SAVED, CANCELLED, NO_MEMBER, no new row | PASS |
| more than 1000 links in one day | DB 10last, 10many, 10nextday; DESK "a server fault sends plain text and asks again; no function or too many links is exactly as before" | Number 1000 is made, 1001 is TOO_MANY. The desk sends the plain text | PASS |
| a member opens the link (his reported case) | f484-page-phone-1-part-paid.png; PAGE "every receipt: the text of the paper equals the panel's paper" | Two cards: ₹2,000, 17 Oct 2026 by UPI, ₹3,000 paid of ₹4,500, ₹1,500 due, Quarterly, 17 Oct 2026 to 16 Jan 2027. Same words as the panel. OPEN: sent from WhatsApp Web on Windows, a tap on a real phone, and "within 3 seconds" | OPEN |
| a computer | f484-page-computer-1-part-paid.png; PAGE "computer: the secret leaves the address while the page prints, and comes back" (it reloads); DB 1opens, 1second | Same receipt, also after a reload and a second opening | PASS |
| every kind of receipt | PAGE "every receipt: the text of the paper equals the panel's paper" (12 receipts); U "(b): the page shows the same paper as the panel" (15 kinds); f484-page-phone/computer-2 to 8 | Equal for each kind. Sums are right: 4,500 - 500 + 500 = 4,500; 13,000 - 2,000 + 1,000 = 12,000; 1,904.76 + 47.62 + 47.62 = 2,000.00 | PASS |
| an old receipt | DB 1endsOn (the last day counts from the day the link is made, not the payment day); U (b) compares each kind on a later day, 1 Feb 2027 | The link runs 90 days from sending. What is due is counted on the day of opening | PASS |
| a payment added later | PAGE "back in front, the page asks again: a payment the desk added shows, and no internet keeps the receipt"; test/crm/f470Receipt.test.ts "paid in full, and a later copy says its day and the total" | Same link: "Paid in full", no pay part, no UPI ID. On a later day the title is "Paid in full as on 5 Nov 2026" | PASS |
| a cancelled receipt | f484-page-phone/computer-6-cancelled-receipt.png; DB 6void; U "a cancelled receipt: the same, but the desk's reason is not there" | "Cancelled: this receipt does not count", no pay part, no reason on the page or in the answer | PASS |
| print or save as PDF | f484-page-part-paid-a4.pdf; PAGE "the PDF is one page with only the paper, and holds no part of the secret" | One page, only the paper | PASS |
| the printed page holds no secret | Same PAGE test; PAGE "the secret leaves the address while the page prints, and comes back" (phone, computer) | Button and Ctrl + P: no secret, and a reload opens the same receipt. OPEN: the browser's own print menu. The log says the address "is taken BEFORE the page can hide it, so only the empty margin protects it". The test checks that the margin is 0, not a real print | OPEN |
| nothing extra in the answer | DB 4top, 4gymkeys, 4memberkeys, 4paykeys, 4plankeys, 4private, 7paykeys | Exact list of fields. No staff words, no id, no other person. A new field turns the test red | PASS |
| nothing private in the address, the logs or the preview | W "the logs hold result codes only: ..."; W "the Worker: ..." (secret only in the body); B "the same words for every receipt in WhatsApp's preview, ..." | Title and line are the exact words. The log has only codes. OPEN: the preview that the real WhatsApp draws | OPEN |
| search engines and copies | W "the page: /r, /r/, /receipt and /receipt.html give /receipt with the headers of the plan, never a 304"; W "the policy: ..."; W "a good link: 200 ..." | noindex, no-store, no-referrer, X-Frame-Options DENY, frame-ancestors none, on page and answer | PASS |
| day 90 and day 91 | DB 9day90, 9day91; f484-page-phone-9-link-ended.png | Day 90 opens, day 91 is ENDED, India time. The words are right | PASS |
| the receipt or the member is deleted | DB 8payment, 8member; PAGE "a link that ended, and a link with a part missing" | ENDED, and the page says "This receipt link does not work" | PASS |
| a member asked to be erased | DB 8null, 8empty, 8missing, 8nodigit | ENDED each time, on a link made the same day | PASS |
| an archived member | DB 8archived | Still opens | PASS |
| the same number written in another way | DB 8sameform, 2form (3 ways) | "+91 90001-17701" still opens the link | PASS |
| the number was corrected on this page or by another desk | DESK "another desk cancelled the receipt, or corrected the number: nothing goes to the wrong place"; DESK "the Saved step, then the number corrected on the member's page before the tap"; f484-phone/computer-6-receipt-number-changed.png; DB 2phone | No link for the old number, no button, then the button goes to the new number | PASS |
| sent to a wrong number | DB 8changed, 8newnumber | Old link ENDED, new link opens | PASS |
| sent again | DB 1second | Both links open | PASS |
| a wrong link | DB 3wrong (7 cases); W "an ended link and text that is not a link get the same 404 ENDED; ..." | The same answer, letter for letter | PASS |
| many wrong links from one network | W "no limit on wrong links: after 1000 of them a good link from the same address still opens; no D1 row is written" | The good link opens after 1000 wrong ones | PASS |
| no internet | f484-page-phone/computer-12-could-not-load.png; PAGE "opening, no answer in 10 seconds, then "Try again" asks again" | No answer in 10 seconds: right words, and "Try again" asks again. OPEN: the first opening with the internet really off; no test cuts it | OPEN |
| part of the link is missing | f484-page-phone/computer-10-link-cut.png; PAGE "a link that ended, and a link with a part missing" | 30 characters and nothing after "#": right words, no question to the server | PASS |
| the page is live before the database step | W "before migration 0177: 503 NOT_READY; ..."; PAGE "opening, no answer in 10 seconds, ..." (NOT_READY step); f484-phone/computer-4-receipt-as-before.png | "We could not load your receipt". The desk sends the plain text | PASS |
| paying on a phone | f484-page-phone-1-part-paid.png; PAGE "phone: paying what is due, copying the UPI ID, ..."; U "which device pays by a tap" | "Pay ₹1,500 with UPI", exact address (UPI ID, 1500.00, "Balance of 2026-27-0042"), ID and "Copy UPI ID" under it. OPEN: a UPI app that really opens, on Android and on an iPhone | OPEN |
| paying on a computer | f484-page-computer-1-part-paid.png; PAGE "computer: paying what is due, ..." | The QR squares equal the same payment address. UPI ID to copy, no pay button | PASS |
| paid already, not added yet | f484-page-phone/computer-1-part-paid.png; PAGE "paying what is due, ..." | "₹1,500 is still due" and the exact "Do not pay again" words, same amount | PASS |
| nothing to pay | DB 6paid, 6planCancelled, 6void, 6noplan; U "nothing to pay: paid, paid too much, a cancelled plan or receipt, no plan, no UPI ID or one that cannot be used"; pictures 2, 3, 4, 6, 7 | No pay part, no UPI ID | PASS |
| after paying | U "a phone gets the button, a computer the QR code; ..."; B "it keeps nothing in the browser, calls only our own Worker, ..." | The desk saves the payment, no "I have paid" button. The page's only call is the one that reads the receipt, so the panel is told nothing | PASS |
| still works: the desk's paper and a GST invoice look the same | f470-receipt.spec.mjs and gst.spec.mjs green; code change c92b0929e; f484-page-phone-7-cancelled-plan.png | Logo and one page: yes. But the paper of a CANCELLED PLAN changed: "This plan was cancelled." is now red and above the dates, and the dates are grey. One line of the old test was changed for it. No before and after picture was compared for the other kinds | FAIL |
| still works: the logo in the panel's header and in Branding | e2e R495-a and R495-b green; headerLogo.test.ts (6) | A new logo shows at once, a removed one goes at once | PASS |
| still works: the QR in Collect payment and Sell, and fee pay links | pay.test.ts (23), launchFixes.test.ts (15), uatMoney.test.ts (41); r978-uat, pay-uat, desk-money-parts green | Same QR, amount and note. The new note is a new function, the old one is unchanged | PASS |
| still works: the installed panel and its offline start | webPush.test.ts "/r, /receipt and /api/receipt are never answered or kept by it"; e2e J34, J34b, J34c | The offline copy never touches the receipt page. The panel starts with no internet | PASS |
| still works: the panel's own build, its self-hosted fonts and its security policy | e2e J29 security policy; selfHostFonts.test.ts (15); B "the same paper as the panel, and none of the panel", "the build makes both pages" | Nothing is blocked. The page does not load the panel's server client | PASS |
| still works: the nightly clean-up and the list of open functions | DB 12rule, 12nightly; 0136_keep_rules.sql (168 checks); security.sql (10 checks) | 91 days old is deleted, 89 stays. The open list gained only the two new names | PASS |
| still works: the public privacy page and the data-flow list | legalPages.test.ts (9), dataFlows.test.ts (21) green; text of both notices read | The data-flow list has the row. OPEN: the privacy page, English and Hindi, says nothing yet about the private link or the 90 days (task 4.3) | OPEN |
| still works: the help pages and What's new | helpArticles.test.mjs ok 233 "no help that is live names the private link of a receipt before it works"; whatsNew.test.ts (32) | Both texts are written and held back on purpose. OPEN: readers do not see them until the panel deploy after 0177 | OPEN |

## 2. receipt-message

| Scenario | Proof | What I saw | Result |
| --- | --- | --- | --- |
| a part payment at a gym with a UPI ID (his reported case) | U "a part payment at a gym with a UPI ID (his reported case)"; f484-phone/computer-message-part-paid.txt | The whole text is equal, line by line. One link, no upi:// address. It goes to the member's number | PASS |
| the same from every device | U "the same from every device: the WhatsApp address keeps the whole text, ..."; DESK (phone, computer) | One normal link, the same text at both sizes. OPEN: real WhatsApp Web, Windows app, Mac app, Android and iPhone | OPEN |
| paid in full | U "paid in full: no line about money that is due; ..."; f484-phone-message-paid-in-full.txt | No line about money due | PASS |
| no UPI ID | U "no UPI ID, or one that cannot be used: no word about UPI" | Both lines, word for word | PASS |
| older dues | U "older dues: this plan and the rest apart, also when this plan is paid" | "Other dues: ₹800. ... or by UPI to iron@okhdfc." | PASS |
| free days, a PT pack, an imported plan, a cancelled plan, no plan | U "free days, a PT pack, an imported plan, a cancelled plan, no plan" | Each plan line as written | PASS |
| the desk knows what it sends | f484-phone/computer-1-receipt-ready.png; DESK "the Receipt screen sends the short message, ..." | The exact line, "until 14 Jan 2027" (17 Oct + 89 days, right) | PASS |
| the link is being made | f484-phone/computer-2-receipt-making-the-link.png; U "no answer: plain text after 4 seconds, not before" | Grey button with the right words, 4 seconds at most | PASS |
| the server is slow or fails | f484-phone/computer-3-receipt-link-not-ready.png; DESK "a slow server: the grey button, then the plain message, then the link by itself" | Plain message, right line, then the link by itself | PASS |
| a payment that still waits to be sent | DESK "no internet: no button on the receipt, plain text on the Saved step, and the link once it is sent"; f484-phone-message-sent-after-no-internet.txt | Plain text first, short message after the record is sent. OPEN: "within 5 seconds"; the test allows up to 25 | OPEN |
| no internet | f484-phone/computer-10-saved-step-no-internet.png, 11-receipt-no-internet.png; same DESK test | No send button, the right line, quiet "Print". "Saved" sends the plain text with no new line | PASS |
| the database step is not live, a gym kept in this browser, the demo | DESK "a server fault ... exactly as before"; f484-phone/computer-4-receipt-as-before.png; e2e F455 part payment (a gym kept in this browser); U "none: no online gym, ..." | Not live and browser gym: same button, same words. OPEN: the demo itself, no test or picture opens a receipt there | OPEN |
| another desk cancelled the receipt | f484-phone/computer-5-receipt-cancelled-by-another-desk.png; DESK "another desk cancelled the receipt, ..."; U "a changed number: the store is refreshed once ..." | No send button, no "Print", the right line in red, records read again at once. OPEN: this screen then turning into the red receipt with "Print" | OPEN |
| opening the same receipt twice | DESK "the Receipt screen sends the short message, one link for one receipt, ..."; U "opening the same receipt twice makes one link, ..." | Same link, one question to the server | PASS |
| still works: the plain receipt message | f455ReceiptPlan.test.ts (17, file not changed); e2e F455 (2); f484-phone-message-plain.txt | Same words in every case | PASS |
| still works: the gym's other WhatsApp messages (fee and renewal messages, welcome message, birthday message) | whatsapp.test.ts (15), launchFixes.test.ts (15), uatMoney.test.ts (41), files not changed | Green | PASS |
| still works: the Saved step and the short note on the member's page | f484-phone/computer-7, 8, 9; messages saved-step and approved-request; r978OneForm (37), r978Parity (25), e2e r978-uat | By hand and online request: same lines and buttons, short message with the link. OPEN: a DESK request approved, with the link on | OPEN |
| still works: Print, the staff box and the no internet view of the Receipt screen | e2e f470-receipt (6), receipt J12a, offline3 J34d; DESK (print part) | Staff box off the paper, "Not confirmed yet" as before, the new line never prints | PASS |
| still works: the panel in Hinglish shows the desk's new lines | U "each one has its Hinglish, with the same values in it" | 7 lines have Hinglish. The spec says 6: one was added for a member with no name | PASS |

## 3. "Still works" neighbours of the impact map

| Neighbour | Proof | What I saw | Result |
| --- | --- | --- | --- |
| Plain receipt, fee, renewal, welcome and birthday messages | f455ReceiptPlan, whatsapp, launchFixes, uatMoney | Green, test files not changed | PASS |
| Saved step and short note | r978OneForm, r978Parity; e2e r978-uat, journey-uat, joinpay-uat | Green. OPEN: desk request with the link on (section 2) | OPEN |
| Print, staff box, no internet view | e2e f470-receipt, receipt, offline | Green | PASS |
| The desk's paper and a GST invoice | e2e f470-receipt, gst; receiptContrast (5), receiptDoc (28) | Green, but the paper of a cancelled plan changed (section 1) | FAIL |
| Header logo and Branding | e2e r495-uat; headerLogo | Green | PASS |
| Collect payment QR, Sell QR, fee pay links | pay.test, launchFixes | Green | PASS |
| Join, check-in and friend links, old website address | linkPages, friend and hosts tests in panel.txt (705 of 705 green) | Green | PASS |
| Installed panel and offline start | webPush (45); e2e offline, offline3 | Green | PASS |
| The panel's build, fonts and security policy | build; e2e csp; selfHostFonts | Green | PASS |
| Nightly clean-up and list of open functions | 0136_keep_rules, security.sql | Green | PASS |
| The panel in Hinglish | f484ReceiptLink (d) | Green | PASS |
| Help pages and What's new | helpArticles, whatsNew | Green. OPEN: the new texts are held back until the deploy | OPEN |
| Privacy page and data-flow list | legalPages, dataFlows | Green. OPEN: the notice has no words about the link yet | OPEN |

## 4. Open: only on the live panel (needs 0177 live)

1. The test file 0177 run on the live database ends in "RESULT PASS".
2. The headers of the live /r page, and of a wrong question to /api/receipt.
3. One receipt sent from WhatsApp Web on Windows to the owner's own test number: the whole link can be tapped, also the part after "#". The same from the Windows app, a Mac, Android and an iPhone.
4. The preview that WhatsApp draws.
5. The page on that real phone in under 3 seconds, and on a computer.
6. A UPI app opens with the right ID, amount and note, on Android and on an iPhone. No payment is made.
7. One real print from the browser's own menu with headers and footers on. Read the paper for the address.
8. The receipt cancelled, and the number changed: open the link again each time.
9. After a payment kept with no internet is sent: the short message within 5 seconds.
10. Help and What's new, read after the deploy.

Can be closed before 0177, with no live step: the privacy words, the first opening with no internet, the demo, a desk request with the link on, the cancelled receipt that turns red on the same screen, and the spec line about the cancelled plan's paper.

## 5. Finds

- **P1 before 0177 goes live (not a fault today):** the privacy notice, English and Hindi, does not name the private link or the 90 days. 0177 turns the link on for every online gym at once. The plan's own order (task 6.1) says that the notice goes live first.
- **P2:** printing from the browser's own menu. In the cloud the address with the secret is taken before the page can hide it. Only the empty margin keeps it off the paper. Prove it with one real print (list 4, number 7).
- **P2:** the paper of a cancelled plan changed in the panel, but the spec still says that the panel's receipt looks as before. If the owner approved this look, correct the spec line. If not, ask.
- **P2:** proposal.md still says "Pictures seen and his words: not yet" and "Removed message lines ... not yet", but the code is on main. Write the owner's words with date and time there.
- **P3:** on the A4 print the paper stands to the left: the empty space on the right is about twice the space on the left (f484-page-part-paid-a4.pdf). Nothing is cut.
- **P3, older than this change:** on a computer at 1280 x 800 the round "Invite & QR poster" button covers the top of "Print" until the desk scrolls (f484-computer-2, 3 and 4). In f484-computer-11 it covers a corner of the paper.
- **P3, not proven:** in f484-computer-8 the small gym logo in the side menu is an empty white box. The other pictures show it. It may be the moment of the picture.
- **P3:** the spec says "6 new desk lines"; there are 7.

Not faults: the header bar and the menu bar that stand in the middle of the long phone pictures come from taking a full-page picture. No text is cut off or wrong on the member's page. All dates, days, sums, receipt numbers and pay amounts agree with their labels.

## After this proof (24 Dec 2026, 18:45 IST, the builder)

- What goes out before 0177 is live is proven: without 0177 the panel sends the same message as before, and no page, help or news names the link (DESK "a server fault ... exactly as before"; helpArticles.test.mjs ok 233).
- The two FAIL rows: the paper of a cancelled plan changed on purpose. The design check of 24 Dec found that it read like a running plan. The scenario in specs/receipt-link/spec.md now says so. The other papers stay as they were.
- **0177 must not go live before these are done:**
  1. The privacy notice names the private link and the 90 days, in English and Hindi, and is live (task 4.3).
  2. The owner's own words for the shorter WhatsApp message (some lines of the old message are not in it).
  3. Tests for the 5 open parts that need no live database: the first opening with no internet; "within 5 seconds" after the payment is sent; a receipt in the demo; the cancelled receipt that comes back in red with "Print"; a desk request approved with the link on.
  4. One real print from the browser's own print menu, on made-up data: no secret on the paper.
- The rest of the OPEN rows need the live link: list 4 of this file, on our test gym, right after 0177.
