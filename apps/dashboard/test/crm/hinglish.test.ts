/**
 * English | Hinglish (owner, 1 Nov 2026). Replaces the English-only guard of 16 Oct 2026: the owner
 * now wants Hinglish as a choice. What still holds:
 *  - every Hinglish line belongs to an English line that is really on a screen (no stale entries),
 *  - no Devanagari letters in the Hinglish (Hindi words in English letters only),
 *  - every `{value}` survives the translation,
 *  - every t('...') on the translated screens has its Hinglish (a gap would show English mid-screen),
 *  - Hinglish words live only in the dictionary, never typed into a screen directly.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { fill, getLang, savedLang, t, translate } from '../../src/crm/lang/lang';
import { APP_SENDS_WORDS } from '../../src/crm/logic/appSends';
import { getStartedSteps } from '../../src/crm/logic/getStarted';
import { QUICK_ACTIONS } from '../../src/crm/logic/quickActions';
import { TILE_FILTERS, tileLabel } from '../../src/crm/logic/homeTiles';
import { STATE_LABEL } from '../../src/crm/logic/membership';
import { START_PROMISE } from '../../src/crm/logic/trial';
import { CHECK_RAN_OUT, NO_PIN_HINT, OTHER_WAYS, PIN_HINT, REMOVED_WORDS, SIGNED_OUT_WORDS } from '../../src/crm/auth/signin';
import { CHANGE_NUMBER_WORDS } from '../../src/crm/auth/changeNumber';
import { NEW_PIN_WORDS } from '../../src/crm/auth/newPin';
import { CALL_ME_WORDS, CALL_TIMES } from '../../src/crm/auth/callAsk';
import { TERMS_LINE } from '../../src/crm/auth/TermsGate';
import { CHECKIN_SPOT_WORDS } from '../../src/crm/logic/checkinSpot';
import { DESK_PHONE_WORDS } from '../../src/crm/logic/deskPhone';
import { FORGE_ACCESS_WORDS } from '../../src/crm/ui/ForgeAccessCard';
import { HELP_VIDEO_LINES } from '../../src/crm/logic/helpVideos';
import { PAGE_VIDEO_GROUPS } from '../../src/crm/logic/pageVideos';
import { ENQUIRY_PAY_WORDS, JOIN_MONEY_WORDS } from '../../src/crm/logic/joinPay';
import { PHONE_EMPTY } from '../../src/crm/ui/screens/GymPhoneStep';

const ROOT = fileURLToPath(new URL('../../src/crm', import.meta.url));
const DICT = join('lang', 'hinglish.ts');
const DEVANAGARI = /[ऀ-ॿ꣠-ꣿ]/;
// Words that only appear in Hinglish: outside the dictionary they mean a screen was typed in Hinglish.
const HINGLISH_WORD = /\b(karo|kijiye|karein|nahi|aapka|aapke|aapko|judiye|dabaiye|daaliye|kholiye|baaki|wapas|hazri|shubhkamnayein|dhanyavaad|raseed|namaste)\b/i;
// Import still READS Hinglish and Hindi column names in an owner's Excel file.
const SKIP_WORD_GUARD = new Set(['importMembers.ts', 'hinglish.ts']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

const rel = (f: string) => f.slice(ROOT.length + 1);
const sources = files(ROOT).filter((f) => rel(f) !== DICT);
const corpus = sources.map((f) => readFileSync(f, 'utf8')).join('\n');

const noComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/** The quoted strings and JSX text of a file, without its comments. */
function words(src: string): string[] {
  return noComments(src).match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`|>[^<>{}\n]+</g) ?? [];
}

/** Is this English line written somewhere in the app, as a string or as JSX text? */
function inApp(line: string): boolean {
  const english = line.replace(/\n/g, '\\n'); // a line in two parts is typed with \n in the source
  return [`'${english}'`, `"${english}"`, `\`${english}\``].some((q) => corpus.includes(q)) || corpus.includes(`>${english}<`);
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('the Hinglish dictionary', () => {
  const entries = Object.entries(HINGLISH);

  it('has lines', () => {
    expect(entries.length).toBeGreaterThan(150);
  });

  it('every Hinglish line is for an English line that is really in the app', () => {
    expect(entries.filter(([en]) => !inApp(en)).map(([en]) => en)).toEqual([]);
  });

  it('no Devanagari letters anywhere in it', () => {
    expect(entries.filter(([en, hi]) => DEVANAGARI.test(en) || DEVANAGARI.test(hi)).map(([en]) => en)).toEqual([]);
    expect(readFileSync(join(ROOT, DICT), 'utf8')).not.toMatch(DEVANAGARI);
  });

  it('keeps every {value}, and no line is empty', () => {
    const bad = entries.filter(([en, hi]) => !hi.trim() || placeholders(en).join() !== placeholders(hi).join());
    expect(bad.map(([en]) => en)).toEqual([]);
  });

  it('keeps MettleUp, ₹ and the numbers as they are', () => {
    for (const [en, hi] of entries) {
      if (en.includes('MettleUp')) expect(hi, en).toContain('MettleUp');
      if (en.includes('₹')) expect(hi, en).toContain('₹');
      for (const n of en.match(/\d+/g) ?? []) expect(hi, en).toContain(n);
    }
  });

  // R-449 (R-447 fresh eyes): "6 number ka PIN" read awkward. Owners say "6-digit PIN", so the Hinglish keeps
  // "digit" for a PIN, a code or a mobile number, the same on every screen.
  it('says "digit" the way owners do: "6-digit PIN", never "6 number ka PIN"', () => {
    const digitLines = entries.filter(([en]) => /\bdigits?\b/i.test(en));
    expect(digitLines.length).toBeGreaterThan(8);
    expect(digitLines.filter(([, hi]) => !/\bdigit\b/.test(hi)).map(([en]) => en)).toEqual([]);
    expect(entries.filter(([, hi]) => /\b\d+ number (ka|ke)\b|\(6 number\)|chhe baar/.test(hi)).map(([en]) => en)).toEqual([]);
    expect(HINGLISH['Choose a 6-digit PIN']).toBe('6-digit PIN chuno');
    expect(HINGLISH['Sign in with your mobile number and your 6-digit PIN.']).toBe('Apne mobile number aur 6-digit PIN se sign in karo.');
  });

  // R-450 (R-449 fresh eyes): "aap ... karoge" mixed the polite "aap" with the casual verb. A line that talks
  // about the reader says "hain" / "karenge" / "sakte hain"; a command stays short ("Sign in karo"), like the buttons.
  it('talks to the owner one way: "aap ... karenge / hain", never "karoge" or "sakte ho"', () => {
    const casual = /\b[a-z]+oge\b|\b[a-z]+te ho\b|\bho[.?,!]|\b(owner|naye) ho\b/i;
    expect(entries.filter(([, hi]) => casual.test(hi)).map(([en]) => en)).toEqual([]);
    expect(HINGLISH['You sign in with this number on any phone or computer.']).toBe('Isi number se aap kisi bhi phone ya computer par sign in karenge.');
    expect(HINGLISH['What you sell, and for how much']).toBe('Aap kya bechte hain, aur kitne mein');
    expect(HINGLISH['New to MettleUp?']).toBe('MettleUp pe naye hain?');
  });

  it('R-450: the PIN hint says who makes a code, and names no page', () => {
    expect(NO_PIN_HINT).not.toMatch(/Settings|Staff & sign-in/);
    expect(HINGLISH[NO_PIN_HINT]).toBe('Abhi PIN nahi hai? Gym owner se sign-in code maango aur yahan daalo.');
  });

  // R-450: legal wording. The owner said "yes" to these exact words on 11 Nov 2026; a change needs his yes again.
  it('the terms tick line is exactly the Hinglish the owner approved', () => {
    expect(TERMS_LINE).toBe('I agree to the MettleUp {terms} and the {agreement}.');
    expect(HINGLISH[TERMS_LINE]).toBe('Main MettleUp ke {terms} aur {agreement} se sehmat hoon.');
  });

  it('a sentence stays a sentence: an English line ending in a full stop ends in one in Hinglish', () => {
    const bad = entries.filter(([en, hi]) => /\.$/.test(en) && !/\.$/.test(hi));
    expect(bad.map(([en]) => en)).toEqual([]);
  });
});

describe('the translated screens are complete', () => {
  it('every t(\'…\') in the app has its Hinglish', () => {
    const keys = new Set<string>();
    for (const f of sources) {
      for (const m of noComments(readFileSync(f, 'utf8')).matchAll(/\bt\(\s*(?:'([^'\n]+)'|"([^"\n]+)")/g)) keys.add(m[1] ?? m[2]!);
    }
    expect(keys.size).toBeGreaterThan(150);
    expect([...keys].filter((k) => !(k in HINGLISH))).toEqual([]);
  });

  it('the words drawn through t(variable): Get started, quick buttons, tiles, member status, sign-in lines', () => {
    const dynamic = [
      ...getStartedSteps({ plans: [], members: [] }, new Set()).flatMap((s) => [s.title, s.hint]),
      // R-571: the journey step, with and without the web page part (and the plans and timings hints that follow it).
      ...[true, false].flatMap((pagePart) =>
        getStartedSteps({ plans: [], members: [] }, new Set(), { pagePart, published: false, takenDown: false, pageNotNow: false, linkShared: false }).flatMap((s) => [s.title, s.hint]),
      ),
      // R-1424: check-in by location, open and skipped.
      ...[true, false].flatMap((skipped) => getStartedSteps({ plans: [], members: [] }, new Set(), null, { saved: false, skipped }).flatMap((s) => [s.title, s.hint])),
      ...QUICK_ACTIONS.map((a) => a.label),
      ...TILE_FILTERS.filter((f) => f !== 'visited-today').map(tileLabel),
      ...Object.values(STATE_LABEL),
      START_PROMISE,
      ...Object.values(OTHER_WAYS),
      // R-1188: known devices, and the five lines of "Change number" that say how to sign in again.
      ...Object.values(NEW_PIN_WORDS),
      CHANGE_NUMBER_WORDS.lineOther,
      CHANGE_NUMBER_WORDS.lineMe,
      CHANGE_NUMBER_WORDS.doneMe,
      CHANGE_NUMBER_WORDS.doneOther,
      CHANGE_NUMBER_WORDS.waiting,
      ...Object.values(CALL_ME_WORDS),
      ...CALL_TIMES.map((o) => o.label),
      PIN_HINT,
      // R-450: the PIN box's hint and the set-up form's terms tick line.
      NO_PIN_HINT,
      TERMS_LINE,
      CHECK_RAN_OUT,
      // R-449: the sign-in page's notice line after a sign-out (drawn through t(notice)).
      'You are signed out of this device.',
      SIGNED_OUT_WORDS,
      REMOVED_WORDS,
      // R-950: the Phone box's number check, the phone step's empty Save, and Enquiries' pay line.
      ...Object.values(DESK_PHONE_WORDS),
      PHONE_EMPTY,
      ...Object.values(ENQUIRY_PAY_WORDS),
      ...Object.values(JOIN_MONEY_WORDS),
      // F221: the card "Check-in by location" in Settings.
      ...Object.values(CHECKIN_SPOT_WORDS),
      // R-1212: the small lines of the Hindi help videos.
      ...HELP_VIDEO_LINES,
      // F685: the page names over the list of all videos.
      ...PAGE_VIDEO_GROUPS,
      // R-1392: "their app sends this too".
      ...Object.values(APP_SENDS_WORDS),
      // R-1250: the MettleUp access card (its title is a name and stays).
      ...Object.entries(FORGE_ACCESS_WORDS).filter(([k]) => k !== 'title').map(([, v]) => v),
    ];
    expect(dynamic.filter((k) => !(k in HINGLISH))).toEqual([]);
  });

  it('Hinglish words are only in the dictionary, never typed into a screen', () => {
    const found: string[] = [];
    for (const f of sources) {
      if (SKIP_WORD_GUARD.has(f.split(/[\\/]/).pop()!)) continue;
      for (const w of words(readFileSync(f, 'utf8'))) if (HINGLISH_WORD.test(w)) found.push(`${rel(f)}: ${w.slice(0, 80)}`);
    }
    expect(found).toEqual([]);
  });
});

describe('t()', () => {
  it('is English by default (nothing saved, no storage)', () => {
    expect(savedLang()).toBe('en');
    expect(getLang()).toBe('en');
    expect(t('Today')).toBe('Today');
  });

  it('Hinglish when chosen; a line with no Hinglish falls back to English', () => {
    expect(translate('hinglish', 'Today')).toBe('Aaj');
    expect(translate('hinglish', 'Came in today')).toBe('Aaj ke check-in');
    expect(translate('hinglish', 'A line nobody translated.')).toBe('A line nobody translated.');
    expect(translate('en', 'Today')).toBe('Today');
  });

  it('fills {values}, in either language', () => {
    expect(translate('en', '{done} of {total} done', { done: 2, total: 6 })).toBe('2 of 6 done');
    expect(translate('hinglish', '{done} of {total} done', { done: 2, total: 6 })).toBe('6 mein se 2 ho gaye');
    expect(translate('hinglish', 'This month {amount}', { amount: '₹4,500' })).toBe('Is mahine ₹4,500');
    expect(fill('Hi {name}, {missing}', { name: 'Ravi' })).toBe('Hi Ravi, {missing}');
  });

  it('the owner’s own examples read as asked', () => {
    expect(HINGLISH['+ Add member']).toBe('+ Member jodo');
    expect(HINGLISH['Price (₹)']).toBe('Plan ka daam (₹)');
  });
});
