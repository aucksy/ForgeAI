#!/usr/bin/env node
/**
 * R-1283 (F672): the made-up gym of the App Store pictures s1 to s6. "Example Gym" is no real gym and its people are
 * invented, so no picture can show a real member. It runs only on the cloud Mac, for the trial ios-store-gym of
 * ios.yml: that test build's server address is this one (http://127.0.0.1:8787), and no other build knows it.
 *
 * It answers the app's calls /rest/v1/rpc/<name> in the shape of the real server. A call it does not know gets the
 * answer of a server without that function (PGRST202): the app then hides that part.
 * apps/mobile/test/ci/storeGymServer.test.ts runs the app's own readers over every answer.
 *
 * Usage: node scripts/ci/store_gym_server.mjs [port]
 */
import http from 'node:http';
import { pathToFileURL } from 'node:url';

export const PORT = 8787;
export const CODE = 'EXGYM7';
const GYM = { gymId: '00000000-0000-4000-8000-0000000e6a01', gymName: 'Example Gym' };
const MEMBER = { memberKey: 'store-picture-member-key', memberId: '00000000-0000-4000-8000-0000000e6a02' };
const NAME = 'Arjun M';
const DAY_MS = 86400000;
const INDIA_MS = 330 * 60000;

/** The date in India, `add` days from now. */
export function indiaDay(now, add = 0) {
  return new Date(now + INDIA_MS + add * DAY_MS).toISOString().slice(0, 10);
}

/** 9:41 am in India on the day of `now`: the time on the status bar of every store picture. */
export function at941(now) {
  return Date.parse(`${indiaDay(now)}T09:41:00+05:30`);
}

const ex = (name, catalogKey, primary, sets, repMin, repMax) => ({ name, catalogKey, logType: 'weight_reps', sets, repMin, repMax, primary });

const ROUTINES = [
  {
    name: 'Push',
    dayType: 'push',
    exercises: [
      ex('Barbell Bench Press', 'barbell_bench_press', 'chest', 4, 6, 8),
      ex('Incline Dumbbell Press', 'incline_dumbbell_press', 'chest', 3, 8, 12),
      ex('Dumbbell Shoulder Press', 'dumbbell_shoulder_press', 'shoulders', 3, 8, 12),
      ex('Lateral Raise', 'lateral_raise', 'shoulders', 3, 12, 15),
      ex('Triceps Pushdown', 'triceps_pushdown', 'triceps', 3, 10, 15),
    ],
  },
  {
    name: 'Pull',
    dayType: 'pull',
    exercises: [
      ex('Lat Pulldown', 'lat_pulldown', 'back', 4, 8, 12),
      ex('Barbell Row', 'barbell_row', 'back', 3, 6, 10),
      ex('Seated Cable Row', 'seated_cable_row', 'back', 3, 8, 12),
      ex('Face Pull', 'face_pull', 'shoulders', 3, 12, 15),
      ex('Barbell Curl', 'barbell_curl', 'biceps', 3, 8, 12),
    ],
  },
  {
    name: 'Legs',
    dayType: 'legs',
    exercises: [
      ex('Leg Press', 'leg_press', 'quads', 4, 8, 12),
      ex('Romanian Deadlift', 'romanian_deadlift', 'hamstrings', 3, 8, 10),
      ex('Lying Leg Curl', 'lying_leg_curl', 'hamstrings', 3, 10, 15),
      ex('Leg Extension', 'leg_extension', 'quads', 3, 10, 15),
      ex('Standing Calf Raise', 'standing_calf_raise', 'calves', 4, 12, 15),
    ],
  },
];

/** The gym's day, hour by hour (0 to 4, null = closed): full before work and after work, quiet in between. */
const WEEKDAY = [null, null, null, null, null, 2, 4, 4, 3, 1, 1, 1, 1, 1, 0, 0, 1, 2, 4, 4, 4, 3, 1, null];
const WEEKEND = [null, null, null, null, null, 1, 3, 4, 3, 1, 1, 1, 1, 0, 0, 1, 1, 2, 3, 3, 2, 2, 1, null];
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const byDay = (week, weekend) => Object.fromEntries(DAYS.map((d, i) => [d, i < 5 ? week : weekend]));

const TOP = (rows) => rows.map(([name, value, me], i) => ({ rank: i + 1, name, value, me: me === true }));
const WORKOUTS = TOP([['Priya S', 19], ['Neha K', 17], [NAME, 14, true], ['Karan V', 12], ['Riya D', 11], ['Sameer P', 9], ['Ananya R', 8]]);
const KG = TOP([['Karan V', 64200], ['Priya S', 58900], [NAME, 51300, true], ['Sameer P', 47800], ['Neha K', 42100], ['Riya D', 36500], ['Ananya R', 29400]]);
const mine = (rows) => { const r = rows.find((x) => x.me); return { rank: r.rank, value: r.value }; };

/** The answer of one call, or undefined for a call this gym does not know. */
export function answer(fn, now) {
  switch (fn) {
    case 'gym_preview':
      return { gymName: GYM.gymName, joinCode: CODE };
    case 'member_join':
      return { ...MEMBER, ...GYM, joinCode: CODE, name: NAME, plan: 'pro' };
    case 'member_me':
      return { ...GYM };
    case 'member_claim_phone':
      return { ok: true, gymName: GYM.gymName };
    case 'member_membership':
      return {
        ok: true,
        gymName: GYM.gymName,
        memberName: NAME,
        day: indiaDay(now),
        current: { planName: '12 months', startsOn: indiaDay(now, 62 - 364), endsOn: indiaDay(now, 62) },
        next: null,
        lastEndedOn: null,
        visitsThisMonth: Math.min(17, Math.max(1, Math.round(Number(indiaDay(now).slice(8)) * 0.55))),
      };
    case 'member_board':
      return {
        ok: true,
        gymName: GYM.gymName,
        members: 86,
        workouts: { top: WORKOUTS, me: mine(WORKOUTS) },
        kg: { top: KG, me: mine(KG) },
        challenge: {
          id: '00000000-0000-4000-8000-0000000e6a03',
          title: '20 workouts in 30 days',
          measure: 'workouts',
          goal: 20,
          startsOn: indiaDay(now, -20),
          endsOn: indiaDay(now, 9),
          prizeDays: 0,
          myValue: 14,
        },
      };
    case 'member_gym_busy':
      return { ok: true, learning: false, gymId: GYM.gymId, level: 'quiet', about: 8, weeks: 8, week: byDay(WEEKDAY, WEEKEND) };
    case 'member_gym_timings': {
      const day = { kind: 'hours', ranges: [{ open: '05:30', close: '23:00' }] };
      return { ok: true, ...GYM, hours: { week: byDay(day, day), special: [], note: '' } };
    }
    case 'member_messages':
      return [
        { id: '00000000-0000-4000-8000-0000000e6a04', kind: 'offer', title: 'Bring a friend on Saturday', body: 'Your friend trains with you for free on Saturday.', createdAt: new Date(at941(now) - 40 * 60000).toISOString(), seen: true },
        { id: '00000000-0000-4000-8000-0000000e6a05', kind: 'announcement', title: 'We open at 5:30 am from Monday', body: 'Come before work. The desk is open from the first minute.', createdAt: new Date(at941(now) - 26 * 3600000).toISOString(), seen: true },
      ];
    case 'member_saw_messages':
      return { ok: true };
    case 'member_gym_plans':
      return {
        ok: true,
        ...GYM,
        plans: [{ id: '00000000-0000-4000-8000-0000000e6a06', version: 1, name: 'Push Pull Legs', note: '', byName: 'Ravi', routines: ROUTINES }],
      };
    case 'member_check_in':
      return { ok: true, alreadyIn: false, gymName: GYM.gymName, memberName: NAME, day: indiaDay(now), checkedInAt: at941(now), planOk: true };
    // This gym sells nothing in the app, has no offer on and sends no reminders. Without an answer the Gym tab shows
    // the red line "Couldn't reach your gym" on the pictures, and the page moves while the flow taps (run 52924598044).
    case 'member_products':
    case 'member_orders':
      return [];
    case 'member_offers':
      return { ok: true, gymName: GYM.gymName, offer: null, me: null, canJoin: 'NONE' };
    case 'member_auto_reminders':
      return { ok: true, settings: null, birthday: null, joinedOn: null, lastVisitOn: null, feeDueOn: null };
    default:
      return undefined;
  }
}

export function handle(req, res, now = Date.now()) {
  const path = (req.url ?? '').split('?')[0];
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', connection: 'close' });
    res.end(JSON.stringify(body));
  };
  const m = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(path);
  if (!m) return send(path === '/' ? 200 : 404, path === '/' ? { ok: true } : { message: 'not found' });
  const body = answer(m[1], now);
  // The name of the call only, never its body.
  console.log(`${new Date(now).toISOString()} ${m[1]} ${body === undefined ? 'not known here' : 'answered'}`);
  if (body === undefined) return send(404, { code: 'PGRST202', message: `Could not find the function public.${m[1]}` });
  return send(200, body);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || PORT;
  http
    .createServer((req, res) => {
      req.on('data', () => {});
      req.on('end', () => handle(req, res));
    })
    .listen(port, '127.0.0.1', () => console.log(`store gym on http://127.0.0.1:${port}, code ${CODE}`));
}
