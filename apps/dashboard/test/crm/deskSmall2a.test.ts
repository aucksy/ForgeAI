/**
 * R-1207 (desk-small-2), line 3: "Bring them back" keeps what the desk typed. The details of a person who was on the
 * list before: what is saved, what this form leaves out, and how often the save is tried. Every name is invented.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { LATE_SAVE_WORDS } from '../../src/crm/logic/deskAsk';
import { detailsLeftOut, linkedDetails, saveDetails } from '../../src/crm/logic/memberJourney';
import type { MemberFields } from '../../src/crm/logic/members';
import { makeMember } from './fixtures';

const TODAY = '2026-07-26';

/** The form with every optional box empty, for another name, number and joining date than the saved ones. */
const typed = (over: Partial<MemberFields> = {}): MemberFields => ({
  fullName: 'Riya S Sharma',
  phone: '+919876500000',
  email: null,
  gender: null,
  dateOfBirth: null,
  address: null,
  emergencyName: null,
  emergencyPhone: null,
  joinedOn: TODAY,
  notes: null,
  batch: null,
  ...over,
});
const none = { gender: '' };

describe('linkedDetails', () => {
  const saved = makeMember({ email: 'riya@example.com', address: '4 Lake Road', notes: 'Old note', batch: 'Morning 6-8' });

  it('sends only what was typed and is not saved', () => {
    expect(linkedDetails(makeMember(), typed({ address: '12 MG Road' }), none)).toEqual({ address: '12 MG Road' });
    expect(linkedDetails(saved, typed(), none)).toEqual({});
    expect(linkedDetails(saved, typed({ address: '4 Lake Road', email: 'riya@example.com' }), none)).toEqual({});
  });

  it('never empties a saved detail', () => {
    expect(linkedDetails(saved, typed({ address: '12 MG Road' }), none)).not.toHaveProperty('email');
  });

  it('adds the notes under the old ones, once', () => {
    const patch = linkedDetails(saved, typed({ notes: 'Knee pain' }), none);
    expect(patch).toEqual({ notes: 'Old note\nKnee pain' });
    expect(linkedDetails({ ...saved, ...patch }, typed({ notes: 'Knee pain' }), none)).toEqual({});
    expect(linkedDetails(makeMember(), typed({ notes: 'Knee pain' }), none)).toEqual({ notes: 'Knee pain' });
    // Whole lines: a shorter note is not lost because the old one begins with the same words.
    expect(linkedDetails(makeMember({ notes: 'Knee pain since 2024' }), typed({ notes: 'Knee pain' }), none)).toEqual({ notes: 'Knee pain since 2024\nKnee pain' });
  });

  it('the same batch spelled another way is no change', () => {
    expect(linkedDetails(saved, typed({ batch: 'MORNING 6-8' }), none)).toEqual({});
    expect(linkedDetails(saved, typed({ batch: 'Evening' }), none)).toEqual({ batch: 'Evening' });
  });

  it('a gender that the request filled in never replaces the saved one; one the desk picked does', () => {
    const opened = { gender: 'male' };
    expect(linkedDetails(makeMember({ gender: 'female' }), typed({ gender: 'male' }), opened)).toEqual({});
    expect(linkedDetails(makeMember({ gender: null }), typed({ gender: 'male' }), opened)).toEqual({ gender: 'male' });
    expect(linkedDetails(makeMember({ gender: 'female' }), typed({ gender: 'male' }), none)).toEqual({ gender: 'male' });
  });
});

describe('detailsLeftOut', () => {
  const saved = makeMember({ joinedOn: '2026-01-01', passCompany: 'FITPASS', allBranches: true });
  const now = { joinedOn: TODAY, joinedOnAtOpen: TODAY, passCompany: null, allBranches: false };

  it('nothing changed, or changed to what is saved: nothing is left out', () => {
    expect(detailsLeftOut(saved, now)).toEqual([]);
    expect(detailsLeftOut(saved, { ...now, joinedOn: '2026-01-01' })).toEqual([]);
    expect(detailsLeftOut(saved, { ...now, passCompany: 'fitpass' })).toEqual([]);
    expect(detailsLeftOut(saved, { ...now, allBranches: true })).toEqual([]);
  });

  it('another joining date, a pass or the branches tick: left out', () => {
    expect(detailsLeftOut(saved, { ...now, joinedOn: '2026-02-01' })).toEqual(['joinedOn']);
    expect(detailsLeftOut(saved, { ...now, passCompany: 'cultpass' })).toEqual(['passCompany']);
    expect(detailsLeftOut(makeMember(), { ...now, allBranches: true })).toEqual(['allBranches']);
    expect(detailsLeftOut(makeMember(), { ...now, joinedOn: '2026-02-01', passCompany: 'cultpass', allBranches: true })).toEqual(['joinedOn', 'passCompany', 'allBranches']);
  });
});

describe('saveDetails', () => {
  afterEach(() => vi.restoreAllMocks());
  /** Fails with these words, one after the other, then works. */
  const failing = (...words: string[]) => {
    let calls = 0;
    const send = async () => {
      const w = words[calls];
      calls += 1;
      if (w !== undefined) throw new Error(w);
    };
    return { send, calls: () => calls };
  };

  it('tries once more after a failure', async () => {
    const f = failing('No internet.');
    expect(await saveDetails(f.send)).toBe(true);
    expect(f.calls()).toBe(2);
  });

  it('a third time only when the second try sent an earlier save', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const late = failing('No internet.', LATE_SAVE_WORDS);
    expect(await saveDetails(late.send)).toBe(true);
    expect(late.calls()).toBe(3);
    const off = failing('No internet.', 'No internet.');
    expect(await saveDetails(off.send)).toBe(false);
    expect(off.calls()).toBe(2);
  });
});

it('MemberFormSheet.tsx holds no NUL character, so a search finds it', () => {
  const text = readFileSync(fileURLToPath(new URL('../../src/crm/ui/forms/MemberFormSheet.tsx', import.meta.url)), 'utf8');
  expect(text.includes('\u0000')).toBe(false);
  expect(text).toContain("const NONE = '\\u0000none'");
  expect(text).toContain('restoreArchived');
});
