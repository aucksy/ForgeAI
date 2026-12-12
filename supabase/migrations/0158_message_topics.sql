-- R-1008 (owner, 12 Dec 2026, "yes to all 5"): members pick WHAT their message is about, not who reads it.
-- File only: NOT applied until the owner says yes. Re-runnable. Test: supabase/tests/0158_message_topics.sql (CI runs
-- it after every migration). The app copies of the table (apps/mobile/src/shop/talkTopics.ts and
-- apps/dashboard/src/crm/logic/talkTopics.ts) are checked against _talk_readers below by their tests.
--
-- WHAT CHANGES. "Message your gym" gets a topic (8 keys): workout (My workout), trainer (A trainer), desk_staff (Front
-- desk staff), cleanliness, machines, fees (Fees and payments), timings, other (Something else). The gym's fixed table
-- (_talk_readers, the only server copy) says who reads each kind and topic:
--   My workout: trainers + owner (every kind; a question may name one trainer: that trainer + owner).
--   A trainer, Front desk staff: a question desk + owner; feedback and a complaint the owner only.
--   Cleanliness, Machines, Fees, Timings: desk + owner.  Something else: desk + owner, a complaint the owner only.
-- "Owner" = 0069's owner (an owner key, or role 'owner', even if ticked Trainer). "Desk" = signed-in staff NOT ticked
-- Trainer (0087). "Trainers" = staff ticked Trainer (0050). Who is alerted = who reads (the owner too).
-- A thread with no topic (every member app released before this change) keeps 0096 word for word.
--
-- No new alert type: topic messages keep member_question / member_feedback / member_complaint, so an older admin
-- panel still lists them. The alert stores its audience from the table ('owner', 'desk' or 'trainers'), so it stays
-- right after the thread is deleted (180 days, or the member leaves); never 'all' for a topic.
--
-- Functions (CREATE OR REPLACE, same names and arguments): _talk_visible, _talk_member_row, _talk_gym_row (+ 'topic'),
-- _alert_visible (0127 + topics), _alert_talk_line (0096 + topics), owner_talk_list (0137; the feedback flag follows the
-- table), owner_alert_list (0098 + topic, from, preview). New: _talk_readers, _alert_preview, member_talk_topics,
-- member_talk_send_topic. member_talk_send and member_talk_send_to are not changed (old phones).
-- Undo: run 0096's _talk_member_row and _talk_gym_row, 0127's _alert_visible, 0096's _alert_talk_line and
-- _talk_visible, 0137's owner_talk_list and 0098's owner_alert_list again; drop the four new functions; drop the column.
--
-- WHO MAY CALL (both check the member key first):
--   member_talk_topics(key)   {ok, topics: true, mine, trainers}  (member_talk_choices plus the new app's probe)
--   member_talk_send_topic(key, kind, anonymous, text, topic, staff, once)
--                             {ok, thread} or {ok, again, thread}; INVALID, NOT_TRAINER, ANON_FEEDBACK_ONLY, TOO_MANY,
--                             SUSPENDED, BAD_KEY

set lock_timeout = '3s';

-- ------------------------------------------------------------------ the topic
alter table public.gym_talk_threads add column if not exists topic text;
alter table public.gym_talk_threads drop constraint if exists gym_talk_topic;
alter table public.gym_talk_threads add constraint gym_talk_topic
  check (topic is null or topic in ('workout', 'trainer', 'desk_staff', 'cleanliness', 'machines', 'fees', 'timings', 'other'));
-- With a topic, a recipient only for a My workout question to one trainer by name.
alter table public.gym_talk_threads drop constraint if exists gym_talk_topic_to;
alter table public.gym_talk_threads add constraint gym_talk_topic_to
  check (topic is null or to_who is null or (to_who = 'trainer' and topic = 'workout' and kind = 'question'));

-- ------------------------------------------------------------------ the table (one cell per line; the only server copy)
create or replace function public._talk_readers(p_kind text, p_topic text) returns text[]
  language sql immutable set search_path = public as $$
  select coalesce((select c.r from (values
    ('question', 'workout', array['owner', 'trainers']),
    ('question', 'trainer', array['owner', 'desk']),
    ('question', 'desk_staff', array['owner', 'desk']),
    ('question', 'cleanliness', array['owner', 'desk']),
    ('question', 'machines', array['owner', 'desk']),
    ('question', 'fees', array['owner', 'desk']),
    ('question', 'timings', array['owner', 'desk']),
    ('question', 'other', array['owner', 'desk']),
    ('feedback', 'workout', array['owner', 'trainers']),
    ('feedback', 'trainer', array['owner']),
    ('feedback', 'desk_staff', array['owner']),
    ('feedback', 'cleanliness', array['owner', 'desk']),
    ('feedback', 'machines', array['owner', 'desk']),
    ('feedback', 'fees', array['owner', 'desk']),
    ('feedback', 'timings', array['owner', 'desk']),
    ('feedback', 'other', array['owner', 'desk']),
    ('complaint', 'workout', array['owner', 'trainers']),
    ('complaint', 'trainer', array['owner']),
    ('complaint', 'desk_staff', array['owner']),
    ('complaint', 'cleanliness', array['owner', 'desk']),
    ('complaint', 'machines', array['owner', 'desk']),
    ('complaint', 'fees', array['owner', 'desk']),
    ('complaint', 'timings', array['owner', 'desk']),
    ('complaint', 'other', array['owner'])
  ) c(k, t, r) where c.k = p_kind and c.t = p_topic), array['owner'])
$$;

-- ------------------------------------------------------------------ who sees a message
-- Topic set: the owner always; a trainer when the table says trainers (and, for a question to one trainer by name,
-- only that trainer); anyone else when the table says desk. No topic: 0096 word for word.
create or replace function public._talk_visible(v jsonb, t public.gym_talk_threads) returns boolean
  language sql stable set search_path = public as $$
  select coalesce(t.gym_id = (v->>'gym')::uuid and (
           coalesce((v->>'owner')::boolean, false)
           or case
                when t.topic is not null then
                  case when coalesce((v->>'trainer')::boolean, false)
                       then 'trainers' = any(public._talk_readers(t.kind, t.topic))
                            and (t.to_staff is null or t.to_staff = nullif(v->>'staff', '')::uuid)
                       else 'desk' = any(public._talk_readers(t.kind, t.topic)) end
                else case t.to_who
                       when 'owner' then false
                       when 'desk' then not coalesce((v->>'trainer')::boolean, false)
                       when 'trainer' then t.to_staff is not null and t.to_staff = nullif(v->>'staff', '')::uuid
                       else t.kind = 'question'
                            or (t.kind = 'feedback' and not coalesce((v->>'trainer')::boolean, false))
                     end
              end), false)
$$;

-- What the member sees of one thread (0096, plus the topic).
create or replace function public._talk_member_row(t public.gym_talk_threads) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.thread_id,
    'kind', t.kind,
    'anonymous', t.anonymous,
    'createdAt', public._tq_ms(t.created_at),
    'lastAt', public._tq_ms(t.last_at),
    'done', t.done_at is not null,
    'seenByGym', t.last_from = 'member' and t.gym_seen_at is not null and t.gym_seen_at >= t.last_at,
    'unread', public._talk_unread(t),
    'to', t.to_who,
    'toName', case when t.to_who = 'trainer' then t.to_name end,
    'topic', t.topic,
    'messages', public._talk_lines(t.thread_id, false))
$$;

-- What the gym sees of one thread (0096, plus the topic).
create or replace function public._talk_gym_row(t public.gym_talk_threads) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.thread_id,
    'kind', t.kind,
    'anonymous', t.anonymous,
    'appId', case when t.anonymous then null else t.member_id end,
    'memberId', case when t.anonymous or r.id is null then null else t.roster_id end,
    'name', case when t.anonymous then null else coalesce(nullif(btrim(r.data->>'fullName'), ''), m.name, 'A member') end,
    'phone', case when t.anonymous or r.id is null then null else r.data->>'phone' end,
    'createdAt', public._tq_ms(t.created_at),
    'lastAt', public._tq_ms(t.last_at),
    'lastFrom', t.last_from,
    'waiting', t.done_at is null and t.last_from = 'member',
    'done', t.done_at is not null,
    'doneAt', public._tq_ms(t.done_at),
    'doneBy', t.done_by_name,
    'readByMember', t.last_from = 'gym' and t.member_seen_at is not null and t.member_seen_at >= t.last_at,
    'to', t.to_who,
    'toName', case when t.to_who = 'trainer' then t.to_name end,
    'toStaff', case when t.to_who = 'trainer' then t.to_staff end,
    'topic', t.topic,
    'messages', public._talk_lines(t.thread_id, true))
  from public.gym_members m
  left join public.crm_records r on r.gym_id = t.gym_id and r.kind = 'member' and r.id = t.roster_id and not r.deleted
  where m.member_id = t.member_id
$$;

-- ------------------------------------------------------------------ the audience values
-- 'desk' = the owner and staff not ticked Trainer; 'trainers' = the owner and staff ticked Trainer (as 0126 added 'dues').
do $$
declare c record; done boolean := false;
begin
  for c in select conname, pg_get_constraintdef(oid) as def from pg_constraint
            where conrelid = 'public.gym_alerts'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%audience%' loop
    if position('''trainers''' in c.def) = 0 then
      execute format('alter table public.gym_alerts drop constraint %I', c.conname);
      execute format('alter table public.gym_alerts add constraint %I %s', c.conname,
                     regexp_replace(c.def, '\](\)+)\s*$', ', ''desk''::text, ''trainers''::text]\1'));
    end if;
    done := true;
  end loop;
  if not done then raise exception '0158: the audience rule was not found'; end if;
end $$;

-- ------------------------------------------------------------------ the gym's alerts
-- May this viewer see this alert? 0127 word for word, plus topics: a message with a topic follows _talk_visible
-- (BEFORE the "no feedback or complaint to trainers" line, so trainers get My workout ones); once the thread is gone,
-- its saved audience alone ('owner', 'desk' or 'trainers') decides.
create or replace function public._alert_visible(v jsonb, a public.gym_alerts) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare q public.trainer_questions; t public.gym_talk_threads;
begin
  if v is null or a.gym_id is distinct from (v->>'gym')::uuid then return false; end if;
  if a.kind in ('member_question', 'member_feedback', 'member_complaint') then
    if a.ref_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      select * into t from public.gym_talk_threads where thread_id = a.ref_id::uuid;
    end if;
    if t.thread_id is not null and t.topic is not null then
      return public._talk_visible(v, t);
    end if;
    if a.audience in ('desk', 'trainers') then
      return coalesce((v->>'owner')::boolean, false)
          or (a.audience = 'desk') <> coalesce((v->>'trainer')::boolean, false);
    end if;
    if a.kind in ('member_feedback', 'member_complaint') and not coalesce((v->>'owner')::boolean, false)
       and coalesce((v->>'trainer')::boolean, false) then
      return false;
    end if;
    if t.thread_id is not null and t.to_who is not null then
      if t.to_who = 'trainer' then
        return t.to_staff is not null and t.to_staff = nullif(v->>'staff', '')::uuid;
      end if;
      return public._talk_visible(v, t);
    end if;
  end if;
  if a.audience = 'all' then return true; end if;
  if a.audience = 'owner' then return coalesce((v->>'owner')::boolean, false); end if;
  if a.audience = 'dues' then return true; end if;
  if a.audience in ('desk', 'trainers') then
    return coalesce((v->>'owner')::boolean, false)
        or (a.audience = 'desk') <> coalesce((v->>'trainer')::boolean, false);
  end if;
  if a.audience = 'question' then
    if not (coalesce((v->>'owner')::boolean, false) or coalesce((v->>'trainer')::boolean, false)) then return false; end if;
    select * into q from public.trainer_questions where question_id = a.ref_id::uuid;
    return q.question_id is not null and public._tq_visible(v, q);
  end if;
  return false;
exception when others then
  return false;
end $$;

-- A member's line in "Message your gym" (0096, plus topics). With a topic the audience comes from the table cell
-- ('owner' for a question to one trainer by name: the trainer's alert comes from the thread while it exists) and the
-- line names the kind and the topic, never the message text. No topic: 0096 exactly.
create or replace function public._alert_talk_line() returns trigger
  language plpgsql security definer set search_path = public as $$
declare t public.gym_talk_threads; who text; first boolean; k text; aud text; rd text[];
begin
  if new.from_gym then return new; end if;
  select * into t from public.gym_talk_threads where thread_id = new.thread_id;
  if t.thread_id is null then return new; end if;
  first := not exists (select 1 from public.gym_talk_messages x where x.thread_id = new.thread_id and x.msg_id <> new.msg_id);
  who := case when t.anonymous then null else public._alert_member_name(t.gym_id, t.roster_id, t.member_id) end;
  k := case t.kind when 'complaint' then 'member_complaint' when 'feedback' then 'member_feedback' else 'member_question' end;
  if t.topic is not null then
    rd := public._talk_readers(t.kind, t.topic);
    aud := case
             when t.to_who = 'trainer' then 'owner'
             when 'trainers' = any(rd) then 'trainers'
             when 'desk' = any(rd) then 'desk'
             else 'owner'
           end;
    perform public._alert(t.gym_id, k, t.thread_id::text, 'talk:' || new.msg_id, aud,
      t.kind = 'complaint',
      case
        when not first then format('%s replied in Member messages. Open it to read the reply.', coalesce(who, 'A member (name hidden)'))
        when t.to_who = 'trainer' then format('%s sent you a question about their workout. Open Member messages to reply.', who)
        else format('%s sent %s about %s. Open Member messages to %s.',
               coalesce(who, 'A member (name hidden)'),
               case t.kind when 'complaint' then 'a complaint' when 'feedback' then 'feedback' else 'a question' end,
               case t.topic
                 when 'workout' then 'their workout'
                 when 'trainer' then 'a trainer'
                 when 'desk_staff' then 'the front desk staff'
                 when 'fees' then 'fees and payments'
                 when 'other' then 'something else'
                 else t.topic
               end,
               case t.kind when 'question' then 'reply' else 'read it' end)
      end,
      '/member-messages');
    return new;
  end if;
  aud := case
           when t.to_who in ('owner', 'trainer') then 'owner'
           when t.to_who = 'desk' then 'all'
           when t.kind = 'complaint' then 'owner'
           else 'all'
         end;
  perform public._alert(t.gym_id, k, t.thread_id::text, 'talk:' || new.msg_id, aud,
    t.kind = 'complaint',
    case
      when not first then format('%s replied in Member messages. Open it to read the reply.', coalesce(who, 'A member'))
      when t.to_who = 'trainer' then format('%s sent you a question. Open Member messages to reply.', who)
      when t.kind = 'complaint' then format('%s sent your gym a complaint. Open Member messages to read it.', who)
      when t.kind = 'feedback' and t.anonymous then 'A member sent your gym feedback without their name. Open Member messages to read it.'
      when t.kind = 'feedback' then format('%s sent your gym feedback. Open Member messages to read it.', who)
      else format('%s sent your gym a question. Open Member messages to reply.', who)
    end,
    '/member-messages');
  return new;
exception when others then
  raise warning 'alert for member message % not made: %', new.msg_id, sqlerrm;
  return new;
end $$;

-- The bell row's extra words for a member message: topic, who sent it, and the first 80 characters of the member's
-- first line. Built when the bell is read (never stored on the alert, so the push cannot carry it and a deleted
-- thread takes it along). Only called for alerts the viewer may see. '{}' for anything else.
create or replace function public._alert_preview(a public.gym_alerts) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare t public.gym_talk_threads; body text;
begin
  if a.kind not in ('member_question', 'member_feedback', 'member_complaint')
     or a.ref_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return '{}'::jsonb;
  end if;
  select * into t from public.gym_talk_threads where thread_id = a.ref_id::uuid and gym_id = a.gym_id;
  if t.thread_id is null then return '{}'::jsonb; end if;
  select x.body into body from public.gym_talk_messages x
   where x.thread_id = t.thread_id and not x.from_gym order by x.created_at, x.seq limit 1;
  return jsonb_build_object('topic', t.topic,
    'from', case when t.anonymous then 'A member (name hidden)'
                 else public._alert_member_name(t.gym_id, t.roster_id, t.member_id) end,
    'preview', left(regexp_replace(btrim(coalesce(body, '')), '\s+', ' ', 'g'), 80));
exception when others then
  return '{}'::jsonb;
end $$;

-- This person's bell (0098 word for word, plus _alert_preview on each member message).
create or replace function public.owner_alert_list(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  v jsonb := public._alert_viewer(g, st.staff_id);
  rd text := public._alert_reader(st.staff_id);
  res jsonb;
begin
  with mine as (
    select a, r.read_at, r.opened_at, r.removed_at, public._alert_needs(a.kind, a.route) as needs
      from public.gym_alerts a
      left join public.gym_alert_reads r on r.alert_id = a.alert_id and r.reader = rd
     where a.gym_id = g and a.kind <> 'test_alert' and a.created_at > now() - interval '30 days'
       and public._alert_visible(v, a)
  ), placed as (
    select m.*,
      case when m.needs = 'action' then
             case when (m.a).handled_at is not null then 'done' when m.removed_at is not null then 'removed' end
           else
             case when m.opened_at is not null then 'opened' when m.removed_at is not null then 'removed'
                  when (m.a).created_at <= now() - interval '7 days' then 'old' end
      end as left_how,
      (m.a).read_by_all or m.read_at is not null as is_read
      from mine m
  ), timed as (
    select p.*,
      case p.left_how when 'done' then (p.a).handled_at when 'opened' then p.opened_at when 'removed' then p.removed_at
                      when 'old' then (p.a).created_at + interval '7 days' end as left_at
      from placed p
  )
  select jsonb_build_object('ok', true, 'now', floor(extract(epoch from now()) * 1000)::bigint,
    'count', (select count(*) from timed t where t.left_how is null and (t.needs = 'action' or not t.is_read)),
    'newCount', (select count(*) from timed t where t.left_how is null and not t.is_read),
    'open', coalesce((select jsonb_agg(x.j order by x.at desc, x.id) from (
        select public._alert_json(t.a) || public._alert_preview(t.a) || jsonb_build_object('needs', t.needs, 'read', t.is_read) as j,
               (t.a).created_at as at, (t.a).alert_id as id
          from timed t where t.left_how is null order by (t.a).created_at desc, (t.a).alert_id limit 100) x), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(x.j order by x.at desc, x.id) from (
        select public._alert_json(t.a) || public._alert_preview(t.a) || jsonb_build_object('needs', t.needs, 'read', true, 'left', t.left_how,
                 'leftAt', floor(extract(epoch from t.left_at) * 1000)::bigint,
                 'done', t.needs = 'info' or (t.a).handled_at is not null,
                 'doneHow', (t.a).handled_how, 'doneBy', (t.a).handled_by) as j,
               t.left_at as at, (t.a).alert_id as id
          from timed t where t.left_how is not null and t.left_at > now() - interval '7 days'
         order by t.left_at desc, (t.a).alert_id limit 60) x), '[]'::jsonb))
    into res;
  return res;
end $$;

-- ------------------------------------------------------------------ the gym's list (0137; the feedback flag)
create or replace function public.owner_talk_list(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb := public._talk_viewer(p_key); g uuid := (v->>'gym')::uuid; ids uuid[]; list jsonb; n int;
begin
  delete from public.gym_talk_threads where gym_id = g and last_at < now() - interval '180 days';
  select array_agg(q.thread_id) into ids from (
    select t.thread_id from public.gym_talk_threads t
      join public.gym_members m on m.member_id = t.member_id and m.left_at is null
     where t.gym_id = g and public._talk_in_list(t) and public._talk_visible(v, t)
     order by (t.done_at is null and t.last_from = 'member') desc, t.last_at desc, t.thread_id limit 200) q;
  update public.gym_talk_threads set gym_seen_at = now()
   where thread_id = any(coalesce(ids, '{}')) and last_from = 'member';
  select coalesce(jsonb_agg(public._talk_gym_row(t)
           order by (t.done_at is null and t.last_from = 'member') desc, t.last_at desc, t.thread_id), '[]'::jsonb)
    into list from public.gym_talk_threads t where t.thread_id = any(coalesce(ids, '{}'));
  select count(*) into n from public.gym_talk_threads t
   where t.thread_id = any(coalesce(ids, '{}')) and t.done_at is null and t.last_from = 'member';
  return jsonb_build_object('ok', true, 'role', case when (v->>'owner')::boolean then 'owner' else 'staff' end,
    -- Does this person see feedback? Trainers now read My workout feedback (the table), so everyone does.
    'feedback', (v->>'owner')::boolean or not coalesce((v->>'trainer')::boolean, false)
                or 'trainers' = any(public._talk_readers('feedback', 'workout')),
    -- R-1008: the page's note for a trainer (they read My workout only) and the proof this server has topics.
    'trainer', not (v->>'owner')::boolean and coalesce((v->>'trainer')::boolean, false),
    'topics', true,
    'waiting', n, 'threads', list);
end $$;

-- ------------------------------------------------------------------ the member's side
-- The new app's probe: member_talk_choices plus topics: true (an older server has no such call; the app then shows
-- today's page).
create or replace function public.member_talk_topics(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return public.member_talk_choices(p_key) || jsonb_build_object('topics', true);
end $$;

-- Start a thread about a topic. p_staff (a trainer from member_talk_topics) only with a My workout question.
-- Otherwise as member_talk_send_to (limits 0069, suspended, anonymous feedback only) with 0142's once-key.
create or replace function public.member_talk_send_topic(p_key text, p_kind text, p_anonymous boolean, p_text text,
                                                         p_topic text, p_staff uuid, p_once text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  k text := lower(btrim(coalesce(p_kind, '')));
  tp text := lower(btrim(coalesce(p_topic, '')));
  anon boolean := coalesce(p_anonymous, false);
  prev jsonb;
  txt text;
  link jsonb;
  st public.gym_staff;
  t public.gym_talk_threads;
  r jsonb;
begin
  if m.left_at is not null then raise exception 'BAD_KEY'; end if;
  prev := public._once_begin('member_talk_send', p_once, m.gym_id, m.member_id::text);
  if prev is not null then
    select * into t from public.gym_talk_threads where thread_id = (prev->>'thread')::uuid and member_id = m.member_id;
    if t.thread_id is null then raise exception 'NOT_FOUND'; end if;
    return jsonb_build_object('ok', true, 'again', true, 'thread', public._talk_member_row(t));
  end if;
  if k not in ('question', 'feedback', 'complaint') then raise exception 'INVALID'; end if;
  if tp not in ('workout', 'trainer', 'desk_staff', 'cleanliness', 'machines', 'fees', 'timings', 'other') then
    raise exception 'INVALID';
  end if;
  if p_staff is not null and not (k = 'question' and tp = 'workout') then raise exception 'INVALID'; end if;
  if anon and k <> 'feedback' then raise exception 'ANON_FEEDBACK_ONLY'; end if;
  txt := public._tq_text(p_text, 1000);
  if p_staff is not null then
    select s.* into st from public.gym_staff s
      join public.gym_trainers x on x.staff_id = s.staff_id and x.gym_id = m.gym_id
     where s.staff_id = p_staff and s.gym_id = m.gym_id and s.removed_at is null and s.role <> 'owner';
    if st.staff_id is null then raise exception 'NOT_TRAINER'; end if;
  end if;
  if exists (select 1 from public.gyms where gym_id = m.gym_id and status = 'suspended') then raise exception 'SUSPENDED'; end if;
  perform 1 from public.gym_members where member_id = m.member_id for update;
  perform public._talk_member_limits(m.member_id, true);
  if not anon then link := public._member_roster_link(p_key); end if;
  insert into public.gym_talk_threads(gym_id, member_id, roster_id, kind, anonymous, member_seen_at, topic, to_who, to_staff, to_name)
    values (m.gym_id, m.member_id, case when anon then null else link->>'rosterId' end, k, anon, now(), tp,
            case when st.staff_id is not null then 'trainer' end, st.staff_id,
            case when st.staff_id is not null then left(regexp_replace(btrim(st.name), '\s+', ' ', 'g'), 80) end)
  returning * into t;
  insert into public.gym_talk_messages(thread_id, gym_id, from_gym, body) values (t.thread_id, m.gym_id, false, txt);
  r := jsonb_build_object('ok', true, 'thread', public._talk_member_row(t));
  perform public._once_done('member_talk_send', p_once, m.gym_id, m.member_id::text, jsonb_build_object('thread', t.thread_id));
  return r;
end $$;

-- ------------------------------------------------------------------ who may call
revoke all on function public._talk_readers(text, text) from public, anon, authenticated;
revoke all on function public._talk_visible(jsonb, public.gym_talk_threads) from public, anon, authenticated;
revoke all on function public._talk_member_row(public.gym_talk_threads) from public, anon, authenticated;
revoke all on function public._talk_gym_row(public.gym_talk_threads) from public, anon, authenticated;
revoke all on function public._alert_visible(jsonb, public.gym_alerts) from public, anon, authenticated;
revoke all on function public._alert_talk_line() from public, anon, authenticated;
revoke all on function public._alert_preview(public.gym_alerts) from public, anon, authenticated;
revoke all on function public.owner_alert_list(text) from public;
grant execute on function public.owner_alert_list(text) to anon, authenticated;
revoke all on function public.owner_talk_list(text) from public;
grant execute on function public.owner_talk_list(text) to anon, authenticated;
revoke all on function public.member_talk_topics(text) from public;
revoke all on function public.member_talk_send_topic(text, text, boolean, text, text, uuid, text) from public;
grant execute on function public.member_talk_topics(text) to anon, authenticated;
grant execute on function public.member_talk_send_topic(text, text, boolean, text, text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
