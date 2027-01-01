# plus-buying

How the member app and our server know who has MettleUp Plus from a purchase. All of it works only when buying is on. "Store" =
Google Play on Android, Apple on iPhone.

## ADDED Requirements

### Requirement: Who has Plus from a purchase (today)
The app SHALL ask the store and our server what the account owns, at the start, when the app comes to the front (at most one time an
hour), when the Plan page opens, after a purchase, and after a sign-in or sign-out. The server's answer SHALL win over the store's
answer. A server that is away SHALL never close Plus of a paying member.

#### Scenario: still works: another phone
- **WHEN** a member who paid on phone 1 signs in on phone 2, which has no purchase in its store
- **THEN** Plus is open on phone 2 after the first check

#### Scenario: still works: a refund
- **WHEN** Google gave the money back and the store answers that nothing is owned
- **THEN** Plus closes at the next check, also for the plan for life

#### Scenario: still works: a waiting payment
- **WHEN** a payment waits at Google Play
- **THEN** the Plan page says "Your payment is still waiting at Google Play. MettleUp Plus opens when it goes through." and shows no buy button

#### Scenario: "I already paid" while a payment waits
- **WHEN** a payment waits at Google Play and the member taps "I already paid"
- **THEN** the page says the same words, shows no buy button, and never says "This Google account has no MettleUp Plus."

#### Scenario: still works: sign-in not known
- **WHEN** the sign-in ended and the phone is offline, or the phone's data does not open
- **THEN** the kept Plus record stays as it is

#### Scenario: still works: prices
- **WHEN** Google Play gives no price words
- **THEN** the buttons show 99 rupees a month, 599 rupees a year and 2,499 rupees once, for life

### Requirement: Store answer and server answer together
A store that gives no answer SHALL never be read as "owns nothing".

#### Scenario: Paid on this phone, the store is silent, the server knows nothing
- **WHEN** a signed-in member has a Plus record from this phone's store, the store does not answer in 8 seconds, and the server answers "owns nothing"
- **THEN** Plus stays open, the record is not changed, and the app asks again within some minutes

#### Scenario: Paid with this account, the store is silent, the server says it ended
- **WHEN** the Plus record was checked by the server for this account, the store does not answer, and the server answers "owns nothing"
- **THEN** Plus closes, and the app asks again within some minutes

#### Scenario: The silent store right after a payment
- **WHEN** a member just paid, and the check after the payment gets no answer from the store and "owns nothing" from the server
- **THEN** Plus stays open

#### Scenario: Never paid, the store is silent
- **WHEN** a member with no Plus record taps "I already paid" and the store does not answer
- **THEN** the app says "Google Play is not available right now. Try again later." and never says "This Google account has no MettleUp Plus."

#### Scenario: The store answers and nothing is owned
- **WHEN** the store answers with an empty list and the server answers "owns nothing"
- **THEN** the Plus record goes away and the buy buttons show

#### Scenario: A kept record ends by itself
- **WHEN** the store stays silent for more than 35 days (180 days for the plan for life) after the last good check
- **THEN** Plus closes

#### Scenario: A record known only from this phone ends after a week
- **WHEN** a signed-in member's Plus record came only from this phone's store, and for more than 7 days the store is silent and the server answers "owns nothing"
- **THEN** Plus closes

#### Scenario: An Android phone without Google Play
- **WHEN** a phone has no Google Play and the server answers "owns nothing"
- **THEN** the page shows no buy button, and after 5 repeats the app asks at most one time an hour

### Requirement: The page never sells while it does not know
The Plan page SHALL show buy buttons only when the store and, for a signed-in account, our server answered that nothing is owned.

#### Scenario: Our server is away and nothing is known
- **WHEN** a signed-in member who paid on another phone opens the Plan page, this phone's store has no purchase, and our server gives no answer
- **THEN** the page says "We could not check if you already have MettleUp Plus. Try again before you buy, so you do not pay two times.", shows "Try again", and shows no buy button

#### Scenario: iPhone, a purchase that waits for a parent
- **WHEN** the buyer's iPhone asks a parent first (Ask to Buy), and a check finds no purchase within 24 hours
- **THEN** the page says that the payment waits, and shows no buy button; after 24 hours with no answer of the parent the buttons come back

#### Scenario: A plan that is over, and our server is away
- **WHEN** the kept plan of this account is over, the store has no purchase, and our server gives no answer
- **THEN** the page says "We could not check…" and shows no buy button

#### Scenario: A check in the background gets no answer
- **WHEN** the page shows the buy buttons and a later check gets no answer
- **THEN** the buttons go, and the page says "We could not check…"

#### Scenario: Try again gets an answer
- **WHEN** the member taps "Try again" and the server answers
- **THEN** the page shows Plus, the buy buttons, the waiting line or the line of the other account, by that answer

#### Scenario: Nobody signed in can still buy
- **WHEN** nobody is signed in and the store answers that nothing is owned
- **THEN** the 3 buy buttons show, also when our server is away

#### Scenario: A payment with no clear end
- **WHEN** the store does not say how a payment ended
- **THEN** the page says that we are checking the payment, shows "Try again" and no buy button, until a check gives an answer

#### Scenario: No answer after a purchase is asked again
- **WHEN** a check after a purchase, on the Plan page or after "I already paid" gets no answer
- **THEN** the app asks again by itself after about 1 minute, at most 5 times

#### Scenario: A purchase after the last repeat
- **WHEN** the 5 repeats are over, the member buys, and the check after it gets no answer
- **THEN** the app asks again up to 5 times

#### Scenario: "I already paid" shows that it works
- **WHEN** the member taps "I already paid" and the answer takes some seconds
- **THEN** the button says that the app is checking, and a second tap does nothing

#### Scenario: A payment waits on another phone
- **WHEN** a payment of this account waits on phone 1 for at most 4 days, and the member opens the Plan page on phone 2
- **THEN** the page says "A payment for MettleUp Plus is still waiting. Plus opens when it goes through." and shows no buy button

#### Scenario: The page follows a check in the background
- **WHEN** the page shows "We could not check…" and a repeat in the background gets an answer
- **THEN** the page shows that answer with no tap

### Requirement: A failed save is no answer
The server SHALL never tell a phone "you own Plus" for a purchase that it could not save.

#### Scenario: The database is away while a purchase is checked
- **WHEN** Google says the purchase is paid and our database gives an error
- **THEN** the server answers "unclear", the phone uses its store's own answer, and Plus is open

#### Scenario: A purchase from Apple that cannot be kept
- **WHEN** Apple's transaction has no number, or a purchase of the phone is too long for the server to read
- **THEN** the server answers "unclear", never "you own Plus"

### Requirement: Plus goes to the account that paid
A purchase SHALL carry a random code of the signed-in account to the store, and the server SHALL give the purchase to the account of that
code.

#### Scenario: Google's notice comes before the app asks
- **WHEN** account A pays and Google's notice reaches the server first
- **THEN** the purchase belongs to account A before any phone asked

#### Scenario: Another account asks first
- **WHEN** account A paid with its code, no check of A was made, and account B asks about the same purchase
- **THEN** B gets no Plus, and A gets it at A's next check

#### Scenario: A plan started again in the Play Store
- **WHEN** A's plan ended, A starts it again in the Play Store app, and account B asks first
- **THEN** the new purchase belongs to A

#### Scenario: The save fails before the purchase is confirmed
- **WHEN** a plan is started again in the Play Store and our database gives an error at the first check
- **THEN** neither the server nor the phone confirms the purchase at Google, so the next check still finds the account

#### Scenario: One purchase is kept and another one is not
- **WHEN** the account has two purchases, and our database keeps only one
- **THEN** Plus is open, and the phone confirms at Google only purchases older than 1 day

#### Scenario: Nobody is signed in and a purchase is not confirmed
- **WHEN** nobody is signed in and the store has a paid purchase
- **THEN** the phone confirms it at once

#### Scenario: The server is away for a day
- **WHEN** a purchase is not confirmed and is older than 1 day, and the server still gives no answer
- **THEN** the phone confirms it, so Google does not give the money back

#### Scenario: A purchase that the team moved
- **WHEN** the team moved a purchase from A to B, the plan ends, and it is started again in the Play Store
- **THEN** the new purchase belongs to B

#### Scenario: iPhone, another account buys after the old plan ended
- **WHEN** A's plan on this Apple Account ended and account B, signed in, buys
- **THEN** B has Plus, and the purchase belongs to B

#### Scenario: iPhone, another account buys with no code
- **WHEN** A's plan on this Apple Account ended, and somebody buys while no code was known, and account B asks
- **THEN** the purchase belongs to B

#### Scenario: iPhone, Apple's notice of a purchase with no code comes first
- **WHEN** A's plan ended, somebody buys while no code was known, Apple's notice reaches the server first, and then account B asks
- **THEN** the purchase belongs to B, not to A

#### Scenario: iPhone, a late renewal with no code
- **WHEN** A's plan ended, Apple renews it by itself later with no code, and account B asks
- **THEN** the purchase stays with A

#### Scenario: iPhone, Apple gives extra days after the first month
- **WHEN** A's first month ended, the renewal fails, Apple gives extra days, and account B asks
- **THEN** the purchase stays with A, or with the account that the team moved it to, and Plus stays open there for these days

#### Scenario: iPhone, the money of an older month comes back
- **WHEN** Apple gives the money of an older month back while the plan runs
- **THEN** Plus stays open

#### Scenario: iPhone, somebody buys on a purchase that the team moved
- **WHEN** the team moved a purchase from A to B, it ended, and account C buys with its code
- **THEN** the purchase belongs to C

#### Scenario: iPhone, a purchase that the team moved
- **WHEN** the team moved a purchase from A to B, and it renews after its end with A's code
- **THEN** the purchase stays with B

#### Scenario: A notice after the account was deleted
- **WHEN** account A paid with its code and deleted itself, and Google's notice about its running plan comes
- **THEN** the server saves nothing

#### Scenario: iPhone, a running plan never changes its account
- **WHEN** A's plan is paid up and a transaction with B's code comes
- **THEN** the purchase stays with A

#### Scenario: The payment window opens at once
- **WHEN** a member taps a plan and the phone cannot read the sign-in
- **THEN** the store's window opens after 1 second at most, and no code goes with the purchase

#### Scenario: A changed plan stays with its account
- **WHEN** a new purchase without a code replaces a purchase of account A, and account B asks first
- **THEN** the new purchase belongs to A

#### Scenario: Paid with nobody signed in
- **WHEN** a phone with no MettleUp account pays, and later account A signs in on that phone
- **THEN** Plus is open before and after the sign-in, and the purchase belongs to A

#### Scenario: No code because the server was away
- **WHEN** a signed-in member pays and the app has no code
- **THEN** the payment goes on, and the purchase belongs to the first account that asks

#### Scenario: The code is of the signed-in account only
- **WHEN** the app got a code for account A and account B is signed in at the purchase
- **THEN** no code goes with the purchase

#### Scenario: The account code goes with the account
- **WHEN** account A is deleted, also when its gym sign-in stays
- **THEN** its code and its purchase rows are gone, and an account that asks later can get the purchase

### Requirement: A purchase of another account
The app SHALL say that a purchase belongs to another MettleUp account, and SHALL offer a way out. It SHALL never name that account.

#### Scenario: Another account opens the Plan page
- **WHEN** account B is signed in and this Google account's Plus belongs to account A
- **THEN** the page says "This Google account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or write to us from Settings > Help.", shows "Write to us", and shows no buy button

#### Scenario: Google refuses a second purchase
- **WHEN** account B taps a plan and Google Play says the plan is already owned, and it belongs to account A
- **THEN** the same line shows, and never "We are checking your payment"

#### Scenario: "I already paid" with the other account's purchase
- **WHEN** account B taps "I already paid"
- **THEN** the same line shows

#### Scenario: "Write to us" opens the help page
- **WHEN** a member taps "Write to us"
- **THEN** the page "Help and feedback" opens with "My MettleUp Plus is on another MettleUp account. My code is …" in the box, the member can change it, and Back returns to the Plan page

#### Scenario: still works: the feedback page
- **WHEN** a member opens "Help and feedback" from Settings, or from a link with other words in it
- **THEN** the box is empty, as today

#### Scenario: Both accounts have a purchase
- **WHEN** account B has its own paid Plus and this Google account also has a purchase of account A
- **THEN** B has Plus and the line does not show

#### Scenario: Nobody is signed in
- **WHEN** nobody is signed in and the purchase belongs to an account
- **THEN** the phone uses its store's answer and Plus is open, as today

#### Scenario: The answer names nobody
- **WHEN** the server says that a purchase belongs to another account
- **THEN** the answer holds no account id, name, number, mail or purchase token, only the asker's own code and 8 letters that stand for the purchase

### Requirement: Deleting the account does not hide a running plan

#### Scenario: Delete my account with a running Google plan
- **WHEN** buying is on and a member with a monthly or yearly plan from Google taps "Delete my account", in Backup and restore or in "Erase all data", on any phone
- **THEN** the question also says "Deleting your account does not stop your Google Play subscription. Cancel it in Google Play, or Google keeps charging you."

#### Scenario: Delete my account with a running Apple plan
- **WHEN** the plan is from Apple, on any phone and in both places
- **THEN** the question has Apple's line of today, and never names Google Play

#### Scenario: "Start over on this phone" keeps the account
- **WHEN** a member picks "Start over on this phone"
- **THEN** the question says nothing about the plan, because the account and the plan stay

#### Scenario: still works: the delete question
- **WHEN** a member with no running plan, or any member while buying is off, taps "Delete my account"
- **THEN** the question has the words of today

#### Scenario: The database file runs too early
- **WHEN** the new database file runs where the gift for life is not there
- **THEN** the file stops with an error and changes nothing, so "Delete my account" goes on working

### Requirement: An unpaid change of plan changes nothing
The server SHALL close the old purchase only when the new one is paid.

#### Scenario: A change of plan that is never paid
- **WHEN** a member starts a change of plan, the payment waits and is then cancelled
- **THEN** the old paid plan stays open on every phone of the account

#### Scenario: A paid change of plan
- **WHEN** the new plan is paid
- **THEN** the old purchase is closed and the new plan counts

### Requirement: A limit for checks
The server SHALL stop asking the store for one account after 60 checks in one clock hour.

#### Scenario: Too many checks of one account
- **WHEN** one account asks for the 61st time in one hour
- **THEN** the server asks Google nothing and answers "busy", and Plus on the phone stays as the store says

#### Scenario: The limit itself fails
- **WHEN** the count cannot be read or saved
- **THEN** the check goes on

#### Scenario: Two first checks at the same moment
- **WHEN** two phones of a new account ask at the same moment
- **THEN** both get the same code, and the account has one row

#### Scenario: A phone with no sign-in
- **WHEN** a phone with no sign-in asks
- **THEN** the check goes on as today, and the server keeps nothing about the phone

### Requirement: Only Google can send a notice
The server SHALL take a notice only with Google's signed token for our own address and our own sender.

#### Scenario: A notice from Google
- **WHEN** a notice comes with a good token
- **THEN** the server asks Google about that purchase and keeps the answer

#### Scenario: A notice from somebody else
- **WHEN** a notice has no token, an ended token, a token for another address, of another sender, or with a wrong signature
- **THEN** the server answers 401 and asks Google nothing

#### Scenario: Google or our database is away during a notice
- **WHEN** the check of a good notice gets no answer
- **THEN** the server answers 503, so Google sends the notice again

#### Scenario: Many false notices
- **WHEN** false notices come and Google's keys cannot be read
- **THEN** the server asks Google for the keys at most one time a minute

#### Scenario: A notice that no repeat can help
- **WHEN** Google says that the question about the purchase is wrong, or gives a state that we do not know
- **THEN** the server answers 200, writes a log line and changes nothing

#### Scenario: The old secret address
- **WHEN** a notice comes to the address with the old secret
- **THEN** it is read as a check of a phone with nothing to ask, and no notice is taken

### Requirement: Buying stays off
This change SHALL not turn buying on.

#### Scenario: still works: the Plan page with buying off
- **WHEN** a member opens the Plan page in this version
- **THEN** no price, buy button, "I already paid" or new line shows, and the app asks no store and no check of our server

#### Scenario: still works: test builds
- **WHEN** a test build buys with the made-up store
- **THEN** it works as before and no code is asked

#### Scenario: Each phone reads its own switch
- **WHEN** the Android switch changes
- **THEN** iPhone answers the same as before, and the other way round

### Requirement: Neighbours stay the same

#### Scenario: still works: buying on iPhone
- **WHEN** an iPhone test build buys, restores and ends a plan in Apple's test store
- **THEN** each step works as before

#### Scenario: still works: the iPhone words
- **WHEN** the iPhone Plan page shows its words
- **THEN** each word of today is the same, and the only new words are "Write to us", "Try again", "We could not check if you already have MettleUp Plus. …" and "A payment for MettleUp Plus is still waiting. …"

#### Scenario: still works: the older calls
- **WHEN** the server function that is live today saves a purchase after the new database file ran
- **THEN** it saves as before

#### Scenario: still works: the lists of the server
- **WHEN** the new tables are there
- **THEN** no member, gym or visitor can read or change them, and each list of tables and data names them

#### Scenario: still works: Plus on the watch
- **WHEN** the Plus record stays or goes by the rules above
- **THEN** the watch, the charts and the suggested weights follow it as before
