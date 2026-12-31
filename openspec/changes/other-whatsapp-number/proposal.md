# other-whatsapp-number: the WhatsApp message came from another number (F590)

## Owner summary

**Your words (F590, 23 Dec 2026, 22:39 IST):** "users may have two different WhatsApp accounts or two different WhatsApp apps altogether. So I do not know how we will deal with this."

**And on 27 Dec 2026, about 10:32 IST, after you met it yourself:** "I'm not receiving any successful verification, and the verification is stuck on the screen". The server's log says why: the message came from another number than the typed one. The app said so only in a small red line.

**What happens today:** the app knows it. It says "The message came from a different number. Send it from the WhatsApp of the number you typed." But the title over it still says "Send the message in WhatsApp", the typed number is not shown, and "Start again" does not say that you can use the other number.

| Moment | Today | After |
|---|---|---|
| The message came from another number | the red line above, under the old title | Title: "Your message came from another number". Under it: "The number in the app is 98765 00171. Send the message from the WhatsApp with this number. Does your gym have your other number? Tap “Use another number” and type it." |
| Buttons | "Open WhatsApp", "Start again" | "Open WhatsApp again", "Use another number" |
| Tap on "Use another number" | - | the number box is back and empty, with the cursor in it |
| Two WhatsApp apps on one phone | the phone asks, or opens one of them | the same, and the card says: hold the message to copy it, then send it from the other WhatsApp |

| Who | Sees | Can do |
|---|---|---|
| Member with two numbers | the new card | send from the right one, or change the number |
| Member who typed a wrong digit | their typed number, so the mistake shows | correct it |
| The person who owns the other number | nothing new | nothing |
| Gym owner, HQ | no change | nothing new |

**Questions for you:** none.

## Mentor view

- Right problem: yes. It is rare, but a member who meets it is stuck at the door of the gym.
- My view: we never show the number that the message came from. Someone could use that to read a stranger's number. We show only the number that the member typed.
- Not built: taking the other number without typing it. Then a person could make a stranger send the message, and get that number verified on their own phone. Typing it again keeps the check safe, and costs 5 seconds.
- Not built: a "Copy" button. It needs a new part in the app; holding the text does the same.

## What changes

Member app, Android and iPhone: the one waiting card (`WaCheckWaiting.tsx`) on its 4 places: welcome, find my gym, "Verify your gym membership", phone backup in Settings. The web join page: one sentence, because its number box is already on the page. The server: a message with no code after a wrong one gets the right words.

Goes away for users: nothing.

Out of scope: the gym owner's own sign-in on the panel (it has its own page and words).

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | "Then the app says in clear words that the message came from another number, and offers to use that number or to send it again." | tracker F590 | The card names the case and offers both ways |
| L2 | Never show the other number | ORDER, 23 Dec 2026, note of the main chat on F590 | The other number stays private |

## Other side

| Act | The other side sees |
|---|---|
| A message comes from another number | The server counts it (5 = the check ends), as today. The desk sees nothing |

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: new work, his question F590
- Critic review: done 24 Dec 2026 by a fresh goldfish-critic: 8 findings, all answered in review.md
- Preview: no: other words and one button in a style we have; his words of 23 Dec 2026 leave these to me
- No new design: the present card, with other words
