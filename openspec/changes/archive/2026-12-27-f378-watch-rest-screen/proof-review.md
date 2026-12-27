# Review of the proof round (24 Dec 2026, a fresh reader, read only)

What was read: the commits after 11e545fd6 up to 1a63f7fda (tests and cloud checks for the promises that had no proof, in
the six watch changes). Nothing was compiled or run. **No find that loses, doubles or changes a set.** The moved
decisions (`StepsRule.keeps`, `askAfter`, `WatchAsks.reopened`, `LogFlow.tick`, `WatchActions.endRest`) are the same as
before. `WatchActions.onSend` does nothing in the real app.

| # | P | What | Answer |
|---|---|---|---|
| 1 | P2 | K-steps-dim could say FAIL on a good app: one slow time without new steps was enough | Repaired: only "more than 2 seconds later" is a fault. Tried with 5 pairs of times |
| 2 | P3 | `ClosedAppDoneTest.theRestCardShowsAndTheEndRingsOnce` had 1 second of real time; a slow machine could miss it | Repaired: the code is loaded first, and there are 1.4 seconds. The alarm counts from 1.5 seconds before the end |
| 3 | P3 | `BridgingSyncTest` needs the exact name of the watch's service | Checked in the public source of the library (`BridgingManager.ACTION_BIND_BRIDGING_MANAGER`): the same words. The source is the newest one, not the tag 1.1.0 |
| 4 | P3 | `uf510` stays green when "cut s6" or "cut s7" says NOT PROVEN | As planned: S7 and S2 become PASS only when both lines say PROVEN |
| 5 | P3 | No unit test sees when the page stops calling `WatchActions.endRest` | The cloud check K-end-rest taps the real line |
| 6 | not read | Does set 7 really show 60 x 6 after set 6 (`item7` of uf510)? | Read in the app's rule: a first-time exercise has no Target, so the next set takes the weight and the reps of the set above: 60 x 6 |
