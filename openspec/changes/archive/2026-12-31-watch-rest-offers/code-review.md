# Code review

A fresh helper read the finished code, the tests and the cloud checks on 29 Dec 2026 (nothing run). It found no serious fault in the app: the watch's box opens only from a tap on "Turn on", a second tap on Done cannot open it, and no path leaves "a box is open" on for ever. It found 7 points: 2 tests and 2 cloud checks that would go red on a right app, and 3 minor ones. All are repaired.

| # | Size | Find | Answer |
|---|---|---|---|
| 1 | blocker | watchContract.test.ts wants the exact old gate `mayOpenBox()`; two functions now hand `inRest` on | the test takes both forms, and has a sample of each; a gate with another word in it is still a fault |
| 2 | blocker | RestTapTest reads the button's hidden parts too ("Turn on", "steps") | it reads the merged tree, as a screen reader does |
| 3 | major | The cloud checks looked for the button 6 times and not for 25 seconds; a dim rest or an image with no heart sensor counted as a fault | 25 s by the clock, a wake touch on a dim rest, a second start; FAIL only on a bright rest where the log has no "steps: not available"; no heart sensor = INFO |
| 4 | major | One lost tap or one unread screen counted as a fault | up to 3 taps, the window in front says if the box is open, up to 5 answers; an unread screen or saved answer = INFO |
| 5 | minor | K-rest-offer-heart could pass with no hold of the screen, or fail on the usual dimming | the diary's "self-dim-on" is needed for PASS; dimming is read before "Allow" |
| 6 | minor | K-rest-offer-no had no line when K-rest-offer stopped early | an INFO line at both places |
| 7 | minor | A box that nobody answers kept the screen fully bright up to 12 minutes, longer with changes from the phone | after 2 minutes MettleUp lets the screen go and the watch's own timeout decides (BOX_HOLD_MS); back in front it holds again |
