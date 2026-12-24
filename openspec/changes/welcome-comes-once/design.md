# Design: welcome-comes-once (R-1144, F599)

Paths are under apps/mobile. Read at 838c21afc (train 2); the same code is on main and in 0.86.0.

## The fault, by reading
- `planGymReminders` (src/shop/autoReminders.ts) sets the welcome with the once-key `welcome:<memberId>` when the phone joined the gym in the app within 7 days, or when a first plan started within 7 days.
- `readSent(memberId)` (src/shop/gymReminders.ts) gives `{}` when the kept member entry is another one.
- `forgetGymReminders()` deletes all keys, the history too. Callers: the gym let the phone go (gymActions.ts, `lostKey`), leave (gymActions.ts), erase (src/onboarding/eraseDevice.ts).
- So: join, welcome at the next 9:30, leave, join, welcome at the next 9:30, and so on.

## Two on one day
- The id of an alert is `forgeai-gym-reminder-<day>`, so one app holds one alert for each day.
- After a restart or an app update, expo sets each kept alarm again and removes one whose time has passed (`ExpoSchedulingDelegate.scheduleNotification`, `nextTriggerDate() == null`). It never shows a passed one again.
- So two on one day come from two apps on the phone (com.mettleup.app and the Preview), each with its own storage. Without the exact-alarm right, Android can show each some minutes late, so the two times differ. No repair is needed for real members: they have one app.

## D1. The history lives for each gym
- `GYM_REMINDERS_SENT_KEY` keeps `{ gyms: { [gymId]: { [onceKey]: day } } }`.
- Read: the entry of the link's gym. When the kept value has the old form `{ memberId, sent }` with the link's member entry, its `sent` counts too, with each key that starts with `welcome:` renamed to `welcome`.
- Write (at the end of `scheduleNow`): the gym's entry; the entries of the other gyms go through `deliveredOnly` (their alerts ahead were cancelled: a change of gym without a leave); the old form goes away only when it was of this member entry. When an old form of another member entry stays, the kept value is `{ gyms, memberId, sent }`.
- `noteAppJoin` writes the join day at once (trainer sharing starts on it, and the queue can wait for a slow read) and again in the queue (`serial`), so the forgetting of a leave just before it never takes the new day away.
- `cancelNow`: `deliveredOnly` on every gym's entry and on the old form, if it is there. Nothing is written when the key is not there.
- `forgetGymReminders(how?: { erase?: boolean })`: without `erase` it keeps `GYM_REMINDERS_SENT_KEY` and removes the other six keys; with `erase: true` it removes all seven. `eraseDevice.ts` passes `{ erase: true }`. The two callers in gymActions.ts stay as they are.
- What stays on the phone after a leave: a gym's id and, for each one-time alert that came, its key and day. An away key holds the day of a gym visit. It is the member's own phone, no name is in it, and erase removes it.

## D2. The key and the 7 days
- The once-key of the welcome is `welcome`. The keys of the other one-offs get the member entry at their end (`onceFor`): they are news about one member entry, so a second person on the phone gets their own. The old form's keys are read with that end.
- `appNew` gets one more condition: the gym's joining day is not known, or it is less than `WELCOME_WITHIN_DAYS` (7) days before the day of the join in the app. The day of the join counts, not the present day, so a welcome that is set stays set. A joining day in the future counts as new.
- `planNew` stays as it is.
- When the first set after a join happens before the gym's dates are read, the welcome is set for the next morning. The read of the dates plans again and takes it away for a long-time member. When no read works before the morning, the welcome comes; that is the behaviour of today.

## Not changed
Words, time, channel, permission, the owner's switch, the panel, the server, the iPhone.

## Known limits
- When the phone's storage fails at the moment of the read, the history starts new and one more welcome can come within 7 days of a join (as today for one member entry).
- "Erase all data" or a new install starts a new memory. Then the 7 days on the gym's list decide.
- A second person who joins the same gym on the same phone gets no welcome alert. The "Welcome to" page at the join still shows.
- After 400 days the history entry goes (as today).
- Update from 0.86.0 and a leave before the phone set its alerts one time (the app sets them at each start): the old form has no gym in it. The same member entry still counts; a new member entry gets one more welcome.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow |
|---|---|---|---|
| src/shop/gymReminders.ts, forgetGymReminders | Leave gym | still works: leave cancels (Leave gym) | test/shop/r1144WelcomeOnce.test.ts, test/shop/gymReminders.test.ts |
| src/onboarding/eraseDevice.ts | Erase all data | still works: erase all data | test/shop/gymRemindersErase.test.ts |
| src/shop/gymReminders.ts, cancelNow | the switch off and on | still works: the switch off and on | test/shop/r1144WelcomeOnce.test.ts |
| src/shop/gymReminders.ts, noteAppJoin | the first join | still works: the first join | test/shop/r1144WelcomeOnce.test.ts, test/shop/trainerSince.test.ts |
| src/shop/autoReminders.ts | birthday, plan and fee alerts | still works: birthday, plan and fee alerts | test/shop/autoReminders.test.ts, test/r893.feeDue.test.ts |

## Who sees what

| Who | What they see |
|---|---|
| New member, first join | One welcome on the next free morning |
| Member who leaves and joins again, same gym | No second welcome |
| Member who joins another gym | One welcome of that gym |
| Member on the gym's list for 7 days or more, new phone or first time in the app | No welcome alert; the "Welcome to" page at the join as today |
| Member with an iPhone | No change |
| Gym owner, desk, trainer, HQ | No change |

## Other side

| Action | Who must know | How and how fast |
|---|---|---|
| Owner turns the Welcome switch off | The member's phone | At the next read of the gym, as today |
| Member leaves | Desk | As today; nothing new |
