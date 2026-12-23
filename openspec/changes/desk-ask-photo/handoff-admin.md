# Hand-over to the Admin chat: the desk side (F453, dashboard)

Only `apps/dashboard`, its tests, ADMIN_NEWS and the owner help article. No new server call is needed.

**Before you start:** database step N is in main. The panel works without it too (no photo, no error).

## What the server gives you

- `owner_join_photo(p_key, p_enquiry)` -> `{photo}` or `{}`. The same call as for "Joined online". Now it also answers for
  a desk request (`ask-...`).
- On the enquiry: `deskAsk.photoAt` (ms, or null, or missing). It changes when the member sends, changes or removes a
  photo. It is only the sign to read again; the photo itself comes from the call.
- When the request is accepted, the server puts the photo on the member record if that member has no photo, and deletes
  the copy of the request. When the request is closed, the server deletes the photo.

## Build

| # | File | Change |
| --- | --- | --- |
| P1 | `src/crm/types.ts` | `EnquiryDeskAsk` gets `photoAt?: number \| null` |
| P2 | `src/crm/logic/deskAsk.ts` | `deskAskOf` keeps `photoAt` when it is a number, else null |
| P3 | `src/crm/ui/JoinPhoto.tsx` | New props: `version?: number \| null` (in the effect's list, so a new value reads again), `alt?: string`, `onOpen?: (src: string) => void`. While it reads again, the old picture stays. With `onOpen` the picture is a button of 44 x 44 |
| P4 | `src/crm/ui/DeskAskCard.tsx` | In each row, left of the name line: `<JoinPhoto enquiryId={enquiry.id} version={ask.photoAt ?? null} size={56} alt={...} onOpen={...} />`. A tap opens a `Sheet` with the photo at 320 px and the name. No photo: the row is as today, with no empty circle and no text |
| P5 | `src/crm/ui/screens/Enquiries.tsx`, line 610 | Show `JoinPhoto` also when `deskAskOf(e) !== null` |
| P6 | `src/crm/ui/screens/Enquiries.tsx`, last return of `MakeMemberFlow` | Pass `enquiryId={deskAskOf(enquiry) !== null ? enquiry.id : undefined}` to `MemberFormSheet`. This is the missing link: the form then takes the photo as it does for "Joined online" |
| P7 | `src/crm/ui/forms/MemberFormSheet.tsx` | When the form started with a photo from the request, the desk tapped the remove button (test id `member-form-photo-remove`), and the form has no photo at saving: after the member is saved, call `owner_remove_member_photo` for the new member (the server may have copied the photo already). A failure of that call: `FORM_PHOTO_WORDS` line "{name} is added, but the photo is still there. Open {name}'s page to remove it." |
| P8 | `src/crm/logic/whatsNew.ts` (ADMIN_NEWS) | "See who asks to be added. When a member asks to be added from the app, they can send a photo of their face. You see it on Today, beside the name. When you add the member, it is saved as their photo." |
| P9 | `src/crm/demo/showcase.ts` | No photo in the demo gym |

Words (draft, member-words pass, Hinglish too): picture text "Photo of {name}, sent from the app"; sheet title "{name}";
line in the sheet "Sent from the app on {date}. If this is not the person at the desk, take a new photo when you add them."

## Must stay the same

"Add as member", "Update number on this record", "Open record", "Close as not a member", the bell and its count, "Joined
online" with its photo, the photo buttons on the member page.

No second alert, no new bell line when the photo comes.

## Who sees it

Everybody who sees "Members not on your list" today (owner and staff). Nobody else. Offline: the row without the photo.

## Tests

1. `test/crm/deskAsk.test.ts`: `photoAt` is kept; text, minus and missing give null. (fails before)
2. New `test/crm/r1135DeskPhoto.test.tsx`: a row with `photoAt` calls `owner_join_photo` with that enquiry; a new
   `photoAt` calls again; `{}` draws nothing; the form of a desk request gets the photo; the remove button and save call
   `owner_remove_member_photo`; for a "Joined online" request that call is not made. (fails before)
3. `e2e/r1082-desk-ask.spec.mjs`: one more case: request, photo comes, picture on the row, tap makes it big, Add as
   member, photo on the member page. Pictures at 360 and 1280 wide, light and dark.
4. Run again: `test/crm/r978OneForm.test.ts`, `e2e/r1124-see-request.spec.mjs`, the F453 photo step test.

## Order

Database step N live (his yes) -> panel deploy (his yes) -> app release. After the deploy: read the live panel with the
test gym Crispy Curves and a made-up test member, note address, date and time for verify.md.
