# The import page uses the repaired file reader (R-1158)

## Owner summary

**Today.** When a member imports workouts from a spreadsheet file (.xlsx), the app reads it with a library of 2022. Two faults of that version are public: a file made to do harm can change how the app works until it restarts, or can hold the app for a long time. No case is known with us, and the member must choose such a file by hand.

**After this change.** The app uses version 0.20.3, the same one that the gym panel uses. Both faults are repaired in it. A member sees no difference: the same files are read, with the same workouts.

**Cost.** Rs 0.

## Mentor view

- Right problem: yes, small. The gym panel got this repair before, and the app was forgotten.
- What not to build now: a change of every library that a public list names. Most of them run only while the app is built, never on a phone. They get their own round after the launch.

## Root cause

**What went wrong.** One library had two versions in one repository, and only one was repaired. **Stage that missed it:** the repair of the panel did not look for the same library in the app. **Lock:** a test holds that the repository has one version of this library, and that it is 0.20.2 or newer.

## What Changes

- apps/mobile/package.json and package-lock.json: the library at 0.20.3, one copy for the app and the panel. Its eight old helper libraries go out.
- One phone import (part u952) is a real spreadsheet now.

## Impact

| Journey | Still works |
|---|---|
| Import a .xlsx of Hevy or Strong (Android, iPhone) | the new test with spreadsheets, and the phone part u952 with a real .xlsx |
| Import a .csv | not read by this library, except UTF-16 text |
| The gym panel's import and export | the same version as before |

## Other side

Nobody else sees a change: the gym, the trainer and HQ get the same workouts.

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: audit
- Card: R-1158
- Critic review: done, 25 Dec 2026: review.md, 4 points, each answered
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: no screen, word or number changes
- No new design: nothing that a member sees changes
