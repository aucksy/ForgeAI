# The offer says a true saving (change id: offer-saving-true, card R-1399)

## Mentor view
- **Right problem: yes, small.** Members decide about money on this message. The panel knows the gym's prices, so it can stop a wrong sum before it goes out.
- **The simple way was taken.** The box stays. The panel checks the number when it is typed; it does not fill it in by itself, because the owner may want to promise less.
- **Not built:** a check on the other offers ("New year", "Student"). They name a discount or a price, and no sum that can be wrong.
- **My recommendation:** build it.

## Owner summary
**What it is.** In "Messages & offers" stands the ready message "Longer plan saves money": "Take the 3-month plan for ₹4,000 and save ₹500 over paying monthly." The owner types the months, the price and the saving.
**Today:** the panel sends any saving, also one that is not true.
**After:** the panel works it out from the gym's own 1-month plan. When the typed saving is higher, a line says the right sum, and the two send buttons wait until the number is right.
**You will notice.** Nothing, when the number is right or lower. A gym with no 1-month plan sees no change.
**Cost.** Rs 0. No database step, no app release, no new screen.
**Questions for you.** None.

### Who sees what
| Who | Sees | Can do |
| --- | --- | --- |
| Owner of a gym with a 1-month plan | The line with the right sum, only when the saving is too high | Change the saving, the price or the months |
| Owner of a gym with no 1-month plan, or only a personal training one | Nothing new | Send as today |
| Front desk and trainer | Nothing: only the owner sends messages | Nothing |
| Visitor of the demo gym | The same line | The same |
| Member | A message with a true saving for the plan it was made for | As today |

### Other side
| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The typed saving is too high | The owner | The line under the message; the send buttons are grey | At once, while typing |
| The message goes out | The members in the group | The app or WhatsApp, as today | As today |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| messageTemplates.ts (one new function) | All ready messages | still works: every other ready message fills and sends as before | apps/dashboard/test/crm/messageTemplates.test.ts |
| MessagesSection.tsx, the line `problem` | "Fill in: …", the letter limits, the send buttons for the app and WhatsApp | still works: a ready message goes to a group in the app and on WhatsApp | apps/dashboard/e2e/messages.spec.mjs |

## Root cause
The message was planned for an owner who does the sum right. Nobody listed the case "the typed number is wrong, and the panel knows it". Stage: user states. Type: GOOD-CASE-ONLY.

## Gate
- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: see review.md
- No new design: one line in a place that shows such lines already
- Needs his own yes later: the panel deploy

## Capabilities
### New Capabilities
- `offer-saving-true`: the saving in the message "Longer plan saves money" is never higher than the gym's own prices give.

## Impact
apps/dashboard/src/crm/logic/messageTemplates.ts; apps/dashboard/src/crm/shop/MessagesSection.tsx; tests of both.
