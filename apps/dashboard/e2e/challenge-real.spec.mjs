// F673, proof only (try/challenge-days, never landed): the WHOLE journey with the real panel AND the real database functions.
// Every call about records, challenges, offers, app members and alerts goes to a throw-away Postgres with the live files plus 0236 to
// 0239; only the sign-in and the pages beside it are answered by the pretend server. The members' workouts come in through the
// function that the app calls. Nobody here is real. Pictures: e2e/.results/uat/f673-real-*.png.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { TODAY, expectFitsPhone, openMember, see } from './support.mjs';
import { calmGym, day, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 400_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark', path: '/challenges' };
const NEW = '12 workouts = 7 free days';
const FREE = 'Free days for each member who reaches the goal';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (iso) => `${Number(iso.slice(8))} ${MON[Number(iso.slice(5, 7)) - 1]}`;

const main = (page) => page.getByRole('main');
const button = (at, name) => at.getByRole('button', { name, exact: true });
const line = (at, name) => at.getByRole('listitem').filter({ hasText: name }).first();
const said = (page, words) => page.getByRole('status').filter({ hasText: words });

/** One statement (or a file's worth) on the throw-away database; the rows as text. */
function sql(text) {
  return execFileSync('psql', [process.env.REAL_DB, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: text, encoding: 'utf8', maxBuffer: 64e6 }).trim();
}
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;

/** A function over the same door as the apps (the web door of the database, with the public key). */
async function rpc(fn, args) {
  const r = await fetch(`${process.env.REAL_API}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: process.env.REAL_ANON, authorization: `Bearer ${process.env.REAL_ANON}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  return { status: r.status, body: await r.text() };
}
async function ask(fn, args) {
  const r = await rpc(fn, args);
  expect(r.status, `${fn}: ${r.body}`).toBeLessThan(300);
  return r.body ? JSON.parse(r.body) : null;
}

const REAL = /^(crm_pull|crm_push|staff_me|owner_challenges|owner_save_challenge|owner_replace_challenge|owner_confirm_challenge_reward|owner_challenge_prize_by_hand|owner_cancel_challenge|owner_board|owner_offers|owner_app_members|owner_alert[a-z_]*)$/;

async function shot(page, name, at = null) {
  if (at) await at.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(600);
  await expectFitsPhone(page, `(${name})`);
  await page.screenshot({ path: `${DIR}/f673-real-${name}.png`, animations: 'disabled' });
}

test('replace, 12 workouts from the app, winners at noon, Give: the real panel on the real functions', async ({ page }) => {
  // ---- The gym: the made-up busy gym, copied row by row into the database. The owner's sign-in works there too.
  const server = await calmGym(page, 'busy');
  // Vikram comes with a pass and has no membership.
  const vikram = server.records.get('member:reg-4');
  vikram.d = { ...vikram.d, passCompany: 'Fitpass' };
  for (const k of [...server.records.keys()]) if (k === 'membership:ms-reg-4' || k.startsWith('payment:pay-reg-4-')) server.records.delete(k);
  const G = server.gym.gymId;
  const [ownerKey] = [...server.sessions.keys()];
  const rows = [...server.records.values()].map((r) => ({ k: r.k, id: r.id, d: r.d ?? {}, x: r.x === true, v: r.ver }));
  sql(`begin;
    set local session_replication_role = replica;
    insert into public.gyms(gym_id, name, join_code, crm_version) values (${lit(G)}, ${lit(server.gym.name)}, ${lit(server.gym.joinCode)}, ${server.version});
    insert into public.crm_records(gym_id, kind, id, data, version, deleted)
      select ${lit(G)}, e->>'k', e->>'id', e->'d', (e->>'v')::bigint, (e->>'x')::boolean from jsonb_array_elements(${lit(JSON.stringify(rows))}::jsonb) e;
    set local session_replication_role = origin;
    with s as (insert into public.gym_staff(gym_id, name, phone, role) values (${lit(G)}, 'Ramesh Sharma', '9829012345', 'owner') returning staff_id)
    insert into public.gym_sessions(staff_id, key_hash) select staff_id, public._hash_key(${lit(ownerKey)}) from s;
    commit;`);
  const people = [['reg-1', 'Aditi Rao', 1], ['reg-2', 'Karan Malhotra', 2], ['reg-3', 'Sneha Kulkarni', 3], ['reg-4', 'Vikram Shah', 4]];
  for (const [id, name, n] of people) {
    sql(`insert into public.gym_members(gym_id, name, phone, checkin_phone, phone_checked_at, key_hash, roster_id)
      values (${lit(G)}, ${lit(name)}, ${lit(`98290${20000 + n}`)}, ${lit(`+9198290${20000 + n}`)}, now(), public._hash_key(${lit(`app-key-of-${id}`)}), ${lit(id)});`);
  }
  const key = (id) => `app-key-of-${id}`;
  /** The app of one member sends the days of its workouts (days ago). */
  const push = (id, ago) => ask('member_board_push', { p_key: key(id), p_days: ago.map((n) => ({ d: day(-n), w: 1, kg: 1200 })), p_show_name: true });
  const sees = async (id) => (await ask('member_board', { p_key: key(id) })).challenge;
  const endOf = (id) => sql(`select data->>'endsOn' from public.crm_records where gym_id = ${lit(G)} and kind = 'membership' and id = ${lit(`ms-${id}`)};`);
  /** Time goes on by `n` days: the challenges and the workouts move back. */
  const daysPass = (n) => sql(`begin;
    update public.gym_challenges set starts_on = starts_on - ${n}, ends_on = ends_on - ${n} where gym_id = ${lit(G)};
    update public.gym_member_days set day = day + 1000 where gym_id = ${lit(G)};
    update public.gym_member_days set day = day - ${1000 + n} where gym_id = ${lit(G)};
    commit;`);

  // ---- From here the panel talks to the real functions.
  const seen = [];
  await page.context().route(/\/rest\/v1\/rpc\/([a-z_]+)/, async (route) => {
    const fn = /rpc\/([a-z_]+)/.exec(route.request().url())[1];
    if (!REAL.test(fn)) return route.fallback();
    const r = await rpc(fn, route.request().postDataJSON() ?? {});
    seen.push([fn, r.status, r.status < 300 ? '' : r.body]);
    return route.fulfill({ status: r.status, contentType: 'application/json', body: r.body });
  });

  // ---- What the gym has today: a challenge with 3 free days that runs, and a later one.
  await ask('owner_save_challenge', { p_key: ownerKey, p_challenge: { title: 'December challenge', measure: 'workouts', goal: 12, startsOn: day(-10), endsOn: day(20), prizeDays: 3 } });
  await ask('owner_save_challenge', { p_key: ownerKey, p_challenge: { title: 'February challenge', measure: 'workouts', goal: 10, startsOn: day(21), endsOn: day(34), prizeDays: 5 } });
  await push('reg-1', [5, 2, 0]);
  await push('reg-2', [0]);
  await show(page, PHONE);
  await see(button(main(page), 'Replace this challenge'), { timeout: 20_000 });
  await expect(main(page)).toContainText('December challenge');
  await shot(page, '1-before');

  // ---- 1. The owner replaces it: from 2 days ago, 31 days, 7 free days.
  await main(page).getByTestId('challenge-replace').click();
  const form = page.getByRole('dialog', { name: 'Replace the running challenge' });
  await see(form);
  await expect(form.getByLabel(FREE)).toHaveValue('3');
  await form.getByLabel('Name').fill(NEW);
  await form.getByLabel('First day').fill(day(-2));
  await form.getByLabel('How many days').fill('31');
  await form.getByLabel(FREE).fill('7');
  await expect(form).toContainText(`Workouts since ${short(day(-2))} count, also those from before you made this challenge.`);
  await expect(form.getByTestId('replace-box')).toContainText('“December challenge” ends when you save.');
  await shot(page, '2-form', form.getByLabel('Goal (number of workouts)'));
  await shot(page, '3-form-box', form.getByTestId('replace-box'));
  await form.getByTestId('challenge-save').click();
  await see(said(page, `“${NEW}” is on. “December challenge” has ended. “February challenge” now runs`), { timeout: 20_000 });
  await expect(form).toHaveCount(0);
  await see(main(page).getByRole('heading', { name: NEW }));
  await shot(page, '4-replaced', main(page).getByRole('heading', { name: NEW }));
  expect(sql(`select title || ' ' || starts_on || ' ' || ends_on || ' ' || prize_days || ' ' || (cancelled_at is null) from public.gym_challenges where gym_id = ${lit(G)} order by title;`).split('\n')).toEqual([
    `${NEW} ${day(-2)} ${day(28)} 7 true`, `December challenge ${day(-10)} ${day(20)} 3 false`, `February challenge ${day(36)} ${day(49)} 5 true`,
  ]);
  // The app of Aditi: the workouts since the first day count, the one before it does not.
  expect(await sees('reg-1')).toMatchObject({ title: NEW, myValue: 2, hit: false, prize: 7 });

  // ---- 2. 28 days later it is the last day. The apps send their workouts: Aditi and Sneha 12, Karan 11, Vikram (a pass) 12.
  daysPass(28);
  const twelve = [30, 28, 26, 24, 21, 19, 16, 13, 10, 7, 3, 0];
  await push('reg-1', twelve);
  await push('reg-2', twelve.slice(1));
  await push('reg-3', twelve);
  await push('reg-4', twelve);
  expect(await sees('reg-1')).toMatchObject({ myValue: 12, hit: true, prize: 7 });
  expect(await sees('reg-2')).toMatchObject({ myValue: 11, hit: false });
  expect(await sees('reg-4')).toMatchObject({ myValue: 12, hit: true, prize: 0 });
  await show(page, PHONE);
  await expect(main(page)).toContainText('3 of 4 members reached the goal.', { timeout: 20_000 });
  await expect(main(page).getByRole('button', { name: /^Give/ })).toHaveCount(0);
  await shot(page, '5-last-day', main(page).getByRole('heading', { name: NEW }));

  // ---- 3. The next morning, before noon: ended, not final, no button, nobody is told.
  daysPass(1);
  const noon = sql(`select pg_get_functiondef('public._challenge_settles_at(date)'::regprocedure);`);
  sql(`create or replace function public._challenge_settles_at(p_ends_on date) returns timestamptz language sql stable set search_path = public as $$ select now() + interval '1 hour' $$;`);
  expect(sql('select public.challenge_winners_run();')).toBe('0');
  await show(page, PHONE);
  const words = main(page).getByText('This challenge has ended. The final list of winners is ready at 12 noon today.');
  await see(words, { timeout: 20_000 });
  await expect(main(page).getByRole('button', { name: /^Give/ })).toHaveCount(0);
  await shot(page, '6-before-noon', words);
  sql(`${noon};`);

  // ---- 4. After noon (one day later, so the real rule of 12 noon says it at any hour of this test): the server's job runs.
  daysPass(1);
  expect(sql(`select schedule || ' ' || command from cron.job where jobname = 'mettleup-challenge-winners';`)).toBe('*/10 6-14 * * * select public.challenge_winners_run()');
  expect(sql('select public.challenge_winners_run();')).toBe('1');
  expect(sql('select public.challenge_winners_run();'), 'told one time only').toBe('0');
  await show(page, { ...PHONE, path: '/' });
  const job = main(page).getByTestId('needs-you-winners');
  const more = main(page).getByTestId('needs-show-more');
  await see(job.or(more).first(), { timeout: 20_000 });
  if (!(await job.count())) await more.click();
  await see(job, { timeout: 20_000 });
  await expect(job).toContainText('2 challenge winners to check');
  await shot(page, '7-today', job);
  await page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ })).click();
  const alert = page.getByRole('dialog', { name: 'Notifications' }).locator('[data-alert-card]').filter({ hasText: NEW });
  await see(alert, { timeout: 20_000 });
  await expect(alert).toContainText(`2 winners of “${NEW}” wait for their free days. Open Challenges, check each one and tap Give.`);
  await expect(alert.getByTestId('bell-verb')).toHaveText('See who');
  await shot(page, '8-bell');
  await alert.getByTestId('bell-verb').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/challenges');

  // ---- 5. The winners. Aditi has a button, Vikram has the pass line, Karan (11) is not there.
  const check = main(page).getByTestId('check-winners');
  await see(check, { timeout: 20_000 });
  await expect(line(check, 'Aditi Rao')).toContainText('12 workouts on 12 days');
  await expect(line(check, 'Vikram Shah')).toContainText('This member comes with a pass, so there are no free days to give.');
  await expect(line(check, 'Vikram Shah').getByRole('button')).toHaveCount(0);
  await expect(check).not.toContainText('Karan Malhotra');
  await shot(page, '9-winners', line(check, 'Aditi Rao'));
  // F683: the real server sends the numbers; the copied list has none.
  const sent = (await ask('owner_challenges', { p_key: ownerKey })).challenges.find((c) => c.title === NEW);
  expect(sent.hitters.map((h) => h.phone).join(' '), 'the server sends numbers, so this test can see the fault').toContain('20001');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await button(check, 'Copy this list').click();
  await see(said(page, 'List copied. You can paste it into WhatsApp.'));
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Aditi Rao, 12 workouts');
  expect(copied).not.toMatch(/\d{5}/);

  // ---- 6. Give: 7 days on her plan, one time.
  const before = endOf('reg-1');
  expect(before).toBe(day(100));
  await button(check, 'Give 7 free days: Aditi Rao').click();
  await expect(line(check, 'Aditi Rao')).toContainText(`7 free days added. Plan now ends ${short(day(107))}.`, { timeout: 20_000 });
  await shot(page, '10-given', line(check, 'Aditi Rao'));
  // Six taps at the same moment for Sneha, from six devices: 7 days, one time.
  const sneha = { p_key: ownerKey, p_challenge: sent.id, p_member: sent.hitters.find((h) => h.name === 'Sneha Kulkarni').memberId, p_give: true };
  expect(endOf('reg-3')).toBe(day(102));
  const taps = await Promise.all(Array.from({ length: 6 }, () => rpc('owner_confirm_challenge_reward', sneha)));
  console.log(`SIX TAPS: ${taps.map((x) => x.status).join(' ')}`);
  expect(taps.some((x) => x.status < 300)).toBe(true);
  expect(endOf('reg-3')).toBe(day(109));
  await show(page, PHONE);
  await see(main(page).getByRole('heading', { level: 1 }).first(), { timeout: 20_000 });
  await expect(check).toHaveCount(0, { timeout: 20_000 });
  const past = main(page).locator('details').filter({ hasText: NEW });
  await see(past);
  await past.locator('summary').click();
  await expect(past).toContainText(`7 free days added. Plan now ends ${short(day(107))}.`);
  await expect(past).toContainText(`7 free days added. Plan now ends ${short(day(109))}.`);
  await shot(page, '11-past', line(past, 'Aditi Rao'));
  expect(endOf('reg-1')).toBe(day(107));
  // An old tab taps Give once more: no second 7 days.
  await rpc('owner_confirm_challenge_reward', { p_key: ownerKey, p_challenge: sent.id, p_member: sent.hitters.find((h) => h.name === 'Aditi Rao').memberId, p_give: true });
  expect(endOf('reg-1')).toBe(day(107));
  expect(endOf('reg-2')).toBe(day(101));
  // Each of the two is told one time, nobody else; the alert of the owner is done.
  expect(sql(`select m.title || ' | ' || m.body || ' | ' || string_agg(x.name, ',') from public.gym_messages m join public.gym_message_to t using (message_id) join public.gym_members x on x.member_id = t.member_id
    where m.gym_id = ${lit(G)} group by m.message_id, m.title, m.body order by string_agg(x.name, ',');`).split('\n')).toEqual(['Aditi Rao', 'Sneha Kulkarni'].map((who) =>
    `You won the gym challenge | You reached the goal in the gym challenge "${NEW}". 7 free days were added to your membership. | ${who}`));
  expect(sql(`select count(*) filter (where handled_at is null) || '/' || count(*) from public.gym_alerts where gym_id = ${lit(G)} and kind = 'challenge_winners';`)).toBe('0/1');
  await show(page, { ...PHONE, path: '/' });
  await page.waitForTimeout(2_000);
  await expect(job).toHaveCount(0);

  // ---- 7. The panel's own record of the member says the new last day.
  await openMember(page, 'Aditi Rao');
  await expect(main(page)).toContainText(short(day(107)), { timeout: 20_000 });
  await shot(page, '12-member');

  const count = seen.reduce((m, [fn, s]) => ({ ...m, [`${fn} ${s}`]: (m[`${fn} ${s}`] ?? 0) + 1 }), {});
  console.log(`REAL CALLS of ${TODAY}: ${JSON.stringify(count)}`);
  expect(seen.filter(([, s]) => s >= 300), 'no call of the panel was refused').toEqual([]);
  for (const fn of ['crm_pull', 'owner_challenges', 'owner_replace_challenge', 'owner_offers', 'owner_alert_list', 'owner_confirm_challenge_reward']) expect(seen.some(([f]) => f === fn), `${fn} went to the real server`).toBe(true);
});
