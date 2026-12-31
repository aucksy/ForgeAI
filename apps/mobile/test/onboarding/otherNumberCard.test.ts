/**
 * F590 (R-1138, openspec/changes/other-whatsapp-number): the message came from another WhatsApp number. The owner on
 * 27 Dec 2026: "the verification is stuck on the screen". Here: when the page shows, and that each of the four places gives it
 * what it needs. The drawn pages are in drawnJoinMore.test.ts and shop/drawnFindGym.test.ts.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) } }));

import { WA_CHECK_WORDS } from '@/onboarding/waCheckPhase';
import { backSince, checkView, sentAgain, type CheckTrack } from '@/onboarding/waCheckTrack';
import { OTHER_NUMBER_LINE } from '@/shop/findGym';

const SRC = resolve(__dirname, '../../src');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
const T = 5_000_000;
/** She opened WhatsApp at T, came back at T + 10 s, and the line of the other number showed at T + 12 s. */
const track = (more: Partial<CheckTrack> = {}): CheckTrack => ({ id: 'c1', away: { away: false, backAt: T + 10_000 }, gone: true, lineAt: T + 12_000, ...more });
const view = (t: CheckTrack, now: number, openedAt: number | null) => checkView(t, now, true, openedAt, true).phase;

describe('when the page of the other number shows', () => {
  it('as soon as the server says it, also before the time of the line is kept', () => {
    expect(view(track({ lineAt: null }), T + 12_000, T)).toBe('send');
    expect(view(track(), T + 60_000, T)).toBe('send');
  });

  it('she opens WhatsApp again: "Opening WhatsApp…", then "Verifying your number…" for 20 seconds after she is back', () => {
    const again = T + 30_000;
    expect(sentAgain(track(), again)).toBe(true);
    expect(view(track(), again + 500, again)).toBe('opening');
    expect(view(track({ away: { away: true, backAt: T + 10_000 } }), again + 60_000, again)).toBe('opening');
    const back = track({ away: { away: false, backAt: again + 9_000 } });
    expect(view(back, again + 9_000, again)).toBe('checking');
    expect(view(back, again + 28_999, again)).toBe('checking');
  });

  it('20 seconds after that and still the other number: the page is back, never "We have not got your message yet"', () => {
    const again = T + 30_000;
    expect(view(track({ away: { away: false, backAt: again + 9_000 } }), again + 29_000, again)).toBe('send');
  });

  it('WhatsApp did not open the second time: the page is back after 4 seconds', () => {
    const again = T + 30_000;
    expect(view(track(), again + 3_999, again)).toBe('opening');
    expect(view(track(), again + 4_000, again)).toBe('send');
    expect(backSince(track(), again)).toBeNull();
    expect(backSince(track(), T)).toBe(T + 10_000);
  });

  it('still works: every other problem shows its line at once, also after WhatsApp was opened again', () => {
    expect(checkView(track(), T + 30_500, true, T + 30_000).phase).toBe('send');
  });
});

describe('the words', () => {
  it('names the typed number and never the other one', () => {
    expect(OTHER_NUMBER_LINE).toBe(`${WA_CHECK_WORDS.otherTitle}.`);
    expect(WA_CHECK_WORDS.otherTyped('98765 00171')).toBe('The number in the app is 98765 00171. Send the message from the WhatsApp with this number.');
    expect(WA_CHECK_WORDS.otherTyped(null)).toBe('Send the message from the WhatsApp with the number that you typed.');
    for (const w of [WA_CHECK_WORDS.otherGym, WA_CHECK_WORDS.otherAccount]) expect(w).toContain(`“${WA_CHECK_WORDS.useAnother}”`);
  });

  it('a screen reader says the title one time, and the message can be copied', () => {
    const v = read('onboarding/components/WaCheckWaiting.tsx');
    const page = v.slice(v.indexOf(') : other ? ('), v.indexOf("phase === 'opening' ?"));
    expect(v).toContain('useAnnounce(other ? otherWords : null);');
    expect(page).toContain('testID="wa-check-other-number"');
    expect(page).toContain('testID="wa-check-use-another"');
    expect(page).toContain('label={WA_CHECK_WORDS.copyTo}');
    expect(page).toContain('label={WA_CHECK_WORDS.copyMessage}');
    // Only the value is copied, never its label.
    expect(v.slice(v.indexOf('function CopyLine'), v.indexOf('export function WaCheckWaiting'))).toMatch(/\{`\$\{label\}:`\}<\/Text>\s*<Text selectable/);
    expect(page).not.toContain('accessibilityLiveRegion');
  });
});

describe('each place that draws the waiting card', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith('.tsx') ? [join(dir, f)] : []));
  const users = files(SRC).filter((f) => readFileSync(f, 'utf8').includes('<WaCheckWaiting'));

  it('is one of the four, and gives the typed number and the way to another number', () => {
    expect(users).toHaveLength(4);
    for (const f of users) {
      const src = readFileSync(f, 'utf8');
      const card = src.slice(src.indexOf('<WaCheckWaiting'), src.indexOf('/>', src.indexOf('<WaCheckWaiting')));
      expect(card, f).toMatch(/typedNumber=\{mobile10\(/);
      expect(card, f).toContain('onUseAnother=');
      expect(src, f).toContain('ref={numberBox}');
    }
  });

  it('the sign-in and the backup name the account, the other two the gym', () => {
    expect(users.filter((f) => /\n\s+accountCheck\n/.test(readFileSync(f, 'utf8').replace(/\r/g, ''))).map((f) => f.split(/[\\/]/).pop()).sort()).toEqual(['PhoneBackup.tsx', 'WelcomePhone.tsx']);
  });

  it('the join: the number goes, "Try the other number" does not come, and the box takes the cursor one time', () => {
    const api = read('onboarding/gymFirstApi.ts');
    expect(api).toContain("useGymFirst.setState({ ...START, number: '', askNumber: true });");
    for (const p of ['onboarding/components/JoinQuiet.tsx', 'shop/VerifyMembership.tsx']) expect(read(p)).toMatch(/numberAsked\(\);\s*numberBox\.current\.focus\(\);/);
  });
});
