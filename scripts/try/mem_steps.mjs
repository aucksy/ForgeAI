// Try-out only, never landed: prints the SQL of one app connection that does every call of the crowd, then its own memory.
// node mem_steps.mjs <gyms.json> <label>
import { readFileSync } from 'node:fs';
const [, , file, label] = process.argv;
const gyms = JSON.parse(readFileSync(file, 'utf8'));
const ONE = ['member_membership', 'member_products', 'member_auto_reminders', 'member_messages', 'member_ask_choices', 'member_talk_unread', 'member_offers', 'member_me', 'member_questions', 'member_orders', 'member_friend_invite', 'member_pay_me', 'member_talk_choices', 'member_plus_lock', 'member_talk_list', 'member_board'];
const DESK = ['owner_orders', 'owner_question_count', 'owner_talk_count', 'owner_alert_list'];
const out = ['\\set ON_ERROR_STOP 1', '\\o /dev/null', `select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.120"}', false);`, 'set role anon;'];
for (let round = 0; round < 7; round++) {
  const g = gyms[round % 4], k = g.members[round % 4];
  for (const f of ONE) out.push(`select public.${f}(p_key => '${k}');`);
  out.push(`select public.gym_preview(p_code => '${g.code}');`, `select public.crm_pull(p_key => '${g.key}', p_since => 0);`);
  for (const f of DESK) out.push(`select public.${f}(p_key => '${g.key}');`);
  const recs = JSON.stringify(Array.from({ length: 3 }, (_, i) => ({ k: 'expense', id: `mem-${label}-${round}-${i}`, d: { name: 'x'.repeat(600), amount: 100, paidOn: '2026-12-26' } })));
  out.push(`select public.crm_push(p_key => '${g.key}', p_base => (public.crm_pull(p_key => '${g.key}', p_since => 0)->>'version')::bigint, p_records => '${recs}'::jsonb, p_push_id => gen_random_uuid());`);
}
out.push('reset role;', '\\o', `select 'STEPMEM ${label} all_kB ' || sum(total_bytes)/1024 || ' used_kB ' || sum(used_bytes)/1024 || ' plans_kB ' || coalesce(sum(total_bytes) filter (where name like 'CachedPlan%'),0)/1024 || ' plans ' || count(*) filter (where name = 'CachedPlan') || ' functions_kB ' || coalesce(sum(total_bytes) filter (where name like 'PL/pgSQL%' or name like 'SQL function%'),0)/1024 || ' indexes ' || count(*) filter (where name = 'index info') || ' cache_kB ' || coalesce(sum(total_bytes) filter (where name = 'CacheMemoryContext'),0)/1024 from pg_backend_memory_contexts;`);
console.log(out.join('\n'));
