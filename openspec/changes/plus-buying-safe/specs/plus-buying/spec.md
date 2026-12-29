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

#### Scenario: still works: sign-in not known
- **WHEN** the sign-in ended and the phone is offline, or the phone's data does not open
- **THEN** the kept Plus record stays as it is

#### Scenario: still works: prices
- **WHEN** Google Play gives no price words
- **THEN** the buttons show 149, 999 and 2,499 rupees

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

#### Scenario: A phone with no store
- **WHEN** a phone has no Google Play part and the server answers "owns nothing"
- **THEN** the answer is "nothing", as today

### Requirement: A failed save is no answer
The server SHALL never tell a phone "you own Plus" for a purchase that it could not save.

#### Scenario: The database is away while a purchase is checked
- **WHEN** Google says the purchase is paid and our database gives an error
- **THEN** the server answers "unclear", the phone uses its store's own answer, and Plus is open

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
- **THEN** the page "Help and feedback" opens, and Back returns to the Plan page

#### Scenario: Both accounts have a purchase
- **WHEN** account B has its own paid Plus and this Google account also has a purchase of account A
- **THEN** B has Plus and the line does not show

#### Scenario: Nobody is signed in
- **WHEN** nobody is signed in and the purchase belongs to an account
- **THEN** the phone uses its store's answer and Plus is open, as today

#### Scenario: The answer names nobody
- **WHEN** the server says that a purchase belongs to another account
- **THEN** the answer holds no account id, name, number, mail or purchase token

### Requirement: An unpaid change of plan changes nothing
The server SHALL close the old purchase only when the new one is paid.

#### Scenario: A change of plan that is never paid
- **WHEN** a member starts a change of plan, the payment waits and is then cancelled
- **THEN** the old paid plan stays open on every phone of the account

#### Scenario: A paid change of plan
- **WHEN** the new plan is paid
- **THEN** the old purchase is closed and the new plan counts

### Requirement: A limit for checks
The server SHALL stop asking the store for one account after 60 checks in one clock hour, and for all checks without a sign-in together after 3,000.

#### Scenario: Too many checks of one account
- **WHEN** one account asks for the 61st time in one hour
- **THEN** the server asks Google nothing and answers "busy", and Plus on the phone stays as the store says

#### Scenario: The limit itself fails
- **WHEN** the count cannot be read or saved
- **THEN** the check goes on

#### Scenario: No phone address is kept
- **WHEN** a phone with no sign-in asks
- **THEN** the server keeps only one number for all of them together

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
- **THEN** each word is the same as before, and the only new word is the button "Write to us"

#### Scenario: still works: the older calls
- **WHEN** the server function that is live today saves a purchase after the new database file ran
- **THEN** it saves as before

#### Scenario: still works: the lists of the server
- **WHEN** the new tables are there
- **THEN** no member, gym or visitor can read or change them, and each list of tables and data names them

#### Scenario: still works: Plus on the watch
- **WHEN** the Plus record stays or goes by the rules above
- **THEN** the watch, the charts and the suggested weights follow it as before
