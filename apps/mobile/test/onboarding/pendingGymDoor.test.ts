/**
 * onboarding-signup-fixes tasks 1.8 and 1.9 (design D10, F437, review A2):
 *  - 1.8: with a remembered gym the Gym tab door shows only that gym's card and "Join a different gym"; the join card,
 *    the notice, the perks and Recommend show with no remembered gym or after that link. "Gym added you" stays above
 *    the remembered card whenever it has an answer (the one exception).
 *  - 1.9: the remembered gym keeps the name typed on the join screen (trimmed, at most 40 characters each; never the
 *    number), and the door's join screen opens with the account's name, else that kept name.
 * The phone test lane has no React Native render (Build note 1): pure rules plus reads of the screen source; each
 * screen is proven on a phone by its UAT flow (task 5.1).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
vi.mock('@/db', () => ({
  getMeta: vi.fn(async (k: string) => meta.get(k) ?? null),
  setMeta: vi.fn(async (k: string, v: string) => {
    meta.set(k, v);
  }),
}));
vi.mock('@/cloud/accountMeta', () => ({
  getStoredAccount: vi.fn(async () => ({ userId: 'u1' })),
}));

import { laterPlan } from '@/onboarding/joinVerified';
import {
  cleanPendingName,
  doorParts,
  doorStartName,
  parsePendingGym,
  PENDING_GYM_KEY,
  PENDING_NAME_MAX,
  pendingGymWords,
  readPendingGym,
  savePendingGym,
} from '@/onboarding/pendingGym';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

beforeEach(() => meta.clear());

describe('1.8 the Gym tab door with a remembered gym (doorParts, per user state)', () => {
  const rest = { notice: true, joinCard: true, perks: true, recommend: true };
  const none = { notice: false, joinCard: false, perks: false, recommend: false };

  it('no gym remembered: the door as today (notice, join card, perks, Recommend); no remembered card, no link', () => {
    expect(doorParts({ remembered: false, otherOpen: false, addedYou: false })).toEqual({ addedYou: false, pending: false, otherLink: false, ...rest });
  });

  it('remembered (owner case F437): only "Join <gym>" and "Join a different gym"; NOT the join card, perks or Recommend', () => {
    expect(doorParts({ remembered: true, otherOpen: false, addedYou: false })).toEqual({ addedYou: false, pending: true, otherLink: true, ...none });
  });

  it('remembered + "Join a different gym" tapped: the join card, perks and Recommend show below; the link goes', () => {
    expect(doorParts({ remembered: true, otherOpen: true, addedYou: false })).toEqual({ addedYou: false, pending: true, otherLink: false, ...rest });
  });

  it('remembered + a gym added you: "Gym added you" shows too (the one exception), the rest stays hidden', () => {
    expect(doorParts({ remembered: true, otherOpen: false, addedYou: true })).toEqual({ addedYou: true, pending: true, otherLink: true, ...none });
  });

  it('still works: no gym remembered and a gym added you: its card and the whole door', () => {
    expect(doorParts({ remembered: false, otherOpen: false, addedYou: true })).toEqual({ addedYou: true, pending: false, otherLink: false, ...rest });
  });

  it('the link words are final (design "Words": pendingGym.ts otherGym)', () => {
    expect(pendingGymWords('Crispy Curves').otherGym).toBe('Join a different gym');
  });

  it('JoinGymDoor draws by doorParts: "Gym added you" above the remembered card, the link (testID gym-door-other-gym) under it', () => {
    const s = read('shop/ShopScreen.tsx');
    const door = s.slice(s.indexOf('function JoinGymDoor'), s.indexOf('function PendingGymCard'));
    expect(door).toContain('const [otherOpen, setOtherOpen] = useState(false);');
    expect(door).toContain('const parts = doorParts({ remembered: remembered != null, otherOpen, addedYou });');
    expect(door).toContain('{parts.addedYou ? <GymAddedYouCard /> : null}');
    expect(door).toContain('{parts.pending && remembered ? <PendingGymCard gym={remembered} /> : null}');
    expect(door).toMatch(/\{parts\.otherLink && remembered \? \(\s*<TextLink label=\{pendingGymWords\(remembered\.gymName\)\.otherGym\} onPress=\{openOther\} testID="gym-door-other-gym" \/>/);
    expect(door).toContain('const openOther = useCallback(() => setOtherOpen(true), []);');
    expect(door).toContain('{parts.joinCard ? <JoinGymCard scan onCodeBox={openOther} help={!parts.pending} /> : null}');
    expect(door).toContain('{parts.perks ? (');
    expect(door).toContain('{parts.recommend ? (');
    expect(door).toContain('{parts.notice && notice ? <DemoNote text={notice} /> : null}');
    // Order: Gym added you, the remembered card, the link, then the join card.
    const at = (t: string) => door.indexOf(t);
    expect(at('<GymAddedYouCard />')).toBeLessThan(at('<PendingGymCard gym='));
    expect(at('<PendingGymCard gym=')).toBeLessThan(at('testID="gym-door-other-gym"'));
    expect(at('testID="gym-door-other-gym"')).toBeLessThan(at('<JoinGymCard scan '));
    // Negative: no part of the door draws outside doorParts (today both cards drew together).
    expect(door).not.toMatch(/^\s*<JoinGymCard scan [^>]*\/>\s*$/m);
    expect(door).not.toMatch(/^\s*<GymAddedYouCard \/>\s*$/m);
  });
});

describe('1.9 the remembered gym keeps the typed name (never the number)', () => {
  it('saves and reads back a name with the gym (trimmed), under the account it was saved under', async () => {
    await savePendingGym({ joinCode: 'cc12ab', gymName: 'Crispy Curves', first: '  Sita ', last: ' Sharma  ' });
    const raw = meta.get(PENDING_GYM_KEY) ?? '';
    const saved = JSON.parse(raw) as Record<string, unknown>;
    expect(Object.keys(saved).sort()).toEqual(['accountId', 'first', 'gymName', 'joinCode', 'last', 'savedAt']);
    expect(saved).toMatchObject({ joinCode: 'CC12AB', gymName: 'Crispy Curves', accountId: 'u1', first: 'Sita', last: 'Sharma' });
    // The name is never lost after Verify later: the next read (the next day) still has "Sita Sharma".
    const back = await readPendingGym(false);
    expect(back).toMatchObject({ joinCode: 'CC12AB', first: 'Sita', last: 'Sharma' });
  });

  it('negative: the number is never saved, whatever is passed along', async () => {
    await savePendingGym({ joinCode: 'CC12AB', gymName: 'Crispy Curves', first: 'Sita', last: 'Sharma', number: '9876543210' } as never);
    const raw = meta.get(PENDING_GYM_KEY) ?? '';
    // savedAt is a 13-digit time, so look for the number itself and for any key that could hold it.
    expect(raw).not.toContain('9876543210');
    expect(Object.keys(JSON.parse(raw) as Record<string, unknown>)).not.toContain('number');
    expect(raw).not.toContain('number');
  });

  it('an old saved value without a name still reads (as before, no name keys)', () => {
    const raw = JSON.stringify({ joinCode: 'CC12AB', gymName: 'Crispy Curves', accountId: 'u1', savedAt: 5 });
    expect(parsePendingGym(raw)).toEqual({ joinCode: 'CC12AB', gymName: 'Crispy Curves', accountId: 'u1', savedAt: 5 });
    expect(Object.keys(parsePendingGym(raw) ?? {})).not.toContain('first');
  });

  it('names are trimmed and cut at 40 characters; odd values are dropped, never a broken card', () => {
    const long = 'A'.repeat(60);
    const p = parsePendingGym(JSON.stringify({ joinCode: 'CC12AB', gymName: 'Crispy Curves', accountId: 'u1', savedAt: 5, first: `  ${long}`, last: 42 }));
    expect(PENDING_NAME_MAX).toBe(40);
    expect(p?.first).toBe('A'.repeat(40));
    expect(p?.last).toBeUndefined();
    expect(p?.joinCode).toBe('CC12AB');
    expect(cleanPendingName('   ')).toBeUndefined();
    expect(cleanPendingName(null)).toBeUndefined();
    expect(cleanPendingName(' Sita ')).toBe('Sita');
  });

  it('laterPlan carries the join screen first/last (trimmed) into pending; without them, as before', () => {
    expect(laterPlan({ held: null, code: 'crispy', gymName: 'Crispy Curves', first: ' Sita ', last: 'Sharma ' }).pending).toEqual({
      code: 'CRISPY',
      gymName: 'Crispy Curves',
      first: 'Sita',
      last: 'Sharma',
    });
    const plain = laterPlan({ held: null, code: 'CRISPY', gymName: 'Crispy Curves' }).pending;
    expect(plain).toEqual({ code: 'CRISPY', gymName: 'Crispy Curves' });
    expect(Object.keys(plain)).toEqual(['code', 'gymName']);
  });

  it('every host saves the name with the gym: the welcome, the app join, and Back (via JoinQuiet onNames)', () => {
    const q = read('onboarding/components/JoinQuiet.tsx');
    expect(q).toContain('onLater?: (gymName: string, names?: { first: string; last: string }) => void;');
    expect(q).toContain('onNames?.({ first: first.trim(), last: last.trim() });');
    const w = read('onboarding/components/WelcomeScreen.tsx');
    expect(w).toContain('const plan = laterPlan({ held: h, code, gymName, first: kept?.first, last: kept?.last });');
    expect(w).toContain("() => backMovesOn('form', () => joinLater(quietGym.current, quietNames.current))");
    expect(w).toMatch(/onNames=\{\(n\) => \{\s*quietNames\.current = n;/);
    const i = read('shop/InviteScreen.tsx');
    expect(i).toContain('const plan = laterPlan({ held: h, code: code ?? \'\', gymName, first: kept?.first, last: kept?.last });');
    expect(i).toContain('onLater={(_gym, names) => laterWith(names ?? null)}');
    // A button's press event never reaches the name (VerifyMembership and Android Back call `later` with no name).
    expect(i).toContain('const later = (): void => laterWith(null);');
  });
});

describe('1.9 the door join screen opens with the name (doorStartName)', () => {
  const pending = { joinCode: 'CC12AB', first: 'Sita', last: 'Sharma' };
  const empty = { first: '', last: '' };

  it('a saved pending gym "Sita Sharma", no account name: both names show', () => {
    expect(doorStartName({ account: empty, pending, code: 'cc12ab', fromDoor: true })).toEqual({ first: 'Sita', last: 'Sharma' });
  });

  it('the account name wins when it has one', () => {
    expect(doorStartName({ account: { first: 'Asha', last: 'Rao' }, pending, code: 'CC12AB', fromDoor: true })).toEqual({ first: 'Asha', last: 'Rao' });
  });

  it('negative: not from the door, another gym code, or no kept name: the account start as today', () => {
    expect(doorStartName({ account: empty, pending, code: 'CC12AB', fromDoor: false })).toEqual(empty);
    expect(doorStartName({ account: empty, pending, code: 'ZZ99ZZ', fromDoor: true })).toEqual(empty);
    expect(doorStartName({ account: empty, pending: { joinCode: 'CC12AB' }, code: 'CC12AB', fromDoor: true })).toEqual(empty);
    expect(doorStartName({ account: empty, pending: null, code: 'CC12AB', fromDoor: true })).toEqual(empty);
  });

  it('InviteScreen with from=door gives JoinQuiet that start (the number box starts empty, as today)', () => {
    const i = read('shop/InviteScreen.tsx');
    expect(i).toContain("const fromDoor = (Array.isArray(params.from) ? params.from[0] : params.from) === 'door';");
    expect(i).toMatch(/readPendingGym\(useGymShop\.getState\(\)\.link != null\)/);
    expect(i).toContain('start={doorStartName({ account: quietStartName({ google: null, draft: name }), pending: pendingHere, code, fromDoor })}');
    // The kept name is name only: no number goes into JoinQuiet's start.
    expect(i).not.toMatch(/pendingHere\.(number|phone)/);
  });
});
