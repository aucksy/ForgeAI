# Design: the real receipt on WhatsApp, by one private link (F484)

## How it works today (code facts, 23 Dec 2026, main 44f23300a)

- `receiptMessage()` (apps/dashboard/src/crm/logic/whatsapp.ts) builds typed text; `whatsAppHref()` puts it into a wa.me address. A wa.me address can carry
  only text: no picture, no PDF, from no device.
- Two places send it: `ui/screens/Receipt.tsx` and `ui/JoinedNote.tsx` (the "Saved" step and the short note; words from `journeyDone()`).
- `ui/ReceiptPaper.tsx` draws the approved two cards from the pure `buildReceiptDoc()`. It imports `GymLogo`, which needs the panel's sign-in.
- Payment, plan, member and gym are rows of `crm_records` in Supabase. The panel's Worker runs first for every address except `/assets/`.
- Private links in this product: `/j` and `/c` (a gym code, public), `/f` (8 letters, public), HQ's one-use links, and the "Become a member" ticket of migration 0147:
  48 hex characters made by the server, only its SHA-256 kept, carried after `#`, removed by the nightly keep-rules job. **This change copies the 0147 pattern.**
- A tapped upi:// link with an amount is often refused for a personal UPI ID; a scanned QR code works (note in `pay/PayQr.tsx`). So a UPI ID to copy is always shown.

## Decisions

All words are exact and final (member-words, with Gemini for style, made-up data only). `{money}` is `formatINR()`, `{day}` is `formatDay()`.

### D1 Where the link is kept
Supabase, migration `0177_receipt_links.sql`. The receipt already lives there, so the page always shows the truth of now, and no second copy of a member's data exists. No D1
migration (0022 stays free). Table `public.receipt_links`: `ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$')`, `gym_id uuid not null references public.gyms(gym_id) on delete
cascade`, `payment_id text not null`, `phone_hash text not null check (phone_hash ~ '^[0-9a-f]{64}$')`, `created_at timestamptz not null default now()`; index `(gym_id, created_at desc)`; RLS on,
`revoke all ... from public, anon, authenticated`. A `keep_rules` row: `('receipt_links','age','created_at',90,null,'A receipt your gym sent you on WhatsApp: a scrambled copy of the link''s secret: 90 days')`.
The migration starts with `set lock_timeout = '3s';`, is re-runnable, has an undo note (delete the keep_rules row, drop both functions, drop the table) and ends with `notify pgrst, 'reload schema';`.

### D2 `owner_receipt_link(p_key text, p_payment text, p_phone text) returns jsonb`: the desk makes a link
`language plpgsql volatile security definer set search_path = public, extensions`; revoke from public, grant execute to anon, authenticated (as `crm_pull`).
1. `g := public._owner_gym(p_key)` (raises BAD_KEY for a wrong, ended or removed sign-in).
2. The row of kind 'payment', id `p_payment`, this gym, not deleted; none: `{"error":"NOT_SAVED"}`. `data->>'voided' = 'true'`: `{"error":"CANCELLED"}`.
3. The row of kind 'member', id `data->>'memberId'`, this gym, not deleted, with a phone that is not empty; none: `{"error":"NO_MEMBER"}`.
   `p_phone` is the number that the message goes to. When its form (below) is not the form of the member's number now, or it is empty: `{"error":"PHONE_CHANGED"}` and no link. So a link never goes to an old, wrong number.
4. 1000 or more rows of this gym with `created_at > now() - interval '1 day'`: `{"error":"TOO_MANY"}`.
5. `t := encode(gen_random_bytes(24), 'hex')` (192 bits; the need is 128). Insert `encode(digest(t,'sha256'),'hex')` and `phone_hash = encode(digest(t || ':' || form(phone),'sha256'),'hex')`.
   **The form of a number**, the same in D2 and D3: `coalesce(public._norm_phone(phone), regexp_replace(phone, '\D', '', 'g'))`. So the same number written in another way does not end a link.
6. Answer `{"ok":true,"ticket":t,"endsOn":to_char(public._ist_today() + 89,'YYYY-MM-DD')}`.
The secret itself is never stored, so a lost link cannot be read back: the desk makes a new one. Any signed-in key of the gym may call it, as `crm_pull` gives the same rows today.

### D3 `receipt_link_open(p_ticket text) returns jsonb`: the page asks
`language plpgsql stable security definer set search_path = public, extensions`; anon may call it. **One answer, `{"error":"ENDED"}`, for every refusal**: not 48 hex characters, no such row,
`public._ist_today() > (created_at at time zone 'Asia/Kolkata')::date + 89`, the payment or the member deleted or missing, the member's number missing, null or empty, or `phone_hash is distinct from` the hash of the form of the member's number now (never `<>`: with a null it gives no answer and the link would open). An **archived** member's link keeps working ("Archive member" keeps the records, and the member paid). A gym that is erased
takes its rows with it. A paused gym's receipts stay readable: the member paid.
Otherwise `{"ok":true,"receipt":{...}}` with ONLY these fields:

| Part | Fields |
| --- | --- |
| (top) | `today` (India day), `endsOn` (created day + 89), `otherPaidP` (sum of the plan's other payments that are not deleted and not voided; 0 with no plan) |
| gym | `name`, `address`, `phone` from `_gym_details(gym)` (name falls back to gyms.name); `gstin` only when the payment has no `gstinAtSale` key; `logoUrl`, `bg` from `_brand_json`; `upiId` only when the plan is not cancelled, the payment is not voided and money is due on this plan |
| member | `fullName`, `phone` |
| payment | `receiptNo`, `amountP`, `method`, `paidOn`, `reference`, `note`, `voided`, `collectedByName`, and `gstinAtSale` when the key exists |
| plan (null when the payment has no plan, or its plan row is deleted or missing) | `planName`, `priceP`, `joiningFeeP`, `listPriceP` (equal to `priceP` when `importId` is set), `startsOn`, `endsOn`, `cancelled`, `ptSessions`, `trainer`, `dueOn`, `extensionLines` |

`extensionLines` are rebuilt, never copied: from each line of the plan's notes that matches `^\+(\d+) days \((.*)\): (\d{4}-\d{2}-\d{2}) -> (\d{4}-\d{2}-\d{2})$`, `'+' || n || ' days (' || split_part(reason,' - ',1) || '): ' || from || ' -> ' || to`;
and each line that is exactly `Reward taken back: <date> -> <date>`. Every other line of the notes is the staff's and stays out.
**Never in the answer:** any id, `voidReason`, `upiTo`, `discountReason`, `soldBy*`, `collectedBy`, the raw notes, the join code, other payments one by one, other plans, attendance, photo.

### D4 The address
`https://app.mettleup.fit/r#<48 hex>`, built by `receiptLinkUrl(ticket)` in `shop/invite.ts`. What stands after `#` never leaves the browser: not in our request logs, not in a referrer, not at a link-preview robot
(the same method as Bitwarden Send: https://bitwarden.com/help/send-encryption/). The page keeps it in the address, so a reload works. No name, number, amount or receipt number is in the address.

### D5 How long it works: 90 days, any number of openings
A receipt is opened again: for the office's fitness refund, for a tax file, at a quarter plan's end. Stripe ends receipt links after 30 days "for security reasons" (https://docs.stripe.com/receipts), but there the customer
can ask for a new one by email; here the member must ask the desk, so 90 days (one quarter plan). One-use would fail: members open it on the phone and then on a computer. It ends sooner when: the payment is deleted, the member's
record is deleted (only "Remove test member" or the undo of an import does that; "Archive member" does not), the gym is erased, or **the member's mobile number is changed** (that is how a receipt sent to a wrong number is stopped: the desk corrects the number). Sending again makes a new link and the older ones keep working until their own day: a desk that
presses the button and then does not send must not break the link the member already has.

### D6 A cancelled receipt
The link still opens and shows "Cancelled: this receipt does not count", so nobody can keep using it as proof. The desk's reason is not shown: the desk types it for itself (it can hold another person's name). No pay part.

### D7 The Worker (`deploy/panel/receiptLink.js`, new)
- `receiptPage(request, env)` for GET `/r`, `/r/`, `/receipt`, `/receipt.html`: asks ASSETS for `/receipt` (as `joinPage` does, without `If-None-Match` and `If-Modified-Since`), always 200, and sets the headers below. It never sees the secret.
- `handleReceipt(request, env, rpc, now)` for POST `/api/receipt`, body `{"t":"<48 hex>"}`, at most 200 bytes. Not a POST: 405. Not 48 hex: 404 `ENDED`, with no server call. Then `rpc('receipt_link_open', {p_ticket})`:
  ok: 200 `{ok:true, receipt}`; `ENDED`: 404 `{error:'ENDED'}`; "no such function" (PGRST202 / 404 from the server): 503 `{error:'NOT_READY'}`; anything else: 503 `{error:'TRY_AGAIN'}`.
- **No limit on wrong links.** Thousands of phones in India share one mobile address, so a limit would lock out members with good links, and 192 random bits already stop every guess. Text that is not 48 hex characters never reaches the database.
- Headers of page and answer (`receiptPage` makes a NEW header list and copies only `Content-Type` from ASSETS, because `public/_headers` already sets a policy on every page; exactly one Content-Security-Policy may go out): `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow, noarchive`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`. The page also has `RECEIPT_CSP`:
  `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://hdxzqbdiokjklnypfisq.supabase.co; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.
  So no visit counter, no crash report and no other site ever runs on this page. The page also keeps the site-wide `Strict-Transport-Security: max-age=31536000` of `public/_headers`.
- Logs: only `[receipt] 404 ENDED` and the like. Never the secret, a name, a number or an amount.

### D8 The page (`apps/dashboard/receipt.html`, `src/receipt/`)
A second entry of the same Vite build, so the paper is the **same component**, not a copy. `vite.config.ts`: `build.rollupOptions.input = { main: 'index.html', receipt: 'receipt.html' }`.
- `src/receipt/receiptData.ts`, pure: `ticketOf(hash)` (`{kind:'ok',ticket}`, `{kind:'cut'}` when text is there but is not 48 hex, `{kind:'none'}`), `docFromLink(receipt)` (builds the inputs of `buildReceiptDoc()`; `otherPaidP` becomes one made-up payment on the same plan;
  `membership.notes = extensionLines.join('\n')`), `payPart(receipt, doc)` (null, or `{amountP, upiId, payee, link}`), `isPhone(ua, touchPoints)` (Android, iPhone, iPad, iPod, or Macintosh with touch).
- `src/receipt/ReceiptPage.tsx`: the states of the table "The page's states". It asks again when the page comes back to the front (`visibilitychange`), and "Try again" always asks the server; nothing is kept in the browser. The request stops after 10 seconds. An error boundary shows
  the "could not load" state.
- Languages: English first, Roman Hinglish smaller under it, as `/j`, `/f` and `/c` were built. The paper itself is English, as approved.
- Look: light page (`#F3F4F7`), the paper in the middle (max 720 px), everything else is one white card under it with the class `no-print`. Tap targets at least 48 px.
- `ReceiptPaper` takes the logo as a prop: `ReceiptPaper({ doc, logo })`. New pure `src/crm/brand/LogoTile.tsx` holds the drawing part of `GymLogo` (same marks and sizes); `GymLogo` and the page both use it. The panel passes
  `<GymLogo gymName={doc.gymName} size={48} testId="receipt-logo" borderColor={PAPER.rule} load={false} />`, as today.
- New `upiBalanceNote(receiptNo)` in `logic/upiPay.ts`: "Balance of 2026-27-0042" (each "/" becomes "-", empty with no number). `upiReceiptNote()` stays where it is: it names the NEXT receipt, and this receipt is already paid. The page then needs no panel dictionary.
- **Styles:** `src/receipt/main.tsx` imports `../index.css` and then `./receipt.css`. `receipt.css` holds only: the light page background, `color-scheme: light`, the card under the paper, and `@media print { @page { margin: 0 } .print-sheet { padding: 14mm } }`. No `.rcpt` rule is copied or moved, so the two papers cannot drift apart.
- **Printing never shows the secret.** Chrome and Edge print the page address in the margin. So `src/receipt/hideTicket.ts` (pure parts tested) keeps the ticket in memory and takes the part after `#` out of the address with `history.replaceState` right before `window.print()`, when Ctrl + P or Cmd + P goes down, and at `beforeprint`, and puts it back at `afterprint`; and the print margin is 0, which leaves no room for the address. (Cloud run 51357514283, 23 Dec 2026: Chrome can take the address before `beforeprint`, so the button and the keys hide it first; from the browser's own print menu the zero margin is the protection.) The button "Print or save as PDF" is not drawn when `typeof window.print !== 'function'`.
- The page never loads the panel's server client: a test reads the page's import tree (T: `receiptBundle.test.ts`).

### D9 The pay part (under the paper, never printed)
Shown only when the receipt is not cancelled, the plan is not cancelled, `doc.balanceP > 0` and the gym has a valid UPI ID. The amount is what is due on THIS plan now, so it can never ask for money that is already paid. `upiPayLink({ upiId, payee: gym name, amountP, note: upiBalanceNote(receiptNo) })`.
- On a phone: the button "Pay {money} with UPI" (the upi:// address), then the UPI ID with "Copy UPI ID".
- On a computer: the QR code of the same address (`PayQr`, 220 px), then the UPI ID with "Copy UPI ID". A upi:// button does nothing on a computer, so it is not there.
- Under the pay part, on both: "If you have already paid, do not pay again, even if this receipt still shows an amount due. Ask the front desk to add your payment." / "Agar aap pay kar chuke hain, to dobara pay mat kijiye, chahe yahan paisa abhi baaki dikhe. Front desk se apna payment add karne ko kahiye."
- There is no "I have paid" button: a plain UPI "I have paid" is not proof (his decision of 21 Dec, R-1113). The page says who gets the money and that the desk adds it. MettleUp takes no part in the payment.

### D10 The message
`receiptLinkMessage(p, memberName, gym, stillDueP, extra, link)` in `whatsapp.ts`, `link = { url, endsOn }`. Lines, in this order:
1. "{Hi Sita,} we received your {money} on {day} ({method}). Receipt no. {no}."
2. With a plan: "Your plan: {name, }{from} to {to}." or "Your PT pack: ..." (no name on an imported plan), and with free days on the same line " It now ends on {day}." On a cancelled plan only: "This plan was cancelled."
3. When this plan has money due: "{money} is still due on this plan. You can pay it by UPI when you open the receipt." With no UPI ID: "{money} is still due on this plan."
4. When other plans have money due: "Other dues: {money}. You can pay this at the front desk, or by UPI to {UPI ID}." With no UPI ID: "Other dues: {money}. You can pay this at the front desk." With no plan on this receipt the line starts "{money} is still due." instead of "Other dues: {money}."
5. "Open your full receipt here: {url}"
6. "Anyone with this link can see your receipt, so keep it private. It works until {day}."
7. "Thank you!" and the sign line of today.
`receiptMessage()` does not change by one letter: it is the message when there is no link.

### D11 The desk's button
New `src/crm/ui/useReceiptLink.ts` and `src/crm/ui/ReceiptSend.tsx`; `Receipt.tsx`, `SavedScreen` and `JoinedNote` use them. The link is made when the screen opens, not at the tap: a real `<a href>` then opens WhatsApp in one tap, and no browser on Windows, Mac or iPhone blocks it as a pop-up.

| State | When | What the desk sees |
| --- | --- | --- |
| none | No online gym (kept in this browser, demo), no internet, the server has no `owner_receipt_link` yet (remembered until the page is reloaded), or `TOO_MANY` or `NO_MEMBER`: no link will come, so no line promises one | Today's button with today's message, and no new line |
| making | The first call runs, at most 4 seconds | The button is grey and says "Making the receipt link…" |
| ready | The server gave a link | Today's button with the short message, and under it "This sends Sita a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}." |
| text | 4 seconds passed, an error, or the payment, the member or the plan still waits to be sent (`waitingIds`, `unconfirmedIds`) | Today's button with today's message, and under it "The receipt link is not ready yet. Wait a few seconds for it, or tap the button now to send the receipt as plain text." |
| gone | `CANCELLED`: another desk cancelled the receipt | No button |
| moved | `PHONE_CHANGED`: the member's number is not the one on this screen | No button. The hook calls the store's `refresh()` once, and the line says "This member's mobile number was just changed. The new number shows here in a few seconds, and then "Send on WhatsApp" comes back." When the live number differs from the one asked for, the hook asks again with it |

In `text` the hook asks again every 15 seconds, 4 times at most, and at once when the waiting record is sent. `phone` always comes from the live member row (`snapshot.members`), never from `done.member` of the moment of saving: also in `SavedScreen` and `JoinedNote` (today they keep the old number). The same live number goes into the wa.me address. Any answer that has no `ok` and no known `error` is state `text`. The grey button of `making` is a disabled `<button>` with the test id `f484-making`, never `r978-joined-whatsapp`. A link is kept in memory per gym, payment and phone number, so opening the same receipt again in the same tab makes no new link. The receipt screen still hides the button with no internet, and a cancelled receipt has none, as today.

### D12 The link preview
WhatsApp's robot opens `/r` without the part after `#`. It gets, for every receipt the same: title "Your gym receipt", description "Open this private link to see your receipt.", and the general MettleUp picture (`https://mettleup.fit/brand/og-1200x630.png`, as get-app.html uses). No gym name, no member, no amount.

### D13 Order of going live, and the way back
1. The database step 0177 (it only adds). 2. The panel deploy. In the other order the panel stays in state "none" (today's message) and the page answers "We could not load your receipt". Way back, first: `drop function owner_receipt_link` puts every desk back on today's message, and the links already sent keep working. The same day a panel deploy takes the What's new line out and puts the old help text back, so no text promises a link that is not made. The notice's lines stay: links that were sent still work. Never deploy a panel from before this change after links were sent: it would answer `/r` with the admin sign-in page. An older panel that must come back gets `/r` and `/api/receipt` added first.

## Every place that sends or shows a receipt

| Place | Sends a receipt message today | After this change |
| --- | --- | --- |
| Receipt screen, "Send on WhatsApp" | Yes | Link, or today's text |
| "Saved" step and the short note after Add member, an online request or a desk request approved: "Send receipt on WhatsApp" | Yes | Link, or today's text |
| Member's page: Collect payment, Sell, Renew | No: a short "Payment saved" with the receipt number; the desk opens the receipt | The Receipt screen's link |
| Money, Collections, the member's payments list | No, they open the Receipt screen; also old receipts | The Receipt screen's link; an old receipt gets a new link of 90 days |
| Online payments (pay link, renewal paid in the app) | No, they make a receipt; "Send on WhatsApp" there sends the pay link | No change; the receipt itself is sent from its screen |
| AI Assistant | No, it records the payment | No change |
| Automatic reminders, fee messages | No receipt | No change |
| Shop orders | No receipt exists | No change |
| Refund | No refund record exists; a wrong receipt is cancelled | A cancelled receipt's old link says so |
| HQ's receipts to a gym (MettleUpReceipt) | Printed only | No change |

| Kind of receipt | What the page shows |
| --- | --- |
| Part paid, paid in full, paid too much, discount, joining fee, free days, PT pack, GST invoice, no plan | The same as the desk's paper: the same component and rules |
| Imported plan | No plan name and no discount, as the paper |
| Cancelled plan | "This plan was cancelled.", nothing to pay |
| Cancelled receipt | D6 |

## The page's states (EN, then the small Hinglish line)

| State | Words | Next step |
| --- | --- | --- |
| Opening | "Opening your receipt…" / "Aapki receipt khul rahi hai…" | Waits, at most 10 seconds |
| Receipt | The paper, the pay part (D9), then "Print or save as PDF" / "Print kijiye ya PDF save kijiye" and "Anyone who has this link can see this receipt, so keep it private. The link works until {day}." / "Jiske paas yeh link hai, woh yeh receipt dekh sakta hai, isliye ise private rakhiye. Link {day} tak chalega." On a computer only, one more line: "If other people use this computer, remove this page from the browser's history when you finish." / "Agar yeh computer aur log bhi use karte hain, to kaam ke baad is page ko browser history se hata dijiye." (test id `receipt-shared-computer`, not printed) | Pay, copy, print |
| Ended, wrong, deleted | "This receipt link does not work" / "Yeh receipt link kaam nahi karta"; "Receipt links work for 90 days. Ask your gym's front desk to send you a new one." / "Receipt link 90 din chalte hain. Apne gym ke front desk se naya link maangiye." | Ask the desk |
| Cut link (nothing or too little after #) | "Part of this receipt link is missing" / "Is receipt link ka kuch hissa chhoot gaya hai"; "Go back to the WhatsApp message from your gym and tap the whole link. If the receipt still does not open, ask the front desk to send it again." / "Gym ke WhatsApp message par wapas jaakar poora link dabaiye. Receipt phir bhi na khule to front desk se dobara bhejne ko kahiye." | Back to WhatsApp |
| No internet, no answer, server fault, not live yet | "We could not load your receipt" / "Aapki receipt load nahi ho paayi"; "Make sure your phone or computer is connected to the internet, then tap “Try again”. If it still does not load, ask your gym's front desk." / "Dekhiye ki internet chal raha hai, phir “Try again” dabaiye." | Button "Try again" / "Dobara try kijiye" |

Pay part words: title "{money} is still due on this plan" / "Is plan ka {money} abhi baaki hai". Phone: button "Pay {money} with UPI" / "UPI se {money} pay kijiye"; "If your UPI app does not open or refuses the payment, copy this UPI ID and pay inside your app:" / "Agar UPI app na khule ya payment mana kar de, to yeh UPI ID copy karke apne app mein pay kijiye:".
Computer: "Scan this QR code with any UPI app on your phone to pay {money}." / "Apne phone ke kisi bhi UPI app se yeh QR code scan karke {money} pay kijiye."; "You can also copy this UPI ID and pay inside your app:" / "Aap yeh UPI ID copy karke bhi pay kar sakte hain:".
Both: button "Copy UPI ID", then "Copied" for 2 seconds / "UPI ID copy kijiye", "Copy ho gaya"; "This money goes to {gym}." / "Yeh paisa {gym} ko jaata hai."; "We do not see your payment here. After you pay, show the payment screen to the front desk. They add it, and then this receipt shows it." / "Aapka payment yahan apne aap nahi dikhta. Pay karne ke baad front desk ko payment screen dikhaiye. Woh use add karenge, phir yeh receipt update ho jaayegi."
Desk words in Hinglish (through `t()`): "Receipt ka link ban raha hai…"; "{name} ko ek chhota message jaayega jismein poori receipt ka link hai. Link se koi bhi {day} tak bina sign in receipt khol sakta hai."; "Receipt ka link abhi taiyaar nahi hai. Kuch second rukiye, ya abhi button dabaiye aur receipt text mein jaayegi."

## What looks different from the approved receipt

The two cards, the details, the tax box and the end lines: nothing, they are the same component. New around them, so he sees **real cloud pictures first**: the pay part, the print button with the line about the link, and the 4 other page states. One line is missing on purpose: the desk's reason on a cancelled receipt.

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Member, new or returning, with or without the MettleUp app, not signed in | The receipt page from the link | Read, pay by UPI, copy the UPI ID, print |
| Member whose number the desk changed, or whose record was deleted | "This receipt link does not work" | Ask the desk for a new link |
| Owner, desk staff, online gym | "Send on WhatsApp" with the short message; the line under it | Send, print |
| Owner, desk staff, no internet or a gym kept in this browser | Today's button and today's message; none on the Receipt screen with no internet | As today |
| Trainer | No receipts, as today | Nothing |
| HQ | Nothing new; HQ cannot open a receipt link | Nothing |
| Anyone the member forwards the link to | The same receipt, until it ends | Read; pay for the member |

## Other side

| Action and state | Who must know | What arrives, on which device | Sent from | How told | How fast |
| --- | --- | --- | --- | --- | --- |
| Desk opens a receipt, online gym | Desk | The button is ready, on the desk's own screen | Panel on Windows, Mac, Android, iPhone | On the screen | 2 seconds; after 4 seconds the text message is offered |
| Desk sends the receipt | Member | One WhatsApp message with a link that opens the two-card receipt, on their phone and their WhatsApp on a computer | WhatsApp Web, the Windows or Mac app, a phone | WhatsApp | 5 seconds after the desk presses Send in WhatsApp |
| Desk sends the receipt with no link (no internet, 0177 not live, not saved yet) | Member | Typed words only: NOT the two-card receipt | The same devices | WhatsApp | 5 seconds after the desk presses Send in WhatsApp |
| Member opens the link | Nobody at the gym (no "opened" ticks: not needed, and it would watch the member) | The receipt page, on any phone or computer | none | none | 3 seconds |
| Member pays by UPI from the page | Owner or desk | A message from the gym's own UPI app, on the owner's phone. The panel is NOT told | The member's UPI app | The bank or UPI app, and the member shows the payment screen | 10 seconds in the UPI app; the panel when the desk adds it |
| Desk adds that payment | Member | The same link now shows it as paid | Panel | Nobody tells them; the page asks again each time it is opened or comes back to the front | 2 seconds after the page is opened |
| Desk cancels the receipt | Member | The same link shows "Cancelled: this receipt does not count" | Panel | Nobody tells them; the desk speaks to the member | 5 seconds, at the next opening |
| Desk changes the member's number | Whoever has the old link | "This receipt link does not work" | Panel | On the page | 5 seconds, at the next opening |

## User states

| State | What happens |
| --- | --- |
| New member, returning member, plan ended, plan paused, gym with no app users | The same page: a receipt does not depend on the app |
| Member signed in to the MettleUp app | The link opens in the browser; the app claims only `/j` and `/c` addresses |
| Slow network | "Opening your receipt…" for at most 10 seconds, then "Try again" |
| No internet | "We could not load your receipt" with "Try again" |
| Second phone, computer, reload, page left open for days | The link works again and shows today's truth |
| Page printed | Only the paper prints, on one page |
| Does not apply | verified or unverified number, request pending, app killed: there is no sign-in and nothing to finish |

## Threats and answers (the privacy review)

| Threat | Answer |
| --- | --- |
| Somebody guesses links | 192 random bits from the database: a billion guesses a second would still not find one in the life of the sun. There is no limit on wrong links: it would lock out good ones |
| Somebody calls the Supabase function directly and skips the Worker | Possible, and safe for the reason above. A signature from the Worker was weighed and left out: one more key to keep, no real gain |
| The database is stolen | Only hashes of the secrets are in it; the number's hash includes the secret, so numbers cannot be tried out |
| The secret leaks through logs, analytics or a referrer | On the member's side it stands after `#`; the page sends it only in a POST body to our own address; it is out of the address while the page prints; no-referrer; no analytics or crash report on the page; logs hold only result codes |
| The secret on the desk's side | The message goes out through `https://wa.me/?text=...`, so WhatsApp's web server gets the whole text (as it gets every message text today), and the address stays in the desk browser's history until the link ends. A person who used that computer can open these receipts. The panel shows them the same receipts while they work there. Known and accepted; the help article 'send-a-receipt' says to use a computer that only the gym uses |
| WhatsApp's preview or a robot shows private data | The robot gets the general title and picture (D12) |
| Search engines find it | noindex header and meta, no-store, no page links to it, and the address without the secret shows nothing |
| The page tells more than the receipt | The fixed list in D3; a database test fails when any other key is in the answer |
| The desk sent it to a wrong number | Correct the number: the old link ends at once. A new link is never made for another number than the member's own (PHONE_CHANGED) |
| The member forwards it, or loses the phone | The message and the page say that anyone with the link can see it; it ends after 90 days. The desk cannot stop only one forwarded link (see Known limits) |
| A copy stays on a shared computer | no-store, so the page is not kept. The address stays in the browser's history until the link ends: on a computer the page says how to remove it (the line of the page's states); under Known limits |
| Somebody uses the page to send money to another UPI ID | The UPI ID comes only from the gym's own record, never from the address; the page names who gets the money |
| A gym types code into its name or address | React writes text only; the page's policy runs no foreign script |
| A cancelled or old receipt is used as proof | The link shows the truth of now, also "Cancelled" |
| A desk person who left makes links | An ended sign-in is refused (BAD_KEY) |
| A desk person who left opens the links that they sent from their own WhatsApp | Possible until the link ends (90 days), as they can also still read the old text messages with the same facts. Under Known limits; the owner summary says it |
| A member asks to be erased | The erase step of docs/launch/GYM-DELETE.md empties the number and deletes the member's `receipt_links` rows, so each link ends at once |
| A member is under 18 | The gym's own record of its member, as today; no new copy of the details; the link ends with the erase step |
| Somebody fills the table | Only a signed-in gym can write, 1000 a day; a row is under 300 bytes and goes after 90 days |
| The panel's service worker keeps the page | `r` and `receipt` join its skip list |
| Law (DPDP) | The gym sends its own member the receipt of their own payment: the same purpose as today's message. MettleUp works for the gym. No new kind of data, no new receiver. The notice gains one sentence and one row, and the change list says so |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| whatsapp.ts (new function only) | the plain receipt message, fee and renewal messages, welcome message, birthday message | still works: the plain receipt message; still works: the gym's other WhatsApp messages (fee and renewal messages, welcome message, birthday message) | test/crm/f455ReceiptPlan.test.ts, whatsapp.test.ts, launchFixes.test.ts, uatMoney.test.ts |
| memberJourney.ts journeyDone | the Saved step, the short note on the member's page | still works: the Saved step and the short note on the member's page | test/crm/r978OneForm.test.ts, r978Parity.test.ts; e2e/r978-uat.spec.mjs, journey-uat.spec.mjs, joinpay-uat.spec.mjs |
| Receipt.tsx | Print, the staff box, the no internet view | still works: Print, the staff box and the no internet view of the Receipt screen | e2e/f470-receipt.spec.mjs, receipt.spec.mjs, offline.spec.mjs; test/crm/r978OneForm.test.ts |
| ReceiptPaper.tsx (logo as a prop) | the desk's paper, a GST invoice | still works: the desk's paper and a GST invoice look the same | e2e/f470-receipt.spec.mjs, gst.spec.mjs; test/crm/receiptContrast.test.ts, receiptDoc.test.ts |
| GymLogo.tsx, LogoTile.tsx | the panel's header, Branding | still works: the logo in the panel's header and in Branding | e2e/r495-uat.spec.mjs; test/crm/headerLogo.test.ts |
| upiPay.ts (one new function) | Collect payment QR, Sell QR, fee pay links | still works: the QR in Collect payment and Sell, and fee pay links | test/crm/pay.test.ts, launchFixes.test.ts |
| worker.js routes | join links, check-in links, friend links, the old website address | still works: join links, check-in links, friend links and the old website address | deploy/panel/linkPages.test.mjs, friend.test.mjs, hosts.test.mjs |
| sw.js skip list | the installed panel, offline start | still works: the installed panel and its offline start | test/crm/webPush.test.ts; e2e/offline3.spec.mjs |
| vite.config.ts (second page) | the panel's own build, self-hosted fonts, the security policy | still works: the panel's own build, its self-hosted fonts and its security policy | the CI build step; e2e/csp.spec.mjs; test/legal/selfHostFonts.test.ts |
| supabase keep_rules, security.sql | the nightly clean-up, the list of open functions | still works: the nightly clean-up and the list of open functions | supabase/tests/0136_keep_rules.sql, security.sql |
| hinglish.ts | the panel in Hinglish | still works: the panel in Hinglish shows the desk's new lines | test/crm/f484ReceiptLink.test.ts |
| helpArticles.js, whatsNew.ts | the help pages, What's new | still works: the help pages and What's new | deploy/panel/helpArticles.test.mjs; test/crm/whatsNew.test.ts |
| privacy.body.html, privacy-hi.body.html, data-flows.json | the public privacy page, the data-flow list | still works: the public privacy page and the data-flow list | test/crm/legalPages.test.ts; test/legal/dataFlows.test.ts |

## Sources of truth and refresh

The payment, plan, member and gym rows in Supabase, read at each opening. The page asks again when it comes to the front and on "Try again". The desk's link lives in the tab's memory only.

## Texts outside the screens

- **What's new** (`ADMIN_NEWS_PENDING`, id 'pending-receipt-link', no button; it moves to ADMIN_NEWS in the panel deploy's own commit): "Tap "Send on WhatsApp" on a receipt, and the member now gets a short message with a private link. It opens the full receipt in any browser, with no app and no sign-in. If money is still due and you have added your UPI ID, they can also pay by UPI from there and show it to your front desk."
- **Help**, article 'money-and-receipts': the two sentences from "Tap a receipt number" to "the plan total. " become one: "Tap a receipt number to open the printable receipt, then tap "Send on WhatsApp" or "Print". " A new article, id 'send-a-receipt', title "Send a receipt on WhatsApp", in the shape of 'money-and-receipts': "Open the receipt and tap "Send on WhatsApp". The member gets a private link that opens this receipt on any phone or computer for 90 days. If money is due and your UPI ID is saved, they can pay from there. The link always shows what is paid and due now. If you sent it to a wrong number, correct the number on the member's page: the old link stops at once. Send receipts from a computer that only your gym uses, because the link stays in its browser history."
- **Privacy notice** (`docs/legal/privacy.body.html`; the notice's date moves, and a test ties the app's `TERMS_AGREED_VERSION` in apps/mobile/src/shop/joinTerms.ts to that date, as on 21 Dec 2026. So at the next app release every member with a gym or an account is asked to tick again. To ask them only one time, this change and the Apple Watch notice text of F378 share one date; that app release comes after the panel deploy):
  - 4B "WhatsApp from your gym": "for example fee reminders, pay links or invites" becomes "for example fee reminders, receipts, pay links or invites"; at the end: "A receipt message has a private link. Anyone who has the link can see that one receipt: your name, mobile number, plan, dates and payment. The page shows what is paid and due on the day it is opened. The link stops after 90 days, or sooner if your gym changes your number or deletes your record. Ask your gym if you want it stopped."
  - 4E "WhatsApp from the desk": "(fee reminders and pay links, invites," becomes "(fee reminders, receipts and pay links, invites,", and "go from that phone to the person's number" becomes "go from that phone or computer to the person's number". Section 5, row Meta: "from staff phones" becomes "from staff phones and computers".
  - Section 6, after "The one-use link to your gym's join page": row "The private link to a receipt your gym sent you: a scrambled copy of its secret" | "90 days".
  - Lines 2 and 344: the deploy's date; section 13 gains: "Sections 4B, 4E, 5 and 6: The receipt your gym sends you on WhatsApp now has a private link that opens it. The link stops after 90 days."
- **Privacy notice, Hindi** (`privacy-hi.body.html`): line 110 "जैसे फ़ीस की याद, रसीद, भुगतान का लिंक या इनवाइट" and at the end "रसीद वाले संदेश में एक प्राइवेट लिंक होता है। जिसके पास यह लिंक है, वह सिर्फ़ वही एक रसीद देख सकता है: आपका नाम, मोबाइल नंबर, प्लान, तारीखें और भुगतान। इस पेज पर वही दिखता है जो खोलने के दिन तक जमा और बाकी है। यह लिंक 90 दिन बाद बंद हो जाता है, या पहले, अगर आपका जिम आपका नंबर बदले या आपका रिकॉर्ड हटाए। इसे बंद करवाना हो तो अपने जिम से कहें।"; the same "phone or computer" change in 4E and in the Meta row ("फ़ोन या कंप्यूटर"); line 152 "(फ़ीस की याद, रसीद और भुगतान के लिंक, इनवाइट,"; row "जिम की भेजी हुई रसीद का प्राइवेट लिंक: उसके सीक्रेट की कोड में बदली हुई कॉपी" | "90 दिन"; change list "सेक्शन 4B, 4E, 5 और 6: जिम WhatsApp पर जो रसीद भेजता है, उसमें अब उसे खोलने का प्राइवेट लिंक होता है। यह लिंक 90 दिन बाद बंद हो जाता है।"

## Known limits, accepted

- A desk person who left can open the links in their own WhatsApp until day 90.
- On a shared computer the address stays in the browser's history until day 90. The page tells the reader how to remove it.
- The desk cannot stop one forwarded link by itself. It ends after 90 days, or when the member's number changes. A "stop the links" button waits until a gym asks for it.
- An installed panel that still runs its old offline helper and opens `/r` can keep that page as its offline page until the helper updates (rare; it repairs itself with internet).
- That WhatsApp on Windows and on a Mac makes the whole link tappable, also the part after `#`, is proven only by the first real send (task 6.3), before any gym is told about it.
- An owner who has installed the panel on an Android phone and taps a member's link there may see it open in the panel's window (R-539, until join.mettleup.fit is live). The page works the same in it.
- A link is made when a receipt is opened, also when it is never sent: one small row that nobody has the secret of, gone after 90 days.
- The panel does not learn that the member paid by UPI. Only real online payments (F79) can do that.

## Android and iPhone

Not an app change. The page works in Chrome, Safari, Samsung Internet and WhatsApp's own window. On an iPhone a upi:// address opens the UPI app the phone picks, or none: the UPI ID to copy stands under the button.
