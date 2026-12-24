# Design: share-always-names-gym

All paths are under apps/mobile/.

## D1. The sheet
`src/tracker/components/ShareSheet.tsx`: remove the "Your gym" block (caption and the SegmentedControl "Your gym on the picture"), `showGym`, `setShowGym` and the import of `SHARE_GYM_OPTIONS`. `shownGym` is null only when there is no gym; the rule for a logo that does not load stays. Correct the head comment: two choices, not three.
In `useShareGym`: `const name = linkName ? cleanGymName(look?.gymName ?? linkName) : null;`. Today the name comes from the look first, and the look of a gym that removed the member stays until the next app start (`theme/gymTheme.ts`), so the picture still named the old gym.
`src/tracker/components/BeforeAfterShare.tsx`: its head comment no longer says "Your gym: Show / Hide".

`src/tracker/share/gymBrand.ts`: remove `SHARE_GYM_OPTIONS`; the head comment no longer names "Hide". `shareSheetNote` stays as it is: `gymShown: false` now means "no gym".

## D2. The old answer
`src/tracker/store/trackerPrefsStore.ts`: remove `shareGym`, `setShareGym`, its first value and its line in the merge, and its head comment line. The merge copies the whole saved blob, so the old answer would be saved again for ever; its first line becomes `const { shareGym: _gone, ...p } = (persisted ?? {}) as Partial<TrackerPrefsState> & { shareGym?: unknown };`. The store version stays 2 (a test pins it).
`src/backup/backupFormat.ts`: remove 'shareGym' from the list with its comment. The reader of a backup drops a field that this list does not name (test "only fields this version saves itself are read"), so an old backup with "Hide" restores with no error and the gym shows.

## D3. Every state

| State | Picture | Note under the button |
|---|---|---|
| In a gym, logo known | logo and name | "The picture shows your gym. It never shows your name or body weight." |
| In a gym, no logo or a logo that does not load | name only | the same |
| Chose "Hide" before this version | logo and name | the same |
| Restores an old backup with "Hide" | logo and name | the same |
| No gym, left the gym, or removed by the gym | no gym, MettleUp's name on top | "The picture never shows your name, your gym or your body weight." |
| Offline | the name, and the logo when the phone still holds it | the same |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| ShareSheet.tsx | workout picture, before and after, month picture, year in review | still works: Size and Background are remembered | test/tracker/f146Share.test.ts (workout picture, month picture, year in review), qa/uat-rel-f146-share-gym.yaml (before and after), qa/phase3-d.yaml |
| trackerPrefsStore.ts | the other workout settings on the phone | still works: the other workout settings stay | test/tracker/r61WorkoutScreen.test.ts, new case in test/tracker/f146Share.test.ts (the other workout settings on the phone) |
| backupFormat.ts | backup and restore of settings | still works: an old backup restores | test/backup/backupFormat.test.ts, test/backup/backupCoverage.test.ts (backup and restore of settings) |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member in a gym | logo and name on the picture, two choices | share |
| Member with no gym | MettleUp's name on the picture, two choices | share |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Member shares a picture | nobody | none | as now | as now |
| Gym removes a member | the member | the share sheet names no gym | when the app knows that the link ended | the same moment |
