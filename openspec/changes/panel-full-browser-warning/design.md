# Design: the gym panel warns when a device is full

Checked against origin/main 44f23300a (23 Dec 2026). Old plan: docs/designs/R-947.md. Paths are under
apps/dashboard/src/crm/ unless they start with apps/ or docs/.

## What is on main today

| Part | State |
|---|---|
| Waiting payments first (`roomyOutbox`), new copy written before the old one goes (`browserSavedCopy`), an aborted write counts as failed | built and tested, off by `R947_FULL_BROWSER = false` (data/outbox.ts) |
| Missing receipt numbers (`offlineReceiptGaps`), size of a browser-only gym (`localGymLevel`) | built and tested, used by no screen |
| Free space reading (`browserFreeLevel`, `readBrowserFree`) | built and tested, but Chrome's `navigator.storage.estimate()` now answers "used + 10 GB" whatever the real room is (Chromium notice "Intent to ship", groups.google.com/a/chromium.org/g/blink-dev/c/7q0YGQNVkjs). It would never warn |
| A failed save of the offline copy | only `console.warn` in data/cloud.ts `keep()` |
| Asking the browser to keep the data (`navigator.storage.persist`) | missing |
| Panel screens | none built. Boards F and H are phone screens; board G (the line at the top) is the only panel board, and it is drawn |

**Gap found in the built protection.** In both stores the handler `t.onerror` passes on `t.error`. When the browser refuses
the write itself (not the commit), `t.error` is still empty at that moment, so a general error goes up, `isQuotaError` says
no, and the offline copy does not give way to the payment. The tests only play the commit case. Found by reading the code
and the IndexedDB rules; no gym reported it. D2 fixes it.

## Decisions

- **D1. Two switches.** `R947_FULL_BROWSER` (A) keeps the protection. New `R947_FULL_SCREENS` (B) holds every new word on a
  screen. Why: the protection has no screen, and the hold is about screens. A can be asked for alone. B without A is not a
  valid state: every screen reads `R947_FULL_BROWSER && R947_FULL_SCREENS`, exported as `fullScreensOn()`.
- **D2. The real reason goes up.** Both stores pass on the error of the request that failed.
- **D3. The signal is a copy that did not fit.** The desk is "full" when the newest save of the offline copy failed for lack
  of space, or the copy gave way to a waiting payment. It ends when a later save fits. No measuring, no guess. The price: the
  warning comes at the first failure, not before it. With switch A nothing is lost at that moment, so this is early enough.
- **D4. The steps open in place.** Board G's link went to Settings, which says nothing about free space. The button opens a
  sheet with three steps and "Try again".
- **D5. The line has no close button.** It is true until there is room, and it goes away by itself.
- **D6. Receipts that did not arrive are for the owner only.** It is about money, and the person who took it may be the one
  at the desk. Every device of the owner shows it, because the device that lost them cannot.
- **D7. "Done" is kept on the gym's details record** as `receiptGapsSeen` (the newest 200 numbers). No database change: the
  record is a JSON document and older panels send unknown keys back unchanged (`GymRow.kept`). Why "Done" is needed: the
  owner's "Remove from this device" also leaves a gap, and a payment added by hand gets a new number.
- **D8. Firefox is not asked to keep the data**, because it shows its own question, which would surprise the desk.
- **D9. A demo gym gets no line**, because it is never put online.
- **D10. No phone alert or message.** The line at the top reaches the person who can fix it. The receipts use "Needs you",
  which already has the count, the sound and the browser notice.

## Exact code

data/outbox.ts, after `R947_FULL_BROWSER`:

```ts
/** R-947 switch B: the screens (the line at the top, the receipts card, the browser-only line). Needs switch A too. */
export const R947_FULL_SCREENS = false;
export function fullScreensOn(): boolean {
  return R947_FULL_BROWSER && R947_FULL_SCREENS;
}
/** The error of the IndexedDB request that failed: the transaction's own error is still empty inside `onerror`. PURE. */
export function requestError(ev: unknown): unknown {
  return (ev as { target?: { error?: unknown } | null } | null | undefined)?.target?.error ?? null;
}
```

`browserOutbox` and `tx` in data/savedCopy.ts: `t.onerror = (ev) => { db.close(); reject(requestError(ev) ?? t.error ?? new
Error(<the words it has now>)); };`. `onabort` stays.

data/cloud.ts:

```ts
export function fullBrowserOutbox(opts: CloudCrmOptions, on: boolean = R947_FULL_BROWSER, gaveWay?: () => void): CloudCrmOptions {
  const saved = opts.saved;
  return on && opts.outbox && saved
    ? { ...opts, outbox: roomyOutbox(opts.outbox, async () => { await saved.clear(); gaveWay?.(); }) }
    : opts;
}
// CloudCrmData
/** R-947: this device has no room for the offline copy (the newest save did not fit, or it gave way to a payment). */
private full = false;
private keepTurn = 0;
// constructor: this.opts = fullBrowserOutbox(opts, R947_FULL_BROWSER, () => { this.keepTurn += 1; this.full = true; });

private keep(): void { void this.keepCopy(); }
private async keepCopy(): Promise<void> {
  const saved = this.opts.saved;
  if (!saved || !this.gym) return;
  const turn = ++this.keepTurn;
  const copy: SavedGym = { /* the same object as now */ };
  try {
    await saved.save(keyId(this.key), copy);
    if (turn === this.keepTurn) this.full = false;
  } catch (err) {
    console.warn('[offline copy] not saved', err);
    if (turn === this.keepTurn && isQuotaError(err)) this.full = true;
  }
}
/** R-947 "Try again": save the offline copy now. True = this device has room again. */
async saveCopyNow(): Promise<boolean> {
  await this.keepCopy();
  return !this.full;
}
```

`DeskState` gets `full: boolean`; `deskState()` returns `full: this.full`. In the store (store.tsx) `CrmBackend` gets
`saveCopyNow?: () => Promise<boolean>` and `storedChars?: () => number`.

data/local.ts, `LocalCrmData`: `storedChars(): number { return this.lastRaw?.length ?? 0; }`.

data/storageBudget.ts: delete `BROWSER_FREE_WARN_BYTES`, `StorageReading`, `browserFreeLevel` and `readBrowserFree`. Add:

```ts
/** R-947: ask the browser to keep this site's data for good. Firefox shows its own question, so it is not asked. */
export async function keepForGood(
  storage: { persist?: () => Promise<boolean> } | undefined = typeof navigator !== 'undefined' ? navigator.storage : undefined,
  agent: string = typeof navigator !== 'undefined' ? navigator.userAgent : '',
): Promise<boolean | null> {
  if (!storage?.persist || /firefox/i.test(agent)) return null;
  try {
    const kept = await storage.persist();
    console.info('[storage] kept for good:', kept);
    return kept;
  } catch (e) {
    console.warn('[storage] could not ask to keep the data', e);
    return null;
  }
}
```

CrmApp.tsx: `useEffect(() => { if (R947_FULL_BROWSER && onlineKey) void keepForGood(); }, [onlineKey]);`

data/deskGaps.ts, add:

```ts
/** The missing receipt numbers the owner has not marked done, oldest desk and year first. PURE. */
export function openReceiptGaps(payments: Parameters<typeof offlineReceiptGaps>[0], now: number, prefix?: string | null, seen?: readonly string[] | null): string[] {
  const done = new Set(seen ?? []);
  return offlineReceiptGaps(payments, now, prefix).flatMap((g) => g.missing).filter((n) => !done.has(n));
}
/** What "Done" saves: the numbers marked before plus these, the newest 200. PURE. */
export function gapsSeenAfter(seen: readonly string[] | null | undefined, now: readonly string[]): string[] {
  return [...new Set([...(seen ?? []), ...now])].slice(-200);
}
```

`GymRecord` (data/adapter.ts) gets `receiptGapsSeen?: string[] | null`. data/cloud.ts reads and writes it: the `GymDetails`
type, `GYM_KEYS`, the pulled row (`Array.isArray(d.receiptGapsSeen) ? d.receiptGapsSeen.filter((x) => typeof x === 'string')
: null`), `buildSnapshot`, and `gymDetails` (written only when it is a list, so a gym that never used it saves the same
record as today).

logic/needsYou.ts: kind `'receipt-gap'`, input `receiptGaps?: readonly string[]`, last in `needsItems`, and the line
`{ kind: 'receipt-gap', count, text: `${plural(count, 'receipt', 'receipts')} did not arrive`, to: '#needs-receipt-gaps' }`.
ui/NeedsYou.tsx passes `openReceiptGaps(snapshot.payments, Date.now(), snapshot.gym.receiptPrefix, snapshot.gym.receiptGapsSeen)`
when `fullScreensOn() && role === 'owner' && key !== null`, else an empty list; worked out again when the payments, the gym or the day change.

New file ui/deviceFull.tsx:
- `FullLine({ offline, onOpen })`: the text and the button. ui/offline.tsx `DeskBar` shows it right after the "Offline"
  line when `fullScreensOn() && state.full`; `state.full` joins the early "show nothing" test and the warning colour of the border.
- `FullSheet({ onTry, onClose })`: kit `Sheet`, the three steps, then the answer line (`role="status"`). `DeskBar` gets
  `onTryCopy: () => Promise<boolean>` and draws the sheet after its own `div`, never inside it (the bar is sticky).
- `BrowserFullBar()`: the same frame as the bar. store.tsx draws it when `fullScreensOn() && !desk && !data &&
  !isDemoGym(snapshot.gym) && localGymLevel(db.storedChars?.()) === 'warn'`. The button goes to /settings/data.

New file ui/ReceiptGapsCard.tsx, drawn in ui/screens/Today.tsx in `<div id="needs-receipt-gaps">` right after
`needs-phone-links`; it returns null when the list is empty and nothing was hidden on this visit. Same frame as ui/DeskAskCard.tsx.
"Done, hide this" and "Show again" call `updateGym({ receiptGapsSeen })` with `needsInternet`; an error shows in the kit's
`ErrorBanner` and the card stays.

## Words (final; also in lang/hinglish.ts)

| Where | English | Hinglish |
|---|---|---|
| Line, internet on | **This device is out of space.** What you save still goes online. If the internet goes, this page may not open here. | **Is device mein jagah nahi bachi.** Jo aap save karte ho woh online ja raha hai. Internet gaya to yeh page yahan shayad na khule. |
| Line, internet off | **This device is out of space.** Keep this page open until the internet is back. | **Is device mein jagah nahi bachi.** Internet aane tak yeh page band mat karo. |
| Button and sheet title | How to free up space | Jagah kaise banayein |
| Step 1 | Delete large files you do not need, such as videos and old downloads. Then empty the Recycle Bin or Trash. | Badi files delete karo jo nahi chahiye, jaise videos aur purane downloads. Phir Recycle Bin ya Trash khali karo. |
| Step 2 | Close other tabs and apps you are not using. | Jo tabs aur apps use nahi ho rahe, unhe band karo. |
| Step 3 | Do not clear this browser's data. Payments waiting to be sent are kept there. | Is browser ka data clear mat karo. Jo payments bhejni baaki hain, woh wahin rakhi hain. |
| Sheet button; while it runs | Try again; Trying… | Phir se try karo; Try ho raha hai… |
| Answer, room | There is room again. This page will open without internet. | Ab jagah hai. Yeh page bina internet ke khulega. |
| Answer, no room | Still out of space. Delete more files, then try again. | Abhi bhi jagah nahi hai. Aur files delete karo, phir try karo. |
| Needs you | 1 receipt did not arrive / 3 receipts did not arrive | 1 receipt nahi pahunchi / 3 receipts nahi pahunchi |
| Card title | Receipts that did not arrive | Receipts jo nahi pahunchi |
| Card text | A device took these payments without internet, and they never reached MettleUp. | Ek device ne yeh payments bina internet ke li thi, aur woh MettleUp tak nahi pahunchi. |
| Card list | 2026-27/D1-0002 (up to 10 numbers, then "and 4 more") | same, "aur 4" |
| Card step 1 | Open MettleUp on that device with the internet on. The receipts are sent by themselves. | Us device par internet ke saath MettleUp kholo. Receipts apne aap chali jayengi. |
| Card step 2 | If the device is lost or was cleared, ask your front desk who paid, and add the payment again. | Device kho gaya ya clear ho gaya ho, to front desk se pucho kisne pay kiya, aur payment phir se add karo. |
| Card button | Done, hide this | Ho gaya, chhupao |
| After it | Hidden. / Show again | Chhupa diya. / Phir se dikhao |
| Browser-only line | **This browser is almost full.** Your gym is kept only in this browser. Put it online, so new members and payments always fit. | **Yeh browser lagbhag bhar gaya hai.** Aapka gym sirf is browser mein hai. Ise online karo, taaki naye members aur payments hamesha save hon. |
| Browser-only button | Put my gym online | Mera gym online karo |

What's new (pending entry `pending-device-full`), for switch B:
1. "If a computer or phone runs out of space, the panel now tells you at the top of the page and shows how to fix it."
2. "Receipts made without internet that never reached MettleUp now show on Today, so you can find the payment."

Help article "This device is out of space" (deploy/panel/helpArticles.js): what the line means, the three steps, what
"Receipts that did not arrive" means, and that payments waiting to be sent stay on the device until they are sent.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| data/outbox.ts, data/savedCopy.ts | offline waiting list, offline opening, sign-out | still works: work without internet on a device with room (waiting list, offline opening); still works: sign-out and Clear offline copy | test/crm/offlineDesk.test.ts, r947DeviceFull.test.ts, e2e/offline.spec.mjs, e2e/offline3.spec.mjs |
| data/cloud.ts keep and gym record | every online save, gym details, branch switch | still works: gym details; still works: work without internet (every online save) | test/crm/cloud.test.ts, branches.test.ts, e2e/offline3.spec.mjs |
| ui/offline.tsx top line | refused receipts, "All sent" notes, Money and member page marks | still works: a refused receipt (notes, marks) | test/crm/offlineDesk.test.ts, e2e/offline3.spec.mjs (member page, Money) |
| logic/needsYou.ts, ui/NeedsYou.tsx | Today badge, tab title count, bell sound | still works: the other "Needs you" lines (badge, title, sound) | test/crm/needsYou.test.ts, deskAskBell.test.ts |
| ui/screens/Today.tsx | tiles, request cards, set-up card | scenario "No receipt is missing": tiles, request cards and set-up card as now | e2e/today-fit-uat.spec.mjs, e2e/today-handled-uat.spec.mjs, pictures of task 4.2 |
| store.tsx, data/local.ts | browser-only gym, demo page, import preview | scenarios "Small gym" and "Demo gym" (browser-only gym, demo page, import preview) | test/crm/local.test.ts, e2e/demo.spec.mjs, e2e/demo-showcase-uat.spec.mjs |

## Who sees what

| Role | Line at the top | Receipts card and "Needs you" | Browser-only line |
|---|---|---|---|
| Owner, online gym | yes, on the full device | yes, on every device | no |
| Front desk | yes, on the full device | no | no |
| Trainer | yes, on the full device | no | no |
| Owner, gym kept in one browser | no (no offline copy there) | no | yes, from 4 million characters |
| Demo gym | no | no | no |
| Member app, HQ | nothing | nothing | nothing |

## Other side

| Action | Other person | Where they see it | When | How they are told |
|---|---|---|---|---|
| The desk's receipts never arrive | owner | Today and "Needs you" on any device | 24 hours after a later receipt of that device, at the next refresh of an open panel (15 seconds) or a change of payments or day | count, sound and browser notice of "Needs you" |
| The old device sends them after all | owner | the card goes | 15 seconds after the server has them | the count goes down |
| The owner taps "Done, hide this" | owner's other devices | the card goes | 15 seconds | no message needed |
| A device is full | nobody else | only that device | 15 seconds | the line; others can do nothing about it |

## User states

| State | What happens |
|---|---|
| New gym, no offline payment ever | no card, no line |
| Full before the panel was ever opened here | the page opens online, the first copy fails, the line shows |
| Full and offline, page closed | the panel may not open until the internet is back; waiting payments are still on the device |
| Private window | the copy fails for another reason; no line |
| Signed out while full | the copy is cleared as today; the next sign-in starts fresh |
| Two tabs on one device | each tab knows its own newest save; both show the line within 15 seconds of their own next save |
| Old panel page still open | it keeps `receiptGapsSeen` as an unknown key and sends it back; it shows no card |
| Branch with a prefix (B2/2026-27/D1-0002) | read with the branch's own prefix; each branch shows its own |

## Sources of truth

- "Out of space": the last answer of this browser's own save, in memory only. After a reload the next save decides.
- Missing receipts: the gym's payments as the server holds them, minus `receiptGapsSeen`. Never the device's own list.
- Browser-only size: the length of the saved text.

## Android and iPhone

The panel is a website: Chrome, Edge, Safari and the panel saved to a home screen all run this code. Firefox differs only in
D8. The phone app's own warnings are in another chat's plan.

## Risks

- **A gap that is not a loss.** Removing a waiting receipt, or deleting a test member with their payments, leaves a gap.
  "Done, hide this" is the answer, and the card never says money is lost.
- **Numbers after the last one that arrived** cannot be seen: if a device took D1-0004 and was lost, nothing later proves
  it. The help article says so.
- **First day after switch B:** old gaps from past tests may show at once. Task 5.4 reads this in Crispy Curves first.
- **A browser that fills up slowly** can switch the line on and off. The newest save decides; the pictures round reads it.
- **`persist()` can be refused** by the browser. Then the data is as safe as today.
