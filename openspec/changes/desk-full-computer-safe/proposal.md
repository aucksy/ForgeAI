# A full desk computer keeps the money that the desk takes (change id: desk-full-computer-safe)

One part of R-947: only the protection. Its three warning screens and its phone parts are not in this change.

## Owner summary

| Today | After |
| --- | --- |
| The desk computer has no space left. The panel deletes its offline copy of the gym, and then the new copy does not fit. The internet goes, and the panel does not open | The new copy is written first. When it does not fit, the copy of before stays, and the panel still opens |
| The internet is gone and the computer is full. The desk takes a payment, and the panel says "Nothing was saved: this device is out of space." | The offline copy makes room, and the payment is kept. It goes to the gym when the internet is back. The panel says "Nothing was saved" only when even that is not enough, and then the offline copy comes back |
| With no internet, the bar says "Details shown are from 7:42 pm", also when that was two days ago | On another day it says "Details shown are from 24 Oct, 7:42 pm" |

**What you will see:** no new screen and no new button. One line changes: the bar names the day when the details are not from today. Without it, a kept old copy would show old dues as if they were from today.

**Cost.** Rs 0. No database change, no app release. One panel deploy, on your yes.

## Mentor view

- Right problem: yes, but rare. No gym reported it. The loss is money that the desk must write down again, so it is worth one small repair.
- Simpler where possible: the protection was built on 9 Dec 2026 and waited behind a switch. This change repairs one gap in it and turns it on.
- Two small parts are more than the yes named: the day in the bar, and the silent request to the browser not to empty this site. The main manager said yes to both on 26 Dec 2026, 09:29: "A. The bar names the day when the details are not from today, and the panel asks the browser to keep the page's data."
- Risk: after a payment on a full computer with no internet, the offline copy is gone. If the desk then closes the page, it opens again only with internet. The payment stays on the computer all the time.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner, front desk | The same screens. A payment that was refused before is now kept and says "waiting to send" | Go on working |
| Trainer | Nothing new | As today |
| Member, HQ | Nothing | Nothing |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The desk takes money with no internet on a full computer | The gym's other devices | The payment itself, as today | When the internet is back |

## Out of scope

The warning line, the card for receipts that never arrived, the warning for a gym that lives in one browser, and the phone app. They stay in R-947.

## What goes away

Nothing.

## Root cause

- What people see: money refused, or a panel that does not open without internet. Stage: tests. The tests played one way in which a browser says "full" (at the end of the write). A browser can also refuse the write itself, and then the code saw a general error. Type: PRETEND-DEVICE-ONLY: a rule about a real browser that no test tried in a real browser. This change adds such a test.

## Gate

- Lane: Full (money that waits on a device)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit D-14 (FN-L8-panel-auth-data-02, FN-L8-panel-auth-data-03), part of R-947
- Row: R-1316
- Owner yes: "Yes for all your recommendations - will test things later" (26 Dec 2026, 08:25:20 IST, chat "Needs you", read there by the main manager). It answers the line "R-947, protection for a full desk computer. A: switch only this protection on, after one more fix and its tests, with the next panel deploy." The live deploy needs its own yes.
- Critic review: see review.md
- Preview: no: it changes only the admin panel
- No new design: no new screen; one line names its day (D7)
