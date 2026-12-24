# Critic review, 24 Dec 2026 (goldfish-critic, plan and code, read only)

| Find | True? | What changed |
|---|---|---|
| A1 An answer older than the tap brings the line back; two X's one after the other too | Yes, read in the code | `keepHere()` and one counter; unit tests; a browser test with two lines |
| A2 An X that was not saved still says "Removed" | Yes | The line stands again, with "Not saved. Check your internet and try again."; a browser test without internet |
| A3 The X on the fees line takes the live fees card out of the bell | Yes: 0156 makes `fee_due` news | No X on that line |
| B1 "Undo" is only for the newest X | Yes, as in the bell. The other line stays in the bell's History and opens from there | Nothing |
| B2 A double tap removes the next line too | Possible | A second X within half a second does nothing. The "Undo" bar floats, so it moves nothing |
| B3 More than 5 lines | Yes | Written in design.md |
| B4 "All their devices" is too broad | Yes | Written in design.md |
| B5 He may have meant a request | Possible | Said in the owner summary. A request keeps no X: the person still waits |
| B6 Tests missing | Yes | Two removals, no internet, the last line |
| B7 No help article | Yes | One sentence in "Use the Today page" |
| C1 A long name can go under the X | Possible | Long words break |
| C2, C3 | The bar floats; "New" is lost after "Undo", as in the bell | Nothing |
| C4 Another gym within 7 seconds | Possible | The bar goes when the gym changes |
