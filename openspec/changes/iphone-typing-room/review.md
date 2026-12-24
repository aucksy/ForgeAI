# Critic points of the builder (25 Dec 2026)

| # | Point | Answer |
|---|---|---|
| 1 | Two rooms for one keyboard on a page with its own KeyboardAvoidingView | The property is on none of them; the unit test refuses it |
| 2 | The tab bar goes away while typing, so the room would be too small | Only on Android; on the iPhone the bar stays under the keyboard (D1) |
| 3 | A card that comes late pushes the box under the keyboard | True, and iOS sends no message then: D3 |
| 4 | D3 could pull the page back while she reads higher up | Only when the page changes its length with the keyboard open; it never scrolls up |
| 5 | D3 runs on each page that is open below this one | Now only on the page in front |
| 6 | The phone test looked green with a covered box | It typed a second time. Now it types one time (tasks 3.1) |
| 7 | The button under the code box can still lie under the keyboard | Yes. She can now scroll to it, and the Go key does the same |
| 8 | The search lists | Another fault (last results, not the box); listed in D5, not built |

# Critic review, 25 Dec 2026 (fresh reader, commit 0d9ac0415): repairs asked. Answers in this commit

| # | Find | Answer |
|---|---|---|
| 1 | MUST: a page behind hears every keyboard; with a "Done" bar on the box React Native scrolls it by the height of the keyboard (Workout tab after a workout) | D2: one hook, on only for the page in front, off only after an open keyboard closed. Tests of `typingRoomOn`; pictures 04b and 04c |
| 2 | MUST: a box that grows runs under the keyboard (messages, routine notes) | D3 is in the hook, on all 5 scrolling parts. Picture 4b, a message of about 8 lines |
| 3 | The joined Gym tab closes the keyboard at the first tap on a button | `keyboardShouldPersistTaps="handled"` on its ScrollView |
| 4 | A box taller than the free space: follow its bottom | `typingBoxTargetY`, when the box grew; `revealTargetY` is not changed |
| 5 | The note about sheets was wrong | Corrected in D3 |
| 6 | The page can move twice on a box with text | Judged in the pictures; no code now |
