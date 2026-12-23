# Design

## A. One moment in time ends every older sign-in (`deploy/hq/auth.js`)

HQ's session cookie is sealed and stands on its own; there is no list of sign-ins. So HQ keeps ONE number: the second of the last "Sign out of
all devices".

- Where: the KV store that HQ has already (`env.BACKUP`), key `hq/signed-out-at`, value = seconds as text. No database change. The clean-up of old
  copies touches only `snap/` and `web/`.
- `signedOutAt(env)`: reads it; answers a number, 0 when there is none. It keeps the newest value it has seen in memory and answers the larger of the two:
  the KV store can give an old value for about a minute. No binding, or a value that is not a number, reads as 0. `forgetSignedOutAt()` for tests.
- `signOutEverywhere(env, nowSec)`: writes the store first, then the memory. No binding or a failed write throws.
- `makeSession` seals the second it was made (`at`). `whoIsIt` (Google mode): after the seal and the allow-list, `made = at`, for a cookie of today
  `exp - SESSION_SECONDS`; `made <= signedOutAt` = not signed in (null).
  The KV store is asked only for a cookie that is good, so a stranger costs nothing.
- The store cannot be read: the newest value in memory counts (else 0), and one error line goes to the log. HQ stays open on purpose: it is the
  place where the owner sees an outage.
- Access mode (not used): no change; the call answers `NOT_HERE`.

## B. What HQ cannot do, and says

A phone that is still signed in to Google can start a new HQ sign-in. Google does not support asking for the password again (Google Identity docs, "security
bundle", read 24 Dec 2026), so HQ makes no such promise. The card gives the order that works: first remove the phone from the Google account
(https://myaccount.google.com/device-activity), then tap the button.

## C. The call and the button

- `POST /api/sign-out-all` (`deploy/hq/api.js`): signed in, same page (both exist for every POST). First the KV write; then the audit line
  `sign_out_all`; a failed audit line goes to the log and does not stop it, because safety comes first. Answer 200 `{ ok: true }` and the cookie of
  this device is removed. The write fails: 503 `SIGN_OUT_FAILED`, nothing changes.
- `apps/hq/public/app.js`, System page, last card: title "Your sign-in to HQ"; text "Lost a phone or a computer? First remove it from
  your Google account (link: Google account, your devices), or it can sign in to HQ again. Then sign out of HQ on all devices here, this one too. The
  others are out in a minute or two. To sign in again, our gym server must work."; red button "Sign out of all devices"; question first: "Sign out of HQ on all
  devices, this one too?". The card is also there when the System page cannot load (the gym server is down). After: the page goes to `/signed-out?all=1`.
- `/signed-out?all=1`: "This device is signed out of HQ. Your other devices are out in a minute or two." with "Sign in again" to `/auth/login`.
- The page calls `api('/api/sign-out-all', {})`: with the empty body it is a POST.
- `apps/hq/public/logic.js`: `SIGN_OUT_FAILED`: "You are not signed out: HQ could not save it. Try again in a minute."; `NOT_HERE`: "This works only with the
  Google sign-in."; action words `sign_out_all`: "Signed out of HQ on all devices".
- The pop-up line of "Needs you" in an open tab: its next call (each minute) answers 401 and the tab goes to the sign-in page, as today when 30 days end.

## D. "Needs you" reads open messages only (`deploy/hq/web.js`, F554)

`NEEDS_REPLY_SQL` says `status NOT IN ('done', 'spam', 'crash')`: no index can help, so each minute reads the whole table. The same set, named:
`status IN ('new', 'bug', 'idea', 'question', 'praise')`; the index `feedback_status (status, at)` of 0001 then reads only those rows. HQ writes only the
words of `FEEDBACK_STATUS`, the panel writes `new` and `crash`, `scripts/feedback.py` words of the same list. A test compares the list with `FEEDBACK_STATUS`, so a new word cannot be forgotten, and
asks SQLite for its plan.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| HQ sign-in, 30 days | none | still works: HQ sign-in, 30 days (`deploy/hq/hq.test.mjs`) |
| Dangerous actions ("sign in again") | none | `fresh=1` as today |
| HQ installed on the phone (PWA), offline page | none | Public files need no sign-in |
| Nightly copy, storage line, outage and WhatsApp alarms | the same KV store, one new key | none: they read and delete only their own keys (`backup.js:160` lists `snap/` and `web/`) |
| "Needs you" numbers | the same numbers | still works: "Needs you" numbers (`deploy/hq/needsReads.test.mjs`) |
| Feedback page, "needs a reply" list | the same SQL | Same rows |
| Gym panel, member app, watches | none | - |

## Who sees what

| Who | Sees | How told |
|---|---|---|
| Aakash on the device in his hand | The signed-out page at once | The page |
| His other devices | The sign-in page at the next tap or in at most about 2 minutes | - |
| A stranger with the lost phone | The sign-in page. With the phone removed from the Google account, Google wants the password | - |
| Gyms and members | Nothing | - |

## Other side

| One side | The other side |
|---|---|
| Aakash taps the button on one device | Every other device of HQ is out at its next call, in at most about 2 minutes |
| Someone uses the lost phone | If they sign in again, the Log page shows "Signed in to HQ" with the time |

## Known limits

- A flood of calls on the two open pages `/backup/status` and `/room/status` could use up the free reads of the store for a day. Then a fresh copy of
  the Worker knows no tap, and an old cookie works again until the store answers.
- What stands on the screen of the lost phone stays there until its next call (at most a minute, "Needs you" asks each minute).
- A phone that stays in the Google account, or a person who knows the Google password, can sign in again (B).
- An older version of HQ behind a Cloudflare preview link does not know the button. Its address is known only in the Cloudflare account.
