# The web database is part of deleting a gym

## ADDED Requirements

### Requirement: The gym's rows in the web database go with the gym
HQ MUST delete every row of the gym in the web database after the main delete, all in one step, and MUST keep only the rows that the privacy notice gives their own time.

#### Scenario: a gym with online payment is deleted
- WHEN HQ deletes a gym that has a payment connection, payment requests, AI use and limits
- THEN no row of that gym is left in the tables with the rule "delete now", and HQ says "Now tell the gym it is done."

#### Scenario: feedback and the website form keep their own time
- WHEN HQ deletes a gym from which a member sent feedback
- THEN the message stays until it is 1 year old

#### Scenario: a website form marked "won"
- WHEN HQ deletes the gym that was made from the form
- THEN the form is not "won" any more, and it goes when it is 12 months old

#### Scenario: a gym made from a form at any status
- WHEN HQ makes a gym from a form that is on "Demo", "Won" or "Lost", or the team writes or empties the note of the form later
- THEN the form keeps the mark "Gym made in HQ" with the gym code, so the gym delete finds the form; the status changes only from "New" or "Called"

#### Scenario: a payment is reported while its request goes
- WHEN the payment company reports a payment and the request is deleted at the same moment
- THEN no mark of that payment is written

#### Scenario: still works: paying the gym online
- WHEN a payment for a request that is there is reported
- THEN the request is paid one time, as before

#### Scenario: still works: a second gym's form
- WHEN HQ deletes one gym
- THEN the website form of another gym stays "won"

#### Scenario: a table is not there yet
- WHEN a table of the web database was not made yet
- THEN the rows of all other tables go

#### Scenario: a new table without a rule
- WHEN a new table with a gym in it is added and has no rule
- THEN the cloud check turns red and names the table

#### Scenario: still works: a gym with no online payment
- WHEN HQ deletes a gym with no row in the web database
- THEN the delete ends as before

#### Scenario: still works: a second gym's rows
- WHEN HQ deletes one gym
- THEN every row of another gym stays

#### Scenario: still works: a refused delete
- WHEN the main database refuses the delete (a wrong code, no call yet)
- THEN no web row and no payment is touched, and the Log says that the delete was refused

#### Scenario: still works: the pictures of the gym
- WHEN HQ deletes a gym with pictures
- THEN the pictures go as before

#### Scenario: still works: deleting one member
- WHEN an owner removes a test member
- THEN only that person's payment rows go

### Requirement: A web part that did not finish is seen and can be finished
HQ MUST say when the web part did not finish, MUST show it until it is finished, and MUST let the team try it again.

#### Scenario: the web database does not answer after the main delete
- WHEN the web part fails
- THEN HQ says that the gym is deleted and the web part is not finished, no web row is half deleted, and the Log has a line

#### Scenario: the answer of the main delete gets lost, and the gym is gone
- WHEN no answer comes and the request says that the gym is deleted
- THEN the web part runs, HQ says that the pictures were not checked, and the Log has a line of its own

#### Scenario: the answer of the main delete gets lost, and the gym is there
- WHEN no answer comes and the gym is still there or cannot be read
- THEN no web row is touched, HQ asks to load the page again, and no line says "refused"

#### Scenario: a delete is tried again
- WHEN the team presses "Finish the delete" on the card
- THEN the rows go, the Log has a line, and the card is gone

#### Scenario: the button is pressed two times
- WHEN the rows are gone already
- THEN the answer is the same, and nothing else changes

#### Scenario: the gym is still there
- WHEN the web part is asked for a request that is open, cancelled or for one member, or for a gym that lives
- THEN HQ refuses and no row is touched

#### Scenario: the sign-in is older than 15 minutes
- WHEN the team presses "Finish the delete" with an old sign-in
- THEN HQ asks to sign in again, and no row is touched

#### Scenario: the web database cannot be read
- WHEN "Delete requests" opens and the web database does not answer
- THEN the requests are shown, with "We could not look in the web database. Load this page again."

#### Scenario: still works: erasing one member by request
- WHEN the team ticks the steps of a request for one member
- THEN the steps work as before, and no card "Not finished" appears for it

### Requirement: Payments to MettleUp stay after the gym is deleted
The database MUST copy the gym's payments to MettleUp into HQ's own records before the gym is deleted, in the same transaction, without the payer's name field. A note typed by HQ is kept as it is.

#### Scenario: a gym that paid is deleted
- WHEN HQ deletes a gym with a plan payment, a sent payment without an answer, an online payment that did not become a plan, and a credit pack
- THEN each stays with the gym's name, what was bought, the reference, the way of paying, the day the owner said he paid and the day it counted
- AND HQ says how many payment records are kept: paid, not yet checked and given back

#### Scenario: paid on 31 March, confirmed on 2 April
- WHEN that gym is deleted
- THEN both days stay

#### Scenario: a plan that HQ set by hand
- WHEN the Log has a line of a plan set by hand for the gym
- THEN its day, plan and reason stay, without an amount

#### Scenario: the database is not ready
- WHEN file 0201 is not live and HQ deletes a gym
- THEN nothing is deleted, and HQ says "The database is not ready for this. Nothing was deleted."

#### Scenario: a note about a payment
- WHEN the team writes a note for a credit pack in HQ
- THEN the page says "No names, please."

#### Scenario: a gym that never paid is deleted
- WHEN HQ deletes a gym with no payment to MettleUp
- THEN nothing is kept, and HQ says nothing about payments

#### Scenario: a payment that HQ refused, and free credits
- WHEN the gym also has a refused payment and free credits
- THEN these are not kept

#### Scenario: an app asks for the kept payments
- WHEN an app or a signed-in person asks for the table
- THEN the database refuses

#### Scenario: still works: paying MettleUp
- WHEN a gym that lives pays MettleUp
- THEN the payment, the plan and the receipt work as before

States that do not apply: offline, second phone, trial or paused gym. The work is done by one person in HQ, and the state of the gym does not change what is deleted.
