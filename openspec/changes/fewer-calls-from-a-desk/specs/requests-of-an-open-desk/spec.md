# requests-of-an-open-desk

States that apply: owner, front desk, trainer, signed out, paused gym, offline, slow network, blocked network, limit day, hidden page, two devices, demo gym, old address. States that do not apply: member states (nothing changes in the member app in this change).

"Look" = a question that an open panel asks again and again. "Our server" = app.mettleup.fit. "Direct way" = the gym server's own address.

## Baseline

### Requirement: An open panel asks only while somebody can see it (today)
The panel SHALL ask nothing on a timer while its page is hidden, and SHALL look at once when the page comes back.

#### Scenario: the page is hidden
- WHEN the page of the panel is hidden for an hour
- THEN it asks no look about records, alerts, orders or messages

#### Scenario: a save without a known answer
- WHEN a save gets no answer
- THEN the panel does not send the same request again by itself on another address

## ADDED Requirements

### Requirement: Looks do not use the shared daily requests
The panel SHALL send its looks to the gym server directly, and SHALL use our server for them only when the direct way does not answer.

#### Scenario: an hour on Today
- WHEN an owner has the Today page in view for an hour, with no online payments
- THEN our server gets at most 10 requests from this page, and no look for records, alerts or orders is among them

#### Scenario: an hour in a gym with online payments
- WHEN the gym takes online payments and Today is in view for an hour
- THEN our server gets at most 65 requests from this page

#### Scenario: a hidden page
- WHEN the page is hidden for an hour and nothing waits for an answer on it
- THEN our server gets no request from it

#### Scenario: a hidden page with an open payment request
- WHEN the desk sent a payment request, leaves that sheet open and goes to another tab
- THEN the sheet goes on to ask, so the receipt is made at once when the member pays; it stops when the request is paid, is cancelled or runs out (as before this change)
- AND a question to our support that waits for its answer goes on to ask for at most 2 minutes

#### Scenario: no older data
- WHEN the desk saves something through our server and the next look goes the direct way
- THEN the page shows what was just saved, and never goes back to an older list

#### Scenario: a save
- WHEN the desk saves a check-in, a payment or an answer to a member
- THEN it goes through our server, as before, and a message to the member leaves at once

#### Scenario: the first load
- WHEN the panel opens and loads the whole gym
- THEN that load goes through our server, and the gym's log has one line for it

### Requirement: A block does not stop the desk
When the direct way does not answer, the panel SHALL ask the same look through our server without a message and without a wait for the next look. A save SHALL NOT wait for a test of the direct way.

#### Scenario: the direct way is refused
- WHEN a network refuses the gym server's address
- THEN the same look is answered through our server, and the looks of the next 10 minutes go there

#### Scenario: the direct way hangs
- WHEN the direct way gives no sign for 4 seconds
- THEN the same look is answered through our server, and the page shows no error

#### Scenario: a half-blocked network
- WHEN the direct way starts an answer and does not end it in 8 seconds
- THEN the same look is answered through our server, and the page does not say that the internet is gone

#### Scenario: a save on a blocked network
- WHEN the direct way is known not to work and the desk saves a payment
- THEN the payment does not wait for a test of the direct way

#### Scenario: small answers pass and the records hang
- WHEN the direct way holds the records but lets the other looks through
- THEN a save waits for it at most one time, and the records use our server for the next hour

#### Scenario: after 10 minutes
- WHEN 10 minutes are over after the first failure
- THEN one look tries the direct way again, and the other looks stay on our server until it worked

#### Scenario: the network stays blocked
- WHEN that look fails too
- THEN the panel tries the direct way only once an hour

#### Scenario: a short fault of our server on a blocked network
- WHEN the direct way does not work and our server fails one time
- THEN the next request goes to our server again

#### Scenario: a page of a filter
- WHEN the direct way gives a web page and not an answer of the gym server
- THEN the same look is answered through our server

#### Scenario: the gym server says no
- WHEN the gym server itself answers a direct look with an error
- THEN the panel uses that answer, and does not ask again on our server

#### Scenario: a look is cancelled
- WHEN the person closes the page part that asked
- THEN nothing is sent again, and the direct way stays first

### Requirement: The panel asks our server only what it needs
The panel SHALL ask for renewal payments again only in a gym that takes online payments, and SHALL ask which features are on at most once an hour.

#### Scenario: no online payments
- WHEN the gym takes no online payments and Today is in view for an hour
- THEN the panel asks for renewal payments one time

#### Scenario: a renewal that was paid earlier
- WHEN a gym had online payments, a paid renewal waits, and online payments are now off
- THEN the renewal still shows when Today opens

#### Scenario: a feature is switched on
- WHEN MettleUp switches a feature on and a panel stays in view
- THEN the panel shows it within 75 minutes, and at once after a reload

#### Scenario: a feature is switched off
- WHEN MettleUp switches a feature off and a panel stays in view
- THEN the panel stops showing it within 75 minutes, and at once after a reload

#### Scenario: the payment state is not known
- WHEN join payments are live and our server gives no answer, or an error, about the gym's payments
- THEN the panel goes on asking for renewal payments, so a paid one is not missed

#### Scenario: a gym that never had a payment company
- WHEN the panel of such a gym is in view for an hour
- THEN it asks for payments without a receipt one time

#### Scenario: a late payment after a disconnect
- WHEN a gym disconnected its payment company and an old payment link is paid
- THEN the panel still finds it within 5 minutes and makes the receipt

#### Scenario: no clear answer about features
- WHEN our server answers with status 429 or 500 and more
- THEN the features on the screen stay as they are

### Requirement: A limit day does not stop a desk that was open before
When Cloudflare refuses a request because the free requests of the day are used, the panel SHALL go on by the direct way.

#### Scenario: a payment at the limit
- WHEN the desk saves a payment and Cloudflare answers 429 without our mark
- THEN the panel sends it one time by the direct way, it is saved one time, and the desk sees the receipt with no error

#### Scenario: the limit comes while the direct way rests
- WHEN the direct way failed two times before, works again, and Cloudflare then answers 429 without our mark
- THEN the payment goes by the direct way at once, there is one receipt, and the next requests go the direct way too

#### Scenario: the answer to that payment is lost
- WHEN the direct way saves the payment and its answer does not come back
- THEN the panel sends the same payment again with the same id, the gym server saves nothing new, and there is one receipt

#### Scenario: an answer to a member at the limit
- WHEN the desk answers a member and Cloudflare answers 429 without our mark
- THEN the answer is saved one time by the direct way, and the member's phone message leaves with HQ's timer, not at once

#### Scenario: no way works at the limit
- WHEN Cloudflare refuses and the network blocks the direct way
- THEN a payment waits on the device and is sent one time when a way works

#### Scenario: the gym server itself says "too many"
- WHEN the answer is 429 with our mark
- THEN the panel does not send the request again

#### Scenario: another error of our server
- WHEN our server gives an error page with another status, or no answer
- THEN this request is not sent again on the other address by itself. A payment or a check-in is sent again with the same id, as before; another save shows its error, as before. The next request goes the direct way

#### Scenario: the panel is opened new on that day
- WHEN a device that opened the panel before opens it again and our server answers with 429 or 500 and more
- THEN the kept page opens, and the gym's records come by the direct way

#### Scenario: the panel was updated after this device opened it last
- WHEN that device opens the kept page on a limit day, and our site no longer has its script files
- THEN the kept script files are used, and the page is not empty

#### Scenario: a release file that fails
- WHEN a page under /dl/ gives an error on that day
- THEN the browser shows that error, and not the kept panel

#### Scenario: a device that never opened the panel
- WHEN a new device opens the panel on that day
- THEN it shows the error page of Cloudflare, as before (not solved here)

#### Scenario: parts that need our server
- WHEN the desk opens the AI Assistant or an online payment on that day
- THEN that part says that it does not work now, as before, and the rest of the panel works

### Requirement: Small files are free
Icons, brand files, the app list file, the offline helper file and the vendor files SHALL come without a run of our server.

#### Scenario: an icon
- WHEN a browser asks for an icon or the offline helper file on app.mettleup.fit
- THEN it gets the same file and the same safety headers as before

### Requirement: Every new look is counted
A test SHALL hold the list of all looks of the panel with their number for each hour.

#### Scenario: somebody adds a look
- WHEN a timer is new, runs faster or asks one more question than the list says, or the sum for our server is over 10 an hour on Today with payments off
- THEN the test is red and names the file, the seconds and the questions, which it reads from the code

## Still works

### Requirement: Neighbours stay as they are
These journeys SHALL work as before.

#### Scenario: still works: a new alert shows in seconds
- WHEN a member asks something and this device has alerts on
- THEN the open page shows it within 5 seconds of the alert; with alerts off, within 60 seconds

#### Scenario: still works: the new version line
- WHEN MettleUp is updated and a page was open for more than an hour
- THEN "MettleUp was updated. Save what you are doing, then reload this page." shows as before

#### Scenario: still works: a paused gym
- WHEN MettleUp pauses a gym while its panel is open
- THEN the panel says it at the next look, with the same words, on both ways

#### Scenario: still works: a sign-in that ended
- WHEN the owner removes a person whose panel is open
- THEN that panel goes to the sign-in page at the next look

#### Scenario: still works: a desk without internet
- WHEN the internet goes away
- THEN the offline bar shows (at most 4 seconds later than before), check-ins and payments wait on the device, and all are sent one time when the internet is back

#### Scenario: still works: two desks see each other
- WHEN one device saves a check-in
- THEN the other device shows it within 15 seconds

#### Scenario: still works: features that are on
- WHEN the panel opens
- THEN the parts for web pages, join payments and AI credits show or hide as before

#### Scenario: still works: a tab that was open during the update
- WHEN a panel was open before the update and nobody loads it new
- THEN it works as before, on our server

#### Scenario: still works: the public pages
- WHEN a visitor opens the website, a join link, a check-in link or a receipt link
- THEN the page, its icon and its picture in a WhatsApp preview come as before

#### Scenario: still works: the old address
- WHEN a desk still uses forgeai.aakashpahuja.in
- THEN its looks go the direct way too, and the move to the new address works

#### Scenario: still works: the demo gym
- WHEN a visitor opens the demo gym
- THEN it asks no server
