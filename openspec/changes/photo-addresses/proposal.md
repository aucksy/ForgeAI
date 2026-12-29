# R-1152: Your photos stay in place when the iPhone moves the app

## Owner summary

**What you asked:** row F327 (5 Dec 2026): photos must not get lost. While I planned that row I read a second fault in the code. This change repairs only that fault. The rest of F327 stays in the plan `photos-come-back` and waits for your answer.

**The fault (read in the code and shown in a test, not seen on a real iPhone):** the app keeps the full address of each photo. An iPhone may give the app another folder at an app update, and always does when a member sets up a new iPhone from iCloud Backup. The photos are still on the phone, but the app looks in the old folder.

| Moment | Before | After |
|---|---|---|
| The iPhone moved the app's folder | Workout, progress and exercise photos are empty squares. The profile photo is a small copy, or the first letter | All photos show, full size |
| "Download my data" after that | The photos are left out, with no word | Every photo is in the file |
| The member deletes a photo after that | The picture stays on the phone | The picture goes too |
| "Undo the last restore" after that | Photos of your own exercises are cleared for good | They stay |
| A workout is open while it happens | The exercise shows an empty square | It shows your photo |

**My view:** build it now, alone. It has no new screen, no new words, no server part and no cost. Without it an iPhone member can lose the way to every photo with one update.

**Questions for you:** none.

## Mentor view

- **Right problem?** Yes. A photo that a member cannot see is lost for the member, although it is on the phone.
- **How sure?** Apple does not promise that the folder keeps its name, and the app stores that name. How often it happens to members is not known.
- **Better way?** Rows that hold only the file name would need a change on each screen, in the backup file and in older app versions. Putting the addresses right at each start is one small step with the same result.
- **What not to build here:** copies of photos in Google's backup, the "Not here" square, the Photos card, and photos from the member's own file. They are in `photos-come-back` and `file-fills-photos`.
- **Recommendation:** build it as a Full change, because it writes member data at each start.

## What changes

1. At each start, before any photo is read or removed, each photo row gets the app's present folder. All rows or none.
2. When that step fails, the app opens as usual, nothing is removed, and the next start tries again. The steps after it look for the photo itself before they take a small copy.
3. After a restore from Google Drive and after its undo, the same step runs before photos that are not on the phone are cleared. The undo also finds the files that the restore brought.
4. A saved open workout shows its own exercise photo from the present folder.

**Goes away:** nothing.

**Out of scope:** food and coach photos (switched off), the watch (no photos), the gym's panel, HQ.

## Agreed-behaviour lock

- An exercise photo that is not on this phone is cleared after a Drive restore, so the library drawing shows. It stays.
- The photo of a workout that is gone leaves the phone at the next start. It stays.
- The profile photo comes back from its small copy after a reinstall (R-917). It stays.
- Undo of a Drive restore lasts 24 hours (DS-10). It stays.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (while I planned F327)
- Critic review: review.md, 24 Dec 2026: a fresh critic read the plan photos-come-back, which held this part as D1; its lines B5, C1 and C3 are answered there
- Preview: no: no new screen and no new words; photos show where they were
- No new design: no screen, word, button or layout changes; photos show again in their old places
- Card: R-1152
- Owner yes: "If most of the data issues and privacy issues and security issues, the serious ones are done, let's pick up the issues that I have shared from the backlog. Let's prioritize some of them too." (24 Dec 2026, about 20:10 IST, main chat; F327 is row 3 of the mobile order)
