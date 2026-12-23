# Hand-over to the Admin chat: the desk side (F453, dashboard)

Decided 24 Dec 2026, 00:36 (main manager): the repair of `MemberFormSheet.tsx` line 346 (a photo is saved also when the member was
not new in that press) is NOT part of this change. The Admin lane builds it first, for every way in, as row F593. P7 builds on it.

Only `apps/dashboard`, its tests, ADMIN_NEWS and the owner help article (words in tasks.md B1). No new server call is needed.
File names below are under `apps/dashboard/src/crm/`. Before you start: database step N is in main.

## What the server gives you

- `owner_join_photo(p_key, p_enquiry)` -> `{photo}` or `{}`. It now also answers for a desk request (`ask-...`).
- `deskAsk.photoAt` on the enquiry (ms, null or missing) changes when the member sends, changes or removes a photo: read again.
- `deskAsk.noPhoto` (true or missing): YOU write it (P2, P3). The server then deletes the request photo and takes no new one.
- When the request is accepted, the server puts the photo on the member record if that member has none, then deletes the copy
  of the request. When the request is closed, it deletes the photo.

## Build

| # | File | Change |
| --- | --- | --- |
| P1 | `types.ts` | `EnquiryDeskAsk` gets `photoAt?: number \| null` and `noPhoto?: boolean`. `EnquiryPatch` gets `deskPhotoOff?: boolean` (never stored, like `onlyIfOpen`) |
| P2 | `data/local.ts` `updateEnquiry` | Take `deskPhotoOff` out of the patch beside `onlyIfOpen`. When it is true and `enquiry.deskAsk` is an object: `enquiry.deskAsk = {...enquiry.deskAsk, noPhoto: true}`; all other fields stay |
| P3 | `logic/deskAsk.ts` | `deskAskOf` keeps `photoAt` when it is a number, else null. `deskAskBeforeSave` returns `(o: {photoTouched: boolean}) => updateEnquiry(id, {onlyIfOpen: true, ...(o.photoTouched ? {deskPhotoOff: true} : {})})`: one save, not two |
| P4 | `ui/JoinPhoto.tsx` | New props: `version?: number \| null` (in the effect's list), `alt?: string`, `onOpen?: (src: string) => void`. While it reads again, the old picture stays; `{}` takes it away. With `onOpen` the picture is a button of 44 x 44 |
| P5 | `ui/DeskAskCard.tsx`; `ui/screens/Enquiries.tsx` line 610 | In each row, left of the name: `<JoinPhoto enquiryId={enquiry.id} version={ask.photoAt} size={56} alt onOpen />`. A tap opens a `Sheet` with the photo at 320 px. No photo: the row is as today. In Enquiries, show `JoinPhoto` also when `deskAskOf(e) !== null` |
| P6 | `ui/screens/Enquiries.tsx` `ConvertFlow`, last return | For a desk request pass to `MemberFormSheet`: `enquiryId={enquiry.id}`, `serverCopiesPhoto`, and `photoVersion` = `photoAt` of the fresh enquiry in `snapshot.enquiries`. In `link`, after `markEnquiryJoined`, call `forgetMemberPhoto(member.id)`. In `DeskAskCard.tsx`, the same call for the record after `changeNumberOnRecord` |
| P7 | `ui/forms/MemberFormSheet.tsx` | **Show:** the photo effect also depends on `photoVersion`: while the desk touched nothing, the form shows the newest request photo, and none after `{}`. **Mark:** `beforeSave` gets `{photoTouched: photoTouched.current}`. **Save (line 346):** `done.created && photo && photoKey` becomes `(serverCopiesPhoto ? photoTouched.current : done.created) && photo && photoKey`, so "Same person" and a second press after the plan failed save the desk's own photo too. **"Bring them back" (`restoreArchived`, line 397):** when `serverCopiesPhoto`, first `await oneForm.beforeSave({photoTouched})`; after `setMemberArchived` save a touched photo on `archivedClash.id`. A photo that is not saved: the same `FORM_PHOTO_WORDS.notSaved` line as on Save. ALREADY_DONE: the same "already handled" line as on Save |
| P8 | `shop/memberPhotoApi.ts` | `forgetMemberPhoto(memberId)`: removes the member from `cache` and `failedAt`, then `changed()` |
| P9 | `logic/whatsNew.ts` (ADMIN_NEWS) | "See who asks you to add them. When someone sends a request from the app, they can now include a photo of their face. You see it beside the name on Today. When you add them, it is saved as their member photo." |

**Order of the calls (do not change it):** `beforeSave` with the mark (a failure stops here, nothing is saved), the member, the plan,
`saveMemberPhoto` only for a photo that the desk took itself, `markEnquiryJoined`, `forgetMemberPhoto`. There is no call of
`owner_remove_member_photo` in this flow. The demo gym gets no photo.

Words (draft, member-words pass, Hinglish too): picture text "Photo of {name}, sent from the app"; sheet title "{name}";
line in the sheet "{name} sent this photo from the app on {date}. If it does not show the person at the desk, take a new photo when you add them."

## Must stay the same

"Add as member", "Update number on this record", "Open record", "Close as not a member", the bell and its count, "Joined
online" with its photo, plain "Add member", the photo buttons on the member page. No second alert. Everybody who sees "Members
not on your list" today sees the photo. Offline: the row without the photo.

## Tests

1. `test/crm/deskAsk.test.ts` (fails before): `photoAt` is kept; text, minus and missing give null; `deskAskBeforeSave` sends ONE patch:
   `onlyIfOpen` and `deskPhotoOff` with `photoTouched` true, only `onlyIfOpen` with false.
2. New `test/crm/r1135DeskPhoto.test.tsx` (fails before):
   - A row with `photoAt` reads that photo; a new `photoAt` reads again; `{}` draws nothing; the form shows the photo.
   - `updateEnquiry` stores `noPhoto` and keeps `asks`, `photos` and `appMember`.
   - "Remove photo" and Save: the mark goes before the member, `saveMemberPhoto` is not called. The same with "Bring them back".
   - The desk's own photo: mark, member, then `saveMemberPhoto`, for a new member, "Same person", "Bring them back" and a second press
     after the plan failed.
   - An untouched photo: no mark, no `saveMemberPhoto`. The first save fails: no member is made.
   - "Joined online" and plain "Add member" save their photo as before and never set the mark.
3. `e2e/r1082-desk-ask.spec.mjs`, two more cases: photo comes, picture on the row, tap makes it big, Add as member, photo on the
   member page; and: Remove photo, Save, no photo on the member page after a reload. Pictures at 360 and 1280 wide, light and dark.
4. Run again: `test/crm/r978OneForm.test.ts`, `e2e/r1124-see-request.spec.mjs`, the F453 photo step test.

## Order

Database step N live (his yes) -> panel deploy (his yes) -> app release. After the deploy: read the live panel with the
test gym Crispy Curves and a made-up test member, note address, date and time for verify.md.
