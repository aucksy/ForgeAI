/**
 * R-1061 (scenario H, the owner's 14 Dec decision; D33): welcome back with NO gym code (the usual reinstall) draws the
 * back-mode join screen, never the Gym tab door straight away. "Verify with WhatsApp" proves the number, then: the
 * number on another account -> numberTaken; one gym with her restored gym name -> join it; one other gym -> its join
 * screen verified (she confirms); several -> pick (Gym tab door note until G's pick screen takes a list); none -> the
 * Gym tab door with SPEC findNone's words. Shared code: the same on Android and iPhone (no Platform branch here).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BACK_FIND_WORDS, backFindRoute, sameGymName, welcomeBackOf } from '@/onboarding/welcomeBack';

const src = (rel: string): string => readFileSync(resolve(__dirname, '../../src', rel), 'utf8');

const CRISPY = { gymId: 'g1', gymName: 'Crispy Curves', joinCode: 'CRISPY' };
const IRON = { gymId: 'g2', gymName: 'Iron Den', joinCode: 'IRONDN' };

describe('welcomeBackOf reads builder S shape and the gym name', () => {
  it("S's { kind: 'back', back } with no gym code", () => {
    expect(welcomeBackOf({ kind: 'back', back: { firstName: 'Priya', workouts: 212, photoUrl: null, gymCode: null }, name: {} })).toEqual({
      firstName: 'Priya',
      workouts: 212,
      photoUrl: null,
      gymCode: null,
      gymName: null,
    });
  });

  it('the restored gym name, tidied', () => {
    expect(welcomeBackOf({ welcomeBack: { firstName: 'Priya', workouts: 1, photoUrl: null, gymCode: 'crispy', gymName: '  Crispy   Curves ' } })?.gymName).toBe('Crispy Curves');
  });

  it('not a back answer: null', () => {
    expect(welcomeBackOf({ kind: 'setup', back: { firstName: 'Priya' } })).toBeNull();
  });
});

describe('which way on after the proof (gym code null)', () => {
  it('match: one gym with her restored name joins at once', () => {
    expect(backFindRoute({ taken: false, gymName: 'crispy curves', gyms: [CRISPY] })).toEqual({ kind: 'auto', gym: CRISPY });
  });

  it('match among several: her own gym joins', () => {
    expect(backFindRoute({ taken: false, gymName: 'Crispy Curves', gyms: [IRON, CRISPY] })).toEqual({ kind: 'auto', gym: CRISPY });
  });

  it('no match: one other gym opens verified, she confirms (J3)', () => {
    expect(backFindRoute({ taken: false, gymName: 'Crispy Curves', gyms: [IRON] })).toEqual({ kind: 'verified', gym: IRON });
  });

  it('gym name unknown: one gym opens verified, never an auto join', () => {
    expect(backFindRoute({ taken: false, gymName: null, gyms: [CRISPY] })).toEqual({ kind: 'verified', gym: CRISPY });
  });

  it('several, none with her name: pick', () => {
    expect(backFindRoute({ taken: false, gymName: 'Crispy Curves', gyms: [IRON, { ...IRON, gymId: 'g3', gymName: 'Iron Den Two', joinCode: 'IRON2X' }] }).kind).toBe('pick');
  });

  it('two gyms with her name: pick (never a guess)', () => {
    expect(backFindRoute({ taken: false, gymName: 'Crispy Curves', gyms: [CRISPY, { ...CRISPY, gymId: 'g9', joinCode: 'CRISP2' }] }).kind).toBe('pick');
  });

  it('none found', () => {
    expect(backFindRoute({ taken: false, gymName: 'Crispy Curves', gyms: [] })).toEqual({ kind: 'none' });
  });

  it('taken wins over a found gym (the join waits)', () => {
    expect(backFindRoute({ taken: true, gymName: 'Crispy Curves', gyms: [CRISPY] })).toEqual({ kind: 'taken' });
  });

  it('blank names never match', () => {
    expect(sameGymName('', '')).toBe(false);
    expect(sameGymName('Crispy-Curves', 'crispy curves')).toBe(true);
  });

  it('the not-found words are SPEC findNone', () => {
    expect(BACK_FIND_WORDS.none('+91 98765 43210')).toBe(
      // R-1291 (fault 7): the note names the next step.
      'No gym on MettleUp has +91 98765 43210 on its member list. Your gym may have another number for you, or it may not use MettleUp yet. If there is a MettleUp QR code at its front desk, scan it to join.',
    );
  });
});

describe('wiring (both phones: no Platform gate on any of it)', () => {
  it('the welcome draws back mode with no code, and no longer jumps to the Gym tab door', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w).toContain('!started && back && !quietCode && !joined');
    expect(w).not.toContain("if (wb && !wb.gymCode && !gymCodeWaiting) void finishOnGymTab");
    expect(w).toContain('<NumberTaken');
    expect(w).toContain('onJoin: joinBackFound');
    const block = w.slice(w.indexOf('R-1061 welcome back, no gym code'), w.indexOf("firstView === 'wait'"));
    expect(block).not.toMatch(/Platform\.OS/);
  });

  it('JoinQuiet takes a null code and runs the number search, not a join', () => {
    const q = src('onboarding/components/JoinQuiet.tsx');
    expect(q).toContain('code: string | null');
    expect(q).toContain('await startBackFind(');
  });

  it('the proof asks numberTaken first, then the gym search; a join only after the proof', () => {
    const g = src('onboarding/gymFirstApi.ts');
    const fn = g.slice(g.indexOf('async function onBackProof'), g.indexOf('async function backGo'));
    expect(fn.indexOf('numberCheckNow(proof)')).toBeGreaterThan(-1);
    expect(fn.indexOf('numberCheckNow(proof)')).toBeLessThan(fn.indexOf('findGyms(proof'));
    expect(fn).not.toContain('joinGym(');
  });
});
