# Design: HQ rings his devices (R-1238)

## A. The server (`deploy/hq/alarmPhones.js`)

A1. One KV entry for each device (binding BACKUP): `alarm/phone/<hash of the address>` = `{ endpoint, p256dh, auth, signedAt, seen }`. Two devices that join in one minute do not push each other off. An alarm rings the 3 used last; `seen` is renewed once a day at most. No name, no number.
A2. `tellOwner(env, words)` takes the place of `sendAlarmMail` in the three alarms (`needsMail.js`, `outageAlarm.js`, `whatsappAlarm.js`). It sends the email and rings the devices at the same time. It answers true when the email went. When the email is refused but a device took the alert, the email is kept in `alarm/mail-waits` (5 at most, one day at most) and goes out at a later outage check: the alarm does not ring again every 10 minutes, and no alarm hangs on a device alone. When both fail it answers false, and the next check tries again, as before.
A3. The sender is the gym panel's (`webpush.js`: a real push company only, 5 seconds at most) with the key that is live already (`VAPID_PRIVATE_JWK`; `GET /push/web-key` answers it today). 3 calls for one alarm. They fit in the 5 calls that a run keeps free beside the pop-ups (45 of 50, `push.js`). The WhatsApp check can send two alarms in one minute (6 calls), so it takes one call more off the pop-ups. The push company keeps an alert 24 hours for a device that is off.
A4. An address that no longer exists (404, 410) leaves the list. A push company that has a fault (500, no answer) does not.
A5. The pop-up holds the subject and the first part of the email: counts and names of our own pages, never a person.
A6. `needsMail` rings by the same rules as its email: at most one an hour, not from 10 pm to 8 am. Outage and WhatsApp alarms ring at any hour, but "no message came" (`silent`) is an email only from 10 pm to 8 am: it is a guess from people's tries, and anybody can make tries.

## B. The door (`deploy/hq/api.js`)

B1. `POST /api/alarm-phone { endpoint, p256dh, auth }`, only with HQ's sign-in, from HQ's own page. Something that is not a real browser subscription: 400.
B2. A new device gets the first pop-up "Alerts are on" at once, and only a device that rang is saved. So a failed one is tried again, and "Alerts are on" is always true. The same device again: nothing rings.
B3. "Sign out of all devices" also forgets all devices, so a lost phone gets no alarms. Each row holds the second of its sign-in, and a row from before the tap never rings, also when the delete failed or the old sign-in worked one minute longer in another place. His own phone comes back when he signs in to HQ on it (C2).

## C. The page (`apps/hq/public/app.js`, `apps/hq/public/sw.js`)

C1. "Turn on alerts" asks the browser as before, waits until the newest service worker works, then adds the device and says one of three things: it works also with HQ closed; it works, the first alert comes now; it works only while HQ is open (the browser or the push company refused), with the button "Try again".
C2. Alerts already allowed: each time HQ opens, the page adds the device by itself. So no tap is needed after the deploy, and a device that the browser dropped comes back.
C3. The service worker shows the pop-up. One that cannot be read still shows "MettleUp HQ: needs you". A new alert sounds again also when an old one is unread. A tap opens "Needs you" in the open HQ window, or in a new one; when words are half typed there, the window only comes to the front.
C4. HQ open on a device: its own pop-up goes through the service worker too, with the same tag, so one replaces the other (it can sound a second time, up to 10 minutes later). This also makes the pop-ups of an open HQ work on Android, which shows no other kind.
C5. "Sign out" ends the alerts of that device (a shared computer). A new sign-in there brings them back.
C6. `/api/needs` gives what the outage alarm told and is not back yet (`outageState`): one red line on every page and in "Needs you". So a tap on "MettleUp is down" never ends on "All clear".
C7. System, card "Errors and outages": what HQ really does (R-1228).

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| The three alarm emails | a ring beside each email | still works: alarm emails, still works: a ring beside each email (`deploy/hq/needsMail.test.mjs`, `deploy/hq/outageAlarm.test.mjs`, `deploy/hq/whatsappAlarm.test.mjs`) |
| Pop-ups of the gym panel and of members | none: another list, the same sender | still works: pop-ups of that minute (`deploy/hq/whatsappAlarm.test.mjs`, `deploy/hq/pushWait.test.mjs`, `deploy/hq/webpush.test.mjs`) |
| "Sign out of all devices" | the devices are forgotten too | still works: sign out everywhere, still works: the devices are forgotten too (`deploy/hq/alarmPhones.test.mjs`, `deploy/hq/signOutAll.test.mjs`) |
| HQ without internet, installed HQ | none: the offline part of the service worker does not change | still works: the offline page (`deploy/hq/hq.test.mjs`) |
| The nightly copy in the same KV store | none: another key; the copy keys begin with a date | still works: the nightly copy (`deploy/hq/backup.test.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| Aakash, HQ closed, alerts on | an alert on the device, and the email |
| Aakash, alerts never turned on | the email, as before; the card offers "Turn on alerts" |
| Aakash, alerts blocked in the browser | the old words: how to allow them |
| Aakash after "Sign out of all devices" | no alert until he opens HQ again on that device |
| Owner, desk, trainer, member | nothing |

## Other side

| One side | The other side |
|---|---|
| A gym asks for help, HQ closed | his phone rings within 10 minutes by day |
| Our server stops | his phone rings after two bad checks, about 10 minutes |
| He removes HQ from a phone | the push company says "gone", and the device leaves the list at the next alarm |

## Limits
An alert needs the phone's internet and allowed notifications. A computer shows it only while its browser runs. A phone in "Do not disturb" stays quiet. HQ itself down: GitHub's watch still tells him.
