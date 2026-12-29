# Design: import-file-reader (R-1158)

**D1. The version.** 0.20.3, from `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`: the maker's own address (the maker no longer sends new versions to npm). `apps/dashboard/package.json` has the same line, and every build of the app installs the panel's packages too, so no new address and no new risk comes in. No workflow installs the app alone (`npm ci` with a workspace name: none found).

**D2. The lock file.** One entry `node_modules/xlsx` (the panel's entry with its check sum, moved up). The entries `apps/dashboard/node_modules/xlsx`, `adler-32`, `cfb`, `codepage`, `crc-32`, `ssf`, `wmf`, `word` and `frac` go out: only the old version used them.

**D3. The app's code stays.** `apps/mobile/src/tracker/services/hevyImport.ts` calls `XLSX.read` (base64) and `XLSX.utils.sheet_to_json`, both the same in 0.20.3. `undoMojibake` stays: it changes only text that is wrong, so it is right with a library that reads the text right by itself. A very old .xls (Excel 95) loses letters that are not English in both versions; nobody exports such a file today.

**D4. An import that fails** says the same words as before ("Could not read that file. Export your Hevy data and pick the .csv/.xlsx file.") and saves nothing. The member can choose the file again.

## Impact map

| Place | Connected journey | Still works check |
|---|---|---|
| Import workouts, a spreadsheet | Import of a .xlsx on Android and iPhone | Scenario "A member imports a spreadsheet": `importFileReader.test.ts` (.xlsx, .xls and UTF-16 text give the workouts of the .csv) and phone part `u952` |
| Import workouts, a .csv | still works: import of a .csv | `auditC4Import.test.ts`, and the phone parts that import a .csv (`u951`) |
| Import workouts, a wrong file | A wrong file says why and saves nothing | Scenario "still works: a file that cannot be read": `apps/mobile/test/tracker/importFileReader.test.ts` |
| The gym panel | still works: the gym panel's import and export | `sheets`, `importFixtures`, `importBranches` in `apps/dashboard/test/crm` |

Both versions were also compared by hand on six kinds of files on 25 December 2026: the same answers, and the new one also reads UTF-16 text.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member | the import page as before | import as before |
| Gym owner, staff, trainer, HQ | no change | as before |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A member imports a spreadsheet | nobody | the trainer sees shared workouts as before | as before | as before |
| A member's import fails | nobody | no change | not needed | not needed |
