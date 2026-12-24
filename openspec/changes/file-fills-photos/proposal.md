# R-1153: "Restore from a backup" fills photos that are missing

## Owner summary

**What you asked:** row F327 (5 Dec 2026): photos must come back after the app is installed again. This change repairs one part of it: the member's own backup file.

**The fault (read in the code, not yet seen on a phone):** after a reinstall, Google gives the list of photos back, but not the pictures. When the member then opens their own backup file, the app sees the list, believes that it has the photos, and skips them. The file has every photo; the member gets none.

| The member restores their own file | Before | After |
|---|---|---|
| The phone has the list, but not the picture | The photo is skipped | It comes in, full size |
| The phone has only a small copy of a workout or progress photo | It is skipped | The full picture from the file takes its place |
| The phone has the picture | It stays | It stays |
| The profile photo after a reinstall | The phone brings its own small copy back | The same with "Add": that small copy stays. "Replace" brings the full photo. When no small copy came back, "Add" brings the full photo too |
| Photos of a workout that is here from another import | They stay out, and nobody says so | They stay out, and the result says so: "3 photos were not added, because their workout is already here from another import." |
| A photo that the phone cannot read for a moment | A small copy could take its place for ever | It stays |
| "Undo restore" after that | | The filled photos stay: they belong to workouts that the phone already had |

**My view:** build it. "Download my data" is the only way that keeps every photo and video in full size, so it must work after a reinstall. No new screen, one new sentence, no cost.

**Questions for you:** none.

## Mentor view

- **Right problem?** Yes. A member who saved a file did everything right and still loses the photos.
- **Risk:** the restore writes files on the phone. The rule of this plan: a picture that is on the phone is never overwritten and never deleted before the new one is safe.
- **Better way?** "Replace" instead of "Add" helps only for exercise and profile photos, and it removes newer workouts. No.
- **What not to build here:** the "Not here" square and the Photos card (`photos-come-back`).
- **Recommendation:** build it as a Full change after `photo-addresses` (R-1152), which it needs.

## What changes

1. A photo of the file comes in when the phone's own picture is gone, or when the phone has only a smaller copy of the same workout or progress photo.
2. "Gone" must be sure: the folder was read, the name is not in it, and the phone says that the file is not there. An error never counts as gone. The start-up bring-back of small copies follows the same rule.
3. A new picture gets a new file name. A small copy goes only after the database has taken the full picture. In "Add", an old picture of an exercise or the profile is never deleted.
4. When the picture is on the phone and only the row names another address, only the row is put right.
5. In "Add to what's here", a picture of an exercise that is gone counts as no picture. For the profile photo the file must also share a workout or a photo with this phone, so another person's photo never comes in.
6. "Undo restore" and "Undo the last restore" keep the pictures that filled old rows, also when a restore from Google Drive was tried two times.
7. A restore that was killed leaves no photos behind: the next start, or the next restore, removes them.
8. An error after the data is in no longer removes the photos or says that nothing changed.
9. "Replace" no longer leaves the old exercise pictures and the old profile photo on the phone for ever. They go at a later start, when no undo needs them.
10. The result line says how many photos stayed out because their workout is here from another import.

**Goes away:** nothing.

**Out of scope:** the other words of the result line. A small copy of an exercise photo or of the profile photo is not replaced with "Add": the file does not say if it is the same picture.

## Agreed-behaviour lock

- "Add" keeps a picture that the phone has for an exercise and the profile. It stays.
- No room for the photos: nothing changes, and the app says how much room is needed. It stays.
- A failed restore changes nothing. It stays, and now holds for files that were there before too.
- "Undo restore" puts the phone back as before. It stays, so old pictures wait for a later start (change 9).

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (while I planned F327)
- Critic review: review.md, 24 Dec 2026: round 1 read this part inside the plan photos-come-back; round 2, a fresh critic read this folder; every line is answered there
- Preview: no: no new screen; a restore brings more photos and the result line gets one sentence
- No new design: no screen, button or layout changes; one sentence joins the result line
- Card: R-1153
- Owner yes: "If most of the data issues and privacy issues and security issues, the serious ones are done, let's pick up the issues that I have shared from the backlog. Let's prioritize some of them too." (24 Dec 2026, about 20:10 IST, main chat; F327 is row 3 of the mobile order)
