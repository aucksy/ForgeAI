# Design: pass visits keep their company

Checked against origin/main 44f23300a (23 Dec 2026, migrations up to 0174). Old plan: docs/designs/R-829.md.

## What today's code says (each old claim checked)

| Old claim | Today | Result |
|---|---|---|
| QR, branch desk and door visits are saved with no company | true: member_check_in (0048, edited in place by 0104), branch_check_in_visitor (0031), gate_save_punches (0058, 0111) | fixed by one trigger |
| The panel reads a visit with no company from the member of now | true: passMembers.ts passCompanyOfVisit | fixed by the dated record |
| Switching keeps `passSince`, so all old visits move | true: passFields | fixed |
| A pass member with no `passSince` gets today's date on ANY edit, so old visits vanish | found now; not in the old plan | fixed (same company keeps its first day, also when it is empty) |
| Offline check-in needs no change | true: the visit is stamped at press time and sent as it is | kept |
| Member edits do not work offline | FALSE today: outbox kind `memberEdit` sends only the member's row and compares field by field | the old "also fix today's visit" step would be lost offline; see D7 |
| 0111 is not live, so the door part needs its own migration | no longer matters: a trigger does not touch gate_save_punches | one migration, 0181 |
| "No real members, so old visits can be ignored" (K6) | out of date: real members join by QR since 23 Dec 2026 09:00 IST | old visits are shown honestly (D6), still no fill |
| Import, assistant, HQ change the pass company | none does: import fills blanks without pass fields, the assistant creates members without them, HQ has no edit | no change |
| Members can be merged or moved to another branch | no such feature: a duplicate is only marked; a visitor's visit stays in the home branch | no change |
| "Remove" a member | archive keeps the record and visits; undo of an import deletes the member's row; "remove test member" deletes member and visits | specs cover each |

## Decisions

- **D1. The member's record remembers.** New field `passPast` on the member: a list of `{company, from, to}` (days; `from`
  may be null = from the start). It is written only by the edit form, from facts known at that moment. No database change:
  it sits inside the member's record like `passSince`. At most 40 entries.
- **D2. Reading a visit.** Its own company first. With none: the company the member had on that day (now, then `passPast`
  from newest to oldest), else none. Why: the past no longer depends on today's setting, also before 0181 is live.
- **D3. No third value.** The old plan used null for "not a pass visit". Dropped: the dated record already says it, and an
  older panel reads the data the same way.
- **D4. Today follows, the past is fixed.** When the member's record for a day changes, the visits of that day are
  re-saved to match. A switch changes the record from today on, so only today's visit can change. Why until midnight:
  members scan first and then tell the desk "I moved to cultpass", and a wrong tap is noticed within minutes.
- **D5. Correction.** "Move to cultpass" renames the current period instead of closing it, so the record for its past days
  changes and D4 re-saves those visits. Owner only, by the panel's own right `manageGym` (the server checks that the visit
  matches the member's record; it does not check who asks). This replaces the 9 December "change one visit with a reason,
  logged" rule: whole periods are what goes wrong, and one screen less. For one single day the register already has Undo
  and check in again.
- **D6. Old visits with no company** get nothing written. They count by D2 and the Pass visits page says how many and what
  to do. The Excel file keeps its columns.
- **D7. Offline.** `passCompany`, `passSince` and `passPast` travel in the edit and are merged as ONE unit: the later
  change wins whole. A field this desk did not change is never sent back over another desk's change (today it is: a real
  bug for every field of the form; fixed for all, same cause). The visits of the changed days are worked out again
  from the server's copy at sending time.
- **D8. One trigger on the server** instead of editing four functions. It covers every present and later writer, does not
  copy old function text (0104 and 0111 edited or replaced theirs), and is undone by one line.
- **D9. No fill, no backfill** in 0181.
- **D10. Order.** Panel first, 0181 after his yes. Each works alone, in any order.
- **D11. Same company typed another way** ("Fitpass", "FITPASS") is one company: only the spelling changes.
- **D12. Coming back.** When the new period starts the day after the previous period of the same company ended, the two
  become one again. So unticking and ticking on one day, or switching and switching back, leaves no trace.

Known limits, accepted: a correction covers the current period only (switch back first to reach an earlier one, D12 joins
them); entries a device wrote while 0181 was not live and an old panel page edited the member still follow that old page;
a member with more than 900 visits in one corrected period cannot be saved in one go (three years of daily visits).

## Exact code

### types.ts
```ts
/** R-829: a pass company this member had before, with its first and final day (from null = from the start). */
export interface PassPeriod { company: string; from: DateISO | null; to: DateISO }
// in Member, after passSince:
  /** R-829: earlier pass companies with their days, oldest first (logic/passMembers.ts). Absent or null = none. */
  passPast?: PassPeriod[] | null;
```
The comment above `Visit.passCompany` becomes: "R-829: the pass company this visit counts for, saved when it is made (desk:
data/local.ts; every other way: supabase 0181). Absent = read the member's record for that day (passCompanyOnDay)."

### logic/passMembers.ts
```ts
export const PASS_PAST_MAX = 40;
type PassPart = Pick<Member, 'passCompany' | 'passSince' | 'passPast'>;
const sameCompany = (a: string | null, b: string | null) =>
  a === null || b === null ? a === b : passCompanyKey(a) === passCompanyKey(b);

/** R-829: the pass company this member had on `day`, or null. PURE. */
export function passCompanyOnDay(member: PassPart | undefined, day: DateISO): string | null {
  if (!member) return null;
  const now = passCompanyOf(member);
  if (now && (!member.passSince || day >= member.passSince)) return now;
  const past = Array.isArray(member.passPast) ? member.passPast : [];
  for (let i = past.length - 1; i >= 0; i -= 1) {
    const p = past[i];
    const c = normalizePassCompany(p?.company);
    if (p && c && typeof p.to === 'string' && day <= p.to && (!p.from || day >= p.from)) return c;
  }
  return null;
}

export function passCompanyOfVisit(visit: Pick<Visit, 'visitedOn' | 'passCompany'>, member: PassPart | undefined) {
  return normalizePassCompany(visit.passCompany) ?? passCompanyOnDay(member, visit.visitedOn);
}

export function passFields(on: boolean, company: string, before: PassPart | undefined, today: DateISO, mistake = false):
  { passCompany: string | null; passSince: DateISO | null; passPast?: PassPeriod[] } {
  const name = on ? normalizePassCompany(company) : null;
  const was = before ? passCompanyOf(before) : null;
  const since = before?.passSince ?? null;
  if (was && name && sameCompany(was, name)) return { passCompany: name, passSince: since };
  if (was && mistake) return { passCompany: name, passSince: name ? since : null };
  const past = Array.isArray(before?.passPast) ? before.passPast : [];
  let next = past;
  const yesterday = addDays(today, -1);
  if (was && (!since || since <= yesterday)) next = [...past, { company: was, from: since, to: yesterday }];
  let start: DateISO | null = name ? today : null;
  const tail = next[next.length - 1];
  if (name && tail && tail.to === yesterday && sameCompany(normalizePassCompany(tail.company), name)) {
    start = tail.from;
    next = next.slice(0, -1);
  }
  const out = { passCompany: name, passSince: start };
  return next === past ? out : { ...out, passPast: next.slice(-PASS_PAST_MAX) };
}

/** R-829: the visits to save again because the member's record for their day changed. PURE. */
export function restampVisits(before: Member, after: Member, visits: readonly Visit[]): Visit[] {
  const out: Visit[] = [];
  for (const v of visits) {
    if (v.memberId !== after.id) continue;
    const was = passCompanyOnDay(before, v.visitedOn);
    const now = passCompanyOnDay(after, v.visitedOn);
    if (sameCompany(was, now)) continue;
    const own = normalizePassCompany(v.passCompany);
    if (own && !sameCompany(own, was)) continue;
    if (!own && !now) continue;
    const next: Visit = { ...v };
    if (now) next.passCompany = now;
    else delete next.passCompany;
    out.push(next);
  }
  return out;
}

/** R-829: days before today counted for the member's current pass company since it began. PURE. */
export function earlierPassVisits(member: Member, visits: readonly Visit[], today: DateISO): number {
  const c = passCompanyOf(member);
  if (!c) return 0;
  return passVisitLines([member], visits.filter((v) => v.memberId === member.id)).filter(
    (l) => l.visit.visitedOn < today && (!member.passSince || l.visit.visitedOn >= member.passSince) && sameCompany(l.company, c),
  ).length;
}

/** R-829: how many of a month's lines have no company of their own. PURE. */
export const unsavedCompanyCount = (lines: readonly PassVisitLine[], month: string): number =>
  lines.filter((l) => monthOfDay(l.visit.visitedOn) === month && !normalizePassCompany(l.visit.passCompany)).length;
```
`passVisitLines` keeps one line per member per day: before its `return`, keep for each `memberId|visitedOn` the line with
the smallest `checkedInAt`; on equal times the line whose visit has its own company; then sort as now. `addDays` is imported
from './dates', `PassPeriod` from '../types'.

### data/local.ts
In `updateMember`, first line after the not-found check: `const before = { ...member };`. After `Object.assign(...)`:
```ts
if ('passCompany' in patch) {
  const again = new Map(restampVisits(before, member, db.visits).map((v) => [v.id, v]));
  if (again.size > 0) db.visits = db.visits.map((v) => again.get(v.id) ?? v);
}
```
In `checkIn`: `const pass = passCompanyOf(member);` becomes `const pass = passCompanyOnDay(member, day);`.

### data/outbox.ts, replayRecords, case 'memberEdit' (the branch with item.baseValues)
```ts
const PASS_KEYS = ['passCompany', 'passSince', 'passPast'];
// first line inside the existing for loop:
if (PASS_KEYS.includes(k) || same(ours, item.baseValues[k])) continue;
// after the loop, before `if (changes === 0)`:
const row = s as unknown as Record<string, unknown>;
const mine = patch as Record<string, unknown>;
const inPatch = PASS_KEYS.filter((k) => k in mine);
const weChanged = inPatch.some((k) => !same(mine[k], item.baseValues![k]));
const theyChanged = inPatch.some((k) => !same(row[k], item.baseValues![k]));
if (weChanged && inPatch.some((k) => !same(row[k], mine[k]))) {
  if (!theyChanged || item.at >= s.updatedAt) {
    for (const k of inPatch) out[k] = mine[k];
    changes += 1;
    if (theyChanged) clash = 'ours';
  } else if (clash !== 'ours') clash = 'theirs';
}
```
The final return of the case becomes
`{ records: [rec('member', merged), ...restampVisits(s, merged, server.visits).map((v) => rec('visit', v))], ...(note ? { note } : {}) }`.

### supabase/migrations/0181_visit_pass_company.sql (body; header in the style of 0174)
```sql
set lock_timeout = '3s';

create or replace function public._pass_company_key(p text) returns text
  language sql immutable set search_path = public as $$
  select coalesce(nullif(regexp_replace(lower(p), '[^a-z0-9]', '', 'g'), ''), nullif(lower(btrim(p)), ''))
$$;

-- The pass company a member's record shows for a day (panel: logic/passMembers.ts passCompanyOnDay). Null = none.
create or replace function public._pass_company_on(p_member jsonb, p_day text) returns text
  language plpgsql stable set search_path = public as $$
declare
  cur text := public._pass_company(p_member);
  since text := nullif(p_member->>'passSince', '');
  today_s text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  e jsonb; c text;
begin
  -- A desk computer with a wrong date: a first day in the future counts as today.
  if since > today_s then since := today_s; end if;
  if cur is not null and (since is null or p_day >= since) then return cur; end if;
  if jsonb_typeof(p_member->'passPast') is distinct from 'array' then return null; end if;
  for e in select t.x from jsonb_array_elements(p_member->'passPast') with ordinality as t(x, n) order by t.n desc loop
    c := public._pass_company(jsonb_build_object('passCompany', e->>'company'));
    if c is not null and coalesce(e->>'to', '') >= p_day and coalesce(e->>'from', '') <= p_day then return c; end if;
  end loop;
  return null;
end $$;

create or replace function public._visit_pass_company() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  given text; saved text; rec text; m jsonb; found_m boolean; name text;
  day text := coalesce(new.data->>'visitedOn', '');
  today_s text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
begin
  if jsonb_typeof(new.data) is distinct from 'object' then return new; end if;
  -- A save of a visit that is already there comes here twice (insert, then update): the update decides.
  if tg_op = 'INSERT' and exists (select 1 from public.crm_records x where x.gym_id = new.gym_id and x.kind = 'visit'
                                     and x.id = new.id and not x.deleted) then
    return new;
  end if;
  given := public._pass_company(new.data);
  select r.data into m from public.crm_records r
   where r.gym_id = new.gym_id and r.kind = 'member' and r.id = new.data->>'memberId' and not r.deleted;
  found_m := found;
  rec := case when found_m then public._pass_company_on(m, day) end;
  if tg_op = 'INSERT' or old.deleted then
    name := coalesce(given, rec);
  else
    saved := public._pass_company(old.data);
    if not found_m then name := saved;
    elsif public._pass_company_key(given) is not distinct from public._pass_company_key(rec) then name := given;
    elsif day >= today_s then name := rec;
    else name := saved;
    end if;
  end if;
  if name is null then new.data := new.data - 'passCompany';
  else new.data := new.data || jsonb_build_object('passCompany', name);
  end if;
  return new;
end $$;

drop trigger if exists crm_records_visit_pass on public.crm_records;
create trigger crm_records_visit_pass before insert or update on public.crm_records
  for each row when (new.kind = 'visit' and not new.deleted)
  execute function public._visit_pass_company();

revoke all on function public._pass_company_key(text) from public, anon, authenticated;
revoke all on function public._pass_company_on(jsonb, text) from public, anon, authenticated;
revoke all on function public._visit_pass_company() from public, anon, authenticated;
```
Undo (in the header): `drop trigger if exists crm_records_visit_pass on public.crm_records; drop function public._visit_pass_company(); drop function public._pass_company_on(jsonb, text); drop function public._pass_company_key(text);`
In one save the member's row is sent before the visits (cloud.ts COLLECTIONS order), so the trigger reads the new record.

## Words (final; {old}, {new}, {name}, {n} filled in)

| Where | English | Hinglish |
|---|---|---|
| Edit form, group name (owner) | Earlier visits | Pehle ki visits |
| Option 1 | Keep with {old} | {old} ke saath rakhein |
| Option 2, company changed | Move to {new} | {new} mein le jayein |
| Option 2, unticked | Stop counting them | Inhe ginna band karein |
| Line, keep, company changed, 1 visit | {name} has 1 earlier {old} visit. It stays with {old}. {new} counts from today. | {name} ki 1 purani {old} visit hai. Woh {old} ke saath rahegi. {new} aaj se ginega. |
| Line, keep, company changed, more | {name} has {n} earlier {old} visits. They stay with {old}. {new} counts from today. | {name} ki {n} purani {old} visits hain. Woh {old} ke saath rahengi. {new} aaj se ginega. |
| Line, keep, unticked, 1 visit | {name} has 1 earlier {old} visit. It stays with {old}. New visits are normal visits. | {name} ki 1 purani {old} visit hai. Woh {old} ke saath rahegi. Nayi visits normal visits hongi. |
| Line, keep, unticked, more | {name} has {n} earlier {old} visits. They stay with {old}. New visits are normal visits. | {name} ki {n} purani {old} visits hain. Woh {old} ke saath rahengi. Nayi visits normal visits hongi. |
| Line, move | Pick this only if {old} was a mistake. Earlier visits counted: {n}. They all move to {new}. | Yeh tabhi chunein jab {old} galti se chuna gaya tha. Purani visits: {n}. Sab {new} mein chali jayengi. |
| Line, stop | Pick this only if {old} was a mistake. Earlier visits counted: {n}. None of them stays a pass visit. | Yeh tabhi chunein jab {old} galti se chuna gaya tha. Purani visits: {n}. Inme se koi pass visit nahi rahegi. |
| Extra line for the desk and trainers | If {old} was a mistake, the owner can correct these visits on this page. | Agar {old} galti se chuna gaya tha, to owner isi page par yeh visits theek kar sakte hain. |
| Pass visits page, 1 visit | 1 of these visits was saved without a pass company. We count it for the company on the member’s page, so match it with the company’s statement. | Inme se 1 visit bina pass company ke save hui thi. Hum use member ke page wali company mein ginte hain, isliye use company ke statement se milayein. |
| Pass visits page, more | {n} of these visits were saved without a pass company. We count them for the company on the member’s page, so match them with the company’s statement. | Inme se {n} visits bina pass company ke save hui thi. Hum unhe member ke page wali company mein ginte hain, isliye unhe company ke statement se milayein. |
| What's new 1 | Under “Visits > Pass visits”, a member’s past visits now stay with the pass company they were made for. If you change or remove their pass company later, their past visits do not move, so you claim money from the right company. | the panel's What's new is English today: no Hinglish line |
| What's new 2 | Did someone pick the wrong pass company? Open the member, tap “Edit”, pick the right one, and then “Move to” under “Earlier visits”. | as above |
| Help article, added at the end of `pass-members` | If you change or remove a member’s pass company, their earlier visits stay with the old company, and today’s visit follows the change. If the old company was a mistake, the owner can pick "Move to" under "Earlier visits" on the same form. For one wrong day, open Visits, pick the day, tap "Undo" and check them in again. | none: help articles are English |

Before and after: the edit form had no line about earlier visits; the Pass visits page had no line about visits without a
company. All other words stay.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| logic/passMembers.ts | renewals and dues numbers, at-risk list, membership state, assistant answers, door machine list | still works: renewals, dues and the at-risk list leave pass members out; still works: the assistant and the door machine list (membership state unchanged) | test/crm/passMembers.test.ts, assistant tests, machines/entryMachineAdmin.test.ts |
| data/local.ts updateMember | archive and restore, import fills, app-number card, duplicate mark | still works: import fills blank details; scenario "The member is archived and restored" (app-number card and duplicate mark send no pass fields) | test/crm/local.test.ts, r978Parity.test.ts |
| data/local.ts checkIn | register, member page button, phone-link card, offline check-in | still works: undo a check-in and check in again (register, member page, phone-link card); still works: an offline check-in is sent once | test/crm/checkin.test.ts, offlineDesk.test.ts |
| data/outbox.ts member edit | offline waiting list, two-desk clash line, other form fields | scenarios "Only the phone number was changed without internet" and "Two devices change the company" (waiting list, clash line, every form field) | test/crm/offlineDesk.test.ts, e2e/offline3.spec.mjs |
| MemberFormSheet.tsx pass part | add member steps, add from an enquiry, form in the approve flow | scenario "No earlier visits": add member steps, enquiry and approve forms show nothing extra | test/crm/r978OneForm.test.ts, e2e/pass.spec.mjs, e2e/r978-uat.spec.mjs |
| Pass visits table, people, Excel | owner's monthly match, member tile, Visits tab button | scenario "QR and desk on the same day" (the monthly match: table, people, Excel file and tile agree); the Visits button stays after the final pass member is unticked | test/crm/passMembers.test.ts, e2e/pass.spec.mjs |
| 0181 trigger on visit rows | QR check-in, branch desk, door machine, panel save, undo an import, remove test member, nightly backup, busy hours, door clean-up | scenario "The four ways a visit is made" (QR check-in, branch desk, door machine, panel save); still works: undo an import; still works: remove a test member; still works: the nightly backup and the busy-hours chart (door clean-up deletes rows, which the trigger skips) | supabase/tests/0181_visit_pass_company.sql plus the existing 0015, 0031, 0039, 0048, 0058, 0091, 0104, 0111, 0132, 0135 tests in the same CI run |
| Help article pass-members | help search, help assistant answers | scenario "still works: the assistant" also covers the help search reading the longer article | deploy/panel/helpArticles.test.mjs |
| Member app Gym tab | FITPASS member card, bring a friend, ask a trainer | still works: the member app says "FITPASS member" (friend and trainer cards read the same unchanged answer) | supabase/tests/0055_pass_members.sql |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Owner, company changed, earlier visits exist | the keep line and two buttons, "Keep with FITPASS" picked | keep or move, then Save |
| Owner, pass unticked, earlier visits exist | the keep line, "Keep with FITPASS" and "Stop counting them" | keep or stop counting, then Save |
| Front desk or trainer, same edit | the keep line and the line about the owner | Save; earlier visits stay |
| Anyone, no earlier visits or same company | the form as before | Save |
| Owner on Pass visits, some visits without a company | one line with the number under the table | match them, download the file |
| Member | nothing new | as before |
| HQ | nothing new | as before |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Desk changes or unticks a pass | owner and desk on other devices | new company on the member's page; past counts unmoved | the open panel refreshes itself | 15 seconds |
| Owner moves earlier visits | owner and desk on other devices | new counts on Pass visits | the open panel refreshes itself | 15 seconds |
| Pass member scans the QR | desk and owner | register row with "FITPASS visit" | the open panel refreshes itself | 15 seconds |
| Edit made without internet | the server and other devices | nothing until it is sent | the "Waiting to send" bar on that desk | 15 seconds after the internet is back |
| Member is not told | none | the member app shows "FITPASS member" or the new company | when the Gym tab is opened | 5 seconds after opening |

A panel in the background refreshes when it comes to the front.

## User states

| State | Applies | What happens |
|---|---|---|
| New pass member | yes | first day = today; nothing extra on the form |
| Steady, changed later, stopped, came back | yes | one scenario each |
| Archived, removed | yes | visits stay; a removed member's visits need their own company to stay |
| Offline, slow network, app closed mid-save | yes | offline edit scenarios; a save with no answer is retried with the same id as today |
| Second device, older panel page left open | yes | "Two devices", "An old panel page is still open" |
| Owner, desk, trainer | yes | table above |
| Visitor from another branch | yes | company from the home branch |
| Gym paused, gym kept only in the browser | yes | refused as today; a browser gym works by the dated record alone |
| Midnight, month end, wrong desk clock | yes | India day; a future first day counts as today on the server |
| Signed out, unverified, request pending, plan expired, no gym | no | these are member-app states; this change is on the desk's records |

## Sources of truth

- What a visit counts for: the visit itself, else the member's dated record. The member's record: `passCompany`, `passSince`
  (now) and `passPast` (before). Both live in the gym's records; each panel holds a copy and refreshes every 15 seconds.
- Personal data: the same fact as today (which pass company a member uses) with its days. The visit row gains the company
  name only. No new reader, nothing sent to a pass company. docs/legal/data-flows.json gets the field names.

## Android and iPhone

None: no member-app file. The panel is a web page; its pictures are taken at 360 and 1280 wide.

## Risks

- A trigger on the busiest table. It fires for visits only, does one read by key, and its test runs with the whole
  database set. If it ever fails, a check-in fails: so it raises nothing and reads only text that may be missing.
- The correction is by owner right in the panel, not on the server. A desk person with a tampered browser can already edit
  any member today; the server still refuses a company the member's record does not show.
- Two desks edit the pass within the same minute online: the existing "someone else saved" retry re-reads first.
