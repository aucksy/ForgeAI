## Owner summary

**What you asked:** "Yes, fix it" (24 Dec 2026), to: Supabase's log reading is over the free limit.

**My view:** fix it now, it is small. Our server reads Supabase's log every 10 minutes to keep the record of who read gym data with the database owner login. Every read counts the whole log again. Reading every 30 minutes should cut a normal day from about 6 GB to about 2 GB, so about 60 GB a month against the free 100 GB.

**What changes for you:**
- A direct read of gym data enters the record within about 32 minutes, not about 12. Gym owners cannot see that record on any screen today (a separate gap, below).
- Nothing is lost: the next read still starts where the last good one stopped.
- If a read fails, the server still tries again every 10 minutes. The failure email can come up to 20 minutes later.
- The check that the record is still switched on stays every 10 minutes.
- One trade: if Supabase ever cuts its log to 1 hour, fewer failed tries fit before a line is lost, and no gap line is written then (that is true today too).
- Members, gym staff and the app see no change.

**Not fixed by this:** 22 and 23 Dec used about 105 GB and 92 GB. This server job cannot explain all of that. The likely cause is people or chats opening Supabase's log and report pages. That is not proven.

**Not proven yet:** that each read costs the same however long a stretch it asks for. The day after it goes live I read the usage page. If a normal day is not under 3 GB, I come back to you.

| Who sees what | |
|---|---|
| Gym owner | No change on screen: direct reads are not shown there today |
| Members, staff, trainers | No change |

| Other side | |
|---|---|
| Someone reads gym data with the owner login | The record has it in about 32 minutes at most on a normal day |
| The reading fails for an hour | You get the same email as today |

**Found while checking, not fixed here:** direct database reads are not drawn in the admin app. That is its own item (F605), handled outside this change.

No new design: nothing on any screen changes. No questions.

## Mentor view
Right problem: yes. Over the limit two months in a row and Supabase closes log access, and this record stops. It is not enforced yet. Simpler way: turn the record off (rejected: it is a privacy record we built on purpose) or buy Supabase Pro at $25 a month (rejected for now: 30 minutes costs nothing). Do not build: a log drain (paid). Family: the only scheduled log reader in the code is this one (searched deploy, apps/hq, scripts, .github, tools, supabase/functions).

## Agreed behaviour (lock)
- The record of owner-login reads keeps working, and he is emailed if it fails for an hour, with a reminder 30 days before the key ends (R-601, 16 Nov 2026, "alert plus 30-day reminder").
- Reads that touched a gym are kept 2 years and offered to that gym's owner (supabase 0097). The admin app list for them was never built.

## Roles and surfaces
HQ server (deploy/hq) only. No app, panel, website, database or message change. Roles: owner, HQ.

## Out of scope
The missing owner list for direct reads; the heavy-day use from log and report pages; log ingest size (94% of 1 GB); moving to another database.

## Gate
Lane: Full (it changes the record of who looked at member data, and its alert)
Chat: d1d0a19b-ae97-402a-89df-c697924edeb1
Source: my find
Critic review: goldfish-critic, 24 Dec 2026, ready after changes; answered in review.md. goldfish-promises, 24 Dec 2026: no new broken promise
No new design: no screen or word changes
Owner yes: "Build it, but just double check with the MetalUp Agents Manager chat once that is managing all these build decisions. I do prefer that you can build it in the chat. I don't mind, but do double check and get that permission from the manager." (24 Dec 2026 15:20)
Manager yes: MettleUp Agents Manager, 24 Dec 2026: build in this chat; land only after land/websites-together is on main
Needs his own yes later: the HQ deploy (NOT GIVEN yet; 25 Dec or later, through the Websites chat)
Preview: no: no change in the Android app
