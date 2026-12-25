# Account delete (member app, panel Worker)

## ADDED Requirements

### Requirement: Delete my account deletes the server copy and keeps the phone's workouts (today)
"Delete my account" (Settings > Your data > Backup and restore, and Settings > "Erase or start over" > "Delete my
account") stops the copy, waits for a running copy, deletes the account's server copy (member_account_delete) and
signs out on this phone. The workouts on the phone stay. A login that is also a gym role is kept ('kept'). Offline:
nothing is deleted and the copy goes on.

#### Scenario: still works: delete for a Google account
- WHEN a member signed in with Google (either phone, no Apple identity) taps "Delete my account" and confirms, online
- THEN no Apple sheet shows, the account is deleted, the done line is today's "We deleted your MettleUp account…" with no Apple line, and the phone's workouts stay

#### Scenario: still works: delete offline
- WHEN the member confirms the delete with no internet
- THEN nothing is deleted, the copy goes on, and the existing offline words show (no Apple line)

#### Scenario: still works: erase with a kept gym login
- WHEN a member whose login is also a gym role chooses "Erase or start over" > "Delete my account"
- THEN the erase ends with "This phone is cleared." as today, also when an Apple line follows the kept words

#### Scenario: kept-login words name no company
- WHEN the server keeps the login for a gym role (any sign-in way)
- THEN the done words say "Your sign-in stays because your gym uses it."

### Requirement: Deleting an Apple account also removes MettleUp from Sign in with Apple
On iPhone, when the account has an Apple identity, Apple's sheet gives a one-time code; the panel Worker deletes the
account FIRST and then revokes at Apple. A failed delete revokes nothing. Only a closed Apple sheet or a failed delete
stops the delete. Nothing from Apple is stored; Apple's user id leaves the phone's keychain at delete and sign-out.

#### Scenario: iPhone Apple account, online, Apple reached
- WHEN an iPhone member signed in with Apple taps "Delete my account" (Backup and restore, or Erase or start over)
- THEN the question shows 'When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".' (on Erase or start over the same line names its own button, "Delete my account")
- AND after that tap Apple's sheet asks to confirm, the Worker deletes the account and then revokes, and the done line has no Apple line
- AND MettleUp no longer shows in iPhone Settings > her name > Sign-In & Security > Sign in with Apple (his TestFlight check)

#### Scenario: iPhone Apple account, she closes Apple's sheet
- WHEN she closes Apple's sheet (either entry point)
- THEN nothing is deleted, the copy goes on, and 'We did not delete your account because you closed Apple's screen. To delete it, tap "Delete my account" again and confirm with Apple.' shows

#### Scenario: iPhone Apple account, the delete fails on the server
- WHEN the Worker answers that the delete failed
- THEN Apple was not told, the copy goes on, the existing failure words show, and she stays signed in (no sign-out at the next start)

#### Scenario: iPhone Apple account, the answer of the delete is lost
- WHEN no answer comes within 45 s, or the Worker answers that it does not know if the delete is done
- THEN the app asks the server every 5 seconds, until 40 seconds after the sending, whether the account is still there, and the button says "Working…" (on Erase or start over: "Erasing…")
- AND as soon as it is gone, the delete ends as done, with the iPhone Settings line
- AND when it is still there at the end or that is not known, the copy goes on and the existing failure words show

#### Scenario: the answer of the delete is lost, and a gym also uses the login
- WHEN the account is still there, but nothing is online any more of what this phone had sent
- THEN the delete ends as done with the words of a kept sign-in and the iPhone Settings line
- AND a phone that had sent nothing, or gets no answer to the count, never ends this way

#### Scenario: a lost delete answer never locks her out of her own workouts
- WHEN the account is gone, but the phone could not learn it (no internet), and she taps delete again or opens the app again
- THEN the app asks the server, ends the delete, and forgets whose copy it held
- AND her next sign-in on this phone is let in, and her workouts are still on the phone

#### Scenario: a copy never runs on behind Apple's sheet
- WHEN Apple's sheet closes with a code and a copy started meanwhile, or another sign-in is on the phone
- THEN the copy is stopped before the delete is sent, and nothing is deleted when the sign-in is not the one that she confirmed for

#### Scenario: erase, the Apple link stays
- WHEN she deletes with "Erase or start over" and the Apple link could not be removed
- THEN the phone is cleared, a notice shows the Apple line for her phone until she taps "Close", and then the welcome opens

#### Scenario: another person's Apple ID was refused on this phone
- WHEN a sign-in with Apple was refused because the phone has another person's workouts, and the phone's own Google member then deletes
- THEN no W1, no Apple sheet and no Apple line show

#### Scenario: iPhone Apple account, the Apple key is not set or Apple's sheet errors
- WHEN the Worker answers OFF, or Apple's sheet fails with an error other than closed
- THEN the account is deleted the direct way and the done line ends with 'We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple", then MettleUp, and stop using it.'

#### Scenario: iPhone Apple account, deleted but Apple's revoke failed
- WHEN the Worker answers deleted with revoked false
- THEN the done line ends with the same iPhone Settings line

#### Scenario: iPhone Apple account whose login is kept for a gym role
- WHEN the server answers 'kept'
- THEN the Apple link is still revoked after the delete, and the kept words show (with the Apple line only if the revoke failed)

#### Scenario: iPhone, another Apple ID on the phone
- WHEN the Apple ID in Apple's sheet is not the account's Apple identity
- THEN the account is deleted, Apple is not asked to end any link (that Apple ID can belong to another person who uses MettleUp), and the done line ends with the iPhone Settings line

#### Scenario: iPhone Google account that also has an Apple identity (same email)
- WHEN she deletes
- THEN Apple's sheet shows (with W1 in the question only when she signed in here with Apple), and the rest is as for an Apple account

#### Scenario: Android account with an Apple identity
- WHEN an Android member whose account also has an Apple identity deletes
- THEN no Apple sheet shows, the account is deleted, and the done line (Backup and restore) or the notice after the erase holds 'Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple", then MettleUp, and stop using it.'

#### Scenario: Apple line never reaches a member who never used Apple
- WHEN a Google or phone member's identity read fails (offline, server error)
- THEN no Apple sheet shows and no Apple line is added (her stored sign-in way is not Apple; an old Apple ID left on the phone by another sign-in changes nothing)

#### Scenario: app killed during Apple's sheet
- WHEN the app is killed while Apple's sheet is open
- THEN nothing was deleted; on the next open she is still signed in and can delete again

#### Scenario: second phone signed in to the same account
- WHEN she deletes on phone A while phone B is signed in to the same account
- THEN phone B behaves as after today's delete; phone B never shows an Apple sheet

#### Scenario: Worker refuses a caller who is not signed in
- WHEN a request to the delete or revoke route has no valid sign-in
- THEN the Worker answers 401 and never calls Apple or deletes anything

#### Scenario: sign-out clears Apple's user id
- WHEN a member signed in with Apple signs out or deletes
- THEN Apple's user id is removed from the phone's secure store

#### Scenario: the phone loses its internet after the delete was sent
- WHEN the phone disconnects or the app is closed while our server works on the delete
- THEN the server finishes the delete and still asks Apple to end the link

#### Scenario: someone opens the self-test route again and again
- WHEN the self-test route is read many times in 5 minutes in one place
- THEN Apple is asked once, and the others get the kept answer

#### Scenario: the Apple key works on the live server
- WHEN the self-test route is read after the deploy
- THEN it answers `{ key: 'ok' }` (a dated live read), before the App Store submission

States that do not apply: new member and no gym (no account, no delete button); paused, plan expired, request pending
(the delete does not depend on the gym state).

### Requirement: The under-18 delete also removes the Apple link
At the "Delete and continue" tap, the under-18 delete asks Apple once (iPhone, signed in, Apple identity), revokes,
and always deletes. When the link could not be removed, the done line says how to remove it.

#### Scenario: under 18, iPhone Apple account, signed in
- WHEN an under-18 member signed in with Apple taps "Delete and continue" (its question shows the same Apple line, naming "Delete and continue") and confirms with Apple
- THEN the Apple link is revoked and the account is deleted as today

#### Scenario: under 18, the app closes in the first seconds
- WHEN the app closes straight after "Delete and continue", before Apple's sheet
- THEN the delete is saved already, and it runs at the next start without a new question

#### Scenario: under 18, Apple sheet closed or Apple not reached
- WHEN she closes Apple's sheet, or the Worker does not answer revoked
- THEN the delete still runs, and the 'deleted' line adds the iPhone Settings Apple line, kept across a restart

#### Scenario: under 18, the link is removed but the delete waits for the internet
- WHEN Apple's link was revoked, the delete could not finish, and the app is opened again
- THEN the start check does not sign her out, and the delete runs by itself

#### Scenario: under 18, signed out at the tap, Apple account known on the phone
- WHEN the stored sign-in way is Apple, and she is signed out
- THEN no sheet shows; when the job finishes, the 'deleted' line adds the Apple line for her phone

#### Scenario: still works: under-18 retries on app open
- WHEN the job is not done and the app opens
- THEN it retries the delete with no Apple sheet

#### Scenario: under 18, signed out on iPhone
- WHEN the job needs a sign-in on iPhone
- THEN the line is "We cannot delete your saved copy while you are signed out. Sign in so we can delete it, or write to us in Settings > Help and feedback." with the buttons "Sign in with Apple" and "Sign in with Google"

#### Scenario: under 18, signed out on Android
- WHEN the job needs a sign-in on Android
- THEN the same line shows with today's sign-in button
