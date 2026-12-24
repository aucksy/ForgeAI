# alarms (delta: outage-check-on-time)

## ADDED Requirements

### Requirement: Aakash is told when a part of MettleUp stops
HQ SHALL ask the website, the gym panel, the gym server, the member sign-in and the join page every 10 minutes from its own timer, and SHALL email Aakash when one of them does not answer. It SHALL count each part alone.

#### Scenario: a part stops
- WHEN one part gives no good answer in 2 checks in a row, each asked twice
- THEN one email names the part, since when, and what to tell Claude

#### Scenario: the join page opens but cannot find gyms
- WHEN the page behind a gym's QR code opens, but the gym server gives it no answer
- THEN the join page counts as bad

#### Scenario: a part that fails now and then
- WHEN 3 of the 6 newest checks of a part are bad, but never 2 in a row
- THEN the "is down" email goes at the third bad one

#### Scenario: two parts, one bad check each
- WHEN the website fails in one check and the gym server in the next
- THEN no email goes

#### Scenario: one bad check only
- WHEN one check is bad and the next 6 are good
- THEN no email goes and the entry is gone

#### Scenario: a slow first answer
- WHEN the first ask fails and the second, 5 seconds later, is good
- THEN the check counts as good

#### Scenario: a big fault after a small one
- WHEN the member sign-in was told as down at 09:00 and the gym panel stops at 10:00
- THEN a new email about the gym panel goes after its second bad check

#### Scenario: it stays broken
- WHEN a part is still down 24 hours after its email
- THEN one reminder goes, not one every 10 minutes

#### Scenario: it works again
- WHEN a part is good in 2 checks in a row after its email
- THEN one email says that it works again and how long it was down, counted to the first good check

#### Scenario: a second stop in the evening
- WHEN a part stops again more than 2 hours after its "is down" email
- THEN a new email goes after its second bad check

#### Scenario: a second stop within 2 hours
- WHEN a part stops again within 2 hours of its "is down" email and stays bad
- THEN the new email goes at the first check after the 2 hours

#### Scenario: the email could not be sent
- WHEN Cloudflare refuses the email
- THEN the next check with the same result tries again

#### Scenario: KV does not answer
- WHEN the entry cannot be read or written
- THEN no email goes, one log line says why, and the pop-ups still go

#### Scenario: the gym server hangs
- WHEN a call to the gym server before the pop-ups never answers
- THEN the check starts 20 seconds after the run began

#### Scenario: a test by hand
- WHEN the entry is `{ "test": true }`
- THEN two emails with "TEST: " go once, and the entry is gone

#### Scenario: still works: the pop-ups of the same minute
- WHEN the check runs in the same minute as the pop-ups
- THEN the pop-ups go first and never more than the free number of calls is used

#### Scenario: still works: the read log
- WHEN a minute that ends in 3 comes
- THEN the read log runs as before and the outage check does not

#### Scenario: still works: the WhatsApp alarm
- WHEN its switch is not "off" and a minute that ends in 5 comes
- THEN the WhatsApp alarm runs as before

#### Scenario: still works: the nightly backup's status
- WHEN the outage entry is in the same store as the backup's entries
- THEN /backup/status answers as before

#### Scenario: still works: GitHub's outage issue
- WHEN GitHub's watch runs by its timer and a part is down
- THEN it opens its issue as before, with true words about how often it runs

#### Scenario: still works: the public read gives no gym
- WHEN the check asks the gym server with the public key
- THEN the answer is an empty list, with no gym and no member
