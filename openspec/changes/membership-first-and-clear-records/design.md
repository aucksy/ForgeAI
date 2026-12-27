# Design: membership-first-and-clear-records

Paths are under apps/mobile/ unless they start with another folder. Frozen and untouched: `src/engine/*`, `src/db/schema.ts`. Also untouched: `src/cloud/*`, `src/backup/*`, `GymIconOffer.tsx`, `PlanNotice.tsx`, `WatchUpdatePrompt.tsx`, the share pictures. Android and iPhone share all of this code; there is no difference between them.

## D1. The order of the parts
`src/shop/gymTab.ts`: `gymSections(true)` returns `['gym', 'shop', 'board']`; `gymSections(false)` stays `['gym', 'board']`. `gymSectionShown` does not change: with no pick it shows the first part, so it is "My gym" in both cases. Comment: "F435 (17 Dec 2026): My gym first; this replaces R-225's Shop first."
Good side effect: today the page jumps from "My gym" to the Shop when the first product list arrives. It now stays.
The pick of the member holds while the app is open. A cold start opens "My gym".
The kept request must not win over her own pick: the page mounts again at each change of the look (light, dark, another gym) and then reads the kept request. So `ShopScreen.tsx` gives the row of parts `onChange={requestGymSection}`: her pick is the newest request, and a page that mounts again shows it. `gymSectionRequest.ts` forgets the request for another member: at module level `useGymShop.subscribe((s, was) => { if (s.link?.memberId !== was.link?.memberId) useGymSectionRequest.setState({ want: null }); })`. A request made after the join, like the "joined" note, still works, because it comes later. With `want` null the page keeps no pick: its effect says `setPicked(want)` in both cases.
`src/shop/ShopScreen.tsx`: the head comment and the comment "R-225: Shop (first when on)" say the new order. So does the comment of `src/shop/gymSectionRequest.ts`.

## D2. The line under the gym's name
`src/shop/ShopScreen.tsx`: `const tagline = section === 'shop' ? 'Pay at the desk' : 'Your gym';`. With the Shop off it is "Your gym", as today.

## D3. The one-time note about the shop
Today it stands on the Shop part and says that the shop is inside the Gym tab. With the new order she reads it only after she found the shop. So the same card moves: it stands right under the row of parts when `section === 'gym' && shopOn && shopHint`, outside `GymReadyGate`, and it leaves the Shop part. The card, "Got it" and its test id stay. New words in `HINT_TEXT.shopInGym` (`src/lib/layoutHints.ts`), see D9. Who gets it does not change.

## D4. Asked parts, and pages that belong to the Shop

| Way in | Today | After |
|---|---|---|
| Gym reminder, "joined" note, WhatsApp verified, Find my gym, "Renew my plan" | asks for "My gym" | the same code |
| What's new button with a part | asks for that part | the same code |
| What's new button with no part, `/shop` link | the first part | the first part, now "My gym" |
| Order message | opens "My orders" | the same code |
| The card "Your plan ends ..." on the Workout tab | opens the first part, so the Shop, though it promises the plan | asks for "My gym" |
| "Browse the shop" on an empty bag and on empty orders | goes back; from "My gym" it would land on "My gym" | asks for the Shop, then goes to the Gym tab from any page, also from a bag that a product page opened |
| Back on a product, the bag or "My orders", with no page behind it (opened by a link) | the first part, so the Shop | asks for the Shop |

New file `src/shop/shopPart.ts` (no screen code, so a test can call it):
```ts
import type { Href } from 'expo-router';
import { requestGymSection } from './gymSectionRequest';

type Nav = { canGoBack: () => boolean; back: () => void; replace: (href: Href) => void; dismissTo: (href: Href) => void };

/** Leave a page of the shop. With no page behind it, the Gym tab opens on its Shop part. */
export function leaveShopPage(router: Nav): void {
  if (router.canGoBack()) return router.back();
  requestGymSection('shop');
  router.replace('/shop');
}
/** "Browse the shop": the Gym tab with its Shop part, whatever pages lie between (`dismissTo` as in app/today.tsx). */
export function browseShop(router: Nav): void {
  requestGymSection('shop');
  router.dismissTo('/shop');
}
```
`BagScreen.tsx` line 90, `OrdersScreen.tsx` line 180 and `back` of `ProductScreen.tsx` use `leaveShopPage`; `BagScreen.tsx` line 99 and `OrdersScreen.tsx` line 200 use `browseShop`. `PlanEndsCard.tsx`: `onPress={() => { requestGymSection('gym'); router.push('/shop'); }}`. With the Shop off, a request for it shows "My gym" (`gymSectionShown`). The phone's own Back on Android does not change: with no page behind, it closes the app, as today.

## D5. One rule for one set, and what the total counts
A record is one best that was beaten. `recordsTotal(events)` stays as it is and stays the one total. A row of the list is one set; its labels are its records. So the labels of all rows add up to the total, always.
New file `src/tracker/engine/recordSets.ts` (pure):
```ts
export interface RecordSetRow<T> { key: string; kind: RecordKind; exerciseId: string; sessionId: string; dateISO: string; hits: T[] }
export function recordSetRows<T extends { exerciseId: string; sessionId: string; dateISO: string; kind: RecordKind; set: RecordSet | null }>(events: readonly T[]): RecordSetRow<T>[]
export function previewRows<T extends { exerciseId: string }>(rows: readonly T[], n: number): T[]
```
- The key of a row: workout, exercise, and the set's weight, reps, seconds, metres and counting (`loadMode`). With no set ("Best workout") the kind takes the place of the set, so that record keeps its own row.
- Two sets with the same weight and the same reps in one workout read the same, so they are one row.
- `hits` stand in the order of `RECORD_KINDS`; `kind` is the kind of the first one. The rows keep the order of the events: newest first.
- `previewRows` gives the first row of each exercise, at most `n`. With fewer exercises there are fewer rows.

## D6. The words of a row
`src/tracker/services/recordText.ts`, added (nothing there changes):
- `recordRowValue(hits, ctx)`, the big text on the right: one record, `recordValueText(hits[0], ctx)`, as today. More records and a set with reps, on an exercise that is not logged by time or distance: the set itself, `recordValueText({ ...hits[0], kind: 'best_set' }, ctx)`, "35 kg × 14". In all other cases `recordValueText(hits[0], ctx)`.
- `recordPartText(hit, ctx, alone)`, the grey text next to a label: with one record in the row, `recordDetailText`, as today. With more: `recordDetailText` for "Rep record" and "Best set"; `recordValueText` for all other kinds, so no number gets lost ("51.3 kg" next to "Estimated 1-rep max"); "Best pace" says its time too ("5:00 /km, 5 km in 25:00").
- `recordRowSpoken(name, date, hits, ctx)`: "Cable Crunch, 35 kg × 14, 9 Dec 2026. Rep record, more weight for these reps. Best set, 490 kg in one set." A label with no grey text is said alone.

## D7. The Records page and the 3 rows on Charts
`src/tracker/engine/headline.ts`, added: `recordsFromExercisesText(events)` gives "711 records from 32 exercises", "3 records from 1 exercise", "1 record from 1 exercise". "Exercises", because the count holds runs and holds too, and because a first-time reader can take "a lift" for one set. It uses `recordsTotal`, `liftsBeatingBest` and `fmtInt`. Its comment, and the comment of `recordsTotal`, say: one for each label in the list, not one for each row.

`src/app/records.tsx`:
- `const sets = rows ? recordSetRows(rows) : []`; the list draws `withMonthHeadings(sets)`.
- Subtitle: `${recordsFromExercisesText(rows)}${span}, newest first`. Button at the foot: `See all ${fmtInt(recordsTotal(all))} records`.
- `ListHeaderComponent`: only when `sets.length < rows.length`, one text in `type.body`, `type.size.sub`, `color.inkSecondary`, with the words of D9.
- One row: the name; under it one line for each record: `<View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: 2 }}>` with the `Badge` and, when it is not empty, the grey `Text` with `flexShrink: 1` and no `numberOfLines`. The left column gets `minWidth: 0`. Right: `recordRowValue` and the date, in a column with `maxWidth: '45%'` and right-aligned text that wraps, so a label never breaks into two lines at 360 dp. A tap opens the exercise, as today. The row is one button; its label is `recordRowSpoken`.

`src/app/stats.tsx`, part "Records": `sub` is `recordsFromExercisesText(d.events)`. `recent` is `previewRows(recordSetRows(d.events), RECENT_RECORDS)`. Each `LinkRow`: `sub` = the labels with ", " between them, then " · " and the date; `value` = `recordRowValue`. `LinkRow` wraps already and does not change.

All of it is read from the phone. No internet changes nothing. The page reads again each time it comes to the front, as today.

## D8. The Records number on Profile
`src/app/(tabs)/profile.tsx`: `Stat` gets an optional `onPress`. With it the outer view is a `Pressable`: `accessibilityRole="button"`, the same label ("Records: 711"), `accessibilityHint="Opens the list of your records"`, `testID="profile-records"`, `minHeight: 48`, opacity 0.6 while pressed, and an `Icon name="chevron-right" size={12} color={color.inkMuted}` right after the word "Records", so it looks tappable. The word and the icon stand in a row `{ flexDirection: 'row', alignItems: 'center', gap: 2 }`, and the word gets `flexShrink: 1`. Only "Records" gets `onPress={() => open('/records')}`; `open` stops a double tap. With 0 records it opens "No records yet". The three numbers stay on one row in equal columns. "Workouts" and "Streak" do not change: their lists stand on the same page and in Calendar.

## D9. Every changed word

| Where | Old | New |
|---|---|---|
| Gym tab, parts | Shop, My gym, Ranking | My gym, Shop, Ranking |
| Gym tab, under the gym's name, on "My gym" and "Ranking" with the Shop on | Pay at the desk | Your gym |
| Gym tab, the one-time note | Your gym’s shop is now inside the Gym tab. | Your gym’s shop is now in the Gym tab, under “Shop”. |
| Records page, under the title | 32 lifts beat their best · 711 records, newest first | 711 records from 32 exercises, newest first |
| The same, for a month | 5 lifts beat their best in September 2026 · 14 records, newest first | 14 records from 5 exercises in September 2026, newest first |
| Records page, on top of the list | (nothing) | One set can earn more than one record. |
| Charts, under "Records" | 711 in all | 711 records from 32 exercises |
| Charts, a row of the 3 | Best set · 9 Dec 2026 | Rep record, Best set · 9 Dec 2026 |
| Profile, spoken after "Records: 711" | (nothing) | Opens the list of your records |
| Help article `progress-and-records` | "Records" lists your best weights and reps, newest first. | "Records" lists your best weights and reps, newest first. One set can earn more than one record. From app version 0.89.0, you can also tap your number of records next to your photo. Its other sentences are shorter, because an article holds at most 120 words; no fact left it. |
| What's new (draft) | (nothing) | If your gym sells things, the Gym tab now opens on "My gym". The shop is next to it, under "Shop". (Button: `go: { label: 'Open the Gym tab', href: '/shop', section: 'gym' }`) |
| What's new (draft) | (nothing) | On the Records page, a set that beat more than one best now shows once, with all its records. |

The text of the help article `gym-shop-order`, 'Open the Gym tab, then "Shop"', is right already. The old What's new line of 0.62 ("The Gym tab now has 3 parts ...") is history and stays.

## D10. Every state

| State | Gym tab | Records |
|---|---|---|
| No gym | "Join your gym", as today | no difference |
| Gym with the Shop off, or a plan of the gym with no Shop | My gym, Ranking, as today | no difference |
| Gym with the Shop on | My gym, Shop, Ranking; opens on "My gym" | no difference |
| The gym turns its Shop off while she is on it | "My gym" shows, as today | no difference |
| No records | no difference | Profile "0" opens "No records yet"; Charts says "Beat a previous best and it shows here." |
| One record | no difference | "1 record from 1 exercise"; no line about more than one record |
| Many records, or an imported history | no difference | "1,204 records from 48 exercises"; the labels add up to it |
| No internet | the kept product list, so the same order | the same |
| Screen reader | the parts are read in the new order, "My gym" is the picked one | one button for each row, with all its labels |
| Signed out, unverified, paused, request waiting, plan ended | the membership card on "My gym" says it, as today; she now sees it first | no difference |

## D11. The phone tests of the old order
A flow that taps "My gym" or "Shop" by name passes in both orders: 11 flows tap "My gym" first because the tab opened on the Shop. These need a change:
- They look for products or "My orders" right after a cold start, 9 flows through 4 files: `qa/xj-sub-my-orders.yaml` (used by xj-1-ready, xj-1-collected, xj-2-gym-cancelled), `qa/xj-sub-order.yaml` (xj-2-order, xj-2-order-cancel), `qa/xc-sub-to-bag.yaml` (xc-2a-order-offline, xc-3-to-bag, xc-3a-order-slow), `qa/xc-2c-orders-closed.yaml`.
- They wait for "Pay at the desk" on the first part, 5 flows: `qa/brand-theme.yaml`, `qa/invite-a.yaml`, `qa/invite-b.yaml`, `qa/redesign-r.yaml`, `qa/xj-1-join-order.yaml`.
- They read the old record line: `qa/phase3-d.yaml`, two times.
- Only a comment is wrong: `qa/uat-gym-tab-join.yaml`, `qa/ios-gym-tab-join.yaml`, `qa/uat-1a-more.yaml`, `qa/uat-1a-signup.yaml`, `qa/uat-rel-14-pass-member.yaml`, `qa/uat-rel-8-gym-plan.yaml`, `qa/uat-rel-r782-i-results.yaml`, `qa/uat-rel-r878-d-checkin.yaml`, `qa/uat-rel-r917-controls.yaml`, `qa/uat-rel-r917-found.yaml`.
Comments in the code that name the old order: `src/app/_layout.tsx` (lines 719 and 720), `src/app/verify-gym.tsx` (line 62), the test title in `test/shop/r517GymHeader.test.ts` (line 56), and `src/tracker/services/workoutDetail.ts` (line 69: the number is the labels in the Records list, not its rows).
Unit tests of the old order or words: `test/shop/gymSections.test.ts`, `test/shop/r517GymHeader.test.ts`, `test/tracker/d05CountsRecords.test.ts`.

## D12. The later join with the smooth pages (branch build/polish-1, R-1287), read 27 Dec 2026
- `ShopScreen.tsx`: that branch changed the lines right under the row of parts (`gymSeen.current ? <View ...>` in the place of `section === 'gym' ?`) and added `gymSeen` right under `const section`. The row of parts, `tagline` and the card on the Shop part are the same there. At the join, the note of D3 goes between the row of parts and `{gymSeen.current ? (`.
- `profile.tsx`: that branch changed the imports, the grey shapes and the wait of the page. `Stat` and the three numbers are the same there.
- `qa/uat-1a-signup.yaml` changed there too: keep its steps, take only the comment from here.
- `deploy/panel/helpArticles.js` changed there at other articles.
- Not changed there: `records.tsx`, `stats.tsx`, `gymTab.ts`, `headline.ts`, `recordText.ts`, `layoutHints.ts`, `gymSectionRequest.ts`.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| gymTab.ts, the order | the gym reminder tap; the What's new button to a part; joining a gym; the gym with its Shop off | still works: the gym reminder tap; still works: the What's new button to a part; still works: joining a gym; still works: the gym with its Shop off | test/shop/gymSections.test.ts, test/shop/verifiedNote.test.ts, test/onboarding/f445Landing.test.ts, qa/checkin-f1.yaml |
| ShopScreen.tsx | the gym's logo full size; the bell and the bag; Renew my plan | still works: the gym's logo full size; still works: the bell and the bag; still works: Renew my plan | test/shop/r517GymHeader.test.ts, test/shop/r505AskPlan.test.ts, qa/uat-rel-r517-b-logo.yaml, qa/xj-3-bell.yaml |
| shopPart.ts, BagScreen.tsx, OrdersScreen.tsx, ProductScreen.tsx, PlanEndsCard.tsx | ordering from the shop; an order message; the plan end card on the Workout tab | still works: ordering from the shop; still works: an order message; still works: the plan end card on the Workout tab | new cases in test/shop/gymSections.test.ts, qa/xj-2-order.yaml, qa/xj-1-ready.yaml, test/shop/planEnds.test.ts |
| layoutHints.ts | the note about Progress on Profile | still works: the note about Progress on Profile | test/lib/releaseA.test.ts, test/tracker/f199ProgressInProfile.test.ts |
| headline.ts | the finish screen line; the month report heading; the records on workout cards | still works: the finish screen line; still works: the month report heading; still works: the records on workout cards | test/tracker/finishFlow.test.ts, test/tracker/phase3Progress.test.ts, test/tracker/d05CountsRecords.test.ts |
| recordText.ts | the records on an exercise page; the record pop-up | still works: the records on an exercise page; still works: the record pop-up | test/tracker/phase3Records.test.ts, test/tracker/v0251.test.ts, test/tracker/unitsTrackerText.test.ts |
| records.tsx | See all from the month report | still works: See all from the month report | qa/phase3-d.yaml |
| profile.tsx | the Records row under Your progress | still works: the Records row under Your progress | qa/uat-rel-f199-profile-progress.yaml |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member, gym with a Shop | "My gym" first, then the Shop and Ranking | order, renew, check in, as before |
| Member, gym with no Shop, or no gym | the Gym tab as before | as before |
| Member with records | the same total, one row for each set, full lines | open the list from the number, the row or Charts |
| Owner, staff, trainer, HQ | nothing new | as before |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Member opens the Gym tab or the Records page | nobody | no change | not told, as now | none |
| Member places an order from the Shop | the gym's desk | "Shop" in the panel, as now | as now | as now |
| Gym turns its Shop on or off | the member | the part "Shop" comes or goes; "My gym" stays open | when the Gym tab opens, as now | as now |
