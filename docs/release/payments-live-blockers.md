# What must be true before "payments live"

Buying MettleUp Plus is OFF in the app (both switches in `packages/theme/src/memberPlan.ts` are false). Nobody turns a switch on
while a row of this list is open. The main chat and Aakash decide the day.

NOT FOR THE LIVE STEP OF 31 DEC 2026: the database file `0229_plus_buyers.sql` and the server function `plus-check` of this change are
on main only. They are not live, and they go live only on a yes of Aakash that names 0229. The evening of 31 Dec uses commit 3036a9bb2
or cdd399728, never the newest main. Order on their day: 0228 (live), 0231, then 0229, then the function (tried in this order: run 52863745846).

## iPhone (from the proof page of `plus-buying-safe`, 30 Dec 2026, run 52744804248)

| # | What is not proven | What a member would feel | How we close it | State |
|---|---|---|---|---|
| 1 | A finished purchase on a real iPhone: pay, Plus opens, "Restore purchases" finds it, the plan ends, and the code of the account goes to Apple | Somebody pays and Plus does not open | One purchase with a test account of Apple on a real iPhone, from TestFlight | open |
| 2 | Apple's box for "Plus for life" did not open in 60 seconds on the cloud iPhone. The page said "The App Store is not available right now. Try again later." Month and year did open Apple's box. MOST LIKELY REASON (log of the phone read on 30 Dec): Apple gave the price when the page opened, but no product at the second ask, after the tap. Each other way to this message writes a line in the log, and there is none (`ForgeBillingModule.swift`, `purchase`) | Nobody can buy Plus for life on an iPhone at that moment; a second try may work | Keep the product that Apple gave with the price and use it after the tap; write a line in the log when Apple gives nothing; then see the box open for all three | open |
| 3 | The message after "Restore purchases" was cut after two lines on the cloud iPhone. REASON FOUND (30 Dec): `app/plus.tsx` puts the whole message in the title of the pop-up, and a title has two lines at most (`Sheet.tsx`). So it is on ANDROID too, in every long message: "did not answer in time. We are checking your payment...", "Your payment is waiting...", "belongs to another MettleUp account..." | The member cannot read what to do next, also when money may have moved | The first sentence is the title, the rest stands under it; a test that no store message is only a title when it is longer than one sentence; one picture on each phone | open |

## Both phones

| # | What | Why | State |
|---|---|---|---|
| 4 | A refund of the first month can leave Plus open for 16 days at most | Aakash must know it before the first sale | open |
| 5 | The link "Manage your plan in Google Play" and the line "cancel the paid plan" when a gym gives Plus are new on the page | His yes on the words | open |
| 6 | The 3 products in Google Play are drafts (31 Dec 2026: 99 a month, 599 a year, 2,499 for life). Google sells only an active product, also to a test buyer | Before the first test purchase they must be active; that is a live step with the yes of Aakash | open |
| 7 | iPhone: the 3 products in App Store Connect were made with the old prices (149, 999, 2,499) | The iPhone page shows the price of Apple, so it would show the old one. The new prices are 99, 599, 2,499 | open |
| 8 | Android: the app shows its own price until Google answers; the iPhone waits for Apple (`plus.tsx`, buy buttons). After a later price change an old app would show an old price for a moment, or longer when Google is silent. Found by the audit of 31 Dec 2026 (find 4) and again on 1 Jan 2027 (card R-1434) | A member reads one price and Google asks for another one | open |
| 9 | No picture of a phone shows GOOGLE'S prices of 99 and 599 rupees yet ("₹99.00"). Our own list ("₹99") can show before the products are active (rows 6 and 8), so a picture with "₹99" is no proof | The first look at the real price must come before the first sale | open |
| 10 | The cloud iPhone shows $0.99, $9.99 and $24.99 on the page of Plus (run 53009454984, 1 Jan 2027). NOT PROVEN why. Likely: the phone does not read our test store file; it asks Apple, which gives the 3 products with the old prices for the store of the USA (see the top of `r899-apple-buy.test.ts`) | Our prices are not proven on an iPhone. After row 7: look again, with the store of India | open |
