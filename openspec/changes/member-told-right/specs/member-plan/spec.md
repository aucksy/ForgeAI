# member-plan

## ADDED Requirements

### Requirement: The app's plan is the gym plan
The server SHALL answer the member app with the running gym plan as the current plan. A training pack (a sale with training sessions) that was sold on top of a gym plan SHALL be the current plan only when no gym plan runs. A plan with training sessions that started when no gym plan ran SHALL compete as before: of the running ones, the one that ends last. Beside a running gym plan, a pack SHALL be the next plan when it ends after the gym plan's last day, and only an extra when it ends on or before that day. A booked gym plan SHALL go ahead of a pack. While there is a next plan, the app SHALL NOT ask the member to renew. The sessions of the running pack SHALL stand with the current plan.

#### Scenario: a pack that ends after the gym plan (the reported case)
- **WHEN** Asha's gym plan "Quarterly" ends on 30 June, and her pack "PT 12" ends on 20 July with 3 sessions used
- **THEN** the app shows "Quarterly" with 30 June, and "Personal training: 3 of 12 used, with Ravi."; "PT 12" stands as the next plan from 1 July; the app shows no "Renew" and sends no "plan ends" reminder

#### Scenario: a pack that ends before the gym plan
- **WHEN** the pack ends before the gym plan
- **THEN** the app shows the gym plan with its last day, and the sessions of the pack

#### Scenario: a pack booked for later
- **WHEN** the gym plan ends in 7 days, and a pack is booked that starts in 3 days and ends on the gym plan's last day
- **THEN** the pack is not the next plan, and the "plan ends" reminder comes

#### Scenario: a booked pack that ends after the gym plan
- **WHEN** the gym plan ends in 7 days, and a pack is booked that starts in 3 days and ends later than the gym plan
- **THEN** the pack is the next plan with its own first day, and no reminder comes, as before

#### Scenario: a renewal with training started early
- **WHEN** "Monthly" ends in 7 days, and the desk sells "Quarterly + PT" that starts today
- **THEN** the app shows "Monthly" with its last day and "Next: Quarterly + PT" from the day after, and nothing about renewing; from that day it is the current plan

#### Scenario: a paid renewal with training in it
- **WHEN** the plan "Monthly" ends in 7 days, and "Quarterly + PT" is booked from the day after
- **THEN** the app shows it as the next plan, and says nothing about renewing

#### Scenario: a member who had a plain plan long ago
- **WHEN** an old "Monthly" ended a year ago, "Quarterly + PT" runs, and the next "Quarterly + PT" is booked
- **THEN** the app shows the booked one as the next plan, and no "plan ends" reminder comes, as before

#### Scenario: the plan ended and the new one starts later
- **WHEN** nothing runs today and "Quarterly + PT" is booked from Monday
- **THEN** the app shows "Quarterly + PT" with "Starts" and the date, and gym Plus on the phone goes on, as before

#### Scenario: a gym plan booked for later
- **WHEN** a gym plan is booked for later
- **THEN** it is the next plan and no "plan ends" reminder comes, as before

#### Scenario: still works: the last ended plan
- **WHEN** nothing runs, and a pack or a plan with training in it ended after the last gym plan
- **THEN** the app names the day the last of them ended, and the "plan ended" reminder and the 7 days of gym Plus count from that day, as before

#### Scenario: the gym plan ended and the pack runs
- **WHEN** no gym plan runs and a pack runs
- **THEN** the pack is the current plan, as before, and the member can ask the trainer

#### Scenario: only packs
- **WHEN** a member never had a gym plan, or each gym plan was cancelled
- **THEN** the packs are the plan: current, next and ended, as before

#### Scenario: two packs run
- **WHEN** two packs run beside a gym plan
- **THEN** the sessions are those of the oldest pack that has sessions left; when none has any left, those of the newest pack

#### Scenario: a small gym plan sold on top of a long plan with training
- **WHEN** "Annual + PT 48" runs with 200 days left, it started with no gym plan running, and the desk sold "Zumba monthly" that ends in 30 days
- **THEN** the app goes on showing "Annual + PT 48" with its last day and its sessions, as before

#### Scenario: a small gym plan sold after a renewal with training that was started early
- **WHEN** "Quarterly + PT" started a few days before the old "Monthly" ended, and the desk sold "Zumba monthly" that runs now and ends first
- **THEN** the app shows "Zumba monthly" with its last day and the sessions, and "Quarterly + PT" as the next plan from the day after; no "Renew" (accepted, design D1a)

#### Scenario: the pack runs on over a renewal
- **WHEN** Asha bought "PT 12" during "Monthly", then renewed "Monthly", and the pack ends after the new "Monthly"
- **THEN** the app shows the new "Monthly" with its last day and the sessions, and "PT 12" as the next plan

#### Scenario: a cancelled pack
- **WHEN** the pack is cancelled
- **THEN** no training line shows

#### Scenario: an old app version
- **WHEN** the member's app was never updated
- **THEN** it shows the same, because only the server's answer changed

#### Scenario: no internet
- **WHEN** the phone has no internet
- **THEN** the app shows the kept answer with its "Updated" time, as before, and the right one after the next read

#### Scenario: still works: a member with no pack
- **WHEN** a member has only gym plans
- **THEN** each field of the answer is the same as before

#### Scenario: still works: a plan sold with training sessions in it
- **WHEN** the only running plan is "Quarterly + PT" with 12 sessions
- **THEN** it is the current plan with its sessions, as before

#### Scenario: still works: a member on a pass
- **WHEN** the member trains on a pass of another company
- **THEN** the app says so and gives no reminder to renew, as before

#### Scenario: still works: join and desk answers
- **WHEN** the number is not on the list, is shared, waits at the desk or was declined
- **THEN** the answer is as before

#### Scenario: still works: check in and ask a trainer
- **WHEN** a member with a running gym plan or a running pack checks in or asks a trainer
- **THEN** both work as before

Not a case here: signed out and no gym (the server refuses the key before this rule), a paused plan (its new last day is in the plan itself), a second phone (the same answer).

### Requirement: "Gym closed" rings, and a note to one member uses up nothing
The server SHALL give a "Gym closed" message a phone pop-up while fewer than 10 messages stand on that day. It SHALL count toward "quiet after two" for a message to many only the messages that were not a note to one single member. A note to one member that stands outside the count (R-1251: the first 2 of a day to that member) SHALL ring; a further one SHALL go by the count of all messages that are in it, as before.

#### Scenario: closed as the third message (the reported case)
- **WHEN** the gym sent two messages to all members and then sends "Gym closed"
- **THEN** the phones show a pop-up

#### Scenario: two notes to single members
- **WHEN** the owner sent "Well done" to Asha alone and to Ravi alone, and then sends an announcement to all
- **THEN** the phones show a pop-up for the announcement

#### Scenario: still works: many notes to one member
- **WHEN** the owner sends 3 notes to Asha alone on one day
- **THEN** all three show a pop-up: the first two stand outside the count (R-1251), and the third is the first message in it; after two messages to all, the third note reaches the app without a pop-up

#### Scenario: a group
- **WHEN** two messages went to groups of two or more members
- **THEN** they count, and the next announcement is quiet, as before

#### Scenario: a timed "Gym closed"
- **WHEN** "Gym closed" is set for tomorrow and two messages are already set for tomorrow
- **THEN** it rings at its time

#### Scenario: a day that is full of timed messages
- **WHEN** 10 messages that were written on earlier days are set for tomorrow, and "Gym closed" is set for tomorrow too
- **THEN** it reaches the app with no pop-up, and the page says so before sending

#### Scenario: the words before sending
- **WHEN** the owner writes a "Gym closed" message as the third of the day
- **THEN** the page says "This is your 3rd message today. A “Gym closed” message still shows a phone pop-up."

#### Scenario: still works: a third announcement
- **WHEN** the third message of the day is an announcement, a timing change, a reminder, an offer or an event
- **THEN** it reaches the app with no pop-up, and the page says so before sending

#### Scenario: still works: ten a day
- **WHEN** ten messages were sent
- **THEN** the next one is refused, also "Gym closed"

#### Scenario: still works: a message taken back
- **WHEN** a message was taken back
- **THEN** it does not count

Not a case here: a member who switched off the gym's messages, or has no app: no pop-up reaches them, as today.
