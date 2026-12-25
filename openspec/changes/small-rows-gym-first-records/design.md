# Design: small-rows-gym-first-records (R-1159)

All paths are under `apps/mobile/` unless they start with another folder. Line numbers: folder wt-mobile-train2, 25 Dec 2026. Find the code by its name when a line has moved.

## D1. F435: "My gym" first

1. `src/shop/gymTab.ts` gymSections: `shopOn ? ['gym', 'shop', 'board'] : ['gym', 'board']`. gymSectionShown does not change: no pick gives the first part, now always 'gym'. ShopScreen.tsx:215 and :350 need no edit for the order. When the product list arrives late, "Shop" appears as the second tab and the member stays on "My gym" (today the page jumps to Shop).
2. **Requests.** `src/shop/gymSectionRequest.ts` keeps `want` for ever today. That was harmless with 'gym'. A kept 'shop' would open a later gym on Shop. So a request can name its member, and it is used once:
```ts
type GymSectionRequest = { want: GymSection | null; n: number; memberId: string | null };
// the store starts with { want: null, n: 0, memberId: null }
export function requestGymSection(section: GymSection, memberId: string | null = null): void {
  useGymSectionRequest.setState((s) => ({ want: section, n: s.n + 1, memberId }));
}
/** Used once. A request made for another gym's member is dropped. */
export function takeGymSection(memberId: string): GymSection | null {
  const { want, memberId: forId } = useGymSectionRequest.getState();
  if (want) clearGymSection();
  return forId === null || forId === memberId ? want : null;
}
export function clearGymSection(): void {
  useGymSectionRequest.setState({ want: null, memberId: null }); // n stays: no screen moves
}
```
   - Every request for 'shop' names the member (points 3 and 4). The requests for 'gym' and 'board' stay as they are: 'gym' is the first part anyway, and some are made before the join has a member id.
   - **Leave and join.** `src/shop/gymStore.ts`: `setLink` and `unlink` call `clearGymSection()` before their `set`. Every join, leave, "the gym let this phone go" and erase goes through these two (gymActions.ts:105, 178, 563; eraseDevice.ts:299). gymSectionRequest.ts must not import gymStore (that would be a circle).
   - ShopScreen.tsx:218-221 becomes `const want = takeGymSection(link.memberId); if (want) setPicked(want);` with `[asked, link.memberId]`.
3. **My orders belongs to Shop.** In `src/shop/OrdersScreen.tsx`, function GymOrders. GymOnly draws its page before the saved gym is read (GymOnly.tsx:14-17), so the page waits for that read, and it asks only when the shop is on:
```ts
const hydrated = useGymHydrated();                 // './shopSource'
const link = useGymShop((s) => s.link);
const shopOn = useShopPartOn();                    // new, in ShopParts.tsx, see point 4
const askedShop = useRef(false);
useEffect(() => {
  if (!hydrated || !link || askedShop.current) return;
  askedShop.current = true;                        // one time for each visit
  if (shopOn) requestGymSection('shop', link.memberId);
}, [hydrated, link, shopOn]);
```
   This covers the order alert (route `/shop/orders`, WorkoutPresenceHost.tsx:81-86, also from a closed app), the bag and the "My orders" row. With the shop off nothing is asked. So a shop that opens later cannot pull the member away from "My gym".
4. **Ways back.** In `src/shop/ShopParts.tsx` after `leave`:
   - `useShopPartOn(): boolean`: `const link = useGymShop((s) => s.link); const count = useGymShop((s) => s.products.length); return link != null && gymShopOn(true, count) && hasFeature(link, 'shop');` (hasFeature from '@forgeai/theme', gymShopOn from './gymTab', as ShopScreen.tsx:206).
   - `askShopPart()`: reads `useGymShop.getState()`; with a link and the same shop-on rule it calls `requestGymSection('shop', link.memberId)`; else it does nothing. Put the rule itself in one plain function `shopPartOn(link, count)` that both use.
   - `leaveToShop(router)`: `canGoBack()` gives `back()`; else `askShopPart()`, then `replace('/shop')`.
   - `browseShop(router)`: `askShopPart()`, then `leave(router, '/shop')`.
5. **The plan card and old news ask for "My gym".**
   - `src/shop/PlanEndsCard.tsx:82`: `onPress={() => { requestGymSection('gym'); router.push('/shop'); }}`. Without it a member who used "Shop" before lands on Shop.
   - `src/components/WhatsNewList.tsx:39` becomes `if (inGym && go.href === '/shop') requestGymSection(l.go?.section ?? 'gym');`. whatsNew.ts gets no edit.
6. **The note about the shop moves to "My gym".** ShopScreen.tsx:412-428, the Card with `HINT_TEXT.shopInGym` and "Got it", goes from the Shop part to the "My gym" part: the first thing under the tabs, directly before `<GymReadyGate` (the two in one fragment), shown when `shopOn && shopHint`. Same words, same "Got it", same testID. It is no longer in the Shop part. Who gets it does not change (layoutHints.ts hadShopTab). The comment at layoutHints.ts:12 becomes "on "My gym", under the tabs, for a member whose tab used to say "Shop"".

| Way into the Gym tab | Today | After | Edit |
|---|---|---|---|
| Tap on the tab, first time | Shop | My gym | point 1 |
| Tap on the tab again in the same run | the part she picked | the same | none |
| Order alert, Gym tab in front | My orders; Back gives Shop | the same | point 3 |
| Order alert, another tab in front | My orders; Back gives that tab; the Gym tab then opens on Shop (first time) or on her pick | My orders; Back gives that tab; the Gym tab then shows Shop | point 3 |
| Order alert, app closed | My orders; Back gives Workout; the Gym tab then opens on Shop | the same | point 3 |
| "Your plan ends on ..." card on Workout | Shop, or her pick | My gym | point 5 |
| Order placed in the bag, then Back | Shop | Shop | point 3 |
| Bag icon from "My gym", then Back | My gym | My gym | none |
| "Browse the shop" on an empty bag or empty orders (BagScreen.tsx:99, OrdersScreen.tsx:200) | the page behind | the page behind; the Gym tab is on Shop | browseShop |
| Back on bag, product, orders with no page behind (BagScreen.tsx:90, ProductScreen.tsx:42, OrdersScreen.tsx:180) | Shop | Shop | leaveToShop |
| Gym reminder, "See your membership", welcome, join, find my gym, renew | ask for 'gym' | the same | none |
| Diet, hours, inbox, check in, mate page: Back with no page behind | Shop | My gym (their own part) | none |
| What's new buttons with a part ('gym', 'board') | that part | the same | none |
| Old What's new buttons without a part (0.62.0 and older, whatsNew.ts:580, 605, 628, 797, 897) | Shop, or her pick | My gym, also after she picked Shop | point 5 |

7. Comments that say "Shop first": gymTab.ts:18-19, ShopScreen.tsx:12-13 and :212, gymSectionRequest.ts:2-4, _layout.tsx "not the Shop a gym with products opens on".

The line "Pay at the desk", bag and bell: no change.

Known and left as today: a member who herself tapped "Shop", whose gym then removes every product and lists one again in the same run, sees the page go back to "Shop".

## D2. F363: say what the number counts

- `src/tracker/engine/headline.ts`, new, beside recordsTotal: `recordsFromText(records: number, lifts: number): string` gives `711 records from 32 lifts`, `1 record from 1 lift`, `2 records from 1 lift`, `1,234 records from 40 lifts` (fmtInt from '@/lib/format').
- Records page subtitle: `${recordsFromText(shown, liftsBeatingBest(rows))}${span}, newest first`. For a month: `14 records from 6 lifts in September 2026, newest first`. With 0 records: no subtitle, as now. The button at the end uses fmtInt: `See all 1,234 records`.
- Charts (stats.tsx, heading "Records"): `recordsFromText(recordsTotal(d.events), liftsBeatingBest(d.events))`; none at 0, as now.
- Profile, top: `Stat` gets optional `onPress` and `testID`. With onPress it is a Pressable with accessibilityRole "button", the same accessibilityLabel (`Records: 711`; redesign-r.yaml reads it), hitSlop 8, opacity 0.6 while pressed, and the word "Records" in color.accent so that it looks tappable. Only Records gets it: `onPress={() => open('/records')} testID="profile-records-number"`. `open` already ignores a second quick tap. Workouts and Streak stay plain.
- At 0 records the number opens "No records yet" with "Beat a previous best and it lands here.", as the row does.

**The badge that counts lifts.** badgesService.ts:71 counts, for each workout, the lifts that beat their best. That count stays, so nobody gains or loses a badge. Only its words change, all in `src/tracker/engine/badges.ts`:

| Line | Today | After |
|---|---|---|
| badgeName 'records_25' (:238) | 25 records | 25 lifts up |
| badgeHowTo 'records_25' (:269) | Beat your own best 25 times. | Beat your own best on 25 lifts. Each lift counts once in a workout. |
| badgeProgressText 'records' (:292) | 2 of 25 records | 2 of 25 lifts |

"Lifts up" is the app's own short form already (liftsUpShort, the year in review). These 3 functions feed every place that shows this badge: the Badges page, the shelf on Profile (BadgeShelf.tsx) and "New badge: ..." on the finish screen. No phone flow and no help article prints the old words (grep, 25 Dec). "First record" stays: it is true for both ways of counting.

## D3. F364: one row for one set

**The rule.** Two records go in one row only when all three are the same: the workout (sessionId), the exercise (exerciseId) and the set. The set is compared by weight, reps, time, distance and way of counting (loadMode), because a stored record holds no set number. Two sets with the very same numbers cannot split: each kind of record goes to the first of them (engine/records.ts: a tie never replaces, except "Heaviest weight" for more reps, and then the numbers differ). "Best workout" has no set, so it always has its own row.

New file `src/tracker/engine/recordGroups.ts`, pure:
- `RecordGroup<T> = T & { hits: T[] }`: the first hit's fields plus every hit.
- `groupRecordsBySet(rows)`: a Map by the key above. A group stays at the place of its first row, so newest first holds. Hits are sorted by RECORD_KINDS. The group's own fields come from the first sorted hit.
- `latestPerExercise(groups, n)`: the first group of each exercise, at most n.

In `src/tracker/services/recordText.ts`:
- `recordGroupValue(group, ctx)`: 1 hit gives recordValueText, as now. More hits give the set itself: weight_reps and weighted use recordValueText of the hit as kind 'best_set' (`85 kg × 8`, `+10 kg × 8`, `20 kg each × 8`); time_distance uses recordDetailText of the hit as kind 'pace' (`5 km in 26:00`); any other type gives the first hit's recordValueText.
- `recordBadgeText(hit, group, ctx)`: 1 hit gives recordDetailText, as now. More hits: 'rep_record' and 'best_set' give recordDetailText (`more reps at this weight`, `490 kg in one set`); every other kind gives recordValueText (`85 kg`, `107.7 kg`). So no number is lost.

**Look of a row.** New file `src/tracker/components/RecordRow.tsx`, used by the Records page and the month report, so one set looks the same on both: `RecordRow({ group, date }: { group: RecordGroup<RecordEventRow>; date?: string })`. The page keeps its own Pressable (its flexDirection 'row' and alignItems go); RecordRow draws the inside, a column with gap 4:
1. Top line, flexDirection 'row', alignItems 'flex-start', gap space.md: the name (flex 1, fonts as now, NO numberOfLines); at the right a View with maxWidth '50%', alignItems 'flex-end': the value (fonts as now, textAlign 'right', NO numberOfLines) and, when given, the date.
2. Under it, over the full width, one line for each hit: a Badge and its grey text.

Each line is a View with flexDirection 'row', flexWrap 'wrap', alignItems 'center', columnGap space.sm, rowGap 2. The grey Text has flexShrink 1 and NO numberOfLines, so a long text goes under its badge. An empty text draws no Text. **A long value** (360 wide, text 1.3; widths are estimates, the picture decides). The inside of a row is about 294 dp. "22.5 kg each × 12" needs about 200 dp on one line. Today that leaves about 83 dp for the name and the badge, and "Estimated 1-rep max" needs about 170. After: the value gets at most half (about 147 dp) and goes on to a second line at a space ("22.5 kg each" / "× 12"); the name keeps the other half and wraps; the badge has the full 294 dp and stays on one line. Nothing shrinks and nothing is cut.

The list data of the Records page is `withMonthHeadings(groupRecordsBySet(rows))`. A tap opens the exercise, as now. Spoken, `recordRowSpoken(group, date?)` in recordText.ts, joined with ", ": the name; for each hit its label and, when there is one, its text; the value; the date. testID "records-button" stays.

**Charts preview:** `latestPerExercise(groupRecordsBySet(d.events), RECENT_RECORDS)`; title the exercise; sub `Rep record, Best set · 9 Dec 2026`; value recordGroupValue. One exercise gives one row; "See all" shows the rest. The shared `LinkRow` (src/components/stats/parts.tsx:75) gets an optional `longValue?: boolean`: when true, the value's style adds `flexShrink: 1, maxWidth: '45%', textAlign: 'right'`. Only these 3 rows pass it; every other LinkRow stays as it is.

**Month report** (src/app/report/[period].tsx:243): `groupRecordsBySet(data.records).slice(0, 5)`, each a RecordRow without a date; the spoken label is recordRowSpoken. Each badge now has its grey text, as on the Records page. The heading ("6 lifts beat their best") and "See all 14" stay: 14 is the number of records, the same as in the title of the page that it opens. "See all" still shows when there are more than 5 records.

**Why badges are records.** The total stays recordsTotal = the number of events. Each event is exactly one badge on the page. So a member who counts the badges gets the number in the title. Counting rows would make this page disagree with Profile, Charts and the workout cards (D-05).

**Worked example** (weight × reps; first workout is never news):

| Workout | Exercise | Sets | Records |
|---|---|---|---|
| A, 2 Dec | Bench Press | 80 × 8 | none |
| A, 2 Dec | Cable Crunch | 35 × 12 | none |
| B, 9 Dec | Bench Press | 85 × 8, then 85 × 6 | Heaviest weight 85; 1-rep max 107.7; Rep record; Best set 680; Best workout 1,190 |
| B, 9 Dec | Cable Crunch | 35 × 14 | Rep record; Best set 490; Best workout 490 (1-rep max: reps count to 12, so no change) |

| Row on the Records page after | Badges |
|---|---|
| Bench Press, 85 kg × 8 | 4 |
| Bench Press, 1,190 kg | 1 |
| Cable Crunch, 35 kg × 14 | 2 |
| Cable Crunch, 490 kg | 1 |
| **4 rows** | **8 badges** |

Profile "Records 8"; Charts "8 records from 2 lifts"; workout B's card "Records 8"; Records page "8 records from 2 lifts, newest first" (8 rows before, 4 rows and 8 badges after). Charts preview: Bench Press, Cable Crunch.

**Pounds:** the groups use stored kg; only the texts change with Units (`187.4 lb × 8`). useUnits() is already read on both screens.

## D4. The button that stays "busy" (Android)

Cause, read in React Native 0.85.3: `setViewState(null)` returns at once, and the description is written only when it is not empty. So `{ busy: true }` then `undefined` leaves "busy". `{ busy: false }` without a label also leaves it. Both are needed: an explicit state and a label.

New file `src/components/ui/busyName.ts`:
```ts
export function busyName(p: { loading: boolean; wasLoading: boolean; label: string; given?: string }) {
  if (!p.loading && !p.wasLoading) return { accessibilityLabel: p.given, accessibilityState: undefined };
  return { accessibilityLabel: p.given ?? p.label, accessibilityState: { busy: p.loading } };
}
export function useBusyName(label: string, loading = false, given?: string) {
  const was = useRef(false);
  if (loading) was.current = true;
  return busyName({ loading, wasLoading: was.current, label, given });
}
```
Before the first loading nothing changes, so a phone flow sees the same names. After it: "Save, busy", then "Save".

| Place | Label given today | Edit |
|---|---|---|
| src/components/ui/PrimaryButton.tsx:44-45 | sometimes | useBusyName(label, loading, accessibilityLabel) |
| src/components/ui/GhostButton.tsx (loading since R-1145) | sometimes | useBusyName(label, loading, accessibilityLabel) |
| src/onboarding/components/WelcomeParts.tsx:67-69 (ember pill) | sometimes | the same |
| src/onboarding/components/WelcomeParts.tsx:119 (OutlinePill) | never | useBusyName(label, loading), also passes the label |
| src/onboarding/components/SignFirst.tsx:577-578 (GoogleButton) | always | useBusyName(label, loading, label) |
| src/onboarding/components/SignFirst.tsx:547-548 (Apple) | always | the same; the hook is called before the early return |
| src/components/WatchOfferCard.tsx:79-84 (install button) | never | `const name = useBusyName(view.install ?? WATCH_WORDS.installFull, busy);` directly after `view` (line 44), then `{...name}` in place of accessibilityState |

**Decided in the build (25 Dec 2026, the lane lead): GhostButton.tsx is repaired here too.** The first plan said that it has no loading. R-1145 gave it one ("Take back" in Message your gym), with the same fault, so the whole family is repaired in this change. `test/shop/gymMessages.test.ts` reads the new line.

Not in the family: FeedbackComposer.tsx:171, measures/index.tsx:363, photos/index.tsx:406, UpdateLine.tsx:116, WatchUpdatePrompt.tsx:437 and MediaPicker.tsx:55 give a label and an explicit true or false, so they clear.

## Impact map

The impact scan script was not run (slow disk during a clean-up); task 0.1 runs it.

| Touched part | Also used by | Still-works scenario | Test or flow |
|---|---|---|---|
| gymSections | Gym tab, no gym and no shop | still works: the Gym tab without a gym; still works: a gym without a shop | test/shop/gymSections.test.ts, r77GymTab.test.ts |
| section requests | reminders, verified note, welcome, find my gym, renew, What's new | still works: landings after a join: reminders, the verified note, welcome, find my gym and renew open "My gym"; What's new: an old What's new button | test/tracker/f445TapRoute.test.ts, test/onboarding/f445Landing.test.ts, r1103LandOnWorkout.test.ts, test/shop/r505AskPlan.test.ts, verifiedNote.test.ts (the last two read `want`; no screen is mounted there, so it is still set) |
| gymStore setLink and unlink | join, leave, "no longer joined", erase | still works: landings after a join; still works: leave, "no longer joined" and erase empty the gym as before, and forget the asked part | test/onboarding/eraseCoverage.test.ts, keptProof.test.ts, r1059SwitchOrders.test.ts |
| WhatsNewList | the What's new pop-up and page | an old What's new button | test/shop/gymSections.test.ts ("does not" name its part: whatsNew.ts stays) |
| the note about the shop | the Gym tab | the note about the shop | test/lib/releaseA.test.ts:151 (still reads hintDue in ShopScreen) |
| My orders, bag, product | order alert, admin app's order states | still works: order, cancel and collect | qa-journeys.yml J1, J2; qa-conditions.yml C2, C3 |
| records total | Profile, Charts, workout cards, workout page | still works: one total on every screen (Profile, Charts, workout cards, workout page) | test/tracker/d05CountsRecords.test.ts, auditC2Numbers.test.ts, test/db/historyChartReal.test.ts |
| recordText | exercise page, pop-up, finish screen, share picture | still works: the other record texts on the exercise page, the pop-up, the finish screen and the share picture | test/tracker/phase3Records.test.ts, audit13OctV037.test.ts, batch3ReviewFixes.test.ts |
| records for a month | month report rows and "See all" | still works: the month report | qa/phase3-d.yaml |
| badge words | Badges page, shelf on Profile, finish screen | the badge that counts lifts; still works: who has a badge on the Badges page, the shelf on Profile and the finish screen | test/tracker/engine/badges.test.ts |
| LinkRow | many screens | still works: many screens: none of them passes `longValue`, so nothing changes there | read in the code; only app/stats.tsx passes it |
| GhostButton | each screen with a quiet button; loading only on "Take back" in Message your gym | still works: buttons before a loading | test/components/ui/busyName.test.ts, test/shop/gymMessages.test.ts, test/tracker/f438BottomRow.test.ts, test/onboarding/onboardingNight.test.ts |
| hidden test names (button_names.py) | the buttons this change edits | no look, no words change | test/shop/shopWays.test.ts, test/tracker/recordGroups.test.ts |
| WatchOfferCard | Workout tab card, first workout start | still works: buttons before a loading | test/tracker/watchCardLook.test.ts (reads its props and words, not the state) |
| Profile top | three numbers in one row | still works: the numbers on Profile | qa/redesign-r.yaml ("Records: N"), test/tracker/f199ProgressInProfile.test.ts |
| PrimaryButton and the welcome pills | each screen with an orange button; phone flows that match its words after a loading | still works: buttons before a loading | After a loading the outer button also has the words as its name, so a flow can match twice. The first match is still the button. A grep of 25 Dec for Save, Continue, Verify with WhatsApp, Continue with Google, Place order, Send and Next with `index:` 1 to 9 found none |
| help article "Order from your gym's shop" | help page, AI help | still works: the help page and AI help stay true: "Open the Gym tab, then \"Shop\"." | none: no sentence changes |
| help article "See your progress, records and reports" | help page, AI help | still works: the help page and AI help stay true: "newest first" | none: no sentence changes |

**Phone flows that must change** (they looked for the shop without a tap on "Shop"): xj-sub-my-orders.yaml (used by xj-1-ready, xj-2-gym-cancelled), xj-1-collected.yaml, xj-2-order.yaml, xj-2-order-cancel.yaml, xc-sub-to-bag.yaml (used by xc-2a-order-offline, xc-3-to-bag, xc-3a-order-slow), xc-2c-orders-closed.yaml, phase3-d.yaml:156 and :231 (old words). New: xj-1-alert-closed.yaml and xj-1-alert-workout.yaml, called from run-journeys.sh.

**Flows that stay right, no edit** (they tap the part they need): brand-theme, redesign-r, invite-a, invite-b, xc-2-join, xj-1-join-order, xj-8-pay, ios-gym-tab-join, uat-gym-tab-join, ios-r1014-declined, uat-r1014-declined, uat-rel-14, uat-rel-8, uat-rel-r782-i, uat-rel-r878-d-checkin, uat-rel-r917-controls, uat-rel-r917-found, uat-1a-signup. Some comments in them say "opens on Shop"; they are left, because an edited flow needs a new try-out.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member, no gym | "Join your gym" | join |
| Member, gym without a shop | "My gym", "Ranking"; "My orders" in "My gym" when there are old orders | as now |
| Member, gym with a shop | "My gym" first, "Shop", "Ranking" | buy under "Shop" |
| Member below 25 on the lifts badge | "25 lifts up", "2 of 25 lifts" | open Badges |
| Member whose tab used to say "Shop" | the note on "My gym", until "Got it" | close it |
| Member, 0 records | Profile 0; "No records yet"; no line on Charts | log a workout |
| Member, 1 record | "1 record from 1 lift, newest first", one row | open the exercise |
| Member, many records | one row for one set, all badges | scroll by month |
| Member with pounds | the same rows and total, in lb | as now |
| Android member with a screen reader | "Save, busy", then "Save" | save again |
| Owner, staff, trainer, HQ | no change | as now |

## Other side

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| The desk marks an order ready, collected or cancelled | the member | My orders | the order alert, as now | app open: the page opens within 1 second of the tap (the app waits 0.4 seconds). App closed: 0.4 seconds after the app has started; no time is promised |
| The member places or cancels an order | the desk | the order in the admin app | as now | as now |

## Data and phones

Records are worked out from the sets on the phone; each screen reads again on focus. Products: the kept list, then the gym's answer on focus or pull. Android and iPhone share all this code. Only D4 differs: the iPhone reads the state each time, so it never had the fault.
