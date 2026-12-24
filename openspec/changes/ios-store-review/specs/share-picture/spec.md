# Share picture (member app)

## ADDED Requirements

### Requirement: Share as a picture (today)
The share sheet shows a preview of the picture, lets the member pick size, background and gym, and "Share picture"
draws a PNG of the picked size and opens the phone's share list. Used after a finished workout, on a saved workout,
on the monthly report and year in review, in the Profile feed, and for a before/after of two progress photos.

#### Scenario: still works: Android share picture
- WHEN an Android member taps "Share picture" (any size, any background)
- THEN the PNG has exactly the picked size and looks as today (same code path, unchanged)

#### Scenario: still works: preview on iPhone
- WHEN the iPhone share sheet opens
- THEN the preview shows the whole picture at the same size and place as today

### Requirement: The iPhone share picture has the picked size and fills it
On iPhone the exported PNG has exactly the picked picture's width and height in pixels, with the workout filling it.

#### Scenario: iPhone, first workout shared (his reported case)
- WHEN an iPhone member finishes a first workout and taps "Share picture" with the default size
- THEN the PNG is the picked size (for example 1080 x 1350), the app logs "[share] picture 1080x1350", and the picture shows the whole workout edge to edge, not in one corner

#### Scenario: iPhone, every size and background
- WHEN she picks each size and each background (dark, light, clear) in turn
- THEN each PNG is that size, and clear stays see-through around the words

#### Scenario: iPhone with a 2x screen
- WHEN the phone's screen scale is 2
- THEN the PNG is still the picked size (the size helper divides by the phone's own scale)

#### Scenario: iPhone, gym logo shown
- WHEN the gym logo is on the picture
- THEN the logo shows in the PNG at its place, as in the preview

#### Scenario: wrong size is reported
- WHEN a PNG's size differs from the picked size
- THEN the app writes "[ForgeErr] share picture size <w>x<h> wanted <pw>x<ph>" to its log

States that do not apply: gym states, offline (drawing needs no internet), second phone (nothing is shared between
phones).
