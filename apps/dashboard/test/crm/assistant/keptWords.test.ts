// R-1391 (openspec kept-words): the words that the owner typed or said stay. A rewrite and a language switch start from his
// own edits, a closed panel keeps the ask box, and the voice screen's cross puts the heard words in the box.
import { beforeEach, describe, expect, it } from 'vitest';

import type { Action, ToolInputs } from '../../../src/crm/assistant/catalogue';
import {
  ADD_HINDI_HOW,
  LANG_WORDS,
  MAX_REWRITES,
  afterRewrite,
  cardsFor,
  editedWords,
  keepTyped,
  langNote,
  pickLang,
  rewriteAsk,
  savedAction,
  splitBoth,
  takeRewrite,
  typedText,
  withDay,
  withHeard,
  withMessage,
  type CardModel,
} from '../../../src/crm/assistant/conversation';
import { jobLine } from '../../../src/crm/assistant/jobs';
import { planData } from './gym';

type DraftCard = Extract<CardModel, { kind: 'draft' }>;
const EN = { title_en: 'Offer', body_en: 'Join this week.' };
const HI = { title_hi: 'ऑफ़र', body_hi: 'इस हफ़्ते जुड़ें।' };
const NONE = { title_hi: '', body_hi: '' };

function cardOf(over: Partial<ToolInputs['draft_message']>): DraftCard {
  const action: Action = {
    tool: 'draft_message',
    input: {
      audience: { group: 'everyone', days: 0, plan: '', batch: '', trainer: '', names: [] },
      kind: 'announcement', lang: 'en', ...EN, ...NONE, send_at: '', offer: '', ...over,
    },
  };
  let n = 0;
  const [card] = cardsFor([action], planData({ gymLang: 'en' }), () => `id-${(n += 1)}`);
  if (!card || card.kind !== 'draft' || card.result.kind !== 'draft') throw new Error('no message card');
  return card;
}
const seen = (c: DraftCard) => {
  if (c.result.kind !== 'draft' || c.result.draft.tool !== 'draft_message') throw new Error('not a message');
  return { title: c.result.draft.title, body: c.result.draft.body };
};
/** The card after he typed in its boxes. */
const typedOn = (c: DraftCard): DraftCard => ({ ...c, message: { ...c.message!, edited: true } });

describe('Shorter, More polite, Add Hindi: his own edits go to the AI (C-35)', () => {
  it('with no edit, the words and the ask are as before', () => {
    const card = cardOf(HI);
    expect(rewriteAsk(card, seen(card), 'Make it shorter')).toEqual({ words: { ...EN, ...HI }, how: 'Make it shorter' });
  });

  it('an edited English message: his words go', () => {
    const card = typedOn(cardOf({}));
    expect(rewriteAsk(card, { title: 'Offer', body: 'Join by Friday. Bring a friend.' }, 'Make it shorter')).toEqual({
      words: { title_en: 'Offer', body_en: 'Join by Friday. Bring a friend.', ...NONE },
      how: 'Make it shorter',
    });
  });

  it('edited English with older Hindi words: the Hindi is written again, and the card stays on English', () => {
    const card = typedOn(cardOf(HI));
    const asked = rewriteAsk(card, { title: 'Offer', body: 'Join by Friday.' }, 'Make it shorter');
    expect(asked.words).toEqual({ title_en: 'Offer', body_en: 'Join by Friday.', ...NONE });
    expect(asked.how).toBe('Make it shorter. Write the same message in Hindi too.');
    // The card's language follows what he tapped, not the added words.
    expect(afterRewrite(card.message!, { ...asked.words, ...HI }, 'Make it shorter').next.lang).toBe('en');
    // "Add Hindi" asks for it already.
    expect(rewriteAsk(card, seen(card), ADD_HINDI_HOW).how).toBe(ADD_HINDI_HOW);
  });

  it('an edited Hindi message: his Hindi goes, the English is written again', () => {
    const card = typedOn(cardOf({ ...HI, lang: 'hi' }));
    expect(rewriteAsk(card, { title: 'ऑफ़र', body: 'शुक्रवार तक जुड़ें।' }, 'Make it shorter')).toEqual({
      words: { title_en: '', body_en: '', title_hi: 'ऑफ़र', body_hi: 'शुक्रवार तक जुड़ें।' },
      how: 'Make it shorter. Write the same message in English too.',
    });
  });

  it('an edited Both message: each language goes to its own place', () => {
    const card = typedOn(cardOf({ ...HI, lang: 'both' }));
    const { title } = seen(card);
    expect(editedWords(card, { title, body: 'Join by Friday.\n\nBring a friend.\n\nशुक्रवार तक जुड़ें।' })).toEqual({
      ...EN, body_en: 'Join by Friday.\n\nBring a friend.', title_hi: HI.title_hi, body_hi: 'शुक्रवार तक जुड़ें।',
    });
    // A new title is his title; he took the Hindi out.
    expect(editedWords(card, { title: 'Friday offer', body: 'Join by Friday.' })).toEqual({ title_en: 'Friday offer', body_en: 'Join by Friday.', ...NONE });
  });

  it('the day line that the card adds is not sent back, so a new day does not make two', () => {
    const card = typedOn(cardOf({ kind: 'closed', title_en: 'Gym closed', body_en: 'Sorry.', day: '2026-11-15' }));
    expect(seen(card).body).toBe('Gym closed: Sunday 15 Nov.\nSorry.');
    expect(editedWords(card, { title: 'Gym closed', body: 'Gym closed: Sunday 15 Nov.\nSorry, a pipe broke.' }).body_en).toBe('Sorry, a pipe broke.');
    // A day that he wrote himself stays.
    expect(editedWords(card, { title: 'Gym closed', body: 'Gym closed: Monday 16 Nov.\nSorry.' }).body_en).toBe('Gym closed: Monday 16 Nov.\nSorry.');
  });
});

describe('English, Hindi, Both: his edits stay (C-35)', () => {
  it('tapping the language that is on keeps the edit', () => {
    const card = typedOn(cardOf(HI));
    const p = pickLang(card, 'en', { title: 'Offer', body: 'Join by Friday.' });
    if (p?.kind !== 'switch') throw new Error('expected a switch');
    expect(seen(withMessage(card, p.next, planData()))).toEqual({ title: 'Offer', body: 'Join by Friday.' });
  });

  it('edited English, then Both: the Hindi is written from his words, not taken from the old ones', () => {
    const card = typedOn(cardOf(HI));
    expect(pickLang(card, 'both', { title: 'Offer', body: 'Join by Friday.' })).toEqual({
      kind: 'write', lang: 'both', how: ADD_HINDI_HOW, words: { title_en: 'Offer', body_en: 'Join by Friday.', ...NONE },
    });
  });

  it('with no rewrite left: the switch still keeps his English beside the Hindi', () => {
    const base = typedOn(cardOf(HI));
    const card: DraftCard = { ...base, message: { ...base.message!, rewrites: MAX_REWRITES } };
    const p = pickLang(card, 'both', { title: 'Offer', body: 'Join by Friday.' });
    if (p?.kind !== 'switch') throw new Error('expected a switch');
    expect(seen(withMessage(card, p.next, planData())).body).toBe(`Join by Friday.\n\n${HI.body_hi}`);
  });

  it('edited Hindi, then English, then Hindi: his Hindi is still there', () => {
    const card = typedOn(cardOf({ ...HI, lang: 'hi' }));
    const en = pickLang(card, 'en', { title: 'ऑफ़र', body: 'शुक्रवार तक जुड़ें।' });
    if (en?.kind !== 'switch') throw new Error('expected a switch');
    const onEnglish = withMessage(card, en.next, planData());
    expect(seen(onEnglish).body).toBe(EN.body_en);
    const hi = pickLang(onEnglish, 'hi', seen(onEnglish));
    if (hi?.kind !== 'switch') throw new Error('expected a switch');
    expect(seen(withMessage(onEnglish, hi.next, planData())).body).toBe('शुक्रवार तक जुड़ें।');
  });
});

describe('what the fresh reader found (27 Dec 2026)', () => {
  const closed = (over: Partial<ToolInputs['draft_message']> = {}) => cardOf({ kind: 'closed', title_en: 'Gym closed', body_en: 'Sorry.', day: '2026-11-15', ...over });
  const switched = (c: DraftCard, lang: 'en' | 'hi' | 'both', shown: { title: string; body: string }): DraftCard => {
    const p = pickLang(c, lang, shown);
    if (p?.kind !== 'switch') throw new Error(`expected a switch, got ${p?.kind}`);
    return withMessage(c, p.next, planData()) as DraftCard;
  };

  it('his own words on the day line stay', () => {
    const card = typedOn(closed());
    for (const body of ['Gym closed: Sunday 15 Nov. Open 6 to 10 am only.\nSorry.', 'Gym closed: Sunday 15 Nov. A pipe broke.', 'Gym closed: Sunday 15 Nov.']) {
      expect(editedWords(card, { title: 'Gym closed', body }).body_en).toBe(body);
    }
    // 5 Nov is not 15 Nov.
    const fifth = typedOn(closed({ day: '2026-11-05' }));
    expect(editedWords(fifth, { title: 'Gym closed', body: 'Gym closed: Sunday 15 Nov.\nSorry.' }).body_en).toBe('Gym closed: Sunday 15 Nov.\nSorry.');
  });

  it('English tapped after the edit, then Both or Shorter: the old Hindi never goes', () => {
    const card = switched(typedOn(cardOf(HI)), 'en', { title: 'Offer', body: 'Join by Saturday.' });
    expect(pickLang(card, 'both', seen(card))).toMatchObject({ kind: 'write', words: { body_en: 'Join by Saturday.', ...NONE } });
    expect(rewriteAsk(card, seen(card), 'Make it shorter').words).toEqual({ title_en: 'Offer', body_en: 'Join by Saturday.', ...NONE });
  });

  it('one language changed and both go out: the card says so', () => {
    // He changed the Hindi and taps Both: the English is the old one.
    const hindi = typedOn(cardOf({ ...HI, lang: 'hi' }));
    expect(langNote(hindi)).toBeNull();
    expect(langNote(switched(hindi, 'both', { title: HI.title_hi, body: 'शुक्रवार तक जुड़ें।' }))).toBe(LANG_WORDS.oldEnglish);
    // No rewrite is left, so the old Hindi stands beside his English.
    const base = typedOn(cardOf(HI));
    const card: DraftCard = { ...base, message: { ...base.message!, rewrites: MAX_REWRITES } };
    expect(langNote(switched(card, 'both', { title: 'Offer', body: 'Join by Friday.' }))).toBe(LANG_WORDS.oldHindi);
    // Words that nobody changed: no line.
    expect(langNote(cardOf({ ...HI, lang: 'both' }))).toBeNull();
  });

  it('Both: a Hindi word in the English, and English words in the Hindi, stay in their part', () => {
    expect(splitBoth('नमस्ते! Join by Friday.\n\nशुक्रवार तक जुड़ें।')).toEqual({ en: 'नमस्ते! Join by Friday.', hi: 'शुक्रवार तक जुड़ें।' });
    expect(splitBoth('Join by Friday.\nशुक्रवार तक Gold plan लें और दोस्तों को भी साथ लाएँ।')).toEqual({ en: 'Join by Friday.', hi: 'शुक्रवार तक Gold plan लें और दोस्तों को भी साथ लाएँ।' });
    expect(splitBoth('Join now.\n20%\n\nअभी जुड़ें।')).toEqual({ en: 'Join now.\n20%', hi: 'अभी जुड़ें।' });
    expect(splitBoth('Join now.')).toEqual({ en: 'Join now.', hi: '' });
    expect(splitBoth('अभी जुड़ें।')).toEqual({ en: '', hi: 'अभी जुड़ें।' });
  });

  it('Both: a new title in two halves goes to two languages', () => {
    const card = typedOn(cardOf({ ...HI, lang: 'both' }));
    expect(editedWords(card, { title: 'Friday offer / शुक्रवार ऑफ़र', body: seen(card).body })).toMatchObject({ title_en: 'Friday offer', title_hi: 'शुक्रवार ऑफ़र' });
  });

  it('another day: the date in his kept words changes too', () => {
    const typed = typedOn(closed({ body_en: 'We are closed on 15 Nov for paint work.' }));
    const card = switched(typed, 'en', { title: 'Gym closed', body: 'We are closed on 15 Nov for paint work.' });
    expect(seen(withDay(card, '2026-11-16', planData()) as DraftCard).body).toBe('We are closed on 16 Nov for paint work.');
    // While the words are in the box too.
    expect(seen(withDay(typed, '2026-11-16', planData()) as DraftCard).body).toBe('We are closed on 16 Nov for paint work.');
    // A message that nobody changed: the day line follows the day.
    expect(seen(withDay(closed(), '2026-11-16', planData()) as DraftCard).body).toBe('Gym closed: Monday 16 Nov.\nSorry.');
  });

  it('asked only for the Hindi, the English stays word for word', () => {
    const words = { title_en: 'Offer', body_en: 'Join by Friday.', ...NONE };
    const got = { title_en: 'Great offer', body_en: 'Please join by Friday!', ...HI };
    expect(takeRewrite({ words, how: ADD_HINDI_HOW }, got)).toEqual({ title_en: 'Offer', body_en: 'Join by Friday.', ...HI });
    expect(takeRewrite({ words, how: 'Make it shorter' }, got)).toEqual(got);
  });
});

describe('what the second fresh reader found (27 Dec 2026, 22:35)', () => {
  const hindiTyped = { title: 'ऑफ़र', body: 'शुक्रवार तक जुड़ें।' };
  const pick = (c: DraftCard, lang: 'en' | 'hi' | 'both', shown: { title: string; body: string }): DraftCard => {
    const p = pickLang(c, lang, shown);
    if (p?.kind !== 'switch') throw new Error(`expected a switch, got ${p?.kind}`);
    return withMessage(c, p.next, planData()) as DraftCard;
  };
  /** He typed the Hindi, tapped English, and types the English now. */
  const bothTyped = (): DraftCard => typedOn(pick(typedOn(cardOf({ ...HI, lang: 'hi' })), 'en', hindiTyped));
  const EDITED_EN = { title: 'Offer', body: 'Join by Friday.' };

  it('he typed the Hindi, then the English: "Both" and "Shorter" keep his Hindi, and no line says that one is old', () => {
    const card = bothTyped();
    const both = pick(card, 'both', EDITED_EN);
    expect(seen(both).body).toBe('Join by Friday.\n\nशुक्रवार तक जुड़ें।');
    expect(langNote(both)).toBeNull();
    expect(rewriteAsk(card, EDITED_EN, 'Make it shorter')).toEqual({
      words: { title_en: 'Offer', body_en: 'Join by Friday.', title_hi: 'ऑफ़र', body_hi: 'शुक्रवार तक जुड़ें।' }, how: 'Make it shorter',
    });
  });

  it('he changes the English once more: his Hindi stays, and the card says that it is the older one', () => {
    const once = typedOn(pick(bothTyped(), 'en', EDITED_EN));
    const again = { title: 'Offer', body: 'Join by Saturday.' };
    const both = pick(once, 'both', again);
    expect(seen(both).body).toBe('Join by Saturday.\n\nशुक्रवार तक जुड़ें।');
    expect(langNote(both)).toBe(LANG_WORDS.oldHindi);
    // "Shorter" sends both, and what comes back is still two different messages.
    const asked = rewriteAsk(once, again, 'Make it shorter');
    expect(asked.words).toMatchObject({ body_en: 'Join by Saturday.', body_hi: 'शुक्रवार तक जुड़ें।' });
    expect(asked.keep).toEqual({ stale: 'hi', own: { en: true, hi: true } });
  });

  it('a "Gym closed" message: the day line shows one time after a language tap', () => {
    const card = typedOn(cardOf({ kind: 'closed', title_en: 'Gym closed', body_en: 'Sorry.', day: '2026-11-15' }));
    const body = seen(pick(card, 'en', { title: 'Gym closed', body: 'Gym closed: Sunday 15 Nov.\nSorry, a pipe broke.' })).body;
    expect(body).toBe('Gym closed: Sunday 15 Nov.\nSorry, a pipe broke.');
  });
});

describe('History names what went out (A-66)', () => {
  const name = (c: DraftCard) => jobLine([savedAction(c)]);
  /** The card with his own title in the box, as the card's edit makes it. */
  const withTitle = (c: DraftCard, title: string): DraftCard => {
    if (c.result.kind !== 'draft' || c.result.draft.tool !== 'draft_message') throw new Error('not a message');
    return { ...typedOn(c), result: { kind: 'draft', draft: { ...c.result.draft, title } } };
  };

  it('a message: the title he typed', () => {
    expect(name(cardOf({}))).toEqual({ text: 'Message: {title}', vars: { title: 'Offer' } });
    expect(name(withTitle(cardOf({}), 'Diwali offer'))).toEqual({ text: 'Message: {title}', vars: { title: 'Diwali offer' } });
  });

  it('he typed a title, then tapped a language or "Shorter": still his title', () => {
    const typed = withTitle(cardOf({}), 'Diwali offer');
    const p = pickLang(typed, 'en', seen(typed));
    if (p?.kind !== 'switch') throw new Error('expected a switch');
    const his = { text: 'Message: {title}', vars: { title: 'Diwali offer' } };
    expect(name(withMessage(typed, p.next, planData()) as DraftCard)).toEqual(his);
    // The AI's shorter version keeps his title.
    const { next } = afterRewrite(typed.message!, { title_en: 'Diwali offer', body_en: 'Join.', ...NONE }, 'Make it shorter');
    expect(name(withMessage(typed, next, planData()) as DraftCard)).toEqual(his);
  });

  it('a message changed in Hindi: the Hindi title, not the old English one', () => {
    expect(name(withTitle(cardOf({ ...HI, lang: 'hi' }), 'दिवाली ऑफ़र'))).toEqual({ text: 'Message: {title}', vars: { title: 'दिवाली ऑफ़र' } });
  });

  it('an expense: the amount he saved', () => {
    const action: Action = { tool: 'add_expense', input: { amount: 3200, category: 'electricity', note: '', date: '', method: 'none' } } as Action;
    let n = 0;
    const [card] = cardsFor([action], planData({ gymLang: 'en' }), () => `id-${(n += 1)}`);
    if (!card || card.kind !== 'draft' || card.result.kind !== 'draft' || card.result.draft.tool !== 'add_expense') throw new Error('no expense card');
    expect(name(card)).toEqual({ text: 'Expense {amount}', vars: { amount: '₹3,200' } });
    const changed: DraftCard = { ...card, result: { kind: 'draft', draft: { ...card.result.draft, amountP: 350000 } } };
    expect(name(changed)).toEqual({ text: 'Expense {amount}', vars: { amount: '₹3,500' } });
  });
});

describe('the ask box (C-35)', () => {
  beforeEach(() => keepTyped('key-a', ''));

  it('keeps what was typed, for this panel only', () => {
    keepTyped('key-a', 'Who owes');
    expect(typedText('key-a')).toBe('Who owes');
    expect(typedText('key-b')).toBe('');
    // The words of another branch do not push these out (a question that failed after he changed the branch).
    keepTyped('key-b', 'Who came today');
    expect(typedText('key-a')).toBe('Who owes');
    keepTyped('key-b', '');
    keepTyped('key-a', '');
    expect(typedText('key-a')).toBe('');
  });

  it('heard words go after what stands in the box, 600 letters at most', () => {
    expect(withHeard('', ' Who are my members? ')).toBe('Who are my members?');
    expect(withHeard('Tell everyone', 'the gym is closed')).toBe('Tell everyone the gym is closed');
    expect(withHeard('a'.repeat(599), 'bcd')).toHaveLength(600);
  });
});
