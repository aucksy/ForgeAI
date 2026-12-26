// Try-out only, never landed: the crowd of calls of a phone round, on a local Supabase, with the numbers printed as JSON.
// node slow_load.mjs seed <file> | load <file> <label> <seconds> <opens a minute> <seed number>
import { readFileSync, writeFileSync } from 'node:fs';
const API = process.env.API_URL, KEY = process.env.ANON_KEY;
const H = { apikey: KEY, 'Content-Type': 'application/json', ...(KEY.startsWith('eyJ') ? { Authorization: `Bearer ${KEY}` } : {}) };
// each gym calls from one of 8 addresses, as the cloud phones do (0202 counts by address)
const rpc = async (fn, body, from = 0) => {
  const t = performance.now();
  let st = 0, out = null;
  try { const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { ...H, 'cf-connecting-ip': `203.0.113.${10 + from}` }, body: JSON.stringify(body) }); st = r.status; const x = await r.text(); try { out = JSON.parse(x); } catch { out = x; } } catch (e) { out = String(e); }
  return { ms: performance.now() - t, st, out };
};
const [, , mode, file, label, secs, opens, seedNo] = process.argv;
const rows = (tag, n) => Array.from({ length: n }, (_, i) => ({ k: 'expense', id: `${tag}-${i}`, d: { name: `Load ${tag} ${i} `.padEnd(600, 'x'), amount: 100 + i, paidOn: '2026-12-26' } }));
if (mode === 'seed') {
  const gyms = [];
  for (let g = 0; g < 28; g++) {
    const s = await rpc('demo_start_gym', { p_name: `Load Gym ${g}` }, g);
    if (s.st !== 200 || !s.out.ownerKey) throw new Error('seed gym ' + g + ' ' + s.st + ' ' + JSON.stringify(s.out).slice(0, 200));
    const gym = { key: s.out.ownerKey, code: s.out.joinCode, id: s.out.gymId, members: [] };
    for (let m = 0; m < 4; m++) {
      const j = await rpc('member_join', { p_code: gym.code, p_name: `Load Member ${'ABCD'[m]}${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[g % 26]}` });
      const k = j.out && (j.out.key || j.out.memberKey);
      if (!k) throw new Error('seed member ' + j.st + ' ' + JSON.stringify(j.out).slice(0, 300));
      gym.members.push(k);
    }
    const p = await rpc('crm_pull', { p_key: gym.key, p_since: 0 });
    const w = await rpc('crm_push', { p_key: gym.key, p_base: p.out.version ?? 0, p_records: rows('seed', 60) });
    if (g === 0) console.log('push answer', w.st, JSON.stringify(w.out).slice(0, 160), 'pull keys', Object.keys(p.out));
    gyms.push(gym);
  }
  writeFileSync(file, JSON.stringify(gyms)); console.log('seeded', gyms.length);
} else {
  const gyms = JSON.parse(readFileSync(file, 'utf8'));
  let r = Number(seedNo) || 1; const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const all = {}, bad = {}; let warm = true; const run = [];
  const go = (fn, body, g) => { const p = rpc(fn, body, 100 + (g ? gyms.indexOf(g) % 8 : 0)).then((x) => { if (!warm) { (all[fn] ??= []).push(x.ms); if (x.st >= 400 || x.st === 0) { const k = `${fn} ${x.st} ${String(x.out?.message ?? x.out).slice(0, 60)}`; bad[k] = (bad[k] || 0) + 1; } } return x; }); run.push(p); return p; };
  const OPEN = ['member_membership', 'member_products', 'member_auto_reminders', 'member_messages', 'member_ask_choices', 'member_talk_unread', 'member_offers', 'member_me', 'member_questions', 'member_orders', 'member_friend_invite', 'member_pay_me', 'member_talk_choices', 'member_plus_lock', 'member_talk_list'];
  const open = () => { const g = pick(gyms), k = pick(g.members); for (const f of OPEN) go(f, { p_key: k }, g); if (rnd() < 0.5) go('gym_preview', { p_code: g.code }, g); if (rnd() < 0.4) go('member_board', { p_key: k }, g); };
  let n = 0; const mark = Date.now().toString(36);
  const desk = () => { const g = pick(gyms); go('crm_pull', { p_key: g.key, p_since: 0 }, g); for (const f of ['owner_orders', 'owner_question_count', 'owner_talk_count', 'owner_alert_list']) go(f, { p_key: g.key }, g); };
  const save = async () => { const g = pick(gyms); const p = await go('crm_pull', { p_key: g.key, p_since: 0 }, g); await go('crm_push', { p_key: g.key, p_base: p.out?.version ?? 0, p_records: rows(`${mark}-${n++}`, 3), p_push_id: crypto.randomUUID() }, g); };
  const end = Date.now() + 45_000 + Number(secs) * 1000; setTimeout(() => (warm = false), 45_000);
  const every = (f, perMin) => new Promise((done) => { const next = () => { if (Date.now() > end) return done(); f(); setTimeout(next, (-Math.log(1 - rnd()) * 60_000) / perMin); }; next(); });
  await Promise.all([every(open, Number(opens)), every(desk, Number(opens) * 0.8), every(save, Number(opens) * 0.25)]);
  await Promise.all(run);
  const q = (a, p) => Math.round(a[Math.min(a.length - 1, Math.floor(a.length * p))]);
  const line = (name, a) => { a = [...a].sort((x, y) => x - y); return `${name} n ${a.length} mean ${Math.round(a.reduce((x, y) => x + y, 0) / a.length)} p50 ${q(a, 0.5)} p95 ${q(a, 0.95)} p99 ${q(a, 0.99)} max ${Math.round(a.at(-1))} over300 ${a.filter((x) => x > 300).length} over1000 ${a.filter((x) => x > 1000).length}`; };
  console.log(`RESULT ${label} ${line('ALL', Object.values(all).flat())}`);
  for (const f of Object.keys(all).sort()) console.log(`FN ${label} ${line(f, all[f])}`);
  for (const [k, c] of Object.entries(bad)) console.log(`BAD ${label} ${k} x${c}`);
}
