/**
 * Billing step 1 (R-385): the prices live in ONE place, packages/theme/src/plans.ts (PACK_PRICES,
 * FOUNDING_OFFER). This test fails when any other place that shows or charges a price disagrees:
 * the website's price cards, Pay MettleUp in the admin app, HQ's branch prices and the server's
 * price function. It also checks the server's plan -> features table matches PACK_FEATURES, and that
 * the admin app's lapse rule matches the server's (7 + 30 days). Files are read as text from the repo.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  AI_CREDITS,
  PLAN_BASIC_DAYS,
  FOUNDING_OFFER,
  PLAN_GRACE_DAYS,
  GYM_PACKS,
  PACK_FEATURES,
  PACK_PRICES,
  PACKS_FOR_SALE,
  extraBranchRupees,
  gymStateAt,
} from '@forgeai/theme';

import { PRICES } from '../../src/crm/logic/payMettleUp';

const repo = (p: string) => resolve(__dirname, '../../../..', p);
const text = (p: string) => readFileSync(repo(p), 'utf8');
const rupees = (s: string) => Number(s.replace(/[₹,\s]/g, ''));
const shown = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** The last migration (by file name) that defines a function: the one the server runs. */
function lastDefinition(fn: string): string {
  const dir = repo('supabase/migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  let body = '';
  for (const f of files) {
    const sql = readFileSync(resolve(dir, f), 'utf8');
    const at = sql.lastIndexOf(`create or replace function public.${fn}(`);
    if (at >= 0) body = sql.slice(at, sql.indexOf('$$;', sql.indexOf('$$', at) + 2));
  }
  return body;
}

describe('prices: one list, every place agrees', () => {
  it('the list is the approved one', () => {
    // F201: the retired 'ai' pack has no price; the AI Assistant is sold as credits (AI_CREDITS).
    expect(PACK_PRICES).toEqual({
      starter: { monthly: 999, yearly: 9990 },
      pro: { monthly: 1499, yearly: 14990 },
    });
    expect(PACKS_FOR_SALE).toEqual(['starter', 'pro']);
    expect(FOUNDING_OFFER).toEqual({ rupees: 29999, gyms: 25, lastDay: '2027-03-31' });
  });

  it('the website price cards show the same prices', () => {
    const html = text('apps/dashboard/public/home/index.html');
    const section = html.slice(html.indexOf('id="pricing"'), html.indexOf('</section>', html.indexOf('id="pricing"')));
    const cards = section.split(/<div class="card[ "]/).slice(1);
    const names: Record<string, (typeof PACKS_FOR_SALE)[number]> = { Starter: 'starter', Pro: 'pro' };
    const seen: string[] = [];
    for (const card of cards) {
      const name = /<h3[^>]*>([^<]+)/.exec(card)?.[1]?.trim() ?? '';
      if (name === 'AI Assistant') continue; // checked below: credits, not a plan price
      const pack = names[name];
      expect(pack, `unknown card "${name}"`).toBeDefined();
      const m = /class="pm"><b>([^<]+)<\/b>/.exec(card)?.[1] ?? '';
      const y = /class="py"><b>([^<]+)<\/b>/.exec(card)?.[1] ?? '';
      expect(rupees(m), `${name} monthly`).toBe(PACK_PRICES[pack!].monthly);
      expect(rupees(y), `${name} yearly`).toBe(PACK_PRICES[pack!].yearly);
      seen.push(pack!);
    }
    expect(seen.sort()).toEqual([...PACKS_FOR_SALE].sort());
    // Both plans say what the yearly price adds (R-473): Starter 50, Pro 100 AI credits every month, free.
    for (const card of cards.filter((c) => !/<h3[^>]*>AI Assistant/.test(c))) {
      const pack = /<h3[^>]*>Pro</.test(card) ? 'pro' : 'starter';
      expect(card).toContain(`+ ${AI_CREDITS.yearlyFreeEachMonth[pack]} AI credits every month, free`);
    }
    // R-474 (13 Nov): the AI Assistant is a feature, not a third price card; pack prices only in the app.
    expect(cards).toHaveLength(2);
    expect(section).not.toContain('class="card ai');
    for (const p of AI_CREDITS.packs) expect(html).not.toContain(`${p.credits} credits</b>`); // no pack on the site
    expect(html).not.toContain('class="packs"');
    // The AI section says what is free, from the one list.
    const as = html.slice(html.indexOf('id="assistant"'), html.indexOf('</section>', html.indexOf('id="assistant"')));
    expect(as).toContain(`every gym gets ${AI_CREDITS.trialFree} AI credits once`);
    expect(as).toContain(`free credits every month: ${AI_CREDITS.yearlyFreeEachMonth.starter} on Starter, ${AI_CREDITS.yearlyFreeEachMonth.pro} on Pro`);
    expect(as).not.toMatch(/coming soon/i); // R-480: live from 13 Nov 2026
    // The founding offer: price (in the text and the big number), 25 gyms, the last day.
    const found = section.slice(section.indexOf('class="found'));
    expect(found).toContain(`Pay ${shown(FOUNDING_OFFER.rupees)} once`);
    expect(found).toContain(`<div class="big">${shown(FOUNDING_OFFER.rupees)}`);
    expect(found).toContain(`first ${FOUNDING_OFFER.gyms} gyms`);
    expect(found).toContain('31 March 2027');
    expect(found).toContain(`${AI_CREDITS.yearlyFreeEachMonth.pro} free AI credits every month`);
  });

  it('R-1227: every page that says what uses AI credits says all of it, with the real prices', async () => {
    const { TOOLS, TOOL_CREDITS } = await import('../../../../deploy/panel/assistCatalogue.js');
    const one = TOOLS.filter((t) => t.kind === 'change' || t.kind === 'message').map((t) => t.name).sort();
    // A new task that costs a credit is red here until the words below name it too.
    expect(one).toEqual(['add_enquiry', 'add_expense', 'add_member', 'draft_message', 'extend', 'record_payment', 'renew']);
    expect(new Set(one.map((n) => TOOL_CREDITS[n]))).toEqual(new Set([1]));
    expect(TOOL_CREDITS.draft_workout_plan).toBe(3);
    // The diet plan is not made yet (helpArticles: "It cannot write diet plans yet"), so no page names its price.
    expect(TOOLS.filter((t) => t.kind === 'content').map((t) => t.name).sort()).toEqual(['draft_diet_plan', 'draft_workout_plan']);
    expect(text('deploy/panel/helpArticles.js')).toContain('It cannot write diet plans yet. ');
    const about = text('apps/dashboard/public/about.html');
    const sheet = text('apps/dashboard/src/crm/assistant/ui/CreditsSheet.tsx');
    expect(about).toContain('<tr><td>Sends a message, or saves a member, renewal, plan extension, payment, enquiry or expense</td><td>1</td></tr>');
    expect(about).toContain('<tr><td>Gives 10 answers to your members</td><td>1</td></tr>');
    expect(about).toContain('<tr><td>Saves a workout plan that it wrote</td><td>3</td></tr>');
    expect(about).toContain(`Your first ${AI_CREDITS.trialFree} credits, and the credit packs you buy, never expire`);
    expect(sheet).toContain("t('Message sent, or member, renewal, extension, payment, enquiry or expense saved')");
    const help = text('deploy/panel/helpArticles.js');
    expect(help).toContain('Writing it is free. ');
    expect(help).toContain('Saving it uses 3 credits. ');
    const free = AI_CREDITS.yearlyFreeEachMonth;
    expect(text('apps/hq/public/app.js')).toContain(`while on a paid yearly or lifetime plan: ${free.starter} on Starter, ${free.pro} on Pro.`);
    // Answers to members use credits too, so "only when" is not true on any page.
    for (const page of [about, text('apps/dashboard/public/home/index.html')]) expect(page).not.toMatch(/credits? (is|are)? ?(used )?only when/i);
  });

  it("the server's AI credit packs and free credits (0071) are the same as the one list", () => {
    const wallet = lastDefinition('_ai_wallet_json');
    expect(wallet).not.toBe('');
    const packs = [...wallet.matchAll(/jsonb_build_object\('credits', (\d+), 'inr', (\d+)(, 'popular', true)?\)/g)].map((x) => [
      Number(x[1]),
      Number(x[2]),
      !!x[3],
    ]);
    expect(packs).toEqual(AI_CREDITS.packs.map((p) => [p.credits, p.rupees, p.popular]));
    const sql = text('supabase/migrations/0071_ai_assistant.sql');
    expect(sql).toMatch(new RegExp(`welcome +${AI_CREDITS.trialFree} starter credits`));
    expect(sql).toMatch(new RegExp(`monthly +${AI_CREDITS.yearlyFreeEachMonth.starter} \\(Starter\\) or ${AI_CREDITS.yearlyFreeEachMonth.pro} \\(Pro\\) every India month`));
    const free = lastDefinition('_ai_monthly_free');
    expect(free).toContain(`g.plan = 'starter' then ${AI_CREDITS.yearlyFreeEachMonth.starter}`);
    expect(free).toContain(`else ${AI_CREDITS.yearlyFreeEachMonth.pro} end`);
  });

  it('Pay MettleUp charges the same prices and types none of its own', () => {
    for (const p of PACKS_FOR_SALE) {
      const plan = p as keyof typeof PRICES;
      expect(PRICES[plan].monthly).toBe(PACK_PRICES[p].monthly * 100);
      expect(PRICES[plan].yearly).toBe(PACK_PRICES[p].yearly * 100);
    }
    const src = text('apps/dashboard/src/crm/logic/payMettleUp.ts');
    expect(src).not.toMatch(/\b(99_?900|999_?000|149_?900|1_?499_?000)\b/);
  });

  it("HQ's branch prices are the monthly prices", () => {
    const js = text('apps/hq/public/logic.js');
    const m = /BRANCH_PRICES\s*=\s*\{\s*starter:\s*(\d+),\s*pro:\s*(\d+)\s*\}/.exec(js);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(PACK_PRICES.starter.monthly);
    expect(Number(m![2])).toBe(PACK_PRICES.pro.monthly);
  });

  it("the server's price function charges the same prices, in paise, and nothing for the retired 'ai' pack", () => {
    const fn = lastDefinition('_mettleup_price');
    expect(fn).not.toBe('');
    const rows = [...fn.matchAll(/when '([a-z]+)\/([a-z]+)'\s+then\s+(\d+)/g)].map((x) => [x[1], x[2], Number(x[3])] as const);
    const want = PACKS_FOR_SALE.flatMap((p) => [
      [p, 'monthly', PACK_PRICES[p].monthly * 100],
      [p, 'yearly', PACK_PRICES[p].yearly * 100],
    ]);
    expect(rows).toEqual(want);
  });

  it('R-1313: an extra branch pays half in each place that says or asks it', () => {
    expect(PACKS_FOR_SALE.map((p) => extraBranchRupees(PACK_PRICES[p].monthly))).toEqual([499, 749]);
    // The server: half of the paise, down to a whole rupee, and only for an extra branch.
    expect(lastDefinition('_mettleup_price_of')).toContain('when public._extra_branch(p_gym) then (public._mettleup_price(p_plan, p_billing) / 200) * 100');
    // Each function that asks for money asks for the price of THAT gym. A later copy of the old text is red here.
    for (const fn of ['owner_report_mettleup_payment', 'hq_billing_checkout_start']) expect(lastDefinition(fn), fn).toContain('public._mettleup_price_of(');
    for (const fn of ['owner_billing', 'hq_billing_checkout_start']) expect(lastDefinition(fn), fn).toContain('public._upgrade_paise_of(');
    for (const fn of ['owner_pay_mettleup', 'owner_billing', '_mettleup_payment_json']) expect(lastDefinition(fn), fn).toContain("'halfPrice'");
    // HQ, the website and the About page say the same.
    expect(text('apps/hq/public/logic.js')).toMatch(/extraBranchPrice\(price\) \{\s*return Math\.floor\(\(Number\(price\) \|\| 0\) \/ 2\);/);
    expect(text('apps/dashboard/public/about.html')).toContain('Each extra branch pays half price.');
    expect(text('apps/dashboard/public/home/index.html')).toMatch(/first branch at full price|first branch pays (the )?full price|half price/i);
  });

  it("the server's founding offer (0063) has the same price, places and last day", () => {
    const start = lastDefinition('hq_billing_checkout_start');
    expect(start).toContain(`amt := ${FOUNDING_OFFER.rupees * 100};`);
    expect(start).toContain(`>= ${FOUNDING_OFFER.gyms} then raise exception 'FOUNDING_FULL'`);
    expect(lastDefinition('_founding_open')).toContain(`date '${FOUNDING_OFFER.lastDay}'`);
    expect(lastDefinition('owner_billing')).toContain(`taken < ${FOUNDING_OFFER.gyms}`);
  });
});

describe('plan features: the server table matches the app map', () => {
  it('0062 plan_features rows = PACK_FEATURES', () => {
    const sql = text('supabase/migrations/0062_plan_features.sql');
    const ins = sql.slice(sql.indexOf('insert into public.plan_features'), sql.indexOf('on conflict do nothing', sql.indexOf('insert into public.plan_features')));
    const rows = [...ins.matchAll(/\('([a-z]+)',\s*'([A-Za-z]+)'\)/g)].map((x) => `${x[1]}:${x[2]}`).sort();
    const want = GYM_PACKS.flatMap((p) => PACK_FEATURES[p].map((f) => `${p}:${f}`)).sort();
    expect(rows).toEqual(want);
  });

  it('the lapse days match the server (7 days grace, then 30 days basic)', () => {
    const sql = text('supabase/migrations/0062_plan_features.sql');
    expect(sql).toContain(`ends + interval '${PLAN_GRACE_DAYS} days'`);
    expect(sql).toContain(`ends + interval '${PLAN_GRACE_DAYS + PLAN_BASIC_DAYS} days'`);
  });
});

describe('gymStateAt (the same rule as the server gym_state)', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.parse('2026-11-06T12:00:00Z');
  const at = (d: number) => new Date(now + d * day).toISOString();
  it('active, grace, basic, read-only from the later of paid-until and trial end', () => {
    expect(gymStateAt({ paidUntil: at(3), trialEndsAt: at(-100) }, now)).toBe('active');
    expect(gymStateAt({ paidUntil: null, trialEndsAt: at(10) }, now)).toBe('active');
    expect(gymStateAt({ paidUntil: at(-3) }, now)).toBe('grace');
    expect(gymStateAt({ paidUntil: at(-8) }, now)).toBe('basic');
    expect(gymStateAt({ paidUntil: at(-36) }, now)).toBe('basic');
    expect(gymStateAt({ paidUntil: at(-38) }, now)).toBe('read_only');
    expect(gymStateAt({ paidUntil: at(-60), trialEndsAt: at(2) }, now)).toBe('active');
  });
  it('lifetime and no dates are always active', () => {
    expect(gymStateAt({ billing: 'lifetime', paidUntil: at(-400) }, now)).toBe('active');
    expect(gymStateAt({}, now)).toBe('active');
  });
});
