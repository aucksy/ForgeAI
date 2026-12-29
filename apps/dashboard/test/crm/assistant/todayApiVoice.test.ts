// F201: festivals and "Today for you" (festivals.ts, suggestions.ts), the worker client (api.ts) and the
// voice helpers (voice.ts).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { askAssistant, transcribe } from '../../../src/crm/assistant/api';
import { FESTIVAL_DATES, festivalsWithin, nextFestival } from '../../../src/crm/assistant/festivals';
import { todaySuggestions } from '../../../src/crm/assistant/suggestions';
import { clipType, isVoiceSupported, levelOf, problemOf } from '../../../src/crm/assistant/voice';
import { HINGLISH } from '../../../src/crm/lang/hinglish';
import { isValidDateISO, todayISO } from '../../../src/crm/logic/dates';
import { answerData } from './gym';

afterEach(() => vi.restoreAllMocks());

describe('festivals', () => {
  it('a dated list for 2026-2028: real dates, in order, Diwali every year, Eid 2028 marked tentative', () => {
    expect(FESTIVAL_DATES.every((f) => isValidDateISO(f.on))).toBe(true);
    expect(FESTIVAL_DATES.map((f) => f.on)).toEqual([...FESTIVAL_DATES.map((f) => f.on)].sort());
    expect(FESTIVAL_DATES.filter((f) => f.id === 'diwali').map((f) => f.on)).toEqual(['2026-11-08', '2027-10-29', '2028-10-17']);
    expect(FESTIVAL_DATES.filter((f) => f.tentative).map((f) => `${f.id} ${f.on}`)).toEqual(['eid 2027-03-10', 'bakrid 2027-05-17', 'eid 2028-02-27', 'bakrid 2028-05-06']);
    expect(FESTIVAL_DATES.find((f) => f.id === 'holi' && f.on.startsWith('2027'))?.template).toBe('holi');
  });

  // Owner, 15 Nov 2026: "I don't want you suggesting festivals on days which are incorrect." Every date below
  // was checked against Drik Panchang (New Delhi) and the DoPT holiday lists / truecalendar (festivals.ts says
  // which). Change one only with two sources, and change it here too.
  it('pins the checked dates, so a slip in the table fails here', () => {
    const on = (id: string) => FESTIVAL_DATES.filter((f) => f.id === id).map((f) => f.on);
    expect(on('lohri')).toEqual(['2026-01-13', '2027-01-14', '2028-01-14']);
    expect(on('sankranti')).toEqual(['2026-01-14', '2027-01-15', '2028-01-15']);
    expect(on('pongal')).toEqual(['2026-01-14', '2027-01-15', '2028-01-15']);
    expect(on('shivratri')).toEqual(['2026-02-15', '2027-03-06', '2028-02-23']);
    expect(on('holi')).toEqual(['2026-03-04', '2027-03-22', '2028-03-11']);
    expect(on('gudi-padwa')).toEqual(['2026-03-19', '2027-04-07', '2028-03-27']);
    expect(on('eid')).toEqual(['2026-03-21', '2027-03-10', '2028-02-27']);
    expect(on('baisakhi')).toEqual(['2026-04-14', '2027-04-14', '2028-04-13']);
    expect(on('bakrid')).toEqual(['2026-05-28', '2027-05-17', '2028-05-06']);
    expect(on('onam')).toEqual(['2026-08-26', '2027-09-12', '2028-09-01']);
    expect(on('rakhi')).toEqual(['2026-08-28', '2027-08-17', '2028-08-05']);
    expect(on('janmashtami')).toEqual(['2026-09-04', '2027-08-25', '2028-08-13']);
    expect(on('ganesh')).toEqual(['2026-09-14', '2027-09-04', '2028-08-23']);
    expect(on('navratri')).toEqual(['2026-10-11', '2027-09-30', '2028-09-19']);
    expect(on('dussehra')).toEqual(['2026-10-20', '2027-10-09', '2028-09-27']);
    expect(on('karva-chauth')).toEqual(['2026-10-29', '2027-10-18', '2028-10-07']);
    expect(on('chhath')).toEqual(['2026-11-15', '2027-11-04', '2028-10-23']);
    expect(FESTIVAL_DATES).toHaveLength(72);
  });

  it('never offers a festival that has passed; Eid is never stated as certain', () => {
    expect(festivalsWithin('2026-11-16').map((f) => f.id)).toEqual([]); // Chhath was yesterday
    expect(nextFestival('2026-11-15')).toMatchObject({ id: 'chhath', inDays: 0 });
    expect(nextFestival('2027-03-09')).toMatchObject({ id: 'eid', inDays: 1, tentative: true });
    const eve = todaySuggestions(answerData({ today: '2027-03-09', seeTotals: false })).find((x) => x.id === 'festival');
    expect(eve?.words).toEqual({ text: '{festival} is expected tomorrow (the moon decides the day)', vars: { festival: 'Eid ul-Fitr' } });
  });

  it('turns over at midnight India time, not UTC', () => {
    const before = todayISO(new Date('2026-11-07T18:29:59Z')); // 11:59:59 pm on 7 Nov in India
    const after = todayISO(new Date('2026-11-07T18:30:00Z')); // midnight, 8 Nov in India
    expect([before, after]).toEqual(['2026-11-07', '2026-11-08']);
    expect(nextFestival(before)).toMatchObject({ id: 'diwali', inDays: 1 });
    expect(nextFestival(after)).toMatchObject({ id: 'diwali', inDays: 0 });
    expect(nextFestival('2026-11-09')).toBeNull(); // Chhath (15 Nov) is 6 days away: outside the 5
    expect(festivalsWithin('2026-11-10').map((f) => f.id)).toEqual(['chhath']);
    expect(nextFestival('2029-01-01', 5)).toBeNull();
  });
});

describe('Today for you', () => {
  it('ranked, at most four, each with the sentence it puts in the box', () => {
    const s = todaySuggestions(answerData());
    expect(s.map((x) => [x.id, x.count])).toEqual([['birthdays', 1], ['ending', 1], ['dues', 1], ['away', 1]]);
    // R-894: one person owes, so it says "1 member" (it said "Fees due: 1 members" on Today, 4 Dec 2026).
    expect(s[2].words).toEqual({ text: 'Fees due: 1 member, {amount}', vars: { amount: '₹2,000' } });
    expect(s[1].request).toBe('Send a renewal reminder to members whose plan ends this week');
  });

  it('a festival close by comes early; money stays with the owner; empty cards are left out', () => {
    const s = todaySuggestions(answerData({ today: '2026-11-07', seeTotals: false }));
    expect(s.map((x) => x.id)).toEqual(['festival', 'away', 'winback']);
    expect(s[0]).toMatchObject({ words: { text: '{festival} is tomorrow', vars: { festival: 'Diwali' } }, request: 'Send a Diwali greeting to everyone' });
    const empty = answerData({ today: '2026-06-02' });
    const quiet = todaySuggestions({ ...empty, snapshot: { ...empty.snapshot, members: [], memberships: [], payments: [], visits: [] }, views: [], allViews: [] });
    expect(quiet).toEqual([]);
  });

  it('Monday brings the week summary', () => {
    const monday = todaySuggestions(answerData({ today: '2026-11-16', seeTotals: false }));
    expect(monday.map((x) => x.id)).toContain('week');
  });
});

// ------------------------------------------------------------------ the worker client

const ctx = { gym: 'Iron Temple', today: '2026-11-12', weekday: 'Thursday', plans: [], morePlans: false, batches: [], trainers: [], messageLang: 'en' as const };

describe('api', () => {
  it('sends the sentence masked, with the key, and puts the numbers back into the actions', async () => {
    const box: { headers?: Record<string, string>; body?: string } = {};
    const fetcher = vi.fn(async (_url: unknown, init: RequestInit) => {
      box.headers = init.headers as Record<string, string>;
      box.body = String(init.body);
      return new Response(JSON.stringify({ actions: [{ tool: 'add_enquiry', input: { name: 'Amit', phone: '[PHONE_1]', interest: '', follow_up: '', notes: '' } }], note: '', left: 99 }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await askAssistant('key-1234567890123456', { text: 'Enquiry Amit 98111 22233', spoken: false, lang: 'en', ctx }, fetcher);
    expect(box.headers?.['X-Forge-Key']).toBe('key-1234567890123456');
    expect(JSON.parse(box.body ?? '{}').text).toBe('Enquiry Amit [PHONE_1]');
    expect(box.body).not.toContain('98111');
    expect(r).toMatchObject({ ok: true, left: 99, actions: [{ tool: 'add_enquiry', input: { phone: '98111 22233' } }] });
  });

  it('a refusal shows the server\'s own words; a timeout says so; both are logged', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const limit = vi.fn(async () => new Response(JSON.stringify({ reason: 'limit', error: 'You have asked the AI a lot today. Try again tomorrow.' }), { status: 429 })) as unknown as typeof fetch;
    expect(await askAssistant('k', { text: 'hi', spoken: false, lang: 'en', ctx }, limit)).toMatchObject({
      ok: false, reason: 'limit', status: 429, words: { text: 'You have asked the AI a lot today. Try again tomorrow.' },
    });
    const hang = vi.fn((_u: unknown, init: RequestInit) => new Promise<Response>((_, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    })) as unknown as typeof fetch;
    expect(await askAssistant('k', { text: 'hi', spoken: false, lang: 'en', ctx }, hang, 20)).toMatchObject({ ok: false, reason: 'slow', words: { text: 'The AI took too long. Try again.' } });
    const broken = vi.fn(async () => new Response('<html>', { status: 502 })) as unknown as typeof fetch;
    expect(await askAssistant('k', { text: 'hi', spoken: false, lang: 'en', ctx }, broken)).toMatchObject({ ok: false, status: 502 });
    expect(warn).toHaveBeenCalled();
  });

  it('R-1418: a short fault of our server: a spoken clip says that typing works meanwhile, a typed question does not', async () => {
    const busy = vi.fn(async () => new Response(JSON.stringify({ reason: 'busy', error: 'The words of the server.' }), { status: 503 })) as unknown as typeof fetch;
    expect(await transcribe('k', new Blob(['x'], { type: 'audio/webm' }), 3, busy)).toMatchObject({
      ok: false, reason: 'busy', words: { text: 'Something went wrong on our side. Try again in a minute, or type your message.' },
    });
    expect(await askAssistant('k', { text: 'hi', spoken: false, lang: 'en', ctx }, busy)).toMatchObject({
      ok: false, reason: 'busy', words: { text: 'Something went wrong on our side. Please try again in a minute.' },
    });
  });

  it('R-1418: each reason why speaking stops has the words of the server, held here too, so that Hinglish knows them', async () => {
    const server = readFileSync(resolve(__dirname, '../../../../../deploy/panel/assist.js'), 'utf8');
    for (const [reason, starts] of [['limit', "You have used today's speaking time."], ['voice_all', 'Speaking is resting for today.'], ['voice_off', 'Speaking is off for your gym.']]) {
      const stop = vi.fn(async () => new Response(JSON.stringify({ reason, error: 'The words of the server.' }), { status: 429 })) as unknown as typeof fetch;
      const r = await transcribe('k', new Blob(['x'], { type: 'audio/webm' }), 3, stop);
      const said = r.ok ? '' : r.words.text;
      expect(said).toMatch(new RegExp(`^${starts}`));
      expect(server).toContain(said);
      expect(Object.keys(HINGLISH)).toContain(said);
    }
  });

  it('voice: the clip goes as a form; nothing heard is a calm line', async () => {
    const box: { form?: FormData } = {};
    const ok = vi.fn(async (_u: unknown, init: RequestInit) => {
      box.form = init.body as FormData;
      return new Response(JSON.stringify({ text: ' Pooja ne 2000 diye ', provider: 'sarvam' }), { status: 200 });
    }) as unknown as typeof fetch;
    const clip = new Blob([new Uint8Array(100)], { type: 'audio/webm' });
    expect(await transcribe('k', clip, 4.4, ok)).toEqual({ ok: true, text: 'Pooja ne 2000 diye' });
    expect(box.form?.get('seconds')).toBe('4');
    expect(box.form?.get('audio')).toBeInstanceOf(Blob);
    const silent = vi.fn(async () => new Response(JSON.stringify({ text: '' }), { status: 200 })) as unknown as typeof fetch;
    expect(await transcribe('k', clip, 2, silent)).toMatchObject({ ok: false, reason: 'empty' });
  });
});

describe('voice helpers', () => {
  it('hidden where the browser cannot record or the page may not use the microphone', () => {
    const nav = { mediaDevices: { getUserMedia: () => Promise.resolve() } } as unknown as Navigator;
    expect(isVoiceSupported({})).toBe(false);
    expect(isVoiceSupported({ navigator: nav })).toBe(false);
    expect(isVoiceSupported({ navigator: nav, MediaRecorder: class {} })).toBe(true);
    const blocked = { permissionsPolicy: { allowsFeature: (f: string) => f !== 'microphone' } } as unknown as Document;
    expect(isVoiceSupported({ navigator: nav, MediaRecorder: class {}, document: blocked })).toBe(false);
  });

  it('records Opus in WebM where it can', () => {
    expect(clipType({ isTypeSupported: (t) => t === 'audio/webm;codecs=opus' })).toBe('audio/webm;codecs=opus');
    expect(clipType({ isTypeSupported: (t) => t === 'audio/mp4' })).toBe('audio/mp4');
    expect(clipType({})).toBe('');
    expect(clipType(undefined)).toBeNull();
  });

  it('a level for the meter, and plain problems', () => {
    expect(levelOf(new Uint8Array(64).fill(128))).toBe(0);
    expect(levelOf(Uint8Array.from({ length: 64 }, (_, i) => (i % 2 ? 160 : 96)))).toBeGreaterThan(0.5);
    expect(problemOf({ name: 'NotAllowedError' })).toBe('denied');
    expect(problemOf({ name: 'NotFoundError' })).toBe('no_mic');
    expect(problemOf(new Error('x'))).toBe('failed');
  });
});
