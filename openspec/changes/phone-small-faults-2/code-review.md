# Code review: phone-small-faults-2

One fresh reader, 28 Dec 2026, on aec4f224d. Read only, nothing was run. Serious finds: none.

| # | Find | Severity | Answer |
|---|---|---|---|
| 1 | "which exercises you did together" sounds like supersets only, and the notes of an exercise were not named. The test passed on the word "exercises" in that phrase | major | Repaired: "name, start, end, exercises, supersets and all your notes". The test asks for "supersets" and "all your notes" |
| 2 | The notice could close the under-18 question of the app's start | minor | Repaired: it waits until no other question stands there. New test |
| 3 | The phone test could go back to an old page of the phone's Settings | minor | Repaired: Settings is closed first. The permission starts "unset", as in uat-lab-1b-desk.yaml |
| 4 | A stale note after an erase or a failed refresh | nit | Repaired: no note after an erase, and "Add to what's here" never asks. A later Replace writes the note again |
| 5 | The four callers are proven by their source text only | nit | Accepted: no test of ours draws these pages. The file restore on the first pages gets the phone test. The Drive restore needs a Google sign-in, which no phone run has; its call stands one line after its done words |

Right in the reader's view: every restore path, Undo, erase, Android 12 and older, no circular import, old tests.
