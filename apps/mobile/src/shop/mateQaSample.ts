/**
 * R-862 G5 (mate_no_bio, 3 Dec 2026): a made-up gym mate for the device UAT, QA builds only (qa-device.yml writes
 * 'mateSample' into extra.qaStandIns; store and GitHub release builds never carry it). No test gym has a second
 * member who shares, so the cloud phone could never open a real mate page. With the stand-in, opening
 * mettleup://shop/mate/<QA_MATE_ID> answers the read with QA_MATE_ANSWER instead of asking the server, and that
 * answer goes through the SAME parser as a live answer (mateProfileFrom). The answer deliberately carries every
 * private field a careless server or old phone could send (bio, photos, body weight, workout notes, phone
 * number), each with a marker word, so qa/uat-rel-r862-mate.yaml fails the moment any of them reaches the screen.
 * Nothing is saved; no other id is touched.
 */
import { mateProfileFrom, type MateProfile } from './mateProfile';

/** The one profile id the stand-in answers (a valid UUID nobody on the server has). */
export const QA_MATE_ID = '00000000-0000-4000-8000-00000000862a';

/** The marker words the device flow must never find on the mate page. */
export const QA_MATE_SECRETS = {
  bio: 'QASECRETBIO',
  photo: 'QASECRETPHOTO',
  bodyWeight: '83.7',
  notes: 'QASECRETNOTE',
  phone: '98765 08620',
} as const;

/** A server-shaped member_mate_profile answer, private fields included on purpose. */
export const QA_MATE_ANSWER = {
  ok: true,
  name: 'Asha QA Mate',
  bio: `${QA_MATE_SECRETS.bio} I train legs on Monday. Call me on +91 ${QA_MATE_SECRETS.phone}.`,
  photo_url: `https://example.invalid/${QA_MATE_SECRETS.photo}.jpg`,
  photos: [`https://example.invalid/${QA_MATE_SECRETS.photo}-2.jpg`],
  body_weight_kg: Number(QA_MATE_SECRETS.bodyWeight),
  phone: `+91 ${QA_MATE_SECRETS.phone}`,
  workouts: [
    {
      id: 'qa-mate-1',
      d: '2026-12-01',
      name: 'Push Day QA',
      min: 52,
      kg: 4200,
      notes: `${QA_MATE_SECRETS.notes} felt heavy`,
      body_weight_kg: Number(QA_MATE_SECRETS.bodyWeight),
      ex: [
        { n: 'Bench Press (Barbell)', k: null, w: 60, r: 8, notes: `${QA_MATE_SECRETS.notes} shoulder` },
        { n: 'Overhead Press (Barbell)', k: null, w: 40, r: 6 },
        { n: 'Triceps Pushdown', k: null, w: 25, r: 12 },
      ],
    },
    {
      id: 'qa-mate-2',
      d: '2026-11-28',
      name: 'Leg Day QA',
      min: 61,
      kg: 6100,
      notes: `${QA_MATE_SECRETS.notes} knee ok`,
      ex: [
        { n: 'Squat (Barbell)', k: null, w: 80, r: 5 },
        { n: 'Leg Press', k: null, w: 140, r: 10 },
      ],
    },
    {
      id: 'qa-mate-3',
      d: '2026-11-25',
      name: 'Pull Day QA',
      min: 47,
      kg: 3300,
      ex: [
        { n: 'Pull Up', k: null, w: 0, r: 9 },
        { n: 'Seated Cable Row', k: null, w: 55, r: 10 },
      ],
    },
  ],
} as const;

/** True when this build was made for the device UAT with the gym mate stand-in. PURE. */
export function hasMateStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('mateSample');
}

/** The stand-in's profile, read by the live parser. PURE. */
export function qaMateProfile(): MateProfile | null {
  return mateProfileFrom(QA_MATE_ANSWER);
}
