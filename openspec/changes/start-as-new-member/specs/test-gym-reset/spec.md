# test-gym-reset

User states. Owner: online, offline, edits still saving, answer lost (timeout) then a second tap. Person: list only
(no app), app only, list + app, enquiry only; signed in with Google, signed in with a phone number, never signed in;
number proven or only typed; account made for the test or older than their first join here; two accounts for one
number; one account shared by two test members; left the gym before the reset; signed in with Google after joining;
also an owner, staff or trainer; has a Plus purchase; also a member of a real gym or a demo gym. Front desk, trainer,
real gym, demo gym. Member states inside the app (paused, expired, pending) do not apply: the person is removed
whatever their state.

## ADDED Requirements

### Requirement: Remove test member (today)

On the owner's test gym only, "Remove test member" removes one person and everything about them at that gym (0132,
0134), refuses real gyms (NOT_TEST_GYM), the front desk and trainers (OWNER_ONLY), and is locked offline and while
their edits are still saving.

#### Scenario: still works: Remove test member
- WHEN the owner of Crispy Curves removes a test member with "Remove test member"
- THEN the person and their gym rows go as before, and their app account stays
- AND Members says so: "You removed {name} and everything your gym had about them. Their MettleUp app account and workouts stay, and they can join your gym again as a new member with your gym code." (build, 3.2 review)

### Requirement: Start as a new member

On the owner's test gym, "Start as a new member" SHALL remove the person exactly as "Remove test member" does AND
delete each of their MettleUp app accounts that was made for this test and is not kept, in one step that either fully
happens or not at all.

#### Scenario: a Google-signed-in test member starts again
- WHEN the owner starts again a member who joined in the app with a Google account made on the day they joined
- THEN the person is gone from the gym, their app account and its saved copy are deleted, the copy waits 7 days in the
  support trash, and the panel shows the done line with the phone step

#### Scenario: a phone-number test member starts again
- WHEN the person signed in with their number and the gym holds that number as proven
- THEN the newest phone sign-in account of that number is deleted the same way

#### Scenario: an older account of the same number is never touched
- WHEN a number has two phone accounts (an old one and a newer one)
- THEN only the newer one is looked at; the old one stays, whatever happens to the newer one

#### Scenario: an account older than the test is reset too (0166)
- WHEN the found account was made more than 1 day before the person first joined this gym (for example a parent's own account on the test phone)
- THEN it is reset like any other found account, unless a keep rule (staff, Plus, real gym, another gym member) holds
- AND the pop-up no longer says an account made before they joined is kept (owner, 17 Dec 2026: "Yes, delete it")

#### Scenario: an account shared with another test member is kept
- WHEN the found account is also linked to another gym member
- THEN it stays untouched and the panel says "because it is also used by another gym member"

#### Scenario: a reset person joins again as new
- WHEN the same Google account or number signs in again after the reset
- THEN it is a new account with no saved workouts, no profile and no gym, and joining Crispy Curves makes a new member

#### Scenario: a typed number never finds an account
- WHEN the person is only on the list with a number typed by the desk
- THEN no account is deleted (even if a phone account of that number exists) and the panel shows the no-account line

#### Scenario: no account found
- WHEN the person never joined in the app, left the gym before the reset, or signed in with Google after joining
- THEN no account is deleted and the panel shows the no-account line with the in-app "Erase all data", then "Delete
  my account" step

#### Scenario: a staff account is kept
- WHEN a found account is an owner or trainer profile, or the person's proven number is a live staff number at any gym
- THEN that account and its saved copy stay untouched and the panel says "because it is also used by gym staff"

#### Scenario: a Plus account is kept
- WHEN a found account has a MettleUp Plus purchase
- THEN it stays untouched and the panel says "because it was used for MettleUp Plus"

#### Scenario: a real-gym account is kept
- WHEN a found account has a sign-in link or profile gym at a real gym, or the proven number is checked at a real gym
- THEN it stays untouched and the panel says "because it is also used at a real gym"

#### Scenario: a demo gym is not a real gym
- WHEN a found account's only other link is to a demo gym
- THEN the demo gym does not keep it

#### Scenario: one deleted and one kept
- WHEN one account is reset and another is kept
- THEN the panel shows the mixed line with the count deleted and the one reason

#### Scenario: a second tap after a lost answer
- WHEN the reset finished but the panel's answer was lost, and the owner taps again within 30 minutes
- THEN the call returns the first answer (nothing more is deleted) and the panel shows the same line

#### Scenario: the caller's own Plus records stay
- WHEN a reset account has no saved items
- THEN no Plus record of anyone else, including the caller, is deleted

#### Scenario: nothing happens when the removal fails
- WHEN the removal part refuses (for example NOT_FOUND with no recent finished reset)
- THEN no account is deleted

#### Scenario: real gyms, front desk and demo are refused
- WHEN a real gym's owner, the front desk, a trainer or the demo gym calls it
- THEN it is refused (NOT_TEST_GYM, OWNER_ONLY) and nothing changes; the button never shows there

#### Scenario: only Crispy Curves
- WHEN any gym other than Crispy Curves (7990a942-57f3-4154-bbaf-935bab0aa342) calls it, even one marked as a test gym
- THEN it is refused (NOT_TEST_GYM) and nothing changes

#### Scenario: another member is untouched
- WHEN one person is started again
- THEN every other member of the gym and their accounts stay

#### Scenario: the audit row names no person
- WHEN the reset finishes
- THEN HQ's audit log gets one "start_test_member_fresh" row with the target id, counts and kept codes only

### Requirement: The panel button and its words

#### Scenario: both buttons show for the owner of the test gym
- WHEN the owner of Crispy Curves opens a member page or the "Joined in the app" card
- THEN "Start as a new member" shows above "Remove test member", with the caption "These buttons only show on your test gym."

#### Scenario: the button asks first
- WHEN the owner taps "Start as a new member"
- THEN the pop-up "Start {name} again as a new member?" shows its words and "Keep member" closes it with no change

#### Scenario: offline and saving locks
- WHEN the owner is offline, or this person's edits are still saving
- THEN the button is locked ("Needs internet") or the pop-up shows the saving line, as for "Remove test member"

#### Scenario: the panel names the phone step
- WHEN the reset finishes with an account reset and none kept
- THEN Members shows once the done line, which ends with the Android step (press and hold the icon, "App info",
  "Storage", "Clear storage") and the iPhone step (delete the app and install it again)

#### Scenario: the panel says why an account was kept
- WHEN an account was kept and none reset
- THEN Members shows the kept line with the first reason in the order staff, Plus, real gym, another gym member (older only for a stored answer from before 0166)
- AND that line, the mixed line and the no-account line have the amber warning border; a full reset keeps the plain border (build, 3.2 review)

#### Scenario: Hinglish
- WHEN the panel is in Hinglish
- THEN every new line shows its Hinglish twin

### Requirement: Neighbours still work

#### Scenario: still works: Hinglish panel
- WHEN the old caption words are searched in apps/dashboard
- THEN only the new words remain, with their twin

#### Scenario: still works: support can bring back a reset copy for 7 days
- WHEN an account is reset
- THEN its saved copy rows are in member_copy_trash

#### Scenario: still works: the security test
- WHEN the security test lists every function callable without signing in
- THEN owner_start_test_member_fresh is on its list and _test_account_reset is callable by no role

#### Scenario: still works: demo has no test buttons
- WHEN "Start demo" opens a member page
- THEN neither button shows

#### Scenario: still works: real gyms never see or run it
- WHEN a real gym's owner opens a member page
- THEN neither button shows and the server refuses the call

### Requirement: The owner's own test numbers start fresh every time
The system SHALL treat a number on the owner's test list as free to join with, and SHALL reset its Google or Apple test account even when the number is also a staff number. It SHALL never delete a phone sign-in account that a staff or real-gym rule protects.

#### Scenario: the owner restarts himself on the test gym
- **WHEN** the owner taps "Start as a new member" on a person proven with a listed number that is also his staff number
- **THEN** that person's Google account and saved copy are gone, and the phone sign-in account of the number keeps its workouts

#### Scenario: a listed number is the sign-in of another account
- **WHEN** a signed-in member proves a listed number
- **THEN** the join goes on and "This number is on another account" does not show
