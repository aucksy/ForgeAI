// R-999 (F332, 11 Dec 2026): no list of a gym's plans is cut silently. One ceiling, PLANS_MAX (100), cut only after
// the gym's own order; where a list is cut, the reader is told. Run: node --test deploy/panel/planLists.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { PLANS_MAX, pageFrom, renderGymPage } from './gymPage.js';
import { factsOf } from './pageChat.js';

const NOW = Date.parse('2026-12-11T19:10:00+05:30');
const plan = (i) => ({ id: `p${String(i).padStart(3, '0')}`, name: `Plan ${i}`, durationUnit: 'month', durationCount: 1, priceP: 100000 + i * 100, joiningFeeP: 0 });
const plans = (n) => [...Array(n)].map((_, i) => plan(i + 1));
const raw = (n) => ({ slug: 'example-fitness', gymName: 'Example Fitness', plans: plans(n), hours: null, contact: {}, joinOnline: true, joinCode: 'EXMPL1' });
const MORE_PAGE = "This list shows 100 of the gym's plans. Ask at the desk to see the rest.";
const MORE_FACT = 'More plans: the gym has more plans than the 100 listed here. Their names and prices are not in GYM FACTS.';

test('the ceiling is 100', () => assert.equal(PLANS_MAX, 100));

test('a gym with 15 plans: the page and the helper show all 15, no note (F332: it stopped at 12)', () => {
  const p = pageFrom(raw(15));
  assert.equal(p.plans.length, 15);
  assert.equal(p.plansMore, false);
  const html = renderGymPage(p, { nowMs: NOW });
  assert.ok(html.includes('Plan 13') && html.includes('Plan 15'));
  assert.ok(!html.includes(MORE_PAGE));
  const facts = factsOf(p, NOW);
  assert.ok(facts.includes('Plan 13') && facts.includes('Plan 15'));
  assert.ok(!facts.includes('More plans:'));
});

test('exactly 100 plans: all shown, no note', () => {
  const p = pageFrom(raw(100));
  assert.equal(p.plans.length, 100);
  assert.equal(p.plansMore, false);
  assert.ok(!renderGymPage(p, { nowMs: NOW }).includes(MORE_PAGE));
});

test('101 plans from the server: 100 shown, the page note and the helper fact say there are more', () => {
  const p = pageFrom(raw(101));
  assert.equal(p.plans.length, 100);
  assert.equal(p.plansMore, true);
  const html = renderGymPage(p, { nowMs: NOW });
  assert.ok(html.includes('Plan 100') && !html.includes('Plan 101'));
  assert.ok(html.includes(MORE_PAGE));
  const facts = factsOf(p, NOW);
  assert.ok(facts.includes('Plan 100') && !facts.includes('Plan 101'));
  assert.ok(facts.includes(MORE_FACT));
});

test('a broken plan does not count towards "more"', () => {
  const r = raw(100);
  r.plans.push({ id: 'bad', name: 'Broken', durationUnit: 'year', durationCount: 1, priceP: 1 });
  assert.equal(pageFrom(r).plansMore, false);
});

// ------------------------------------------------------------------ the family guard

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

/** The newest definition of a SQL function across supabase/migrations (the one live after every migration runs). */
function latestSql(name) {
  const dir = new URL('supabase/migrations/', ROOT);
  let body = null;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    const t = readFileSync(new URL(f, dir), 'utf8');
    // Only "create or replace function" counts (not revoke or grant lines).
    const re = new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${name}\\(`, 'gi');
    let m;
    let last = -1;
    while ((m = re.exec(t))) last = m.index;
    if (last >= 0) {
      const end = t.indexOf('$$;', t.indexOf('$$', last) + 2);
      body = { file: f, sql: t.slice(last, end) };
    }
  }
  return body;
}

test('every SQL list of plans uses the ceiling, after the order: page and join 101 (100 + "is there more"), renew 100', () => {
  for (const [fn, n] of [['_gym_page_plans', 101], ['_self_join_plans', 101], ['member_plan_requests', 100]]) {
    const d = latestSql(fn);
    assert.ok(d, fn);
    const limits = [...d.sql.matchAll(/limit\s+(\d+)/gi)].map((m) => Number(m[1])).filter((x) => x > 1);
    if (fn === 'member_plan_requests') assert.ok(limits.includes(n), `${fn} in ${d.file}: ${limits}`);
    else assert.deepEqual(limits, [n], `${fn} in ${d.file}`);
  }
  // The renew list sorts INSIDE the cut (0149 took any 40, then sorted them).
  const renew = latestSql('member_plan_requests').sql;
  const inner = renew.slice(renew.indexOf("kind = 'plan'"), renew.indexOf('limit 100'));
  assert.match(inner, /order by/i);
});

test('no plan list in the panel, the admin app or the page Worker cuts with its own number', () => {
  const files = [
    'deploy/panel/gymPage.js',
    'deploy/panel/pageChat.js',
    'deploy/panel/assist.js',
    'apps/dashboard/src/crm/gympage/preview.ts',
    'apps/dashboard/src/crm/assistant/context.ts',
    'apps/dashboard/public/join-online.html',
  ];
  for (const f of files) {
    const lines = read(f).split('\n');
    lines.forEach((l, i) => {
      if (!/plan/i.test(lines.slice(Math.max(0, i - 15), i + 1).join('\n'))) return; // near a plan list
      // A list cut: a chained '.slice(0, N)' line, or 'plans...slice(0, N)'. A name cut to its length is fine.
      assert.ok(!/^\s*\.slice\(0,\s*\d+\)|plans\S*\.slice\(0,\s*\d+\)/.test(l), `${f}:${i + 1} cuts a plan list with its own number: ${l.trim()}`);
      assert.ok(!/plans:\s*\d+/.test(l) || /PLANS_MAX|100/.test(l), `${f}:${i + 1} ${l.trim()}`);
    });
  }
});

test('the join form uses the same ceiling and has the note in English and Hindi', () => {
  const html = read('apps/dashboard/public/join-online.html');
  assert.ok(html.includes(`var PLANS_MAX = ${PLANS_MAX};`));
  assert.ok(html.includes("morePlans: 'This list shows 100 plans you can pick online. Ask at the gym desk to see the rest.'"));
  assert.ok(html.includes("morePlans: 'इस सूची में वे 100 प्लान हैं जिन्हें आप"));
  // A saved pick that is only the 101st plan (not drawn) must not stay picked with no button showing it.
  assert.match(html, /function selectedPlan\(\) \{[\s\S]{0,200}\.slice\(0, PLANS_MAX\)/);
  // The assistant prompt's list fence uses the ceiling, not its own number (it was fenceList(..., 120, 30)).
  assert.ok(!/fenceList\('plans'.*,\s*\d+\)\s*$/m.test(read('deploy/panel/assist.js')));
});

test('R-1390: the page helper says where a visitor pays, by the JOIN_PAY switch', () => {
  const p = pageFrom({ ...raw(1), joinOnline: true });
  assert.ok(factsOf(p, NOW).includes('on this page, then pays at the gym.'));
  assert.ok(factsOf(p, NOW, true).includes('on this page, then pays online or at the gym.'));
});
