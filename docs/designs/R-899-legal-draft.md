# R-899 legal and promise words: DRAFT for the owner's yes

Status: draft. Nothing here is live. These words go live only on the day payments go live
(IPHONE_PAYMENTS_LIVE or MEMBER_PAYMENTS_LIVE), and only after the owner's yes in chat names them.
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
