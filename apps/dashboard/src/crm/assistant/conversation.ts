/**
 * F201: the conversation on the Assistant screen. One owner request (typed or spoken) is one TURN; the AI's
 * actions become its CARDS (03-design §6): an answer, a message to send, a change to save, a question back,
 * the page to open, or "I can't do that".
 *
 * R-471 (12 Nov 2026): ONE CARD = ONE TASK = ONE CHARGE. Every message or change card carries its own task id,
 * its own button and its own price, and is saved and paid for alone, so a refund never undoes another card.
 * R-471 too: a workout plan costs 3 credits only because the AI WRITES it for that member. A plan request shows the
 * plan writer card (goal, level, days a week, "Write the plan"); the written plan opens in the Workout plans builder
 * and is saved, and paid for, from there. A template is never sold as AI. Diet plans are not written yet: that card
 * says so and opens Diet plans, with no price.
 *
 * The cards are worked out here (PURE); the turns are kept in memory per panel key, so the side panel on a
 * computer and the full screen show the same conversation. History (past tasks) comes from the server.
 */
import { oneOrMany } from '../logic/plural';
import { useSyncExternalStore } from 'react';

import { answerAction, isAskTool, pickMember, type AnswerResult, type AnswerRow, type StartCard } from './answer';
import { line, pageById, pagePath, type Action, type Line, type ToolInputs } from './catalogue';
import type { MessageWords } from './api';
import { isValidDateISO, type DateISO } from '../logic/dates';
import { dayMonth, weekdayDayMonth, weekdayOf } from '../logic/messageWords';
import { planAskFrom, type PlanAsk } from './planWriter';
import type { WorkoutPlanDraft } from '../types';
import { isDraftTool, messageWords, planAction, swapDay, swapDayIn, type Draft, type PlanData, type PlanResult } from './plan';
import type { StepResult } from './execute';

export type CardStatus = 'open' | 'saving' | 'done' | 'failed' | 'cancelled';

/** A message card's words and language, so the language switch and the rewrite chips can redo the draft. */
export interface MessageState {
  words: MessageWords;
  lang: 'en' | 'hi' | 'both';
  /** He changed the words by hand: a rewrite and a language switch start from his words (`editedWords`, R-1391). */
  edited: boolean;
  /** Rewrites asked for this card (MAX_REWRITES at most, 03-design §2 B). */
  rewrites: number;
  /** R-501: the AI is writing the Hindi words for this language (Hindi or Both); the chip moves when they come. */
  writing?: 'hi' | 'both';
  /**
   * The language he asked for when the Hindi words could not be written (fresh eyes, 14 Nov 2026): "Try Hindi again"
   * on the card asks for that language once more. Gone once any language is picked or the words come.
   */
  missed?: 'hi' | 'both';
  /** R-1391: the language whose words are older than the owner's own edits (`staleLang`). */
  stale?: 'en' | 'hi';
  /** R-1391: the languages he changed by hand since the AI last wrote: the AI never writes over them by itself. */
  own?: { en?: true; hi?: true };
}

/** Rewrites one message card may ask for (03-design §2 B). */
export const MAX_REWRITES = 5;

/** What the rewrite is asked when Hindi or Both needs Hindi words (the same as the "Add Hindi" chip). */
export const ADD_HINDI_HOW = 'Add the same message in Hindi';

/**
 * R-501 (owner, 14 Nov 2026): he picked "Both" on an AI-written greeting; the words stayed English and it went out in
 * English only. A card's language is what its preview really shows: Hindi or Both with no Hindi words is English.
 * PURE.
 */
export function shownLang(lang: MessageState['lang'], words: MessageWords): MessageState['lang'] {
  return lang !== 'en' && !words.body_hi.trim() ? 'en' : lang;
}

/** What tapping a language chip on a message card does. */
export type LangPick =
  /** The words are there: the card shows that language now, with his own edits kept (R-1391). */
  | { kind: 'switch'; next: MessageState }
  /** No Hindi words yet: the AI writes them first (a rewrite, free like a question); the chip moves when they come. */
  | { kind: 'write'; lang: 'hi' | 'both'; how: string; words: MessageWords }
  /** No Hindi words, and this card's rewrites are used up: nothing changes; the card says why. */
  | { kind: 'cap' }
  /** A rewrite or a send is already running: wait for it. */
  | { kind: 'busy' };

type DraftCardModel = Extract<CardModel, { kind: 'draft' }>;

/**
 * The day line that the card adds by itself ("Gym closed: Tomorrow, Sunday 15 Nov."), off the top of `body`. Only when
 * it stands there exactly: with one word of his own on that line, the line is his. PURE.
 */
function noDayLine(body: string, card: DraftCardModel, lang: 'en' | 'hi'): string {
  const d = card.result.kind === 'draft' && card.result.draft.tool === 'draft_message' ? card.result.draft : null;
  const date = d && isValidDateISO(d.day) ? weekdayDayMonth(d.day, lang) : null;
  const [top, ...rest] = body.split('\n');
  const mine = date !== null && new RegExp(`^(Gym closed|Timing change|जिम बंद|समय में बदलाव): ((Today|Tomorrow|आज|कल), )?${date}[.।]$`).test(top.trim());
  return (mine && rest.join('\n').trim()) || body;
}

const letters = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;
const hindiIn = (s: string): number => letters(s, /[\u0900-\u097F]/g);
const latinIn = (s: string): number => letters(s, /[A-Za-z]/g);

/**
 * The two parts of a message in both languages: the English on top, the Hindi below. The line where the most letters
 * stand on their own side, so a "नमस्ते" in the English and a "Gold plan" in the Hindi stay where they are. PURE.
 */
export function splitBoth(body: string): { en: string; hi: string } {
  if (!hindiIn(body)) return { en: body.trim(), hi: '' };
  const lines = body.split('\n');
  // Each line gives its bigger script: above 0 is a Hindi line, below 0 an English one.
  const side = lines.map((l) => hindiIn(l) - latinIn(l));
  let score = side.reduce((n, x) => n + x, 0);
  let best = score;
  let at = 0;
  lines.forEach((l, i) => {
    // The cut is before line i. Two cuts that are as good: the empty line between the parts.
    if (score > best || (score === best && l.trim() === '' && lines[at]?.trim() !== '')) {
      best = score;
      at = i;
    }
    score -= 2 * side[i];
  });
  if (score > best) at = lines.length;
  return { en: lines.slice(0, at).join('\n').trim(), hi: lines.slice(at).join('\n').trim() };
}

/** "Offer / ऑफ़र": the two titles. One title with no Hindi half is the English one. PURE. */
function splitTitle(title: string): { title_en: string; title_hi: string } {
  const cut = title.indexOf(' / ');
  const right = cut < 0 ? '' : title.slice(cut + 3).trim();
  return hindiIn(right) > latinIn(right) ? { title_en: title.slice(0, cut).trim(), title_hi: right } : { title_en: title, title_hi: '' };
}

/**
 * R-1391 (C-35): the message's words with what the owner typed on the card. `shown`: the title and body on the card
 * now. With Both, the box holds the English and then the Hindi (`splitBoth`). PURE.
 */
export function editedWords(card: DraftCardModel, shown: { title: string; body: string }): MessageWords {
  const msg = card.message;
  if (!msg) return { title_en: shown.title, body_en: shown.body, title_hi: '', body_hi: '' };
  const { words, lang } = msg;
  if (!msg.edited) return words;
  if (lang === 'en') return { ...words, title_en: shown.title, body_en: noDayLine(shown.body, card, 'en') };
  if (lang === 'hi') return { ...words, title_hi: shown.title, body_hi: noDayLine(shown.body, card, 'hi') };
  const same = shown.title === messageWords({ ...card.action.input, ...words, lang: 'both' } as ToolInputs['draft_message'], 'both').title;
  const titles = same ? { title_en: words.title_en, title_hi: words.title_hi } : splitTitle(shown.title);
  const { en, hi } = splitBoth(shown.body);
  return { ...titles, body_en: noDayLine(en, card, 'en'), body_hi: noDayLine(hi, card, 'hi') };
}

/** The languages that he changed in the card's boxes since the last tap. PURE. */
function changedNow(msg: MessageState, words: MessageWords): { en: boolean; hi: boolean } {
  const differs = (a: string, b: string): boolean => a.trim() !== b.trim();
  const en = differs(words.body_en, msg.words.body_en) || differs(words.title_en, msg.words.title_en);
  const hi = differs(words.body_hi, msg.words.body_hi) || differs(words.title_hi, msg.words.title_hi);
  return { en, hi };
}

/** All the languages that he changed by hand since the AI last wrote (R-1391). PURE. */
function ownLangs(msg: MessageState, words: MessageWords): { en?: true; hi?: true } {
  const { en, hi } = changedNow(msg, words);
  return { ...msg.own, ...(en ? { en: true } : {}), ...(hi ? { hi: true } : {}) };
}

/**
 * The language whose words are older than his own edits (R-1391): he changed the English, so the Hindi still says the
 * old thing. Kept on the card (`stale`) when he taps a language. Null: both say the same, or he changed the old one by
 * hand too. PURE.
 */
export function staleLang(card: DraftCardModel, words: MessageWords): 'en' | 'hi' | null {
  const msg = card.message;
  if (!msg) return null;
  const { en, hi } = changedNow(msg, words);
  const old = en === hi ? (en ? null : (msg.stale ?? null)) : en ? 'hi' : 'en';
  if (en !== hi && msg.stale === (en ? 'en' : 'hi')) return null;
  return old && words[old === 'hi' ? 'body_hi' : 'body_en'].trim() ? old : null;
}

/** The old language that the AI may write again: never the words that he typed himself (R-1391). PURE. */
function writeAgain(card: DraftCardModel, words: MessageWords): 'en' | 'hi' | null {
  const old = staleLang(card, words);
  return old && card.message && !ownLangs(card.message, words)[old] ? old : null;
}

/**
 * What "Shorter", "More polite", the offer's last date and "Add Hindi" send: the words he sees, never the AI's first
 * words (R-1391, C-35). A language that is older than his edits is written again from his words. When he typed that one
 * himself, it goes as it is, and `keep` holds that it is still the older one. PURE.
 */
export function rewriteAsk(card: DraftCardModel, shown: { title: string; body: string }, how: string): { words: MessageWords; how: string; keep?: Pick<MessageState, 'stale' | 'own'> } {
  const words = editedWords(card, shown);
  const old = writeAgain(card, words);
  if (old === 'hi') return { words: { ...words, title_hi: '', body_hi: '' }, how: how.includes('Hindi') ? how : `${how}. Write the same message in Hindi too.` };
  if (old === 'en') return { words: { ...words, title_en: '', body_en: '' }, how: `${how}. Write the same message in English too.` };
  const older = staleLang(card, words);
  return older && card.message ? { words, how, keep: { stale: older, own: ownLangs(card.message, words) } } : { words, how };
}

/** What the card takes from the AI's answer. Asked only for the Hindi, his English stays as it is, word for word. PURE. */
export function takeRewrite(asked: { words: MessageWords; how: string }, got: MessageWords): MessageWords {
  return asked.how === ADD_HINDI_HOW && asked.words.body_en.trim() ? { ...got, title_en: asked.words.title_en, body_en: asked.words.body_en } : got;
}

/**
 * Another day on a "Gym closed" or "Timing change" card. His own words: only the day in them changes. The AI's words:
 * made again with the new day line, and the old date inside them changes too (R-1391). PURE.
 */
export function withDay(card: DraftCardModel, day: string, d: PlanData): DraftCardModel {
  if (card.result.kind !== 'draft' || card.result.draft.tool !== 'draft_message') return card;
  const now = card.result.draft;
  const swap = (s: string): string => swapDayIn(s, now.kind, now.day, day, d.today);
  const msg = card.message;
  const words = msg ? { title_en: swap(msg.words.title_en), body_en: swap(msg.words.body_en), title_hi: swap(msg.words.title_hi), body_hi: swap(msg.words.body_hi) } : null;
  if (!msg || !words || msg.edited) {
    const draft = { ...now, day, title: swap(now.title), body: swapDay(now.body, now.kind, now.day, day, d.today) };
    return { ...withDraft(card, draft), message: msg && words ? { ...msg, words } : null };
  }
  return withMessage(withDraft(card, { ...now, day }), { ...msg, words }, d);
}

/**
 * R-1391 (A-66): what the task keeps when he taps Send or Save, so History and the credits list name what went out: the
 * title he typed and the amount he saved, not the AI's first ones. PURE.
 */
export function savedAction(card: DraftCardModel): { tool: string; input: unknown } {
  const draft = card.result.kind === 'draft' ? card.result.draft : null;
  if (draft?.tool === 'add_expense') return { tool: card.action.tool, input: { ...card.action.input, amount: draft.amountP / 100, date: draft.spentOn, note: draft.note } };
  if (draft?.tool !== 'draft_message' || !card.message) return card.action;
  // His title can stand in the box, or on the card already (he tapped a language or "Shorter" after he typed it).
  const words = editedWords(card, draft);
  const hindiOnly = card.message.lang === 'hi' && ownLangs(card.message, words).hi;
  // A message changed in Hindi goes out in Hindi only: the old English title is not its name.
  return { tool: card.action.tool, input: { ...card.action.input, ...words, ...(hindiOnly ? { title_en: '', body_en: '' } : {}) } };
}

/**
 * Tapping English, Hindi or Both. `shown`: the title and body on the card now (his own edits, when he made any, so
 * the Hindi is written from the words he sees). PURE.
 */
export function pickLang(card: Extract<CardModel, { kind: 'draft' }>, lang: MessageState['lang'], shown: { title: string; body: string }): LangPick | null {
  const msg = card.message;
  if (!msg) return null;
  if (card.status === 'saving') return { kind: 'busy' };
  const words = editedWords(card, shown);
  const hindi = words.body_hi.trim() !== '';
  // He changed the English: the AI's Hindi is of the old words, so it is written again while a rewrite is left.
  const oldHindi = hindi && writeAgain(card, words) === 'hi' && msg.rewrites < MAX_REWRITES;
  if (lang === 'en' || (hindi && !oldHindi)) return { kind: 'switch', next: { ...msg, words, lang, edited: false, writing: undefined, missed: undefined, stale: staleLang(card, words) ?? undefined, own: ownLangs(msg, words) } };
  if (msg.rewrites >= MAX_REWRITES) return { kind: 'cap' };
  return { kind: 'write', lang, how: ADD_HINDI_HOW, words: oldHindi ? { ...words, title_hi: '', body_hi: '' } : words };
}

export type CardModel =
  | { kind: 'answer'; id: string; action: Action; result: AnswerResult }
  | {
      kind: 'draft';
      id: string;
      action: Action;
      /** This card's own task (owner_ai_task_save / owner_ai_spend). */
      taskId: string;
      requestId: string;
      result: PlanResult;
      status: CardStatus;
      /** What happened after Send or Save. */
      outcome: Line | null;
      steps: StepResult[];
      message: MessageState | null;
      /** The request behind this card: it can name the plan that money is for (R-1207). */
      said?: string;
    }
  | { kind: 'ask_back'; id: string; question: string; options: string[] }
  | { kind: 'open_page'; id: string; why: string; steps: string[]; path: string | null; name: string }
  | { kind: 'cannot'; id: string; reason: string }
  | { kind: 'plan_writer'; id: string; what: 'diet' }
  | WorkoutWriterCard
  | { kind: 'help'; id: string; question: string };

/** Where the plan writer card is: choices -> writing -> written (the builder) -> saving -> saved. */
export type WriterStatus = 'open' | 'writing' | 'written' | 'saving' | 'done';

/** The AI plan writer's card (R-471): one plan = one task = 3 credits, paid only when the owner saves it. */
export interface WorkoutWriterCard {
  kind: 'plan_writer';
  id: string;
  what: 'workout';
  /** The AI's draft_workout_plan request: saved with the task (owner_ai_task_save). */
  action: Action;
  ask: PlanAsk;
  /** The member it is for: the name the AI heard, the member picked ('' = none), and the choice when two match. */
  memberTyped: string;
  memberId: string;
  options: AnswerRow[];
  taskId: string;
  requestId: string;
  status: WriterStatus;
  /** The written plan, as the owner left it in the builder. */
  plan: WorkoutPlanDraft | null;
  /** The writer's one line about the plan. */
  summary: string;
  /** The builder is open. */
  editing: boolean;
  /** What happened last (a refusal, "saved"). */
  outcome: Line | null;
  /** Set once saved: where to see it. */
  path: string | null;
}

/** The plan writer card for a draft_workout_plan request: the member found by name when exactly one matches. PURE. */
export function writerCard(action: Extract<Action, { tool: 'draft_workout_plan' }>, d: PlanData, newId: () => string, id = newId()): WorkoutWriterCard {
  const typed = (action.input?.member ?? '').trim();
  const picked = typed ? pickMember(typed, d.views) : null;
  return {
    kind: 'plan_writer',
    id,
    what: 'workout',
    action,
    ask: planAskFrom(action.input),
    memberTyped: typed,
    memberId: picked?.kind === 'one' ? picked.view.member.id : '',
    options: picked?.kind === 'choose' ? picked.options : [],
    taskId: newId(),
    requestId: newId(),
    status: 'open',
    plan: null,
    summary: '',
    editing: false,
    outcome: null,
    path: null,
  };
}

export interface Turn {
  id: string;
  request: string;
  spoken: boolean;
  status: 'asking' | 'done' | 'failed';
  cards: CardModel[];
  /** The AI's own short note, when it sent one. */
  note: string;
  /** Why it failed (no internet, the daily limit ...). */
  fail: Line | null;
  /** R-488: the fail line is a calm notice (the day's free questions are used up), not an error. */
  notice?: boolean;
}

/** The language a message card starts in: what the AI chose, or the gym's own. */
function startLang(a: Extract<Action, { tool: 'draft_message' }>, d: PlanData): 'en' | 'hi' | 'both' {
  const l = a.input.lang === 'gym' ? d.gymLang : a.input.lang;
  // R-501: a gym that sends in Both, and an AI message with no Hindi: the chip says English, as the preview does.
  return shownLang(l === 'hi' || l === 'both' ? l : 'en', a.input);
}

/**
 * The cards for one answer of the AI, in its order. `newId` makes ids (crypto.randomUUID in the panel). PURE.
 * R-485: one answer per how-to. When the AI also shows where to do it (open_page, with its steps and button),
 * the "Help and feedback answers it" card is dropped: the owner saw two buttons for one question.
 * `said`: the owner's request.
 */
export function cardsFor(actions: readonly Action[], d: PlanData, newId: () => string, said = ''): CardModel[] {
  // Two payments in one request: a plan named for one member must not steer the money of the other (R-1207).
  const heard = actions.filter((a) => a.tool === 'record_payment').length > 1 ? '' : said;
  const cards = cardsOf(actions, d, newId, heard);
  return cards.some((c) => c.kind === 'open_page') ? cards.filter((c) => c.kind !== 'help') : cards;
}

function cardsOf(actions: readonly Action[], d: PlanData, newId: () => string, said: string): CardModel[] {
  const cards: CardModel[] = [];
  for (const action of actions) {
    const id = newId();
    if (isAskTool(action.tool)) {
      const result = answerAction(action, d);
      if (!result) continue;
      cards.push(result.kind === 'help' ? { kind: 'help', id, question: result.question } : { kind: 'answer', id, action, result });
      continue;
    }
    switch (action.tool) {
      case 'draft_workout_plan':
        cards.push(writerCard(action, d, newId, id));
        continue;
      case 'draft_diet_plan':
        cards.push({ kind: 'plan_writer', id, what: 'diet' });
        continue;
      case 'ask_back':
        cards.push({ kind: 'ask_back', id, question: action.input.question, options: action.input.options.filter((o) => o.trim()).slice(0, 6) });
        continue;
      case 'open_page': {
        const page = pageById(action.input.page);
        const path = page ? pagePath(page.id) : null;
        cards.push({ kind: 'open_page', id, why: action.input.why, steps: action.input.steps.filter((s) => s.trim()).slice(0, 6), path, name: page?.name ?? '' });
        continue;
      }
      case 'cannot_do':
        cards.push({ kind: 'cannot', id, reason: action.input.reason });
        continue;
      default:
        break;
    }
    if (!isDraftTool(action.tool)) continue;
    const requestId = newId();
    const result = planAction(action, d, requestId, null, said);
    if (!result) continue;
    const message: MessageState | null =
      action.tool === 'draft_message'
        ? {
            words: { title_en: action.input.title_en, body_en: action.input.body_en, title_hi: action.input.title_hi, body_hi: action.input.body_hi },
            lang: startLang(action, d),
            edited: false,
            rewrites: 0,
          }
        : null;
    cards.push({ kind: 'draft', id, action, taskId: newId(), requestId, result, status: 'open', outcome: null, steps: [], message, said });
  }
  return cards;
}

/** A member picked on a card ("Which Rahul?"): the same action again, for that member. PURE. */
export function chooseOnCard(card: CardModel, chosenId: string, d: PlanData): CardModel {
  if (card.kind === 'answer') {
    const result = answerAction(card.action, d, chosenId);
    return result && result.kind !== 'help' ? { ...card, result } : card;
  }
  if (card.kind === 'draft') {
    const result = planAction(card.action, d, card.requestId, chosenId, card.said);
    return result ? { ...card, result } : card;
  }
  if (card.kind === 'plan_writer' && card.what === 'workout') {
    const v = d.views.find((x) => x.member.id === chosenId);
    return v ? { ...card, memberId: v.member.id, options: [] } : card;
  }
  return card;
}

/**
 * The card of an answer's own button ("Renew Asha"): for exactly that member and that plan. No AI. PURE.
 * None when the member is not on the list any more (archived after the answer): never another person of that name.
 */
export function startedCards(start: StartCard, d: PlanData, newId: () => string, said: string): CardModel[] {
  if (!d.views.some((v) => v.member.id === start.memberId && !v.member.archived)) return [];
  return cardsFor([start.action], d, newId, said).map((c) => {
    const card = chooseOnCard(c, start.memberId, d);
    if (!start.membershipId || card.kind !== 'draft' || card.result.kind !== 'draft' || card.result.draft.tool !== 'record_payment') return card;
    // checkDraft says it when nothing is owed for this plan now.
    return { ...card, result: { ...card.result, draft: { ...card.result.draft, membershipId: start.membershipId } } };
  });
}

/** A double tap on such a button: its card stands at the end of the talk and waits for the owner. */
export function startedAlready(key: string, start: StartCard, said: string): boolean {
  const end = turnsKey === key ? turns.at(-1) : undefined;
  if (!end || end.request !== said) return false;
  return end.cards.some((c) => {
    if (c.kind !== 'draft' || c.result.kind !== 'draft' || (c.status !== 'open' && c.status !== 'saving')) return false;
    const dr = c.result.draft;
    if (dr.tool === 'renew') return start.action.tool === 'renew' && dr.memberId === start.memberId;
    return dr.tool === 'record_payment' && start.action.tool === 'record_payment' && dr.memberId === start.memberId && dr.membershipId === start.membershipId;
  });
}

/** A message card in another language, or with new words: the draft's title and body made again. PURE. */
export function withMessage(card: Extract<CardModel, { kind: 'draft' }>, next: MessageState, d: PlanData): Extract<CardModel, { kind: 'draft' }> {
  if (card.action.tool !== 'draft_message' || card.result.kind !== 'draft' || card.result.draft.tool !== 'draft_message') return card;
  // R-501: never Hindi or Both on the chip while the words are English only.
  const shown = { ...next, lang: shownLang(next.lang, next.words) };
  // R-514: the day line follows the day on the card (he can change it there).
  const { title, body } = messageWords({ ...card.action.input, ...shown.words, lang: shown.lang }, d.gymLang, { day: card.result.draft.day, today: d.today });
  return { ...card, message: shown, result: { kind: 'draft', draft: { ...card.result.draft, title, body } } };
}

/** R-501: the words under the language chips on a message card with no Hindi words (null: nothing to say). */
export const LANG_WORDS = {
  free: 'To send it in Hindi, tap Hindi or Both. The AI writes the Hindi words first, for free.',
  writing: 'Writing the Hindi words…',
  // Fresh eyes (14 Nov 2026): "Try again" pointed at no button. It says what Send does now, and the button is beside it.
  failed: 'The Hindi words could not be written. The message will go in English only, unless you try again.',
  retry: 'Try Hindi again',
  // R-1391: he changed one language by hand, and the other one goes out too.
  oldHindi: 'You changed only the English words. The Hindi words are still the old ones. Read them before you send.',
  oldEnglish: 'You changed only the Hindi words. The English words are still the old ones. Read them before you send.',
  cap: 'This message was changed 5 times, so Hindi cannot be added here. Ask the AI Assistant again for the message in Hindi.',
} as const;

/** The note under the language chips: why Hindi or Both does what it does. PURE. */
export function langNote(card: Extract<CardModel, { kind: 'draft' }>): string | null {
  const msg = card.message;
  if (!msg) return null;
  if (msg.writing && card.status === 'saving') return LANG_WORDS.writing;
  const draft = card.result.kind === 'draft' && card.result.draft.tool === 'draft_message' ? card.result.draft : null;
  const old = draft && card.status === 'open' ? staleLang(card, editedWords(card, draft)) : null;
  // Only when the old words go out: the message is in both languages, or in the old one.
  if (old && (msg.lang === 'both' || msg.lang === old)) return old === 'hi' ? LANG_WORDS.oldHindi : LANG_WORDS.oldEnglish;
  if (msg.words.body_hi.trim()) return null;
  return msg.rewrites >= MAX_REWRITES ? LANG_WORDS.cap : LANG_WORDS.free;
}

/**
 * The card after a rewrite came back. `want`: the language he tapped (Hindi or Both) when the rewrite was for it.
 * The chip moves only when the Hindi words really came; otherwise it stays on English and the card says so. PURE.
 */
export function afterRewrite(msg: MessageState, words: MessageWords, how: string, want?: 'hi' | 'both'): { next: MessageState; outcome: Line | null } {
  const hindi = Boolean(words.body_hi.trim());
  const lang = want ? (hindi ? want : msg.lang) : msg.lang === 'en' && hindi && how.includes('Hindi') ? 'both' : msg.lang;
  const missed = want && !hindi ? want : undefined;
  const next: MessageState = { words, lang: shownLang(lang, words), edited: false, rewrites: msg.rewrites + 1, writing: undefined, missed };
  return { next, outcome: missed ? line(LANG_WORDS.failed) : null };
}

/** A draft changed by hand on its card. PURE. */
export function withDraft(card: Extract<CardModel, { kind: 'draft' }>, draft: Draft): Extract<CardModel, { kind: 'draft' }> {
  return { ...card, result: { kind: 'draft', draft } };
}

/** A card's main button: what it does, and its price (R-471: each card shows its own price). */
export interface ConfirmWords {
  action: Line;
  /** Null: no price on it ("Ask MettleUp for credits": buying in the panel is not built). */
  credits: number | null;
  /** Not enough credits: the button opens the packs instead. */
  needCredits: boolean;
}

/** "15 Nov, 8:00 am" for a send time 'YYYY-MM-DDTHH:mm' (India time, as typed); null when it is not one. PURE. */
export function sendAtWords(sendAt: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(sendAt);
  const day = m ? dayMonth(m[1] as DateISO, 'en') : null;
  if (!m || !day) return null;
  const h = Number(m[2]);
  return `${day}, ${h % 12 || 12}:${m[3]} ${h < 12 ? 'am' : 'pm'}`;
}

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Fresh eyes (14 Nov 2026): the date boxes show the computer's own format (mm/dd/yyyy in many browsers), so the card says
 * the day in words beside them. "Sun, 18 Oct" for 'YYYY-MM-DD'; with a time ('YYYY-MM-DDTHH:mm'),
 * "Sun, 18 Oct, 8:00 am". Null when it is not a real day. PURE.
 */
export function dayInWords(value: string): string | null {
  const day = value.slice(0, 10) as DateISO;
  const dm = dayMonth(day, 'en');
  if (!dm) return null;
  const words = `${SHORT_WEEKDAYS[weekdayOf(day)]}, ${dm}`;
  if (value.length === 10) return words;
  const at = sendAtWords(value);
  return at ? `${SHORT_WEEKDAYS[weekdayOf(day)]}, ${at}` : null;
}

/**
 * The words on a card's main button. `appCount`: members a message reaches in the app (null = not known). R-514 (owner,
 * 14 Nov 2026): a message's button says WHEN it goes: "Send now to 1 member" or "Send on 15 Nov, 8:00 am to 1 member".
 * PURE.
 */
export function confirmWords(draft: Draft, appCount: number | null, balance: number | null): ConfirmWords {
  if (balance !== null && balance < draft.credits) return { action: line('Ask MettleUp for credits'), credits: null, needCredits: true };
  if (draft.tool !== 'draft_message') return { action: line(SAVE_WORDS[draft.tool]), credits: draft.credits, needCredits: false };
  const when = draft.sendAt ? sendAtWords(draft.sendAt) : null;
  const action = when
    ? appCount === null
      ? line('Send on {when}', { when })
      : appCount === 1
        ? line('Send on {when} to 1 member', { when })
        : oneOrMany(appCount, line('Send on {when} to 1 member', { when }), line('Send on {when} to {n} members', { when, n: appCount }))
    : appCount === null
      ? line('Send now')
      : appCount === 1
        ? line('Send now to 1 member')
        : oneOrMany(appCount, line('Send now to 1 member'), line('Send now to {n} members', { n: appCount }));
  return { action, credits: draft.credits, needCredits: false };
}

export const SAVE_WORDS: Record<Exclude<Draft['tool'], 'draft_message'>, string> = {
  add_member: 'Add member',
  renew: 'Save renewal',
  record_payment: 'Save payment',
  extend: 'Extend plan',
  add_enquiry: 'Save enquiry',
  add_expense: 'Save expense',
  draft_workout_plan: 'Save workout plan',
  draft_diet_plan: 'Save diet plan',
};

/** The title on a change or message card. */
export const CARD_TITLE: Record<Draft['tool'], string> = {
  draft_message: 'Message to your members',
  add_member: 'Add a new member',
  renew: 'Renew a plan',
  record_payment: 'Record a payment',
  extend: 'Extend a plan',
  add_enquiry: 'Save an enquiry',
  add_expense: 'Save an expense',
  draft_workout_plan: 'Workout plan',
  draft_diet_plan: 'Diet plan',
};

// ------------------------------------------------------------------ the turns, kept in memory per panel

let turnsKey: string | null = null;
let turns: Turn[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** This panel's turns, oldest first. */
export function useTurns(key: string | null): Turn[] {
  const list = useSyncExternalStore(subscribe, () => turns, () => turns);
  return key !== null && turnsKey === key ? list : EMPTY;
}
const EMPTY: Turn[] = [];

export function addTurn(key: string, turn: Turn): void {
  if (turnsKey !== key) {
    turnsKey = key;
    turns = [];
  }
  // A long conversation keeps the latest 30 turns (the history keeps every task on the server).
  turns = [...turns, turn].slice(-30);
  emit();
}

export function updateTurn(id: string, change: (t: Turn) => Turn): void {
  turns = turns.map((t) => (t.id === id ? change(t) : t));
  emit();
}

export function updateCard(turnId: string, cardId: string, change: (c: CardModel) => CardModel): void {
  updateTurn(turnId, (t) => ({ ...t, cards: t.cards.map((c) => (c.id === cardId ? change(c) : c)) }));
}

/** R-1391 (C-35): what he typed in the ask box and did not send. In memory only, for each branch, like the turns. */
const typed = new Map<string, string>();

export const typedText = (key: string): string => typed.get(key) ?? '';

export function keepTyped(key: string, text: string): void {
  if (text) typed.set(key, text);
  else typed.delete(key);
}

/** What he said and did not send, after what stands in the box already. PURE. */
export const withHeard = (text: string, heard: string, max = 600): string => [text.trim(), heard.trim()].filter(Boolean).join(' ').slice(0, max);

/** Start again (the "New chat" button). */
export function clearTurns(): void {
  turns = [];
  emit();
}
