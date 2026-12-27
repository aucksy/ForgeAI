# "View receipt" on each payment (F587, R-1192)

## Owner summary

**What you told us (23 Dec 2026, 22:39 IST):** "in the money tab, they can cancel a receipt, but there is no way to view the receipt, right?"

**What it is:** there is a way, but nobody can see it. A tap on the receipt number opens the receipt. The number does not look like a button.

**My view:** a small fix, worth it. The words "View receipt" now stand there.

| | Before | After |
|---|---|---|
| Money > Collections, computer | Only "Cancel receipt" in the last column | "View receipt" and "Cancel receipt" |
| Money > Collections, phone | Only the receipt number | The number, and "View receipt" under it. One tap place |
| A member's page > Payments | Only the receipt number | The number, and "View receipt" under it |
| A cancelled receipt | Only the receipt number | The same "View receipt". The page says that it is cancelled |

**Questions for you:** none.

## Mentor view

Right problem, small answer. What not to build: a new pop-up with the receipt. The receipt page has print and "Send on WhatsApp" already.

## Agreed-behaviour lock

- Owner, 16 Oct 2026: the button is called "Cancel receipt". Kept.
- A person without the right to cancel sees no "Cancel receipt". Kept. They could open the receipt before, and still can.

## Out of scope

The receipt page itself, and the message with the link (F484).

## Removed or hidden

Nothing.

## Impact map

| Journey | Still works |
|---|---|
| Open a receipt by its number | The number stays a link |
| Cancel a receipt | The same button, the same place |
| Staff who may not cancel | They see "View receipt" only |

## Gate

Lane: Light
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
Source: new work
Owner yes: "in the money tab, they can cancel a receipt, but there is no way to view the receipt, right?" (23 Dec 2026, 22:39 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217); ranked P2 by the main manager in ORDER.md
No new design: two words in a row that exists; he gets real pictures (f587-*.png) before the live deploy
Critic review: not needed in the Light lane
Preview: no: the gym panel only, no change in the Android app
