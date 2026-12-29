# Design: buying MettleUp Plus is safe

Read first: docs/designs/R-633.md (how buying works). Words here: "store" = Google Play (or Apple on iPhone); "phone record" =
what the phone keeps about the purchase (`bought`: plan, end, day of the check, `by` = the account it was checked for, or
null = known only from this phone's store); "server" = the function `plus-check`.

## D1. Store answer against server answer (the table that was missing)

The phone asks the store, then the server. The store can say: owns, owns nothing, or no answer. The server can say: owns, owns
nothing, belongs to another account, or no answer (away, unclear, too many asks).

| Store | Server | Phone record becomes | The check answers |
|---|---|---|---|
| any | owns | the server's plan, `by` = the account | owned |
| answered | owns nothing | removed | none (or pending when a payment waits) |
| **no answer** | **owns nothing**, record `by` null | **kept as it is** | **unknown** |
| **no answer** | **owns nothing**, record `by` this account | removed: the server knows this account's purchases | **unknown** |
| **no answer** | **owns nothing**, no record | none | **unknown** |
| answered | **another account** | removed | **other** |
| owns | no answer | the store's plan, `by` null | owned |
| owns nothing | no answer | kept when `by` is this account, else removed | owned / none / pending (as today) |
| no answer | no answer | kept | unknown |

- "No answer" of the store counts only on a phone that has a store (`isStore(kind)`). A phone with no store part keeps today's
  answers.
- "unknown" makes the app ask again after some minutes (planSync `retryOwnedLater`, as built). A kept record still ends by itself:
  35 days for a plan with no known end, 180 days for life (as built). So nothing stays open for ever.
- The sign-in rules of F462 stay in front of this table, unchanged (`keepsUnknown`).

## D2. A failed save is "no answer", never "owns"

In `checkOne` and `saveApple`: when `plus_purchase_save` gives an error, the function returns `{ verdict: null, google: false }`.
The answer to the phone is then `UNCLEAR`, and the phone uses its store's own answer. Reason: with today's code the phone gets
"owned" with `by` = the account, while the server has no row. At the next slow store the server says "owns nothing".

## D3. Who paid: the buyer code

- New table `plus_buyers`: one row for each account: `user_id` (primary key, goes with the account), `tag` (a random uuid, unique),
  `hour` and `asked` (for the limit, D6).
- The server makes the row at the first check of a signed-in account and sends `tag` in every good answer to that account.
- The phone keeps the code in memory only: `{ by, tag }`. `buy()` gives it to the store when the signed-in account is `by`.
  No code (server away, nobody signed in) = the purchase goes without it.
- Android: `BillingFlowParams.Builder.setObfuscatedAccountId(tag)`. Google allows 64 characters and forbids readable personal data;
  a random uuid has 36 and says nothing. iPhone: `Product.PurchaseOption.appAccountToken(uuid)`.
- Google sends it back: subscriptions `externalAccountIdentifiers.obfuscatedExternalAccountId`; after a full lapse and a new
  start in the Play Store app `outOfAppPurchaseContext.expiredExternalAccountIdentifiers.obfuscatedExternalAccountId`; one-time
  products `obfuscatedExternalAccountId`. Apple: `appAccountToken` in the signed transaction.
- The server passes the code to `plus_purchase_save` as `p_buyer_tag`. The owner of a purchase, in this order:
  1. the account already on the row (never changes);
  2. the account of the code;
  3. the account of the purchase it replaces (`p_replaces`);
  4. the account that asks.
- A code of a deleted account is not in the table any more, so rule 3 or 4 decides. The person can start again.
- Why not a hash of the account id: the server could not find the account from the hash without a table, so the table is needed
  in both ways, and a random code gives nothing away.

| Case | Owner today | Owner after |
|---|---|---|
| A pays, A's app asks | A | A |
| A pays, Google's notice comes first, B asks first | B | A |
| A pays, the app closes, B signs in on the same phone | B | A |
| A's plan is started again in the Play Store | who asks first | A |
| Nobody signed in pays, then A signs in | A | A |
| A deletes the account, B asks | B | B |

## D4. "Belongs to another account"

`purchaseFor` stays. When a purchase that opens Plus is `notYours`, and nothing else is owned, the server answers
`{ ok: true, owned: null, other: true, … }`. Trouble with the store still answers `UNCLEAR` first. No account name, number or
mail goes to the phone. Nobody signed in: `UNCLEAR`, as today.

The phone: `serverOwned` gives `'other'`; `OwnedCheck` and `BuyResult` get `'other'`.
- `buyOutcome('owned', false, true)` = `'other'`. `'unclear'` with other stays `'checking'`: money may have moved.
- The Plan page with `check === 'other'` shows the line and the button "Write to us" (opens Settings, Help and feedback). The buy
  buttons do not show: Google would refuse the same plan, and the same person could pay two times. "I already paid" stays.
- "I already paid" gives `'other'` and shows the same line.
- Android line: "This Google account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or write to us
  from Settings > Help." The iPhone line is in the code since R-899 and is not changed.

## D5. An unpaid change of plan

`plus_purchase_save` marks the old purchase "replaced" only when the new one is `active`. A waiting, ended or unknown new purchase
leaves the old one alone. The rest of the rule stays: a refunded row stays refunded, a replaced row stays replaced.

## D6. How often the server asks Google

`plus_check_start(p_user uuid)` returns `{ allowed, tag }` and counts, before any call to Google or Apple.
- A signed-in account: 60 checks in one clock hour, counted on its `plus_buyers` row.
- Nobody signed in: 3,000 checks in one clock hour for all together, counted in `plus_open_checks` (one row). No address of a
  phone is kept.
- Over the limit the answer is `{ error: 'BUSY' }`. The phone reads it as "no answer", so Plus stays as the store says.
- An error of the limit itself lets the check go on. A limit never closes Plus.
- Why 60: the app asks at the start, one time an hour, when the page opens and after a purchase. 10 an hour is already much.

## D7. Google's notices

- Address: `?google=1`. The secret `RTDN_SECRET` and `?rtdn=` go away.
- New file `push.ts` (pure): checks the token in the header `Authorization: Bearer …`: RS256, a key of
  `https://www.googleapis.com/oauth2/v3/certs`, `iss` `https://accounts.google.com` or `accounts.google.com`, `aud` = `RTDN_AUDIENCE`,
  `email` = `RTDN_PUSH_EMAIL`, `email_verified` true, not ended (60 seconds of play).
- The keys are kept in memory for 1 hour. An unknown key number reads them again at most one time a minute.
- Answers: settings missing 404; token wrong 401; keys not readable 503; notice not readable 200 with a log line (sending it again
  cannot help); Google or our database away 503; else 200. With 503 Google sends the notice again, so none is lost.
- The function waits for the check before it answers. Go-live step for MAIN: set the wait of the Pub/Sub subscription to 60 seconds.
- As before a notice is never believed: only its purchase token is used.

## D8. Each phone reads its own switch

Today's code does this. A new test keeps it: `planOnThisPhone('ios', …)` gives the same answer for both values of the Android switch,
and `planOnThisPhone('android', …)` for both values of the iPhone switch; the only files that read `MEMBER_PAYMENTS_LIVE` or
`IPHONE_PAYMENTS_LIVE` are the ones listed in the test.

## Database file 0229 (not live before its own yes)

`supabase/migrations/0229_plus_buyers.sql`, after 0124, 0128 and 0228. Additive:
- tables `plus_buyers`, `plus_open_checks` (RLS on, no rights for anybody but the server);
- `plus_check_start(uuid)`;
- a 14-argument `plus_purchase_save` (`…, p_signed_at timestamptz, p_buyer_tag uuid`); the 13-argument and the 10-argument forms call it
  with null, so the function that is live today goes on;
- `_plus_rows_go_with_copy`: the body of 0228 with one more delete (`plus_buyers`);
- `keep_rules` rows: `plus_buyers` 'linked', `plus_open_checks` 'config'.
Undo stands in the file. Order at go-live: the database file first, then the function.

## Who sees what

| Role or state (buying on) | Sees | Can do |
|---|---|---|
| Never paid, signed in | the 3 plans with prices | buy |
| Paid with this account | "You have MettleUp Plus", no buy buttons | use every feature on any phone |
| Paid, store slow or offline | the same as paid | the same |
| Signed in to another account on the same Google account | the line of D4 | "Write to us", "I already paid", sign in to the other account |
| Not signed in, this Google account paid | Plus, from the store's answer | everything |
| Payment waits | "Your payment is still waiting at Google Play…" | wait |
| Gym member, staff, gift for life | Plus is free for them, no buy part | as today |
| Today, buying off | nothing new | as today |
| Gym owner, staff, trainer, HQ | nothing | nothing |

## Other side

| Action | Who must know | What their screen shows | How | How fast |
|---|---|---|---|---|
| A member pays | our server | no screen | the app's check and Google's notice | 10 seconds |
| A member pays on phone 1 | the same member on phone 2 | Plus open | phone 2 asks the server | at app start, or 1 hour in use |
| Google gives money back | the member | Plus closes, the free part stays | Google's notice, then the app's check | at app start, or 1 hour in use |
| Second account taps "I already paid" | the member of that account | the line of D4 | at once in the app | 8 seconds at most |
| "Write to us" | the MettleUp team | the message in HQ, as every message | the present Help and feedback way | at once |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `runCheck` (playBilling.ts) | the app start | still works: sign-in not known | f462PlusStays.test.ts, the test "app start before the data is ready" |
| `runCheck` (playBilling.ts) | the app comes to the front | still works: a refund | f462PlusStays.test.ts (the app comes to the front and asks again), r870-check.test.ts |
| `runCheck` (playBilling.ts) | the Plan page opens | still works: a waiting payment | r633-review.test.ts, r870-page.test.ts |
| `restore` (playBilling.ts) | "I already paid" and "Restore purchases" | Never paid, the store is silent | r870-buy.test.ts, iPhone flow plus-restore |
| `buy` (playBilling.ts) | the made-up store of test builds | still works: test builds | uat-rel-r461-plus.yaml, r870-buy.test.ts |
| native `buy`, Android and iPhone | the same call on the other phone | still works: buying on iPhone | iPhone flows plus-sub-buy, plus-monthly, plus-yearly, plus-lifetime, plus-restore |
| plus.tsx | the free month pop-ups | still works: the Plan page with buying off | plusPagesOpen.test.ts, uat-rel-r461-plus.yaml (free month pop-ups) |
| plus.tsx | the locked pop-ups | still works: the Plan page with buying off | uat-rel-r461-plus.yaml (locked pop-ups) |
| plus.tsx | the PLUS mark on the Workout tab | still works: the Plan page with buying off | uat-rel-r461-plus.yaml |
| planWords.ts | the iPhone words | still works: the iPhone words | r899-words.test.ts |
| `plus_purchase_save` | Apple purchases | still works: the older calls | supabase/tests/0128_plus_purchases_apple.sql |
| `plus_purchase_save` | the server function of today | still works: the older calls | supabase/tests/0229_plus_buyers.sql (the 10-argument call of the server function) |
| `plus_account_best` | another phone of the account | still works: another phone | supabase/tests/0128_plus_purchases_apple.sql, 0229_plus_buyers.sql |
| `_plus_rows_go_with_copy` | delete my account | The account code goes with the account | supabase/tests/0229_plus_buyers.sql |
| `_plus_rows_go_with_copy` | the gift for life | The account code goes with the account | supabase/tests/0228_plus_for_life.sql |
| `_plus_rows_go_with_copy` | the free month of the account | The account code goes with the account | supabase/tests/0229_plus_buyers.sql |
| data map | the check of the data map in the cloud | still works: the lists of the server | ci.yml, job of the data map |
| access lists | the check of rights in the cloud | still works: the lists of the server | supabase/tests/security.sql, uat_access_matrix.sql (rights) |
| `memberAccessNow` (reads the phone record) | the watch lock | still works: Plus on the watch | r633-plan.test.ts |
| `memberAccessNow` (reads the phone record) | the charts | still works: Plus on the watch | r633-limits.test.ts (charts) |
| `memberAccessNow` (reads the phone record) | the suggested weights | still works: Plus on the watch | r633-limits.test.ts (suggested weights) |

Android and iPhone: the same code and the same server; only the name of the store and the call that carries the buyer code differ.

Source of truth: the server's row, when the server answers; else the store on the phone. The phone asks at the start, when the app
comes to the front (at most one time an hour), when the Plan page opens, after a purchase and after a sign-in or sign-out.

## Handoffs

- MAIN, START.md step 5: no `?rtdn=` secret; Pub/Sub push with a signed token, address `…/plus-check?google=1`, the two settings
  `RTDN_PUSH_EMAIL` and `RTDN_AUDIENCE`, wait time 60 seconds. Step 6: database file 0229 before the function.
- Websites, step 7: the privacy text says "Google gets a random code that stands for your MettleUp account".
- Admin: R-702 item 18b, 4 faults in pay links of gyms.
- MAIN: the 2 points under "NOT in this plan" need Aakash's yes before "payments live".

## Not proven by this change

A real payment. Google's own answers with the buyer code can be read only with the products in Google Play and a test buyer
(START.md step 8). The tests here use Google's written form of the answers.
