# Design

## The idea in one line
The database makes one small finished summary for one account. The website server draws it. Nothing else leaves the database.

## Why this way
| Way | Good | Bad | |
|---|---|---|---|
| A. A database function with no input gives a finished summary; the server keeps it for 1 hour | always fresh; nothing to guess, because there is no input | one database step | **picked** |
| B. The server reads the rows with a master key | no database step | a key to all members' data in the public website server | no |
| C. A job writes the summary one time a day | cheap | one more job that can stop silently | no |
| D. Typed by hand | no server work | wrong after the next workout | no |

## Database step 0241 (additive, `supabase/migrations/0241_public_stats_page.sql`)
- One row in `public.app_config`, key `public_stats_page`, value `{"member": "<account id>"}`. The migration does NOT add the row and holds no account id (this repo is public). The live step adds it. No row = no page. This is also the off switch.
- `public.public_stats_page()`: no argument, `security definer`, `set search_path = public`, `volatile`, `grant execute` to anon and authenticated. It answers jsonb, or null (no row, no account, no workout).
- `public._public_stats_make(p_member uuid)`: does the count. Revoked from public, anon and authenticated.
- The finished answer is kept in the same row (`at`, `data`) for 6 hours, so a caller who asks a thousand times costs one count. A new count takes the row with `for update skip locked`; a second caller at that moment gets the kept answer. The account must still be in `auth.users` before the kept answer is given.
- The answer has exactly these keys: `v` 1, `kg` (whole number), `workouts`, `hours` (whole, rounded down), `weeks` (longest run, Monday to Sunday), `since` (`YYYY-MM`), `years` `[[year, workouts]]`, `best` `[[key, kg, reps]]`, `recent` `[[day, kind]]` (5 newest), `at` (`YYYY-MM-DD` of the count, India time).

**How kilos count** (the same as `barSetKg` with the counting of R-1330):
- warm-up sets are out; kg below 0 is 0; kg x reps x factor.
- The way of counting of a set: its own (`set[9]`), else the account's list (`'p'` item `count`), else for an own exercise its own (`x[8]`), else the library's default, else 1. Factors: one 1, both 2, side 2, both_side 4.
- Kind of log: the account's list, else the own exercise's (`x[7]`), else the library's, else weight and reps. time, distance and time_distance count 0. Body weight is never added.
- The library's defaults that are not "weight and reps, one" stand in the function as one fixed list. `apps/mobile/test/cloud/publicStatsCatalog.test.ts` compares this list with the real library, so a new exercise cannot make the page wrong in silence.

**Best lifts:** six fixed library exercises: leg_press, machine_lat_pulldown, straight_bar_cable_row, seated_machine_row, barbell_bench_press, incline_dumbbell_press. The heaviest set with 1 or more reps, no warm-up; with the same kg the one with more reps. One without a set is left out. No name that he typed can show.
**Recent kind:** only push, pull, legs, upper, lower, full. Another word = left out of the answer's word, shown as "Workout". The title that he typed never leaves the database.

## Website server (deploy/panel)
- `hosts.js`, only on mettleup.fit: a path that starts with `/@` or `/%40` gives `{kind: 'person'}`. `/aucksy` (big or small letters, with or without the last /) goes with 301 to `https://mettleup.fit/@aucksy`. Every other path stays as it is.
- New file `ownerStats.js`:
  - `/@aucksy` (big or small letters, with or without the last /): the page. `/@aucksy.json`: `{kg, workouts, hours, weeks, updated}` with `Access-Control-Allow-Origin: *`.
  - Anything else after `/@`: the page "not here", 404. It never asks the database, so a real member and a made-up name get the same answer in the same time.
  - GET and HEAD only, else 405.
  - The answer of the database is kept at the edge for 1 hour, and a good one is kept 7 days as a spare. Database silent or broken: the spare one. No spare: the page "did not open", 503, with "Try again".
  - A null answer: "not here", 404, and the spare is thrown away.
  - The answer is checked field by field before it is drawn (numbers are numbers, days are days, keys are from the fixed list). A wrong shape = as "broken".
- Headers as the gym pages: strict policy, no script at all, `nosniff`, `no-referrer-when-downgrade` is NOT used: `strict-origin-when-cross-origin`. Page `Cache-Control: public, max-age=300`.
- `worker.js`: one line, `if (where.kind === 'person') return handleOwnerStats(request, ctx, url, rpc);`

## The page (new, because no public person page exists)
Look of mettleup.fit: dark #09090B, ember #FF8A4C, Sora and Manrope from `/assets/fonts/fonts.css`. One column on a phone (360 wide), two on a computer. In this order:
1. MettleUp logo (link to mettleup.fit) and the small button "Get the app".
2. "@aucksy", "Aakash Pahuja", "Lifting since May 2022. Every workout is logged in MettleUp."
3. The big number, "kg lifted in total". Under it, only from 2,608,000 kg up: "That is more than NASA's Moon rocket weighs with all its fuel."
4. Three numbers: workouts, hours trained, weeks in a row (longest run).
5. "Workouts each year": bars with the number on each bar. The running year has the word "so far".
6. "Best lifts": name, kg x reps.
7. "Previous workouts": kind and date.
8. "Log your own workouts" and the button "Get the MettleUp app, free" to `https://app.mettleup.fit/get-app?utm_source=aucksy&utm_medium=profile`.
9. Small: "Body weight and warm-up sets are not in the kilos. Updated <date>." Privacy link.

Numbers stand as 2,691,645 (the same form as on the portfolio).

## Impact map
| Touched part | Also used by | Still-works scenario | Test that proves it |
|---|---|---|---|
| hosts.js `routeFor`, mettleup.fit | member website, legal pages, demo form, every other path to the panel | still works: the other addresses of mettleup.fit | hosts.test.mjs (all present cases) + live read |
| hosts.js | gyms., app., join. and the old address | still works: the other hosts | hosts.test.mjs |
| worker.js order of routes | join links /j/, check-in /c/, friend, receipts | still works: a gym link on mettleup.fit | hosts.test.mjs, linkPages.test.mjs |
| public.app_config | app_limits() (free plan limits), HQ | still works: the free plan limits | supabase/tests/0241 part "as before" |
| public.member_items | the app's cloud copy, restore | still works: the cloud copy | supabase/tests/0032 and 0241 (rows unchanged) |
| exercise library defaults | every new library exercise | the library and the page count the same | publicStatsCatalog.test.ts |
| account delete | member_account_delete | the account is deleted | supabase/tests/0241 |

## Who sees what
| Who | Sees | Can do | Why |
|---|---|---|---|
| Visitor with the address | his page | go to the app | the portfolio sends them |
| Visitor with another name | "not here" | go to the app | no member can be seen or guessed |
| Somebody who calls the database function | the same summary that the page shows | nothing more | no input, no other account |
| Member, owner, staff, trainer, HQ | nothing new | | out of scope |

## Other side
| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| He saves a workout | visitors | higher numbers | the page itself | at most 7 hours (6 in the database, 1 at the edge) |
| The row is taken away, or the account is deleted | visitors | "not here" | the page itself | at most 1 hour |

Source of truth: `public.member_items` of the one account. Android and iPhone: no difference, it is a web page.
