# Design: Gym feed (F153, F241, F670, F671)

Changed on 31 Dec 2026 by the box at the top of proposal.md: the ranking stays and lives inside Feed, one switch serves both.
Part 0 = own places in the present ranking (server only, can go live alone). Part 0B = the tabs stay in place (app only, can land alone, D2.7). Part 1 = server, panel, HQ. Part 2 = member app. Part 3 = the old parts end. Parts 1 to 3 = one release.
"Switch" = the one switch "Share my workouts with gym mates". "Ranking pack" = `hasFeature(link, 'challenge')`, the rule of today (`leaderboardSync.ts`).
Paths starting with `src/` are under apps/mobile. "IST day" = the date in Asia/Kolkata. "Reader" = the member who asks.

## Who sees what
One switch serves both. "Ranking" = one row on top of Feed and the page behind it, only where the gym's pack has a ranking. The gym's challenge is a card under "My gym" for each member of this table who has a gym, as far as they have it today.
| Person | Feed | Ranking | What they can do |
|---|---|---|---|
| Member of no gym | No tab. The Gym tab asks to join a gym, as now | - | Join a gym |
| Joined, membership not verified | Closed page: "Verify your gym membership to see your gym mates" | No row in Feed. An old link opens the page: the same closed card and the own numbers | Verify with WhatsApp |
| Verified, not on the gym's list | Closed page: "Your gym's list does not have your number" | The same | Verify another number, or ask the front desk |
| On the list, plan running or paused, switch off | The switch with one short summary and the count. No names, no posts | No row in Feed. An old link opens the page: the same switch and the own numbers. No place, no other person | Turn the switch on |
| The same, switch on | Posts of gym mates in all branches, newest first | The row "Ranking: you are 1st of 5"; the page with both lists (Workouts, Kg lifted), 10 people each, and the own place | Like, open a profile, report, block, hide own workouts, turn off |
| Plan ended up to 15 days ago | The same as with a running plan | The same | The same |
| Plan ended more than 15 days ago | Closed page with "Renew my plan". Their posts are hidden from others | No row in Feed. Others do not see their row | Renew |
| Member stopped by the gym | A closed page that says so and where to write | No row in Feed. Others do not see their row | Ask the front desk, write to MettleUp |
| Member whom the owner hid from the leaderboard | As any member | Their row is not in the lists of others. They see their own place | - |
| Under 18 in the app | No tab, and nothing is ever sent for it | Nothing of it | - |
| Under 18 by the birthday on the gym's list | Closed page: "Feed is for members aged 18 or older" | No row in Feed. Others do not see their row | Ask the front desk when the birthday is wrong |
| Member with an app from before this version | No Feed | The old tab "Ranking" with the old list as today, for 60 days after the release. A person who shares stands there as "A member" with the numbers that gym mates see (D1.11) | Update |
| Gym owner (panel) | Count, posts with full names, reports, removed posts, stopped members | "Leaderboard, last 30 days" with all members and full names, as today | Remove, put back, stop or allow a member, sharing on or off; hide from the leaderboard |
| Desk (panel) | The same page for the own gym; all branches only for a person who sees the members of all branches today | As today | Remove a post. Not: stop a member, sharing on or off |
| Trainer (panel) | No page | As today | - |
| HQ | Reports of all gyms, with the post that was reported; how many people blocked a person | - | Remove, keep, stop a member |
| Stranger with a gym code or an old key | Nothing: not a count, not a name | Nothing | - |

## Other side
| Who acts | Who must know | What they see | How they are told | How fast |
|---|---|---|---|---|
| A member finishes a workout | Gym mates who share | A new post, and one workout more beside the name in Ranking, both at the same moment | No pop-up. It is there at their next opening or pull | At 10:00, 15:00 or 22:00: the first of the three that is at least 1 hour after the save |
| The same | The member | The own post and the own number | On the page | At once |
| The same | The gym's staff (panel) | The day totals, as today | On the page | At once, as today |
| A member likes a post | The one who posted | The number and the name under the post | One bundled pop-up a day at most, no other mark | 19:00 |
| A member turns the switch off, leaves the gym or deletes the account | Gym mates | The posts, likes, photo and the row in Ranking are gone | Not told | Server: under 5 seconds. Open screens: next refresh, at most 5 minutes |
| A member hides one workout | Gym mates | That post is gone, and the workout does not count in Ranking for them | Not told | The same |
| A member blocks a person | Nobody | Neither sees the other, in Feed and in Ranking | Never told | Under 5 seconds |
| A member reports | The gym's owner and desk, and HQ | A report with the post and the reason, never the reporter's name (HQ sees it) | Bell in the panel, "Needs you" in HQ | Under 60 seconds |
| The gym or HQ removes a post | The one who posted | "Your gym removed this workout from the feed." | A line in Feed | Next opening |
| The gym stops a member | That member | The closed page | A line in Feed, no pop-up | Next opening |
| The owner hides a member from the leaderboard | Gym mates | The row is gone | Not told, as today | Next opening |
| The desk takes a person off the gym's list | That person and gym mates | Closed page; posts and row gone | Not told by the app | Under 60 seconds |
| The owner turns sharing off for the gym | All members | The Feed tab goes, with the ranking in it. The challenge stays under "My gym". Posts are kept 30 days, then deleted | Not told: the owner tells them if he wants | Next opening |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| Tabs of the Gym tab and their order | Links from pop-ups, What's new, renew, verify and invite pages (9 places) | still works: links into the Gym tab (pop-ups, What's new, renew, verify and invite pages) | gymSections, r505AskPlan, verifiedNote, inviteLanding tests |
| The row of tabs that stays in place | The exercise page and the two lists use the same row of tabs | still works: the other rows of tabs (exercise page, Workouts and Kg lifted) | gymTabsStay test; r985TitlesKeepWholeWords; exercise page flow |
| Place of the challenge card | The challenge and the two lists stand in one card today; the workout summary reads the same answer for the challenge | still works: the monthly challenge | leaderboard, boardWords tests; uat-1a-more flow |
| Sending of the day totals | Challenge progress, prize days, the panel's list, old apps | still works: day totals (challenge, prize days, panel, old apps) | leaderboardPush and leaderboardSync tests unchanged but the name; 0037, 0047, 0223 database tests |
| Visits challenge | Its own count by check-ins | still works: a challenge that counts visits | 0091, 0223 database tests |
| Order of the old lists and the numbers of a person who shares in them (`_board_top`, its own place, `_mate_top`) | Old apps pair names and profiles by row; the panel's list and "Copy this list" | still works: the old list in old apps (names, profiles, own place) | 0037, 0040, 0225 database tests; new order test |
| "Hide from the leaderboard" in the panel | The old list | still works: a member whom the owner hid; still works: the old list in old apps | 0037 database test; block "ranking" |
| "What my gym can see" row | Trainer and machine switches, "Ask my trainer" | still works: the page "What my gym can see" (trainer and machine switches, "Ask my trainer") | r551-gym-sees and r910-sees-switches flows |
| Rules for sharing with gym mates | The trainer's summary is built on the same rules | still works: the trainer's summary | mateShare, slowGymStop tests |
| Join screens and their share lines | Joining by link, code, poster, found gym; terms page | still works: joining a gym (link, code, poster, found gym, terms page) | joinSharing, joinQuiet, r1059, termsReask tests; join flows |
| Workout save | Phone, watch and notification finish | still works: saving a workout (phone, watch and notification finish) | save tests; the full workout flow |
| Edit and delete of a workout | Profile menu, history | still works: edit and delete without a feed (Profile menu, history) | feed menu tests |
| Leaving a gym, re-install, two installs that become one | Orders, visits, alerts | still works: leaving and coming back (orders, visits, alerts) | 0151, 0189 database tests; ug1LeaveWithOrders |
| Under-18 deletion, account deletion | Backup, gym records | still works: under-18 and account deletion (backup, gym records) | 0101 database test; under18 tests |
| Deleting old data each night | Each table needs its rule | still works: the nightly clean-up | keep_rules test |
| Test gyms and their size | Counts the shared workouts | still works: size of a try-out gym | 0202 database test |
| Pop-ups to members | Plan, orders, messages | still works: other pop-ups (plan, orders, messages) | 0205 database test; push tests |
| Panel bell and alerts | Join requests, orders, payments | still works: the panel's bell (join requests, orders, payments) | alert inbox tests |
| HQ "Needs you" | Leads, feedback, storage | still works: HQ's list (leads, feedback, storage) | hq tests |
| Challenges page of the panel | Winners, free days, leaderboard, demo gym | still works: the Challenges page (winners, free days, leaderboard, demo gym) | challenges, sheets and challenges-ready-uat unchanged; challengesHinglish and readyChallenges with the three new texts (D3.4) |
| Price page | Website, panel price page | still works: the price page (website, panel price page) | pricesOneSource and plans tests, unchanged |
| Privacy notice, terms, data agreement | Terms version, "terms changed" page, store data forms | still works: the terms page asks once (terms version, store data forms) | legalPages, privacyDeleteWords, termsSheetOnce tests |
| Profile photo | Own Profile, backup of the photo | still works: my own profile photo | profile tests; backup flow |
| Dots for new things | What's new | still works: What's new and its dots | whatsNew tests |
| iPhone and Android | Same code, no native part | still works: both phones (same code, no native part) | both phone runs |
| Watches | No Gym tab | none: the watch only saves a workout, and the phone makes the post | the watch-finish scenario |

## Source of truth and refresh
| Data | Truth | Copy | Refresh |
|---|---|---|---|
| Posts, likes, people, blocks | the seven tables of D1.1 | the newest first answer: 40 posts, replaced whole | Feed opens and the answer is over 5 minutes old; pull down; "Try again". No polling, nothing in the background |
| Is this member in? | the gym's list and plans (`crm_records`), kept on `gym_feed_people` by triggers | the state of the newest answer | each call to the server |
| Name | the gym's list | the newest answer | each answer |
| Photo | `gym_feed_people.photo` | a file in the cache folder, named by person and version | sent only when the phone does not hold this version |
| Own workout | the member's own app (SQLite) | the post | the outbox, D2.3 |
| Ranking, numbers of others | the server counts: shown posts of the past 30 days, plus `base` of the person for workouts that have no post (D1.11) | the newest answer, with its time | the row: with each answer of Feed; the page: it opens and the answer is over 5 minutes old or the own numbers changed; pull down; "Try again" |
| Ranking, own numbers | the member's own app (SQLite), `boardDays` of the past 30 days | none | worked out at each opening |
| Challenge card | `gym_challenges` | the kept answer of `readBoard`, as today | as today: "My gym" opens, pull down |
| Panel page | the server | none | the page opens, after each action, its "Refresh" button |

## The decisions on the ten open points
1. **Desk removal, plan, pause, renewal, two branches: a row that triggers keep true.** `gym_feed_people` holds `on_list`,
   `starts_on`, `ends_on`, `stopped`. Three small triggers on `crm_records` and one on `gym_members` call `_feed_refresh`
   (D1.3). Reason: taking a person off the list does not set `left_at` (only `member_leave`, 0146, and the join-up, 0189, do),
   and asking the list for each author at each read costs two look-ups per author. The trigger works inside the desk's own
   save, so the 60 seconds are only the desk's own sending time. **Cost on an import of 2,000 people:** the insert trigger
   fires for plans only, not for people; for a person who does not share it is one index look-up that finds nothing. So 2,000
   look-ups, all in memory. This is reasoning, not a measurement: task 1.12 measures it in the database test and has a limit.
2. **End day and pause.** `ends_on` = the latest `endsOn` of the person's plans that are not cancelled and not deleted
   (index `crm_records_member_plans`, 0207). A pause moves `endsOn` itself: the panel's "Freeze / extra days" writes the new
   end day into the plan (`logic/receiptDoc.ts:346`, `logic/planRequests.ts:400` "Paused. Plan now ends ..."). So the feed never
   asks whether a plan is paused, and it does not call `_plan_pause`. **0199 live or not live: no difference.** A pass member
   (`_pass_company`, 0055) gets `ends_on = 'infinity'`.
   One accepted edge: a person whose old plan ended long ago and whose new plan starts in some days is let in at once.
3. **Hidden, put back and late posts: no "newer than my last id".** The phone sends the ids and versions that it holds, the
   server works out the newest 40 posts that this reader may see now, and answers with that whole list of ids and with the
   text of only those posts that the phone does not hold. What is not in the list is gone. Put back, shown again after a
   renewal, unblocked and "not shown yet" all come right by themselves, at their old place. The first answer replaces the whole kept list.
   Cost, by reasoning: about 1 KB up and 2 KB down.
4. **"What my gym can see"** gets its own condition: the member has a gym (`link` in gymStore). The trainer and machine
   switches keep their own conditions. D3.2.
5. **The challenge** gets no new function. Only the place of its card changes (D3.1). Day totals, `member_board_push` and `member_board` stay as they are.
6. **Word filter: on the server only**, whole words only. D1.5.
7. **Deletes.** D1.6.
8. **Like pop-up: no new cron.** `member_push_notes` can hold a note with a time in the future (0205 does it), and the HQ worker
   looks each minute. The first like of a day writes one note for 19:00. D1.7. There is NO limit of pop-ups for one day in the
   code today; "gives way when the day's limit is reached" in the gym-tab spec becomes "comes at 19:00 and moves no other pop-up".
9. **mateShare.ts stays**: `createMateSharer` is the base of `trainerSync.ts`. D3.3.
10. **Verified** = `gym_members.phone_checked_at` is set (WhatsApp proof), or the desk approved this phone's number
    (`gym_phone_links`, status 'approved', `decided_by` set, same number). The feed does not use `roster_id` alone for this.

# Part 1: server, panel page, HQ

## D1.1 Tables
File `supabase/migrations/<next>_gym_feed.sql`. `<next>` = the highest number on origin/main on the day of the build, plus one.
Additive, can be run twice, `set lock_timeout = '3s'`, `begin; lock table public.crm_records in share row exclusive mode;` first (the way
of 0196).
**Stop-check, the first block of the file.** It raises `NEEDS_<number>` and changes nothing when one of these is missing: 0189 (`to_regprocedure('public._alert_joined_phone(uuid)')`; `_member_join_into` alone is no sign, 0151 has it too), 0191 (`to_regprocedure('public._fault(text,text)')`), 0202 (`to_regprocedure('public._try_out_used(uuid,text)')`), 0205 (the text of `hq_push_direct_next(int)` has `created_at <= now()`), 0207 (`to_regclass('public.crm_records_member_plans')`), 0223 (`_challenge_value(gym_challenges, uuid)` exists), part 0 (`to_regprocedure('public._board_order(uuid,text,boolean,uuid)')`, D1.12). These files go live before this one.
**Changed old functions: five.** `gym_member_under18_delete`, `member_account_delete`, `_try_out_used` (0202), `_alert_visible`, and `_board_order` of part 0 (D1.11). `_sees_gym_mates` and `_board_for` (0225) stay. And two kind checks: `gym_alerts`, `member_push_notes`. `_alert_needs` stays: a kind it does not name is 'action' already.
Each is rebuilt from the text in the database with `replace`, and the file stops when the old piece is not there exactly once (the way of 0223, lines 171 to 176).
**Ids that leave the server are random**, never a running number: `_feed_id() returns bigint` = `floor(random() * 9007199254740990)::bigint + 1` (a JavaScript number holds it). A clash hits the unique key and the insert runs once more.
Each table: row level security on, no policy, `revoke all ... from public, anon, authenticated`. Only the functions of
D1.4 reach them.

**gym_feed_gyms**: a row only for a gym whose feed is off.
`gym_id uuid pk -> gyms on delete cascade` | `off_at timestamptz not null default now()` | `off_by text` up to 40.

**gym_feed_people**: one row for each member who shares. No row = the feed is off.
| Column | Rule |
|---|---|
| `member_id uuid` | pk, -> gym_members on delete cascade |
| `person_id bigint default _feed_id()` | unique, random; the only person id that leaves the server |
| `gym_id uuid` | not null, -> gyms on delete cascade |
| `roster_id text` | not null, 1 to 64 |
| `name text` | not null, up to 40, `_board_name(fullName, true)`: "Asha R."; "A member" when `_feed_word_ok` refuses it |
| `phone text` | the number on the gym's list, `_norm_phone`; never in an answer |
| `minor boolean` | not null default false: `dateOfBirth` on the list is under 18 years ago |
| `on_list boolean`, `off_list_at timestamptz` | kept by `_feed_refresh` |
| `starts_on date`, `ends_on date` | first start and latest end of the plans; null = no plan |
| `stopped boolean` | not null default false, true when a stop of any branch names this person (list entry or number) |
| `hidden_at timestamptz` | two reports about the person |
| `on_at timestamptz`, `terms_version text` | the yes |
| `line text` | the bio of Profile, up to 150 (`BIO_MAX`) |
| `photo bytea`, `photo_v int` | JPEG (starts with FF D8 FF), up to 12,288 bytes; `photo_v` + 1 at each change, also at a removal |
| `likes_push boolean` | not null default true |
| `likes_seen_at timestamptz` | not null default now() |
| `notice jsonb` | up to 1,000 bytes: lines for this member that were not shown yet |
| `asked_from timestamptz`, `asked_n int` | the read limit |
| `base text` | null or up to 600 bytes: the days of the past 30 that have a workout without a post (D1.11). In no answer |
| `sum text`, `sum_at timestamptz` | null or up to 500 bytes: the numbers of the Profile, and when they were written (D1.10) |
Index `(gym_id, roster_id)`.

**gym_feed_posts**
| Column | Rule |
|---|---|
| `post_id bigint default _feed_id()` | pk, random. So neither the id nor the order inside a day follows the hour |
| `gym_id` -> gyms cascade, `member_id` -> **gym_members** cascade | both not null. Not -> gym_feed_people: the join-up of two installs moves rows by their link to gym_members |
| `workout_id text` | `^[A-Za-z0-9_-]{1,64}$`; unique (member_id, workout_id) |
| `v int` | default 1, + 1 at each edit |
| `day date`, `minutes int`, `kg numeric(8,1)`, `records int` | 0 to 1440; 0 to 60,000; 0 to 99 |
| `name text`, `muscles text`, `body text` | up to 60; up to 120; up to 6,000 bytes (D1.2) |
| `sum text` | null or up to 500 bytes: the numbers of the poster's Profile that become true when this post shows (D1.10) |
| `made_at`, `show_at timestamptz` | default now(); `show_at = _feed_show_at(made_at)`. Both never in an answer to a gym mate |
| `kept_at timestamptz` | the member keeps it private: `name`, `muscles`, `body`, `sum` are empty then |
| `hidden_at`, `removed_at timestamptz`, `removed_by text`, `removed_name text` | two reports; removed by 'gym' or 'hq'; who (up to 40) |
Index `gym_feed_posts_page (gym_id, day desc, post_id desc) where kept_at is null and removed_at is null and hidden_at is null`. Index `gym_feed_posts_days (member_id, day) where kept_at is null`. Triggers
`_gym_not_suspended` (0027) before insert or update, never before delete.

**gym_feed_likes**: `post_id` -> gym_feed_posts cascade, `member_id` -> gym_members cascade, `at timestamptz`. Pk (post_id, member_id),
index (member_id, at). `_gym_not_suspended` is not used here (no gym_id): the function checks.

**gym_feed_blocks**: `block_id bigint default _feed_id()` unique, random like each id that leaves the server | `by_gym uuid`, `by_roster text`, `of_gym uuid`, `of_roster text`, `at`. `by_phone`, `of_phone text` (the numbers on the list) | Pk (by_gym, by_roster,
of_gym, of_roster), index (of_gym, of_roster), both gyms cascade. It names the person on the gym's list, not the app entry: a blocked
person who leaves and joins again stays blocked. It is matched by list entry OR by number, so it also holds in another branch and when the desk makes a new entry for the person.

**gym_feed_stops**: `gym_id`, `roster_id` pk | `by_side text` 'gym' or 'hq' | `by_name` | `reason text` 3 to 200 | `phone text` | `at`. Matched the same way, in all branches of the business.

**gym_feed_reports**
`report_id bigint identity pk` | `gym_id` (gym of the reported person) cascade | `kind` 'post' or 'person' | `post_id bigint` (no link: the report
outlives the post) | `target_roster text`, `target_member uuid -> gym_members on delete set null` | `reporter uuid -> gym_members on delete set null` |
`reporter_ref text` (`<gym>:<roster>`) | `reporter_who text` (md5 of the reporter's number: "two people" is counted by it, so one person in two branches is one) | `reason` 'rude', 'photo', 'pretend', 'other' | `copy jsonb` up to 8,000 bytes (short name, workout name, own
exercise names, line) | `copy_photo bytea` | `target_v text` (post: `v`; person: `photo_v` and md5 of the line) | `only_hq boolean` | `made_at` | `decided_at`, `decided_by` 'gym' or 'hq', `decision` 'removed' or 'kept',
`decided_name`. Unique (reporter_ref, kind, coalesce(post_id, 0), target_roster). Index (gym_id, made_at desc), and (made_at) where decided_at is null.

**keep_rules** (0136), seven rows: posts 'age' `made_at` 90; reports 'age' `made_at` 180; people 'gym_fn' `_feed_tidy`; gyms, likes, blocks,
stops 'linked'. `notice_line` = the new line of the privacy notice (part 3 writes it; null until then).

## D1.2 The text of a post
`body` = one line for each exercise, joined with a line feed. One line = four fields with a tab between:
`name` (1 to 60) | `key` (the catalogue key, or empty for an own exercise) | `kind` (`w` weight and reps, `r` reps, `t` seconds, `d` metres) | `sets`.
`sets` = done sets with commas. One set = an optional letter (`u` warm-up, `d` drop set) + value: kind w `12.5x10`, with added weight on a body
weight exercise `+10x8`, with help from a machine `-20x8`, body weight alone `0x12`; kind r `12`; kind t `60`; kind d `500`. Weights in kg, at most 2 decimals.
At most 40 exercises, 30 sets each; the phone leaves out what is over that. It also leaves out exercises at the end when the text would pass 6,000 bytes.
A name that the app gave by the time of day ("Evening workout") goes out as "Workout", so that no part of the day is in a post. Server test for each line:
`^[^\t\n]{1,60}\t[A-Za-z0-9_.-]{0,64}\t[wrtd]\t[ud]?[+-]?[0-9.]{1,7}(x[0-9]{1,4})?(,[ud]?[+-]?[0-9.]{1,7}(x[0-9]{1,4})?){0,29}$`.
`muscles` = `chest:2,triceps:1`: the muscle ids of `BodyMap`, 2 = main, 1 = also. The phone works it out, because a reader does not know another
member's own exercises.

## D1.3 Keeping `gym_feed_people` true
- `_feed_refresh(p_gym uuid, p_roster text) returns void`. For each row of this gym and list person: the person now by
  `_member_roster_pick(member_id, gym_id, _norm_phone(checkin_phone))`. Null or another id: `on_list = false`, `off_list_at = coalesce(off_list_at, now())`. Else
  `on_list = true`, `off_list_at = null`, `name` new, `starts_on` = min startsOn, `ends_on` = max endsOn of the plans (not deleted, not cancelled), pass =
  today and 'infinity', `minor` from `dateOfBirth`, `phone` new (also in blocks and stops of this list person), `stopped` = a stop of any branch matches. Every date is read with `_iso_day` (0018), so a broken date counts as
  "none" and never stops anything. Writes only when something is different.
- Triggers on `crm_records`, all "after", each row: `crm_records_feed_ins` insert when `new.kind = 'membership'`; `crm_records_feed_upd` update when
  `new.kind in ('member','membership') and (new.data is distinct from old.data or new.deleted is distinct from old.deleted)`; `crm_records_feed_del` delete when
  `old.kind in ('member','membership')`. One function `_feed_list_changed()`: r = the id for kind member, `data->>'memberId'` for a membership; when no
  row of gym_feed_people has (gym_id, r) it returns at once; else `_feed_refresh`. Inside `begin ... exception when others then`: first, in a block of its own, `on_list = false, off_list_at = coalesce(off_list_at, now())` for this gym and list person, then
  `perform public._fault('_feed_list_changed', sqlstate)` (the 5-character code, never `sqlerrm`). So a fault closes the person, is counted for HQ, and never stops the desk's save (0191's way).
- Each night `_feed_tidy` calls `_feed_refresh` for every people row of the gym: a person who was closed by a fault opens again by the next morning at the latest.
- Trigger `gym_members_feed` after update of `left_at, checkin_phone, roster_id, phone_checked_at`: `left_at` newly set = `_feed_forget(member_id)`; else
  set `roster_id` from the pick and refresh.
- **A person is visible to a reader** when: `gym_id = any(_branch_ids(reader's gym))`, no row in gym_feed_gyms for the person's gym, `on_list`,
  `starts_on <= today`, `ends_on >= today - 15`, not `stopped`, not `minor`, `hidden_at is null`, and no block in either direction. This is one SQL function
  `_feed_sees(p_me gym_feed_people) returns setof gym_feed_people`, used by EVERY read and by every call that names another person or post: like, report, block. It gives nobody when `_feed_live()` is false. No call has its own copy of the rule.
- **A post is visible to a reader** when its person is, and `show_at <= now()`, `kept_at`, `removed_at`, `hidden_at` are null, `day > today - 90`: `_feed_sees_post(p_me, p_post)`. A post or person that the reader may not see gets the same answer as an id that does not exist.
- **Switch for all gyms:** `_feed_live() returns boolean` = `true`. The way back in an emergency is one line: the same function with `false`. Then `_feed_state` gives `gym_off` to everybody, the Feed tab goes in every app at the next answer (with the ranking in it), and off, drop and keep still work.

## D1.4 Functions
All `security definer`, `set search_path = public`; `revoke all from public`; member and owner functions granted to anon and authenticated (as all key functions),
HQ functions to service_role only. A dead key, a left member and a random key: `BAD_KEY`, the same text.

**State of the caller**, `_feed_state(m gym_members) returns text`, first hit wins: `hold` (gyms.status 'suspended') | `gym_off` (this gym, or `_feed_live()` is false) | `no_list` (gym without a list) |
`verify` (not verified) | `shared` (two people on the list have the number and none is sure) | `not_on_list` | `minor` | `stopped` | `no_plan` (no plan, or the first one starts later) |
`ended` (more than 15 days) | `off` | `on`. For a member with a row it reads the row; when `on_list` is false or the plan is over it asks the list once more, so a
new entry of the desk is found at the next opening.

| Function | Input | Answer | Errors |
|---|---|---|---|
| `member_feed(p_key, p_ask jsonb)` | `{before:[day,id] or none, posts:[[id,v]] up to 40, faces:[[person,v]] up to 200, own:{w,kg} or none, mine:true or none}` | below | BAD_KEY, INVALID, SLOW_DOWN |
| `member_feed_on(p_key, p_me jsonb)` | `{terms, photo: base64 or null, line or null, post: one item or null, sum, base}` | the answer of `member_feed` | CLOSED (state is not `off`), PHOTO, LINE |
| `member_feed_off(p_key)` | - | `{off:true}`, also when it was off | BAD_KEY |
| `member_feed_me(p_key, p_me jsonb)` | any of `photo` (base64 or null), `line` (the bio of Profile), `likesPush` | `{me}` | CLOSED, PHOTO, LINE |
| `member_feed_send(p_key, p_send jsonb)` | `{items:[{op, id, day, name, min, kg, rec, mus, ex, sum}] 0 to 10, sum, base}`; the `sum` in an item belongs to its post, the outer one to the person (D1.10); `base` D1.11 | `{done:[[id, result, post, v, show_at or null]], now}` | BAD_KEY, INVALID, CLOSED |
| `member_feed_like(p_key, p_likes jsonb)` | up to 40 `[post, true or false]` | `{gone:[post]}`: each post that `_feed_sees_post` refuses, and the own post | CLOSED, SLOW_DOWN |
| `member_feed_person(p_key, p_person bigint, p_ask jsonb)` | as `member_feed`, with `before` | `{state, person, sum, months:[["2026-12", 12]], list, posts, people, photos, more}` or `{state:'closed'}`. `sum` = the newest text whose time has come (D1.10), else null; `months` = the number of ALL visible posts of each month, also when they are more than 40. Both only when `before` is none; text for 40 posts | CLOSED |
| `member_feed_report(p_key, p_report jsonb)` | `{post}` or `{person}`, `reason` | `{saved:true}`, `{already:true}` or `{gone:true}` (not visible to this reader) | CLOSED, INVALID |
| `member_feed_block(p_key, p_person bigint)` | | `{blocked:[[block,name]]}`, or `{gone:true}` without a name when `_feed_sees` does not give this person | CLOSED, FULL (100) |
| `member_feed_unblock(p_key, p_block bigint default null)` | null = only read | `{blocked:[[block,name]]}` | BAD_KEY |
| `member_ranking(p_key, p_ask jsonb)` | `{own:{w,kg} or null, faces:[[person,v]] up to 200}` | D1.11 | BAD_KEY, INVALID, SLOW_DOWN |
| `owner_feed(p_key, p_before jsonb default null)` | | `{canStop, on, offAt, sharing, members, reports, posts (30), more, removed, stopped}` | NOT_ALLOWED |
| `owner_feed_post(p_key, p_post bigint, p_show boolean)` | | `{post}` | NOT_ALLOWED, BY_METTLEUP, TOO_LATE |
| `owner_feed_report(p_key, p_report bigint, p_remove boolean)` | | `{report}` | NOT_ALLOWED, DECIDED |
| `owner_feed_stop(p_key, p_gym uuid, p_roster text, p_stop boolean, p_reason text)` | | `{stopped}` | OWNER_ONLY, BY_METTLEUP |
| `owner_feed_switch(p_key, p_on boolean)` | all branches of the business | `{on}` | OWNER_ONLY |
| `hq_feed_reports(p_all boolean)`, `hq_feed_photo(p_report bigint)` | | open ones first, 50; one photo | HQ guard (`_hq_guard`) |
| `hq_feed_decide(p_who text, p_report bigint, p_remove boolean, p_stop boolean)` | | `{report}` | the same; writes `hq_audit` |

**The answer of `member_feed`** when the state is `on`:
`{state:'on', now, me:{person,name,branch,photoV,line,likesPush}, gym, branches (number), list:[[id,v,likes,[person up to 50]]], posts:[{id,p,v,day,n,m,k,r,u,b,w}], people:[[person,name,branch
or null,photoV]], photos:[[person,v,base64]] up to 20 (authors before likers), morePhotos, more, count, notice, rank:[place, of] or null}`. `rank` = the own place in the list Workouts and the number of people in it (D1.11); only on the first page, null without `own` or with `own.w` 0. `now` = the clock of the server, in every answer of the feed. With `mine:true` in the question the answer has `mine:{posts:[workout ids], kept:[workout ids]}`: the member's OWN workouts with a post in the past 30 days, and all that the member keeps private (newest 300). A new phone asks for it once (D2.2). In a post: p person, n name, m minutes, k kg, r records, u muscles, b body, w =
`show_at` in IST as `2026-12-28T22:00`, only on own posts that gym mates do not see yet. `count` = people of the gym who share, this member too. `notice` is emptied when sent.
The first page of the list also sets `likes_seen_at = now()` and deletes the waiting note of likes: the member has seen them.
When the state is `off`: `{state:'off', gym, count, name, branch}`: count = people that `_feed_sees` would give. For all others: `{state, gym}` and nothing else.
**What no answer to a member ever has:** member_id, roster_id, phone, age, weight, `made_at`, any hour of a gym mate, `base`, a workout id of another person, the number of removed or hidden posts.

**Order and window.** `order by day desc, post_id desc`, 40, from `_feed_sees` and `gym_feed_posts_page`; own posts at once, posts of others from their `show_at`. `post_id` is random, so the place inside a day says nothing about the hour.
Never a post that this reader has reported, whatever the decision was.
`_feed_show_at(p_made)` = the first of 10:00, 15:00 and 22:00 IST that is at least 1 hour after `p_made` (saved 08:59 or 09:00 = 10:00; 09:01 = 15:00; 21:01 = 10:00 of the next day). Question 3: with B it returns `p_made`, and the words of D2.4 change.

**Rules of `member_feed_send`.** Results: `ok`, `kept`, `old`, `many`, `refused`, `none`.
A caller in another state than `on`: `drop` and `keep` are done all the same (they only take away), the rest gets CLOSED.
- `put`: day from the day of `on_at` to today and at most 7 days back, else `old`; at most 3 posts for one day and 10 puts in 24 hours, else `many`; bad numbers or text `refused`. A row that exists: like `edit`.
  In `member_feed_on` the item may be up to 7 days old and older than `on_at`.
- `edit`: changes the row and adds 1 to `v`; no row = `none`; `kept_at` set = `kept`. `made_at`, `day` order and likes stay. - `drop`: deletes the row; no row = `none`.
- `keep`: empties the row, sets `kept_at`, deletes the likes; no row = writes an empty one, so that a second phone cannot post it and a new phone learns it (`mine`). - `show`: clears `kept_at`, writes the text and sets a new `show_at`.
A removed or hidden post takes edits and stays removed or hidden.

**`sum` and `base`:** D1.10, D1.11. A text that breaks its rule changes nothing (an old good one stays); the items are saved. A send without items is allowed: it carries only these two. They are saved for every caller who has a people row, also when the feed is closed for that person.

**Reports.** The second report by another person sets `hidden_at` on the post or the person. Not when a report on the same target with the same `target_v` was decided "kept": then new reports go to the list only. A changed post, photo or line counts as new. `only_hq` = the reported list person's number is the number of a live `gym_staff` row of the business.
**Notices** (`notice`, a list of at most 10): one kind, `{k:'removed', by:'gym' or 'hq', name, day}`, for the one who posted.

**Limits (SLOW_DOWN):** 60 reads in 10 minutes (`asked_from`, `asked_n`, one small write on the own row), 300 likes in 1 hour (counted in gym_feed_likes), 10 reports a day (the 11th: `{already:true}`).

**Who on the panel side.** `_staff(p_key)`: role 'owner' or 'desk', or an old owner key; a trainer gets NOT_ALLOWED. The gyms are `_branch_ids(_owner_gym(p_key))` for the owner. For the desk the own gym, as in its member list today (0031: desk staff belong to one branch); a person whose panel rights give the members of all branches gets all branches.
Full names come from the list. A report with `only_hq` is not in the answer; the panel does not learn that it exists.

## D1.5 Word filter
`_feed_word_ok(p text) returns boolean`, immutable. Steps: `normalize(p, NFKC)`, lower case; 0 1 3 4 5 7 @ $ become o i e a s t a s only inside a run that also has letters; three and more equal letters become one;
split at everything that is not a letter (Latin or Devanagari). False when one WHOLE word is in the list, when an Indian mobile number stands in it, or for
`https?:|www\.|wa\.me|[a-z0-9-]+\.(com|in|net|org|me|app|link|co)\b|@[a-z0-9_.]{3,}`.
The number test: `(^|[^0-9])(\+?91[ .-]?|0)?([6-9][0-9]{9}|[6-9][0-9]{4}[ .-][0-9]{5}|[6-9][0-9]{2}[ .-][0-9]{3}[ .-][0-9]{4}|[6-9][0-9]{3}[ .-][0-9]{3}[ .-][0-9]{3})([^0-9]|$)`. So "5x5 100 120 140" and "8x8 100 120 140" pass.
The list is inside the function: about 60 English, 60 Hindi in Latin letters and 40 Devanagari words of abuse and sex. Not in it, because gym names use them: ass, butt, snatch, jerk, clean, dead, kill, killer, hell,
screw, balls, breast, chest, thrust, hump, pump, stripper, dumbbell. A caught workout name becomes "Workout", an exercise name "Exercise" (each name is tested, also when `key` is filled, because the phone sends the key), a line gives the error LINE, a first name from the gym's list "A member". Nobody is told that a name was
changed; the own app keeps it, and the own post shows "Workout" like everybody else sees it. Not caught: letters with blanks between, new slang. For these there is report.
The builder writes the list from these sources only: the public "List of Dirty, Naughty, Obscene, and Otherwise Bad Words" (English, Hindi), minus the words above.

## D1.6 Leaving, deletes, tidy
| Event | What happens | Where |
|---|---|---|
| Member switches off | people row, posts, likes given, waiting like note go. Blocks and reports stay. Of a post that the gym or MettleUp removed, that two reports hid, or that has an open report, an EMPTY row stays while its day is not older than 7 days, so "off and on" does not bring the workout back | `member_feed_off` -> `_feed_forget(member, true)` -> `_feed_hold` |
| Member deletes such a workout | the same empty row, so "delete and save again" does not bring it back. Sent again it gets `kept`; "Show in the Gym feed" on a removed one gets `kept` too | `member_feed_send`, `_feed_hold`, `_feed_show` |
| Leaves the gym (each way that sets `left_at`) | the same | trigger `gym_members_feed` |
| Account deleted | `_feed_forget` for each entry in `gym_member_signins` of this account, and the blocks that this person made | `member_account_delete`, text of 0183 plus one block right after the first delete of `member_items` (so also when the account is 'kept'). The phone sends nothing of its own: when the deletion fails, posts and account both stay |
| Under 18 | `_feed_forget`, blocks made by and about the person, reports made by and about the person | `gym_member_under18_delete`, text of 0167 plus these lines |
| Two installs become one | posts, likes and the people row move by their link to gym_members; when the new one has its own row, the new one wins; then `left_at` of the old one deletes the rest | `_member_join_into` (0189) needs NO change; `gym_feed_people` must not be in its skip list. The trigger then sets the new `roster_id` |
| Taken off the list | hidden at once; deleted after 30 days | `_feed_tidy` |
| Birthday on the list under 18 | hidden at once; `_feed_forget` the same night (so the desk can put a typing slip right in the day) | `_feed_refresh`, `_feed_tidy` |
| Plan over | hidden 15 days after the end; name, photo, line and the switch deleted 90 days after that | `_feed_tidy` |
| Feed off for the gym | hidden at once; people and posts deleted after 30 days, the gym's row stays | `_feed_tidy` |
| Removed post | can be put back for 30 days, then deleted | `_feed_tidy` |
| Block or stop whose person is no longer on the list (deleted, not archived) and whose number stands on no other entry | deleted; a stop by MettleUp stays | `_feed_tidy` |
The text of a live function is taken from the newest file named here, and compared with the live text before the live run; a difference = stop.
Size of a try-out gym: `_try_out_used` (0202, line 135; the sum of the shared workouts at line 149) gets `sum(pg_column_size(body) + coalesce(pg_column_size(sum), 0) + 300)` of posts and `sum(octet_length(photo) + coalesce(pg_column_size(base), 0) + coalesce(pg_column_size(sum), 0) + 300)` of people.
The demo of the panel makes its people in the page itself; a try-out gym has made-up members, whose posts come from nowhere: its page shows the empty state.

## D1.7 Bell and pop-up
- Report: `_alert(gym, 'feed_report', report_id, 'feed_report:' || report_id, 'all', true, line, '/feed')`, not for `only_hq`. Line: "A member reported a post in the Gym feed", or "A member reported a person in the Gym feed". Trainers do not see it:
  `_alert_visible` gets one line for this kind. Add 'feed_report' to the kind check of `gym_alerts` and 'feed_like' to that of `member_push_notes`, both rebuilt from the check as it stands (the way of 0167). `_alert_needs`: 'action'.
- When a report is decided, its alert is marked done (the way of 0098).
- Like: `_feed_like_note(p_member)`: the likes on this member's posts since `likes_seen_at`, by people whom this member may see. None: delete the waiting note. Else one note, tag `feed_like:<member>:<IST day>`, `created_at` = 19:00 IST, of the
  same day before 19:00, else of the next day; a note that waits gets the new line. Called by like, take back, block, off and the decision on a report. Not when `likes_push` is false. `ref_id` = the poster's `member_id` (the column wants a uuid). Route `/shop/feed`: both checks, the table's (0054, line 46) and `fcmNoteMessage` in `deploy/hq/push.js:135`, take small letters, digits, `/`, `_`, `-` only. Lines: "Asha R. liked your workout",
  "Asha R. and Rahul S. liked your workout", "Asha R. and 2 others liked your workout". Title as all pop-ups: the gym's name.
- The app has the page `src/app/shop/feed/index.tsx`: it asks for the part 'feed' and goes to `/shop`.
`deploy/hq/push.js` needs no change: it sends each kind the same way. A phone without the new version never gets a note, because it has no people row.

## D1.8 Panel page "Gym feed"
Route `/feed`, group 'training', right after `/challenges` in `CrmApp.tsx`, icon 'users', label "Gym feed", for owner and desk. New files: `src/crm/shop/feedApi.ts` (calls, the pattern of `challengesApi.ts`), `src/crm/logic/feedPanel.ts` (pure:
reads the answers, words), `src/crm/ui/screens/GymFeed.tsx`. Parts of the page, top to bottom, all from the panel's own `ui` kit as in `Challenges.tsx`:
1. Header "Gym feed". Line: "Members who switch it on see each other's workouts." Button "Refresh".
2. Number card: "12 of 48 members in the app share their workouts". Under it for the owner: switch "Gym feed for my members". Off asks: "Turn the Gym feed off? / Members will not see each other's workouts any more." (with a ranking in the pack: "Members will not see each other's workouts or the ranking any more.") "You can turn it on again within 30 days and all posts come back.
   After that they are deleted." Buttons "Turn off", "Keep it on".
3. "Reports" only when there are open ones. Row: photo or initials, full name, "Rude or sexual", what was reported, "Reported on 28 Dec". Buttons "Remove from the feed", "Keep it". Decided by HQ: "Decided by MettleUp", no button.
4. "Workouts", 30 with "Show more": photo, full name, branch when there are two, day, workout name, time, kg lifted, number of likes. Menu: "Remove from the feed", for the owner also "Stop this member".
   Remove asks: "Remove this workout from the feed? / Gym mates will not see it. <name> will read that the gym removed it. It stays in their own app." Buttons "Remove", "Cancel".
   Stop asks for a reason: "Why? Only your team and MettleUp see this." Buttons "Stop this member", "Cancel".
5. "Removed in the past 30 days": row with "Put back"; removed by HQ: "Removed by MettleUp", no button.
6. "Stopped members" (owner): name, reason, "Allow again".
States: loading = the kit's skeleton. Nobody shares: "No member shares yet. / Members turn it on in the MettleUp app: Gym, then Feed." and "Copy a message for your WhatsApp group". This button waits for the app: while the constant `FEED_APP_OUT` in `feedPanel.ts` is false, the line "Members can turn it on with the next app version: Gym, then Feed." stands in its place (task 3.11 sets it to true). The message: "Hi everyone! Our gym has a feed in the MettleUp app now. Turn it on under Gym, then Feed,
and we can see each other's workouts. Only members of our gym can see it." Feed off: card "The Gym feed is off. Posts will be deleted on 27 Jan." and "Turn on". No internet: the buttons are off with "You need internet for this." Error: "Couldn't load the Gym feed." "Try again".
Server without the functions (not live yet): the page is not in the menu. Every text also in Hinglish (`src/crm/lang/hinglish.ts`), through `t(...)`.
Demo gym: `demoServer.ts` answers the five owner functions with 14 made-up sharing members, 24 posts of the 12 days before the demo's day, one open report, one removed post; actions change the page's own copy only.

## D1.9 HQ
`GET /api/needs` gets `feedReports` = `{open, oldest}` from `hq_feed_reports(false)`; null when the function is missing. `needsLines` (logic.js) gets the line "2 reports in the Gym feed, 3 hours left" (oldest + 24 hours; over: "the 24 hours are over", tone red), link `#feedreports`; it counts in
`needsTotal`. **Mail** (`deploy/hq/needsMail.js`): `NEEDS_CALLS` 2 becomes 3 (`worker.js` takes it off the pop-ups' budget by itself); two new counts in `read`, each with its line: `'feed-reports'` = open ones, "A report in the Gym feed"; `'feed-urgent'` = open ones whose 24 hours end
within 6 hours, and at 21:00 or later also those that end before 14:00 of the next day, "A report in the Gym feed must be answered by 03:00". No mail goes from 22:00 to 08:00, so this evening mail is the one that counts. `feed-urgent` goes at once like `calls`, without waiting for the hour. New page `#feedreports` in `app.js`: gym, reason, "3 hours left", the reported text or photo only, the reporter's short name, the gym's decision if there is one. Buttons "Remove", "Keep", and the tick "Also stop this member". Routes
`GET /api/feed-reports`, `GET /api/feed-photo`, `POST /api/feed-decide` in `deploy/hq/api.js`; the last one writes `hq_log`. HQ stays English.
The page also shows "Blocked by 3 people" at a reported person, and a small list "Blocked by 3 or more people in 30 days" (gym, short name, number). `hq_feed_reports` gives both. The gym never sees a block.
A decision to remove: post = `removed_at`, by 'hq'. Person = photo and line deleted, `photo_v` + 1, `hidden_at` cleared, no notice. HQ's writes run with `set_config('forgeai.hq', 'on', true)` and set it back after (the way of 0037, lines 205 to 211), so they also work for a gym on hold. "Keep" = `hidden_at` cleared.

## D1.10 The numbers of a profile
A gym mate's page shows the three numbers and the line graph of the poster's own Profile. The server cannot work them out (it has only the posts), so the poster's phone sends them as one short text `sum`.
- **Form:** `<workouts>,<weeks in a row>,<records>;<first Monday>;<workouts>,<minutes>,<kg>,<reps>;...` with one part for each week from that Monday, a week without a workout as `0,0,0,0`, at most 14 weeks, at most 500 bytes. Example: `214,11,96;2026-09-28;3,182,14250,310;0,0,0,0;4,240,18900,402`.
- **Server test:** `^[0-9]{1,6},[0-9]{1,4},[0-9]{1,6};[0-9]{4}-[0-9]{2}-[0-9]{2}(;[0-9]{1,3},[0-9]{1,5},[0-9]{1,7},[0-9]{1,6}){1,14}$`.
- **The phone works it out** with the functions of the own Profile, over the member's whole history. Workouts that the member keeps private are not in it. Kg by `sharedKg`, never with body weight. So a number may be lower than on the own Profile.
- **Two places, one rule.** The person's text (`gym_feed_people.sum`, `sum_at` = now()) holds what gym mates may know NOW. A post's text holds what becomes true when THIS post shows. The answer takes the newest text whose time has come: the person's by `sum_at`, a post's by `show_at` when `show_at <= now()` and `kept_at` is null (also when the gym or HQ removed the post or it is hidden: the text goes away, the numbers of the person stay). Equal times: a post before the person's text, then the later `made_at`, then the higher `post_id`.
- **The person's text comes with every send and with `member_feed_on`.** In it are all own workouts without the private ones and without those whose own post still waits. So a gym mate's page has its numbers from the first minute, also before the first post shows, and hiding or deleting the only post lowers the numbers and does not empty them.
- **A post's text comes with a `put`, a `show` and an `edit` of a post that waits.** In it are the workouts of the person's text, this workout, and the posts that show before this one. Never one that still stands in the outbox behind it. Later sent = shows later or at the same time, so "before" is the order of sending.
- **After an `edit`, a `keep` or a `drop`** the phone also sends one `edit` for each own post that waits, so that its text is right when its time comes. The server empties the text of each shown post that is not the answer any more.
- **"Waits"** = in the outbox and not answered yet, or its `show_at` is not reached by the clock of the SERVER. `done` gives each `show_at` and every answer gives `now`; the phone keeps the difference to its own clock (`clock`). So a wrong clock on the phone changes nothing.
- **The reader** (`sumFrom(sum, today)`): the last 14 weeks up to this week; weeks after the last part count as zero, older ones fall out. Streak: shown only while the newest week with a workout is this week or the week before, else 0.
- No text (a phone that could not work it out): no numbers and no graph, the name and "New workouts will show here."

## D1.11 The ranking
**Who stands in it:** the people of `_feed_sees` (so all branches, plan, stops, blocks and 18 are the feed's own rule), without those whose `gym_member_board.hidden` is true (the owner's "Hide from the leaderboard"), with a number above 0. The reader always stands in the own answer.
**Numbers of others (N6): the server counts them.** `_feed_numbers(p_members uuid[]) returns table(member_id uuid, w int, kg int)`, for the 30 days from today - 29 to today (IST):
1. each post of the person with `show_at <= now()` and `kept_at` null, one workout with its `kg`. Also a post that the gym or HQ removed or that two reports hid: the workout was done, only its text is gone. A post that waits is not in it. A private one never;
2. plus `base`: the days with workouts that have no post and never get one (from before the switch, from an import, entered more than 7 days late, or refused as `many`). Only days BEFORE today count, whatever the phone sends.
Per person and day: at most 3 workouts, kg rounded, a day over 60,000 kg is left out: the rules of `boardDays`, so that others see the same number as the member once all posts show.
So a workout counts for others at the moment its post shows, hiding one takes away exactly one, and on the first day the list is not empty.
**`base`:** one part for each day, newest first, `2026-12-28,1,4250;2026-12-27,2,8100`, at most 30 parts. The phone makes it with `boardDays` (`leaderboard.ts`) from the own workouts of these days, without those in `posted`, in the outbox and in `kept` (D2.2). It goes with `member_feed_on` and with every send. When it changed and nothing else waits (an import, a workout entered late), it goes alone at the next start or return. "Changed" is asked without the days older than 30.
Server test: `^[0-9]{4}-[0-9]{2}-[0-9]{2},[1-3],[0-9]{1,5}(;[0-9]{4}-[0-9]{2}-[0-9]{2},[1-3],[0-9]{1,5}){0,29}$` and each date is a real day (`_iso_day`); an empty text = no such day; else the old one stays.
Accepted: a member who enters an old workout late moves the own number at that moment. This tells that the member uses the phone, not where the member is.
**Own numbers:** `own` = `{w, kg}` of the same 30 days from the phone, at once, all own workouts. `w` 0 to 93, `kg` 0 to 1,860,000, else INVALID. Used for this answer only, never saved, never given to anybody else.
**Order, one place for each row (L19, N7).** `_feed_ranking(p_me gym_feed_people, p_own jsonb, p_measure text)`: `row_number() over (order by value desc, coalesce(other value, 0) desc, gym_members.joined_at, member_id)`, the reader inside with the own numbers. For Workouts the other value is kg, for Kg lifted it is workouts. Places are counted among the people whom this reader may see.
**Answer of `member_ranking`:** state `on`: `{state:'on', gym, count, person, workouts:{top:[[place, person, value]] up to 10, me:[place, value] or null, of}, kg:{the same}, people:[[person,name,branch or null,photoV]], photos:[[person,v,base64]] up to 20, morePhotos}`. `person` = the reader's own id, `of` = people in the list, `count` = people who share. State `off`: `{state:'off', gym, count, name, branch}`; all others `{state, gym}`: the same as `member_feed`. It uses the same read limit.
**The old lists and a person who shares.** `member_board` and `member_mate_board` (old apps) show day totals at the moment of the save. A person who shares stands there as "A member" with the same total as beside the name in the new ranking. Two members who put their phones side by side could find the name by the number, and then see who trains right now. So this file gives `_board_order` (D1.12) a new body: in the lists for members, a person whose feed row is open (the person's part of `_feed_sees`) counts with `_feed_numbers`, not with the day totals. This holds for everybody who asks, also for that person on an old phone. The owner's list keeps the day totals. So nothing in an old list moves before 10:00, 15:00 or 22:00 because of a person who shares, also not the reader's own place.
Accepted: `hitters`, the number of people who reached the gym's goal, goes up at the save. It has no name, and no screen of the app shows it.
What no answer has: a day, a number of one day, another person's kept or waiting workout.
The server does not test the gym's pack, as today; the app does.

## D1.12 Part 0: own places in the present ranking (F670)
File `<next>_ranking_own_places.sql`, alone, before or without the feed. New `_board_order(p_gym uuid, p_measure text, p_all boolean, p_with uuid) returns table(m_id uuid, m_name text, m_phone text, joined_at timestamptz, show_name boolean, hidden boolean, total numeric, place bigint)`: the people of `_board_rows` for this measure, with the total of the other measure beside it, `row_number()` in the order of D1.11 (`joined_at`, then `member_id`). `_board_rows` gives no row for a person with 0 kg, so the other measure is `coalesce(total, 0)`: without it a person without kg would stand on top of the equal ones. `p_all` true: everybody (the owner's list); false: without hidden people, but with the person `p_with`.
- `_board_top`: the list for members = `_board_order(gym, measure, false, null)`, for the owner `(gym, measure, true, null)`; "me" = the row of this member in `_board_order(gym, measure, false, me)`.
- `_mate_top` (0040) = `_board_order(gym, measure, false, null)`, share ids as today.
So the three agree by construction, and the old app's pairing (row number, place and name, `profileFor`) keeps working. The form of the answers does not change; `rank` is the place.
Everything else stays: 0225's `_board_for`, the 30 days, `hidden`, the first 10. The file swaps the two functions whole (`create or replace`), after a stop-check that their live text is the one of 0037 and 0040. Undo: both old texts in the file `_undo`.

# Part 2: member app (Android and iPhone, the same code)

## D2.1 Files
New in `src/shop/feed/`: `feedTypes.ts` | `feedText.ts` (pure: builds `body` and `muscles`, reads them) | `feedAnswer.ts` (pure: reads the server's answers, puts an answer into the kept list) | `feedApi.ts` (the calls, through the same `rpc` way as
`apiMateShare` in `gymApi.ts`) | `feedStore.ts` (zustand persist, AsyncStorage, name `mettleup-gym-feed`, version 1) | `feedOutbox.ts` (built with injected deps like `createMateSharer`) | `feedSync.ts` (the real wiring) | `feedFaces.ts` (photo files) | `feedWords.ts` (every word of D2.4 and D2.5) |
`feedLook.ts` (pure: a post becomes the facts of the app's own card and of its workout page) | `ranking.ts` (pure: reads the answer of `member_ranking`, own numbers and `base` from `boardDays`, the words of the row) | `RankingRow.tsx`, `RankingPage.tsx` | `FeedPart.tsx`, `ShareSwitchCard.tsx` (in place of `FeedFirstPage.tsx`), `FeedClosed.tsx`, `FeedPost.tsx` (with the foot as a part of its own), `FeedProfile.tsx`, `FeedWorkout.tsx`, `FeedFace.tsx`, `FeedLikersSheet.tsx`, `FeedReportSheet.tsx`, `FeedPostMenu.tsx`.
Shared with the present pages, taken out of them: `tracker/components/profile/ProfileParts.tsx` (`Stat`, `MonthHeading`, `ProfileHead`), `FeedCardView` in `FeedCard.tsx`, `visitor` in `HistoryChartCard.tsx`, `WorkoutHead`, `WorkoutStats`, `ExerciseSetsCard` in `WorkoutDetail.tsx`. The own Profile and the own workout page look and test exactly as before.
New routes in `src/app/shop/feed/`: `index.tsx`, `ranking.tsx`, `person/[id].tsx`, `post/[id].tsx`, `settings.tsx`, `blocked.tsx`.
Changed: `app/(tabs)/profile.tsx` (its parts, above), the page "Edit profile" (one line, D2.4), `shop/gymTab.ts`, `shop/gymSectionRequest.ts`, `shop/ShopScreen.tsx` (the parts, D2.7), `shop/gymReady.ts` (key `challenge`), `tracker/components/SegmentedTabs.tsx` (a tab may have `dot?: boolean`, shown with the present `NewDot`, and the row takes `flush?: boolean` = no room under it, D2.7; no other user of it changes), `tracker/phone/phoneSync.ts` (`phoneAfterWorkout`, `phoneAfterDelete`,
start, active; the ONE hook of a save), `app/session/finish.tsx`, `app/session/[id].tsx`, `tracker/components/profile/FeedMenu.tsx`, `app/settings/gym-sees.tsx`, `cloud/account.ts` (empties the store after a deletion that worked), `cloud/under18Job.ts`, `shop/gymActions.ts` (leave),
`backup/backupCoverage.ts`, `tracker/services/profilePhoto.ts` (one new export, no old one changed), `lib/whatsNew.ts`.

## D2.2 The copy on the phone
`feedStore`: `on` (true, false, or null = not known), `state`, `answerAt`, `gymId`, `count`, `name`, `branch`, `onAt` (the moment of the switch), `posts` (the newest first answer, at most 40), `people`, `me`, `visited`, `likes` (waiting), `outbox` (at most 50 items), `posted` (workout ids of the past 30 days that have a post, each with its `show_at`), `kept` (workout ids kept private, at most 300), `baseSent`, `clock` (server time minus phone time), `offWaiting`, `draft` (switches in the fold of the switch card), `rank` (the pair of the newest first answer) with `ownSent` (the own numbers it was asked with).
Photos are files `<cache>/gym-feed/<person>-<version>.jpg`, at most 300, oldest out first. A fresh first answer replaces `posts` whole: what is hidden, blocked or deleted is gone from the phone too. Older pages live only in the open page and are never saved. Another `gymId`, leaving, under 18, "erase" and account deletion empty the store and the folder. **Switch-off** empties them too, but three things stay: `offWaiting` (else a switch-off without internet would never reach the server), `visited`, and `kept` (else a workout that the member hid would count again after the switch is turned on again).
Not in the member's backup: the server holds the truth. `backupCoverage.ts` names the store with that reason. After a restore or on a new phone `on` is null; before the first item goes out the phone asks `member_feed` once, with `mine:true`, and fills `posted` and `kept` from it.
Accepted: off, on again and then a new phone. The server forgot at "off" what was hidden before, so on the new phone such a workout is in the totals, without a name or a post.
SQLite and `src/db/schema.ts` are not touched.

## D2.3 When the app calls the server
| Moment | Call |
|---|---|
| "Feed" is opened or comes back to the front, and the newest answer is over 5 minutes old or the own numbers are not `ownSent` | `member_feed`, one; while `morePhotos` is true the same call again, at most 3 times, so that all photos are there |
| Pull down, "Try again" | `member_feed`, always |
| End of the list reached, `more` is true | `member_feed` with `before`, one for each 40 posts |
| A workout is saved, edited, deleted, hidden or shared again, and `on` is true | `member_feed_send`, 2 seconds later, all waiting items in one call; the save never waits |
| App start or return to the front | only when something waits in the outbox, in `likes` or in `offWaiting`, or `base` is not `baseSent` |
| Taps on like | `member_feed_like`, one call 5 seconds after the last tap, or when Feed or the app closes |
| A profile opens and the newest answer for this person is over 5 minutes old | `member_feed_person`, one |
| The ranking page opens and its answer is over 5 minutes old, or the own numbers are not those of the answer | `member_ranking`, one; `morePhotos` as in Feed |
| "My gym" opens; a workout is saved, edited or deleted; app start or return | the calls of today for the challenge and the day totals (`member_board`, `member_board_push`), unchanged |
| Photo or bio changed in Profile, and `on` is true | `member_feed_me`, one; without internet it waits and goes at the next start or return |
| "Blocked people" opens | `member_feed_unblock` without a block, one |
A failed send tries again at the next start or return, or after 1 minute while the app is open, at most 3 times in one opening. Each item has the workout id, so a double send changes nothing. By the code (not measured) a sharing member makes about 4 calls on a training day, and part 3 takes away the calls of the old share and of the old profiles; the calls for day totals and the challenge stay as now.
**CLOSED on a send:** the item waits and goes again at the next start, until its day is 7 days old; then it is dropped. State `off`: the outbox is emptied.
**Off, `drop` and `keep` are always sent** (only not without a gym and not with demo data): what takes away never waits for terms, for `on`, or for an open state.
**Nothing else is sent when:** no gym, demo data, `under18Held()`, terms wait for a yes (the test of `termsReask.ts`), `on` is not true. The same tests as in `mateSync.ts`.
**What becomes a post:** only the events above. The app never goes through the history to find workouts. `put` = a finished workout or a past day entered by hand (day from the switch, at most 7 days back). Import, restore and sample data do not go through `phoneAfterWorkout`; the outbox also refuses a workout with an import mark.
One hook: `phoneAfterWorkout` runs after a finish, a past workout and a saved edit (`activeWorkoutStore.ts` 3474, 2330, 3754), always after the commit. The app has one call of `finish` (`app/session/active.tsx:810`), so a finish from the watch or the notification ends there too.
The phone sends `put`, and the server makes a new post or changes the one that is there. A workout that ended before `onAt` is sent as `edit`, so it can only change a post, never make one.
An edit follows `keep`: an id in `kept` sends nothing. No done set left = `drop`.
**Numbers of a post:** time and records as on the own card in Profile; kg = `sharedKg` (`mateProfile.ts:103`), never the app's own total, because body weight could be worked out from it (`r858OutboundBodyWeight.test.ts` gets the feed's text as one more case).
**`sum` and `base`:** D1.10 and D1.11, worked out at the moment of the send.
**Photo and bio:** those of Profile; a change there goes to the feed by itself while the feed is on and, for the photo, while "Show my photo" is on. The photo is cut to a square in the middle, 160 x 160, JPEG 0.7, with `ImageManipulator`; over 12,288 bytes: again with 0.5; still over: initials. A bio that the word filter refuses (LINE): the feed has no bio, the rest is saved; `member_feed_on` runs once more without the bio, so a bio never stops the switch.

## D2.4 Screens
**The rule (owner, 28 Dec 2026, 17:14): a screen that the app has already is USED, never drawn again.** Same components, same sizes, same words, same order. Buttons first, reading matter folded away.
| Screen | The present page it uses |
|---|---|
| A gym mate's page `person/[id]` | Profile, `app/(tabs)/profile.tsx` |
| A gym mate's workout `post/[id]` | the saved workout, `app/session/[id].tsx` with `WorkoutDetail.tsx` |
| "Gym feed settings" `settings` | the settings pages: `ToggleRow` and their row parts |
| The row after a workout | the summary page `app/session/finish.tsx` |
| The ranking page `ranking` | the lists of `LeaderboardCard.tsx` of today: same tabs, same rows, same words of the numbers; new is only the face |
| The switch | the settings pages: `ToggleRow` |
| Feed and its card, switch card, closed states | new, because the app has no list of other people's workouts; from the kit (`Card`, `PrimaryButton`, `Sheet`, `ConfirmSheet`, `EmptyState`, `InlineError`, `Skeleton`, `Icon`, `BodyMap`) and the tokens |
Every tap target is 48 high.

**testIDs:** `share-switch`, `share-details`, `share-photo`, `share-terms`, `feed-ranking`, `ranking-page`, `ranking-row` (each row), `ranking-tell`, `feed-list`, `feed-post-person`, `feed-post-open`, `feed-post-likers`, `feed-like`, `feed-more`, `feed-profile` (list of a gym mate's page), `feed-workout` (a gym mate's workout), `feed-settings`, `feed-settings-blocked`, `feed-finish-hide`, `feed-tell`.

**Tabs (L20).** `GymSection = 'feed' | 'shop' | 'gym'`, in this order; labels "Feed", "Shop", "My gym" in the one constant `GYM_SECTION_LABELS`. Shop: the rule of today. Feed is a tab when a gym is joined, the member is not under 18, and the state is not `gym_off` or `no_list`; before the first answer it is a tab. One tab only: no row. Dot on Feed until `visited`.
**Which tab opens** is decided ONE time in each start of the app, when the Gym tab is drawn first and the store has been read (`openingSection`, pure): a part that a link asked for; else Feed when it was never visited (`visited` false); else Feed when `on` is true; else "My gym". Then only a tap or a link changes it. Joining, renewing and verifying already ask for "My gym" (`requestGymSection('gym')`), so a new member sees the plan first. When Feed is open and its tab goes, "My gym" opens.
**An old link to 'board'** (one line of What's new asks for it, and then goes to `/shop`): `ShopScreen` answers the request only while the Gym tab is in front (`useIsFocused`), and clears it at once with the new `clearGymSectionRequest()`. With the ranking pack and Feed as a tab it opens the page `/shop/feed/ranking`; else "My gym". So a second drawing of the tab does not open the page again. The other requests are cleared the same way.

**Switch card** (`ShareSwitchCard`, state `off`), first thing under the tabs in Feed, one `Card`, nothing else on the page:
1. `ToggleRow` "Share my workouts with gym mates", caption "They see your name, profile and workouts. You see theirs."; while the photo goes too (a profile photo and "Show my photo" on, its start), "They see your name, photo, profile and workouts. You see theirs." (fresh reader, 31 Dec: the photo switch stands in the closed row, so the first line must name the photo). "Show my photo" starts as the member left it before. One tap turns it on; no second question. While the server works, the switch shows its new place and cannot be tapped; a failure puts it back and shows under it "We couldn't turn it on. Please try again."
2. One muted line: "12 people at Iron House share their workouts." / 1: "1 person at Iron House shares workouts." / 0: "Be the first at Iron House to share."
3. One fold row, closed at the start, 48 high, chevron down or up: "What gym mates see about you". Open:
   - the short example card with the newest workout (7 days): face, name, workout name, the three numbers, the muscle figure; without one: name and photo with "Your next workout will be your first post.";
   - the switch "Show my photo", only when the member has a photo; on at the start;
   - "They see: your name, photo and bio, the numbers and chart of your Profile, the day, your exercises and sets, and how long you trained.";
   - only with the ranking pack: "Your gym's ranking also shows your name, workouts and kg of the past 30 days.";
   - "They never see: your phone number, age, body weight, notes, or the hour you trained.";
   - "Your gym's team can see your posts and photo, and can remove posts.";
   - "Turn it off at any time in Settings. This deletes your posts, likes and photo from the feed.";
   - "Wrong name? The front desk can change it." and the link "Terms".
The caption keeps "name, profile and workouts" also when the photo is off: the photo is a part of the profile, and the fold says what shows.

**Ranking row** (`RankingRow`, state `on`, only with the ranking pack), first thing under the tabs, one `Card` row, 56 high, `Icon` `trophy`, chevron right, a tap opens the ranking page. Words: "Ranking: you are 1st of 5"; alone in the list: "Ranking: only you so far"; no own workout in the 30 days: "Ranking: log a workout to get a place"; the pair is not known yet: "Ranking".
**Ranking page** (`ranking`, `RankingPage`): `Screen` title "Ranking", subtitle "Past 30 days", Back. `SegmentedTabs` "Workouts" and "Kg lifted" (or "Lb lifted"), under Kg the line `BOARD_WORDS.kgNote` as today. Rows 56 high: the place (`rankText`: 1st, 2nd, 3rd, 4th), face (40), name, with two branches the branch under it, the number (`valueText`). The own row has the soft accent ground and the name "You". 10 rows; the own place further down stands under them as today: "You: 14th · 6 workouts". Nobody else shares (`count` 0 or 1): "You are the first at Iron House" with "Tell a gym mate". Others share but none of them has a number: "Gym mates show here after their next workout." No own number: `BOARD_WORDS.notListed` or `kgNotListed`. At the end two muted lines: "12 people at Iron House share their workouts." and "Gym mates see new workouts at 10:00 am, 3:00 pm and 10:00 pm." The second one tells two friends why their two phones can show different numbers. A tap on a row opens `person/[id]`, on the own row the own Profile. Pull down asks again.
   - State `off` (only an old link comes here): the switch card, under it "Your past 30 days: 6 workouts, 18,400 kg." The switch turned on here stays on this page and shows the lists. No place and no other person before that.
   - Closed states: the closed card of D2.5, under it the same own line.
   - No internet: the lists of the answer in memory with "No internet. As of 28 Dec, 18:40."; without one "You need internet to see the ranking." and "Try again". Fault: "Couldn't load the ranking." and "Try again".
**Feed** (`FeedPart`, state `on`): under the ranking row the cards start at once. No count, no "My page", no day headings, no line at the end. Only when needed, between the row and the cards: a notice with "Got it", and the no-internet line. `FlatList` with `RefreshControl`; the page opens at the top, and Back returns to the old place.

**Post** (`FeedPost`): face (40), name, under it one muted line: the date from `feedDate`, as on the app's own card in Profile; with two branches the branch stands before the date with a dot between. At the right the menu (three dots, label "More for this post"). From here the words, sizes, colours and spaces of the app's own workout card on Profile (`FeedCardView`; owner, 2 Jan 2027: "designs should match the design system of the software we are building it for"): the workout name in the heading type (h3); over the whole width the shared `StatsRow`, label over number: "Time" "52 min", "Total kg lifted" "4,250" (or "Total lb lifted", task 2.16; "Reps" when nothing was lifted), "Records" "2" (left out when it is 0); then up to 3 lines "3 sets Bench Press (Barbell)" and the muted line "See 9 more exercises". At the right of these lines `BodyMap`, 104 high, in place of the round exercise pictures. The card keeps its box. Facts and words come from `feedCardFacts` (by `postFacts`), so the two cards cannot drift apart. Owner yes for this look on a normal phone (360 x 800, text 1.0, run 53238697572): "Good with feed design" (2 Jan 2027, about 10:03, told by MAIN). It is not his "Preview yes". The short example card: face and name, the workout name, the body at the right, and under them the same `StatsRow`.
Foot (his words of 28 Dec 2026, 20:28, L14: a thumbs up "in similar position like most apps... not a heart"): under a thin line, at the left, a thumbs up (`Icon` `thumbs-up`, 24, touch area 48), filled in the accent colour when the member likes the post; beside it who liked it, or the word "Like" while nobody did. The own post has no thumbs up. On the page of a workout the same row stands without the line. "Liked by Asha R." / "Liked by Asha R. and Rahul S." / "Liked by Asha R. and 2 others"; when the reader is one of them: "Liked by you" / "Liked by you and Asha R." / "Liked by you and 2 others".
**The own post is a normal full card from the first second.** While gym mates do not see it yet, the line under the name says "Gym mates see it at 10:00 pm", or "Gym mates see it tomorrow at 10:00 am", in place of the date. No clock picture, no row at the foot.
A tap on a gym mate's face or name opens that person's page; on the own face or name the member's own Profile tab; on the text the workout page.
**Menu of another member's post**: "Report this post", "Block <name>", "Write to MettleUp". **Own post**: "Hide from the Gym feed" (asks: "Hide this workout? / Gym mates will not see it, and its likes are deleted. It stays in your own app. You can share it again." "Hide", "Cancel"), "Open my workout", "Gym feed settings".
**Likers** (`Sheet`, title "Liked by"): face, name; a tap opens the person's page, on the own name the own Profile.
**Report** (`Sheet`, title "What is wrong with this post?", for a person "What is wrong with this profile?"): four rows "Rude or sexual", "The photo is not okay", "Pretends to be someone else", "Something else". A tap sends, and the title becomes "Report sent" (try-out 53004405123: the thanks stood under the old question). Then "Thank you. We will look at it within 24 hours." with "Block <name> too" and "Done".
**Block** (`ConfirmSheet`): "Block <name>? / You will not see each other in Feed and in the ranking. We do not tell <name>. You can unblock them in Gym feed settings." "Block", "Cancel".

**A gym mate's page** (`person/[id]`, `FeedProfile`): `Screen` with the title "Profile" and Back; at the right only the three dots ("Report this person", "Block <name>", "Write to MettleUp"). Then, with the same parts as `profile.tsx`:
1. `ProfileHead`: photo (76), name, "Workouts", "Streak" (weeks), "Records", the bio under it. The branch, only when there are two, stands on the cards.
2. `HistoryChartCard` with `visitor`: the line graph with the big number, the caption, "Tap a point to see one week", and the chips "Duration", "Kg lifted", "Reps". The range is the plain words "Last 3 months" (no arrow, no button); "See these workouts" and the open-the-point box are off.
3. `MonthHeading` ("December 2026", "3 workouts", the number from `months`) and the workout cards as `FeedCardView`: photo, name, date, workout name, "Time", "Total kg lifted" (F680, task 2.16), "Records", the first 3 exercises with their round pictures, "See 2 more exercises". At the foot the likes and the Like button of the feed card. No share button; the three dots stay.
Hidden on purpose: the link, Today's goal, "Your progress", Calendar, badges, the back-up card, pencil, share, settings. No post yet: the numbers and the graph as always, and in place of the cards one muted line "New workouts will show here."
**A gym mate's workout** (`post/[id]`, `FeedWorkout`), the look of `session/[id].tsx`: the small face and name (a tap opens the person's page), `WorkoutHead` with the workout name and under it the day (never an hour), `WorkoutStats` "Time", "Total kg lifted" (task 2.16), "Sets", "Records" with the labels above the numbers, directly under them the likes and the Like button, then each exercise in `ExerciseSetsCard` with its picture and its sets (W, 1, 2, D). Not shown: body figures, notes, photos, muscle split, RPE. No new call.
The exercise name opens the reader's own page of this exercise when the text has a catalogue key and the app has a present way from the key to that page. Else the name is in the ink colour and is not a button.

**Gym feed settings** (`settings`): opened from the menu of the own card and from Settings, "What my gym can see", row "Gym feed settings" (D3.2). `ToggleRow` "Share my workouts with gym mates" with its caption, `ToggleRow` "Show my photo", `ToggleRow` "Tell me about likes", row "Blocked people".
Off asks: "Stop sharing? / Your posts, likes and photo will be deleted from the feed. You will no longer see your gym mates' workouts or the ranking." "Stop sharing", "Keep sharing". Without the ranking pack the second sentence ends after "workouts".
**Blocked people**: name and "Unblock"; empty: "You have not blocked anybody."
**Edit profile**, only while the feed is on, one small line: "Gym mates see your photo and bio."
**Finished workout** (`finish.tsx`), only when `on` is true, one row: left "In the Gym feed at 10:00 pm" (or "In the Gym feed tomorrow at 10:00 am"), right "Hide". After the tap: "Only you see this workout", "Share it". In the menu of a workout in Profile and on its page (`FeedMenu.tsx`, `session/[id].tsx`): "Hide from the Gym feed", or "Share in the Gym feed" when it is hidden.

## D2.5 Words of the other states
| State | Words | Buttons |
|---|---|---|
| `verify` | "Verify your gym membership to see your gym mates" / "This keeps the feed for real members of your gym." | "Verify with WhatsApp" |
| `not_on_list` | "Your gym's list does not have your number" / "Ask the front desk to add it, or verify another number." | "Verify another number", "Ask the front desk" |
| `shared` | "Another person at your gym has the same number" / "Ask the front desk to give you your own number. Then you can see your gym mates." | "Ask the front desk" |
| `minor` | "Feed is for members aged 18 or older" / "Is your birthday wrong at the gym? Ask the front desk to change it." | "Ask the front desk" |
| `no_plan` | "Feed opens for you when your plan starts" | "Ask the front desk" |
| `ended` | "Your plan ended" / "Renew it to open Feed again." | "Renew my plan" |
| `stopped` | "Your gym has stopped your posts" / "Ask the front desk why, or write to MettleUp." | "Ask the front desk", "Write to MettleUp" |
| `hold` | "Sharing at your gym is paused right now" / "We keep your posts. The front desk can tell you more." | "Ask the front desk", "Stop sharing" (only when it was on) |
| `gym_off` | no tab, no line; an old link to the ranking opens "My gym" | - |
| nobody else shares, in Feed under the ranking row | "You are the first at Iron House" | "Tell a gym mate" (the present share of the gym's join link) |
| others share, but no post of them shows yet, in Feed under the ranking row (and under the own waiting post) | "New workouts show here at 10:00 am, 3:00 pm and 10:00 pm." | - |
| one post only, end of the list | no words | - |
| first load | three `Skeleton` cards | - |
| report or block on something that is gone | "This is no longer in the feed." | "Got it" |
| no internet, posts kept | "No internet. As of 28 Dec, 18:40." | - |
| no internet, nothing kept or older than 3 days | "You need internet to see your gym's feed." | "Try again" |
| fault or slow (15 seconds) | "Couldn't load your gym's feed." | "Try again" |
| switched off without internet | "Your posts will be deleted as soon as your phone is online." | "Got it" |
| post is gone | "This workout is no longer in the feed." | - |
| person is closed | "This member is not in the feed right now." | "Back to the feed" |
| removed by the gym / by MettleUp | "Your gym removed this workout from the feed. It is still in your own app." / "MettleUp removed ..." | "Got it" |
| too many reports | "We have your report." | "Got it" |
| bio refused, on "Edit profile" in place of its small line | "Please change this line. Gym mates will see it." | - |
"Ask the front desk" opens the present message to the gym. "Write to MettleUp" opens the present help page.

The exact words of all screens stand here and in D1.8; the words in the specs give the sense. States that do not apply: signed out (the app needs an account before the Gym tab), two gyms at the same time (the app holds one gym).

## D2.6 Old versions, platforms, watches
An app before this version never calls the new functions, is not in the feed and not in the new ranking; its own tab "Ranking" stays as D3.6 says. A new app with a server that does not have them yet: `member_feed` is missing = no Feed tab, no ranking, no line, no error; asked again at the next start. `member_ranking` missing or `rank` not in the answer = no ranking row. Android and iPhone: no difference in words, order or results; only the system's share page looks different. Watches: no change. A workout finished
on the watch goes through `phoneAfterWorkout`, so the phone makes the post.

## D2.7 The tabs stay in place (F671)
**Cause, proven on 31 Dec 2026:** the tabs stand inside the part that moves, the title "Gym" does not. The page was moved to its end, so the names stood behind the title and only the yellow line was left. It is so in every version since the tabs are there.
**Change:** the gym's logo and name move away as today; the row of tabs stops under the title and stays. A part of the kit does it: `stickyHeaderIndices`.
- "My gym" and "Shop": in the `ScrollView` of `ShopScreen.tsx` the first child is ALWAYS one `View` (logo, loading row, problem line; empty when there is none of these), the second child is the row of tabs: `stickyHeaderIndices={[1]}`. With one tab only there is no second child and no index.
- "Feed": in the `FlatList` of `FeedPart.tsx` the first data row is the tabs, the second is what stands above the posts (`Above`), then the posts. `ListHeaderComponent` is the same first `View`. `stickyHeaderIndices={[1]}`: the head counts as 0.
- Ground: only while it is stuck, the row gets `ScreenGround` (new in `Screen.tsx`: the page's ground with its glow, drawn for this place), as wide as the page, also over the padding at both sides: the shop's filter chips run from edge to edge and would show beside the row. "Stuck" = the scroll offset is at or over the height of the first `View` (`useStickyTabs`).
- The row's own space below (`space.lg`) is a part of the page, not of the stuck row.
- **A tap on another tab** starts that tab at its top: with the head hidden the page stands so that the stuck row is the first thing and the tab's first card is right under it; with the head visible nothing moves. Each tab is a page of its own (`key` = the tab) that starts with this `contentOffset`. A tap on the open tab does nothing, as today.
- "Renew my plan" (`renewRequest`) and pull to refresh work on the same `ScrollView` as today. The keyboard room (`useTypingRoom`) has its own `onScroll`: one handler calls both. It gets `topCover` = the height of the row, so that a field does not come to rest behind the stuck row.
**It can land alone (MAIN, 31 Dec 2026).** Everything but the line "Feed" works on the page of today with its tabs of today ("My gym", "Ranking", "Shop"): `useStickyTabs`, `GymTabsRow.tsx`, `ScreenGround` and `ShopScreen.tsx`. It lands alone only if the feed is not ready for the next app version; MAIN says when. Then the feed's branch joins it and adds only its own list.
Not changed: the exercise page and the two lists of the ranking; their rows of tabs do not get stuck.
Proof: test `gymTabsStay` (renders both lists with a long page: the row's index is in `stickyHeaderIndices`, the first child is a `View` also without a logo) and pictures of each tab with the page at its end, on Android and on iPhone.

# Part 3: the old parts end

## D3.1 The challenge card
Only its place changes (N9). `src/shop/ChallengeCard.tsx` with the present `ChallengeBlock` of `LeaderboardCard.tsx` and its words, under `MembershipCard` in "My gym", for every member of a gym with the ranking pack, with the switch on or off, verified or not: whoever sees the challenge today. Data: as `LeaderboardCard` does it today, `pushBoard('focus')` and `readBoard(link)`, and once more after a send. Without an answer in memory the card reports to `GymReadyGate` (key `challenge`) after its first answer, so it does not push other cards down. No challenge, or ended over 7 days ago = no card and no gap. No internet = as today: the answer in memory, else no card.
**Day totals:** `leaderboardPush.ts`, `leaderboardSync.ts`, `boardDays`, `member_board_push` and `member_board` stay as they are, with one change: the name goes as `false` always (`showName: () => false`).

## D3.2 Settings
"What my gym can see" (`GymSettings.tsx`, `gym-sees.tsx`): the row shows when a gym is joined; `useBoardLive` goes. Its second line: "What your gym's team and gym mates see". On the page the two switches "Show my name on my gym's leaderboard" and "Let my gym mates see my workouts" go. In their place, first in the card:
- state `on` or `off`: `ToggleRow` "Share my workouts with gym mates" with its caption, the same action, busy state and failure words as the switch card, and the same question for off; while on, a row "Gym feed settings" under it;
- a closed state: a row "Share my workouts with gym mates" with the title of the closed state as its second line; a tap opens Feed;
- `gym_off`, `no_list`, under 18, or no answer yet: nothing.
The paragraph `seesIntro`: "Other members see 'A member' unless you switch your name on." becomes "Other members see your name and workouts only if you share with gym mates." The rest of the paragraph, the machine and trainer rows and their conditions stay; the line `notLive` goes.

## D3.3 What goes from the app
Deleted: `LeaderboardCard.tsx`, `useBoardLive.ts`, `useMatesLive.ts`, `mateSync.ts`, `mateQaSample.ts`, `MateProfileScreen.tsx`. Stay: `leaderboard.ts`, `leaderboardPush.ts`, `leaderboardSync.ts` (without `boardIsLive`), `boardWords.ts` (without the words of the old switches), `mateShare.ts` (base of `trainerSync.ts`), and from `mateProfile.ts` only `sharedKg`, `bestSet`, `initialsOf` and their types. `src/app/shop/feed/index.tsx` takes `hasMateStandIn` from `mateQaSample.ts` today: it moves to `feedQaSample.ts` first.
**Once, at the first start of the new version** (`feedOldSwitches.ts`, injected deps): when `showNameOnBoard` or `boardNamePending` is true, the next `member_board_push` goes at once, with the name off; when `shareWorkoutsWithGym` or `mateSharePending` is true, `member_mate_stop`. Only after a "yes" of the server the pref is cleared; a failure tries again at the next start. The four prefs and their setters stay in `phonePrefs.ts` for this; `gymChoicesKept.ts` keeps only the pending marks.
The new switch stays off: nobody is turned on by the app.
A link to `/shop/mate/...` opens the Gym tab. Words on the join screens (`gymFirst.ts:71`, `:95`, `joinQuiet.ts:46`, `boardWords.ts` `joinNote`): "Each day your gym gets 2 numbers: how many workouts you did and the kg you lifted. Other members see your name and workouts only if you share with gym mates." On the terms page (`termsReask.ts:164`) "leaderboard numbers" becomes "daily numbers". "Leave gym" (`leaveSub`) stays.

## D3.4 Panel, website, price page
Page "Challenges", its leaderboard, "Copy this list", "Hide from the leaderboard", packs, website and price line stay (N10). Three texts get true words, in English and in Hinglish:
- `MEMBERS_SEE_LEADERBOARD` (`logic/challenges.ts:568`): "This list is for you and shows all members. In the app, only members who share their workouts see a ranking, and it shows only those who share. It leaves out members you hide here. Older app versions still show the old list."
- `logic/readyChallenges.ts` lines 145, 156, 168: "on the leaderboard in the MettleUp app" becomes "under My gym in the MettleUp app"; "on the leaderboard" in line 168 becomes "in the app".
They change in the panel deploy of step 5, when members have the new version.

## D3.5 Papers, help, store
The same facts in the same words in the privacy notice (English and Hindi), terms, delete-account page and data agreement: the feed is off until the member turns it on; what gym mates and the gym's team see; posts 90 days, reports 180 days with a copy of what was reported; off, leaving and account deletion delete at once; one switch for seeing and sharing, also for the ranking; reports go to the gym and to MettleUp, answered within 24 hours; the photo is
only used if the member says so; 105 days after a plan ends name, photo and line are deleted (15 days of grace, then 90); gym mates see the numbers and the chart of the member's Profile, which also count workouts from before the switch; gym mates never see the hour, they can see that a post is new at 10:00, 15:00 or 22:00; the gym's team gets the day totals as today; other members see a ranking only when they share, with only the names of those who share. Terms: there is no tolerance for abusive content or abusive members;
what may not be posted (abusive, sexual, false, unlawful, another person's name or photo), and that posts can be removed and members stopped. **Files:** the texts live in `docs/legal/privacy.body.html`, `privacy-hi.body.html`, `data-agreement.body.html` and `data-flows.json`, and in `apps/dashboard/public/` as `privacy.html`, `terms.html`,
`delete-account.html`, `data-agreement.html`; both places change in the same commit (legalPages and dataFlows tests). **Who agrees (MAIN, 31 Dec 2026, 19:44):** sharing is a choice, so the yes to the new papers stands at the share switch, and only members who turn it on give it. Under the switch, while it is off, in each of its places: "By turning this on, you agree to our Terms and Privacy notice.", both names are links. The tap is the yes; `member_feed_on` keeps it with `FEED_TERMS_VERSION` (`joinTerms.ts`). `TERMS_AGREED_VERSION` stays at 2026-12-28 with an entry in `docs/legal/no-tick-needed.json`, so nobody gets the page "We've updated our terms" for the feed; all others get one line in What's new and the new date in the papers. Nothing in the papers takes more from a member who does not share: the gym gets the same two numbers, other members see less than before. The sentence that the profile line goes to gym mates becomes true again with the feed.
Store forms: Play "Data safety" and Apple's privacy answers: photo, name, fitness data shared with other members by choice; Apple age questions: "user-generated content: yes", with filter, report, block and contact. Google's content rating form: "users can interact" and "users share content" become yes. The MAIN chat fills them in; the App Store text is `docs/ios/APP-STORE-LISTING.md`; the answers go into a new `docs/launch/GYM-FEED-STORE-FORMS.md`.
Help: `helpArticles.js`: new member article "Feed and ranking: see what your gym mates train" (turn it on, what they see, why your own number can be ahead of what gym mates see, equal numbers, hide one workout, report, block, turn it off; "Older versions of the app have no switch for sharing. Update the app, then turn off sharing in Settings."); the article "What your gym can see, the leaderboard, and leaving a gym" gets the new switch and the new place of the ranking; the owner article "Run a challenge and see the leaderboard" gets one sentence on what members see.

## D3.6 Order of the live steps, and the way back
| # | Live step | Yes needed | Way back |
|---|---|---|---|
| 0 | Database file `<next>_ranking_own_places.sql` (D1.12). It waits for nothing here and can go alone; step 1 needs it | his yes naming the file | its undo file: the two function texts of today |
| 1 | Database file of part 1, at a quiet hour (it waits at most 3 seconds for the lock) | his yes naming the file | the undo block at the end of the file: old texts of the changed functions, both kind checks as before (first delete the rows with the kinds 'feed_report' and 'feed_like'), the seven keep_rules rows, the 4 triggers, the functions, the tables. CI runs it: file, undo, file again. After step 4 dropping the tables deletes posts, so then only the triggers and grants go |
| 2 | HQ, with the report page | his yes | the previous version in Cloudflare |
| 3 | Panel with "Gym feed" and its news | his yes | the same. The page can also be hidden alone: no menu line when `owner_feed` is missing |
| 3b | (MAIN, 1 Jan 2027, 19:19) "Papers and help first": a panel deploy with the 4 legal pages (day 3 January 2027) and the feed's help article, still hidden. It comes BEFORE the test app: the owner turns the switch on under "you agree to our Terms and Privacy notice", and the check of the test app refuses a panel part that is not live. Planned for 2 January after 20:00, in one deploy with the video button (F685) | his yes that names it | the previous version in Cloudflare; the papers then tell nothing of the feed, so the test app is taken back too |
| 4 | App release with parts 2 and 3; before it: What's new, papers live. **Lock (MAIN, 31 Dec 2026):** steps 2 and 3 are live and one test report in the test gym was seen by the desk and in HQ (verify.md); if not, `_feed_live()` becomes `false` before the tag, and the app goes out with the feed hidden | his "release" | the owner of each gym can switch sharing off; `_feed_live()` with `false` hides the Feed tab in every app at its next answer (D1.3) without a new version. Then no member of the new version has a ranking; the challenge stays |
| 5 | On the day the version is in both stores: panel with the three texts of D3.4, its What's new entry, and the help articles (branch `mobile/feed-panel-words`, never on main before that day: each panel deploy from main would show them) | his yes | the previous version |
| 6 | 60 days later, a database file of its own: `_sees_gym_mates` answers `false`. Then `member_board` gives each member the own row and the challenge, `member_mate_board` is empty and `member_mate_profile` says NOT_SHARED, all in the form that old apps read since 0225. `gym_mate_profiles` and `gym_mate_workouts` (0040) are emptied. Task 4.7: its own change, with its own row and its date | his yes | the function texts of before |
**Old app versions until step 6:** the tab "Ranking" as today, with the order of step 0. A member with the new version stands there as "A member": with the day totals while the switch is off, with the numbers of the new ranking while it is on (D1.11). After step 6 the old app shows the own row and the challenge, with no error, because it reads that answer since 30 Dec 2026.
Same files as other work: `CrmApp.tsx`, `whatsNew.ts`, `demoServer.ts` and `showcase.ts` are also changed by "demo-gym-shows-today". That one lands first; this one starts from it.

## Decided, with the reason
- One row in Feed and a page behind it, not a tab (L20) and not a second row of tabs: two rows of tabs over each other are hard to read, and the page has its own two.
- The ranking's numbers of others are counted from the shown posts, not from the day totals of today: those go up at the save, and a number that goes up at 18:40 beside a name tells who is in the gym. The server counts, not the phone: so two waiting posts, a wrong clock or a hidden workout cannot make a wrong number. - The own number comes from the phone, because it must go up at once and nobody else may learn it from the server.
- The old lists stay, but a person who shares counts there as in the new ranking: else the same number in both would give the name away.
- Seven tables, not the member's workout copy: that copy is promised as private. - The whole text of a post in the first answer, so that opening a post needs no call. - Photos in the database: the key decides who reads, a removal works at once, no extra call; look again above 5,000 sharing members.
- The numbers of a profile stand twice, on the person (true now) and on a waiting post (true when it shows): so they never tell of a workout before 10:00, 15:00 or 22:00, and nobody has to write at that minute.
- Ids and versions instead of a "changed since" number: a post that becomes visible later would be missed by any "newer than". - Blocks and stops on the person of the gym's list, not on the app entry. - The feed's switch of a gym acts on all branches, because the feed is one.
- Fixed show times, not "one hour later": somebody who opens the feed again and again would else work out the hour. What stays: morning, midday or evening can be guessed. The papers and the switch card promise "never the hour", nothing more.
- 90 days: a post is news, not a history; the numbers of a profile come from `sum` (D1.10), not from the posts. - No machine test of photos: small photos, known members, report and removal within 24 hours. A store reviewer may ask for more.
