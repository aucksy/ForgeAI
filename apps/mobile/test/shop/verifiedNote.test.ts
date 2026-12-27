/**
 * R-1099 F445 (design W7, task 7.4): the Workout tab's "Your {gym} membership is verified." card: its place in the one
 * notice slot (never waits a day), its words, its two links, once per app run per gym, never in the demo, and closing
 * it never holds the other cards back a day.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ demo: false, membership: async (): Promise<unknown> => ({ ok: false }) }));
vi.mock('@/shop/gymApi', () => ({ apiMembership: () => h.membership() }));
vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({ demo: h.demo }) } }));
// The gym store saves to the phone: an in-memory stand-in.
vi.mock('@react-native-async-storage/async-storage', () => {
  const mem = new Map<string, string>();
  return {
    default: {
      getItem: async (k: string) => mem.get(k) ?? null,
      setItem: async (k: string, v: string) => void mem.set(k, v),
      removeItem: async (k: string) => void mem.delete(k),
    },
  };
});

import { pickNotice } from '@/lib/workoutNotices';
import { usesBannedWord } from '@/lib/words';
import { useGymSectionRequest } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import {
  VERIFIED_NOTE,
  closeVerifiedNote,
  readVerifiedUnsure,
  resetVerifiedNoteForTests,
  seeVerifiedMembership,
  showVerifiedNote,
  useVerifiedNote,
  verifiedLine,
} from '@/shop/verifiedNote';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');

beforeEach(() => {
  h.demo = false;
  resetVerifiedNoteForTests();
  useGymShop.setState({ link: null });
});

describe('its place in the notice slot', () => {
  const today = '2026-12-18';
  it('comes before the straight-in note and What\'s new, after a tapped link', () => {
    expect(pickNotice({ verified: true, setupGuess: true, whatsNew: true }, null, today)).toBe('verified');
    expect(pickNotice({ link: true, verified: true }, null, today)).toBe('link');
  });
  it('never waits a day after another card was closed today', () => {
    expect(pickNotice({ verified: true, safekeep: true }, today, today)).toBe('verified');
  });
});

describe('the words', () => {
  it('are exactly the agreed ones, with the gym\'s name', () => {
    expect(VERIFIED_NOTE.line('Iron Paradise')).toBe('Your Iron Paradise membership is verified.');
    expect(VERIFIED_NOTE.see).toBe('See your membership');
    expect(VERIFIED_NOTE.close).toBe('Got it');
    for (const w of [VERIFIED_NOTE.line('Iron Paradise'), VERIFIED_NOTE.see, VERIFIED_NOTE.close]) expect(usesBannedWord(w)).toBe(false);
  });
  it('the card draws the line with the gym name and the two links with their testIDs', () => {
    const card = read('shop/VerifiedNoteCard.tsx');
    expect(card).toContain('{verifiedLine(gymName, unsure)}');
    expect(card).toContain('testID="workout-verified-note"');
    expect(card).toContain('testID="workout-verified-see"');
    expect(card).toContain('testID="workout-verified-close"');
    expect(card).toContain('useReportWant(gymName !== null, onWant);');
  });
});

describe('the store', () => {
  it('shows the gym\'s name; "See your membership" clears it and opens the Gym tab\'s "My gym"', () => {
    expect(showVerifiedNote('Iron Paradise')).toBe(true);
    expect(useVerifiedNote.getState().gymName).toBe('Iron Paradise');
    const n = useGymSectionRequest.getState().n;
    const went: string[] = [];
    seeVerifiedMembership((p) => went.push(p));
    expect(useVerifiedNote.getState().gymName).toBeNull();
    expect(went).toEqual(['/shop']);
    expect(useGymSectionRequest.getState()).toMatchObject({ want: 'gym', n: n + 1 });
  });
  it('"Got it" clears it and calls onDone', () => {
    showVerifiedNote('Iron Paradise');
    const done = vi.fn();
    closeVerifiedNote(done);
    expect(useVerifiedNote.getState().gymName).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('twice for the same gym in one run shows once (a note tap and the next-open read)', () => {
    expect(showVerifiedNote('Iron Paradise')).toBe(true);
    closeVerifiedNote();
    expect(showVerifiedNote('Iron Paradise')).toBe(false);
    expect(showVerifiedNote(' iron paradise ')).toBe(false);
    expect(useVerifiedNote.getState().gymName).toBeNull();
  });
  it('never in the demo', () => {
    h.demo = true;
    expect(showVerifiedNote('Iron Paradise')).toBe(false);
    expect(useVerifiedNote.getState().gymName).toBeNull();
  });
  it('an empty name falls back to the linked gym, then to "gym"', () => {
    useGymShop.setState({ link: { memberKey: 'mk', memberId: 'm1', gymName: 'Crispy Curves', joinCode: 'ABC123', gymId: 'g', name: 'Asha' } });
    showVerifiedNote('');
    expect(useVerifiedNote.getState().gymName).toBe('Crispy Curves');
    resetVerifiedNoteForTests();
    useGymShop.setState({ link: null });
    showVerifiedNote('  ');
    expect(VERIFIED_NOTE.line(useVerifiedNote.getState().gymName as string)).toBe('Your gym membership is verified.');
  });
});

describe('the Workout tab', () => {
  const tab = read('app/(tabs)/workout.tsx');
  it('draws the card in the slot right after the link notice', () => {
    expect(tab).toContain("<VerifiedNoteCard hidden={notice !== 'verified'} onWant={want('verified')} onDone={verifiedClosed} />");
    expect(tab.indexOf('<VerifiedNoteCard')).toBeLessThan(tab.indexOf('<BackupStoppedCard'));
  });
  it('closing it does not hold the other cards back a day (no restNoticesToday)', () => {
    const at = tab.indexOf('const verifiedClosed = ');
    expect(at).toBeGreaterThan(0);
    const line = tab.slice(at, tab.indexOf(';', at));
    expect(line).not.toContain('restNoticesToday');
    expect(line).not.toContain('noticeClosed');
  });
});

describe('J4: two members with one phone number', () => {
  const link = { gymId: 'g', gymName: 'Iron Den', memberId: 'm1', memberKey: 'k', joinCode: 'AAA111', name: 'Priya' };
  beforeEach(() => {
    useGymShop.setState({ link: link as never });
    useVerifiedNote.setState({ gymName: 'Iron Den', unsure: null });
  });
  const line = (): string => verifiedLine('Iron Den', useVerifiedNote.getState().unsure);
  it('the card says what the Gym tab says, and who can help', async () => {
    h.membership = async () => ({ ok: true, data: { ok: false, problem: 'SHARED_NUMBER', gymName: 'Iron Den' } });
    await readVerifiedUnsure();
    expect(line()).toBe(VERIFIED_NOTE.shared('Iron Den'));
  });
  it('another name on the gym list', async () => {
    h.membership = async () => ({ ok: true, data: { ok: false, problem: 'NAME_MISMATCH', gymName: 'Iron Den' } });
    await readVerifiedUnsure();
    expect(line()).toBe(VERIFIED_NOTE.otherName('Iron Den'));
  });
  it('negative: a clear yes, any other answer, no answer or an error keep "verified"', async () => {
    h.membership = async () => ({ ok: true, data: { ok: true } });
    await readVerifiedUnsure();
    h.membership = async () => ({ ok: true, data: { ok: false, problem: 'NO_PHONE', gymName: 'Iron Den' } });
    await readVerifiedUnsure();
    h.membership = async () => ({ ok: false, error: { kind: 'offline' } });
    await readVerifiedUnsure();
    h.membership = async () => {
      throw new Error('down');
    };
    await readVerifiedUnsure();
    expect(line()).toBe('Your Iron Den membership is verified.');
  });
});
