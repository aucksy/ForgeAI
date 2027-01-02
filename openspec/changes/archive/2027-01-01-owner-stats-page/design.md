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
- **Table `public.public_stats_pages`**: `only_one boolean primary key default true check (only_one)`, `member_id uuid not null references auth.users(id) on delete cascade`, `made_at timestamptz`, `data jsonb`. Row level security on, no policy, all rights revoked from anon and authenticated. So: one page at most, and a deleted login takes the row with it. `keep_rules` gets the row `('public_stats_pages', 'account', null, null, null, null)`; the builder copies the kind and the columns from the rows of 0136 that go with an account.
- The migration does NOT add a page row and holds no account id (this repo is public). The live step adds it. No row = no page. This is also the off switch.
- **`public.public_stats_page()`**: no argument, `security definer`, `set search_path = public`, `volatile`, execute for anon and authenticated. It always answers one of three:
  - `{"state":"off"}`: no row, or the account has no workout. It then also empties `data` and `made_at`.
  - `{"state":"busy"}`: another caller counts now and no kept answer is there.
  - `{"state":"ok", ...}`: the numbers.
- It first asks if the account has one workout that is not deleted (a delete that keeps the login, and "Start fresh", both take the workouts away). Only then it gives the kept answer, when that is younger than 6 hours. An older one is made new under `for update skip locked`; who does not get the lock gets the kept answer, or `busy`.
- **`public._public_stats_make(p_member uuid)`** does the count. Revoked from public, anon and authenticated.
- **`public._public_stats_json(p_text text)`**: text to jsonb, null when it is broken. Revoked in the same way.
- **`supabase/tests/security.sql`**: `'public_stats_page'` goes into `anon_ok` with the comment `-- 0241 (R-1435): the owner's public stats page (no input, one fixed account, finished numbers only).`
- **The fields of `ok`**, exactly: `state`, `v` 1, `kg` (whole number), `workouts`, `hours` (whole, rounded down), `weeks` (longest run, Monday to Sunday), `since` (`YYYY-MM` of the first workout), `years` `[[year, workouts]]`, `best` `[[key, kg, reps]]`, `recent` `[[day, kind]]` (5 newest), `updated` (`YYYY-MM-DD`, India, the day of the count). The 6-hour clock is the column `made_at` and is never in the answer.

**How kilos count** (the same as `barSetKg` with the counting of R-1330):
- warm-up sets are out; kg below 0 is 0; kg x reps x factor; the sum is rounded at the end.
- The way of counting of a set: its own (`set[9]`), else the account's list (`'p'` item `count`), else for an own exercise its own (`x[8]`), else the library's default, else one. Factors: one 1, both 2, side 2, both_side 4.
- Kind of log: the account's list, else the own exercise's (`x[7]`), else the library's, else weight_reps. time, distance and time_distance count 0. Body weight is never added.
- An unknown word for the counting or the kind falls to the next rule. A number that is not a number is 0. A broken or deleted workout is skipped. One bad record never stops the page (the app's pack.ts does the same).
- The library's defaults that are not "weight_reps, one" stand in the function as one fixed list. `publicStatsCatalog.test.ts` compares it with the real library. Its failure says: "The library changed. Write a new migration with create or replace of _public_stats_make and the new list (pattern 0241), and ask the owner for one live step. Until then only the public stats page can be wrong."

**Best lifts:** six fixed library exercises, none with dumbbells (so "both or one" is no question): leg_press "Leg press", machine_lat_pulldown "Lat pulldown", straight_bar_cable_row "Cable row", sumo_deadlift "Sumo deadlift", standing_calf_raise "Calf raise", barbell_bench_press "Bench press". Only sets that count as "one". The heaviest with 1 or more reps, no warm-up; with the same kg the one with more reps. Order: kg, high to low. One without a set is left out.
**Kinds:** push "Push", pull "Pull", legs "Legs", upper "Upper body", lower "Lower body", full "Full body"; anything else goes out as `other`, shown as "Workout". A title or an exercise name that he typed never leaves the database.

## Website server (deploy/panel)
- `hosts.js`, only on mettleup.fit: a path that starts with `/@` or `/%40` gives `{kind: 'person'}`. `/aucksy` (big or small letters, with or without the last /) goes with 301 to `https://mettleup.fit/@aucksy` and keeps the query. Every other path stays as it is.
- New file `ownerStats.js`:
  - `/@aucksy` (big or small letters, with or without the last /): the page. `/@aucksy.json`: the numbers. `/%40aucksy` and `/%40aucksy.json`: 301 to the form with `@`, the query stays.
  - Anything else: the page "not here", 404. It never asks the database, so a real member and a made-up name get the same answer. The path is compared as it came; nothing is decoded, so a broken code such as `/@%E0%A4%A` is a plain 404.
  - GET and HEAD only, else 405.
  - It asks the database with its own limit of 3 seconds (`AbortSignal.timeout(3000)`), not with the 14 seconds of `rpc`.
  - Kept at the edge (`caches.default`, as `preview` in worker.js): `ok` 1 hour, and as a spare 7 days; `off` 60 seconds, and the spare goes; silent, broken, `busy` or a wrong shape: remembered 60 seconds, so the next visitors do not wait.
  - Silent, broken, `busy` or a wrong shape: the spare with its own date; no spare: "did not open", 503, `Retry-After: 60`.
  - Every field is checked before it is drawn (numbers, days, keys from the fixed lists).

| Case | Page | `/@aucksy.json` |
|---|---|---|
| ok, or the spare | 200, `public, max-age=300` | 200 `{"kg","workouts","hours","weeks","updated"}`, `public, max-age=300` |
| off | 404, `public, max-age=60`, noindex | 404 `{"error":"NOT_HERE"}`, `max-age=60` |
| silent and no spare | 503, `no-store`, noindex | 503 `{"error":"TRY_AGAIN"}`, `no-store` |
| other name | 404, `public, max-age=60`, noindex | the same 404 page |

The three answers of `.json` have `Access-Control-Allow-Origin: *`. Headers of the pages: the policy of gymPageServe.js with `script-src 'none'`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- `worker.js`: one line after the redirect line, `if (where.kind === 'person') return handleOwnerStats(request, ctx, url);`

## The page (new, because no public person page exists)
Look of mettleup.fit: dark #09090B, ember #FF8A4C, Sora and Manrope from `/assets/fonts/fonts.css`. One column on a phone (360 wide), two on a computer. No script. Google may list it. The words, in this order:
1. MettleUp logo (link to https://mettleup.fit/) and the small button "Get the app".
2. "@aucksy", "Aakash Pahuja", "Lifting since {May 2022}. He logs every workout in MettleUp, a free workout app." ({May 2022} from `since`)
3. {kg}, "kg lifted in total". Under it, only from 2,608,000 kg up: "That is more than NASA's SLS Moon rocket weighs with all its fuel." Then, small: "This total does not count body weight or warm-up sets."
4. {workouts} "workouts", {hours} "hours of training", {weeks} "weeks in a row, his best streak".
5. "Workouts each year": one bar a year, the number on it. The bar whose year is the India year at the moment of drawing says "{2027} so far"; a year without a workout has no bar.
6. "Best lifts": name, "{kg} kg x {reps} reps" ("1 rep" for one).
7. "Previous workouts": "{Push}", "{31 Dec 2026}".
8. "Log your own workouts". "MettleUp is a free workout log for your phone. On every set you see what you lifted before, so you know what to beat." Button "Get the app, free" to `https://app.mettleup.fit/get-app?utm_source=aucksy&utm_medium=profile`.
9. Small: "Updated {1 Jan 2027}." and the link "Privacy" to /privacy.

Title "Aakash Pahuja's training numbers | MettleUp". Description and link preview: "{kg} kg lifted in {workouts} workouts. All logged in MettleUp." Picture of the preview: https://mettleup.fit/brand/og-1200x630.png. Canonical: https://mettleup.fit/@aucksy.
"Not here": title "Page not found", "We can't find this page", "The link may have a mistake in it. You can still see what the MettleUp app does.", button "See the MettleUp app" to https://mettleup.fit/.
"Did not open": title "This page did not open", "This page did not open", "There is a problem on our side. Please wait a minute, then try again.", button "Try again" to the same address.

Numbers stand as 2,691,645 (the same form as on the portfolio).

## Impact map
| Touched part | Also used by | Still-works scenario | Test that proves it |
|---|---|---|---|
| hosts.js `routeFor`, mettleup.fit | member website, legal pages, demo form, every other path to the panel | still works: the member website; still works: the legal pages; still works: the demo form; still works: every other path to the panel | hosts.test.mjs: '/' stays 'members', /privacy /terms /refund /about and POST /api/lead stay 'app', /start /demo /j/CODE move to app.mettleup.fit + live read |
| hosts.js | gyms., app., join. and the old address | still works: gyms., app., join. and the old address | hosts.test.mjs: '/@aucksy' and '/aucksy' on each of these hosts give what they give today |
| worker.js order of routes | gym links that start on mettleup.fit | still works: a gym link on mettleup.fit | hosts.test.mjs, linkPages.test.mjs |
| the list anon_ok | the safety check of the whole database | still works: the database safety check | supabase/tests/security.sql |
| a new table | nightly backup, clean-up job (keep_rules) | still works: the nightly backup and the clean-up | supabase/tests/0136 and 0179 |
| public.member_items | the cloud copy of the app | still works: the cloud copy | supabase/tests/0032 and 0241 (rows unchanged) |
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
| The row is taken away, or the account is deleted | visitors | "not here" | the page itself | at most 1 hour; only while the database is silent the spare can stay up to 7 days |
| The page stops to work | the builder of MettleUp | the outage note on GitHub names it | scripts/watch/outage.mjs | at its next run (GitHub runs it a few times a day) |

Source of truth: `public.member_items` of the one account. Android and iPhone: no difference, it is a web page.
