# Praise and prizes do not use up the gym's messages (R-1251)

## Owner summary

A gym can send 10 messages a day in the app. From the third one, phones show no pop-up. Today a "Well done" to one member and the message to each challenge winner use the same 10.

What goes wrong: after ten "Well done" messages, "The gym is closed today" is refused. After two of them it arrives without a pop-up. The third challenge winner's phone stays silent.

After this change:
- The first 2 personal messages a day to one member take no place of the 10 and always show a pop-up. This holds for the first 50 a day of one gym.
- Each challenge winner gets a pop-up, and these messages take no place of the 10.
- A third personal message to the same member is an ordinary message, as today: it takes one of the 10 places. Nothing is refused that is not refused today.
- The 10 messages to everyone, "no pop-up from the third", and the limits on offers do not change.

| Who | Sees |
|---|---|
| Owner | "Well done" goes with a pop-up and leaves the 10 alone. In the list of sent messages it says "To one member" or "Challenge prize" |
| Trainer, front desk | no change: only the owner can send |
| Member | a pop-up for praise and for a prize; the message is in the app's list as before |
| HQ | no change |

| One side | The other side |
|---|---|
| The owner taps "Send: Well done" | that member's phone shows a pop-up, as fast as for any gym message |
| The owner gives a winner the free days | that winner's phone shows a pop-up, also for the third winner and later |

It costs nothing. Two numbers need your eye: the free places, 2 a day for one member and 50 a day for one gym.

## Mentor view

Is it right? Yes. Praise is what we want an owner to do, and it must not silence "The gym is closed today".

A simpler way: raise 10 to 30. Rejected: that lets a gym send 30 messages a day to everyone, the exact thing the limit of 30 Oct 2026 stops. Showing "3 left" beside the button is also rejected: it explains the fault and leaves it.

The price: a member can now get 2 personal pop-ups a day on top of the gym's 2, plus a prize. That is acceptable, because personal messages are sent one by one, by hand, by the owner.

Why 2: the page has two ready messages, "Well done" and "How's it going?". One of each fits. Why 50: enough for a large gym by hand, and it bounds the harm of a stolen sign-in. No new refusal: an owner never meets a rule that he did not know.

Recommendation: build it as written.

## Agreed-behaviour lock

- 30 Oct 2026, the owner: "Yes, switch on 0042 so from the 3rd message of the day members get no phone pop-up, and the daily maximum is 10." This stays for every message that is not personal and not a prize.
- 14 Nov 2026, the owner on "Well done": "should be BAU in app notification". Now it is one every time.

## Root cause

- What happens: small messages use up the limit for everyone, and the pop-ups with it.
- Stage that missed it: the impact map. The limit (0042) was made when every message went to many members. Challenge prizes (0047) wrote down that they count in the 10; one message for each winner came later (0048), and "Well done" in the app after that. Nobody asked again who else uses the limit.
- Type: a new sender uses an old shared limit.
- Fix for the type: the database test now sends each kind of message (to all, personal, prize) with the limit full.

## Out of scope

Timed messages, a message to a group, and other kinds sent to one member (offer, reminder) keep the old count. No new screen. No change in the member app, so older app versions work as they do now.

Nothing that users see is removed.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (audit list, D-75); tracker card R-1251
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (23 Dec 2026, 17:23 IST)
Live database step: NOT covered by that yes. File 0198 needs his own yes that names it.
Critic review: openspec/changes/praise-has-its-own-limit/review.md (fresh critic, 24 Dec 2026): no serious find, 15 smaller ones, all answered
No new design: the same buttons and the same line under them; two new labels in the list of sent messages
Preview: no: no change in the Android app
