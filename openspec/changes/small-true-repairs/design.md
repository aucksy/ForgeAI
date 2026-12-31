# Design

Read at 1124d4e97; c899072c9 changed only papers. Paths are under apps/mobile/. Foreign code read: expo 56.0.23, expo-linking 56.0.18, expo-router 56.2.21, react-native 0.85.3 (the versions of package.json).

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| D1 the link of a new Android screen (MainActivity, +native-intent) | Resume workout shortcut, Start shortcut, workout widget, gym join link, check-in poster, terms page, app start with no link, share a file to import, iPhone links | still works: Resume workout shortcut, Start shortcut and workout widget; still works: gym join link, check-in poster and terms page; still works: app start with no link and share a file to import; still works: iPhone links (launchLink.test.ts, termsFirst.test.ts, part `uk`, trial `ios-r942`) |
| D2 the mark of a lost sign-in (accountMeta, copySync, account) | Settings Backup and restore, sign out, Bring back my workouts, Not now for 3 days, one notice at a time, copy after a workout | still works: Settings Backup and restore, sign out and Bring back my workouts; still works: Not now for 3 days and one notice at a time; still works: copy after a workout (r942BackupStoppedCard.test.ts, cloudCopy.test.ts, part `u942`, trial `ios-r942`) |
| D3 the news on the update page (updatePrompt, updateStore) | update page of a copy from GitHub, "Later" and the update line | still works: update page of a copy from GitHub, "Later" and the update line |

Panel, HQ, watches and website: not touched. No server call has a new name or field.

## Who sees what

| State | Sees |
|---|---|
| Android, "Log body weight" on the app icon, an older link was opened before | Measures, on body weight |
| Sign-in lost, Workout page open | the card, in the same moment |
| Sign-in lost, another page open | the card when she comes to the Workout page, as before |
| Sign-in lost, "Backup and restore" open | "Sign in again", in the same moment |
| Sign-in works again | the card is gone, in the same moment |
| "Backup and restore" says "Sign in again", and "Bring back my workouts" works | how many workouts came back, and no "Sign in again" |
| "Not now" in the 3 days before | no card |
| No internet | no card: the app does not know that the sign-in is lost |
| During a workout | no change: no copy runs then |
| No account, sample data, under 18 | as before |
| Google Play gives 0.87.0, GitHub has 0.88.0 | "Version 0.87.0 is ready", with no news lines |
| Google Play gives the newest version | that version with its news lines |

## Other side

| Act | Who must know | How fast |
|---|---|---|
| She taps a shortcut | nobody | - |
| The app learns that the sign-in is lost | only the member, on her phone | under 1 second after the app learns it |

The app learns it at the app start, when it comes to the front, after a saved change, and when the internet comes back (`copySync.ts`). This does not change.

Source of truth: for D1 the phone's own launch data of the newest screen; for D2 the stored mark `cloud_copy_needs_sign_in`.

## D1. A new Android screen opens its own link

What happens, by reading:

1. A shortcut starts the app with NEW_TASK and CLEAR_TASK. The app's code runs already, so Android makes a new screen beside the old one.
2. expo `ReactActivityDelegateWrapper.onCreate` starts the new page first (lines 144 to 167), and tells the listeners after it (lines 169 to 171). expo-linking writes its record in that listener (`LinkingReactActivityLifecycleListener.onCreate`). So the new page can ask for the record before it is written.
3. React Native answers from the screen that it calls current (`IntentModule.getInitialURL`), and that moves only when the new screen resumes (`ReactHostImpl.onHostResume`). Until then the answer is the old link.
4. Record empty and answer old: the old page opens. The record is written a moment later and stays, so a later screen with no link can open it.

Proven by the log of run 50694545460: the new page ran 188 ms after the tap, before the old page was closed (in the two good rounds the old page was closed first); no line "launch link taken from this launch"; then "[link] workout/start: confirm". Likely, not proven: that the record was not written yet. The log does not hold that moment, but no other order gives these lines.

The first idea (the late older link clears the record) is not the cause of that run: the older link had also made its own new screen, more than one minute earlier, so it was no late link. The order is possible with two quick links, so D1 closes it too. expo-router also asks for the first link again each time its root is drawn (`useStore`), and the clear after the first question then empties the record for the second one.

The repair has no timer. A kept link with 10 seconds is not needed: each new screen writes its own record.

a. `android/app/src/main/java/com/forgeai/app/MainActivity.kt`: `import expo.modules.linking.ExpoLinkingModule`, and directly before `super.onCreate(null)`:

```kotlin
    // R-1342 (TF-213): Expo starts the page before expo-linking writes this launch's link. The link of THIS screen, or
    // none, stands in the record before the page can ask for it (src/lib/launchLink.ts).
    ExpoLinkingModule.initialURL = intent?.data
```

b. `src/app/+native-intent.tsx`: the record is cleared only on iPhone: `if (onIphone()) Linking.clearInitialURL();` inside the same `try`, with `import { onIphone } from '@/lib/onIphone';`. On Android nothing clears it: the next new screen writes over it.

c. `src/lib/launchLink.ts`, `launchLinkPath`: a new input `ownRecord: boolean`, and `export const FIRST_PAGE = '/';`. With no usable link in the record: `ownRecord` true gives `FIRST_PAGE`, `ownRecord` false gives `o.path` as today. `+native-intent.tsx` gives `ownRecord: !onIphone()`. On Android each new screen has written its record, so an empty one says "this start has no link", and React Native's answer can only be the link of an older screen. The router takes a path that begins with `/` as it is (`extractPathFromURL.js`, `fromDeepLink`). When the record cannot be read (an error), React Native's answer stands, as today.

d. The two file notes say the true order of step 2 and that the record on Android belongs to the newest screen. `linkForLog` does not change.

What was checked against it:

| Case | Result |
|---|---|
| Two quick links, the older one handled late | the record stays; the new screen opens its own link |
| Two quick taps on one shortcut | each screen writes the same link; both open it |
| Terms page open | that code runs only for a link to the running app; it does not read the record |
| Gym join link, check-in poster | the record holds this link; the same page as before |
| Start link with a one-time key | the router uses only its first question; the key is used one time |
| App start with no link | the record is empty: the first page opens, also when React Native still answers with an older link |
| A shared file | it has no link; the record is empty, as before |
| iPhone | no new screen, no change in the code path |

`ExpoLinkingModule` is reached as `SplashScreenManager` is today: Expo's build adds each module to the app. A later Expo version that renames the field stops the build, so it cannot break in silence.

e. `qa/uat-wp4b.sh`, `part_uk`, after the block of `uk5`: five quick rounds. Each round: note the time; the spent Start link (`start_uri`, flags 0x10008000); read the app's log since that time each second, up to 30 seconds, until its own line `[link] workout/start` is there (it never comes: `uat_fail UK "round <n>: the older link did not open"` and the round ends); note the time again; the weight link (`UK_URI`, the same flags); 4 seconds; then the app's log since the second time. `[link] workout/start` in that log = a wrong page: `uat_fail UK "round <n>: the older link's page opened"`. `Running "main"` counts the rounds that made a new screen; the total goes into the log as "UAT UK: <x> of 5 quick rounds made a new screen, <y> opened the older link".

The rounds are no proof alone: the fault is rare, and five good rounds can also be luck. The real proof is the test of the start code (the line stands before `super.onCreate(null)`) together with the tests of `+native-intent.tsx`. In the try-out the same rounds run one time on a build of the old code, and its count is written down beside the new one.

## D2. The card listens

`src/cloud/accountMeta.ts`, beside `NEEDS_SIGN_IN_KEY`:

```ts
/** F490: who hears that the sign-in was lost or works again (the Workout page's card, Settings). */
const signInHeard = new Set<() => void>();
export function onSignInMark(fn: () => void): () => void {
  signInHeard.add(fn);
  return () => {
    signInHeard.delete(fn);
  };
}
/** The one place that writes NEEDS_SIGN_IN_KEY. The listeners read the stored mark themselves. */
export async function markSignIn(lost: boolean): Promise<void> {
  await setMeta(NEEDS_SIGN_IN_KEY, lost ? '1' : '');
  for (const fn of [...signInHeard]) {
    try {
      fn();
    } catch (e) {
      console.warn('[account] a listener of the sign-in mark failed', e);
    }
  }
}
```

Each `setMeta(NEEDS_SIGN_IN_KEY, '1')` becomes `markSignIn(true)` and each `setMeta(NEEDS_SIGN_IN_KEY, '')` becomes `markSignIn(false)`, with the same `await` and the same condition: `copySync.ts` (6 places), `account.ts` (2 places), `src/app/qa-backup.tsx` (1 place, the ninth, moved behind the line that empties `BACKUP_STOPPED_HIDE_KEY`).

A tenth moment is new: `src/store/accountStore.ts`, `bringBack`, in `if (r.ok)`: `await markSignIn(false).catch((e: unknown) => console.warn('[account] the sign-in mark could not be cleared', e));`. The server gave her saved copy, so the sign-in works. Without it "3 workouts brought back" stands under "Sign in again" until the next copy.

`src/components/BackupStoppedCard.tsx`, inside the same `useFocusEffect`: one function `read()`, called at the visit and by `onSignInMark(read)`. `const asked = useRef(0)`: `read` takes `const mine = ++asked.current`, waits for `hiding.current`, reads `readBackupStopped()`, and sets `due` only when `live && mine === asked.current`. `const hiding = useRef<Promise<void>>(Promise.resolve())`: "Not now" first does `asked.current++` (a read that began before the tap then sets nothing), and then stores its `hideBackupStopped()` promise (with its catch) there, so a mark in that moment cannot bring the card back. The clean-up ends the listening. The page is open but not in front of her (another tab): no listening; the next visit reads, as before.

`src/components/settings/AccountCard.tsx`, directly after its `useFocusEffect` and above the two early returns (lines 66 and 67; a hook under them would run only sometimes): `useEffect(() => onSignInMark(() => { if (!useAccount.getState().busy) void useAccount.getState().refreshStatus(); }), []);`. During a sign-in from this card nothing moves early: the end of the sign-in reads the state, as before.

Test build only: `mettleup://qa-backup?lost=1&after=<seconds>` goes back to the page at once and writes the mark that many seconds later, with a plain `setTimeout`. With `after`, `lost=0` keeps the stand-in account (only the mark goes), so "Backup and restore" can be read before and after. With no `after` it works as before: `lost=0` clears the account too.

## D3. The update page tells only the news of its own version (R-1347, audit D-76)

The news file on GitHub is about the newest version. Google Play can still give an older one, for example while it reviews. Before, a member with a copy from Google Play read news of a version that she could not get.

- `versionOfPlayBuild(code)` makes "0.87.0" from the build number 87000, by the formula of `android/app/build.gradle`. A number under 1000 is no release: the answer is null.
- `newsFor`: with a known version the lines show only when the file is about that very version. Without one the old rule stays: any version newer than this app.
- `updateStore.ts` gives Play's version to `newsFor` and to `findReleaseNews`, which then asks again after 30 minutes when the saved news are about another version, as it does for GitHub.
- An iPhone never shows this page. No words change.
