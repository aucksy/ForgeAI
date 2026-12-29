with r as (
  select count(*) as gyms_done, count(*) filter (where looked_on = d) as lists_read, count(*) filter (where told_on = d) as alerts_made,
         count(*) filter (where fault_at >= d - 1) as with_fault from public.gym_stopped_runs, (select (now() at time zone 'Asia/Kolkata')::date as d) x where last_on = d or tried_at >= d - 1
), a as (
  select count(*) as alerts, count(*) filter (where sent_at is not null) as sent, count(*) filter (where sent_at is not null and sent_how not in ('none', 'late')) as went_out
    from public.gym_alerts where kind = 'stopped_coming'
)
select 'gyms in all: ' || (select count(*) from public.gyms) || ', looked at or tried: ' || r.gyms_done || ', lists read today: ' || r.lists_read
    || ', alerts made today: ' || r.alerts_made || ', gyms with a fault: ' || r.with_fault
    || ', alerts that stand: ' || a.alerts || ', taken for sending: ' || a.sent || ', went out to a device: ' || a.went_out as look from r, a;
