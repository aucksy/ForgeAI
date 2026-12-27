# Design: desk-small-2 (R-1207)

This file holds lines 1, 3 and 12 of rows.md and the shared rules. design-a.md holds lines 2, 4, 5, 6, 7 and 35; design-b.md holds the rest.

Paths are under apps/dashboard/src/crm unless another folder is named. Lines are of commit 2a40259d4; find the function by name. New words go through `t()` and get the Hinglish line of the table "Words".

**The Grep tool does not see ui/forms/MemberFormSheet.tsx.** The file holds two raw NUL characters (in `NEW_BATCH` and `NONE`), so a search takes it for a binary file and leaves it out without a word. Read it with Read or `sed`. Task 3.5 repairs this.

## D0. What was checked in the code

| Line | True at 2a40259d4? | What the code shows |
| --- | --- | --- |
| 1 number change | **NO, repaired by R-1200. Left out** | MemberFormSheet.tsx, `if (editing)`: `<NumberStopsLine member={opened} after={after} />` under the number box. Words `NUMBER_STOPS` in logic/numberChange.ts: "{name} uses the MettleUp app with the old number. After you save, their plan and its alerts stop in the app until they verify the new number there." rows.md missed it because Grep does not see the form |
| 3 bring them back | Yes, and wider | `restoreArchived` closes the form. Also: for each person who is already on the list ("Yes, this is ..."), `saveMemberJourney` never reads `person`, so typed details are lost there too |
| 12 emergency number | Yes | `validateMember` and `tidyMemberForm` use `normalizePhone`, which knows mobiles only |

**Line 1, the proof.**
- The database does what the words say. 0105 `_member_roster_pick`: the remembered person counts only while `_norm_phone(x.data->>'phone') = p_phone10`, the number of the app. `member_membership`, `member_gym_plans` and `_member_roster_link` use it (0104), and `_roster_app_members` (alerts) compares the same two numbers (0073, 0104, 0105, 0121). 0147, 0150, 0161, 0167 and 0196 change other parts of `member_membership`.
- The line shows only when the panel knows that this person uses the app. The app list not read, or no internet: no line, on purpose (R-1200 D7).
- Tests: test/crm/numberChange.test.ts; e2e/desk-alerts-reach-someone.spec.mjs (`number-app-stops`).
- The other ways to change a number do no harm: "Update number on this record" (DeskAskCard) and "use the app number" (AppMemberNote) take the number that the app has verified. An import never changes a number (`fillBlanksPatch`).

## D3. "Bring them back" keeps what was typed (line 3)

One rule: a person who was on the list before gets the details that the desk typed in this form. Nothing that stands there is emptied.

**New in logic/memberJourney.ts.** The first two are PURE.

`linkedDetails(saved: Member, value: MemberFields, atOpen: Pick<MemberFormDraft, 'gender'>): Partial<MemberDraft>`
- For `email`, `gender`, `dateOfBirth`, `address`, `emergencyName`, `emergencyPhone`: in the answer when the typed value is not null and is not the saved one.
- `gender` has one more rule: a request fills it in by itself (`memberPrefill`, `journeyForm`). When it is still `atOpen.gender`, nobody at the desk chose it, so it is in the answer only when the saved one is empty. The other boxes are empty when the form opens.
- `batch`: the same, compared with `batchKey` (logic/batches.ts).
- `notes`: when the typed text is not null and the saved notes do not hold it: `saved.notes ? saved.notes + '\n' + value.notes : value.notes`. The old notes stay.
- Never `fullName`, `phone`, `joinedOn`, `allBranches` or the pass.

`detailsLeftOut(saved: Member, now: { joinedOn: string; joinedOnAtOpen: string; passCompany: string | null; allBranches: boolean }): boolean`: true when the desk changed one of the three things that this form does not save on a person who was on the list, and it differs from what is saved:
- the joining date: `now.joinedOn !== now.joinedOnAtOpen && now.joinedOn !== saved.joinedOn`;
- the pass: `now.passCompany !== null && !samePass(now.passCompany, passCompanyOf(saved))` (logic/passMembers.ts);
- "Can train at every branch": `now.allBranches && saved.allBranches !== true`.

`saveDetails(send: () => Promise<unknown>): Promise<boolean>`: calls `send` at most three times. It works: true. The first failure always gives a second try: after a slow save the store may only have sent the earlier save (`LATE_SAVE_WORDS`, data/cloud.ts `run`). A third try comes only when the second one failed with `LATE_SAVE_WORDS` (logic/deskAsk.ts). Else false, after `console.warn('[ForgeErr] one member form: the details were not saved', e)`. The same details sent twice change nothing.

**ui/forms/MemberFormSheet.tsx**
1. New helper beside `photoNotSaved`: `detailsNotSaved(member: Member, link: Member | null, value: MemberFields): Promise<string | null>`.
   - Null at once when `link` is null, or `madeHere.current === member.id` (this form made the person, all details are saved).
   - `saved = snapshot.members.find((m) => m.id === member.id) ?? link`; `atOpen = journeyForm(initial, today)`; `patch = linkedDetails(saved, value, atOpen)`.
   - `ok = Object.keys(patch).length === 0 || (await saveDetails(() => updateMember(member.id, patch)))`.
   - `left = detailsLeftOut(saved, { joinedOn: value.joinedOn, joinedOnAtOpen: atOpen.joinedOn, passCompany: pass ? normalizePassCompany(passCompany) : null, allBranches: canSetBranches && allBranches })`.
   - `ok && !left`: null. Else `t(ONE_FORM_WORDS.detailsNotSaved, { name: member.fullName })` (W2).
2. `save`, after `setSavedMember(done.member)` and the photo block: `if (!done.created)` call it. Words came back: `setAddedNoPhoto(done.member)`, `setFormError(words)`, `return`, the same as for a photo.
3. `save`, in the `STUCK_WORDS` branch: `if (!e.created)` call it too, and put its words after `waits`, as the photo words are.
4. `restoreArchived`, after `setMemberArchived(archivedClash.id, false)`, in place of the `if (locked)` block and the three lines after it:
   - `const back = { ...archivedClash, archived: false }; setArchivedClash(null);`
   - `if (editing)`: `setFieldErrors([{ field: 'phone', message: t('{name} already has this mobile number in Members.', { name: back.fullName }) }]); return;`. The form stays open on the person who is edited. Their details never go to the person who came back.
   - else: `setLinked(back); setBroughtBack(back.id);`. No `onSaved`, no `onClose`, no `navigate`.
5. New state `broughtBack: string | null`. `set` for `phone` and `dialCode` puts it back to null, beside `setLinked(null)`.
6. In the note `r978-linked`: when `broughtBack === linked.id`, W1 stands above `ONE_FORM_WORDS.linked`, in the same box.
7. `noteJoinedHow({ back: !done.created && (Boolean(link?.archived) || broughtBack === link?.id), ... })`, so the Saved screen still says "is back".

| State | What happens |
| --- | --- |
| Owner or front desk, new person, the number and name are of an archived person | "Bring them back": W1 and the line about the plan. "Next" goes on; the plan, the payment and the typed details go to that person |
| Paid online (`locked`) | The same; as today plus W1 and the details |
| "Yes, this is {name}" for a person on the list | The typed details are saved too |
| He closes the form after "Bring them back": the X of the sheet, or "Cancel" where it stands ("+ Add member"; a request has Decline in its place) | The person is on the list again; no plan, no details; a request stays open |
| "Decline" on a request after "Bring them back" | The request is declined, as today. The person stays on the list with no plan and no details |
| Paid online, and "Approve" is refused after "Bring them back" (refunded, declined on another desk, the plan is not sold any more) | Today's words of the refusal at the top; the person stays on the list with no plan and no details |
| Paid online, and an earlier "Approve" had saved the plan and the receipt but not closed the request | The request is closed for that person, no second plan and no second receipt (`approveJoin`), and the typed details are saved |
| Edit member, the new number is of an archived person | That person is back; the form stays open with everything typed, and the number box says who has the number |
| No internet at "Bring them back" | It is not saved, as today (data/cloud.ts `setMemberArchived` keeps nothing offline): the error shows at the top, the question stays, and everything typed stays in the form |
| No internet later, when the details are saved | They are kept on this device and sent later, as each member edit (`updateMember`, `keepOffline('memberEdit')`) |
| The save of the details fails once, and the second try works | Nothing is said |
| The details are not saved | The sheet stays open with W2 and "Close" |
| The desk changed the joining date, ticked a pass or "Can train at every branch" for a person who was on the list | These three are not saved by this form. The rest is saved, and the sheet stays open with W2 and "Close" |
| The request brings a gender, and the person has another one saved | The saved one stays. When the desk picks a gender itself, that one is saved |
| Trainer | The same as the front desk: auth/permissions.ts has no rule that keeps a trainer from adding or editing a member |
| Demo gym, gym in one browser | The same; data/local.ts has the same two saves |

Not changed: this form does not save a pass, "Can train at every branch" or the joining date on a person who was on the list (who may set a pass waits for the owner, row 65 A-15), and that person keeps the photo they have (F593). An enquiry that the desk typed, with the name and the number of an archived person, never opens this form: it has its own sheet, "Already a member (archived)" with "Bring back and mark joined" (ui/screens/Enquiries.tsx, `MakeMemberFlow`).

## D12. Emergency number (line 12)

Nobody dials this number from the panel. Only the member page prints it (MemberDetail.tsx, "Emergency contact") and the data file holds it (gymExport.ts). So a landline is kept as it was typed: "011 2345 6789" is what a person dials. It is not turned into +91.

**New in logic/members.ts, PURE:** `emergencyNumber(raw: string): string | null`
1. `typed` = trimmed, inner spaces squeezed to one. `d = onlyDigits(typed)`.
2. `/^0[1-8]\d{9}$/` or `/^91[1-5]\d{9}$/` on `d`: give `typed`. A 0 with 1 to 5 after it is a landline. A 0 with 6, 7 or 8 after it can be a landline (080 Bengaluru, 079 Ahmedabad) or a mobile: not clear, so the text stays.
3. Else `normalizePhone(DEFAULT_DIAL_CODE, typed)?.e164 ?? null`, as today. A 0 with 9 after it is always a mobile.

Used in two places, in place of `normalizePhone`: `validateMember` (with W3 when it gives null) and `tidyMemberForm` (`emergencyNumber(f.emergencyPhone) ?? f.emergencyPhone`), so an open form does not think that the number was changed.

| Typed | Saved |
| --- | --- |
| 98765 43211 | +919876543211, as today |
| 098765 43210 | +919876543210, as today |
| 011 2345 6789 | 011 2345 6789 (today: refused) |
| +91 11 2345 6789 | +91 11 2345 6789 (today: refused) |
| 080 2345 6789 | 080 2345 6789 (today: +918023456789, a mobile of somebody else) |
| 12345, 2345 6789, 011 2345 678 | Refused, W3 |
| empty | Empty, as today |

| +91 80 2345 6789, +91 79 2345 6789 | +918023456789, +917923456789, as today. Known limit: the box (`mobileOrAsTyped`, packages/theme/src/indianMobile.ts) cuts 91 and ten digits that start with 6 to 9 down to the ten digits before anything is checked, and these ten digits also read as a mobile. With a 0 in front (080 ...) it is kept |

| State | What happens |
| --- | --- |
| Owner, front desk, trainer; Add and Edit member; phone, computer; demo gym | The same rule |
| No internet | The check is made on the device; the save is kept and sent later, as today |
| A panel tab that was open before this version | It refuses each edit of a member with a landline ("The emergency number looks wrong. ...") until the page is loaded again. Nothing is lost |
| Hinglish | W3 in Hinglish |

The box itself does not change. A Bengaluru number saved as a mobile before this change cannot be told apart, so it stays as it is until somebody types it again.

## Words

| No | English | Hinglish |
| --- | --- | --- |
| W1 | {name} is back on your Members list. What you typed is still here. | {name} ab aapki Members list mein wapas hai. Aapne jo type kiya hai, woh abhi bhi yahin hai. |
| W2 | {name} is saved, but not every detail you typed was saved. Open {name}’s page, tap Edit, and type what is missing. | {name} save ho gaya hai, lekin aapki type ki hui kuch details save nahi hui. {name} ka page kholein, Edit dabayein aur jo details baaki hain, woh wahan type karein. |
| W3 | This emergency number looks wrong. Type a 10-digit mobile number, or a landline with its area code, like 011 2345 6789. | Yeh emergency number galat lag raha hai. 10 digit ka mobile number daalein, ya area code ke saath landline number, jaise 011 2345 6789. |

W1 and W2 stand in `ONE_FORM_WORDS` (logic/oneForm.ts) as `broughtBack` and `detailsNotSaved`. W3 takes the place of "The emergency number looks wrong. Check it and type it again." in logic/members.ts and in lang/hinglish.ts (the old key goes).

## Impact map (lines 3 and 12)

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `restoreArchived` | Add member, Enquiries, Joined in the app, a request, a request paid online, Edit member | still works: a request paid online is approved after "Bring them back"; still works: Add member, Enquiries, Joined in the app and a request open this same one form; still works: Edit member stays open on the person who is edited | test/crm/r978OneForm, r978Parity; new page test |
| "Bring back and mark joined" (Enquiries.tsx) | An enquiry of an archived person | still works: an enquiry of an archived person is closed in one tap | page test 3.4 (f) |
| `approveJoin` (ui/JoinedOnlineCard.tsx) | Approve of each request paid online | Not changed: it gets the person who is back as `linked`, sells to them and closes the request | test/crm/r978OneForm; page test 3.4 (g) |
| `linked` in `save` | "Yes, this is {name}"; the second press after a plan that was not saved | still works: the second press sells one plan and makes nobody new; still works: "Yes, this is {name}" makes nobody new and saves the typed details | test/crm/r978OneForm ("again") |
| `addedNoPhoto` | A photo that was not saved, a plan that waits | still works: a photo that was not saved is said with "Close"; still works: a plan that waits is said in the same place | test/crm/f453PhotoStep |
| MemberFormSheet.tsx as text | appMemberNote, dayFirstDates, f453PhotoStep, mobileNumber, offlineMoneySaid, r1097AddMemberPlan, r1103VerifyWords, r978OneForm, r978Parity (all in test/crm) | still works: appMemberNote, dayFirstDates, f453PhotoStep, mobileNumber, offlineMoneySaid, r1097AddMemberPlan, r1103VerifyWords, r978OneForm and r978Parity find their lines in the form | the same tests |
| `validateMember`, `tidyMemberForm` | Add and Edit member, import | still works: saving with nothing changed sends nothing; still works: import reads a mobile as before | test/crm/members, ownChanges, importMembers; e2e/member-edit-own-fields |
| `emergencyPhone` | Member page, data file | still works: a mobile reads "+91 98765 43211" on the Member page; still works: the data file holds the number as saved | test/crm/members, gymExport |

## Who sees what

| Who | What is new for them | What they do not see |
| --- | --- | --- |
| Owner | All lines. Only the owner: the assistant (lines 2 and 37), the day in "Bring them back" of an import (4), Branding with branches (13), the question about free days (18), "Remove from this device" (19) | - |
| Front desk | One form keeps what was typed (3); the emergency number (12); the note in the UPI QR (6); the total stays hidden for a sum that cannot be saved (38); "Fully paid" (11); the contact line on Trainers and Entry machines (9); GST words in Settings (14); the count above Diet plans and Workout plans (20) | No assistant, no "Freeze / extra days", no Expenses, no "Remove from this device". A file import by the desk saves no plan and brings nobody back |
| Trainer | The same as the front desk on the pages that a trainer can open | The same |
| Demo gym, gym in one browser | The same words on the pages that work there | No assistant, no online payment |
| HQ | Nothing | - |

## Other side

| What the desk does | What the member sees, and when | How the member is told |
| --- | --- | --- |
| Welcome on WhatsApp (line 5) | The start day of the plan that the message names | The WhatsApp message that the desk sends |
| UPI payment (line 6) | The gym's name for the payment in the UPI app: first name and plan, no receipt number | In the member's own UPI app, at the payment |
| Bring them back (lines 3 and 4) | Their gym and plan in the app again, at the app's next read, as today | No message, as today |
| Free days for a friend (line 18) | The new last day of the plan, at the app's next read, as today; "Yes, it is done" changes no day | No message, as today |
| Everything else in this change | Nothing: words and sums on the desk only | none |
