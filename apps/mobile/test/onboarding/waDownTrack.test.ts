/**
 * R-1403 (openspec/changes/desk-types-the-code): the record of a running check while WhatsApp is down (waCheckTrack.ts). The
 * drawn pages are in drawnJoinMore.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) } }));

import { cameBack, checkView, dropTrack, serverSaid, startSaid, subscribe, trackFor, type CheckTrack } from '@/onboarding/waCheckTrack';

const ID = 'chk-1403';
const T = 7_000_000;
const phase = (now = T, openedAt: number | null = null): string => checkView(trackFor(ID), now, false, openedAt).phase;

beforeEach(() => dropTrack(ID));

describe('what the server says about WhatsApp', () => {
  it('no word, now or before: the record stays the same object, and no page is drawn again', () => {
    const t = trackFor(ID);
    let heard = 0;
    const stop = subscribe(() => void (heard += 1));
    serverSaid(ID, { state: 'waiting' });
    serverSaid(ID, null);
    startSaid(ID, {});
    expect(trackFor(ID)).toBe(t);
    expect(heard).toBe(0);
    stop();
  });

  it('down, the same again, and well: one new record for each change', () => {
    serverSaid(ID, { state: 'waiting', down: 'number', desk: true });
    const t = trackFor(ID);
    expect(t).toMatchObject({ down: 'number', desk: true });
    expect(phase()).toBe('down');
    serverSaid(ID, { state: 'waiting', down: 'number', desk: true });
    expect(trackFor(ID)).toBe(t);
    serverSaid(ID, { state: 'waiting' });
    expect(trackFor(ID).down).toBeUndefined();
    expect(trackFor(ID).desk).toBeUndefined();
    expect(phase()).toBe('send');
  });

  it('the desk door closes while WhatsApp stays down', () => {
    serverSaid(ID, { state: 'waiting', down: 'number', desk: true });
    serverSaid(ID, { state: 'waiting', down: 'number' });
    expect(trackFor(ID)).toMatchObject({ down: 'number' });
    expect(trackFor(ID).desk).toBeUndefined();
  });

  it('no answer after "down": offline; the next answer ends it', () => {
    serverSaid(ID, { state: 'waiting', down: 'number' });
    serverSaid(ID, null);
    expect(phase()).toBe('offline');
    serverSaid(ID, { state: 'waiting', down: 'number' });
    expect(phase()).toBe('down');
  });

  it('an answer that ends the check, or brings the proof, says nothing about WhatsApp', () => {
    serverSaid(ID, { state: 'waiting', down: 'number' });
    for (const state of ['verified', 'expired', 'too_many'] as const) serverSaid(ID, { state });
    expect(phase()).toBe('down');
  });

  it('the words that came with the code never take the place of a later answer', () => {
    startSaid(ID, { down: 'number', desk: true });
    expect(phase()).toBe('down');
    serverSaid(ID, { state: 'waiting' });
    startSaid(ID, { down: 'number', desk: true });
    expect(phase()).toBe('send');
  });

  it('silent: every phase is the one of before', () => {
    serverSaid(ID, { state: 'waiting', down: 'silent', desk: true });
    expect(phase(T, T)).toBe('opening');
    expect(phase(T + 4_000, T)).toBe('send');
    const back: CheckTrack = { ...trackFor(ID), away: { away: false, backAt: T + 5_000 } };
    expect(checkView(back, T + 6_000, false, T).phase).toBe('checking');
    expect(checkView(back, T + 26_000, false, T).phase).toBe('slow');
  });

  it('down: the card shows at once, never the page behind it', () => {
    serverSaid(ID, { state: 'waiting', down: 'number' });
    expect(checkView(trackFor(ID), T, false, T)).toEqual({ phase: 'down', here: false });
  });

  it('well again: a locked phone is no return from WhatsApp; a return from the WhatsApp that the app opened is one', () => {
    serverSaid(ID, { state: 'waiting', down: 'number' });
    serverSaid(ID, { state: 'waiting' });
    const locked: CheckTrack = { ...trackFor(ID), away: { away: false, backAt: T } };
    expect(checkView(locked, T + 1_000, false, null).phase).toBe('send');
    expect(checkView(locked, T + 60_000, false, null).phase).toBe('send');
    // She taps "Open WhatsApp" after that, and comes back.
    expect(checkView(locked, T + 61_000, false, T + 60_000).phase).toBe('opening');
    const back: CheckTrack = { ...locked, away: { away: false, backAt: T + 70_000 } };
    expect(checkView(back, T + 71_000, false, T + 60_000).phase).toBe('checking');
    expect(checkView(back, T + 91_000, false, T + 60_000).phase).toBe('slow');
  });

  it('never down: every return counts, as before', () => {
    const t: CheckTrack = { ...trackFor(ID), away: { away: false, backAt: T } };
    expect(cameBack(t, null)).toBe(T);
    expect(cameBack(t, T + 5_000)).toBe(T);
    expect(cameBack(null, T)).toBeNull();
  });
});
