# Apple Watch build (cloud and iPhone project)

User states do not apply here: this is how the apps are built.

## ADDED Requirements

### Requirement: The watch is in a build only when the switch is on
The iPhone project SHALL hold the watch app and the link key only when `METTLEUP_WATCH` is `1` at prebuild.

#### Scenario: still works: TestFlight build without the watch
- WHEN the iPhone app is built by today's simulator or TestFlight workflow, which do not set the switch
- THEN the project has no watch target, no link key and no `ExtensionStorage` part, a signed App Store export succeeds with the same entitlements as the newest TestFlight build, and the sleeping part never starts WatchConnectivity

#### Scenario: switch on
- WHEN the watch workflow builds with the switch on
- THEN the iPhone app holds the watch app `com.mettleup.app.watchkitapp`, whose companion id is `com.mettleup.app` and whose version equals the iPhone app's

#### Scenario: still works: gym alert ring on iPhone
- WHEN the iPhone app looks for the Android rest module for the gym alert ring
- THEN it finds none and uses today's iPhone way

### Requirement: The link is proven without a real watch
The cloud SHALL test the shared package on Linux and the two apps on paired simulators.

#### Scenario: bad connection test
- WHEN 1,000 made-up workouts run over a connection that loses, repeats and mixes up messages and ends either app at any step
- THEN every logged set gets one final answer and no workout holds a set twice

#### Scenario: paired simulators
- WHEN the test watch app logs the next set while the iPhone app has an open workout, on paired simulators (on a real iPhone and Apple Watch when probe P3 is no)
- THEN the iPhone shows that row ticked and the watch app shows the answer "saved"

### Requirement: Probe answers are written before app code
The slice 1 build SHALL NOT start before the answers P1 to P7 are written in design.md.

#### Scenario: probe finished
- WHEN the probe run has ended
- THEN design.md holds one dated answer with the run id for each of P1 to P7

### Requirement: Neighbours of the shared files keep working
The one-line additions to shared files SHALL change nothing for their other readers.

#### Scenario: still works: demo gym reads the app version
- WHEN the panel's demo gym reads the app version from the app settings file
- THEN it shows the same version as before

#### Scenario: still works: website and Plus words on iPhone
- WHEN someone opens the website or an iPhone member opens the MettleUp Plus page
- THEN the website still says "Coming soon" for the Apple Watch and the iPhone page still names no watch
