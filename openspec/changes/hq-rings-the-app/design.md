# Design: HQ rings the MettleUp app on his phone (R-1245)

## A. How HQ learns which phone (`deploy/hq/appPhone.js`, new)

The proof that a help message leads to the push address of THIS phone, in the code of today:
1. `apps/mobile/src/lib/feedback.ts` `pushAddress()` reads the address that this phone saved with its gym, and `sendFeedback` puts it in the message as `pushTo`.
2. `deploy/panel/help.js` `extras()` + `answerHelp()` write it in the row of that message (`feedback.push_to`).
3. `deploy/hq/api.js` "feedback/reply" sends "The MettleUp team replied" to exactly that address with `sendOne`. So HQ rings one phone from one message already today.
What can be missing: a phone in no gym, or with the gym's messages turned off, sends an empty address. The card then says so (A4).

A1. No code. "Add my phone" asks him to send any message in the MettleUp app: Help and feedback. Then "I sent it".
A2. HQ reads the messages of the member app from the last 10 minutes (`source = 'member'`, never a call-me request, the newest 3): id, time, the first 80 letters, and yes or no for an address. It is the same reading as the Feedback page, with the same line in HQ's log first. The page never gets an address.
A3. The card shows them: "2 minutes ago: hello". He taps "This is my phone" on his own. HQ sends the test to that message's address (`push_to` stays in its row until his answer) and asks the question only when Google took it.
A4. "Yes, my phone showed it" (the page sends the message id again): HQ reads the address from the row again and saves `alarm/app-phone` = `{ to, addedAt, signedAt }`. Then the message is marked done with the note "HQ alerts: phone added" and its address is emptied. Nothing between the two steps is kept in KV, so a slow KV, a second tap or a new page loses nothing: the same message is still in the list.
A5. "No, nothing came": nothing is saved; the card names the phone setting; the message can be picked again.
A6. No address in the message (an iPhone, no gym, the gym's messages off, new gym terms not ticked): the card says so. No other gym data is read.
A7. A wrong pick sends "This is a test." to a member's phone, so the card shows the words and the time of each message, and the button asks one time: "Send a test alert to the phone of this message?"
A8. HQ's log gets "alarm phone added", "alarm phone removed" and the message id, never the address.

## B. The alert itself

B1. `fcmHqMessage(words, address)` in `deploy/hq/push.js`: the shape of the help reply, title "MettleUp HQ", the channel "gym-messages" (rings and pops up), one tag for each alarm (the browser's tag), `kind: 'gym-message'`, `push: 'hq_alarm'`, kept 24 hours. It has NO route: a tap opens the app where it was and no page of the member app. The app's push task (`noticeAlertsRun.onPushArrived`) has no book to keep for this word; it only rings when the phone took the sound. With the app open in a workout it shows without a sound (the app's own rule for all messages).
B2. `tellOwner` sends it beside the email and the browsers. It answers true when one of the three took it, as before for two. A dead address (`dead`) gets `deadAt`, is never rung again, and the card says so. What an alarm learns (`tookAt`, `deadAt`) stands under its own key `alarm/app-phone-seen`, written in its own try: it can never bring a removed phone back, and a failed write never changes the result. "Retry", "auth" and "no secret" change nothing on the list; the next alarm tries again.
B3. `quiet` (a guess by night) rings nothing here too.
B4. `signedAt` = the second of the HQ sign-in that added it. A phone rings only when that is newer than the last "Sign out of all devices", as for the browsers; that button also takes the entry away. "Take this phone off" writes `{ off: true }`, so an old copy of the store cannot ring it longer than a minute. The card then offers "Add my phone" again.
B5. Calls: one alarm may use 8 outside calls now (3 browsers, 3 more after dead ones, 2 for the app). The minutes of the outage check and of "Needs you" take 5 more off the pop-ups, the WhatsApp minute (two alarms) 11 more. The worst minute then stays at 48 of 50. What does not go out goes a minute later, as today. The test mark `{ "test": true }` rings with its first alert only.

## C. The list of browsers

C1. A browser that still holds an old address (made with another key) tells HQ, and HQ takes it off. HQ keeps nothing in the browser (an old rule, with a test), so other old addresses leave the list at the next alarm, when the push company calls them dead. HQ keeps up to 6 addresses and rings the 3 used last. When some of them are dead, it rings the next ones in the same alarm. So old addresses of one phone never push the laptop off.
C2. `alarm/took/<hash>`, a key of its own, kept 8 days: when the push company last took an alert for this browser. `POST /api/alarm-phone` gives it back. The card says "Alerts are on for this device" only when that was in the last 7 days, and adds the time. Else: "HQ does not know if alerts still reach this device. Tap "Send me a test"."
C3. "Send me a test" gives the address of this browser; HQ rings it first, then the others.
C4. No word "rang" where we only know "taken": the log line says "took".

## D. The words of an alert (Google's pages: Chrome on Android reads title, text and buttons)

D1. The email keeps all its words. Each alarm gives a second, short text `alert`; the title is always "MettleUp HQ".
| Alarm | Alert |
|---|---|
| a part stops | The gym panel has not answered since 24 Dec, 12:38 pm. |
| still stopped (a day later) | The gym panel still does not answer. It stopped on 24 Dec, 12:38 pm. |
| works again | The gym panel works again. It was down for about 12 minutes. |
| one works again, another is down | The gym panel works again. Still down: the website. |
| more than 2 parts | 4 parts of MettleUp have not answered since 24 Dec, 12:38 pm. |
| WhatsApp stopped (setup, database, number) | WhatsApp does not work, so new members cannot join. |
| WhatsApp, no message came | No WhatsApp message has reached MettleUp since 24 Dec, 10:54 am. New members may not be able to join. (or: in the last 2 days) |
| the WhatsApp reminder | the same words with "still" (or "Still no WhatsApp message ...") |
| a test by hand of one alarm (the mark in the store) | the words of "a test" |
| WhatsApp replies stopped | MettleUp cannot answer members in WhatsApp. |
| WhatsApp works again | WhatsApp works again. It was broken for about 12 minutes. (replies still broken: "Members can join again, but MettleUp cannot answer them yet.") |
| Needs you | the short words of the new lines (`subject ?? words`), 2 at most, then "and 3 more" |
| a new browser | This device now gets the alerts of HQ. |
| a test | This is a test. Alerts of HQ reach this device. |
In the app each alert ends with "Open HQ." (a tap opens MettleUp, not HQ). 120 letters at most, tested for every mix with all 5 parts down.
D2. No web address, no "Tell Claude", no "TEST:" at the front, no button in the alert.

## E. The page (`apps/hq/public/app.js`), the card Alerts in "Needs you"

E1. First part, this browser: the words of C2, "Turn on alerts" and "Try again" as today. "Alerts stay off" also says where to allow them, and one line for a phone: "If Chrome covers an alert with a spam warning, open it and always allow this site."
E2. Second part, "Your phone, through the MettleUp app": no phone > pick the message > did it show > on, or not reached any more. Each state has one main button. On: "Send me a test" and "Take this phone off".
E3. "Send me a test" is one button for all ways. The answer names each way: "Phone app: the alert went out. Browsers: it went out to 2 of 2." It never says that a phone rang. A second tap waits until the first has its answer.
E4. A list or a question that is open stays when "Needs you" reads its numbers again.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| The alarm emails | none in the words; the alert has its own | still works: alarm emails keep their words (`deploy/hq/outageAlarm.test.mjs`, `deploy/hq/needsMail.test.mjs`, `deploy/hq/whatsappAlarm.test.mjs`) |
| Pop-ups of members and of the gym panel | fewer calls in 3 of 10 minutes; the rest goes a minute later | still works: pop-ups of that minute (`deploy/hq/pushWait.test.mjs`, `deploy/hq/outageAlarm.test.mjs`) |
| Help questions of members and the reply | none for members: only the message that he picks himself is marked done | still works: a help question and its reply (`deploy/hq/hq.test.mjs`, `deploy/hq/push.test.mjs`) |
| "Sign out of all devices" | forgets the phone app too | still works: sign out everywhere (`deploy/hq/signOutAll.test.mjs`, `deploy/hq/alarmPhones.test.mjs`) |
| A tap on a gym message in the member app | none: another word, no route | still works: a gym message on the phone (`apps/mobile/test/shop/pushPlan.test.ts`) |

## Who sees what

| Who | Sees |
|---|---|
| Aakash, no phone added | "Add my phone", and the browser part as before |
| Aakash, phone added, app open or closed | the alert on the phone with a ring |
| Aakash, app deleted or a new phone | the email and the browsers; the card says "This phone is not reached any more" |
| Aakash without internet on the phone | the alert comes when the phone is back, within 24 hours |
| Owner, desk, trainer, member | nothing |

## Other side

| One side | The other side |
|---|---|
| He sends a message in the app | HQ shows it at the next tap on "I sent it"; the app answers as for any message |
| Our server stops | the phone gets the alert after two bad checks, about 10 minutes |
| A member sends a message in the same 10 minutes | it stands in the list with its own words; it stays an open question when he does not pick it |

## Limits
Android only: the address of an iPhone does not take this shape. One phone. HQ itself down: GitHub's watch still tells him. His message asks the help AI like any message (a twentieth of a credit).

## F. The words of the card (skills: member-words, ux-copy; one main button in each state)

Heading of the part: "Your phone, through the MettleUp app"

| State | Words | Buttons |
|---|---|---|
| no phone | HQ can alert your phone through the MettleUp app. This way does not need Chrome. | Add my phone |
| send | On your phone, open MettleUp. Go to Profile > Settings > Help and feedback. Send any message, for example: HQ. | I sent it / Cancel (in each step) |
| pick | Which message is yours? (time and first words of each) | This is my phone |
| nothing there | No message came in the last 10 minutes. Wait a few seconds, then look again. | Look again |
| no address | This phone sent no address for alerts. It must be an Android phone that is in a gym, with "Messages from your gym" on. Open the Gym tab there one time, then send a new message. | Look again |
| test out | The test alert went out. Did your phone show it? | Yes, it showed / No, nothing came |
| dead | This phone cannot be reached. Open MettleUp on it, then send a new message. | Look again |
| not sent | The test did not go out. Try again in a minute. | Send the test again |
| nothing came | Your phone is not added yet. On your phone, open Settings > Apps > MettleUp > Notifications, and turn on "Messages from your gym". | Send the test again |
| on | This phone gets the alerts of HQ. The last one went out on 24 Dec, 1:40 pm. | Take this phone off |
| not reached | This phone is not reached any more. MettleUp was deleted there, or the phone is new. | Add my phone |
| cannot read | HQ cannot read this right now. Try again in a minute. | Try again |

If Chrome shows alerts on the same phone too, both can ring; the card says so in the state "on".
"Send me a test" stands one time, under both parts, when a device can get it.
This browser: on "Alerts are on for this device, even when HQ is closed. The last one went out on 24 Dec, 1:09 pm." / not known "HQ does not know if alerts still reach this device." + "Send me a test".
Result of the test: "The test went out to your phone app and to 2 of 2 browsers. If a device shows nothing, look at its notification settings."
