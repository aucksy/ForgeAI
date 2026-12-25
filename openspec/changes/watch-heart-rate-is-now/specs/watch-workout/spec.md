## ADDED Requirements

### Requirement: The heart rate on the watch is the one of now
In an open workout the watch SHALL show a heart rate as live only when the newest reading of its sensor is a real number that the sensor does not call bad. A bad mark SHALL count only after the sensor gave a good mark since it started (it starts when MettleUp opens on the watch, and again each time the screen lights up). In each other state it SHALL show the previous good number in grey for at most 10 seconds, and then "Reading…", or at once "Check strap" when the sensor says that the watch is off the wrist. It SHALL NOT show a bare "—" while the sensor runs. This holds on the set page, on the effort question, on "Not saved", in the rest and on the app's own dimmed screen.
#### Scenario: H1 the strap is loose and the sensor marks its number as bad
- **WHEN** the watch showed 140 from a reading with a good mark, and the next reading is 75 with the mark "no contact" or "unreliable"
- **THEN** 140 stays in grey, 75 never shows, and 10 seconds after the reading of 140 the words "Reading…" show
- **AND** the next good reading, 138, shows at once in white
#### Scenario: H2 no good number yet
- **WHEN** the sensor says that it reads, and no reading came yet, or only 0
- **THEN** "Reading…" shows on the bright and on the dimmed screen, never "—" and never an empty place
#### Scenario: H3 the sensor sends 0 after a good number
- **WHEN** the watch showed 140 and the sensor then sends only 0
- **THEN** 140 stays in grey for 10 seconds after its own reading, and then "Reading…" shows
#### Scenario: H4 a watch that gives no mark
- **WHEN** a reading has no mark, an unknown mark, or the mark "low", "medium" or "high"
- **THEN** its number shows as live, as today
#### Scenario: H5 the watch comes off for a set and goes back on
- **WHEN** they take the watch off in a workout with the screen on, and put it back on after the set
- **THEN** the number goes and "Check strap" shows as soon as the sensor says so; back on the wrist "Reading…" shows, and then a new number
- **AND** the number from before never comes back, also when a late number came while the watch was off the wrist
- **AND** a watch that locks or goes dark when it comes off starts with "Reading…" when MettleUp is on the screen again
#### Scenario: H6 heart rate is not allowed, or is taken away in a workout
- **WHEN** they said no to heart rate, or switch it off in the watch's settings in the middle of a workout (Android then closes MettleUp on the watch), and open MettleUp again
- **THEN** no heart, no words and no "—" show, the steps stand alone in the middle of the rest, and the sets and the rest work
- **AND** a watch with no heart sensor shows the same
#### Scenario: H7 a watch that calls every number bad
- **WHEN** each number above 0 since the sensor started has the mark "no contact" or "unreliable"
- **THEN** its numbers show as live, as today, and the watch does not stay on "Reading…"
- **AND** each time the screen lights up again the first numbers show at once, as today, also when the sensor calls them bad
#### Scenario: H8 the phone is away
- **WHEN** the phone is away or its app is closed
- **THEN** the heart rate on the watch works as always, because it comes from the watch's own sensor
- **AND** the watch sends no heart rate to the phone, before, during or after the workout, and writes no heart rate in its log, only the word of the sensor's mark
#### Scenario: H9 the sensor does not work at all
- **WHEN** the watch says that heart rate is not available now, or refuses to start it
- **THEN** the bright screen shows a grey "—" and the dimmed screen shows no heart, as today
- **AND** numbers with a bad mark that still come do not change this when a good one came before; the next good number does
#### Scenario: H10 the sensor's state is unknown
- **WHEN** the sensor says that its state is unknown, and no number came yet
- **THEN** "Reading…" shows on the bright and on the dimmed screen, never "—" and never an empty place
#### Scenario: H11 a good and a bad reading come together
- **WHEN** one delivery has the reading 138 with a good mark and after it 75 with a bad mark
- **THEN** 138 shows in grey for 10 seconds, and 75 never shows
#### Scenario: still works: a steady pulse
- **WHEN** 60 good readings of the same number come in a minute
- **THEN** the number stays white for the whole minute, and the screen is drawn one time for it
#### Scenario: still works: the set page, the effort question and "Not saved"
- **WHEN** a good number comes and one of these three pages is open
- **THEN** the number shows there in white, at the same place and in the same style as before
#### Scenario: still works: the app's own dimmed screen
- **WHEN** "Always-on screen" is off and the app dims itself in a workout
- **THEN** the heart rate still shows there and changes, and after 12 minutes with no use and no change the app lets the screen go and the heart sensor stops
#### Scenario: still works: the watch's own dimmed screen
- **WHEN** "Always-on screen" is on and the watch dims
- **THEN** no heart rate shows and its sensor does not run; the rest still counts each second
#### Scenario: still works: heart rate and steps in the rest
- **WHEN** a rest runs and both are allowed
- **THEN** the heart rate stands left and the steps right, at the same places with a number, with "Reading…" and with "Check strap", and the steps go on after MettleUp was left and opened again
#### Scenario: still works: a phone change while the watch lies on a bench
- **WHEN** the sensor said for a minute that the watch is off the wrist, and they log a set on the phone
- **THEN** this does not keep the watch's screen on, as today
#### Scenario: still works: a screen reader
- **WHEN** a grey number shows
- **THEN** the screen reader says "last reading 140 beats per minute", and for "Reading…" and "Check strap" it says these words
#### Scenario: still works: leaving MettleUp
- **WHEN** in an open workout they go to the watch face or to another app, or the screen goes off, and come back
- **THEN** the heart sensor stops as today, and back in MettleUp "Reading…" shows and then a new number
#### Scenario: still works: without MettleUp Plus, and no workout
- **WHEN** the watch app is locked, or no workout is open and no rest runs
- **THEN** no heart rate shows and its sensor does not run
#### Scenario: still works: the watch's own Allow box
- **WHEN** they tap "Allow" for heart rate and answer the watch's own box
- **THEN** back in MettleUp the heart rate starts by itself in the next workout, and no question comes twice
