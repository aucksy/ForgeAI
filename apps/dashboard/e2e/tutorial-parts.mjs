// Made by own/build.py for the tutorial pictures. Never landed.
import { NOW, NoSuchFunction, Refusal, TODAY, WEB_PUSH_FNS } from './support.mjs';

const T0 = NOW.getTime();

export const AI_FNS = ['owner_ai_wallet', 'owner_ai_task_save', 'owner_ai_spend', 'owner_ai_refund', 'owner_ai_tasks', 'owner_ai_status'];

export function installAi(server) {
  const ai = { on: false, balance: 84, freeLeft: 34, tasks: new Map(), recent: [] };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!AI_FNS.includes(fn)) return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (!ai.on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    const p = server.anyone(args.p_key);
    if (p.role !== 'owner') throw new Refusal('OWNER_ONLY');
    switch (fn) {
      case 'owner_ai_wallet':
        return {
          ok: true, balance: ai.balance, free_left: Math.min(ai.freeLeft, ai.balance), monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false,
          month: '2027-01', low_at: 5, packs: [{ credits: 50, inr: 149 }, { credits: 150, inr: 399, popular: true }, { credits: 500, inr: 999 }],
          recent: ai.recent,
        };
      case 'owner_ai_task_save': {
        const t = ai.tasks.get(args.p_id);
        if (t && t.status === 'done') throw new Refusal('ALREADY_DONE');
        ai.tasks.set(args.p_id, { id: args.p_id, at: T0, request: args.p_request, spoken: args.p_spoken === true, actions: args.p_actions, status: 'drafted', credits: 0 });
        return { ok: true, id: args.p_id, status: 'drafted' };
      }
      case 'owner_ai_spend': {
        const t = ai.tasks.get(args.p_task_id);
        if (!t) throw new Refusal('NOT_FOUND');
        if (t.credits > 0) throw new Refusal('ALREADY_SPENT');
        if (ai.balance < args.p_credits) throw new Refusal('NO_CREDITS');
        ai.balance -= args.p_credits;
        ai.freeLeft = Math.max(0, ai.freeLeft - args.p_credits);
        t.credits = args.p_credits;
        t.status = 'done';
        ai.recent.unshift({ at: T0, delta: -args.p_credits, reason: 'spend', note: String(t.request).slice(0, 120), task_id: t.id });
        return { ok: true, task_id: t.id, credits: args.p_credits, balance: ai.balance, free_left: ai.freeLeft };
      }
      case 'owner_ai_refund':
        throw new Refusal('NOT_FOUND');
      case 'owner_ai_tasks':
        return { ok: true, tasks: [...ai.tasks.values()].reverse() };
      default:
        return { ok: true, paid: true, trial: false };
    }
  };
  return ai;
}

export async function installWorker(page) {
  const worker = { asked: [], rewrites: [], plans: [], voice: 0, off: false, rewriteFails: false };
  await page.route('**/api/assist', async (route) => {
    const body = route.request().postDataJSON();
    worker.asked.push(body);
    if (worker.off) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'The AI Assistant is switched off.', reason: 'off' }) });
    const a = worker.answer(String(body.text ?? ''));
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...a, left: 40, masked: 0 }) });
  });
  await page.route('**/api/assist/rewrite', async (route) => {
    const body = route.request().postDataJSON();
    worker.rewrites.push(body);
    // R-501: "Add the same message in Hindi" keeps the English and adds the Hindi; `rewriteFails` = the AI is down.
    if (worker.rewriteFails) return route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'The AI did not answer. Try again, or say it another way.' }) });
    if (/Hindi/.test(String(body.how))) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ title_en: body.title_en, body_en: body.body_en, ...CHHATH_HI, left: 39 }) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ title_en: 'Gym closed tomorrow', body_en: 'Closed tomorrow, Sunday. Open Monday 6 am.', title_hi: '', body_hi: '', left: 39 }),
    });
  });
  // The plan writer (deploy/panel/assistPlan.js): a plan made only of exercises from the list the browser sent.
  await page.route('**/api/assist/plan', async (route) => {
    const body = route.request().postDataJSON();
    worker.plans.push(body);
    const lib = body.exercises.filter((e) => !e.custom && e.kind === 'weight_reps');
    const ex = (e) => ({ name: e.name, catalogKey: e.key, logType: e.kind, sets: 3, repMin: 10, repMax: 12, primary: e.primary, restSec: 60, note: null });
    const routines = Array.from({ length: body.days_per_week }, (_, i) => ({ name: `Day ${i + 1} · Full body`, dayType: 'full', exercises: lib.slice(i * 4, i * 4 + 4).map(ex) }));
    const n = routines.reduce((k, r) => k + r.exercises.length, 0);
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        plan: { name: `Fat loss · ${body.days_per_week} days · Beginner`, note: 'Warm up for 10 minutes first.', routines, assign: { memberIds: [], planIds: [] } },
        summary: `A ${body.days_per_week}-day fat loss plan for a beginner: ${n} exercises. The trainer adds the weights.`,
        left: 38,
        dropped: 0,
      }),
    });
  });
  await page.route('**/api/assist/voice', async (route) => {
    worker.voice += 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'Who are my members?', provider: 'sarvam' }) });
  });
  return worker;
}

export function installWebPush(server) {
  // `counts`: the server also says how many devices get alerts (0197).
  const push = { on: false, counts: false, settings: { mode: 'daily', minute: 660, weekday: 1 }, devices: new Map() };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!WEB_PUSH_FNS.includes(fn)) return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (!push.on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
    const p = server.anyone(args.p_key);
    const owner = p.role === 'owner';
    if (fn === 'owner_alert_settings') return { ok: true, ...push.settings, canEdit: owner, ...(push.counts ? { devices: push.devices.size } : {}) };
    if (fn === 'owner_save_alert_settings') {
      if (!owner) throw new Refusal('OWNER_ONLY');
      push.settings = { mode: args.p_mode, minute: args.p_minute, weekday: args.p_weekday };
      return { ok: true, ...push.settings, canEdit: true };
    }
    if (fn === 'owner_save_web_push') {
      push.devices.set(args.p_endpoint, args.p_key);
      return { ok: true, on: true };
    }
    if (fn === 'owner_clear_web_push') {
      push.devices.delete(args.p_endpoint);
      return { ok: true, on: false, removed: 1 };
    }
    return { ok: true, on: push.devices.get(args.p_endpoint) === args.p_key };
  };
  return push;
}

export async function pushBrowser(page, endpoint) {
  await page.route('**/api/push/web-key', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'B'.repeat(86) + 'A' }) }),
  );
  await page.addInitScript((end) => {
    const perm = () => localStorage.getItem('e2e.notifyPermission') || 'default';
    class FakeNotification {
      static get permission() {
        return perm();
      }
      static requestPermission() {
        localStorage.setItem('e2e.notifyPermission', 'granted');
        window.__asked = (window.__asked || 0) + 1;
        return Promise.resolve('granted');
      }
      close() {}
    }
    window.Notification = FakeNotification;
    if (!('PushManager' in window)) window.PushManager = function PushManager() {};
    const sub = {
      endpoint: end,
      toJSON: () => ({ endpoint: end, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }),
      unsubscribe: async () => {
        localStorage.removeItem('e2e.subscribed');
        return true;
      },
    };
    const pushManager = {
      getSubscription: async () => (localStorage.getItem('e2e.subscribed') ? sub : null),
      subscribe: async (opts) => {
        window.__subscribedWithKey = opts.applicationServerKey.length;
        localStorage.setItem('e2e.subscribed', '1');
        return sub;
      },
    };
    const reg = { pushManager };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: async () => reg, ready: Promise.resolve(reg), register: async () => reg, addEventListener() {}, controller: null },
    });
  }, endpoint);
}

export const GYM_UUID = '5e1f0c2a-7b3d-4e8f-9a01-23456789abcd';

export const TAKEN = new Set(['iron-temple-gym']);

export function installWebPage(server, { page = null } = {}) {
  const state = { page, saves: [], slots: 0 };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!['owner_gym_page', 'owner_save_gym_page', 'owner_gym_page_photo_slot'].includes(fn)) return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (fn === 'owner_gym_page') {
      const p = server.anyone(args.p_key);
      return { canEdit: p.role === 'owner', page: state.page };
    }
    if (fn === 'owner_gym_page_photo_slot') {
      server.ownerOnly(args.p_key);
      state.slots += 1;
      const id = String(state.slots).padStart(32, '0');
      return { ok: true, gymId: GYM_UUID, photoId: id, path: `${GYM_UUID}/${id}.webp`, url: `https://join.mettleup.fit/p/${GYM_UUID}/${id}.webp` };
    }
    server.ownerOnly(args.p_key);
    const pg = args.p_page;
    state.saves.push(pg);
    if (!/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(pg.slug) || pg.slug.includes('--')) return { error: 'BAD_SLUG' };
    if (TAKEN.has(pg.slug)) return { error: 'SLUG_TAKEN' };
    const termsAt = state.page?.termsAt ?? (pg.published && pg.termsAgreed ? NOW.getTime() : null);
    if (pg.published && termsAt === null) return { error: 'NEEDS_TERMS' };
    state.page = {
      slug: pg.slug, published: pg.published, indexable: pg.indexable, hiddenByHq: state.page?.hiddenByHq ?? false, hqNote: state.page?.hqNote ?? null,
      area: pg.area, city: pg.city, about: pg.about, highlights: pg.highlights, photos: pg.photos, mapsUrl: pg.mapsUrl, lat: pg.lat, lng: pg.lng,
      showPhone: pg.showPhone, whatsapp: pg.whatsapp, aiHelper: pg.aiHelper, termsAt, updatedAt: NOW.getTime(),
    };
    return { ok: true, page: state.page };
  };
  return state;
}

export async function pagesSwitch(page, on) {
  const sw = { on, asked: 0 };
  const add = (context) =>
    context.route('**/api/switches', (route) => {
      sw.asked += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: sw.on }) });
    });
  await add(page.context());
  sw.follow = (server) => {
    const attach = server.attach.bind(server);
    server.attach = async (context) => {
      await attach(context);
      await add(context);
    };
  };
  return sw;
}

export async function photoBucket(context, png) {
  const kept = [];
  await context.route(/\/storage\/v1\/object\/(authenticated\/)?gym-page-photos\//, async (route) => {
    const req = route.request();
    if (req.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } });
      return;
    }
    kept.push({ url: req.url(), type: req.headers()['content-type'] ?? '' });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: 'gym-page-photos/x', Id: 'x' }) });
  });
  return kept;
}

export const FIELDS = {
  razorpay: [
    { name: 'keyId', label: 'Key Id', secret: false, placeholder: 'rzp_test_…' },
    { name: 'keySecret', label: 'Key Secret', secret: true, placeholder: '' },
  ],
  cashfree: [
    { name: 'appId', label: 'App ID', secret: false, placeholder: '' },
    { name: 'secretKey', label: 'Secret Key', secret: true, placeholder: '' },
  ],
  // R-547: this pretend server sends all four with no connection; the screen must show only Razorpay and Cashfree.
  payu: [
    { name: 'key', label: 'Merchant key', secret: false, placeholder: '' },
    { name: 'salt', label: 'Salt', secret: true, placeholder: '' },
  ],
  phonepe: [
    { name: 'clientId', label: 'Client ID', secret: false, placeholder: '' },
    { name: 'clientVersion', label: 'Client version', secret: false, placeholder: '1' },
    { name: 'clientSecret', label: 'Client secret', secret: true, placeholder: '' },
  ],
};

export async function payServer(page, { live = false } = {}) {
  const state = { connected: null, request: null, paid: false, recorded: null, sent: [] };
  const conn = () =>
    state.connected
      ? { provider: 'razorpay', mode: 'test', testMode: true, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: '2027-01-02T10:00:00.000Z' }
      : null;
  const view = () => ({
    ...state.request,
    status: state.paid ? 'paid' : 'open',
    paidP: state.paid ? state.request.amountP : 0,
    method: state.paid ? 'upi' : null,
    paymentId: state.paid ? 'pay_TEST123' : null,
    paidAt: state.paid ? '2027-01-02T10:05:00.000Z' : null,
    recorded: Boolean(state.recorded),
    receiptNo: state.recorded,
  });
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    state.sent.push({ path, body });
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (path === 'desk') {
      return json({
        connectOn: true,
        testMode: true,
        canManage: true,
        providers: [
          { id: 'razorpay', name: 'Razorpay', fields: FIELDS.razorpay, oauth: false, connection: conn() },
          { id: 'cashfree', name: 'Cashfree', fields: FIELDS.cashfree, oauth: false, connection: null },
          { id: 'payu', name: 'PayU', fields: FIELDS.payu, oauth: false, connection: null },
          { id: 'phonepe', name: 'PhonePe', fields: FIELDS.phonepe, oauth: false, connection: null },
        ],
      });
    }
    if (path === 'connect') {
      state.connected = true;
      return json({ connection: conn() });
    }
    if (path === 'request') {
      state.request = {
        id: 'pr_0123456789abcdef0123',
        kind: 'fee',
        memberId: body.memberId,
        ref: body.ref,
        amountP: body.amountP,
        label: body.label,
        note: body.note,
        upiId: body.upiId,
        payee: body.payee,
        provider: 'razorpay',
        providerName: 'Razorpay',
        // Payment sweep (R-542): a LIVE request (the computer run) becomes a receipt; a test one (the phone run) never.
        testMode: !live,
        url: 'https://rzp.io/i/mettleuptest',
        failed: false,
        late: false,
        createdAt: '2027-01-02T10:00:00.000Z',
        expiresAt: null,
      };
      return json({ request: view() });
    }
    if (path === 'check') return json({ request: view() });
    if (path === 'claim') return json({ token: 'lease123', request: view() });
    if (path === 'recorded') {
      state.recorded = body.receiptNo || 'saved';
      return json({ request: view() });
    }
    if (path === 'paid') return json({ paid: [], shopPaid: [] });
    return json({ on: false, why: 'NOT_READY' });
  });
  return state;
}
