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
| owns nothing | no answer, record `by` this account, still open | kept | owned (as today) |
| **owns nothing** | **no answer**, record `by` this account that is over | kept | **unknown**: nobody knows if the plan goes on |
| owns nothing, a payment waits | no answer | removed | pending (as today) |
| **owns nothing** | **no answer**, somebody is signed in or the sign-in is not known, no record | none | **unknown** (today: none) |
| owns nothing | not asked: nobody is signed in | removed | none (as today) |
| no answer | no answer | kept | unknown |

- "No answer" of the server is: away, `UNCLEAR` or `BUSY`.
- Each Android build has the store part, so a phone without Google Play counts as "store: no answer". It has nothing to buy with.
- A kept record with `by` null stays at most 7 days after its last check day while the server answers "owns nothing" to a signed-in
  account. Such a record is known only from this phone's store, and one good check ends the doubt. The present ends stay too:
  35 days for a plan with no known end, 180 days for life.
- **"unknown" always asks again.** Today only `followOwned` starts the repeats. New: `checkOwned` tells its listeners each answer
  (`onOwnedAnswer(cb)`, gives back the way to stop). planSync listens (set where `onLatePurchase` is set) and starts `retryOwnedLater`
  for 'unknown'. So the repeats also start after a purchase, on the Plan page and after "I already paid". The Plan page listens too, so
  what it shows follows each check, also a repeat in the background.
- The server says which store sold the best purchase (`store`: 'google' or 'apple'), and the phone keeps it in the record. Without it
  (an older server) the phone's own store counts, as today.
- A row of the phone that the server cannot read (a token too long, or more than 5 rows) counts as "store trouble": `UNCLEAR`, never
  "owns nothing".
- After 5 repeats with no answer the app waits the usual hour (today: 1 minute at each return to the app). A purchase starts the
  repeats anew.
- **iPhone, Ask to Buy.** Apple's list never names a purchase that waits for a parent. So the phone keeps the moment (`askedAt` in the plan
  record) when a purchase answers 'pending'. For 24 hours, the life of such a request at Apple, a check that finds nothing says 'pending'
  and not 'none'. The note goes when Plus is there, or when Apple says "bought". Other news of Apple is about another purchase.
- A purchase of the store whose text is too long to send makes the store's answer "no answer", never "owns nothing".
- **The page never sells while it does not know.** `check === 'unknown'` shows `W.notChecked` and the button "Try again"
  (testID plus-check-again), and no buy button. Reason: a member who paid on another phone would pay a second time.
  "Try again" runs `checkOwned(true)`. A late answer still counts, as built.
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
- `buy()` reads the sign-in only when it has a code, and waits at most 1 second for it. No answer = no code. The store's window
  never waits longer.
- Android: `BillingFlowParams.Builder.setObfuscatedAccountId(tag)`. Google allows 64 characters and forbids readable personal data;
  a random uuid has 36 and says nothing. iPhone: `Product.PurchaseOption.appAccountToken(uuid)`.
- Google sends it back. **Fresh code** (of this purchase): subscriptions `externalAccountIdentifiers.obfuscatedExternalAccountId`,
  one-time products `obfuscatedExternalAccountId`, Apple `appAccountToken`. **Old code** (of the plan before): for a plan started again in
  the Play Store app `outOfAppPurchaseContext.expiredExternalAccountIdentifiers.obfuscatedExternalAccountId`.
- **Old purchase:** `linkedPurchaseToken`, else `outOfAppPurchaseContext.expiredPurchaseToken`. It goes as `p_replaces`.

The owner of a purchase, in this order:
1. the account already on the row (one exception for Apple, below);
2. the account of the fresh code;
3. the account that owns the old purchase now;
4. the account of the old code;
5. the account that asks.

Rule 3 stands before rule 4, so a purchase that the team moved by hand stays moved when the plan starts again.

**The exception for Apple.** Apple keeps one number (`originalTransactionId`) when somebody subscribes again, so we keep one row for
it. The row changes its account only when all of this is true: the kept row is over (state ended or refunded, or its end is past), the new
transaction is active and signed later. Then the moment of the purchase decides (`p_bought_at` = Apple's `purchaseDate`; null when
`transactionReason` is not PURCHASE):
- **Bought after the kept row was signed** = a person paid anew (also when a plan starts again): the account of the fresh code, else the
  account that asks. Nobody asks and there is no known code: the row has no account until the next account asks. A move by hand counts no
  more, because somebody paid anew.
- **Else** nobody paid anew: Apple renewed it by itself, gives extra days (billing grace), or took a refund back. Apple then sends the same
  first month again, and that one says PURCHASE for good; so the word alone is not enough, and the moment is compared. A row that the team
  moved stays. Else the account of the fresh code, else the present one. The account that asks gets nothing.

Apple's word about an older month (its end is before the kept end) changes nothing while the kept row runs: neither a refund, nor a
phone's copy that says "ended" because it does not know the extra days. The refund of a month that is over never makes a payment look
old that was signed before the refund: the row keeps its `signed_at`.

The database says with `runs` if the kept row opens Plus now. When it runs and the phone's copy does not, the kept row answers: Plus for
its account, "another account" for another one, and "unclear" when the row has no account (the phone then uses its store's own answer).
A Google plan that starts again has a new purchase token, so it has a new row and needs no exception.

A code of a deleted account is not in the table any more, so the next rule decides. The person can start again.

**The old code is there only until the purchase is confirmed** (Google, read 29 Dec 2026: "This field will be removed after you
acknowledge the subscription"). So:
- the server saves first, then confirms, then saves "confirmed". When the save fails it does not confirm;
- the phone does not confirm inside `ownedTokens` any more. The native part keeps the unconfirmed purchases of that answer, and a new
  native call `acknowledgeOwned(all)` confirms them. `runCheck` calls it at the end of each check: `all` = true after a good answer of the
  server, or when nobody is signed in (then there is no code to lose); else false, and then only purchases older than 1 day are confirmed.
  An answer with `trouble: true` (Plus is open by one purchase, another one was not read or not kept) counts as not good. Google gives the money back after 3 days without a
  confirmation, so a server that is away for a day never costs a member the plan. The purchase window itself confirms as today, because a
  purchase made in the app has its fresh code. A message of Google that comes when no window waits is not confirmed there: the check that
  follows does it.
- **A deleted account stays deleted.** When a notice comes (nobody asks), the purchase has a code that no account has (a purchase with
  no code names nobody; its row holds no account, as today), there is no kept row
  and no known old purchase, then nothing is saved.
- Why not a hash of the account id: the server could not find the account from the hash without a table, so the table is needed
  in both ways, and a random code gives nothing away.

| Case | Owner today | Owner after |
|---|---|---|
| A pays, A's app asks | A | A |
| A pays, Google's notice comes first, B asks first | B | A |
| A pays, the app closes, B signs in on the same phone | B | A |
| A's plan is started again in the Play Store | who asks first | A |
| A's purchase was moved to B by hand, and starts again in the Play Store | who asks first | B |
| iPhone: A's plan ended, B buys on the same Apple Account | A (B paid) | B |
| iPhone: A's plan ended, B pays with no code and asks | A (B paid) | B |
| iPhone: the same, and Apple's notice comes before B asks | A (B paid) | nobody, then B |
| iPhone: A's plan ended and renews late with no code, B asks | A | A |
| iPhone: the team moved A's plan to B, it ended, and C buys with C's code | B | C |
| iPhone: A paid with no code, the first renewal fails, Apple gives extra days, B asks | B or nobody | A |
| iPhone: the same on a plan that the team moved to B | A | B |
| iPhone: the team moved A's plan to B, and it renews late with A's code | B | B |
| iPhone: A's plan runs, an older copy with B's code comes | A | A |
| A deleted the account, Google's notice of the running plan comes | a row with no account | no row |
| Nobody signed in pays, then A signs in | A | A |
| A deletes the account, B asks | B | B |

## D4. "Belongs to another account", and the states of the page

`purchaseFor` stays. When a purchase that opens Plus is `notYours`, and nothing else is owned, the server answers
`{ ok: true, owned: null, other: true, help: "1a2b3c4d-9f8e7d6c", … }`. `help` = the first 8 letters of the asking account's own code and
the first 8 letters of the purchase's `token_hash`. Trouble with the store still answers `UNCLEAR` first. Nothing about the other account
goes out (no name, number, mail or code), and no purchase token. Nobody signed in: `UNCLEAR`, as today.

The phone: `serverOwned` gives `'other'`; `OwnedCheck` and `BuyResult` get `'other'`; `helpCode()` gives the last `help`.

**A payment that waits on another phone.** The server keeps a waiting purchase with its account. New function
`plus_account_waits(p_user)`: true when this account has a row with state 'pending' that is at most 4 days old (Google gives a slow payment
up to 3 days). With nothing owned the answer then has `waiting: true`, and the check answers 'pending'. When this phone's own store has no
waiting payment, the page shows `W.waitingElsewhere`: "A payment for MettleUp Plus is still waiting. Plus opens when it goes through."

`buyOutcome('owned', false, true)` = `'other'`. `'unclear'` with other stays `'checking'`: money may have moved.

The page (`check`), with buying on and Plus not open. Only 'none' shows the buy buttons:

| check | Shows | Set by |
|---|---|---|
| asking | "Checking…" (as built) | the page opens |
| pending | the waiting line (as built), or `W.waitingElsewhere` | a check, a purchase, **"I already paid"** |
| **unclear** | `W.unclear` ("We are checking your payment…") + "Try again" | a purchase that answers 'checking' |
| **unknown** | `W.notChecked` + "Try again" | a check with no answer |
| **other** | the line below + "Write to us" | a check, a purchase, "I already paid" |
| none | the 3 buy buttons | a check |

A check in the background that gets no answer takes the buttons away too ('none' becomes 'unknown'): somebody else can be signed in now.
The other lines stay until there is an answer.

- `restore()` can return 'pending' and 'other'. Today a waiting payment comes back as "none", and the buttons show again.
- While "I already paid" works, its button says `W.checking` and cannot be tapped again (usually 1 or 2 seconds; each wait has its
  own end of 8 seconds, so about 1 minute at the very worst).
- Android line for 'other': "This Google account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or write
  to us from Settings > Help." The iPhone line is in the code since R-899 and is not changed.
- New words, both phones, `W.notChecked`: "We could not check if you already have MettleUp Plus. Try again before you buy, so you do
  not pay two times." Button: "Try again".
- "Write to us" opens `/settings/feedback?plus=<help>`. The box starts with "My MettleUp Plus is on another MettleUp account. My code is
  1a2b3c4d-9f8e7d6c." The member can change it. The page takes the text only when `plus` has this form.

**The team moves a purchase by hand** (rare; each move is a live change with Aakash's yes):
1. Read the message. Its code names the asking account (first part) and the purchase (second part).
2. Ask the member only for the order number and the day of the payment (never a picture of the receipt: it can show a name, a mail and how
   the person paid). Look the order up in Play Console or App Store Connect: product and day must fit the row.
3. Look: `select count(*) from plus_buyers where tag::text like '<first>%'` and
   `select count(*) from plus_purchases where token_hash like '<second>%'`. Both must say 1.
4. `update plus_purchases set moved_at = now(), user_id = (select user_id from plus_buyers where tag::text like '<first>%') where token_hash like '<second>%'`.
5. The member taps "Try again" or opens the app: Plus is open. The account before loses Plus at its next check, and reads the line for
   "another account". Tell the member this before the move.

## D5. An unpaid change of plan

`plus_purchase_save` marks the old purchase "replaced" only when the new one is `active`. A waiting, ended or unknown new purchase
leaves the old one alone. The rest of the rule stays: a refunded row stays refunded, a replaced row stays replaced.

## D6. How often the server asks the stores

`plus_check_start(p_user uuid)` returns `{ allowed, tag }` and counts, before any call to Google or Apple. A signed-in account: 60 checks
in one clock hour. One statement does it, so two first checks at the same moment meet on one row:

    insert into plus_buyers as b (user_id) values (p_user)          -- hour = this hour, asked = 1 by default
    on conflict (user_id) do update set
      asked = case when b.hour = date_trunc('hour', now()) then least(b.asked, 60) + 1 else 1 end,
      hour = date_trunc('hour', now())
    returning tag, asked;                                            -- allowed = asked <= 60

- Refused asks count too, but the number stops at 61.
- `p_user` null = `{ allowed: true, tag: null }` and no row. There is no limit for phones without a sign-in: with one shared number a
  stranger could use it up for everybody, and an address of a phone is personal data that we do not keep. One ask holds at most the
  number of tokens that `readStoreAsks` takes, as today.
- Over the limit the answer is `{ error: 'BUSY' }`. The phone reads it as "no answer", so Plus stays as the store says.
- An error of the limit itself lets the check go on. A limit never closes Plus.
- Why 60: one time an hour, at each app start, when the page opens, after a purchase, and 5 repeats after "no answer".

## D7. Google's notices

- Address: `?google=1`. The secret `RTDN_SECRET` and `?rtdn=` go away.
- New file `push.ts` (pure): checks the token in the header `Authorization: Bearer …`: RS256, a key of
  `https://www.googleapis.com/oauth2/v3/certs`, `iss` `https://accounts.google.com` or `accounts.google.com`, `aud` = `RTDN_AUDIENCE`,
  `email` = `RTDN_PUSH_EMAIL`, `email_verified` true, not ended (60 seconds of play).
- The keys are kept in memory for 1 hour. The function asks Google for them at most one time a minute, also after an ask that failed, so
  false notices never make it ask more.
- Answers, in this order: one of the 2 settings missing 404; token wrong 401; keys not readable 503; notice not readable, or a test
  notice, 200 with a log line (sending it again cannot help); no database key or no Google key 503; Google away (network, 401, 403,
  429, 5xx) 503; Google answers 400, or gives a state that we do not know, 200 with a log line; the save fails 503; else 200.
  With 503 Google sends the notice again, so none is lost while we repair a wrong right (403).
- The function waits for the check before it answers. Go-live step for MAIN: set the wait of the Pub/Sub subscription to 60 seconds.
- As before a notice is never believed: only its purchase token is used.

## D8. Each phone reads its own switch

Today's code does this. A new test keeps it: `planOnThisPhone('ios', …)` gives the same answer for both values of the Android switch,
and `planOnThisPhone('android', …)` for both values of the iPhone switch. The test also asks each place of the app that reads a switch
(Plan page, Plan row, pill, gym card, lock pop-up, words, store) with the other phone's switch off and on: the answer stays the same.

## D9. "Delete my account" says that the store goes on

iPhone has this line since R-899, but only in Settings, Backup and restore. New: both places that delete the account say it (AccountCard.tsx,
and DataCard.tsx "Erase all data", "Delete my account"), on both phones, and the words follow the store that sold the plan, not the phone.
Rule: buying is on, and the kept record is a monthly or yearly plan. New words for a plan from Google: "Deleting your account does not stop
your Google Play subscription. Cancel it in Google Play, or Google keeps charging you." Apple's line stays as it is.

## Database file 0229 (not live before its own yes)

`supabase/migrations/0229_plus_buyers.sql`, after 0124, 0128 and 0228 (live since 29 Dec 2026, 20:19). Additive:
- first line of work: the file stops with an error when the table `member_plus_life` is missing. Else "Delete my account" would fail
  for every member, because the new delete rule names that table;
- table `plus_buyers` (RLS on, no rights for anybody but the server);
- a column `moved_at` on `plus_purchases` (empty; the team sets it when it moves a purchase by hand);
- `plus_check_start(uuid)` and `plus_account_waits(uuid)`;
- a 16-argument `plus_purchase_save` (`…, p_signed_at timestamptz, p_buyer_tag uuid, p_old_tag uuid, p_bought_at timestamptz`); the 13-argument and the
  10-argument forms call it with null, so the function that is live today goes on;
- `_plus_rows_go_with_copy`: the body of 0228 with one more delete (`plus_buyers`). The head of the file and one line in 0228 say: never
  run 0228 or its undo after 0229, because that takes the new delete out again;
- `keep_rules` row: `plus_buyers` 'linked'.
Undo stands in the file (it puts the 0228 body back). Order at go-live: the database file first, then the function.

## Who sees what

| Role or state (buying on) | Sees | Can do |
|---|---|---|
| Never paid, signed in | the 3 plans with prices | buy |
| Paid with this account | "You have MettleUp Plus", no buy buttons | use every feature on any phone |
| Paid, store slow or offline | the same as paid | the same |
| Signed in to another account on the same Google account | the line of D4 | "Write to us", "I already paid", sign in to the other account |
| Not signed in, this Google account paid | Plus, from the store's answer | everything |
| Payment waits, also after "I already paid" | "Your payment is still waiting at Google Play…", no buy buttons | wait |
| Payment with no clear end | "We are checking your payment…", no buy buttons | "Try again" |
| Signed in, our server or the store gives no answer, no Plus known | "We could not check…", no buy buttons | "Try again" |
| Deletes the account with a running Google plan | the line of D9 in the question | cancel in Google Play |
| Gym member, staff, gift for life | Plus is free for them, no buy part | as today |
| Today, buying off | nothing new | as today |
| Gym owner, staff, trainer, HQ | nothing | nothing |

## Other side

| Action | Who must know | What their screen shows | How | How fast |
|---|---|---|---|---|
| A member pays | our server | no screen | the app's check and Google's notice | 10 seconds |
| A member pays on phone 1 | the same member on phone 2 | Plus open | phone 2 asks the server | at app start, or when the app comes to the front (at most one time an hour) |
| A payment waits on phone 1 | the same member on phone 2 | "A payment for MettleUp Plus is still waiting…", no buy buttons | phone 2 asks the server | when the Plan page opens |
| The team moves a purchase by hand | the account before | Plus closes, "belongs to another MettleUp account" | its next check; the member was told before | at app start |
| Google gives money back | the member | Plus closes, the free part stays | Google's notice, then the app's check | at app start, or when the app comes to the front (at most one time an hour) |
| Second account taps "I already paid" | the member of that account | the line of D4 | at once in the app | 1 or 2 seconds, 1 minute at the very worst |
| "Write to us" | the MettleUp team | the message in HQ, as every message | the present Help and feedback way | at once |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `runCheck` (playBilling.ts) | the app start | still works: sign-in not known | f462PlusStays.test.ts, the test "app start before the data is ready" |
| `runCheck` (playBilling.ts) | the app comes to the front | still works: a refund | f462PlusStays.test.ts (the app comes to the front and asks again), r870-check.test.ts |
| `runCheck` (playBilling.ts) | the Plan page opens | still works: a waiting payment | r633-review.test.ts, r870-page.test.ts |
| `restore` (playBilling.ts) | "I already paid" and "Restore purchases" | Never paid, the store is silent | r870-buy.test.ts, iPhone flow plus-restore |
| `checkOwned` (playBilling.ts) | the repeats of planSync | No answer after a purchase is asked again | r870-check.test.ts, f462PlusStays.test.ts (the repeats of planSync stop after 5 times in a row) |
| `ownedTokens` (Android) | the confirming of a purchase | A plan started again in the Play Store | r870-buy.test.ts (the confirming of a purchase: each check ends with acknowledgeOwned) |
| feedback.tsx | the Help and feedback page of everybody | still works: the feedback page | r870-page.test.ts (opened without the word: the box is empty) |
| `deleteAccountBody` (accountWords.ts) | iPhone and Plus for life | still works: the delete question | r899-words.test.ts, r870-page.test.ts (the delete question on iPhone, and for Plus for life) |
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
  `RTDN_PUSH_EMAIL` and `RTDN_AUDIENCE`, wait time 60 seconds. Step 6: database file 0229 (after 0228) before the function, and
  the function goes up with `verify_jwt` off, because Google's and Apple's notices carry no key of Supabase.
- Websites, step 7: the privacy text says "Google Play and Apple get a random code that stands for your MettleUp account".
- Websites, before "payments live", in the terms, both privacy notices (English and Hindi), the "What it gets" cells of Google and Apple,
  the page delete-account.html and the help article about Plus:
  - who owns a purchase: "the account that was signed in when you paid; if we do not know it, the first account that used it"
    (today: "that first used it");
  - what we keep for each account that asks: a random code, the hour of the last check and a number;
  - "Delete my account does not stop a plan in Google Play or Apple";
  - the article: how to buy, refunds, another account, and iPhone.
- MAIN, before "payments live": the forms "Data safety" (Google) and "App privacy" (Apple): the code for the store; one real check of a
  signed-in account must answer before the switch goes on (without Google's key no signed-in member can buy, because the page never sells
  while it does not know); the gift for life needs a line for a member who also pays a plan (as for a gym that gives Plus).
- MAIN: for Aakash's list "payments live": the new words of this change (the line for another account, "Write to us", "We could not
  check…", "Try again", the Google line in "Delete my account").
- Admin: R-702 item 18b, 4 faults in pay links of gyms.
- MAIN: the 2 points under "NOT in this plan" need Aakash's yes before "payments live".

## Not proven by this change

A real payment. That Apple keeps one number for a plan that starts again is the known way of StoreKit; the rule of D3 is also
right when a new number comes. Google's own answers with the buyer code can be read only with the products in Google Play and a test buyer
(START.md step 8). The tests here use Google's written form of the answers.
