/**
 * Find my gym, the faults of the check before the release: a search that failed after her WhatsApp arrived asked for a
 * second WhatsApp (K1), a closed app lost the running check (J2), and an ended check still offered "Open WhatsApp" (row 8).
 * The rules run for real; the page draws with React Native, so its own part is a source check.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));
vi.mock('@/shop/gymApi', () => ({ apiClaimPhone: vi.fn(), apiFindGyms: vi.fn() }));

import { CHECK_GRACE_MS } from '@/onboarding/gymFirst';
import { checkEnded } from '@/shop/checkEnded';
import { findProblemWords, QA_PROOF, stateWords } from '@/shop/findGym';
import { afterFailedSearch, askWhoIsSignedIn, forgetFound, keepLooseProof, looseProof, proofForSearch } from '@/shop/findGymApi';
import { dropFindCheck, FIND_CHECK_KEY, readFindCheck, saveFindCheck } from '@/shop/findGymCheck';

const ME = '9876500461';
const OTHER = '9876500462';
const START = { id: '0f8b2c4e-1a2b-4c3d-9e8f-0123456789ab', code: '482913', waNumber: '919000099999', waText: 'MettleUp code 482913.', expiresAt: Date.now() + 600_000 };
const CHECK = { start: START, mobile: ME, first: 'Priya', person: 'u1' };
const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
let person: string | null = 'u1';

beforeEach(() => {
  person = 'u1';
  askWhoIsSignedIn(() => person);
  forgetFound();
  mem.clear();
});

describe('K1: a search that failed keeps the good proof for her next tap', () => {
  it.each(['no-answer', 'OFFLINE', 'SLOW', 'OTHER', 'NAME_NEEDED'] as const)('%s: the same number needs no second WhatsApp', (why) => {
    afterFailedSearch('p1', ME, why);
    expect(proofForSearch(ME)).toBe('p1');
  });
  it('another number, no number and another account need a new WhatsApp', () => {
    afterFailedSearch('p1', ME, 'OFFLINE');
    expect(proofForSearch(OTHER)).toBeNull();
    expect(proofForSearch(null)).toBeNull();
    person = 'u2';
    expect(proofForSearch(ME)).toBeNull();
  });
  // TOO_MANY: the server counts 5 searches for one proof (0068), so the same proof is refused every time.
  it.each(['BAD_PROOF', 'TOO_MANY', 'taken'] as const)('%s: the proof goes, so the next tap opens WhatsApp', (why) => {
    keepLooseProof('p1', ME);
    afterFailedSearch('p1', ME, why);
    expect(proofForSearch(ME)).toBeNull();
  });
  it('15 minutes count from the WhatsApp message; a new try never makes them longer', async () => {
    vi.useFakeTimers();
    try {
      afterFailedSearch('p1', ME, 'OFFLINE');
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expect(proofForSearch(ME)).toBe('p1');
      afterFailedSearch('p1', ME, 'OFFLINE');
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(proofForSearch(ME)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it('the made-up proof of a test build never goes to the server', () => {
    keepLooseProof(QA_PROOF, ME);
    expect(looseProof()).not.toBeNull();
    expect(proofForSearch(ME)).toBeNull();
  });
});

describe('J2: the running check comes back after the phone closed the app', () => {
  it('the check, the number and the name come back; the proof is never on the phone', async () => {
    await saveFindCheck(CHECK);
    expect(await readFindCheck('u1')).toEqual(CHECK);
    expect(mem.get(FIND_CHECK_KEY)).not.toContain('proof');
  });
  it('nothing saved: the form', async () => {
    expect(await readFindCheck('u1')).toBeNull();
  });
  it('a message sent in time still counts for an hour after the code ended; then the record goes', async () => {
    await saveFindCheck({ ...CHECK, start: { ...START, expiresAt: Date.now() - CHECK_GRACE_MS + 60_000 } });
    expect(await readFindCheck('u1')).not.toBeNull();
    await saveFindCheck({ ...CHECK, start: { ...START, expiresAt: Date.now() - CHECK_GRACE_MS - 1 } });
    expect(await readFindCheck('u1')).toBeNull();
    await vi.waitFor(() => expect(mem.has(FIND_CHECK_KEY)).toBe(false));
  });
  it.each(['u2', null])('another account (%s) never sees her number, and the record goes', async (who) => {
    await saveFindCheck(CHECK);
    expect(await readFindCheck(who)).toBeNull();
    await vi.waitFor(() => expect(mem.has(FIND_CHECK_KEY)).toBe(false));
  });
  it.each(['{', 'null', '{"mobile":"9876500461"}', JSON.stringify({ ...CHECK, mobile: '12' }), JSON.stringify({ ...CHECK, start: { id: 'x' } })])('a damaged record is none: %s', async (raw) => {
    mem.set(FIND_CHECK_KEY, raw);
    expect(await readFindCheck('u1')).toBeNull();
  });
  it('a finished check, a sign-out, an erase and Leave gym remove it', async () => {
    await saveFindCheck(CHECK);
    await dropFindCheck();
    expect(mem.has(FIND_CHECK_KEY)).toBe(false);
    await saveFindCheck(CHECK);
    forgetFound();
    await vi.waitFor(() => expect(mem.has(FIND_CHECK_KEY)).toBe(false));
  });
});

describe('row 8: an ended check', () => {
  it('too old and too many wrong senders end it; so does an answer without its proof (the same words)', () => {
    expect(checkEnded(stateWords('expired'))).toBe(true);
    expect(checkEnded(stateWords('too_many'))).toBe(true);
  });
  it('must not: a wrong number and a message without its code go on, and other lines', () => {
    for (const w of [stateWords('wrong_number'), stateWords('waiting', 'no_code'), findProblemWords('OFFLINE'), null]) expect(checkEnded(w)).toBe(false);
  });
  it('the card then has "Start again" as its one big button, and no code and no "Open WhatsApp"', () => {
    const v = src('onboarding/components/WaCheckWaiting.tsx');
    expect(v).toContain('const ended = checkEnded(error);');
    expect(v).toContain('onPress={onStartAgain} testID="wa-check-ended-start-again"');
    const at = v.indexOf(') : ended ? (');
    const card = v.slice(at, v.indexOf(') : down ? (')); // R-1403: the next look of the page
    expect(at).toBeGreaterThan(0);
    expect(card).toContain('<InlineError message={error} />');
    expect(card).toContain('<PrimaryButton label={startAgainLabel} onPress={onStartAgain}');
    expect(card).not.toMatch(/start\.code|onOpen|GhostButton/);
  });
  it.each(['app/find-gym.tsx', 'onboarding/components/WelcomePhone.tsx', 'components/settings/PhoneBackup.tsx', 'onboarding/gymFirstApi.ts'])('%s says it with the words of stateWords', (p) => {
    expect(src(p)).toMatch(/stateWords\('expired'\)/);
    expect(src(p)).toMatch(/stateWords\(s\.state, s\.hint\)/);
  });
});

describe('the page (source check)', () => {
  const page = src('app/find-gym.tsx');
  const go = page.slice(page.indexOf('const goOnce = async'), page.indexOf('const go = ()'));
  const search = page.slice(page.indexOf('const search = useCallback('), page.indexOf('// R-1060 (D8)'));
  const order = (s: string, parts: string[]): void => {
    const at = parts.map((x) => s.indexOf(x));
    expect(at.every((x) => x >= 0), JSON.stringify(at)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  };
  it('K1: a kept proof searches at once, before the page says "Opening WhatsApp…"', () => {
    order(go, ['noteQaProof(mobile);', 'const kept = proofForSearch(mobile);', 'await search(kept, first, mobile);', 'setOpens(true);', 'await startCheck(mobile, ']);
  });
  it('K1: each way the search fails says what happens to the proof', () => {
    for (const why of ["'taken'", "'no-answer'", 'a.problem']) expect(search).toContain(`afterFailedSearch(proof, mobile, ${why});`);
  });
  it('J2: saved before WhatsApp opens, and gone before the proof is used', () => {
    order(go, ['await startCheck(mobile, ', 'await saveFindCheck(', 'openWa(r.start);']);
    order(page, ['live = false;\n          void dropFindCheck();', 'await search(s.proof, firstNameOf(name), mobile10(phone));']);
  });
  it('J2: Start again, an ended check and leaving the page remove it', () => {
    expect(page.slice(page.indexOf('const restart = ()'), page.indexOf('const askTheDesk'))).toContain('void dropFindCheck();');
    expect(page).toContain('if (checkEnded(words)) void dropFindCheck();');
    expect(page).toContain("navigation.addListener('beforeRemove', () => void dropFindCheck())");
  });
  it('row 4: the internet is back: only the offline line goes', () => {
    expect(page).toContain('NetInfo.addEventListener((st) => setError((now) => (clearsOfflineLine(now, st) ? null : now)))');
  });
});
