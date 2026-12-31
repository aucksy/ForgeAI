// F673 (openspec challenge-days-right): the challenges of the made-up gym of today-calm.seed.mjs on the pretend server, with the
// rules of 0236 (when winners are final, who waits, who can get the days) and 0237 (more free numbers, a start in the past,
// replace in one step). The rules themselves are tested in supabase/tests/0236_challenge_days_right.sql and
// 0237_challenge_free_numbers.sql. Nobody here is real. Saturday 17 Oct 2026, 10:00.
import { NOW, Refusal, TODAY } from './support.mjs';
import { day } from './today-calm.seed.mjs';

const DAY = 86_400_000;
export const wait = { state: 'confirm', reason: null, days: 7, newEnd: null, can: 'ok', waits: true };

/** One winner: `id` is a member of the busy gym. */
export const winner = (id, name, reward = wait, more = {}) => ({ memberId: `app-${id}`, name, phone: null, value: 12, days: 10, rosterId: id, reward: { ...reward }, ...more });

/** One challenge; `from` and `to` are days from today. */
export const challenge = (id, title, from, to, more = {}) => ({
  id, title, measure: 'workouts', goal: 12, startsOn: day(from), endsOn: day(to), prizeDays: 7, createdByName: 'Ramesh Sharma', createdAt: NOW.getTime() + (from - 1) * DAY,
  cancelledAt: null, entrants: 0, hitters: [], ...more,
});

/** `n` members of the gym who have the MettleUp app (owner_app_members), so the page does not say that nobody joined. */
export const appPeople = (n) =>
  Array.from({ length: n }, (_, i) => ({ member_id: `app-p${i + 1}`, name: `Member ${i + 1}`, phone: `+9198290222${10 + i}`, joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }));

/** `known` false: a server without 0236 and 0237. `numbers` false: 0236 is there and 0237 is not yet. `offerRuns`: a workout offer of the gym runs too. */
export function challengeServer(server, { list = [], known = true, numbers = known, offerRuns = false, offerPrize = null } = {}) {
  const st = { known, numbers, list, offerRuns, offerPrize, saved: [], replaced: [], confirmed: [], marked: [], refuse: null };
  server.offerServer = true;
  const status = (c) => (c.cancelledAt ? 'cancelled' : c.startsOn > TODAY ? 'upcoming' : c.endsOn < TODAY && !c.settling ? 'ended' : 'running');
  const shares = (a, b) => a.startsOn <= b.endsOn && a.endsOn >= b.startsOn;
  const live = () => st.list.filter((c) => !c.cancelledAt);
  const old = ({ can, waits, ...r }) => r;
  const shown = (c) => {
    const { settling, ...rest } = c;
    if (st.known) return { ...rest, status: status(c), ...(settling ? { settling: true } : {}) };
    return { ...rest, status: status(c), hitters: c.hitters.map(({ days, rosterId, ...h }) => ({ ...h, reward: h.reward && old(h.reward) })) };
  };
  const add = (p) => {
    const c = { ...challenge(`c-new-${st.saved.length + st.replaced.length}`, p.title, 0, 0), ...p, createdAt: NOW.getTime() };
    st.list.unshift(c);
    return c;
  };
  const hitter = (args) => {
    const h = st.list.find((c) => c.id === args.p_challenge)?.hitters.find((x) => x.memberId === args.p_member);
    if (!h) throw new Refusal('GONE');
    return h;
  };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    const me = () => server.anyone(args.p_key);
    const owner = () => {
      if (me().role !== 'owner') throw new Refusal('OWNER_ONLY');
    };
    if (fn === 'owner_challenges') {
      const canEdit = me().role === 'owner';
      return {
        canEdit, autoRewards: true, checkins: true, challenges: st.list.map(shown),
        ...(st.numbers ? { limits: { pastDays: 21, prizeMax: 365, goalMax: 366 }, canReplace: canEdit } : {}),
        ...(st.known ? { offerRuns: st.offerRuns } : {}),
      };
    }
    if (fn === 'owner_board') return { canEdit: me().role === 'owner', members: 0, workouts: { top: [] }, kg: { top: [] }, hiddenMembers: [] };
    if (fn === 'owner_offers') {
      const waiting = st.list.filter((c) => status(c) === 'ended').flatMap((c) => c.hitters).filter((h) => h.reward?.waits).length;
      return { ...base(fn, args), ...(st.known ? { challengeWinners: me().role === 'owner' ? waiting : 0, challengePrize: st.offerPrize } : {}) };
    }
    if (fn === 'owner_save_challenge') {
      owner();
      const p = args.p_challenge;
      const most = st.numbers ? 365 : 60;
      if (p.prizeDays > most || p.startsOn < day(st.numbers ? -21 : 0)) throw new Refusal('INVALID');
      if (live().some((c) => c.id !== p.id && shares(c, p))) throw new Refusal('OVERLAP');
      const now = p.id ? st.list.find((c) => c.id === p.id) : null;
      if (p.id && !now) throw new Refusal('GONE');
      st.saved.push(p);
      if (now) Object.assign(now, p);
      else add(p);
      return { ok: true };
    }
    if (fn === 'owner_replace_challenge' && st.numbers) {
      owner();
      const { p_old: oldId, p_challenge: p, p_later: later } = args;
      if (st.refuse) throw new Refusal(st.refuse);
      const running = oldId ? st.list.find((c) => c.id === oldId && status(c) === 'running') : null;
      if (oldId && !running) throw new Refusal('GONE');
      const seen = later?.seen ?? [];
      const inWay = live().filter((c) => status(c) === 'upcoming' && shares(c, p));
      if (inWay.some((c) => !seen.some((s) => s.id === c.id && s.startsOn === c.startsOn && s.endsOn === c.endsOn))) throw new Refusal('CHANGED');
      if (running) running.cancelledAt = NOW.getTime();
      // As 0237: the workouts of the new days count at once, so who takes part and who reached the new goal are there already.
      const same = running && running.measure === p.measure && p.startsOn <= running.startsOn;
      const people = same ? { entrants: running.entrants, hitters: running.hitters.filter((h) => h.value >= p.goal).map((h) => ({ ...h, reward: null })) } : {};
      let upto = p.endsOn;
      for (const s of seen) {
        const c = st.list.find((x) => x.id === s.id);
        if (later.do === 'cancel') c.cancelledAt = NOW.getTime();
        else {
          const long = (Date.parse(c.endsOn) - Date.parse(c.startsOn)) / DAY;
          const plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
          c.startsOn = plus(upto, 8);
          c.endsOn = plus(c.startsOn, long);
          upto = c.endsOn;
        }
      }
      st.replaced.push(args);
      Object.assign(add(p), people);
      return { ok: true };
    }
    if (fn === 'owner_confirm_challenge_reward') {
      owner();
      const h = hitter(args);
      st.confirmed.push([args.p_member, args.p_give]);
      if (!args.p_give) h.reward = { state: 'none', reason: 'skipped', days: 0, newEnd: null };
      else if (h.reward.can === undefined || h.reward.can === 'ok') h.reward = { state: 'added', reason: null, days: h.reward.days, newEnd: day(207) };
      return h.reward;
    }
    if (fn === 'owner_challenge_prize_by_hand') {
      owner();
      const h = hitter(args);
      st.marked.push([args.p_member, args.p_undo]);
      h.reward = { state: 'added', reason: 'by_hand', days: h.reward.days, newEnd: null };
      return h.reward;
    }
    return base(fn, args);
  };
  return st;
}
