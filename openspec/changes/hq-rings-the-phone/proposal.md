# HQ rings Aakash's phone, also when HQ is closed (R-1238, F596)

An alarm must not depend on email alone.

What people see (only Aakash, in HQ):
- In HQ > Needs you > Alerts he taps "Turn on alerts" once on each device. A device where alerts are on already needs no tap: it joins when HQ opens on it.
- From then on the device shows an alert when HQ is closed: our website or server stops, WhatsApp stops, somebody waits for him, a job of our own fails.
- A tap on the alert opens "Needs you".
- The email stays. The two go at the same time.
- System: the card "Errors and outages" says what is true now. Today it says "Not connected yet".

It costs nothing: the sending part works for the gym panel already.

## Mentor view
Good idea, and it should come before the first gyms. The email goes to a Gmail box, and Gmail held back 2 of 2 mails of our domain in the last 7 days (up to 19 hours). An outage email after 19 hours is no alarm. Not built: SMS or a phone call (money). Not built: a "test" button; a new device rings one time by itself, and that is the test. Not built: a choice for each kind of alarm; there are few.

Root cause: the plans of the three alarms (R-1223, R-1228, R-1233) took "an email is sent" as "he is told". Nobody measured when an email arrives.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: order of the main manager, 24 Dec 2026, 04:44 IST ("an alarm must not depend on email only"), after Admin's find about late mail; audit row FN-L14-hq-app-08 (a lead waits for days when HQ is closed)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/hq-rings-the-phone/review.md
No new design: the same Alerts card with other words, no new control
Preview: no: no change in the Android app
