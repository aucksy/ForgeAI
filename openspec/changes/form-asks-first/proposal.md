# A form with typed words asks before it closes (change id: form-asks-first)

Items 2 and 4 of openspec/changes/desk-day-fixes, which were planned and reviewed there and then waited for an answer.

## Owner summary

| No | Today | After |
| --- | --- | --- |
| 1 | The desk types a new member, a payment, a renewal or an enquiry. One tap on the cross, on Cancel or on the Escape key closes the form, and all typed words are gone | The form asks first: "Close this form? What you typed and did not save will be lost." The buttons are "Close form" and "Keep typing". It asks only when somebody typed words, or when a save got no answer and can still go through |
| 2 | The gym switches off a plan. The "Plan ending" message on WhatsApp still gives its price and a pay link, and the desk cannot sell that plan | The message gives no price and no pay link. It still asks the member to renew |

**Cost.** Rs 0. No database change, no app release, no new screen. One panel deploy, on your yes.

## Mentor view

- Right problem: yes. The desk works between customers and types on small phones. One wrong tap costs a whole form.
- Simpler where possible: the question stands inside the form, in place of its buttons. No draft is stored: a stored draft on a shared computer would keep a member's number behind.
- Risk: a question can annoy. So a tap on a plan, a day, "Full" or a way to pay does not count as typing, and a sent payment request does not count either.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner, front desk | The question before a form with typed words closes; true messages for a plan that is switched off | Close or go on |
| Trainer | Nothing new | As today |
| Member | A WhatsApp message with no price for a plan that is not sold | Renew at the desk |
| HQ | Nothing | Nothing |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The desk closes a form | Nobody: nothing was saved | - | - |
| The desk sends a "Plan ending" message | Member | The WhatsApp message itself | When the desk taps Send |

## Out of scope

The other pop-ups of the panel (plans, shop, expenses, workout plans, challenges): this change is for members, money and enquiries, where the find was.

## What goes away

Nothing.

## Root cause

- What people see: typed words are lost. Stage that should have caught it: the user states of each form's plan ("what is lost when it closes?"). The shared pop-up now has the question as a part, so the next form needs two lines.

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit C-35 (L9-forms-01), A-28 (its first find)
- Row: R-1314
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c). Way A of both questions was decided by the main manager on 25 Dec 2026, under the owner's words of that day that normal scope questions are not put to him.
- Critic review: goldfish-critic, 24 Dec 2026, two rounds, in openspec/changes/desk-day-fixes/review.md (points B2, B3, B7, C2, C3 and A3 are about this part, each repaired in D1)
- Preview: no: it changes only the admin panel
- No new design: two buttons and one line in the place of a form's own buttons
