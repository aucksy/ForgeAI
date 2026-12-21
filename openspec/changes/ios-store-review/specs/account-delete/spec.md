# Account delete (member app, panel Worker)

## ADDED Requirements

### Requirement: Delete my account deletes the server copy and keeps the phone's workouts (today)
"Delete my account" (Settings > Your data > Backup and restore, and Settings > Erase "Delete my account") stops the
copy, waits for a running copy, deletes the account's server copy (member_account_delete) and signs out on this phone.
The workouts on the phone stay. A login that is also a gym role is kept ('kept'). Offline: nothing is deleted and the
copy goes on.

#### Scenario: still works: delete for a Google account
- WHEN a member signed in with Google (either phone) taps "Delete my account" and confirms, online
- THEN no Apple sheet shows, the account is deleted, the done line is today's "We deleted your MettleUp account…" with no Apple line, and the phone's workouts stay

#### Scenario: still works: delete offline
- WHEN the member confirms the delete with no internet
- THEN nothing is deleted, the copy goes on, and the existing offline words show

#### Scenario: still works: erase with a kept gym login
- WHEN a member whose login is also a gym role chooses Erase > "Delete my account"
- THEN the erase ends with "This phone is cleared." as today, also when an Apple line follows the kept words

### Requirement: Deleting an Apple account also removes MettleUp from Sign in with Apple
On iPhone, when the signed-in account has an Apple identity, the delete first asks Apple to confirm (Apple's own sheet)
and the panel Worker swaps Apple's one-time code for a token and revokes it at Apple. The delete never waits on Apple:
only a closed Apple sheet stops it. Nothing from Apple is stored.

#### Scenario: iPhone Apple account, online, Apple reached
- WHEN an iPhone member signed in with Apple taps "Delete my account"
- THEN the question shows "When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple"."
- AND after "Delete account" Apple's sheet asks to confirm, the Worker answers revoked, the account is deleted, and the done line has no Apple line
- AND MettleUp no longer shows in iPhone Settings > her name > Sign-In & Security > Sign in with Apple (his TestFlight check)

#### Scenario: iPhone Apple account, she closes Apple's sheet
- WHEN she closes Apple's sheet
- THEN nothing is deleted, the copy goes on, and the line "We did not delete your account because you closed Apple's screen. To delete it, tap "Delete my account" again and confirm with Apple." shows

#### Scenario: iPhone Apple account, Apple or our server not reachable, or the Apple key is not set
- WHEN the Worker answers anything but revoked (OFF, APPLE_SWAP, APPLE_REVOKE, no answer in 15 s)
- THEN the account is still deleted and the done line ends with "We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple"."

#### Scenario: iPhone Apple account whose login is kept for a gym role
- WHEN the server answers 'kept'
- THEN the Apple link was still revoked first, and the kept-login words show (with the Apple line only if the revoke failed)

#### Scenario: iPhone Google account that also has an Apple identity (same email)
- WHEN she deletes
- THEN Apple's sheet shows (the question has no W1 line because her sign-in way is Google), and the rest is as for an Apple account

#### Scenario: Android account with an Apple identity
- WHEN an Android member whose account also has an Apple identity deletes
- THEN no Apple sheet shows, the account is deleted, and the done line ends with "Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple"."

#### Scenario: app killed during Apple's sheet
- WHEN the app is killed while Apple's sheet is open
- THEN nothing was deleted; on the next open she is still signed in and can delete again

#### Scenario: second phone signed in to the same account
- WHEN she deletes on phone A while phone B is signed in to the same account
- THEN phone B behaves as after today's delete (its next copy finds no account); phone B never shows an Apple sheet

#### Scenario: Worker refuses a code from another Apple ID
- WHEN the code's Apple ID is not the account's Apple identity
- THEN the Worker answers 403 NOT_SAME_APPLE_ID, revokes nothing, and the app deletes with the Apple line

#### Scenario: Worker refuses a caller who is not signed in
- WHEN the request has no valid sign-in
- THEN the Worker answers 401 SIGN_IN and never calls Apple

States that do not apply: new member and no gym (a member with no account has no "Delete my account"); paused, plan
expired, request pending (the delete does not depend on the gym state); slow network is covered by the 15 s rule.

### Requirement: The under-18 delete also removes the Apple link
At the "Delete and continue" tap, the under-18 delete asks Apple once (iPhone, Apple identity) and then always deletes.

#### Scenario: under 18, iPhone Apple account
- WHEN an under-18 member signed in with Apple taps "Delete and continue" and confirms with Apple
- THEN the Apple link is revoked and the account is deleted as today

#### Scenario: under 18, Apple sheet closed or Apple not reached
- WHEN she closes Apple's sheet, or the Worker does not answer revoked
- THEN the delete still runs, and the 'deleted' line adds the iPhone Settings Apple line (kept across a restart)

#### Scenario: still works: under-18 retries on app open
- WHEN the job is not done and the app opens
- THEN it retries the delete with no Apple sheet

#### Scenario: under 18, signed out on iPhone
- WHEN the job needs a sign-in on iPhone
- THEN the line is "We cannot delete your saved copy while you are signed out. Sign in so we can delete it." (the same on Android)
