# Design: not-twice-in-sight

Paths: apps/dashboard/src/crm/ unless named.

## D1 "The app sends this too"
- shop/birthdayAuto.ts keeps the whole answer of the switches (`settings: ReminderSettings | null | undefined`), not only the birthday. `useAutoWish()` gives the same as before. New hook `useAppSends(): (kind: MessageKind, view: MemberView) => boolean`.
- Rule, pure, in logic/appSends.ts: `appSends(kind, view, settings, reach, today)`. `reach` = `autoWishIds` (the server's own rule: a proven number, one member or the matched one) over the app members whose `lastSeen` is in the last 7 days. false when anything is not known.

| Ready message | Automatic reminder that must be on | And |
| --- | --- | --- |
| ending | plan_ends_soon or plan_ends_today | no later plan is booked (`bookedUntil` and `renewsOn` are null) and `current.endsOn === coversUntil`; a reminder day is still to come: some day d of its numbers with d <= days left, or the last day itself |
| ended | plan_ended | some day d of its numbers with d >= days since the end |
| birthday | birthday | - |
| all other | never | the panel cannot know it for sure |

- W1 stands under MessagedMark in ui/WhatsAppSheet.tsx (the sheet and "one by one") and in ui/SendQueueSheet.tsx when the list has a kind ("Remind them" on Today opens that one). The AI's own list has no kind: no line.
- ui/screens/Today.tsx MessageNudges: W2 under the line about plans that end; it counts only the people who are left (F592). 0: no line.

## D2 Who sees it
- ui/screens/MemberDetail.tsx: "Using the app" when `appSplit.byRosterId.has(id)` and not `unconfirmed`, or when `member.appUserId` is saved, as before. "Share app link" on the same page uses the same check.
- ui/screens/WorkoutOfTheDay.tsx: toast "Saved. Members see it now." only when `useAppMembers().members` is null (not known) or has somebody; nobody: "Saved."
- logic/askQuestions.ts and logic/trainerView.ts: W3, W4.

## D3 Errors in sight
- ui/kit.tsx ErrorBanner: inside a sheet (`closest('[role="dialog"]')`) it scrolls into view with `block: 'nearest'` when it comes, and when its words change. Not on a page, and not for a banner that stands there when the sheet opens (Sheet marks itself `data-open` after its first draw).
- ui/forms/MemberFormSheet.tsx PassField: the wrapper of the chips gets `aria-invalid` and `tabIndex={-1}` while the error stands and no name is typed, so the scroll of `save` finds it. "Next" on that step scrolls too.
- ui/forms/CollectPaymentSheet.tsx: `error` gets a field ('amount' | 'day' | null): the box shows the words (`error` of TextField and DayField) and comes into view; the banner stays for all other errors.
- ui/forms/SellMembershipSheet.tsx "Received on": the hint of Collect payment for the front desk (W5, the same words).
- ui/forms/VoidPaymentSheet.tsx: hint W6.
- assistant/ui/AssistantHome.tsx: at the limit W7 stands above the box as a line with role="status".

## D4 The way to MettleUp
- ui/screens/Feedback.tsx: `SupportLine` under the card of the message box. 
- ui/helpDraft.ts (new): `startHelpWith(text)` and `takeHelpDraft(max)` in memory, used once. The card 'help' of assistant/ui/Cards.tsx gives its question; Feedback starts with that text; nothing is sent by itself. The card 'cannot' has no question: as before.
- demo/demoMode.tsx: SupportLine on the page 'feedback' of the demo.

## D5 Weak internet
- apps/dashboard/public/sw.js `page()`: when the network gave no answer in 6 seconds, and a kept page exists, and each /assets/ script and style that it names is kept (never a page under such a name), the kept page opens. The late answer is kept inside `e.waitUntil` for the next time. In all other cases: wait, as before.
- `file()`: a kept file with a hash in its name (`-XXXXXXXX.js` or `.css`) that is not a page is given at once, because such a file never changes. All other files (fonts.css, icons): the network first, as before.
- ui/PlanRequestsCard.tsx: Approve, Decline and the two buttons of a request's question get `needsInternet`.

## D6 HQ sound
- apps/hq/public/app.js: `alertNew` asks for the permission before `beep()`. One AudioContext, made and resumed at the first pointerdown or key, used by each beep. (28 Dec, after run D: before the first tap the browser holds the wake-up. If it answers more than 3 seconds late, the sound is dropped: it would ring at the first tap, for an old thing.)

## Words
| | English | Hinglish |
| --- | --- | --- |
| W1 | Their MettleUp app sends them this too, if its notifications are on. | Unka MettleUp app bhi unhe ye bhejta hai, agar uske notifications on hain. |
| W2 | 1 of them also gets a reminder from the MettleUp app, if its notifications are on. / {n} of them also get a reminder from the MettleUp app, if its notifications are on. | Inme se 1 ko MettleUp app bhi reminder bhejta hai, agar uske notifications on hain. / Inme se {n} ko MettleUp app bhi reminder bhejta hai, agar unke notifications on hain. |
| W3 | Members ask from the MettleUp app. Your reply shows in their app, with a notification if they allow it. | (English page) |
| W4 | Goes to their MettleUp app, with a notification if they allow it. | Unke MettleUp app mein jayega, aur notification on hai to phone par bhi dikhega. |
| W5 | Today, or up to 31 days back. | the entry of Collect payment |
| W6 | Write at least 3 letters. It is saved with the receipt, so it is clear months later. | (English sheet) |
| W7 | No more free questions today. Ask again tomorrow. | the entry that exists |

## Who sees what
| Person | Sees | When |
| --- | --- | --- |
| Owner, front desk | W1, W2, the tag, errors in view, the e-mail line | At once |
| Trainer | W4, the e-mail line | At once |
| Member | Nothing new; fewer double messages | - |
| MettleUp (HQ) | Sound only where alerts are on | At once |

## Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The desk writes to a member whom the app reminds too | The desk | W1 before the tap on "Send on WhatsApp" | At once |
| The owner switches a reminder off | The desk | W1 and W2 go: the page passes the new switch on (noteAutoReminders), other devices at the next reading, 5 minutes | At once here |
| A question cannot be sent to MettleUp | The person who asks | The e-mail address on the same page | At once |

## States
Offline, demo, old server, list not read yet: no W1 and no W2 (never a guess). A gym with nobody in the app: no W1, no W2, no tag, "Saved." A member with no number, a shared number with nobody matched, an archived member, an app not seen for 7 days, a renewal that is booked: no W1.

## Impact map
| Part | Neighbour that uses it | How it stays right |
| --- | --- | --- |
| shop/birthdayAuto.ts | the birthday idea of the AI and Today's birthday line | `useAutoWish` gives the same birthday answer; its test runs unchanged |
| ErrorBanner in ui/kit.tsx | every sheet and page with an error | page errors do not scroll; sheets scroll only when the error is out of view |
| public/sw.js | push alerts, the offline page | alerts code not touched; swKeeps.test.ts and the offline page tests run |
| PlanRequestsCard | approve of a pause or renewal on Today | still works: approve of a pause or renewal on Today (e2e/desk-side-parts.spec.mjs) |
| Feedback page | the bell's "Read the reply", credits | still works: the bell's "Read the reply", credits (e2e/feedback.spec.mjs); only one button goes |
| HQ app.js alertNew | the HQ alerts of the server | the pop-up is the same; the sound follows the alerts switch |
