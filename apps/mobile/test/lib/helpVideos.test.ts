/** R-1334: the two Hindi help videos, the pure rules (design D1 to D4 of openspec/changes/help-videos-in-hindi). */
import { describe, expect, it } from 'vitest';

import { firstPageRow, firstWorkoutStep, HELP_VIDEO_WORDS, HELP_VIDEOS_HEADING, HELP_VIDEOS_LINE, HELP_VIDEOS_SETTINGS_LINE, HELP_VIDEOS_URL, joinVideoOnMembership, joinVideoOnVerify, joinWordsOnMembership, readHelpVideos } from '@/lib/helpVideos';
import type { MembershipAnswer } from '@/shop/membership';

const JOIN = 'https://youtu.be/abcDEF12345';
const WORKOUT = 'https://www.youtube.com/watch?v=abcDEF12345';

describe('readHelpVideos', () => {
  it('keeps two good links, and two empty ones', () => {
    expect(readHelpVideos({ join: JOIN, workout: WORKOUT })).toEqual({ join: JOIN, workout: WORKOUT });
    expect(readHelpVideos({ join: '', workout: '' })).toEqual({ join: '', workout: '' });
  });
  it('a missing value, a wrong type, null, a list and a text are a broken answer', () => {
    for (const raw of [{ join: JOIN }, { workout: WORKOUT }, { join: JOIN, workout: 5 }, { join: null, workout: '' }, {}, null, undefined, [JOIN, WORKOUT], 'text', 7]) {
      expect(readHelpVideos(raw)).toBe(null);
    }
  });
  it('a link that is not https YouTube becomes empty, and the other link stays', () => {
    for (const bad of ['https://evil.example/x', 'http://youtu.be/abc', 'javascript:alert(1)']) {
      expect(readHelpVideos({ join: bad, workout: WORKOUT })).toEqual({ join: '', workout: WORKOUT });
      expect(readHelpVideos({ join: JOIN, workout: bad })).toEqual({ join: JOIN, workout: '' });
    }
  });
  it('the address is the one of MettleUp', () => {
    expect(HELP_VIDEOS_URL).toBe('https://app.mettleup.fit/api/videos');
  });
});

describe('joinVideoOnVerify', () => {
  it('yes for the number form, for "not on the list" and for "could not find"', () => {
    expect(joinVideoOnVerify('form', null)).toBe(true);
    expect(joinVideoOnVerify('form', 'asked')).toBe(true);
    expect(joinVideoOnVerify('notOnList', 'card')).toBe(true);
    expect(joinVideoOnVerify('notOnList', 'declined')).toBe(true);
  });
  it('no for a sent request, a join that is gone, and each waiting look', () => {
    for (const view of ['asked', 'sent', 'gone', null]) expect(joinVideoOnVerify('notOnList', view)).toBe(false);
    for (const shows of ['whatsapp', 'checking', 'opening', 'taken']) expect(joinVideoOnVerify(shows, null)).toBe(false);
  });
});

const PLAN = { planName: 'Monthly', startsOn: '2026-12-01', endsOn: '2026-12-31' };
const OK: Extract<MembershipAnswer, { ok: true }> = { ok: true, gymName: 'Iron Gym', memberName: 'Priya', day: '2026-12-25', current: null, next: null, lastEndedOn: null, visitsThisMonth: 0, pass: null, desk: null };
const NOT_LISTED: Extract<MembershipAnswer, { ok: false }> = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Iron Gym' };

describe('joinVideoOnMembership and joinWordsOnMembership', () => {
  const yes: [string, MembershipAnswer, 'join' | 'notOnList'][] = [
    ['No plan yet', OK, 'join'],
    ['not verified', { ok: false, problem: 'NO_PHONE', gymName: 'Iron Gym' }, 'join'],
    ['another name on the list', { ok: false, problem: 'NAME_MISMATCH', gymName: 'Iron Gym' }, 'join'],
    ['not on the list', NOT_LISTED, 'notOnList'],
    ['the desk could not find her', { ...NOT_LISTED, deskAskDeclined: true }, 'notOnList'],
    ['the desk could not find her, online joining open', { ...NOT_LISTED, deskAskDeclined: true, joinOpen: true }, 'notOnList'],
  ];
  it.each(yes)('yes: %s', (_name, answer, words) => {
    expect(joinVideoOnMembership(answer)).toBe(true);
    expect(joinWordsOnMembership(answer)).toBe(words);
  });
  const no: [string, MembershipAnswer][] = [
    ['a running plan', { ...OK, current: { ...PLAN, ptSessions: null, ptUsed: 0, trainer: null } }],
    ['a coming plan', { ...OK, next: PLAN }],
    ['an ended plan', { ...OK, lastEndedOn: '2026-11-30' }],
    ['a pass', { ...OK, pass: 'FITPASS' }],
    ['her form waits at the desk', { ...NOT_LISTED, joinWaiting: { planName: 'Monthly', startsOn: null } }],
    ['her ask waits at the desk', { ...NOT_LISTED, deskAsk: { at: 1 } }],
    ['the desk said no to her form', { ...NOT_LISTED, joinDeclined: { at: 1 } }],
    ['a shared number', { ok: false, problem: 'SHARED_NUMBER', gymName: 'Iron Gym' }],
    ['a gym that keeps no plans', { ok: false, problem: 'GYM_NOT_ONLINE', gymName: 'Iron Gym' }],
  ];
  it.each(no)('no: %s', (_name, answer) => {
    expect(joinVideoOnMembership(answer)).toBe(false);
  });
});

describe('firstWorkoutStep', () => {
  it('an open workout waits, whatever the count', () => {
    expect(firstWorkoutStep({ active: true, total: 0, pending: false })).toBe('wait');
    expect(firstWorkoutStep({ active: true, total: 3, pending: false })).toBe('wait');
  });
  it('a finished workout hides it, also while more workouts come', () => {
    expect(firstWorkoutStep({ active: false, total: 1, pending: false })).toBe('hide');
    expect(firstWorkoutStep({ active: false, total: 1, pending: true })).toBe('hide');
  });
  it('no workout: waits while the old ones come, else shows', () => {
    expect(firstWorkoutStep({ active: false, total: 0, pending: true })).toBe('wait');
    expect(firstWorkoutStep({ active: false, total: 0, pending: false })).toBe('show');
  });
});

describe('firstPageRow (the first page)', () => {
  const L = { join: JOIN, workout: '' };
  const rows: [string, Parameters<typeof firstPageRow>[0], string][] = [
    ['the kept copy is being read', { standIn: false, saved: 'reading', ask: 'none', link: '' }, 'place'],
    ['the same with the ask on its way', { standIn: false, saved: 'reading', ask: 'running', link: '' }, 'place'],
    ['a kept link', { standIn: false, saved: L, ask: 'none', link: '' }, 'show'],
    ['a kept "": no row and no place', { standIn: false, saved: { join: '', workout: '' }, ask: 'none', link: '' }, 'nothing'],
    ['a kept "" stays without a row when the answer has a link', { standIn: false, saved: { join: '', workout: '' }, ask: 'ended', link: JOIN }, 'nothing'],
    ['nothing kept, no ask', { standIn: false, saved: null, ask: 'none', link: '' }, 'nothing'],
    ['nothing kept, the ask runs', { standIn: false, saved: null, ask: 'running', link: '' }, 'place'],
    ['the ask brought a link', { standIn: false, saved: null, ask: 'ended', link: JOIN }, 'show'],
    ['the ask ended without a link: the place stays', { standIn: false, saved: null, ask: 'ended', link: '' }, 'place'],
    ['a test build, reading', { standIn: true, saved: 'reading', ask: 'none', link: '' }, 'nothing'],
    ['a test build, nothing kept', { standIn: true, saved: null, ask: 'none', link: '' }, 'nothing'],
    ['a test build with made-up links', { standIn: true, saved: L, ask: 'none', link: '' }, 'show'],
  ];
  it.each(rows)('%s', (_name, page, want) => {
    expect(firstPageRow(page)).toBe(want);
  });
});

describe('the words', () => {
  it('are exactly those of the plan', () => {
    expect(HELP_VIDEO_WORDS).toEqual({
      join: { title: 'जिम कैसे जॉइन करें', sub: 'How to join your gym. Hindi video, opens YouTube' },
      notOnList: { title: 'नंबर लिस्ट में नहीं है? वीडियो देखें', sub: 'What to do when your number is not on the list. Hindi video, opens YouTube' },
      workout: { title: 'वर्कआउट कैसे शुरू करें', sub: 'How to start a workout and make a routine. Hindi video, opens YouTube' },
    });
    expect(HELP_VIDEOS_HEADING).toBe('हिंदी में वीडियो');
    expect(HELP_VIDEOS_LINE).toBe('Videos in Hindi');
    expect(HELP_VIDEOS_SETTINGS_LINE).toBe('हिंदी वीडियो · Videos in Hindi');
  });
  it('promise nothing about the desk and use no banned word', () => {
    for (const [name, w] of Object.entries(HELP_VIDEO_WORDS)) {
      const all = `${w.title} ${w.sub}`;
      expect(all).not.toMatch(/\b(desk|volume|PR|session|Last|Today)\b/i);
      if (name !== 'notOnList') expect(all).not.toMatch(/\blist\b/i);
    }
  });
});
