FINAL (4 Dec 2026, owner gave Claude the decision)

# R-899 legal and promise words

Status: final. The owner, 4 Dec 2026: "I dont do terms or privacy pages.. you have to ensure its all good - you
have my yes for your decisioning". The final words are in the real files (section "Final" at the end); the
sections 1-6 below are the first draft, kept for the record, and section "Final" says what changed and why.
Terms, privacy, about and refund words are written so they are true today (nothing on sale) and after go-live;
the App Store listing lines are marked "from the first build that sells MettleUp Plus".
Why now: today the terms, privacy notice and about/refund pages never mention MettleUp Plus. Apple's review
(3.1.2) and the R-899 G2 review need these words ready before the first iPhone version with purchases.
The same gap exists for Android Plus (R-633): these words cover both stores.

## 1. Terms of use, part A (members): a new section "3a. MettleUp Plus" after "3. What MettleUp is"
> **3a. MettleUp Plus**
> The MettleUp app is free. MettleUp Plus is an optional paid plan with extra features. It is listed on the
> Plan page in the app, with the price.
> - **Free through your gym.** If your gym uses MettleUp, your membership gives you MettleUp Plus free. You pay
>   nothing to MettleUp.
> - **Free month.** Other members get MettleUp Plus free for one month. After it, you are on Basic unless you
>   buy MettleUp Plus. Nothing you logged is deleted.
> - **How you pay.** On iPhone you pay through your Apple ID. On Android you pay through Google Play. We never
>   see your card or bank details.
> - **Monthly and yearly plans renew by themselves** until you cancel them. Cancel in your Apple ID settings
>   (iPhone) or in Google Play (Android), at least 24 hours before the renewal day. Deleting the app or your
>   MettleUp account does not cancel the plan.
> - **For life** means for as long as MettleUp runs this service. You pay once.
> - **Refunds** are handled by Apple or Google under their own rules. Ask them, not us.
> - **One account.** A purchase belongs to the MettleUp account that first used it. If you change your phone
>   number, write to us from Settings > Help and we will move it.

## 2. Terms, A.9 "Other services": add Apple
Now: "Google sign-in, Health Connect, Google Play, WhatsApp and payment companies have their own terms."
New: "Google sign-in, Health Connect, Google Play, the Apple App Store, WhatsApp and payment companies have
their own terms."

## 3. Privacy notice (English and Hindi): a new line in "What we keep"
> **If you buy MettleUp Plus:** Apple or Google tells us which plan you bought, when it started, when it ends,
> and whether it was refunded. We keep this with your account so MettleUp Plus works on all your phones. We
> never get your card, bank or Apple ID details. We delete it when you delete your account.
And in the list of companies that receive data: "Apple (App Store), if you buy MettleUp Plus on iPhone."

## 4. About page
Now: "For every member: a free workout app with the gym's name. Members see their own progress. Members never
pay MettleUp."
New: "For every member: a free workout app with the gym's name. Members see their own progress. A gym's members
get every feature free; other people can buy the optional MettleUp Plus plan."

## 5. Refund page
Now: "Members of a gym never pay MettleUp: the member app is free."
New: "Members of a gym never pay MettleUp: the member app is free for them. People who buy MettleUp Plus in the
app pay Apple or Google, and ask Apple or Google for a refund."

## 6. Store listing (docs/ios/APP-STORE-LISTING.md)
- Line 119 "There are no in-app purchases on iPhone." -> "MettleUp Plus is an optional in-app purchase:
  ₹149 a month, ₹999 a year, or ₹2,499 once, for life. Monthly and yearly plans renew until cancelled in your
  Apple ID settings."
- Description end: "Terms of Use: <terms page URL>. Privacy policy: <privacy page URL>." (Apple 3.1.2)
- Lines 143, 151, 190 follow the same change when the listing is edited.

## Check before go-live
- member-words pass on every line above.
- Hindi privacy line translated in the privacy-hi pattern.
- data-flows.json row `plus-purchases` names both stores; `plus-free-month` fixed.

## Final (4 Dec 2026): what changed from the draft, and why
Applied to: docs/legal/terms.body.html (summary line, new A.3a, A.9, last updated 4 Dec 2026),
privacy.body.html and privacy-hi.body.html (4A bullet, section 5 Google row + new Apple row, second table
store row, section 6 row, 13 change note), about.body.html, refund.body.html, data-flows.json (notice sections for
plus-purchases, plus-purchases-apple, apple-app-store-purchase, plus-free-month; plus-free-month platform and
switch), docs/ios/APP-STORE-LISTING.md (description block, review-notes line, Purchase History row, IAP line).

1. Refunds: "Ask them, not us" was cut. Indian consumer law rights cannot be waived, and a flat refusal reads badly.
   Now: Apple/Google decide refunds under their rules, we cannot refund a store purchase ourselves, where to ask
   (reportaproblem.apple.com; Play order history), and if Plus does not work as described we fix it or help.
   Section A.11 already keeps Consumer Protection Act 2019 rights.
2. Free month: "one month" -> 30 days from the first day the plan runs on the phone, no card, never turns into a
   paid plan by itself, a reinstall does not restart it (MEMBER_TRIAL_DAYS = 30; server keeps the first day).
3. Free through your gym: added "while your gym's records show your membership as active, and at least 7 days
   after it ends" (GYM_UNLOCK_GRACE_DAYS = 7).
4. Renewal: Apple's wording (cancel at least 24 hours before the current period ends), where to cancel on each
   store, Plus stays on until the paid time ends, and price changes are told by the store first. Google has no
   24-hour rule, but one line for both stores is the safer promise.
5. Price: no ₹ figure in the terms. The store shows the price in local currency (the app is sold outside India
   too, and on iPhone only Apple's price is ever shown: buyLabel returns null without one).
6. One account: "we will move it" was a promise no code keeps (moving a purchase is a later card). Now: sign in
   to the same account, Restore purchases on iPhone, write to us if it needs a different account.
7. Apple EULA: added that Apple's standard EULA also applies to App Store copies and Apple is not responsible for
   the app (we keep Apple's standard EULA; the description links it and our terms, per 3.1.2).
8. Privacy: the free month's first day (live on Android since 30 Nov, never in the notice) is now named; the
   purchase record lists what plus-check keeps (plan, purchase code, dates, cancelled/refunded, test flag,
   first account); purchases made without signing in are kept with no name until the person asks.
   Apple is in section 5 (it checks purchases for us) and the stores are in the second table (they take the
   payment under their own terms).
9. About page: "other people can buy" would be false today (nothing on sale), so: "when it is on sale there".
10. Store listing: the Plus lines go in only with the first build that sells Plus; until then "There are no
   in-app purchases on iPhone" stays true. No EU/EEA/UK countries.
