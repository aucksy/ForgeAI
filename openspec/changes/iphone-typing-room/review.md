# Critic points of the builder (25 Dec 2026). No fresh reader has read this plan yet

| # | Point | Answer |
|---|---|---|
| 1 | Two rooms for one keyboard on a page with its own KeyboardAvoidingView | The property is on none of them; the unit test refuses it |
| 2 | The tab bar goes away while typing, so the room would be too small | Only on Android; on the iPhone the bar stays under the keyboard (D1) |
| 3 | A card that comes late pushes the box under the keyboard | True, and iOS sends no message then: D3 |
| 4 | D3 could pull the page back while she reads higher up | Only when the page changes its length with the keyboard open; it never scrolls up |
| 5 | D3 runs on each page that is open below this one | The box is not inside those pages, so nothing moves |
| 6 | The phone test looked green with a covered box | It typed a second time. Now it types one time (tasks 3.1) |
| 7 | The button under the code box can still lie under the keyboard | Yes. She can now scroll to it, and the Go key does the same |
| 8 | The search lists | Another fault (last results, not the box); listed in D5, not built |
