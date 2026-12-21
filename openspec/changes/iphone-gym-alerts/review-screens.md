# F444 fresh-eyes picture review (task 4.4), 21 Dec 2026

Reviewer: fresh-eyes-screens helper (no context), role iPhone member, moment "my gym sent me a message and I want to see it".
Pictures: iPhone fallback run 50785194483 (01-06, 07b, 09) and the open-app video frame from run 50749557122.
22 finds. Triage below. No find is an F444 app bug.

| # | Find | Verdict |
|---|------|---------|
| 1 | Picture 07b of run 50785194483 shows the banner over our Messages page, not the home screen | Picture order only: in the fallback run the tap flow opened the page before the pusher's shot. The home-screen banner is proven in run 50738668931 (07b: home screen, "QA Push Gym / The gym is closed on Sunday for a holiday."). Not an app bug. |
| 2 | Banner says a message, page says "No messages yet" | Test set-up: the test sends the banner straight to the phone and stores no gym message. A real gym message is stored first (panel), then pushed. Not an app bug. |
| 3, 21 | Switch shows "on" before Apple asked | As specified (1b F450 + F444 spec): a join asks nothing; the ask comes after a desk request, the first gym workout, or the switch turning on. "Said no" shows the "Notifications are off" hint. No change. |
| 8 | Open-app banner has a blank icon slot | One video frame during Apple's slide-in; the same banner on the home screen (07b, run 50738668931) shows the M icon. Not an app bug. |
| 20 | Faded text under the banner | Apple's banner blur over the page title. Not an app bug. |
| 4, 5, 6, 7, 9-19, 22 | Words, icons, spacing on Settings, Reminders and Messages | Screens and words from earlier changes (R-153 0.58.1, R-339, 1b), not changed by F444. Listed for the main chat as a polish idea; not built here (F444 scope only). |
