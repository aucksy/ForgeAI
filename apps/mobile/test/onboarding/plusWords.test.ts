/**
 * R-1081 F399 (change onboarding-signup-fixes, design D3; task 1.2): the join screen's heading and lead for a member
 * who has not verified (not the verified face, not welcome back). Android: "Verify your gym membership to unlock
 * MettleUp Plus" and "{gym} members get MettleUp Plus free while their gym plan is active." iPhone while payments are
 * off (L8): "Verify your gym membership" and a lead with no Plus, unlock or free claim. The screen's use of the words
 * is read from its source (the test lane has no React Native render).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { JOIN_VERIFIED_WORDS } from '@/onboarding/joinVerified';
import { plusWords } from '@/onboarding/plusWords';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');
const lead = (ios: boolean, gym: string): string => {
  const w = plusWords(ios, false);
  return `${w.verifyLeadPre(gym)}${w.verifyAccent}${w.verifyLeadPost}`;
};

describe('Android heading (owner case F399)', () => {
  it('heading and lead', () => {
    const w = plusWords(false, false);
    expect(w.verifyTitle).toBe('Verify your gym membership to unlock MettleUp Plus');
    expect(lead(false, 'Crispy Curves')).toBe('Crispy Curves members get MettleUp Plus free while their gym plan is active.');
    expect(w.verifyAccent).toBe('MettleUp Plus free');
  });

  it('iPhone once payments are live: the same words as Android', () => {
    const a = plusWords(false, false);
    const i = plusWords(true, true);
    expect(i.verifyTitle).toBe(a.verifyTitle);
    expect(`${i.verifyLeadPre('X')}${i.verifyAccent}${i.verifyLeadPost}`).toBe(lead(false, 'X'));
  });
});

describe('iPhone heading never says Plus (payments off, L8)', () => {
  it('heading and lead', () => {
    expect(plusWords(true, false).verifyTitle).toBe('Verify your gym membership');
    expect(lead(true, 'Crispy Curves')).toBe('Send one WhatsApp message to verify your number and link the app to Crispy Curves.');
  });

  it('no line says Plus, unlock or free', () => {
    const w = plusWords(true, false);
    for (const line of [w.verifyTitle, lead(true, 'Crispy Curves')]) expect(line).not.toMatch(/\b(Plus|unlock|free)\b/i);
    expect(w.verifyAccent).toBe('');
  });
});

describe('the join screen draws these words only in the not-verified, not-back face', () => {
  const src = read('onboarding/components/JoinQuiet.tsx');

  it('heading: back title, else "Join {gym}" when verified or when she needs no WhatsApp again, else verifyTitle', () => {
    expect(src).toContain('{head ? head.title : verified || joinFace ? W.title(gym.gymName) : plus.verifyTitle}');
    // One way only: the title never jumps back and forth while she types in the number box.
    expect(src).toContain('const [joinFace, setJoinFace] = useState(noWhatsApp);');
    expect(src).toContain('if (noWhatsApp && !joinFace) setJoinFace(true);');
  });

  it('the page of a verified number never asks for a WhatsApp message in its lead, and its link says "Join later"', () => {
    // iPhone: the whole lead is "Send one WhatsApp message ..." (no accent part), so it goes; Android keeps its line.
    expect(src).toContain(') : joinFace && !plus.verifyAccent ? null : (');
    expect(plusWords(true, false).verifyAccent).toBe('');
    expect(plusWords(false, false).verifyAccent).not.toBe('');
    expect(src).toContain('label={noWhatsApp ? JOIN_VERIFIED_WORDS.joinLater : JOIN_VERIFIED_WORDS.later}');
    expect(JOIN_VERIFIED_WORDS.joinLater).toBe('Join later');
  });

  it('lead: verifyLeadPre(gym) + accent + verifyLeadPost; the verified face keeps its verified line', () => {
    expect(src).toContain('{plus.verifyLeadPre(gym.gymName)}');
    expect(src).toMatch(/plus\.verifyAccent \? <Text[^>]*>\{plus\.verifyAccent\}<\/Text> : null\}\s*\{plus\.verifyLeadPost\}/);
    expect(src).toMatch(/\{W\.verifiedPre\}\s*<Text[^>]*>\{plus\.verified\}<\/Text>\s*\{W\.verifiedPost\}/);
  });
});
