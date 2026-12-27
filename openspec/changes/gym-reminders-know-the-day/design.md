# Design

Read at 1db44cf7e. Paths are under apps/mobile/.

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| `planGymReminders` and `PlanInput` (src/shop/autoReminders.ts) | gymReminders, plan ends, fee due, birthday, welcome, offer reward | still works: gymReminders; still works: plan ends, fee due, birthday, welcome and offer reward on a closed day (autoReminders.test.ts, r893.feeDue.test.ts) |
| `syncGymHours` (src/shop/gymTimingsSync.ts) and `planRequestsFromRow` (src/shop/planRequest.ts) | GymHoursScreen, ShopScreen, PlanRequestPanel | still works: GymHoursScreen, ShopScreen and PlanRequestPanel (gymTimings.test.ts, planRequest.test.ts) |
| `askGym` and `scheduleNow` (src/shop/gymReminders.ts) | GymSettings, MembershipCard, PlanEndsCard, erase, leave the gym, background read | still works: GymSettings, MembershipCard and PlanEndsCard; still works: erase, leave the gym and background read (gymReminders.test.ts, gymRemindersErase.test.ts, slowGymStop.test.ts) |

Panel, HQ, watches, website, server: not touched.

## Who sees what

| State | Sees |
|---|---|
| Reminder on, gym open that morning | the reminder, as before |
| Reminder on, gym closed that morning | the reminder on the next open morning, at most 6 days later |
| Gym closed 7 days in a row | nothing in these days; the first read after them plans it again |
| Gym gave no opening hours | as before |
| Approved pause runs, also after "Got it" | neither of the two reminders |
| One pause runs and another is booked | neither of the two in both pauses |
| Pause given by the desk with no request | as before: the server does not tell the phone |
| Pause asked, not answered, or refused | as before |
| New plan after a gap, the last visit was before it | the count begins on the first day of the plan |
| Renewed with no gap | the count stays on the last visit |
| Never visited | no "We haven't seen you", as before |
| Pass member (FITPASS, cultpass) with an old plan that still runs | as before |
| Plan or offer ends before the next open morning | the reminder does not come |
| Reminder switched off, or no gym | nothing, and no more questions to the server than before |
| No internet | the kept copies count, for 48 hours, as before |

## Other side

| Act | Who must know | How fast |
|---|---|---|
| The gym changes its opening hours | the member's phone | at the next read of the gym: app to the front, Gym tab, or the background read (at most 6 hours) |
| The desk says yes to a pause | the member's phone | the same read |

Source of truth: the gym's hours (`member_gym_timings`) and the approved pause (`member_plan_requests`, key `pause`). The phone holds a copy.

## D1. Closed days

`PlanInput` gets `closedOn?: (day: string) => boolean`. A constant `NEEDS_OPEN_GYM: readonly AutoCase[] = ['miss_you', 'offer_near']`. `Once` gets `latest?: string`: `cur.endsOn` for `miss_you`, `me.windowEndsOn` for `offer_near`. In the loop that gives one-offs a morning: `if (x.latest && d > x.latest) break;` stands beside the check on the fresh read, and directly after `if (taken.has(d)) continue;` stands `if (NEEDS_OPEN_GYM.includes(x.kase) && (o.closedOn?.(d) || inPause(d))) continue;`.

`scheduleNow` reads `readGymHours(link)` and gives `closedOn: (d) => hoursOn(hours, d).day.kind === 'closed'`; with no hours it gives nothing. `hoursOn` (packages/theme/src/gymHours.ts) knows the week and the special days.

`askGym` calls `syncGymHours(link)` only when `miss_you` or `offer_near` is on in the fresh answer. The Gym tab asks for the hours and the reminders at the same time (`ShopScreen.tsx`), and today the second ask gets null at once. So `src/shop/gymTimingsSync.ts` keeps the ask that is under way (`inFlight: { key: string; job: Promise<GymHoursCopy | null> } | null`), and a second ask for the same member gets that job, also with `force`. `forgetGymHours` and `resetGymHoursSyncForTests` empty it.

## D2. Pauses

The server already gives the approved pause that runs now or comes next: the key `pause` of `member_plan_requests` (0199, live). It stays there after "Got it". The app does not read this key today, and `requests` loses an answered request after "Got it", so `requests` is not used here.

`src/shop/planRequest.ts`: the good answer gets `pause?: { from: string; to: string } | null`. The key is left out when the server did not send it. Null = the server said "none".

`PlanInput` gets `pauses?: readonly { from: string; to: string }[]`; `inPause(d)` = `d` is in one of them, first and last day included.

`askGym`, only when `miss_you` or `offer_near` is on: it asks `apiPlanRequests(link.memberKey)` together with the hours, at most one time in 60 minutes for one member (`pausesAt` in the kept object). Then `await stillMine()` once more, and only then it keeps `pauses` in `GYM_REMINDERS_KEY` beside `answer`. The new list, a PURE function `keepPauses(kept, answer, lastVisitOn)` in `autoReminders.ts`:

1. `ok: false`, a failed read, or no key `pause`: the kept list stays.
2. `pause` is null: every kept pause with `to` on or after the answer's `day` goes.
3. `pause` is set: every kept pause with `to` on or after `day` and `from` on or before the new `from` goes; the new one comes in.
4. In each case a pause that ended before the last visit goes.

Both reminders off: nothing is asked, and `pauses` is written as an empty list.

## D3. The day the count begins

In `planGymReminders`, for `miss_you`:

1. `since` = `lastVisitOn`.
2. `cur.startsOn` counts only for a plan after a gap: `m.lastEndedOn` is null or earlier than `cur.startsOn` minus 1 day. Then `since` = the later one. A renewal with no gap never starts the count again, so one absence gives one reminder.
3. Every pause with `from` on or before the first morning still ahead: `since` = the later one of `since` and `pause.to`.
4. `due` = `since` + n days. The rule `due <= cur.endsOn` stays.
5. The key is `away:<since>` and the number in the words is the days from `since`. With no pause and no gap both are the same as today, so nothing comes a second time after the update.

The number can be smaller than the days since the true last visit (a new plan after a long break). It is never larger. The words do not change.

One cost, on purpose: a member who comes back before the end of the pause and then stays away gets the reminder only after `to` + n days.
