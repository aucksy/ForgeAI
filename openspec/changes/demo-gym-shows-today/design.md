# Design: parts 0 and 1A

All paths are under apps/dashboard unless they start with docs/.

## Who sees what

| Who | What they see | What they can do |
|---|---|---|
| Visitor as owner (/demo) | Bell 13. "Latest from your members". Every job of the demo gym | Open a job, finish it, remove a card, undo |
| Visitor as front desk (/demo?as=desk) | Bell 10: no complaint, no workout question. Member messages 2 | The same, for the desk's jobs |
| Visitor on a device with a real gym | The same demo, and "Back to my gym" | The real gym is not touched |
| Owner, desk or trainer of a real gym | No change | No change |
| "Start demo" on the welcome page | No change, no bell from the server | No change |

States that do not apply: offline, slow network, second phone, unverified, plan expired. The demo has no server and no account.

## Other side

| Action in the demo | Who must know | What their screen shows | How, how fast |
|---|---|---|---|
| The visitor finishes a job | The same visitor | The bell's number is one lower, the line is in "History" | In the page, within 5 seconds |
| The visitor removes a card | The same visitor | "Removed. Undo", the card is in "History" | In the page, at once |
| The visitor taps WhatsApp | Nobody | WhatsApp opens with the text only | At once |
| The visitor taps "Call" | Nobody | The demo bar says that this does nothing here | At once, for 5 seconds |

## Source of truth and refresh

The memory of the pretend server (`crm/demo/demoServer.ts`) and the records in the page (`records()`). Nothing is stored. The bell's list is worked out at each call from the rows that the pages show, so the bell and the page never disagree. The panel's own rules read it again: each minute, on Refresh, and 3 seconds after a job changes.

## Part 0

**D0.1 Numbers.** In `src/crm/demo/showcase.ts`, right before `snap.enquiries = enquiries;`. Given by position, with no random draw, so that every other pick stays the same:

```ts
  // The demo's made-up numbers are all of one kind: +91 98765 and five digits. Given last, by position and with no
  // random draw, so every other pick in the demo stays the same.
  const taken = new Set([...enquiries.map((e) => e.phone), fresh.phone]);
  const numberOf = new Map<string, string>();
  let place = 0;
  for (const m of snap.members) {
    if (m === fresh) continue;
    let n: string;
    do {
      n = `+9198765${10_000 + ((place * 7_919 + 20_011) % 90_000)}`;
      place += 1;
    } while (taken.has(n));
    numberOf.set(m.phone, n);
    m.phone = n;
  }
  for (const e of enquiries) e.phone = numberOf.get(e.phone) ?? e.phone;
```

7,919 and 90,000 share no factor, so no number comes twice. The staff (98765 001xx) and the gym (98765 00000) are below 10,000, so they never meet. `src/crm/data/demo.ts` is not touched.

**D0.2 Links.** A new file `src/crm/demo/demoLinks.ts`, switched on once by `src/main.tsx`, on the line after `installDemoLockdown();`. Shared code (`shop/invite.ts`, the screens) is not touched.

- `demoHref(href: string): string`, PURE.
  - Host `wa.me`, `api.whatsapp.com`, `web.whatsapp.com`, or scheme `whatsapp:`: gives `https://wa.me/?text=<the same text, encodeURIComponent>`. With no text it gives `https://wa.me/`.
  - Scheme `tel:` gives `tel:`. Scheme `sms:` gives `sms:`.
  - Everything else comes back as it was, also `mailto:` (only MettleUp's own help address uses it).
  - An address that `new URL(href, 'https://app.mettleup.fit')` cannot read comes back as it was.
- `isHeldInDemo(href: string): boolean`, PURE: true for exactly `tel:` and `sms:`.
- `DEMO_HELD_EVENT = 'mettleup-demo-held'`.
- `installDemoLinks(): void`
  1. One pass over `document.querySelectorAll('a[href]')`, and a `MutationObserver` on `document.documentElement` with `{ childList: true, subtree: true, attributes: true, attributeFilter: ['href'] }`. For each link it reads `getAttribute('href')` and writes `demoHref` of it only when the two differ, so it never loops.
  2. A `click` listener on `document`, in the capture phase: when the nearest `a[href]` is held, `preventDefault()` and `window.dispatchEvent(new Event(DEMO_HELD_EVENT))`. It does not stop the event, so the page's own "called" step still runs.
  3. `window.open` is wrapped: the address goes through `demoHref(String(url))` first; the other arguments are passed on as they are.
- `DemoBar` in `src/crm/demo/demoMode.tsx` listens for `DEMO_HELD_EVENT`. For 5 seconds its text is `DEMO_LOCKED_WORDS` in place of `DEMO_BANNER_WORDS`; a second tap starts the 5 seconds again. The text's span gets `aria-live="polite"`. The bar keeps its height of 60.

## Part 1A, the bell

**D1.1 Open the lock for the pretend server.** `src/crm/shop/alertsApi.ts`: `alertsMissing()` and `inboxMissingNow()` use `(isDemoLocked() && !demoServer())` in place of `isDemoLocked()`, with `import { demoServer } from '../../lib/demoServerSlot';`, as `shop/friendApi.ts` does. `webPushApi.ts` stays locked: a demo has no pop-ups.

**D1.2 The bell on the page.** `src/crm/ui/WhatsNew.tsx`, `NewsBell`:
- `const serverTruth = inbox !== null;` (was `!demo && inbox !== null`). "Start demo" and an offline gym have no inbox, so they stay as they are.
- `if (demo) return null;` becomes `if (demo && !serverTruth) return null;`
- `const newest = demo ? undefined : ADMIN_NEWS.find((e) => e.lines.length > 0);` so the demo has no "What's new" part. `useUnreadNews(demo)`, `useHqNews(demo)` and the replies already give nothing in the demo.
- The comment line "The bell is not in the demo gym ..." becomes "In the demo gym the bell shows the gym's alerts only (R-1395): a visitor has no "update" to hear about."

**D1.3 No "Turn on alerts" in the demo.** `src/crm/ui/NeedsYou.tsx`, `NeedsYouCard`: `const demo = useDemo() !== null;` and `useState<AlertState>(() => (demo ? 'none' : alertState()))`. Import `useDemo` from `'../demo/demoMode'`.

**D1.4 Times that are never still to come.** `src/crm/demo/demoServer.ts`: after `at()` is known inside `makeDemoServer`, add

```ts
  const opened = now();
  /** A time of this day that is never still to come: `minAgo` minutes before the demo was opened, at the latest. */
  const soFar = (ms: number, minAgo: number) => Math.min(ms, opened - minAgo * 60_000);
```

| Row (as in the file now) | New time |
|---|---|
| Question of `trained[1]`, day 0, 7:12 | `soFar(..., 90)` |
| Thread complaint of `app[10]`, day 0, 8:40 | `soFar(..., 20)` |
| Order `app[2]`, day 0, 9:20 | `soFar(..., 10)` |
| Order `app[7]`, day 0, 7:20 | `soFar(..., 60)` |
| Order `app[5]` (ready), day 0, 6:20 | `soFar(..., 200)`; its `updated_at` is `soFar(made + 2 h, 80)` |

`ask` and `order` get one more last parameter `minAgo = 0`; with 0 the time stays as it is.

**D1.5 Two people who are new in the app.** After the block "members' requests from the app":

```ts
  const settled = app.filter((m) => !ending.includes(m));
  const newInApp = new Map<string, number>();
  if (settled[20]) newInApp.set(settled[20].id, opened - 2 * 3600_000);
  if (settled[21]) newInApp.set(settled[21].id, at(day(2), 18, 30));
```

`appMemberRow`: for a member in `newInApp`, `joined_at` is that time and `last_seen` is 10 minutes later. So the bell and "Members in the app" say the same day.

**D1.6 The alerts.** A new block "the bell" in `demoServer.ts`, before "the answers". Each alert is made from a row that the demo already shows. `first(name)` is the first word of the name. `noteDay('2026-11-14')` is `14 Nov`.

| Made from | id | kind | needs | urgent | line | route | at |
|---|---|---|---|---|---|---|---|
| each thread, complaint | `al-<thread id>` | member_complaint | action | true | `{first} sent your gym a complaint. Open Member messages to read it.` | /member-messages | createdAt |
| each thread, feedback with a name | same | member_feedback | action | false | `{first} sent your gym feedback. Open Member messages to read it.` | /member-messages | createdAt |
| each thread, feedback with no name | same | member_feedback | action | false | `A member sent your gym feedback without their name. Open Member messages to read it.` | /member-messages | createdAt |
| each thread, question | same | member_question | action | false | `{first} sent your gym a question. Open Member messages to reply.` | /member-messages | createdAt |
| each order | `al-<order id>` | shop_order | action | true | `New shop order {order_no} from {first}. Get it ready on Shop.` | /shop | created_at in ms |
| each workout question | `al-<question id>` | trainer_question | action | false | `{first} asked a workout question. Open Member questions to reply.` | /questions | askedAt |
| renewal request | `al-<request id>` | plan_request | action | false | `{first} asked to renew their plan ({planName}). Approve or say no on Today.` | / | createdAt |
| pause request | `al-<request id>` | plan_request | action | false | `{first} asked to pause their plan from {noteDay(from)} to {noteDay(to)}. Approve or say no on Today.` | / | createdAt |
| each enquiry with `selfJoin` | `al-<enquiry id>` | online_join | action | true | `{first} asked to join your gym online ({planName}, from {noteDay(startsOn)}). Make them a member on Today.` | / | selfJoin.at |
| each enquiry with `deskAsk` | `al-<enquiry id>` | desk_ask | action | true | `{first} asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.` | / | deskAsk.at |
| each member in `newInApp` | `al-app-<member id>` | member_joined | info | false | `{first} joined your gym in the MettleUp app. Their phone number is on your member list.` | /members/app | the time in `newInApp` |

These are the sentences of the real server (supabase 0075, 0086, 0089, 0096, 0175, 0189). An enquiry with `pageAsk` makes no alert: gym web pages are switched off.

**When it is done** (action only), and `doneHow`, `doneBy`, `leftAt`:

| Row | Done when | doneHow | doneBy | leftAt |
|---|---|---|---|---|
| thread | `t.done` | `done` | `t.doneBy` | `t.doneAt` |
| thread | not done, the last line is from the gym | `reply` | `who` of that line | `at` of that line |
| order | status is not `ordered` | null | null | updated_at in ms |
| workout question | `open` is false | `answered` | `answeredBy` | `answeredAt` |
| request | status is not `pending` | `decided` | `decidedBy` | `decidedAt` |
| enquiry (read from `records()` when it is there, else `snap`) | status `joined` | `joined` | null | updatedAt |
| enquiry | status `lost` | `not_interested` | null | updatedAt |
| enquiry | not in the records any more | `gone` | null | now() |

**Who gets it.** Owner: all. Desk: all but `member_complaint` and `trainer_question`.

**This person's marks**, one set for each role, in memory: `read` (ids), `openedAt` (id, ms), `removedAt` (id, ms). At the start the second person of `newInApp` is in `openedAt` of both roles, at `at(day(1), 9, 15)`.

**The answer of `owner_alert_list`:** `{ ok: true, now: now(), open, history }`. For each alert:
1. done: History, `left: 'done'`, `done: true`, with the three fields of the table above.
2. else in `removedAt`: History, `left: 'removed'`, `leftAt`, `done: needs === 'info'`.
3. else `info` and in `openedAt`: History, `left: 'opened'`, `leftAt`, `done: true`.
4. else open, with `read: read.has(id)`.
History keeps only a `leftAt` of the last 7 days. An open alert of any age stays.

**The other calls:** `owner_alerts` gives `{ ok: true, alerts: <the open list> }`. `owner_alerts_read` adds `p_ids` to `read` and gives `{ ok: true, read: n }`. `owner_alert_opened` adds to `read`; for `info` it also sets `openedAt`; it gives `{ ok: true }`. `owner_alert_remove` with `p_remove: true` sets `removedAt`, else it deletes it; it gives `{ ok: true }`. All five are `case` lines in `answer`, so the "refuse a change" line below never sees them.

**The numbers at the start.** Owner: 1 complaint, 1 question and 1 feedback in messages, 2 orders, 2 workout questions, 2 requests, 2 online joins, 1 "add me", 1 new person in the app = 13. Desk: 13 less the complaint and the 2 workout questions = 10.

**D1.7 The desk's message count.** `owner_talk_count` counts only the threads that `owner_talk_list` gives to this role. Owner 3, desk 2.

## Impact map

| Touched part | Also used by | Still-works scenario | Test that proves it |
|---|---|---|---|
| shop/alertsApi.ts | the bell and Today of every real gym | still works: the bell of a real gym | e2e/bell-inbox-uat.spec.mjs |
| ui/WhatsNew.tsx NewsBell | the bell of every real gym | still works: the bell of a real gym | e2e/bell-inbox-uat.spec.mjs |
| ui/WhatsNew.tsx, the page of all updates | More, the side menu | none: the code of that page does not change | none: not touched |
| ui/NeedsYou.tsx NeedsYouCard | Today of a real gym | still works: the bell of a real gym | e2e/bell-inbox-uat.spec.mjs |
| demo/showcase.ts | every page of the demo | still works: the facts of the demo | test/crm/demoOneKind.test.ts, test/crm/demoShowcase.test.ts |
| data/demo.ts (read, not changed) | "Start demo", hundreds of tests | still works: "Start demo" on the welcome page | test/crm/demo.test.ts |
| main.tsx (demo branch only) | the pages of a real gym | still works: WhatsApp and calls in a real gym | test/crm/demoOneKind.test.ts (install is only in the demo branch) |
| demo/demoServer.ts | every page of the demo | still works: nothing leaves the demo | e2e/demo-showcase-uat.spec.mjs, e2e/demo.spec.mjs |
| localStorage lock (not changed) | the signed-in gym of the device | still works: the gym of this device is untouched | e2e/demo.spec.mjs J-DEMO |
| docs/demo/DEMO-SCRIPT.md | gym visits | none: a document | read by the verify agent |

## Same files as other work

- R-1393 folds "What's new" in `ui/WhatsNew.tsx`. Whoever lands second keeps `demo ? undefined :` on the line that picks the newest update.
- The Admin branch 376dbb019 changes the e-mail line of "Help and feedback" in `demo/demoMode.tsx` and the "Collected" order back to ready in `demo/demoServer.ts`. This plan does not touch these lines. An order that is put back to `ordered` is open in the bell again by itself.

## Decided

1. A call button does nothing in the demo and says so, with the words that the demo already uses. An empty dialler would look broken.
2. 13 in the bell, not a chosen 8: each line is a row that the demo shows, so the bell, Today and the pages give one number.
3. No MettleUp news in the demo's bell: a visitor has no "update".
4. "Due amount reminders" comes with part 1B, with the members who have a pay-by day.
