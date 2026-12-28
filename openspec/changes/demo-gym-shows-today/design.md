# Design: parts 0, 0B and 1A

All paths are under apps/dashboard unless they start with docs/.

## Who sees what

| Who | What they see | What they can do |
|---|---|---|
| Visitor as owner (/demo) | Bell 13, and 12 once the bell was opened (its one news line is then read). "Latest from your members". Every job of the demo gym | Open a job, finish it, remove a card, undo |
| Visitor as front desk (/demo?as=desk) | Bell 10, and 9 once it was opened: no complaint, no workout question. Member messages 2 | The same, for the desk's jobs |
| Visitor on a device with a real gym | The same demo, and "Back to my gym" | The real gym is not touched |
| Owner, desk or trainer of a real gym | No change | No change |
| New owner in the practice gym ("Start demo", "Load demo gym", "Open the demo without the shop") | The same members, numbers and pages. No bell from the server | WhatsApp on a person of this gym opens with the text only; "Call" says that it does nothing here. The practice gym stays in this browser |
| The same owner in the own gym (after "Erase and start fresh", "Start over", "Set up a new gym" or a sign-in) | No change | WhatsApp, "Call" and "Put gym online" as before |

States that do not apply: offline, slow network, second phone, unverified, plan expired. The demo has no server and no account.

## Other side

| Action in the demo | Who must know | What their screen shows | How, how fast |
|---|---|---|---|
| The visitor finishes a job | The same visitor | The bell's number is one lower, the line is in "History" | In the page, within 5 seconds |
| The visitor removes a card | The same visitor | "Removed. Undo", the card is in "History" | In the page, at once |
| The visitor taps WhatsApp | Nobody | WhatsApp opens with the text only | At once |
| The visitor taps "Call" | Nobody | The demo bar says that this does nothing here | At once, for 5 seconds |
| The new owner taps "Call" on a person of the practice gym | Nobody | A short message at the bottom says the same | At once, for 5 seconds |
| The visitor taps "Call later" on a join request | The same visitor | The bell's number is one lower, the line is in "History" | In the page, within 5 seconds |

## Source of truth and refresh

The memory of the pretend server (`crm/demo/demoServer.ts`) and the records in the page (`records()`). Nothing is stored. The bell's list is worked out at each call from the rows that the pages show, so the bell and the page never disagree. The panel's own rules read it again: each minute, on Refresh, and 3 seconds after a job changes.

## Part 0

**D0.1 Numbers.** In `src/crm/demo/showcase.ts`, right before `snap.enquiries = enquiries;`. Given by position, with no random draw, so that every other pick stays the same:

```ts
  // The demo's made-up numbers are all of one kind: +91 98765 and five digits. Given last, by position and with no
  // random draw, so every other pick in the demo stays the same.
  const gymOwn = new Set<string | null>([snap.gym.phone, ...Object.values(DEMO_STAFF).map((s) => `+91${s.phone}`)]);
  const taken = new Set(enquiries.map((e) => e.phone));
  let place = 0;
  const nextNumber = (): string => {
    for (;;) {
      const n = `+9198765${10_000 + ((place * 7_919 + 20_011) % 90_000)}`;
      place += 1;
      if (!taken.has(n)) return n;
    }
  };
  const numberOf = new Map<string, string>();
  for (const m of snap.members) {
    const n = nextNumber();
    numberOf.set(m.phone, n);
    m.phone = n;
  }
  // An enquiry that became a member has that member's number; one that drew a number of the gym or its staff moves on.
  for (const e of enquiries) {
    const n = numberOf.get(e.phone);
    if (n) e.phone = n;
    else if (gymOwn.has(e.phone)) e.phone = nextNumber();
  }
```

7,919 and 90,000 share no factor, so no number comes twice. The staff (98765 001xx) and the gym (98765 00000) are below 10,000, so no member meets them. An enquiry's own draw can be below 10,000: the last line of the block covers it. `src/crm/data/demo.ts` is not touched.

**D0.2 Links.** A new file `src/crm/demo/demoLinks.ts`, switched on once by `src/main.tsx`, on the line after `installDemoLockdown();`. Shared code (`shop/invite.ts`, the screens) is not touched.

- `type IsHeld = (ten: string) => boolean`: is this number (its last 10 digits) one of the demo's? `/demo` gives none, so the default `() => true` holds every number. Part 0B gives its own.
- `demoHref(href: string, isHeld: IsHeld = () => true): string`, PURE.
  - WhatsApp: host `wa.me`, `api.whatsapp.com`, `web.whatsapp.com`, or scheme `whatsapp:`. The number is the digits of the path (`wa.me`) or of `phone` (the others). With a number that `isHeld` does not know, the address comes back as it was. Else it gives `https://wa.me/?text=<the same text, encodeURIComponent>`. **With no text, or an empty one, the text is `Hello`** (two buttons have none: "Message" on Today and on Visits). A bare `https://wa.me/` is never given: it opens WhatsApp's own web page, not WhatsApp.
  - Scheme `tel:` gives `tel:`. Scheme `sms:` gives `sms:`. With a number that `isHeld` does not know, it comes back as it was.
  - Everything else comes back as it was, also `mailto:` (only MettleUp's own help address uses it).
  - An address that `new URL(href, 'https://app.mettleup.fit')` cannot read comes back as it was.
  - The same address given two times comes back the same.
- `isHeldLink(href: string): boolean`, PURE: true for exactly `tel:` and `sms:`.
- `DEMO_HELD_EVENT = 'mettleup-demo-held'`.
- `installDemoLinks(isHeld?: IsHeld): () => void`. It gives back its own uninstall. `/demo` never calls that: the page is the demo for its whole life.
  1. One pass over `document.querySelectorAll('a[href]')`. Then a `MutationObserver` on `document.documentElement` with `{ childList: true, subtree: true, attributes: true, attributeFilter: ['href'] }`. The observer reads only what a record names: each added node that is an `a[href]`, each `a[href]` inside an added node, and the target of a changed `href`. It never walks the whole page again.
  2. For each link it reads `getAttribute('href')` and writes `demoHref` of it only when the two differ, so it never loops. Each write is kept in a `WeakMap<HTMLAnchorElement, { was: string; now: string }>`.
  3. A `click` listener on `document`, in the capture phase: when the nearest `a[href]` is held (`isHeldLink`), `preventDefault()` and `window.dispatchEvent(new Event(DEMO_HELD_EVENT))`. It does not stop the event, so the page's own "called" step still runs.
  4. `window.open` is wrapped: the address goes through `demoHref(String(url), isHeld)` first; the other arguments and the answer are passed on as they are.
  5. It adds `<meta name="format-detection" content="telephone=no">` to the head, so an iPhone makes no call link of its own from a number in plain text.
  6. The uninstall: observer `disconnect()`, listener off, `window.open` put back (only when it is still this wrap), the `meta` taken out, and for each `a[href]` of the page whose `href` is still the `now` of the map, `was` is written back. A link that the page itself gave a new address is left alone.
- `DemoBar` in `src/crm/demo/demoMode.tsx` listens for `DEMO_HELD_EVENT`. For 5 seconds its text is `DEMO_LOCKED_WORDS` in place of `DEMO_BANNER_WORDS`; a second tap starts the 5 seconds again. The text's span gets `aria-live="polite"`. The bar keeps its height of 60.

**D0.3 Where else a number stands (looked up on 28 Dec 2026, nothing to change).**

| Place | What it holds |
|---|---|
| QR code of the member card | The member's id and nothing else (`logic/memberCard.ts`, `qr: member.id`) |
| Print and picture of the member card | The mobile with hidden digits (`maskPhone`) |
| Every WhatsApp text (fees, plan ending, card, receipt, invite, confirm your number, booking) | No phone number. The sample gym has no UPI ID, so no pay line either |
| Receipt on paper | The gym's own number and the member's number: both of the one kind after D0.1 |

Tasks 0.1 and 0.7 keep this true.

## Part 0B, the practice gym of a new owner

"Practice gym" in this plan: the sample gym that a new owner opens in the real panel, with the id `gym_demo` (`isDemoGym`, `src/crm/data/demo.ts`). Three buttons open it: "Start demo", "Load demo gym" and "Open the demo without the shop". It is not `/demo`. It keeps its members and numbers: `src/crm/data/demo.ts` is not touched.

**D0B.1 The link step.** A new file `src/crm/demo/PracticeGymLinks.tsx`, `PracticeGymLinks()`, mounted one time in `src/crm/CrmApp.tsx` `SessionRoot`: the first child of `CrmProvider`, before `<OtherBranchHere />`. `/demo` has its own tree (`DemoApp`), so it never mounts it.

- On only while `isDemoGym(snapshot.gym) && useAuth().session?.online !== true`. Never by name or gym code: a real gym can have any name.
- `useLayoutEffect(() => (practice ? installDemoLinks((ten) => people.current.has(ten)) : undefined), [practice]);` The answer of `installDemoLinks` is the uninstall, so React runs it when the person leaves: "Erase and start fresh", "Start over", a sign-in (the whole `CrmProvider` is new), or a key that stopped.
- `people` is a ref with the set `peopleNumbers(snapshot)`, set again at each draw. `peopleNumbers(snap: Pick<CrmSnapshot, 'members' | 'enquiries'>): ReadonlySet<string>`, PURE, in `demoLinks.ts`: the last 10 digits of `phone` and `emergencyPhone` of each member and of `phone` of each enquiry; an empty one is left out.
- **Why a set and not every number:** in the practice gym a person can tap "Your gym is already online? Sign in instead" and verify with WhatsApp. That opens a chat with MettleUp's own number (`auth/WhatsAppVerify.tsx` `openWhatsApp`), and it must reach MettleUp. That number is not in the set, so it is left as it is.
- There is no demo bar here. The component listens for `DEMO_HELD_EVENT` and shows `<Toast message={DEMO_LOCKED_WORDS} />` (`ui/kit`) for 5 seconds; a second tap starts the 5 seconds again. The words are true here too: "This is the demo gym, so this does nothing here. It works in your own gym."
- An iPhone can keep the `format-detection` choice until the next page load. It is about numbers in plain text only, never about a button or a link of the panel.

**D0B.2 The practice gym stays in this browser.** `src/crm/auth/GoOnlineCard.tsx`. Today the card stops a practice gym only while nobody has begun a sign-in on this device. A person whose "Put gym online" stopped half-way, and who then taps "Load demo gym", sees "Finish going online".

- New `onlineCardFor(pending: Pick<CloudGym, 'demo' | 'person'> | null, gym: Pick<GymRecord, 'gymId'>): 'demo' | 'demo-browser' | 'put-online'`, exported, PURE:
  1. `pending?.demo && !pending.person` gives `'demo'` (as now).
  2. `isDemoGym(gym)` gives `pending?.demo ? 'demo' : 'demo-browser'`, with or without a person.
  3. Else `'put-online'` (as now).
  `GoOnlineCard` draws `<DemoGymCard />`, `<DemoGymCard browserOnly />` or `<PutOnlineCard />` from it. The card's words stay. "Erase and start fresh" gives the gym a new id, and "Finish going online" is there again.
- New `class DemoStays extends Error` and `DEMO_STAYS_WORDS = 'This is the demo gym. Its members are made up, so they can’t be put online. First tap “Erase and start fresh” at the bottom of this page.'`
- `PutOnlineCard` `go()`, a second stop for a practice gym that another tab opened meanwhile. After the two checks of name and number and before `setBusy(true)`: `if (isDemoGym((readBrowserGym().snap ?? snapshot).gym)) return setError(DEMO_STAYS_WORDS);`. In the `send` step: `const out = snap ?? snapshot; if (isDemoGym(out.gym)) throw new DemoStays(); return uploadSnapshot(..., out, signed.gymId);`, as an `async` function. In the `catch`: `setError(e instanceof DemoStays ? DEMO_STAYS_WORDS : goOnlineErrorWords(...))`. The line `adopt(signed, { online: true, demo: false, sentText });` stays letter for letter (`test/crm/signOutClean.test.ts` reads it).

**D0B.3 Present browser tests that change.** Three tests open the practice gym and read a number in a link. They change in the same commit; no other test of `e2e/` does this:

| Test | Now | New |
|---|---|---|
| `e2e/messages.spec.mjs` J35 | `/^https:\/\/wa\.me\/91\d{10}\?text=/` | `/^https:\/\/wa\.me\/\?text=/` |
| `e2e/messages.spec.mjs` J35d | takes the first person's number out of the link | takes it from the stored gym: `localStorage['forgeai-crm-v1']`, `snapshot.members`, the first one that is not archived, has the name in "Open WhatsApp for ...", and has a membership that is not cancelled and runs on 2026-10-17. Two people with one name are both in the group, so either serves |
| `e2e/numbers.spec.mjs` J-N1 | `/^tel:\+91\d{10}$/` | exactly `tel:` |

The link with a real number stays proven on real gyms: `e2e/desk-day-fixes.spec.mjs` ("Call"), `e2e/sent-whatsapp-uat.spec.mjs` and `e2e/f484-receipt-link.spec.mjs` (WhatsApp), unchanged.

## Part 1A, the bell

**D1.1 Open the lock for the pretend server.** `src/crm/shop/alertsApi.ts`: `alertsMissing()` and `inboxMissingNow()` use `(isDemoLocked() && !demoServer())` in place of `isDemoLocked()`, with `import { demoServer } from '../../lib/demoServerSlot';`, as `shop/friendApi.ts` does. `webPushApi.ts` stays locked: a demo has no pop-ups.

**D1.2 The bell on the page.** `src/crm/ui/WhatsNew.tsx`, `NewsBell`:
- `const serverTruth = inbox !== null;` (was `!demo && inbox !== null`). "Start demo" and an offline gym have no inbox, so they stay as they are.
- `if (demo) return null;` becomes `if (demo && !serverTruth) return null;`
- `const newest = demo ? undefined : ADMIN_NEWS.find((e) => e.lines.length > 0);` so the demo has no "What's new" part. `useUnreadNews(demo)`, `useHqNews(demo)` and the replies already give nothing in the demo.
- The comment line "The bell is not in the demo gym ..." becomes "In the demo gym the bell shows the gym's alerts only (R-1395): a visitor has no "update" to hear about."

**D1.3 No "Turn on alerts" in the demo.** `src/crm/ui/NeedsYou.tsx`, `NeedsYouCard`: `const demo = useDemo() !== null;` and `useState<AlertState>(() => (demo ? 'none' : alertState()))`. Import `useDemo` from `'../demo/demoMode'`.

In `NeedsYouProvider` of the same file: `const demo = useDemo() !== null;`, and `offHere.current = () => demo || (key && gymHere ? alertsOffHere(gymHere, key) : false);`. A device that allows alerts for a real gym then gets no sound and no pop-up from the demo (`notify` stops at `off`).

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

`ask` and `order` get one more last parameter `minAgo = 0`. They call `soFar` only when `minAgo > 0`; with 0 the time stays as it is.

The enquiries have times of this day too. Right after `soFar`, before the page reads its records the first time (`DemoApp` makes the server first, and `LocalCrmData` takes its copy at the first load):

```ts
  // The join requests and questions of this day are never still to come, also at 5 in the morning.
  for (const e of snap.enquiries ?? []) {
    const minAgo = e.deskAsk ? 50 : 45;
    e.createdAt = soFar(e.createdAt, minAgo);
    e.updatedAt = soFar(e.updatedAt, minAgo);
    if (e.selfJoin) e.selfJoin.at = soFar(e.selfJoin.at, minAgo);
    if (e.deskAsk) e.deskAsk.at = soFar(e.deskAsk.at, minAgo);
    if (e.pageAsk) e.pageAsk.at = soFar(e.pageAsk.at, minAgo);
  }
```

Rows of earlier days do not change. If a type says `readonly`, write the object again with a spread; the values stay these.

**D1.5 Two people who are new in the app.** After the block "members' requests from the app":

```ts
  const settled = app.filter((m) => !ending.includes(m));
  const newInApp = new Map<string, number>();
  if (settled[20]) newInApp.set(settled[20].id, opened - 2 * 3600_000);
  if (settled[21]) newInApp.set(settled[21].id, at(day(2), 18, 30));
```

`appMemberRow`: for a member in `newInApp`, `joined_at` is that time and `last_seen` is 10 minutes later. So the bell and "Members in the app" say the same day.

**D1.6 The alerts.** A new block "the bell" in `demoServer.ts`, before "the answers". Each alert is made from a row that the demo already shows. The alerts of the enquiries and of `newInApp` are made one time, from the start list (`snap`), when the server is made; at each read the enquiry is then looked up by its id in `records()`. So a deleted one keeps its line, and an enquiry that the visitor adds makes no alert. `first(name)` is the first word of the name. `noteDay('2026-11-14')` is `14 Nov`.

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
| each member in `newInApp` | `al-app-<member id>` | member_joined | info | true | `{first} joined your gym in the MettleUp app. Their phone number is on your member list.` | /members/app | the time in `newInApp` |

These are the sentences of the real server (supabase 0075, 0086, 0089, 0096, 0175, 0189). `urgent` is the server's too: a person who joined in the app is news, but urgent (0175). The group in the bell comes from the kind, so this line stays under "For your info". An enquiry with `pageAsk` makes no alert: gym web pages are switched off.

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
| enquiry with `selfJoin` only | status `open` and `followUpOn` is after `today` ("Call later") | `called` | null | updatedAt |
| enquiry | not in the records any more | `gone` | null | the time of the first read that did not find it, kept in a `Map` (id, ms) |

"Call later" is the server's rule (0167 `called_kinds`): it finishes an online join, never an "add me" request. When the day of the call comes, or the visitor puts it back to today, the line waits again by itself, because the list is worked out at each read.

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

**After the bell was opened.** Opening it reads what it shows (`WhatsNew.tsx` `toggle`), and news that was read does not count (`alertInbox.ts` `recount`). So the owner's number goes 13, then 12, and one lower for each finished job; the desk's goes 10, then 9.

**D1.7 The desk's message count.** `owner_talk_count` counts only the threads that `owner_talk_list` gives to this role. Owner 3, desk 2.

## Impact map

| Touched part | Also used by | Still-works scenario | Test that proves it |
|---|---|---|---|
| shop/alertsApi.ts | the bell and Today of every real gym | still works: the bell of a real gym | e2e/bell-inbox-uat.spec.mjs |
| ui/WhatsNew.tsx NewsBell | the bell of every real gym | still works: the bell of a real gym | e2e/bell-inbox-uat.spec.mjs |
| ui/WhatsNew.tsx, the page of all updates | More, the side menu | none: the code of that page does not change | none: not touched |
| ui/NeedsYou.tsx NeedsYouCard and the pop-up of an open page | Today of a real gym | still works: "Turn on alerts" in a real gym | e2e/bell-inbox-uat.spec.mjs (new check), e2e/alerts-uat.spec.mjs |
| demo/showcase.ts | every page of the demo | still works: the facts of the demo | test/crm/demoOneKind.test.ts, test/crm/demoShowcase.test.ts |
| data/demo.ts (read, not changed) | "Start demo", hundreds of tests | still works: "Start demo" on the welcome page | test/crm/demo.test.ts |
| CrmApp.tsx SessionRoot (part 0B) | every page of every real gym | still works: WhatsApp and calls of a real gym in the panel | test/crm/demoLinks.test.ts, e2e/desk-day-fixes.spec.mjs, e2e/sent-whatsapp-uat.spec.mjs, e2e/f484-receipt-link.spec.mjs |
| demo/demoLinks.ts in the practice gym (part 0B) | the sign-in form that the practice gym opens | still works: "Verify with WhatsApp" from the practice gym | test/crm/demoLinks.test.ts, e2e/practice-gym.spec.mjs, e2e/whatsapp-verify-uat.spec.mjs |
| auth/GoOnlineCard.tsx (part 0B) | "Put gym online", "Finish going online", sign in instead | still works: a new owner puts the own gym online | test/crm/practiceGymStays.test.ts, test/crm/signOutClean.test.ts, e2e/online.spec.mjs |
| e2e/messages.spec.mjs, e2e/numbers.spec.mjs (part 0B) | Messages & offers, Your numbers | none: the tests change, the pages do not | the three tests of D0B.3 |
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
5. Known remainder: the pages still show the made-up numbers as text. Parts 0 and 0B change their kind on /demo and what a link does; what a person types on their own phone is outside the panel.
6. A person whom the new owner adds to the practice gym is a person of the practice gym: WhatsApp opens with the text only for them too. The panel already says "Don’t use it on a gym with real members" when it loads the practice gym.
7. In the practice gym the link step is chosen, not other numbers: `src/crm/data/demo.ts` is the start of hundreds of tests.
