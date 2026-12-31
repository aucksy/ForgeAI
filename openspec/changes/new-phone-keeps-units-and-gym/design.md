# Design

Read at 66f92b20d. Paths are under apps/mobile/src/. The same code runs on Android and iPhone.

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| D1 setup writes the unit (completeOnboarding) | new member's setup, demo data, phone number sign-in | still works: new member's setup in kg and in lb; demo data stays in kg; phone number sign-in opens the app in her gym |
| D2 Units page writes the profile | coach texts, plate calculator, reports, watch, rest notification | still works: coach texts, plate calculator, reports, watch and rest notification show the picked unit after a tap |
| D3 unit at start | app start, first start after an update | still works: app start when the profile cannot be written; first start after an update changes nothing on the phone |
| D5 the function that fills the gym name | join of a gym, two gyms with one number, a member that the desk adds later | still works: join of a gym, two gyms with one number, a member that the desk adds later fill an empty name as before |
| D3 the copy sends | saved workouts of two phones, Start fresh on another phone | still works: saved workouts of two phones stay; Start fresh on another phone deletes nothing here |
| D4 bring-back keeps the unit | Google sign-in, Apple sign-in, WhatsApp sign-in, Bring back my workouts, restore after a restart | still works: Google sign-in, Apple sign-in, WhatsApp sign-in, Bring back my workouts and restore after a restart bring workouts, routines and body weight back, in the same kg numbers |
| D5 bring-back keeps the gym name | Welcome back, join of a gym, Verify later, Leave gym | still works: Welcome back names her saved gym; join of a gym fills an empty name; Verify later and Leave gym keep the gym name in Profile |
| D5 profile row | Edit profile, daily targets, bio and link | still works: Edit profile, daily targets, bio and link hold the saved profile |
| D1, D4 profile row | backup file, Drive backup | still works: backup file and Drive backup bring their own profile and unit back |
| D1 erase | erase, sign-out, a new account on the phone | still works: after erase or sign-out a new account on the phone starts in kg and with an empty gym name |

Panel, HQ, watch app and website: not touched. No server call has a new name or field.

## Who sees what

| State | Sees |
|---|---|
| New member, picks kg or lb in the setup | her pick; the copy knows it from the first day |
| Returning, used lb, copy says lb | lb from the first page after the sign-in; when the copy comes later, with the app open: lb from the next start |
| Returning, used lb, copy still says kg (old version on the old phone) | kg; one tap on Units brings lb back, and the copy then knows it |
| Returning, used kg | kg |
| Returning, joins another gym on the new phone | the new gym's name in Profile |
| Returning, joins the same gym | the gym's name |
| Returning, "Verify later" or no gym | the saved gym name, as before |
| Already in use, updates the app | no change on the phone; a lb user's copy is corrected one time without a word, and a newer name or target from her other phone stays |
| Two phones, lb on one and kg on the other | each phone keeps its own unit |
| Joined first, signed in second | the joined gym's name |
| Her number is at two gyms and she picks one | the picked gym's name |
| Joins later, or the desk adds her later | that gym's name, when she did not type one here |
| Types a number, or a workout runs, when the copy comes | the unit on the screen does not change |
| Offline at the sign-in | the copy comes later; the gym name then, the unit at the next start |
| Under 18 | the same |
| A different account signs in | the unit and the gym of that account |
| Demo data | kg, nothing is sent |

## Other side

| Act of the member | Panel shows | How fast |
|---|---|---|
| Joins gym B on a new phone | as before: the desk sees the join. Profile's gym name is not shown in the panel | as before |
| Changes the unit | nothing: the panel has its own unit | - |

## Source of truth

The unit: `useSettings.unitSystem` is what shows. `user_profile.unit_system` is its copy for the server. The gym name in Profile: `user_profile.gym_name`. The gym that she is in: `useGymShop.link`, which stays the truth for the Gym tab.

## Android and iPhone

No difference. Apple sign-in and Google sign-in meet in `accountStore.ts`.

## The marks on the phone
Small values in `meta`. All go with an erase, as every `meta` value does.

| Mark | Meaning | Set by | Cleared by |
|---|---|---|---|
| `unit_picked` = 'metric' or 'imperial' | she picked this unit in Settings on this phone; 'metric' refuses the saved pounds | a tap on Units (the setup asks each person, so an answer there is no reason to refuse the saved unit: lock L1); the safety rule of the copy, which forgets its records of a profile that this phone knew: 'metric' | a different account signs in |
| `unit_waiting` = 'imperial' | the saved copy says pounds; the setting takes it at the next start | the bring-back, with the app open | a start that finds the setting already 'imperial'; a tap on Units; a later kg from another phone; a different account signs in |
| `unit_sent` = '1' | the saved profile knows the real unit of this phone; a later 'metric' there is a real choice | D3 | a different account signs in; her account is deleted |
| `gym_name_from_copy` = a name | this gym name in Profile came from the saved copy, she did not type it here | the setup from a saved profile; the FIRST exchange of the profile (D5); D5 itself, with the name that it wrote | a different account signs in |
| `gym_link_of_other` = the member id in a gym link (never its secret key) | this link belongs to an earlier account | a different account signs in | a new link |
| `gym_link_at_sign_out` = that member id, or 'none' | the gym link that was here at the sign-out; a link made later belongs to the next account | a sign-out | the next sign-in |
| `profile_met` = '1' | the saved profile and the one on this phone met before; it stays when the copy forgets its records | the first exchange; each scan that finds a record of the profile | a different account signs in; her account is deleted |

## D1. The setup writes the real unit
`onboarding/form.ts`: `OnboardingInput` gets `units?: UnitSystem` and `gymNameFromCopy?: string`. `store/accountStore.ts` `onboardingFromProfile` sets `units: 'imperial'` only when the saved profile says 'imperial', and `gymNameFromCopy` to the saved gym name when there is one. `onboarding/store/onboardingStore.ts` `complete(input)`: when `input.units` is set, `useSettings.setUnitSystem(input.units)` runs before the status is 'ready'. `onboarding/db/dataActions.ts` `completeOnboarding` inserts `input.units ?? useSettings.getState().unitSystem` in the place of 'metric', and writes `gym_name_from_copy` in the same transaction. `loadDemoData` keeps 'metric'. A "Welcome back" mark that an older version wrote has no `units`: then the setting counts.

## D2. A tap on Units writes the profile
New `cloud/unitKeeper.ts`: `keepUnit(u)` = one `enqueueWrite` job: `UPDATE user_profile SET unit_system = ? WHERE unit_system <> ?`, `unit_picked` = u, `unit_waiting` = ''. With demo data or no profile it writes nothing. An error is logged, and the tap still counts on the phone. `app/settings/units.tsx` calls `setUnitSystem(u)` first and then `keepUnit(u)`. The unit step of the setup does not set `unit_picked`.

## D3. A member who uses pounds now: the saved profile is corrected one time
The profile is ONE item for the server (name, gym, targets, bio, unit). An old phone that writes only the unit would send its whole old profile as the newest one. So the phone takes the server's profile in first.

- `unitKeeper.ts` `unitCorrectionOwed()`: true when the settings are read, the setting is 'imperial' or `unit_waiting` is, the profile on the phone says 'metric', `unit_sent` is empty, an account is stored, and it is no demo.
- The wait for the settings has a limit: `settingsRead()` in `unitKeeper.ts`, 3 seconds, built as `ready()` in `tracker/phone/widgetToken.ts:37`. NOT `whenHydrated` of `plan/planSync.ts`: that one has no limit, and a copy that waits without end stops each later copy. Not read = not owed, and no mark changes. The check of the marks comes first, so a phone with nothing to do never waits.
- `cloud/copySync.ts` `copyOnce`, after its two "bring-back first" steps and before it sends: when `unitCorrectionOwed()`: `await scanCopy()` (what changed here is queued first, as the detail step does), then `bringBackCopy(Date.now, items, { profileOnly: true, sitting })`. `items` comes from ONE small read, `api.get('u', '', 1)`, and only an item of kind 'u' counts (with no saved profile the server answers with the next kind). When it does not work: one log line, the mark stays empty, the copy goes on as before, and the next copy tries again.
- `bringBackCopy` gets `profileOnly`: only the server's item of kind 'u' that has data goes into the merge. No other item is read into the plan, so NO workout can be changed or deleted because of another phone (the reason for `detailOnly`, R-1132). It sets no `COPY_DETAIL_KEY`, clears no `MERGE_PENDING_KEY` and calls no `dropOtherSetupWeight`.
- In the same `ownWrite` job, after `applyExclusive(plan)`, in each bring-back that is not `detailOnly` and with a profile on the phone: when the setting or `unit_waiting` is 'imperial' and `unit_sent` is empty: write 'imperial' in the profile row and `unit_sent` = '1'.
- One exception, read BEFORE the merge in the same job: this phone has a copy record of the profile ('u', 'me'), its profile says 'imperial', and the server's profile says 'metric'. Then the kg is a real choice on another phone: the row stays as the merge left it, and only `unit_sent` = '1' is written.
- Offline: nothing happens, the mark stays empty. No account: nothing at start; the bring-back of the first sign-in runs the same lines.
- One time for each install. After it, 'metric' in a profile is a real choice, and no start changes it again.

## D4. The saved copy says pounds
Pure rule in the new file `cloud/profileKeeps.ts`: `unitAfterBack({ saved, setting, picked })` = 'imperial' when saved is 'imperial', the setting is 'metric' and `unit_picked` is not 'metric'; else null. A saved 'metric' never changes a setting.

- On the welcome there is no profile on the phone yet, so the bring-back changes no unit: a body weight that she types in the setup stays in the unit that she sees. The setup from the saved profile sets the unit (D1), so lb shows from the first page. (Build, 26 Dec: this line said that the bring-back sets it. The setup already does, on each path.)
- Only at the FIRST exchange of the profile (D5 says what that is). Build, 26 Dec: without this limit a phone in kg, set up with an older version, would turn to lb when her other phone uses lb. The table says that each phone keeps its own unit.
- With the app open: `unit_waiting` = 'imperial', and no change on the screen. A number that she types now stays in the unit that she sees.
- `unitKeeper.ts` `takeWaitingUnit()` (not a React hook, so no "use" in its name): called in `onboarding/store/onboardingStore.ts` `start()`, just before `await get().boot()`, in its own try/catch. There the database is open and no page shows yet. An error is logged and the app opens.
- It reads the mark first; with no mark it ends. Then `settingsRead()` (3 seconds): not read = do nothing, the mark stays. The setting is already 'imperial' = clear the mark. Else, with no workout in progress: `setUnitSystem('imperial')`, and the mark STAYS until the next start sees 'imperial', so a setting that was not saved is written again.
- "A workout in progress" is `workoutInProgress()` of `onboarding/db/dataActions.ts`, which gets `export`. It reads the database, because the workout store is not read back at that moment. With a workout in progress: nothing, the mark stays for the next start.

## D5. Profile names the gym that she is in
One function decides, the one that fills an empty name today: `onboarding/gymNameFill.ts` `applyGymName`. Its new rule, in one database job: write the link's name when the Profile name is empty, or when it is the same as `gym_name_from_copy`. Both names go through `gymNameToFill` first (spaces, 60 characters). When it replaces a name that came from the copy, it sets `gym_name_from_copy` to the name that it wrote, so a second change of gym works too. An empty name is filled as today, with no mark. A name that she typed on this phone is another text, so it stays. With `gym_link_of_other` = the member id of the link: it writes nothing.

It runs: at the start and at each change of the link (as today, `app/_layout.tsx`), and new, at the end of the bring-back that is the FIRST exchange of the profile. So a join before the sign-in, a join after it, a later join, the pick between two gyms and a member that the desk adds later all end in the same place.

The FIRST exchange: before the merge this phone has a profile and NO copy record of it (no row 'u', 'me' in `cloud_copy_state`, `readState`), and the plan writes a profile. Never with `detailOnly` or `profileOnly`. A bring-back on the welcome leaves no such record, so the one after the setup is still the first. Only then `bringBackCopy` writes `gym_name_from_copy` = the gym name of the saved profile, BEFORE `applyExclusive(plan)`, in the same job.

Why only the first: later, a gym name from the server is a newer change from her other phone. This phone cannot tell which join is newer (a gym link holds no time), so it leaves that name alone, as today. Without this limit an old phone in gym A would put A over the newer gym B, and a name that she typed here would count as copied. When the app stops in the middle, the next start runs the function again. The copy sees the changed row and sends it.

After a restored backup file, or after the safety rule of the copy, there is no record of the profile, but `profile_met` is '1': the unit rule of D4 runs (the file's unit can be old), the gym name is NOT marked as copied, so a name that she typed stays (code review, 26 Dec).

Edge, on purpose: she typed her own name for the SAME gym on the old phone ("My gym"). On the new phone the gym's real name comes in its place. The copy does not know which gym her typed name meant. She can type it again, and then it stays.

## D6. Each account starts with its own unit and gym
`cloud/account.ts` `adoptSignIn`, branch 'clear' with a known earlier account (`last` is not empty and is another id): in one job, before the copy comes: the setting goes back to 'metric'; `unit_picked`, `unit_waiting`, `unit_sent` and `gym_name_from_copy` are cleared; `gym_link_of_other` = the member id that was noted at the sign-out (`gym_link_at_sign_out`; without a note, the link that is on the phone now): a gym that was joined after that sign-out belongs to the new account (code review, 26 Dec); and the profile row gets `unit_system` = 'metric' and `gym_name` = ''. The row must change too: an account with no saved profile gets the row of this phone at its first copy. A saved profile fills both again. Then the gym name runs one time (D5), so that gym's name goes in. The job is safe to run twice, so an app that stops in the middle does it again at the next sign-in.

The setting always goes back to 'metric' here, also with `unit_picked`, because the pick belongs to the earlier account. Then the copy of the new account decides (D4).

## The backup file
A backup file and a Drive backup carry the unit, and the restore sets it. This does not change. For a member who is signed in, the restore then asks for a full bring-back, so her saved copy comes after the file: a saved 'imperial' waits for the next start (D4). A saved 'metric' changes nothing.
