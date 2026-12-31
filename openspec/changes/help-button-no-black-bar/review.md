# Review (goldfish-critic, plan and code, 29 Dec 2026)

| # | Find | Answer |
|---|---|---|
| 1 A | Gym tab with a gym: its list had no room at the end, the button lay on the last row | Room added; the test now reads each list, not only the file |
| 2 A | Import from Hevy or Strong: no room at all; the text '*/*' hid the page from the test | Room added while the page scrolls itself; the test reads it now |
| 3 B | Android drops the last scroll event at 32 ms: the button could stay away at the end | 16 ms on every page |
| 4 B | A screen reader scrolls the page and loses the button | It never steps aside with a screen reader on |
| 5 B | Pages with nothing fixed at the bottom still had the bar: gym chat, import steps, Exercises | They fill now, also Any exercise and Add exercise to a routine |
| 6 B | At rest the button can lie over a control | Accepted, as in most apps: scenario "a page at rest" added, the owner is told in one sentence, pictures at rest are in u1410look |
| 7 C | The same page opened twice starts with the button away | Each page that comes to the front brings it back |
| 8 C | A comment said more than the code | Comment corrected |
| 9 C | A button that the member dragged up can lie over a middle row | As before this change; she put it there |
| 10 C | The plan did not name Edit routine | Named |
