# deletes-and-own-workouts: Deletes and repairs are all or nothing, and files hold only your own workouts (R-1289)

**Split from R-1132 on 25 Dec 2026, about 20:32 IST.** Why: R-1132 was one plan, but only a part of it is built and on main. The part that is not built now has its own card, so R-1132 says only what members really get. Nothing in this plan is proven, and nothing here is in the app.

## Owner summary

After this change, a delete or a repair that stops half-way changes nothing. A file or a text that you save holds only your own workouts, never the sample ones.

**When:** a later group, after the 2 January release is filled; the main manager picks the place.

**Questions for you:** none.

## Mentor view

Right to build: yes. It is about data that a member can lose, but each case is rare: something must fail in the middle of a delete or a repair. So it goes after the faults that many members meet.

## What changes

Tasks 3.1, 3.2, 4.1, 6.1 and 6.2 of the old plan: see tasks.md.

Goes away for users: nothing.

## Moved scenarios

- a delete stops half-way
- records fail after a delete
- the app closes during a record repair
- the "done" mark cannot be read
- the first starts cannot be read
- the exercises of a workout cannot be read
- sample data and one own workout
- sample data only
- the sample data is removed
- still works: delete a workout
- still works: the spreadsheet with no sample data is the same, letter for letter

## Root cause

The faults and their causes are in openspec/changes/saved-data-safe/proposal.md, "Root cause". The split changes no fault and no word of a scenario.

## Gate

- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Critic review: not done for this folder yet (task 0.1)
