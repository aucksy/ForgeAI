// R-630 3e (owner direction 27 Nov 2026, HIM question 2): sharing with the gym is the member's choice at joining.
// One box, empty at first, turns on all three; "Choose one by one" opens three switches. Nothing is shared until the
// member says so.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BOARD_WORDS } from '@/shop/boardWords';
import {
  SHARING_NONE,
  SHARING_WORDS,
  applyJoinSharing,
  boxState,
  fromBox,
  type SharingPrefs,
} from '@/shop/joinSharing';
import { NOTICE_SWITCH_TITLE } from '@/shop/noticeAlertWords';
import { TRAINER_WORDS } from '@/shop/trainerShare';

function fakePrefs(): SharingPrefs & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    setShareWithTrainers: (v) => calls.push(`trainers=${v}`),
    setTrainerSharePending: (v) => calls.push(`trainersPending=${v}`),
    setShareMachineUse: (v) => calls.push(`machines=${v}`),
    setGymMessagesOn: (v) => calls.push(`messages=${v}`),
  };
}

describe('R-630 3e: the sharing box at joining', () => {
  it('starts empty: nothing is shared until the member ticks', () => {
    expect(SHARING_NONE).toEqual({ trainers: false, machines: false, messages: false });
    expect(boxState(SHARING_NONE)).toBe('off');
  });

  it('the box turns all three on, and off again', () => {
    expect(fromBox(true)).toEqual({ trainers: true, machines: true, messages: true });
    expect(fromBox(false)).toEqual(SHARING_NONE);
    expect(boxState(fromBox(true))).toBe('on');
  });

  it('a mix chosen one by one shows the box as part-ticked', () => {
    expect(boxState({ trainers: true, machines: false, messages: true })).toBe('some');
  });

  it('joining applies exactly what was chosen', () => {
    const p = fakePrefs();
    applyJoinSharing({ trainers: false, machines: true, messages: false }, p, { trainersLive: true });
    expect(p.calls).toEqual(['trainers=false', 'trainersPending=true', 'machines=true', 'messages=false']);
  });

  it('joining with nothing ticked switches every sharing off (old defaults were on)', () => {
    const p = fakePrefs();
    applyJoinSharing(SHARING_NONE, p, { trainersLive: true });
    expect(p.calls).toContain('trainers=false');
    expect(p.calls).toContain('machines=false');
    expect(p.calls).toContain('messages=false');
  });

  it('the trainer summary is not touched while the gym server has no trainer view', () => {
    const p = fakePrefs();
    applyJoinSharing(fromBox(true), p, { trainersLive: false });
    expect(p.calls.some((c) => c.startsWith('trainers'))).toBe(false);
    expect(p.calls).toEqual(['machines=true', 'messages=true']);
  });

  it('the three switches use the same names as Settings, so the member can find them later', () => {
    expect(SHARING_WORDS.switches.trainers).toBe(TRAINER_WORDS.shareSwitch);
    expect(SHARING_WORDS.switches.machines).toBe(BOARD_WORDS.machinesSwitch);
    expect(SHARING_WORDS.switches.messages).toBe(NOTICE_SWITCH_TITLE);
  });

  it('the words say what each one is for, that nobody sees a name on machine use, and where to change it', () => {
    expect(SHARING_WORDS.box).toMatch(/^Share with my gym/);
    expect(SHARING_WORDS.info.trainers).toMatch(/trainer/i);
    expect(SHARING_WORDS.info.machines).toMatch(/busy/);
    expect(SHARING_WORDS.info.machines).toMatch(/nobody sees your name/i);
    expect(SHARING_WORDS.info.messages).toMatch(/news/);
    expect(SHARING_WORDS.later).toMatch(/Settings/);
    expect(SHARING_WORDS.oneByOne).toBe('Choose one by one');
    for (const line of [SHARING_WORDS.box, ...Object.values(SHARING_WORDS.info), SHARING_WORDS.later]) {
      expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(30);
      expect(line, line).not.toMatch(/legitimate|consent|data principal/i);
    }
  });
});

describe('R-630 3e: the invite screen uses the box, not an automatic trainer share', () => {
  const src = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8');

  it('shows the box and applies the choice after joining', () => {
    expect(src).toContain('<JoinSharingBox');
    expect(src).toContain('applyJoinSharing(');
  });

  it('never turns the trainer summary on by itself any more', () => {
    expect(src).not.toMatch(/setShareWithTrainers\(true\)/);
    expect(src).not.toContain('TRAINER_WORDS.joinNote');
  });
});
