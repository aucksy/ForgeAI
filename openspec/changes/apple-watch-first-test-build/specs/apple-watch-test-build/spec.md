# The Apple Watch test build

Member states (new, unverified, paused, signed out) do not apply: no member gets anything of this change. X = the version, N = the number of the run (design.md).

## ADDED Requirements

### Requirement: A normal iPhone upload stays as it is
An upload with `watch` off, or with no input at all, SHALL build, sign and send the same iPhone app with the same steps as before this change. New SHALL be only four things: the build number is the run number, a re-run of the job `upload` stops, a warning, and a stop when the watch app is inside before its public release.

#### Scenario: still works: the normal iPhone upload
- **WHEN** `ios-release.yml` starts with no input, as `release.py` does, or with `watch` = `off`
- **THEN** the steps of before run in the same order with the same conditions, the export options are the same byte for byte, and the app has no watch app, no `MettleUpWatchLink` and no mark "internal only"
- **AND** the only new steps stop a re-run, write the build number, read it back, warn, and look that no watch app is inside
- **AND** a refusal of the iPhone release check stops the run as before

#### Scenario: still works: a waiting normal upload
- **WHEN** a normal upload waits and a watch build starts, or the other way round
- **THEN** both run, and neither throws the other out

#### Scenario: still works: "What is live"
- **WHEN** a chat looks for the newest normal iPhone build in the list of runs
- **THEN** a watch run has the title "Apple Watch test build for Aakash, try" or "..., upload", and a normal run has the title of before

#### Scenario: still works: the beta review for "Friends test"
- **WHEN** Apple has 0.87.0 (1) and the newer watch build 0.87.0 (57), and the beta review of 0.87.0 starts
- **THEN** it takes 0.87.0 (1), also when Apple did not set the mark on 57
- **AND** when GitHub does not give the list of watch runs, it ends red and sends nothing
- **AND** reading only and the change of the public link limit work as before

#### Scenario: still works: the other script tests
- **WHEN** `ci.yml` runs
- **THEN** the step that got the four new tests runs all its old ones too

### Requirement: The build number is the run number
In EACH run of `ios-release.yml`, also with `watch` off, the iPhone app, each extension and the watch app SHALL have the run number as their build number. The archive SHALL be read back before anything is sent.

#### Scenario: still works: a normal build has the run number as its build number
- **WHEN** run 57 of `ios-release.yml` makes a normal build with `watch` off
- **THEN** the app and each extension say 57 and not 1, the version is the one of `app.json`, and nothing else in the app is different

#### Scenario: a second build of the same version
- **WHEN** Apple has 0.87.0 (1) from before this change, or 0.87.0 (57), and run 58 sends 0.87.0 again
- **THEN** its number is 58, higher than the one that Apple has, so the older build does not stop it

#### Scenario: a normal build after a watch build
- **WHEN** the watch build 0.87.0 (58) was sent and a normal run starts after it
- **THEN** the normal build has 59 or more, and the two never have the same number

#### Scenario: a wrong number in the archive
- **WHEN** the app or one extension in the archive has another number
- **THEN** the run stops before anything is sent, and names the file, the number found and the number wanted

#### Scenario: somebody presses "Re-run" on an upload
- **WHEN** the job `upload` of run 57 is started a second time, whether its build is at Apple or not
- **THEN** it ends red in seconds, before the checkout, and says: look in TestFlight for build 57, and when it is not there, start a new run with the command that it prints
- **AND** a re-run of only the job `watch-after` is not stopped

#### Scenario: no Info.plist is found
- **WHEN** the project names no `Info.plist`, names one that is not there, or the archive has none
- **THEN** the run stops and says which

#### Scenario: a new extension
- **WHEN** a later version has a widget or a Live Activity
- **THEN** it gets the same number with no change of the workflow

### Requirement: The signing can be tried with nothing sent
With `watch` = `try` the workflow SHALL build the iPhone app with the watch app inside, sign it for the App Store and stop. It SHALL NOT send a build to Apple.

#### Scenario: Apple signs both apps
- **WHEN** he has said yes to the app name and `watch` = `try` runs
- **THEN** the run is green and names id, version, number and profile of both apps, and TestFlight has no new build

#### Scenario: a check cannot be read in a try
- **WHEN** `watch` = `try` runs and Apple or GitHub gives an error for a check before the app name
- **THEN** the run warns and goes on; with `watch` = `upload` it stops

#### Scenario: the export could change the live iPhone app
- **WHEN** `watch` = `try` or `upload` runs, and the app id `com.mettleup.app` lacks a right that `app.json` asks for, or Apple does not say which rights it has
- **THEN** the run stops before the Mac and before the app name is made, and names what is missing

#### Scenario: Apple refuses the app name
- **WHEN** the key may not make the name `com.mettleup.app.watchkitapp`
- **THEN** the run ends red after about 1 minute with Apple's words, and no Mac has started

#### Scenario: the name is there already
- **WHEN** the name was made before
- **THEN** nothing is made a second time and the run goes on

### Requirement: What the test build holds
Both apps SHALL have the same version and the same number N, and the number SHALL be higher than each build of that version at Apple.

#### Scenario: what the build holds
- **WHEN** the archive is made
- **THEN** it has one watch app, both apps say X (N), there is no Apple Health text and no background mode, the watch app has no right, and the iPhone app has exactly the rights of a normal build; else the run stops before the export

#### Scenario: the icon is missing
- **WHEN** the watch app has no icon
- **THEN** `try` warns and goes on, and `upload` stops

#### Scenario: Apple has no normal build of this version
- **WHEN** `watch` = `upload` starts and X was never sent as a normal build
- **THEN** the run stops before the Mac and says so, because Apple would refuse the normal one afterwards

#### Scenario: the commit is older than his iPhone app
- **WHEN** the commit of the newest green normal upload is not inside the commit, or Apple has a normal build with a higher version
- **THEN** the run stops before the Mac, because an older app must not open the workouts of a newer one

#### Scenario: the commit is not tested
- **WHEN** main is not inside, the real watch pages are missing, or `ci.yml`, `apple-watch.yml` or `ios.yml` has no green run for the same app files
- **THEN** `upload` stops before the Mac and names what is missing

#### Scenario: a normal upload is on its way
- **WHEN** a normal upload waits or runs and `watch` = `upload` starts
- **THEN** the watch run stops, so its higher number cannot block the normal build

### Requirement: Only Aakash gets it
A test build with the watch app SHALL reach one tester, Aakash, and SHALL NOT be able to go to outside testers or to App Review.

#### Scenario: the right mark and the right group
- **WHEN** `watch` = `upload` has sent the build
- **THEN** Apple calls it internal only, the group "Apple Watch test" has one tester, and the last line says "other testers: 0"

#### Scenario: the Mac job goes red after the build was sent
- **WHEN** `watch` = `upload` has sent the build and the Mac job ends red
- **THEN** the mark and the group are checked all the same; and when nothing was sent, the last job says so

#### Scenario: his Apple Account does not match
- **WHEN** the address in the secret is no user of the Apple team, or there is no secret
- **THEN** `upload` stops before the Mac and says "does not match", with no address in the log

#### Scenario: an error of Apple holds an address
- **WHEN** any error text has an email address, also written with `%40`
- **THEN** the log shows "(email)" in its place

#### Scenario: Apple does not set the mark
- **WHEN** the build has no mark "internal only"
- **THEN** it is switched off in the same run, the run is red, and nobody can install it

#### Scenario: another group gets each build by itself
- **WHEN** an internal group with other people in it has automatic distribution
- **THEN** the run stops before the Mac and says how many people, with no name and no address in the log

#### Scenario: somebody starts the beta review
- **WHEN** the only build of a version that is not switched off is the watch build
- **THEN** the beta review ends with "no processed build" and gives nothing to anybody

#### Scenario: the beta review while a watch build is not checked
- **WHEN** a watch build was sent and the step `mark` of its last job is not green
- **THEN** the beta review stops before it sends anything, and gives the command that starts only that job again
- **AND** when `mark` is green and only the group or the tester failed, the beta review goes on

#### Scenario: Apple refuses the watch build
- **WHEN** Apple calls the build failed or invalid
- **THEN** the last job warns and ends green, nobody can install the build, and the beta review of the normal app goes on

#### Scenario: the last job ends red
- **WHEN** the check of the mark, the group or the tester ends red and the build is not switched off
- **THEN** the log says that build N may be at Apple and is not checked, with the command that starts only this job again

#### Scenario: an older watch build is still on without the mark
- **WHEN** `watch` = `upload` starts and Apple has such a build
- **THEN** the run stops before the Mac and names its number

### Requirement: He is told before the watch app goes
A normal upload SHALL warn when a watch test build was sent before.

#### Scenario: a normal upload after a watch build
- **WHEN** the list of runs has a sent watch build and `watch` is off
- **THEN** the run warns that the watch app leaves his watch, with the sets that wait there, and goes on

#### Scenario: no watch build was ever sent
- **WHEN** the list has none
- **THEN** there is no warning

#### Scenario: the list of runs cannot be read
- **WHEN** GitHub gives no answer after three tries
- **THEN** the normal upload warns that it is not known, and goes on

#### Scenario: after the public release
- **WHEN** the script runs with `--stop` and a watch build was sent
- **THEN** it ends red

#### Scenario: he updates with a set that waits
- **WHEN** he follows his list before he installs a normal build
- **THEN** he opens MettleUp on the iPhone first and sees each set ticked, so no set is lost
