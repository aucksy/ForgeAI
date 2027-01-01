// R-1402 (openspec gym-feed, 1.20): the Gym feed of a made-up gym on the pretend server, as supabase/migrations/0239_gym_feed.sql
// answers (the rules themselves are tested in supabase/tests/0239_gym_feed.sql). The people are not real, and the faces are drawn.
// Saturday 17 Oct 2026, 10:00.
import { Refusal, TODAY, plusDays } from './support.mjs';

export const FACES = [
  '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',
];

const PEOPLE = ['Aditi Rao', 'Karan Malhotra', 'Sneha Kulkarni', 'Vikram Shah', 'Priya Menon', 'Arjun Nair', 'Meera Joshi', 'Rohit Verma'];
const WORKOUTS = [['Push day', 62, 5240], ['Leg day', 71, 8900], ['Pull day', 58, 4870], ['Full body', 49, 3650], ['Yoga and stretching', 40, 0]];
const who = (n) => ({ gym: 'g1', roster: `m${n}`, name: PEOPLE[n - 1], branch: null });
const day = (n) => plusDays(TODAY, n);

/** `posts`: how many workouts; `reports`: 'both' | 'none'; `off`: days ago that the owner switched it off; `closed`: by MettleUp. */
export function feedServer(server, { posts = 34, reports = 'both', sharing = 8, off = null, closed = false } = {}) {
  const st = { calls: [], refuse: null, offAt: off === null ? null : day(-off), closed, stopped: [] };
  st.posts = Array.from({ length: posts }, (_, i) => {
    const n = (i * 3) % PEOPLE.length + 1;
    const [workout, min, kg] = WORKOUTS[i % WORKOUTS.length];
    return { ...who(n), id: 900 - i, person: n, day: day(-Math.floor(i / 3)), workout, min, kg, likes: (i * 5) % 7, removed: null };
  });
  if (posts > 20) {
    st.posts[5].removed = { on: day(-1), by: 'gym', who: 'Sunita Verma' };
    st.posts[9].removed = { on: day(-2), by: 'hq', who: 'MettleUp' };
  }
  const report = (id, n, more) => ({ ...who(n), id, kind: 'post', post: null, reason: 'rude', copy: {}, photo: null, on: TODAY, state: 'open', decision: null, ...more });
  st.reports = reports === 'none' ? [] : [
    report(1, 4, { post: 898, copy: { name: PEOPLE[3], workout: 'Losers of this gym', ex: ['Show-off curl'] }, on: day(-1) }),
    report(2, 2, { kind: 'person', reason: 'photo', copy: { name: PEOPLE[1], line: 'Best body in town, call me' }, photo: FACES[1], on: day(-2) }),
  ];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!fn.startsWith('owner_feed')) return base(fn, args);
    const me = server.anyone(args.p_key);
    const owner = me.role === 'owner';
    st.calls.push([fn, args]);
    if (fn !== 'owner_feed' && st.refuse) {
      const code = st.refuse;
      st.refuse = null;
      throw new Refusal(code);
    }
    if (fn === 'owner_feed') {
      const on = !st.offAt && !st.closed;
      const [d, id] = args.p_before ?? [null, 0];
      const list = on ? st.posts.filter((p) => !p.removed && !st.stopped.some((s) => s.roster === p.roster) && (d === null || p.day < d || (p.day === d && p.id < Number(id)))) : [];
      const shown = list.slice(0, 30);
      const faces = [...new Set(shown.map((p) => p.person))].filter((n) => n <= FACES.length);
      return {
        canStop: owner, on, offAt: st.offAt, sharing: on ? sharing : 0, members: 42, reports: st.reports,
        posts: shown.map(({ removed, ...p }) => p), more: list.length > 30,
        removed: on ? st.posts.filter((p) => p.removed).map(({ removed, min, kg, likes, ...p }) => ({ ...p, ...removed })) : [],
        photos: faces.map((n) => [n, FACES[n - 1]]), stopped: owner ? st.stopped : [],
      };
    }
    if (fn === 'owner_feed_report') {
      const r = st.reports.find((x) => x.id === args.p_report);
      if (!r) return { report: null };
      st.reports = st.reports.filter((x) => x !== r);
      const p = st.posts.find((x) => x.id === r.post);
      if (p && args.p_remove) p.removed = { on: TODAY, by: 'gym', who: me.name };
      return { report: { id: r.id, decision: args.p_remove ? 'removed' : 'kept' } };
    }
    if (fn === 'owner_feed_post') {
      const p = st.posts.find((x) => x.id === args.p_post);
      if (!p) return { post: null };
      p.removed = args.p_show ? null : { on: TODAY, by: 'gym', who: me.name };
      return { post: { id: p.id } };
    }
    if (!owner) throw new Refusal('OWNER_ONLY');
    if (fn === 'owner_feed_stop') {
      const n = Number(args.p_roster.slice(1));
      st.stopped = st.stopped.filter((s) => s.roster !== args.p_roster);
      if (args.p_stop) st.stopped.push({ ...who(n), reason: args.p_reason, by: 'gym', who: me.name, on: TODAY });
      return { stopped: st.stopped };
    }
    st.offAt = args.p_on ? null : TODAY;
    return { on: args.p_on };
  };
  return st;
}
