# Verify: plus-buying-safe

29 Dec 2026, commit c542316a3, fresh agent, did not build it. 85 scenarios: 84 PASS, 0 FAIL, 1 NOT PROVEN (state of 30 Dec 2026, 22:20). Names like 6grace are checks in supabase/tests/0229_plus_buyers.sql; names like r870-check are test files in apps/mobile/test/plan.

30 Dec 2026, commit 4b8b4f6f2, another fresh agent: only the 2 open rows were checked again, with the phone runs. The named phone flows are green, but none of them finishes a purchase, so both rows stayed NOT PROVEN. After it the builder's chat (not a fresh agent) wrote the missing small test for the first row: see that row.

| Scenario | Result | Proof |
|---|---|---|
| still works: another phone | PASS | r870-check "the server says owns: its plan counts, also with a silent store". The function that finds the rows of the account (plus_account_best) is not changed |
| still works: a refund | PASS | r633-verdict "refunded: closed at once"; r870-server "a refund of the plan for life"; f462PlusStays "NEGATIVE: a refund ... still clears". Limit: if Google's notice does not arrive, the server uses its kept row for up to 24 hours (index.ts, RECHECK_MS) |
| still works: a waiting payment | PASS | r870-page "a payment that waits in this store" |
| "I already paid" while a payment waits | PASS | r870-page "I already paid with a payment that waits"; r870-check "a waiting payment: in this store, or on another phone" |
| still works: sign-in not known | PASS | f462PlusStays "app start before the data is ready", "the data never opens", "expired sign-in, offline" |
| still works: prices | PASS | r899-words "play: today's fallback to the approved prices stays on Android" |
| Paid on this phone, the store is silent, the server knows nothing | PASS | r870-check "a silent store and owns nothing: a record of this phone stays"; breaking the line on purpose made it fail |
| Paid with this account, the store is silent, the server says it ended | PASS | r870-check "a record that the server checked for this account goes"; the repeats: "a phone whose store never answers" |
| The silent store right after a payment | PASS | Two tests together, no single test of the whole path: r870-buy "a purchase that went through keeps the store in the record" and r870-check "a record of this phone stays" |
| Never paid, the store is silent | PASS | r870-buy "I already paid: ... no answer" gives "unavailable"; plus.tsx onRestore shows W.noStore for it (read) |
| The store answers and nothing is owned | PASS | r870-check "both answer nothing: the record goes"; r870-page "nothing is owned: the three buttons" |
| A kept record ends by itself | PASS | r633-plan "35 days ... 180 days"; f462PlusStays "Plus is never open for ever" |
| A record known only from this phone ends after a week | PASS | r870-check "the same after 7 days: it goes on day 8"; breaking the line on purpose made it fail |
| An Android phone without Google Play | PASS | r870-check "a phone whose store never answers ... at most 5 repeats, then once an hour"; r870-page "no answer" |
| Our server is away and nothing is known | PASS | r870-check "nothing in the store, no answer, no record"; r870-page "no answer: it says so, with no buy button"; both fail when the code is broken on purpose |
| iPhone, a purchase that waits for a parent | PASS | r870-buy "each check says waiting for 24 hours" and "the parent answers" (other news of Apple keeps the note; fails when the line is broken on purpose); r870-page "the waiting line stays" |
| A plan that is over, and our server is away | PASS | r870-page "a plan of this account that is over, and the server is away" |
| A check in the background gets no answer | PASS | r870-page "the buttons go when a later check in the background gets no answer" |
| Try again gets an answer | PASS | r870-page "Try again asks again and then the buttons come"; the other answers: "a check in the background changes the page" and the tests of each line (same path) |
| Nobody signed in can still buy | PASS | r870-check "nobody signed in: the store alone answers"; the server is not asked at all |
| A payment with no clear end | PASS | r870-page "a purchase with no clear end" |
| No answer after a purchase is asked again | PASS | r870-check "after a check of the Plan page, I already paid or a purchase" |
| A purchase after the last repeat | PASS | r870-check "a purchase after the last repeat: the repeats start anew" |
| "I already paid" shows that it works | PASS | r870-page "I already paid: the button says it works". The second tap is only read, not tested (plus.tsx onRestore: if (busy) return) |
| A payment waits on another phone | PASS | Database run 52579356829, green: 5told, 5old, 5done. The app and server halves pass: r870-page "waits on another phone", r870-server "a waiting payment of the account is told" |
| The page follows a check in the background | PASS | r870-page "a check in the background changes the page with no tap" |
| The database is away while a purchase is checked | PASS | r870-server "NEGATIVE: the save fails"; r870-check "the store says owns and the server gives no answer: Plus is open" |
| A purchase from Apple that cannot be kept | PASS | No number: r870-server "Apple: ... a missing number is unclear". Too long: r870-server "a row that is left out is unclear", and the phone now says "no answer" by itself: r870-check "a purchase whose text is too long to send" (fails when the line is broken on purpose) |
| Google's notice comes before the app asks | PASS | Database run 52579356829, green: 3notice, 3second |
| Another account asks first | PASS | Database run 52579356829, green: 3first |
| A plan started again in the Play Store | PASS | Database run 52579356829, green: 4again. The code goes along: r870-server "the order is save, acknowledge, save again" |
| The save fails before the purchase is confirmed | PASS | r870-server "NEGATIVE: the save fails: no acknowledge"; r870-check "only the old ones when the server gave none"; r870-buy reads that a late message is not confirmed in the listener. Android native part: read, not run |
| One purchase is kept and another one is not | PASS | r870-server "one purchase is good and another one is not kept"; r870-check "one purchase was good and another was not kept". Android native part: read, not run |
| Nobody is signed in and a purchase is not confirmed | PASS | r870-check "nobody signed in: all, whatever the server says". Android native part: read, not run |
| The server is away for a day | PASS | The app asks with "only the old ones" (r870-check). The rule of 1 day itself is only in Kotlin (acknowledgeOwned, CONFIRM_AFTER_MS): read, not run |
| A purchase that the team moved | PASS | Database run 52579356829, green: 4moved |
| iPhone, another account buys after the old plan ended | PASS | Database run 52579356829, green: 6buys, 6left |
| iPhone, another account buys with no code | PASS | Database run 52579356829, green: 6nocode |
| iPhone, Apple's notice of a purchase with no code comes first | PASS | Database run 52579356829, green: 6bought, 6boughtasks |
| iPhone, a late renewal with no code | PASS | Database run 52579356829, green: 6renews |
| iPhone, Apple gives extra days after the first month | PASS | Database run 52579356829, green: 6grace, 6graceasks, 6gracemoved, 6gracemark, 6extra. Server: r870-server "Apple's extra days, with no key of Apple" and "the same extra days on another account's row, or on a row of nobody" (both fail when the code is broken on purpose) |
| iPhone, the money of an older month comes back | PASS | Database run 52579356829, green: 6oldrefund, 6refund, 6lastrefund, 6latepay |
| iPhone, somebody buys on a purchase that the team moved | PASS | Database run 52579356829, green: 6movedbuys, 6mark |
| iPhone, a purchase that the team moved | PASS | Database run 52579356829, green: 6moved |
| A notice after the account was deleted | PASS | Database run 52579356829, green: 9notice. The spec now says "paid with its code", so spec and code agree |
| iPhone, a running plan never changes its account | PASS | Database run 52579356829, green: 6runs, 6older |
| The payment window opens at once | PASS | r870-buy "a sign-in that never answers: the window opens after 1 second, without the code" |
| A changed plan stays with its account | PASS | Database run 52579356829, green: 4changed |
| Paid with nobody signed in | PASS | Database run 52579356829, green: 3later. App half: r870-check "nobody signed in" and "the server says owns" |
| No code because the server was away | PASS | Database run 52579356829, green: 3nocode, 3gonecode. App half passes: r870-buy "no check was made: the purchase goes at once" |
| The code is of the signed-in account only | PASS | r870-buy "NEGATIVE: another account, nobody, or a sign-in that is not known: no code goes"; breaking the line on purpose made it fail |
| The account code goes with the account | PASS | Database run 52579356829, green: 9rule, 9stays, 9gone, 9next |
| Another account opens the Plan page | PASS | r870-page "the purchase of another account"; r870-server "another account owns it" |
| Google refuses a second purchase | PASS | r870-buy "already owned, and it is of another account: other"; plus.tsx onBuy shows the line (read) |
| "I already paid" with the other account's purchase | PASS | r870-page "I already paid: ... the page keeps what the answer was" |
| "Write to us" opens the help page | PASS | r870-page "Write to us opens the help page with the code" and "a good code fills the box once; she can change it". Back is only read (SettingsPage.tsx line 73, goBack) |
| still works: the feedback page | PASS | r870-page, the help page, NEGATIVE (6 words) |
| Both accounts have a purchase | PASS | r870-server "another account owns it ... its own purchase counts more"; r870-answer "both have a purchase" |
| Nobody is signed in | PASS | r870-server "nobody signed in and the purchase has an account: unclear"; r870-check: the store then counts |
| The answer names nobody | PASS | r870-server "another account owns it" (no account id in the answer); r870-answer "said, with a help code and no name" |
| Delete my account with a running Google plan | PASS | r870-page "names the store that goes on", Android and iPhone, both places |
| Delete my account with a running Apple plan | PASS | r870-page "names the store that goes on", Android and iPhone, both places |
| "Start over on this phone" keeps the account | PASS | r870-page "NEGATIVE: Start over keeps the account" |
| still works: the delete question | PASS | r870-page NEGATIVE "Plus for life, no plan, or buying off"; plusForLifeAsk "the same words without the gift". Not tested: a kept plan that is already over still gets the line (accountWords.ts runningPlanStore does not look at the end) |
| The database file runs too early | PASS | Database run 52579356829, green: step "The file stops when the one before it is missing": ERROR: RUN 0228 FIRST |
| A change of plan that is never paid | PASS | Database run 52579356829, green: 5waits, 5cancelled, 5best |
| A paid change of plan | PASS | Database run 52579356829, green: 5paid, 5refund, 4paidchange |
| Too many checks of one account | PASS | Database run 52579356829, green: 2limit, 2stops, 2newhour. The server half passes: r870-server "over the limit: BUSY, and no store is asked" |
| The limit itself fails | PASS | r870-server "the limit itself fails: the check goes on" |
| Two first checks at the same moment | PASS | Database run 52579356829, green: step "Two first checks at the same moment": 12 asks started together, one code for all, one row that counted 12 |
| A phone with no sign-in | PASS | r870-server "nobody signed in ...": plus_check_start is not called |
| A notice from Google | PASS | r870-server "a good notice: Google is asked again and the purchase is kept" |
| A notice from somebody else | PASS | r870-push "each wrong token is refused with its reason"; r870-server "from somebody else: 401" |
| Google or our database is away during a notice | PASS | r870-server "Google is away or refuses us: 503", "the save fails: 503" |
| Many false notices | PASS | r870-server "Google's keys: ... one time a minute" |
| A notice that no repeat can help | PASS | r870-server "Google calls the question wrong or gives an unknown state: 200" |
| The old secret address | PASS | r870-server "NEGATIVE: the old address opens nothing" |
| still works: the Plan page with buying off | PASS | r870-page "NEGATIVE, buying off", Android and iPhone; f462PlusStays "with payments off ... asks nothing"; both switches are false in packages/theme/src/memberPlan.ts lines 39 and 47 |
| still works: test builds | PASS | r870-buy "the made-up store of test builds": each option is bought at once, and no code, no store and no server is asked, also with a sign-in that never answers; "no" in its box buys nothing. With the code question put before it on purpose, the test does not end. On the phone the flow uat-rel-r461-plus (part U461) is green on the first try in 52744726869 and 52759425270; it checks only that nothing is for sale |
| Each phone reads its own switch | PASS | r870-switches, all 5 tests (31 Dec: the app itself is asked, no list of file names any more; 3 faults made on purpose turn it red) |
| still works: buying on iPhone | NOT PROVEN | Run 52744804248, all flows green, so the Swift part with 5 arguments builds and runs. Seen in the pictures: Apple's 3 prices; month and year open Apple's sign-in box, and after "Cancel" the page says "You did not pay. Nothing was charged."; "Restore purchases" says "This Apple Account has no MettleUp Plus". For life: Apple's box did not open in 60 seconds, the page said "The App Store is not available right now. Try again later.", and the flow accepts that. Not proven on an iPhone: a finished purchase, a restore that finds one, a plan that ends, and the account code going to Apple (nobody is signed in there). These are proven only with a made-up Apple store in r899-apple-buy and r870-buy. Needs a purchase with an Apple sandbox account on a real iPhone or in TestFlight |
| still works: the iPhone words | PASS | r899-words; r870-page (apple). The spec now names the waiting line |
| still works: the older calls | PASS | Database run 52579356829, green: 7ten, 7thirteen |
| still works: the lists of the server | PASS | Database run 52579356829, green: 8anon, 8authenticated, 8server; also security.sql and uat_access_matrix.sql |
| still works: Plus on the watch | PASS | r633-plan "the kept bought record is bounded"; r633-limits (charts, suggested weights). The way from the record to the watch is not changed |

## Finds of the three rounds

- Round 1: iPhone, a first month in extra days, or a refund taken back, looked like a new purchase; Plus could go to another account. Repaired (6grace, 6graceasks, 6gracemoved, 6gracemark).
- Round 1: a purchase text that is too long was left out by the phone, and the page then sold. Repaired (r870-check).
- Round 1: a notice after "Delete my account" saves a row when the purchase had no code. Code not changed: the row names nobody, and the spec now says "paid with its code".
- Round 1: the spec forgot the waiting line on the iPhone. Repaired in the spec.
- Round 1: iPhone, any late news of Apple ended the wait for a parent. Repaired (r870-buy).
- Round 1: Android confirmed a late message of Google Play before our server knew it. Repaired; the Kotlin is read, not run.
- Round 1: iPhone, extra days without Apple's key: Plus closed too early. Repaired (r870-server).
- Found by the builder: a refund of an older month closed the running plan. Repaired (6oldrefund).
- Round 2: iPhone, a phone's copy signed after the notice took the extra days away. Repaired (6extra).
- Round 2: iPhone, extra days on the row of another account, or of nobody, read as "owns nothing". Repaired (r870-server).
- Round 2: iPhone, a refund that arrives before the next payment made that payment look old. Repaired (6lastrefund, 6latepay).
- Round 2: iPhone, a transaction without Apple's word counted as bought. Repaired: only PURCHASE counts (r870-server).
- Round 2: no test proved the line "stillPaid". Repaired: the test now fails without the line.
- Round 3: no serious find. The 5 repairs of round 2 are right.
- Not repaired, small: a refund of the first month during its own extra days can leave Plus open until these days end (16 days at most).
