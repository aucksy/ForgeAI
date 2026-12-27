## ADDED Requirements

### Requirement: Before a person is removed, the owner hears about money that may wait on their device
The boxes "Remove {name}?" and "Sign {name} out everywhere?" SHALL say that payments taken without internet stay on that device until it is online, for a person who was ever signed in.

#### Scenario: a person who was signed in
- WHEN the owner taps "Remove" for Ravi, who is signed in on 1 device
- THEN the box shows the line of design D1 with his name, under today's words

#### Scenario: sign out everywhere
- WHEN the owner taps "Sign out" for Ravi, who is signed in on 1 device
- THEN the box shows the same line; for the owner's own other devices it does not

#### Scenario: a person who never signed in
- WHEN the owner taps "Remove" for a person who never signed in
- THEN the box shows today's words only

### Requirement: A signed-out device says that it holds something
The sign-in page SHALL say how many payments, or things, wait on this device, and who must sign in. It SHALL show no name and no sum.

#### Scenario: a removed person's phone with one payment
- WHEN the owner removed Ravi, and his phone holds 1 payment of ₹2,000 that is not sent
- THEN his phone shows "You no longer have access to this gym. Talk to the gym owner." and "1 payment taken on this device is not in the gym’s records yet. …"
- AND the page shows no "2,000" and no member name

#### Scenario: the owner signs in there
- WHEN the owner signs in on that phone with internet
- THEN the payment is saved one time, with Ravi as the person who took it, and after a sign-out the line is gone

#### Scenario: the line tells the owner to sign out again
- WHEN the line shows
- THEN it ends with "After that, the owner signs out again on this device."

#### Scenario: the money waits for the owner's other branch
- WHEN the owner of branches A and B signs in, A opens, and 1 payment waits here for B
- THEN a line names B and has the button "Open B"; the tap opens B, and the payment is saved in B one time

#### Scenario: another gym's money
- WHEN the payment belongs to a gym that is not a branch of this owner
- THEN no line shows after the sign-in, and nothing is sent or lost

#### Scenario: nothing waits
- WHEN the device holds nothing
- THEN the sign-in page is as today

#### Scenario: the page is opened again
- WHEN the browser is closed and opened, and nobody signed in
- THEN the line still shows

### Requirement: The bar says why things wait
When the server takes nothing because the gym is paused or its plan ran out, the bar SHALL say that reason and what ends it, not "Sending".

#### Scenario: a paused gym
- WHEN 2 payments wait, there is internet, and the server answers SUSPENDED
- THEN the bar says the "paused" words with 2, and not "Internet is back"

#### Scenario: sign out and the branch switch in a paused gym
- WHEN 2 payments wait and the gym is paused
- THEN the person can sign out after the words of design D3, an owner with branches can open another branch, and the 2 payments stay on the device

#### Scenario: a payment that only another person can send
- WHEN the payment of a person who left waits on the desk computer, there is internet, and another desk person is signed in there
- THEN the bar says who must sign in, this person can sign out, and the payment stays on the device until the taker or an owner signs in

#### Scenario: still works: they wait while things can be sent
- WHEN 2 payments wait and the gym is active
- THEN sign out and the branch switch wait, as today

#### Scenario: the plan ran out
- WHEN the server answers PLAN_READ_ONLY
- THEN the owner reads the "plan" words with the button "Pay now", and the front desk reads "after the owner pays" with no button

#### Scenario: the gym works again
- WHEN the gym is switched on again
- THEN at the next look the things are sent, and the bar says "All sent"

#### Scenario: a short fault of the server
- WHEN the server answers 503
- THEN the bar says "Sending", as today

### Requirement: A refused payment or plan leads to the member
A refused thing of a member on the list SHALL have the button "Open their page" for each person who sees the bar.

#### Scenario: more than the member owes
- WHEN a payment is refused because it is more than the member owes
- THEN the bar shows today's words and "Open their page", and the tap opens that member's page, where the held-money line stands

#### Scenario: a refused new member
- WHEN the new member is refused
- THEN there is no such button

## MODIFIED Requirements

### Requirement: Money is never dropped and never sent for nobody
#### Scenario: a refused new member with money, after 30 days
- **WHEN** 31 days pass
- **THEN** the member, the plan and the payment are still on the device, and nothing of them is sent

#### Scenario: money behind a refused new member
- **WHEN** a new member is refused and their plan and ₹2,000 wait behind them
- **THEN** the money is in no total, Today and the bar do not say "waiting to send" or "Sending" for it, and "Sign out" and the branch switch work

#### Scenario: "Clear offline copy" with refused money
- **WHEN** the owner taps it and ₹2,000 was refused here
- **THEN** the question says "₹2,000 in 1 payment was never saved. It will be gone too.", and never calls it "waiting to send"

#### Scenario: "Clear offline copy" with a refused plan and nothing paid
- **WHEN** a plan sold with nothing paid was refused here and the owner taps it
- **THEN** the question says "1 plan with nothing paid was never saved. It will be gone too."

#### Scenario: "All sent" is said only when it was sent
- **WHEN** the last thing leaves the list because it was removed or cleared, in this window of the panel or in another one on this device
- **THEN** the bar does not say "All sent"; after a real send it does

#### Scenario: a payment is refused while the panel is open
- **WHEN** the server refuses it
- **THEN** the totals on the screen leave it out within 2 seconds, with no reload

#### Scenario: a refused new member with no money and no plan, after 30 days
- **WHEN** 31 days pass
- **THEN** their details are gone, as today

#### Scenario: the member is gone from the device already
- **WHEN** a waiting sale names a member who is neither on the server (read again once) nor waiting here
- **THEN** it is not sent, the bar names the person, the money and the day with the words of the design, and there is no "Save as cancelled receipt" for it

#### Scenario: a person removed with "Remove test member"
- **WHEN** a payment waits for them
- **THEN** it leaves the list, as today

#### Scenario: the owner removes a refused new member
- **WHEN** a plan and ₹2,000 wait with them and the owner taps "Remove from this device"
- **THEN** the question names the plan, the amount and the day; "Yes, remove it" removes all of it; "Keep it" removes nothing

#### Scenario: still works: what waits is sent once and in order, check-ins and member edits too
- **WHEN** the internet comes back
- **THEN** each waiting thing is sent once, oldest first, as today

#### Scenario: still works: sign out and the branch switch wait for what is still to send
- **WHEN** something waits that was not refused
- **THEN** both wait for it, as today. The exceptions: MettleUp paused the gym, its plan ran out, or everything that waits has its own reason in the bar (another person must send it, or the gym's space is full). Then nothing can be sent now. Then both are allowed, and what waits stays on the device

#### Scenario: still works: the bar and "Save as cancelled receipt"
- **WHEN** the owner uses the bar on a refused payment
- **THEN** "Save as cancelled receipt", "Remove from this device" and "Try sending again" and their words are the same as today, beside the new first button "Open their page"

#### Scenario: still works: the help pages and What's new
- **WHEN** the owner opens them
- **THEN** they show the new lines and the old ones
