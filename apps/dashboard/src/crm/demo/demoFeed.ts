/**
 * R-1402 (openspec gym-feed, design D1.8): the Gym feed of the demo gym. 14 made-up members share, with 24 workouts of the 12
 * days before the demo's day, one open report and one removed workout. It answers as owner_feed and its four changes do
 * (supabase/migrations/0239_gym_feed.sql). A change stays in this page; a reload starts it over.
 */
import { addDays, type DateISO } from '../logic/dates';
import type { Member } from '../types';
import { DEMO_STAFF } from './showcase';

type Row = Record<string, unknown>;

export const DEMO_FEED = { people: 14, posts: 24, days: 12 } as const;

const WORKOUTS: [string, number, number][] = [
  ['Push day', 62, 5240],
  ['Leg day', 71, 8900],
  ['Pull day', 58, 4870],
  ['Full body', 49, 3650],
  ['Chest and triceps', 55, 4410],
  ['Back and biceps', 64, 5120],
  ['Shoulders', 43, 2380],
];

interface Post {
  id: number;
  who: Member;
  person: number;
  day: DateISO;
  workout: string;
  min: number;
  kg: number;
  likes: number;
  removed: { on: DateISO; who: string } | null;
}

export function demoFeed(app: readonly Member[], gym: string, today: DateISO) {
  const people = app.slice(0, DEMO_FEED.people);
  const posts: Post[] = Array.from({ length: people.length ? DEMO_FEED.posts : 0 }, (_, i) => {
    const person = (i * 5) % people.length;
    const [workout, min, kg] = WORKOUTS[(i * 3) % WORKOUTS.length]!;
    return { id: 1000 - i, who: people[person]!, person: person + 1, day: addDays(today, -1 - Math.floor(i / 2)), workout, min: min + (i % 4) * 3, kg: kg + (i % 5) * 130, likes: (i * 7) % 6, removed: null };
  });
  // The one that the desk removed, and the one that a member reported.
  if (posts[9]) posts[9].removed = { on: addDays(today, -4), who: DEMO_STAFF.desk.name };
  let report: Post | null = posts[3] ?? null;
  const stopped = new Map<string, Row>();
  let offAt: DateISO | null = null;

  const base = (p: Post): Row => ({ id: p.id, person: p.person, gym, roster: p.who.id, name: p.who.fullName, branch: null, day: p.day, workout: p.workout });
  const shown = () => posts.filter((p) => !p.removed && !stopped.has(p.who.id));
  const remove = (p: Post, who: string) => {
    p.removed = { on: today, who };
    if (report === p) report = null;
  };

  return {
    page(owner: boolean, before: unknown): Row {
      const [day, id] = Array.isArray(before) ? [String(before[0]), Number(before[1])] : [null, 0];
      const list = offAt ? [] : shown().filter((p) => day === null || p.day < day || (p.day === day && p.id < id));
      return {
        canStop: owner,
        on: offAt === null,
        offAt,
        sharing: offAt ? 0 : people.filter((m) => !stopped.has(m.id)).length,
        members: app.length,
        reports: report ? [{ id: 1, kind: 'post', post: report.id, gym, roster: report.who.id, name: report.who.fullName, branch: null, reason: 'other', copy: { name: report.who.fullName, workout: report.workout, ex: [] }, photo: null, on: addDays(today, -1), state: 'open', decision: null }] : [],
        posts: list.slice(0, 30).map((p) => ({ ...base(p), min: p.min, kg: p.kg, likes: p.likes })),
        more: list.length > 30,
        removed: posts.filter((p) => p.removed).map((p) => ({ ...base(p), on: p.removed!.on, by: 'gym', who: p.removed!.who })),
        photos: [],
        stopped: owner ? [...stopped.values()] : [],
      };
    },
    report(id: number, take: boolean, who: string): Row {
      if (id !== 1 || !report) return { report: null };
      if (take) remove(report, who);
      report = null;
      return { report: { id, decision: take ? 'removed' : 'kept' } };
    },
    post(id: number, show: boolean, who: string): Row {
      const p = posts.find((x) => x.id === id);
      if (!p) return { post: null };
      if (show) p.removed = null;
      else remove(p, who);
      return { post: { id, removed: !show, by: show ? null : 'gym' } };
    },
    stop(roster: string, stop: boolean, reason: string, who: string): Row {
      const m = people.find((x) => x.id === roster);
      if (!m) return { stopped: null };
      if (stop) stopped.set(roster, { gym, roster, name: m.fullName, branch: null, reason, by: 'gym', who, on: today });
      else stopped.delete(roster);
      return { stopped: [...stopped.values()] };
    },
    turn(on: boolean): Row {
      offAt = on ? null : (offAt ?? today);
      return { on };
    },
  };
}
