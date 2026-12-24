# The check-in page on an iPhone

## ADDED Requirements

### Requirement: An iPhone sees how to get the app
The check-in page MUST show an iPhone where to get MettleUp when there is such a place, and MUST show the front desk too.

#### Scenario: TestFlight
- WHEN a member with an iPhone and no app scans the check-in poster
- THEN the page shows three steps with the gym code and the button "Get MettleUp with TestFlight"
- AND the front desk line stands under them, and nothing opens by itself
- AND the steps say that a new TestFlight needs a second tap on the button

#### Scenario: the app is there already
- WHEN the page opens inside another app on an iPhone that has MettleUp
- THEN a line says to scan the poster with the Camera app

#### Scenario: the gym server is slow
- WHEN the gym server gives no answer in 10 seconds
- THEN the page says "Try again" and names the front desk

#### Scenario: the App Store
- WHEN the App Store address is set
- THEN the steps and the button say "App Store" and lead there

#### Scenario: no place yet
- WHEN no address for iPhones is set, or it is not Apple's
- THEN the page says that the iPhone app is coming soon and names the front desk

#### Scenario: a computer
- WHEN the page opens on a computer
- THEN it names the front desk and says nothing about an iPhone app

#### Scenario: still works: Android check-in page
- WHEN an Android phone opens the page
- THEN it has "Check in with the MettleUp app" and Google Play, as before

#### Scenario: still works: gym link on an iPhone
- WHEN an iPhone opens the gym's own link
- THEN it goes straight to TestFlight, as before
