# A message planned for a later day keeps its WhatsApp button (R-1253)

## Owner summary

An owner plans "The gym is closed tomorrow" for tomorrow at 8:00. The app sends it by itself. Members without the app get it only when the owner sends it on WhatsApp. The AI Assistant shows a button for that, but the button lives only in the open page.

What goes wrong: after a reload, or on the next day, the button is gone, and those members never get the message. The same happens without the assistant: on "Messages & offers" the words are gone after a reload, and he must type them again.

After this change, each message in the list "Sent in the app" has the button "3 without the app: send on WhatsApp". It is there while the message waits, and for 7 days after it went out. It opens the same list as now, one member after the other, with the words typed in.

| Who | Sees |
|---|---|
| Owner | the button under each planned or recent message, and "2 of 3 done on WhatsApp. This counts only what was sent from this phone or computer." |
| Front desk, trainer | no change: they do not have this list |
| Member without the app | the message on WhatsApp, when the owner sends it |
| Member with the app | no change |
| HQ | no change |

| One side | The other side |
|---|---|
| The owner taps "Open WhatsApp" for a member | that member gets a WhatsApp message from the owner's own phone, at once |
| The owner cancels a planned message | the button goes away at once; members see nothing |

Words on the assistant's card, for a planned message:
- Before: "Use the WhatsApp button below to write to them now, or write to them yourself that day."
- After: "3 members without the app can get it on WhatsApp. Use the button below now, or that day in Messages & offers, under “Sent in the app”." For a group it ends with "on this phone or computer only", because our server does not say who was in a group.
- After a cancel: "This message was cancelled or taken back, so there is no WhatsApp button any more."

It costs nothing. No question for you.

## Mentor view

Is it the right problem? Yes. In a new gym most members do not have the app yet, so the members who are missed are the larger part.

Is there a simpler way? Keeping the card of the assistant after a reload repairs one of the two ways only. The list "Sent in the app" is the one place where a message from both ways stands, so one button there repairs both.

What we do not build: sending WhatsApp by itself (each message has a price), and an alert to the owner on the day. No such alert exists today: the bell and the automatic reminders do not know planned messages. It would need a step on the server. If owners forget the button, that is the next idea.

The price: the list becomes a little longer. The button stands for 7 days only, so an old "Gym closed" cannot go out months later by a wrong tap.

Recommendation: build it as written.

## Agreed-behaviour lock

- 24 Dec 2026, R-1235: a planned message says when it goes out, never "Sent", and has a WhatsApp button for members without the app. Both stay.
- 22 Oct 2026, Messages & offers: WhatsApp goes one by one from the owner's own phone, and the browser remembers who is done. This stays.
- 24 Dec 2026, R-1251: praise and prizes to one member have their own label. They get no WhatsApp button: their member has the app. A group with one app member keeps its button.

## Root cause

- What happens: the only way to the members without the app stands on a card that a reload removes.
- Stage that missed it: user states. The plan of R-1235 checked the words of the card, not the state "reloaded" or "the next day", although the card itself says "that day".
- Type: a promise for a later day stands only in the open page.
- Fix for the type: the browser test reloads the page after the plan is made, and then uses the button.

## Out of scope

No database step, no new screen, no alert for the owner. No change in the member app. The page "Messages & offers" is in English, as before.

Nothing that users see is removed.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (audit list); tracker card R-1253
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/planned-message-keeps-whatsapp/review.md (fresh critic, 24 Dec 2026): no serious find, 13 smaller ones, all answered
No new design: the button that the assistant's card has, on the lines of a list that exists, and quiet lines of text under it
Preview: no: no change in the Android app
