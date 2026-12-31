# Design: help-videos-in-hindi (R-1334)

Paths are under `apps/mobile/` unless they start with another folder. Worktree D:\Apps\ForgeAI\wt-mobile-videos, branch build/help-videos. Find code by its name; lines move.

## D1. The links: ask, check, keep

New `src/lib/helpVideos.ts` (pure):
```ts
export const HELP_VIDEOS_URL = 'https://app.mettleup.fit/api/videos';
export type HelpVideoKind = 'join' | 'workout';
export interface HelpVideoLinks { join: string; workout: string }
export const NO_VIDEOS: HelpVideoLinks = { join: '', workout: '' };
/** null = a broken answer (not an object, or a value that is missing or not text). A bad link becomes ''. */
export function readHelpVideos(raw: unknown): HelpVideoLinks | null;
export function joinVideoOnVerify(shows: string, view: string | null): boolean;
export function joinVideoOnMembership(a: MembershipAnswer): boolean;
/** D2: which words the join row has. */
export type JoinWords = 'join' | 'notOnList';
/** 'notOnList' for NOT_ON_ROSTER, plain or with deskAskDeclined; else 'join'. */
export function joinWordsOnMembership(a: MembershipAnswer): JoinWords;
/** D4: 'show', 'hide', or 'wait' (draw nothing, read again). */
export function firstWorkoutStep(i: { active: boolean; total: number; pending: boolean }): 'show' | 'hide' | 'wait';
```
The link check is `videoUrlOk` from `@/shop/trainerVideo` (https and YouTube only). It is not copied or changed.

New `src/lib/helpVideosStore.ts`: a zustand store in memory, `useHelpVideos: { links: HelpVideoLinks }`, not `persist`. The saved copy is one `meta` row: `export const HELP_VIDEOS_KEY = 'help_videos'`, JSON of HelpVideoLinks, read with `getMeta` and written with `enqueueWrite(() => setMeta(HELP_VIDEOS_KEY, ...))`.

| Function | What it does |
|---|---|
| `loadHelpVideos()` | once in each app run: reads the saved copy through `readHelpVideos`; broken or missing gives NO_VIDEOS |
| `askHelpVideos(from: 'welcome' \| 'place')` | awaits `loadHelpVideos()`, then asks when the rule below allows. Never throws |
| `takeHelpVideos(raw)` | awaits `loadHelpVideos()`; `readHelpVideos(raw)` null gives false and changes nothing; else sets the store, saves it, gives true |
| `useHelpVideoLinks()` | a hook for a place on a page of the app. At each FOCUS: waits for `loadHelpVideos()` (the phone's own copy, no network), takes the links of the store, then calls `askHelpVideos('place')`. It keeps what it took until its next focus. A row that is first drawn while its page has the focus counts that as a focus |
| `useHelpVideoLinksWelcome()` | the same for a place inside the welcome, which has no pages with a focus: being drawn is its focus, being taken away its end; it calls `askHelpVideos('welcome')` |

**No late jump.** A new answer changes the store, never a place that is on the screen. A new link, a changed link and a link taken away all show at the next focus.
**The one exception is the first page (SignFirst):** it is seen one time only, so there the row may appear while she looks; its place is kept from the first draw, so nothing moves (D3, "The first page").

**When it asks.**
- A new person: `src/onboarding/components/SignFirst.tsx`, one `useEffect` with `[]`, after the page is drawn: `if (useOnboarding.getState().status === 'welcome') void askHelpVideos('welcome')`. So the links are normally on the phone before the join page opens.
- After that, and for everyone else: only when a place gets the focus, or when the app comes back to the front (background, then active) while a place has the focus. One module-level AppState listener, added at the first ask, and a counter of places in focus do this. A page under another page does not count. A member with a plan and a finished workout sends nothing until she opens Settings.

All of these must be true: no ask is running; no good answer in the past 60 minutes of this run; no failed ask in the past 30 seconds; no workout is open. For the last one, 'place' first awaits `useActiveWorkout.getState().hydrate()` and then reads the field `active` of that store (`src/tracker/store/activeWorkoutStore.ts`). On the welcome no workout can be open, so 'welcome' does not read it.

**The ask.** `fetch(HELP_VIDEOS_URL, { credentials: 'omit', headers: { Accept: 'application/json' }, signal })`. No query, no body, no id. One AbortController stops the ask AND the reading of its body after 5 seconds (the pattern of `src/shop/friendLinkBase.ts`; `fetchWithTimeout` stops its clock before the body). No page waits for it.

| Answer | Row, from the next focus | Saved copy | Log |
|---|---|---|---|
| 200, two texts | each good link shows | replaced | none |
| 200, a value is "" (taken away) | that row is gone | replaced, with "" | none |
| 200, a link that is not YouTube | that row does not show | replaced, with "" | `console.warn('[ForgeErr] help videos: a link that is not YouTube was dropped')` |
| 404, 5xx, not JSON, a missing value | as it was | stays | `console.warn('[ForgeErr] help videos: no good answer', status or reason)` |
| no internet, or 5 seconds passed | as it was | stays | `console.log('[videos] not answered; the kept links stay')` |

The member never sees an error for the ask. The address or a link is never in a log line.

**Erase, sign-out, demo.** "Erase all data" deletes every `meta` row that is not in KEPT_META_KEYS, so the saved copy goes. The key is not added there. Sign-out and leaving a gym keep it: it is the same for everyone. It is not in a backup: `src/backup/backupCoverage.ts` gets, beside `update_whats_new`: `help_videos: 'links of the Hindi help videos (R-1334; the same for everyone, asked again on each phone)',`.

## D2. The row

New `src/components/HelpVideoRow.tsx`:
- `HelpVideoRow({ kind, spot, words, busy = false }: { kind: HelpVideoKind; spot: string; words?: JoinWords; busy?: boolean })`. `words` is only for kind 'join'; none means 'join'. At its first draw it fixes one of two inner parts: `const [inApp] = useState(() => useOnboarding.getState().status === 'ready')`; in the app the part with `useHelpVideoLinks()`, on the welcome the part with `useHelpVideoLinksWelcome()`. JoinQuiet and VerifyMembership are drawn in both. No link gives `null`, so a parent with `gap` draws no space.
- With a link it draws the app's `LinkRow` (`@/components/stats/parts`, not changed): `title`, `sub`, `spoken`, `testID={`help-video-${kind}-${spot}`}`, `leading={<Glyph name="play" size={22} color={color.accent} />}` (`@/tracker/components/TrackerGlyph`). LinkRow is 56 high, wraps long text, and has both themes.
- Tap: with `busy` nothing happens. Else check `videoUrlOk` again, then `Linking.openURL(url)`. No `canOpenURL`, so no new permission or app list. The phone opens the YouTube app; without it, the browser. If nothing can open it: `tell('Couldn’t open the video', 'Check your internet, then try again.')`, the words of the trainer's video, and `console.warn('[ForgeErr] help videos: could not open the link')`.
- `HelpVideosSection()` in the same file, for D5.

| `HELP_VIDEO_WORDS` in `src/lib/helpVideos.ts` | join | notOnList (the same join video) | workout |
|---|---|---|---|
| title | जिम कैसे जॉइन करें | नंबर लिस्ट में नहीं है? वीडियो देखें | वर्कआउट कैसे शुरू करें |
| sub | How to join your gym. Hindi video, opens YouTube | What to do when your number is not on the list. Hindi video, opens YouTube | How to start a workout and make a routine. Hindi video, opens YouTube |

`notOnList` is on every card titled "Your number is not on the list" (verify page, Find my gym for a member in a gym, "My membership") and on the two cards that say the desk could not find her membership. Every other join place has `join`.

Section heading: `हिंदी में वीडियो`. Line under it: `Videos in Hindi`. Grey line in Settings: `हिंदी वीडियो · Videos in Hindi`.

**Spoken name:** `${title}. ${sub}`, role button (LinkRow). The app sets no language: the phone's screen reader picks the voice for the Hindi letters by itself. A phone with no Hindi voice still says the whole English half. This is why the English half names the topic. The voices are not proven on a real phone; the plan does not claim it.

**Hindi letters.** The app's fonts (Manrope, Sora, Space Grotesk) have none, and there is no Hindi in the app today. Android and iPhone then draw these letters with their own Hindi font. LinkRow sets no line height and no line limit, so the marks above and under the letters have room. No font file is added. The pictures of task 4 prove it on both phones.

## D3. Join video: where it stands

| Screen | File | Place | Shown when | words | spot |
|---|---|---|---|---|---|
| The first page (sign-in) | `src/onboarding/components/SignFirst.tsx` | the last thing in the normal look: directly after the View of "Not now", under 18 and other ways, in the same View with gap `space.md` | not in `restore`, not in `retry`; not in the under 18, down and offline cards (other branches). Age and accounts are not read; `busy={signing !== null}` | join | `first` |
| "Join <gym>" after a QR scan or a code (welcome and app) | `src/onboarding/components/JoinQuiet.tsx` | the last child of the page's outer View, after the View that holds the main button and "Verify later" | `!verified`; `busy={wait}` | join | `quiet` |
| Gym tab, no gym | `src/shop/ShopScreen.tsx`, JoinGymDoor | after `{parts.joinCard ? ... : null}`, before `{parts.perks`. With a remembered gym it so stands after "Join a different gym" | always | join | `door` |
| Find my gym | `src/app/find-gym.tsx` | the last child of the View `find-gym-screen` | `formShown \|\| step.kind === 'none'`; `busy={wait}` | `notOnList` when the card for a member in a gym shows: `step.kind === 'none' && findNoneCard(from) !== 'list' && none.card === 'inGym' && link && notListed`; else `join` | `find` |
| Verify page, the number form (welcome and app) | `src/shop/VerifyMembership.tsx` | after the form `</Card>`, in one fragment with it | `joinVideoOnVerify(shows, null)`; `busy={wait}` | join | `verify` |
| Verify page, "Your number is not on the list" ('card') and "could not find your membership" ('declined') | `src/shop/VerifyMembership.tsx`, NotOnListCard | the last child, under "Skip for now", in each of the two views | `joinVideoOnVerify('notOnList', show.view)`; `busy={busy \|\| asking \|\| reading}` | notOnList | `verify` |
| Gym tab, "My membership" card | `src/shop/MembershipCard.tsx` | inside the Card, directly after the `v.desk` block, in a View with `marginTop: space.sm` | `joinVideoOnMembership(shown.answer)` | `joinWordsOnMembership(shown.answer)` | `membership` |

**The first page (`keepPlace` of HelpVideoRow; `openFirstPage` and `useFirstPage` in helpVideosStore.ts).** The buttons stand at the bottom, so a late row would push them up. The pure rule is `firstPageRow({ standIn, saved, ask, link })` in `src/lib/helpVideos.ts`; 'place' is the same LinkRow with the same words, invisible: opacity 0, pointerEvents none, hidden from the screen reader, no testID.

| The phone's saved copy | The ask | Row |
|---|---|---|
| being read | any | place (a test build: nothing) |
| a link | any | show, until the page is left |
| "" | any | nothing |
| none | running (only while the status is 'welcome', never in a test build) | place |
| none | ended with a link | show, in the same place |
| none | ended without a link, or failed | place, until the page is left; a later come-back ask can still fill it |
| none | none goes out | nothing |

On the welcome the navigator is not drawn, so the root layout (`src/app/_layout.tsx`) hands `mettleup://qa-videos` to `applyQaVideosLink`, as it does for qa-google.

**JoinQuiet's looks.** Yes: the form, also with a number that was verified a moment ago (its button says "Join <gym>": she still has to join), and the form of a member who comes back. No: the verified look (`verified` is set: she only taps "Join <gym>" and goes on), and the looks "finding", offline, failed and "no such gym", which return earlier.

`joinVideoOnVerify` is true for 'form' (any view) and for 'notOnList' with 'card' or 'declined'; false for all else (waiting, checking, opening, sent, asked, gone).

`joinVideoOnMembership` reads the whole answer:

| Answer | Row |
|---|---|
| `ok`: `isNoPlanYet(a)` (`src/shop/planRequest.ts`): "No plan yet" | yes |
| `ok`: a running, coming or ended plan, or a pass | no |
| NO_PHONE, NAME_MISMATCH | yes |
| NOT_ON_ROSTER with `joinWaiting` or `deskAsk`: a request waits | no |
| NOT_ON_ROSTER with `deskAskDeclined`, with or without "Become a member" | yes |
| NOT_ON_ROSTER with `joinDeclined`: the desk said no to her form | no |
| NOT_ON_ROSTER, plain | yes |
| any other problem (a shared number, a gym that keeps no plans) | no |

Age is never read.

**Coming back from YouTube, the app still open.** The pages keep the number and the step (JoinQuiet and verify in `useGymFirst`, find-gym in the page). NotOnListCard reads again on return only when she left by its own buttons (`left`); a video does not set that. A proof older than 15 minutes already turns "Become a member" into "Verify your number again"; that stays.

**The phone closed the app while she watched.** The video saves nothing, so she lands where a new start lands today:
- On the welcome with a gym's code: signed in, the "Join <gym>" page of the same gym (the code is kept for 7 days). She types the number again.
- In the app: the Workout tab. The Gym tab has her next step: the join card, the remembered gym, or "My membership".
- On both, a WhatsApp check that was still running goes on by itself, as today.

## D4. Workout video

New `src/tracker/components/FirstWorkoutVideo.tsx`: `FirstWorkoutVideo({ active, refreshKey }: { active: boolean; refreshKey: number })`. It draws `<HelpVideoRow kind="workout" spot="tab" />` only when `isNew === true && !active`.

**The count.** `getWorkoutCounts(todayISO()).total` (`tracker/services/upNextService.ts`): the rows of `workout_sessions`. Restored and imported workouts are rows there. A workout still open is not (it is a draft). `isNew` starts as null, and null draws nothing, so the row never flashes.

The rule is `firstWorkoutStep`: active gives 'wait'; total above 0 gives 'hide'; pending gives 'wait'; else 'show'. In `useFocusEffect` with `[refreshKey, active]`:
1. `active`: set `isNew` to null and stop. After Finish the row so waits for the new count.
2. Read `getMeta(MERGE_PENDING_KEY)` (`@/cloud/accountMeta`, read only), then the count, in this order.
3. Count above 0: false. Count 0 and the mark is not '1': true.
4. Count 0 and the mark is '1' (the account's workouts are still coming to this phone): keep null, read again after 3 seconds, at most 20 times, only while the tab is in view.
5. A failed read: false, and `console.warn('[ForgeErr] help videos: the workout count could not be read', e)`.

If she deletes her only workout, the row comes back. That is right: the count is 0.

**The place.** `src/tracker/components/WorkoutRoutines.tsx` gets one optional prop `helpVideo?: ReactNode`, drawn once, never with `active` and never while `bodySize` is null:
- No saved routine, or the slim card (`!active && bodySize && !tidy`): directly after `<BodyPartCard size={bodySize} ... />`, before "Routines".
- One saved routine or more in the short layout (`tidy`): directly after `{buttons}`.

`src/app/(tabs)/workout.tsx` passes `helpVideo={<FirstWorkoutVideo active={active} refreshKey={tick} />}`. On a small phone the row can be under the first screen of the tab. That is the price of "never above the main button".

## D5. Where both stay: Settings, then "Help and feedback"

One row that is there already, on both phones, for every member. No new page and no new row in Settings.
- `src/app/settings/feedback.tsx`: `<HelpVideosSection />` directly after the "Send" PrimaryButton, before the Card with HelpQuestions. It draws the heading (accessibilityRole "header", `type.bodySemi`, `type.size.body`, `color.ink`), the line (`type.body`, `type.size.sub`, `color.inkMuted`) and the rows with spot `help`, gap `space.sm`. No link at all gives null; one link gives one row.
- `src/app/settings/index.tsx`: the screen calls `useHelpVideoLinks()`; `lines.feedback` is the grey line when it gave a link, else null. HelpVideosSection uses the same hook for its heading.

Why here: a member who looks for help opens this row, the grey line shows Hindi letters in the list, and the front desk can say one name.

## D6. Test builds

A test build has `'helpVideos'` in `extra.qaStandIns`. It never asks the live address, so a link that goes live later never moves a screen in a phone test. Store, GitHub and Preview builds do not have it.
- New `src/lib/helpVideosStandIn.ts`: `hasHelpVideosStandIn()` (the form of `src/app/qa-help.tsx`), `qaHelpVideos(p: { join?: string; workout?: string })` gives `{ join: 'https://youtu.be/qaJoinVideo', workout: 'https://youtu.be/qaWorkoutVid' }` for each value '1', else ''.
- New `src/app/qa-videos.tsx`, the form of `qa-help.tsx`: `mettleup://qa-videos?join=1&workout=1` awaits `takeHelpVideos(qaHelpVideos(params))` on a test build only, and only then goes back, so the page behind gets the focus with the new links.
- The list in `.github/workflows/qa-device.yml`, `ios.yml`, `qa-conditions.yml` and `qa-journeys.yml` gets `'helpVideos'` as its last fixed name.
- `apps/mobile/test/onboarding/r1057SignIn.test.ts` holds the iPhone list word for word: it gets the new name too.
- `docs/legal/data-flows.json`, `not_flows.hosts`: `{ "host": "youtu.be", "in": ["apps/mobile/src/lib/helpVideosStandIn.ts"], "kind": "example", "why": "R-1334: made-up video links in test builds only. The real links come from MettleUp's own address and are opened only when the person taps." }`.

## D7. What's new

One line, kept in PROGRESS.md under the waiting list, marked "goes in only when both links are live": `You can now watch 2 short videos in Hindi, about joining your gym and starting a workout, in Settings → "Help and feedback".` Button: label `Open Help and feedback`, href `/settings/feedback`. `src/lib/whatsNew.ts` gets no edit in this change.

## D8. The round button (R-1428; owner, 31 Dec 2026 08:40:04 IST: "B")

D8 wins over D2, D3 and D4 where they differ. One component, `HelpVideoButton` in `HelpVideoRow.tsx`: a 36 dp round play sign with a small "?", touch area 48 dp, right of the title of the thing that it explains. A long title goes over two lines, and the button stays whole. The big bar stays only in Settings, "Help and feedback" (D5). The Hindi words are only on these two rows; the button has no words, so the special words for "Your number is not on the list" are out.

| Page | The button stands beside | testID |
|---|---|---|
| First page, only with a gym's code (R-1426) | the title; its place is kept while the first answer is open | help-video-join-first |
| "Join <gym>" (after a QR, and the invite page) | the title | help-video-join-quiet |
| Gym tab, no gym (and the card of a remembered gym) | "Join your gym" / the card's title | help-video-join-door |
| Find my gym | the top right of the page | help-video-join-find |
| The verify page and its "not on the list" card | the title | help-video-join-verify |
| "My membership": not verified, not found, no plan yet | the title | help-video-join-membership |
| Workout tab before the first finished workout | the title of the body-part card, or "Routines" when she has routines | help-video-workout-tab |

Screen reader: "Help video in Hindi, opens YouTube", a button. No link = no button and no kept space. While a page is busy (a sign-in, a join) the button does not react.

## Impact map

| Touched | Neighbours | Check |
|---|---|---|
| SignFirst, the row and its kept place | sign-in buttons, "I am under 18", "Not now", other ways, the "Everything erased." note, the restore screen | still works: the first page: sign-in buttons, under 18, not now and the erased note keep their order and place (test/onboarding/signFirst, r1057SignIn, laterNoteToast, restoreGate; flows uat-1a-signup, uat-rel-r1011-e-u18, uat-gym-tab-join, ios-gym-tab-join) |
| JoinQuiet, SignFirst | the welcome after a QR scan, the app's own join page, "Verify later", the sign-in page | still works: joining by QR: the welcome after a QR scan, the app's own join page, "Verify later" and the sign-in page (test/onboarding/joinQuiet, joinQuietLateName, joinQuietNetBack, heldAppResume, signFirst, r1059JoinVerified; flows uat-gym-tab-join, ios-gym-tab-join) |
| JoinGymDoor | join card, remembered gym, "Gym added you", the perks, recommend | still works: joining from the Gym tab: join card, remembered gym, "Gym added you", perks and recommend keep their order (test/onboarding/r1060GymDoor, pendingGymDoor; flows uat-gym-tab-join, ios-gym-tab-join) |
| find-gym | number form, "Which gym do you train at?", in-a-gym card, WhatsApp wait | still works: Find my gym: number form, "Which gym do you train at?", in-a-gym card and WhatsApp wait (test/onboarding/r782ConnectGym; the same two flows) |
| VerifyMembership | welcome, QR join page, verify page, "Become a member", desk ask, "Skip for now" | still works: verify and not on the list: welcome, QR join, verify page, "Become a member", desk ask and skip (test/shop/verifyShows, comeBack, r1055ComeBack; the same two flows) |
| MembershipCard | plan, waiting request, renew or pause, front desk | still works: the membership card: plan, waiting request, renew or pause and front desk (test/shop/membership, r966MembershipRecheck; the same two flows) |
| WorkoutRoutines, workout.tsx | Up next, body-part card, routines, Hevy or Strong offer, open workout | still works: the Workout tab order: Up next, body-part card, routines, Hevy or Strong offer last, open workout (test/tracker/f438PlanB, f438RoutinesFirst, f438Neighbours, f438SwitcherBottom) |
| feedback.tsx, settings/index.tsx | composer, Send, "Your questions", the Help group | still works: Help and feedback: composer, Send, your questions and the Help group (test/lib/feedback, helpHistory, releaseA, iphoneSettings) |
| the saved copy | erase, backup | still works: erase and backup (test/onboarding/eraseCoverage, test/backup/backupCoverage) |
| trainerVideo.ts, read only | "Watch your trainer" on the exercise page | still works: the trainer's video (test/shop/gymWod) |
| the four test build lists | iPhone sign-in tests, privacy list | still works: test builds and the privacy list (test/onboarding/r1057SignIn; apps/dashboard/test/legal/dataFlows) |

## Who sees what

| State | Join video | Workout video | Help and feedback |
|---|---|---|---|
| The first page, a new person or one who signs in again | yes, the first place she sees it | not on this page | later |
| "Join <gym>" page after a QR scan, not verified yet | yes | not on this page | later |
| The same page, already verified | no | not on this page | later |
| No gym, no workout | yes | yes | both |
| No gym, workouts done | yes | no | both |
| In a gym, not verified, not on the list, desk could not find her, or no plan yet | yes, on that card | by the count | both |
| Request waits at the desk | no: nothing to do | by the count | both |
| Member with a plan, running or ended | no | by the count | both |
| Workout open | as above, not on the workout pages | no | both |
| New phone, old workouts come back | as above | no | both |
| Under 18 | the same | the same | both |
| Older app version | nothing | nothing | nothing |

## Other side

| Action | Other side | What they see | How fast |
|---|---|---|---|
| Websites deploys a new link | members | the row, or the new video behind it | the page she opens after the app has the new answer: it asks at a start, or 60 minutes after the previous good answer; the server keeps its answer 10 minutes |
| Websites empties a link | members | the row is gone | the same |
| Member taps | gym, panel, HQ | nothing; no record | - |
