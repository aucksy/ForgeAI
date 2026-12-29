# Design: arrow-keys-and-open-pages

- **D1 The branch list.** A closed list changes with each arrow key or letter. When the last key was such a key, the branch waits: the list shows its name, and a line says "Press Enter to open this branch." Enter opens it; Escape, or going away from the list, takes it back. After a mouse, a finger, Enter or Space the pick opens at once, as before.
- **D2 Rows of choices.** One part (`radioKeys`) for four places, not for the plans in "Sell membership" (another plan clears the typed money): the next or the previous button is picked and gets the focus; after the last comes the first. The Tab key works as before.
- **D3 Many winners.** 4 at a time. A failure is kept, the others go on; four with no answer at all stop it (no internet). The line names at most 5 people, then "+2"; it stays above the list until the next tap. The server gives the days once for each person, so a second tap is safe.
- **D4 HQ was updated.** At most once in 15 minutes the page asks our own site for the marks (ETag) of its page, its style and its two scripts. Another mark than the first time is an update. No answer, a sign-in page or a missing mark says nothing. The page never reloads by itself; with typed words "Reload" asks first.
- **D5 An old alert.** When it is sure that nothing waits, HQ takes its own alert away from this device.
