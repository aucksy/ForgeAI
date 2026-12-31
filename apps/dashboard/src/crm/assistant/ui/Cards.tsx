/**
 * F201: the assistant's cards (03-design §6; canvas boards 3, 4 and 5): an Answer to a question, a Message to
 * send, a Change to save, a question back (AskBack), and "I can't do that" (Cannot, with the page to open).
 *
 * Every message or change card is ONE task with its OWN button and price (R-471). The price is on the button
 * before the tap. With too few credits the draft still shows and the button says "Ask MettleUp for credits" and opens
 * the packs. Nothing is sent or saved until the owner taps that card's own button.
 *
 * The workout plan writer (R-471): goal, level and days a week from what the AI heard, and "Write the plan" (free).
 * The written plan opens in the Workout plans builder; its Save carries the 3-credit price. Diet plans are not
 * written yet: that card says so plainly and never mentions credits.
 */
import { oneOrMany } from '../../logic/plural';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { dialMobileInput } from '@forgeai/theme';

import { t } from '../../lang/lang';
import { addDays, formatDayShort, isValidDateISO } from '../../logic/dates';
import { categoryLabel, EXPENSE_CATEGORIES } from '../../logic/expenses';
import { formatINR, paiseToRupees, readTypedRupees } from '../../logic/money';
import { methodLabel, methodOptions } from '../../logic/payments';
import { endDateForPlan, oldDuesOf, oldDueTotalP } from '../../logic/membership';
import { queueList } from '../../logic/sendQueue';
import type { MessageKind } from '../../shop/messages';
import type { ExpenseCategory, MemberView, PaymentMethod, Plan } from '../../types';
import { Button, SelectField, TextField, color, font, radius, space } from '../../ui/kit';
import type { AnswerRow, FollowUp, StartCard } from '../answer';
import { PAGES, type Line } from '../catalogue';
import { CARD_TITLE, LANG_WORDS, MAX_REWRITES, chooseOnCard, confirmWords, dayInWords, langNote, pickLang, updateCard, withDay, withDraft, withMessage, type CardModel, type MessageState } from '../conversation';
import type { MessageWords } from '../api';
import { UNREAD_AMOUNT, UNREAD_AMOUNT_WORDS, checkDraft, messageReach, needsDay, pickedPlan, type Draft, type MessageDraftA, type PlanData } from '../plan';
import { GOAL_WORDS, LEVEL_WORDS, PLAN_DAYS, PLAN_FOCUS_MAX, PLAN_GOALS, PLAN_LEVELS, exerciseCount, type PlanGoal, type PlanLevel } from '../planWriter';
import type { WorkoutWriterCard } from '../conversation';
import { WorkoutPlanSheet } from '../../ui/screens/WorkoutPlans';
import type { WorkoutPlanDraft } from '../../types';
import { CardFrame, CardHead, Chip, body, quiet, say } from './parts';
import { MAX_CHOICES } from '../match';
import { DayField } from '../../ui/DayField';
import { startHelpWith } from '../../ui/helpDraft';
import { HeldMoneyLine, HeldMoneyMark, RefusedMemberNote } from '../../ui/offline';
import { normalizePhone } from '../../logic/members';

type DraftCard = Extract<CardModel, { kind: 'draft' }>;

/** What a card may do outside itself (the screen that shows the conversation provides them). */
export interface CardControls {
  balance: number | null;
  /** Ask the assistant this sentence (a follow-up button, an AskBack answer). */
  ask: (text: string) => void;
  /** An answer's own button whose card needs no AI. */
  start: (request: string, start: StartCard) => void;
  /** Open a page of the panel. */
  go: (path: string) => void;
  /** Send or save this card (its own task). */
  confirm: (turnId: string, card: DraftCard) => void;
  /** Ask the AI to change a message's words. R-501 `want`: Hindi or Both tapped on a message with no Hindi words; the AI writes them from `words`. */
  rewrite: (turnId: string, card: DraftCard, how: string, want?: { lang: 'hi' | 'both'; words: MessageWords }) => void;
  openCredits: () => void;
  /** The WhatsApp one-by-one list for members without the app. */
  openQueue: (people: readonly MemberView[], words: Pick<MessageDraftA, 'title' | 'body'>, messageId?: string) => void;
  /** The AI writes the workout plan (free). */
  writePlan: (turnId: string, card: WorkoutWriterCard) => void;
  /** Save the written plan from the builder (3 credits). Null = saved; else the words to show in the builder. */
  savePlan: (turnId: string, card: WorkoutWriterCard, plan: WorkoutPlanDraft) => Promise<string | null>;
}

export function CardView({ turnId, card, data, ctl }: { turnId: string; card: CardModel; data: PlanData; ctl: CardControls }) {
  switch (card.kind) {
    case 'answer':
      return <AnswerView turnId={turnId} card={card} data={data} ctl={ctl} />;
    case 'draft':
      return <DraftView turnId={turnId} card={card} data={data} ctl={ctl} />;
    case 'ask_back':
      return (
        <CardFrame label={t('A question back')}>
          <div style={{ padding: space.lg, display: 'grid', gap: space.md }}>
            <p style={{ ...body, fontWeight: 700 }}>{card.question}</p>
            {card.options.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
                {card.options.map((o) => (
                  <Chip key={o} onClick={() => ctl.ask(o)}>
                    {o}
                  </Chip>
                ))}
              </div>
            ) : (
              <p style={quiet}>{t('Type your answer in the box below.')}</p>
            )}
          </div>
        </CardFrame>
      );
    case 'open_page':
      return (
        <CardFrame label={t('Where to do it')}>
          <div style={{ padding: space.lg, display: 'grid', gap: space.md }}>
            {card.why ? <p style={body}>{card.why}</p> : null}
            {card.steps.length > 0 ? (
              <ol style={{ ...body, margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
                {card.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            ) : null}
            {card.path ? (
              <>
                <Button variant="ghost" onClick={() => ctl.go(card.path!)}>
                  {t('Open {page}', { page: t(card.name) })}
                </Button>
              </>
            ) : null}
            <p style={quiet}>{t('Free. This never uses credits.')}</p>
          </div>
        </CardFrame>
      );
    case 'cannot':
      return (
        <CardFrame label={t('Something the assistant cannot do')}>
          <div style={{ padding: space.lg, display: 'grid', gap: space.md }}>
            <p style={body}>{card.reason || t('The assistant cannot do this.')}</p>
            <Button variant="ghost" onClick={() => ctl.go('/feedback')}>
              {t('Open {page}', { page: t('Help and feedback') })}
            </Button>
          </div>
        </CardFrame>
      );
    case 'plan_writer':
      if (card.what === 'workout') return <PlanWriterView turnId={turnId} card={card} data={data} ctl={ctl} />;
      return (
        <CardFrame label={t('Diet plans')}>
          <CardHead title={t('Diet plans')} />
          <div style={{ padding: space.lg, display: 'grid', gap: space.md }}>
            <p style={body}>{t('The AI Assistant cannot write diet plans yet. Make one in Diet plans: start from a ready plan and change it for the member.')}</p>
            <Button variant="ghost" onClick={() => ctl.go('/diet')}>
              {t('Open {page}', { page: t('Diet plans') })}
            </Button>
          </div>
        </CardFrame>
      );
    case 'help':
      return (
        <CardFrame label={t('A how-to question')}>
          <div style={{ padding: space.lg, display: 'grid', gap: space.md }}>
            <p style={body}>{t('This is a how-to question. Help and feedback answers it, step by step.')}</p>
            <Button
              variant="ghost"
              data-testid="assistant-ask-help"
              onClick={() => {
                startHelpWith(card.question);
                ctl.go('/feedback');
              }}
            >
              {t('Open {page}', { page: t('Help and feedback') })}
            </Button>
          </div>
        </CardFrame>
      );
  }
}

// ------------------------------------------------------------------ the workout plan writer (R-471)

/** The plan's price (03-design §3, the catalogue's price for a plan), shown on the card and on Save. */
const PLAN_CREDITS = 3;

/** The words on the builder's Save: the price, or "Ask MettleUp for credits" when there are too few. PURE. */
export function planSaveWords(balance: number | null, credits: number = PLAN_CREDITS): { label: Line; needCredits: boolean } {
  if (balance !== null && balance < credits) return { label: { text: 'Ask MettleUp for credits' }, needCredits: true };
  return { label: { text: 'Save plan · {credits} credits', vars: { credits } }, needCredits: false };
}

/** R-894: "1 day, 4 exercises." — never "1 days" (each part picks its own singular or plural). */
function planSize(days: number, exercises: number): string {
  return `${oneOrMany(days, t('1 day'), t('{n} days', { n: days }))}, ${oneOrMany(exercises, t('1 exercise'), t('{n} exercises', { n: exercises }))}.`;
}

function PlanWriterView({ turnId, card, data, ctl }: { turnId: string; card: WorkoutWriterCard; data: PlanData; ctl: CardControls }) {
  const title = t('Workout plan');
  const set = (patch: Partial<WorkoutWriterCard>) => updateCard(turnId, card.id, (c) => (c.kind === 'plan_writer' && c.what === 'workout' ? { ...c, ...patch } : c));
  const setAsk = (patch: Partial<WorkoutWriterCard['ask']>) => set({ ask: { ...card.ask, ...patch } });
  const member = card.memberId ? data.allViews.find((v) => v.member.id === card.memberId)?.member ?? null : null;
  const busy = card.status === 'writing' || card.status === 'saving';
  const save = planSaveWords(ctl.balance);

  if (card.status === 'done') {
    return (
      <CardFrame label={title}>
        <CardHead title={title} />
        <div role="status" style={{ padding: space.lg, display: 'grid', gap: space.md }}>
          <p style={{ ...body, color: color.goodText, fontWeight: 700 }}>{card.outcome ? say(card.outcome) : t('Done.')}</p>
          <Button variant="ghost" onClick={() => ctl.go('/workouts')}>
            {t('Open {page}', { page: t('Workout plans') })}
          </Button>
        </div>
      </CardFrame>
    );
  }

  return (
    <CardFrame label={title}>
      <CardHead title={title} />
      {card.options.length > 0 && !card.memberId ? (
        <Chooser typed={card.memberTyped} options={card.options} onPick={(id) => updateCard(turnId, card.id, (c) => chooseOnCard(c, id, data))} />
      ) : null}
      <div style={{ padding: `${space.sm}px ${space.lg}px ${space.lg}px`, display: 'grid', gap: space.sm }}>
        <dl style={{ margin: 0 }}>
          <Row label={t('For')}>
            <b>{member ? member.fullName : t('Nobody yet')}</b>
          </Row>
        </dl>
        {!member && card.memberTyped && card.options.length === 0 ? (
          <p style={quiet}>{t('Nobody called “{name}” is on your members list. You can pick members in the plan before you save it.', { name: card.memberTyped })}</p>
        ) : null}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: `0 ${space.md}px` }}>
          <SelectField
            label={t('Goal')}
            value={card.ask.goal}
            onChange={(v) => setAsk({ goal: v as PlanGoal })}
            options={PLAN_GOALS.map((g) => ({ value: g, label: t(GOAL_WORDS[g]) }))}
          />
          <SelectField
            label={t('Level')}
            value={card.ask.level}
            onChange={(v) => setAsk({ level: v as PlanLevel })}
            options={PLAN_LEVELS.map((l) => ({ value: l, label: t(LEVEL_WORDS[l]) }))}
          />
          <SelectField
            label={t('Days a week')}
            value={String(card.ask.days)}
            onChange={(v) => setAsk({ days: Number(v) })}
            options={PLAN_DAYS.map((n) => ({ value: String(n), label: String(n) }))}
          />
        </div>
        <TextField
          label={t('Anything to keep in mind (optional)')}
          value={card.ask.focus}
          onChange={(v) => setAsk({ focus: v.slice(0, PLAN_FOCUS_MAX) })}
          placeholder={t('Knee pain, no running')}
        />
        {card.plan ? (
          <div style={{ display: 'grid', gap: 4, marginTop: space.sm, padding: 12, borderRadius: 12, background: color.surfaceSunken }}>
            <b style={{ fontFamily: font.body, fontSize: 15, color: color.ink, overflowWrap: 'anywhere' }}>{card.plan.name}</b>
            <span style={quiet}>{card.summary || planSize(card.plan.routines.length, exerciseCount(card.plan))}</span>
          </div>
        ) : null}
        {card.outcome ? (
          <p role="status" style={{ ...body, color: color.warning, fontWeight: 700 }}>
            {say(card.outcome)}
          </p>
        ) : null}
        {card.status === 'writing' ? (
          <p role="status" style={quiet}>
            {t('The AI is writing the plan from your gym’s exercises. This takes up to a minute.')}
          </p>
        ) : null}
        <div style={{ display: 'grid', gap: space.sm, marginTop: space.sm }}>
          {card.plan ? (
            <Button full wrap disabled={busy} onClick={() => set({ editing: true })}>
              {t('Open the plan')}
            </Button>
          ) : null}
          <Button full wrap needsInternet variant={card.plan ? 'ghost' : undefined} disabled={busy} onClick={() => ctl.writePlan(turnId, card)}>
            {card.status === 'writing' ? t('Writing…') : card.plan ? t('Write it again') : t('Write the plan')}
          </Button>
        </div>
        <p style={quiet}>{t('Writing the plan is free. Saving it uses {n} credits.', { n: PLAN_CREDITS })}</p>
      </div>
      {card.editing && card.plan ? (
        <WorkoutPlanSheet
          key={card.requestId}
          initial={card.plan}
          title={t('Workout plan by the AI')}
          intro={
            <p style={{ ...quiet, color: color.inkSecondary }}>
              {card.summary ? `${card.summary} ` : ''}
              {t('Check it, change anything you like, then save. Nothing goes to members before you save.')}
            </p>
          }
          saveLabel={say(save.label)}
          forMember={member ? { id: member.id, name: member.fullName } : undefined}
          onClose={() => set({ editing: false })}
          onChange={(plan) => updateCard(turnId, card.id, (c) => (c.kind === 'plan_writer' && c.what === 'workout' && c.status !== 'done' ? { ...c, plan } : c))}
          saveInstead={async (plan) => {
            if (save.needCredits) {
              set({ editing: false });
              ctl.openCredits();
              return null;
            }
            return ctl.savePlan(turnId, card, plan);
          }}
        />
      ) : null}
    </CardFrame>
  );
}

// ------------------------------------------------------------------ answers

function AnswerView({ turnId, card, data, ctl }: { turnId: string; card: Extract<CardModel, { kind: 'answer' }>; data: PlanData; ctl: CardControls }) {
  const r = card.result;
  if (r.kind === 'choose') {
    return (
      <CardFrame label={t('Which member?')}>
        <Chooser typed={r.typed} options={r.options} onPick={(id) => updateCard(turnId, card.id, (c) => chooseOnCard(c, id, data))} />
      </CardFrame>
    );
  }
  if (r.kind === 'not_found') {
    return (
      <CardFrame label={t('No member found')}>
        <NotFound typed={r.typed} followUps={r.followUps} ctl={ctl} />
      </CardFrame>
    );
  }
  if (r.kind !== 'card') return null;
  const a = r.card;
  const more = a.total > a.rows.length;
  return (
    <CardFrame label={say(a.headline)}>
      <div style={{ padding: `${space.lg}px ${space.lg}px ${space.md}px` }}>
        {a.number !== null ? (
          <>
            <p style={{ margin: '0 0 4px', fontFamily: font.body, fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: color.inkMuted }}>{say(a.headline)}</p>
            <p style={{ margin: 0, fontFamily: font.display, fontSize: 30, fontWeight: 700, color: color.ink, fontVariantNumeric: 'tabular-nums' }}>{a.number}</p>
          </>
        ) : (
          <p style={{ ...body, fontWeight: 800, fontSize: 16 }}>{say(a.headline)}</p>
        )}
      </div>
      {a.rows.length > 0 ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: `0 ${space.lg}px` }}>
          {a.rows.map((row) => (
            <AnswerRowView key={row.key} row={row} ctl={ctl} />
          ))}
        </ul>
      ) : a.number === null ? (
        <p style={{ ...quiet, padding: `0 ${space.lg}px ${space.md}px` }}>{t('Nobody right now.')}</p>
      ) : null}
      <div style={{ padding: `${space.md}px ${space.lg}px ${space.lg}px`, display: 'grid', gap: 10, borderTop: `1px solid ${color.border}` }}>
        {a.seeAll ? (
          <button type="button" onClick={() => ctl.go(a.seeAll!.path)} style={linkButton}>
            {more ? t('See all {n} in {page}', { n: a.total, page: t(pageName(a.seeAll.path)) }) : t('Open {page}', { page: t(pageName(a.seeAll.path)) })}
          </button>
        ) : null}
        {a.followUps.length > 0 ? <FollowUps list={a.followUps} ctl={ctl} /> : null}
        <p style={quiet}>{t('Free. Questions never use credits.')}</p>
      </div>
    </CardFrame>
  );
}

const linkButton = {
  appearance: 'none',
  background: 'transparent',
  border: 'none',
  padding: 0,
  minHeight: 32,
  textAlign: 'left',
  fontFamily: font.body,
  fontWeight: 700,
  fontSize: 14,
  color: color.accentBright,
  cursor: 'pointer',
} as const;

function AnswerRowView({ row, ctl }: { row: AnswerRow; ctl: CardControls }) {
  const inner = (
    <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
      <b style={{ fontFamily: font.body, fontWeight: 700, fontSize: 15, color: color.ink, overflowWrap: 'anywhere' }}>{row.label}</b>
      {row.detail ? <span style={{ fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>{say(row.detail)}</span> : null}
      {row.memberId ? <HeldMoneyMark memberId={row.memberId} /> : null}
    </span>
  );
  return (
    <li style={{ borderTop: `1px solid ${color.border}`, padding: '10px 0' }}>
      {row.memberId ? (
        <button
          type="button"
          onClick={() => ctl.go(`/members/${row.memberId}`)}
          style={{ appearance: 'none', background: 'transparent', border: 'none', padding: 0, width: '100%', textAlign: 'left', cursor: 'pointer', minHeight: 36 }}
        >
          {inner}
        </button>
      ) : (
        inner
      )}
    </li>
  );
}

function FollowUps({ list, ctl }: { list: readonly FollowUp[]; ctl: CardControls }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: list.length > 1 ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 10 }}>
      {list.map((f, i) => (
        <Button key={`${f.label.text}-${i}`} data-testid={`answer-button-${i}`} variant={i === 0 ? 'primary' : 'ghost'} wrap full onClick={() => (!('request' in f) ? ctl.go(f.path) : f.start ? ctl.start(f.request, f.start) : ctl.ask(f.request))}>
          {say(f.label)}
        </Button>
      ))}
    </div>
  );
}

function Chooser({ typed, options, onPick }: { typed: string; options: readonly AnswerRow[]; onPick: (memberId: string) => void }) {
  // C-56: never a count of 5 when more people have this name; one tap shows the rest.
  const [all, setAll] = useState(false);
  const shown = all ? options : options.slice(0, MAX_CHOICES);
  return (
    <div style={{ padding: space.lg, display: 'grid', gap: space.md }}>
      <p style={{ ...body, fontWeight: 700 }}>{t('{n} members are called {name}. Which one?', { n: options.length, name: typed })}</p>
      <div style={{ display: 'grid', gap: space.sm }}>
        {shown.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => onPick(o.memberId ?? o.key)}
            style={{
              appearance: 'none',
              display: 'grid',
              gap: 2,
              textAlign: 'left',
              minHeight: 48,
              padding: '10px 12px',
              borderRadius: 12,
              border: `1px solid ${color.borderStrong}`,
              background: 'transparent',
              cursor: 'pointer',
            }}
          >
            <b style={{ fontFamily: font.body, fontSize: 15, color: color.ink }}>{o.label}</b>
            {o.detail ? <span style={{ fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>{say(o.detail)}</span> : null}
          </button>
        ))}
        {shown.length < options.length ? (
          <Button data-testid="chooser-all" variant="ghost" wrap full onClick={() => setAll(true)}>
            {t('Show all {n}', { n: options.length })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function NotFound({ typed, followUps, ctl }: { typed: string; followUps: readonly FollowUp[]; ctl: CardControls }) {
  return (
    <div style={{ padding: space.lg, display: 'grid', gap: space.md }}>
      <p style={body}>{t('Nobody called “{name}” is on your members list.', { name: typed })}</p>
      {followUps.length > 0 ? <FollowUps list={followUps} ctl={ctl} /> : null}
    </div>
  );
}

// ------------------------------------------------------------------ drafts: messages and changes

function DraftView({ turnId, card, data, ctl }: { turnId: string; card: DraftCard; data: PlanData; ctl: CardControls }) {
  const title = t(CARD_TITLE[card.action.tool as Draft['tool']] ?? 'Task');
  const r = card.result;
  if (r.kind === 'choose') {
    return (
      <CardFrame label={title}>
        <CardHead title={title} />
        <Chooser typed={r.typed} options={r.options} onPick={(id) => updateCard(turnId, card.id, (c) => chooseOnCard(c, id, data))} />
      </CardFrame>
    );
  }
  if (r.kind === 'not_found') {
    return (
      <CardFrame label={title}>
        <CardHead title={title} />
        <NotFound typed={r.typed} followUps={r.followUps} ctl={ctl} />
      </CardFrame>
    );
  }
  const dr = r.draft;
  if (card.status === 'done' || card.status === 'cancelled') return <DoneView card={card} dr={dr} data={data} title={title} ctl={ctl} />;
  return dr.tool === 'draft_message' ? (
    <MessageView turnId={turnId} card={card} dr={dr} data={data} ctl={ctl} />
  ) : (
    <ChangeView turnId={turnId} card={card} dr={dr} data={data} ctl={ctl} title={title} />
  );
}

function DoneView({ card, dr, data, title, ctl }: { card: DraftCard; dr: Draft; data: PlanData; title: string; ctl: CardControls }) {
  const step = card.steps[0];
  // A message went to the app: the members without it are one tap from WhatsApp, as on the Messages page.
  const reach = card.status === 'done' && dr.tool === 'draft_message' ? messageReach(dr, data) : null;
  // R-1253: a sent group message goes to those without the app when it was sent, also one who got the app since: the
  // server never shows it to them. The same people as in the Sent list (shop/messages.ts whatsAppLeft).
  const ids = step?.messageId ? step.withoutApp : undefined;
  const people = ids ? data.views.filter((v) => ids.includes(v.member.id)) : (reach?.whatsapp ?? []);
  const wa = reach ? queueList(people).people.length : 0;
  // R-1253: cancelled or taken back on the Messages page since: nothing on this card is true any more.
  const gone = step?.messageId !== undefined && (data.sent ?? []).some((m) => m.id === step.messageId && m.withdrawn);
  return (
    <CardFrame label={title}>
      <CardHead title={title} />
      <div role="status" style={{ padding: space.lg, display: 'grid', gap: space.md }}>
        {card.status === 'cancelled' ? (
          <p style={quiet}>{t('Cancelled. Nothing was sent or saved, and no credit was used.')}</p>
        ) : (
          <>
            {gone ? (
              <p style={body}>{t('This message was cancelled or taken back, so there is no WhatsApp button any more.')}</p>
            ) : (
              <p style={{ ...body, color: color.goodText, fontWeight: 700 }}>{card.outcome ? say(card.outcome) : t('Done.')}</p>
            )}
            {step?.path ? (
              <Button variant="ghost" onClick={() => ctl.go(step.path!)}>
                {t('Open {page}', { page: t(pageName(step.path)) })}
              </Button>
            ) : null}
            {reach && wa > 0 && !gone && dr.tool === 'draft_message' ? (
              <Button variant="ghost" full wrap data-testid="ai-sent-whatsapp" onClick={() => ctl.openQueue(people, dr, step?.messageId)}>
                {t('{n} without the app: send on WhatsApp', { n: wa })}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </CardFrame>
  );
}

/** The panel's own name for a page ("Dues", "Messages & offers"), from the catalogue's page list. */
export function pageName(path: string): string {
  const exact = PAGES.find((p) => p.path === path);
  if (exact) return exact.name;
  // R-687: a chip on a page (/enquiries/later) is that page. Code review 2 (finding 6): the most specific page that
  // holds the address, not the first one listed: /members/app/find/Vikram is "Joined in the app", not Members, and a
  // named part beats an :id on a tie.
  const have = path.split('/');
  let best: { name: string; parts: number; named: boolean } | null = null;
  for (const p of PAGES) {
    if (p.path === '/') continue;
    const want = p.path.split('/');
    const named = !p.path.includes(':');
    const holds =
      have.length >= want.length &&
      (named ? have.length > want.length : true) &&
      want.every((part, i) => (part.startsWith(':') ? (have[i] ?? '') !== '' : part === have[i]));
    if (!holds) continue;
    if (!best || want.length > best.parts || (want.length === best.parts && named && !best.named)) {
      best = { name: p.name, parts: want.length, named };
    }
  }
  return best ? best.name : 'the page';
}

/**
 * The card's problems (block the button) and warnings (said, the button still works). R-1201 `boxOpen`: the money box is
 * on the screen and says "This amount cannot be read" under itself, so it is not said here too; the button is blocked.
 */
function Checks({ dr, data, card, ctl, boxOpen = false }: { dr: Draft; data: PlanData; card: DraftCard; ctl: CardControls; boxOpen?: boolean }) {
  const { problems, warnings } = checkDraft(dr, data);
  // R-514: "Pick the day the gym is closed" shows under the day itself, not twice.
  const shown = problems.filter((p) => p.field !== 'day' && !(boxOpen && p.message.text === UNREAD_AMOUNT_WORDS));
  const memberId = 'memberId' in dr ? dr.memberId : null;
  return (
    <>
      {shown.map((p, i) => (
        <p key={`p${i}`} role="alert" style={{ ...quiet, color: color.criticalText, fontWeight: 700 }}>
          {say(p.message)}
        </p>
      ))}
      {/* R-1210: the line sends the owner to the member's page, so the way there is under it. */}
      {memberId && shown.some((p) => p.memberPage) ? (
        <Button variant="ghost" full wrap data-testid="assist-open-member" onClick={() => ctl.go(`/members/${memberId}`)}>
          {t('Open their page')}
        </Button>
      ) : null}
      {warnings.map((w, i) => (
        <p key={`w${i}`} style={{ margin: 0, padding: '10px 12px', borderRadius: 10, background: 'rgba(250,178,25,0.12)', color: color.warning, fontFamily: font.body, fontSize: 13, lineHeight: 1.45 }}>
          {say(w)}
        </p>
      ))}
      {/* R-501: "the Hindi words were not written" shows under the language chips instead, where he tapped. */}
      {card.outcome && card.status === 'open' && card.outcome.text !== LANG_WORDS.failed ? (
        <p role="alert" style={{ ...quiet, color: color.criticalText, fontWeight: 700 }}>
          {say(card.outcome)}
        </p>
      ) : null}
    </>
  );
}

function ConfirmButton({ turnId, card, dr, data, ctl, appCount }: { turnId: string; card: DraftCard; dr: Draft; data: PlanData; ctl: CardControls; appCount: number | null }) {
  const words = confirmWords(dr, appCount, ctl.balance);
  const blocked = checkDraft(dr, data).problems.length > 0;
  const label =
    words.credits === null
      ? say(words.action)
      : words.credits === 1
        ? t('{action} · 1 credit', { action: say(words.action) })
        : t('{action} · {credits} credits', { action: say(words.action), credits: words.credits });
  return (
    <Button
      full
      wrap
      needsInternet
      disabled={card.status === 'saving' || (!words.needCredits && blocked)}
      onClick={() => (words.needCredits ? ctl.openCredits() : ctl.confirm(turnId, card))}
    >
      {card.status === 'saving' ? t('Working…') : label}
    </Button>
  );
}

function CancelButton({ turnId, card }: { turnId: string; card: DraftCard }) {
  return (
    <Button variant="quiet" full disabled={card.status === 'saving'} onClick={() => updateCard(turnId, card.id, (c) => (c.kind === 'draft' ? { ...c, status: 'cancelled' } : c))}>
      {t('Cancel')}
    </Button>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '11px 0', borderBottom: `1px solid ${color.border}` }}>
      <dt style={{ fontFamily: font.body, fontSize: 14, color: color.inkMuted, flexShrink: 0 }}>{label}</dt>
      <dd style={{ margin: 0, textAlign: 'right', fontFamily: font.body, fontSize: 14, color: color.ink, minWidth: 0, overflowWrap: 'anywhere' }}>{children}</dd>
    </div>
  );
}

export const KIND_WORDS: Record<MessageKind, string> = {
  announcement: 'News',
  offer: 'Offer',
  event: 'Event',
  closed: 'Gym closed',
  timing: 'Timing change',
  reminder: 'Reminder',
};

function MessageView({ turnId, card, dr, data, ctl }: { turnId: string; card: DraftCard; dr: MessageDraftA; data: PlanData; ctl: CardControls }) {
  const [editing, setEditing] = useState(false);
  const msg = card.message;
  const reach = messageReach(dr, data);
  const wa = reach ? queueList(reach.whatsapp).people.length : 0;
  // In the app: everyone = every app member of the gym (the server sends to all of them); a group = its app members.
  const inApp = reach && data.appMembers ? (reach.everyone ? data.appMembers.length : (reach.appIds?.length ?? 0)) : null;
  const setMsg = (next: MessageState) => updateCard(turnId, card.id, (c) => (c.kind === 'draft' ? withMessage(c, next, data) : c));
  // R-501: Hindi or Both needs Hindi words. Without them the AI writes them first (free); the chip moves when they come.
  const pick = (l: MessageState['lang']) => {
    const p = pickLang(card, l, { title: dr.title, body: dr.body });
    if (p?.kind === 'switch') setMsg(p.next);
    else if (p?.kind === 'write') ctl.rewrite(turnId, card, p.how, { lang: p.lang, words: p.words });
  };
  const note = langNote(card);
  // R-501 fresh look: the failure line sat below the buttons, under the ask box on a phone; it shows where he tapped.
  const hindiFailed = card.status === 'open' && card.outcome?.text === LANG_WORDS.failed;
  // Fresh eyes (14 Nov 2026): the line said "Try again" with no button to press. The button sits under the line and
  // asks for the same language again (the "Add Hindi" rewrite). With no rewrites left, the card says why instead.
  const canRetry = hindiFailed && Boolean(msg) && (msg?.rewrites ?? MAX_REWRITES) < MAX_REWRITES;
  // Fresh eyes (14 Nov 2026): on a phone, Send sat under the ask box after the words changed. When a rewrite comes
  // back (Hindi written, Shorter...), the card brings Send up into view, clear of the ask box (scroll-margin below).
  const sendRow = useRef<HTMLDivElement>(null);
  const rewrites = msg?.rewrites ?? 0;
  const seenRewrites = useRef(rewrites);
  useEffect(() => {
    if (rewrites === seenRewrites.current) return;
    seenRewrites.current = rewrites;
    const el = sendRow.current;
    if (card.status !== 'open' || !el) return undefined;
    return keepClearOfAskBox(el);
  }, [rewrites, card.status]);
  // Fresh eyes (14 Nov 2026): when the card first appears, Send sat half under the ask box too (the page scrolls to
  // the card's top). Once, after that scroll has started, Send is brought fully into view as well.
  useEffect(() => {
    if (card.status !== 'open') return undefined;
    let stop: (() => void) | null = null;
    const wait = window.setTimeout(() => {
      // Only the newest request's card: older open cards (a page opened again) stay where they are.
      if (sendRow.current?.closest('[data-last-turn]')) stop = keepClearOfAskBox(sendRow.current);
    }, 50);
    return () => {
      window.clearTimeout(wait);
      stop?.();
    };
    // Only on the card's first showing: later moves are the rewrite effect's above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setWords = (title: string, bodyText: string) =>
    updateCard(turnId, card.id, (c) => (c.kind === 'draft' && c.result.kind === 'draft' && c.result.draft.tool === 'draft_message'
      ? { ...withDraft(c, { ...c.result.draft, title, body: bodyText }), message: c.message ? { ...c.message, edited: true } : null }
      : c));
  const gymName = data.snapshot.gym.name;
  return (
    <CardFrame label={t('Message to your members')}>
      <CardHead title={t('Message to your members')} />
      <dl style={{ margin: 0, padding: `4px ${space.lg}px` }}>
        <Row label={t('Who gets it')}>
          {reach ? (
            <>
              <b>{reach.everyone ? (reach.group.length === 1 ? t('Everyone · 1 member') : t('Everyone · {n} members', { n: reach.group.length })) : reach.group.length === 1 ? t('1 member') : t('{n} members', { n: reach.group.length })}</b>
              <br />
              <span style={{ color: color.inkSecondary }}>{inApp === null ? t('The app list could not load.') : inApp === 1 ? t('1 has the app') : t('{n} have the app', { n: inApp })}</span>
            </>
          ) : (
            t('This group could not be found.')
          )}
        </Row>
        <Row label={t('Type')}>
          <b>{t(KIND_WORDS[dr.kind])}</b>
        </Row>
        {needsDay(dr.kind) ? <DayRow turnId={turnId} card={card} dr={dr} data={data} /> : null}
        {msg ? (
          <Row label={t('Language')}>
            <span role="group" aria-label={t('Language')} style={{ display: 'inline-flex', gap: 4, padding: 3, borderRadius: 10, background: color.surfaceSunken }}>
              {(['en', 'hi', 'both'] as const).map((l) => (
                <LangChip key={l} on={msg.lang === l} onClick={() => pick(l)}>
                  {l === 'en' ? t('English') : l === 'hi' ? t('Hindi') : t('Both')}
                </LangChip>
              ))}
            </span>
          </Row>
        ) : null}
        {/* R-501: Hindi or Both on a message with no Hindi words writes them first; this says so, and when it works. */}
        {canRetry && msg?.missed ? (
          <div style={{ display: 'grid', gap: 8, justifyItems: 'start', margin: '8px 0 2px' }}>
            <div role="alert" style={{ ...quiet, color: color.criticalText, fontWeight: 700 }}>
              {t(LANG_WORDS.failed)}
            </div>
            <Button variant="ghost" needsInternet onClick={() => pick(msg.missed ?? 'both')}>
              {t(LANG_WORDS.retry)}
            </Button>
          </div>
        ) : hindiFailed ? (
          <div role="alert" style={{ ...quiet, margin: '8px 0 2px', color: color.criticalText, fontWeight: 700 }}>
            {t(msg && msg.rewrites >= MAX_REWRITES ? LANG_WORDS.cap : LANG_WORDS.failed)}
          </div>
        ) : note ? (
          <div role={msg?.writing ? 'status' : undefined} style={{ ...quiet, margin: '8px 0 2px' }}>
            {t(note)}
          </div>
        ) : null}
        <WhenRow turnId={turnId} card={card} dr={dr} today={data.today} />
      </dl>
      <div style={{ margin: `${space.sm}px ${space.lg}px 0`, padding: 14, borderRadius: 14, background: '#F4F5F7', color: '#14161C', border: '1px solid rgba(20,22,28,0.12)' }}>
        <p style={{ margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 8, fontFamily: font.body, fontSize: 12, color: '#464D5B', fontWeight: 700 }}>
          <span aria-hidden style={{ width: 20, height: 20, borderRadius: 6, background: '#14161C', color: '#FF7A3B', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 800 }}>
            {initialsOf(gymName)}
          </span>
          {t('{gym} · how members see it', { gym: gymName })}
        </p>
        <p style={{ margin: '0 0 6px', fontFamily: font.body, fontSize: 16, fontWeight: 800, overflowWrap: 'anywhere' }}>{dr.title || t('(no title yet)')}</p>
        <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{dr.body || t('(no words yet)')}</p>
      </div>
      {/* R-1391: no typing while the AI writes, because its answer takes the place of the words. */}
      {editing && card.status !== 'saving' ? (
        <div style={{ padding: `0 ${space.lg}px` }}>
          <TextField label={t('Title')} value={dr.title} onChange={(v) => setWords(v, dr.body)} />
          <TextField label={t('Message')} value={dr.body} multiline onChange={(v) => setWords(dr.title, v)} />
        </div>
      ) : null}
      <div style={{ padding: `${space.md}px ${space.lg}px 0`, display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
        <Chip round pressed={editing} onClick={() => setEditing((e) => !e)}>
          {editing ? t('Done editing') : t('Edit the words')}
        </Chip>
        {msg && msg.rewrites < MAX_REWRITES ? (
          <>
            <Chip round onClick={() => ctl.rewrite(turnId, card, 'Make it shorter')}>
              {t('Shorter')}
            </Chip>
            {dr.kind === 'offer' ? (
              <Chip round onClick={() => ctl.rewrite(turnId, card, 'Add the last date of the offer. If no date was given, end it this Sunday.')}>
                {t('Add last date of offer')}
              </Chip>
            ) : null}
            <Chip round onClick={() => ctl.rewrite(turnId, card, dr.kind === 'closed' || dr.kind === 'timing' || dr.kind === 'reminder' ? 'Make it more polite' : 'Make it more festive and warm')}>
              {dr.kind === 'closed' || dr.kind === 'timing' || dr.kind === 'reminder' ? t('More polite') : t('More festive')}
            </Chip>
            {/* The failure line above has its own "Try Hindi again"; one Hindi button at a time. */}
            {msg.lang === 'en' && !canRetry ? (
              <Chip round onClick={() => ctl.rewrite(turnId, card, 'Add the same message in Hindi')}>
                {t('Add Hindi')}
              </Chip>
            ) : null}
          </>
        ) : null}
      </div>
      <div style={{ padding: `14px ${space.lg}px ${space.lg}px`, display: 'grid', gap: 10 }}>
        <Checks dr={dr} data={data} card={card} ctl={ctl} />
        <div ref={sendRow}>
          {inApp === 0 ? (
            <p style={{ ...quiet, color: color.ink }}>
              {wa > 0
                ? t('None of these members has the MettleUp app yet, so the message cannot go in the app. Send it on WhatsApp below.')
                : t('None of these members has the MettleUp app or a full mobile number, so this message cannot reach them.')}
            </p>
          ) : (
            <ConfirmButton turnId={turnId} card={card} dr={dr} data={data} ctl={ctl} appCount={inApp} />
          )}
        </div>
        {reach && wa > 0 ? (
          // R-501: WhatsApp waits too while the Hindi is written, so it never goes out in the old words.
          <Button variant="ghost" full wrap data-testid="ai-draft-whatsapp" disabled={card.status === 'saving'} onClick={() => ctl.openQueue(reach.whatsapp, dr)}>
            {t('{n} without the app: send on WhatsApp', { n: wa })}
          </Button>
        ) : null}
        <CancelButton turnId={turnId} card={card} />
      </div>
    </CardFrame>
  );
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? 'G') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function LangChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      style={{
        appearance: 'none',
        minHeight: 34,
        padding: '0 10px',
        border: 'none',
        borderRadius: 8,
        background: on ? color.accent : 'transparent',
        color: on ? '#1F0D05' : color.inkSecondary,
        fontFamily: font.body,
        fontWeight: on ? 800 : 700,
        fontSize: 13,
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

/**
 * R-514 (owner, 14 Nov 2026): a "Gym closed" message went with no day in it. The day it happens, on the card, which he
 * can change; empty when he did not say it, with a plain line, and Send waits until a day is picked. The day goes into
 * the words ("Gym closed: Tomorrow, Sunday 15 Nov."); it never changes when the message is sent.
 */
function DayRow({ turnId, card, dr, data }: { turnId: string; card: DraftCard; dr: MessageDraftA; data: PlanData }) {
  const label = dr.kind === 'closed' ? t('Closed on') : t('Timing changes on');
  const problem = checkDraft(dr, data).problems.find((p) => p.field === 'day');
  const setDay = (day: string) =>
    updateCard(turnId, card.id, (c) => {
      if (c.kind !== 'draft' || c.result.kind !== 'draft' || c.result.draft.tool !== 'draft_message') return c;
      return withDay(c, day, data);
    });
  return (
    <div style={{ padding: '11px 0', borderBottom: `1px solid ${color.border}`, display: 'grid', gap: 6 }}>
      {/* Fresh eyes (14 Nov 2026) said the computer's own date format (10/17/2026) confused; the day-first box (15 Nov)
          shows "17 Oct 2026", and the weekday sits under it. */}
      <DayField label={label} value={dr.day} min={data.today} onChange={setDay} hint={dayInWords(dr.day) ?? undefined} />
      {problem ? (
        <p role="alert" style={{ ...quiet, color: color.criticalText, fontWeight: 700 }}>
          {say(problem.message)}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Fresh eyes (14 Nov 2026): brings Send up, fully above the ask box (the box stays on screen over the page on a phone;
 * in the side panel it sits under the list), or down from under the top bar. CI caught the first try (CSS scroll-margin)
 * leaving Send 8 px under the box: the words kept growing after the one scroll. So it measures, scrolls, and measures
 * again whenever the card's size changes for a moment after. Returns the clean-up.
 */
function keepClearOfAskBox(el: HTMLElement): () => void {
  const scroller = (() => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const y = getComputedStyle(p).overflowY;
      if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    }
    return null;
  })();
  const bring = () => {
    const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const ask = document.querySelector('[data-assist-ask]')?.getBoundingClientRect();
    const floor = Math.min(view.bottom, ask && ask.top > view.top ? ask.top : view.bottom) - 12;
    const ceiling = view.top + 96;
    const r = el.getBoundingClientRect();
    const dy = r.bottom > floor ? r.bottom - floor : r.top < ceiling ? r.top - ceiling : 0;
    if (Math.abs(dy) < 1) return;
    // The target from where the page is NOW, so a second call mid-scroll still lands right.
    if (scroller) scroller.scrollTo({ top: scroller.scrollTop + dy, behavior: 'smooth' });
    else window.scrollTo({ top: window.scrollY + dy, behavior: 'smooth' });
  };
  bring();
  const card = el.closest('article') ?? el.parentElement;
  const seen = typeof ResizeObserver === 'undefined' || !card ? null : new ResizeObserver(() => bring());
  if (card) seen?.observe(card);
  let live = true;
  void document.fonts?.ready.then(() => (live ? bring() : undefined));
  const stop = window.setTimeout(() => seen?.disconnect(), 1500);
  return () => {
    live = false;
    window.clearTimeout(stop);
    seen?.disconnect();
  };
}

function WhenRow({ turnId, card, dr, today }: { turnId: string; card: DraftCard; dr: MessageDraftA; today: string }) {
  const set = (sendAt: string) =>
    updateCard(turnId, card.id, (c) => (c.kind === 'draft' && c.result.kind === 'draft' && c.result.draft.tool === 'draft_message' ? withDraft(c, { ...c.result.draft, sendAt }) : c));
  const later = dr.sendAt !== '';
  return (
    <div style={{ padding: '10px 0', display: 'grid', gap: space.sm }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <span style={{ fontFamily: font.body, fontSize: 14, color: color.inkMuted }}>{t('When')}</span>
        <span style={{ display: 'inline-flex', gap: 4, padding: 3, borderRadius: 10, background: color.surfaceSunken }}>
          <LangChip on={!later} onClick={() => set('')}>
            {t('Now')}
          </LangChip>
          <LangChip on={later} onClick={() => set(later ? dr.sendAt : laterDefault(dr.day, today))}>
            {t('Later')}
          </LangChip>
        </span>
      </div>
      {later ? <TextField label={t('Send on')} type="datetime-local" value={dr.sendAt} onChange={set} hint={dayInWords(dr.sendAt) ?? undefined} /> : null}
    </div>
  );
}

/**
 * The time "Later" starts on: tomorrow 8 am. R-514: for a closure, never the closed day itself or after it; then the
 * next half hour at least an hour away (he can change it). `today` and the result are India dates (the panel's clock).
 */
function laterDefault(day: string, today: string): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const local = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
  const morning = `${local(tomorrow).slice(0, 10)}T08:00`;
  if (!day || morning.slice(0, 10) < day || day < today) return morning;
  const soon = new Date(Date.now() + 60 * 60 * 1000);
  soon.setMinutes(soon.getMinutes() <= 30 ? 30 : 60, 0, 0);
  return local(soon);
}

// ------------------------------------------------------------------ changes

function ChangeView({ turnId, card, dr, data, ctl, title }: { turnId: string; card: DraftCard; dr: Exclude<Draft, MessageDraftA>; data: PlanData; ctl: CardControls; title: string }) {
  const [editing, setEditing] = useState(false);
  // R-1201: he is in the money box of this card.
  const [typing, setTyping] = useState(false);
  const set = (next: Draft) => updateCard(turnId, card.id, (c) => (c.kind === 'draft' ? withDraft(c, next) : c));
  const receipt =
    dr.tool === 'renew' && dr.collectNowP > 0
      ? t('A receipt is made, the same as when you renew by hand.')
      : dr.tool === 'add_member' && dr.collectNowP > 0
        ? t('A receipt is made, the same as when you add a member by hand.')
        : dr.tool === 'record_payment'
          ? t('A receipt is made, the same as when you record a payment by hand.')
          : null;
  return (
    <CardFrame label={title}>
      <CardHead title={title} />
      <dl style={{ margin: 0, padding: `4px ${space.lg}px` }}>
        {changeRows(dr, data).map((row) => (
          <Row key={row.label} label={t(row.label)}>
            {row.strong ? <b>{row.value}</b> : row.value}
            {row.note ? <span style={{ color: color.inkMuted }}>{` ${row.note}`}</span> : null}
          </Row>
        ))}
      </dl>
      {editing ? <EditFields dr={dr} data={data} set={set} onTyping={setTyping} /> : null}
      <div style={{ padding: `14px ${space.lg}px ${space.lg}px`, display: 'grid', gap: 10 }}>
        <Checks dr={dr} data={data} card={card} ctl={ctl} boxOpen={editing} />
        {/* R-1183: money taken here and refused by the server, before the same money is taken once more. */}
        {dr.tool === 'record_payment' || dr.tool === 'renew' ? <HeldMoneyLine memberId={dr.memberId} /> : null}
        {dr.tool === 'add_member' ? <RefusedMemberNote phone={normalizePhone(dr.form.dialCode, dr.form.phone)?.e164 ?? null} /> : null}
        <ConfirmButton turnId={turnId} card={card} dr={dr} data={data} ctl={ctl} appCount={null} />
        {/* R-1201: a press here does not leave the money box first. Else the line about the amount comes in above, the
            buttons move down under the finger, and the tap is lost. */}
        <div style={{ display: 'grid', gap: 10 }} onMouseDown={(e) => (typing ? e.preventDefault() : undefined)}>
          <Button
            data-testid="card-change"
            variant="ghost"
            full
            onClick={() => {
              setTyping(false);
              setEditing((e) => !e);
            }}
          >
            {editing ? t('Done changing') : t('Change something')}
          </Button>
          <CancelButton turnId={turnId} card={card} />
        </div>
        {receipt ? <p style={quiet}>{receipt}</p> : null}
      </div>
    </CardFrame>
  );
}

interface ShownRow {
  label: string;
  value: string;
  strong?: boolean;
  note?: string;
}

/** "Gold · 3 months": the plan and its length (the words of the Plans page). */
function planWords(pl: Plan): string {
  const length =
    pl.durationUnit === 'day'
      ? pl.durationCount === 1 ? t('1 day') : t('{n} days', { n: pl.durationCount })
      : pl.durationCount === 12 ? t('12 months (1 year)') : pl.durationCount === 1 ? t('1 month') : t('{n} months', { n: pl.durationCount });
  return `${pl.name} · ${length}`;
}

const day = (d: string) => (isValidDateISO(d) ? formatDayShort(d) : '—');
/** R-1201: an amount that cannot be read (UNREAD_AMOUNT) shows as a dash. */
const money = (p: number) => (p < 0 ? '—' : formatINR(p));

/** The rows a change card shows: every field, money in bold (03-design §2 C). PURE (exported for tests). */
export function changeRows(dr: Exclude<Draft, MessageDraftA>, data: PlanData): ShownRow[] {
  const member = (id: string) => data.allViews.find((v) => v.member.id === id)?.member.fullName ?? '—';
  const plan = (id: string | null) => (id ? data.snapshot.plans.find((p) => p.id === id) ?? null : null);
  const paid = (p: number, m: PaymentMethod) => (p < 0 ? '—' : p > 0 ? t('{amount} {method}', { amount: money(p), method: methodLabel(m).toLowerCase() }) : t('Nothing now'));
  switch (dr.tool) {
    case 'add_member': {
      const pl = plan(dr.planId);
      return [
        { label: 'Name', value: dr.form.fullName || '—', strong: true },
        { label: 'Mobile', value: dr.form.phone ? `${dr.form.dialCode} ${dr.form.phone}` : '—' },
        { label: 'Plan', value: pl ? planWords(pl) : t('No plan yet') },
        ...(pl ? [{ label: 'Dates', value: `${day(dr.startsOn)} → ${day(endDateForPlan(dr.startsOn, pl))}` }, { label: 'Price', value: money(dr.priceP + dr.joiningFeeP), strong: true }] : []),
        ...(pl ? [{ label: 'Paid now', value: paid(dr.collectNowP, dr.method), strong: true }] : []),
      ];
    }
    case 'renew': {
      const pl = plan(dr.planId);
      // R-1203 (F384): money on an old plan, as the renew form says it; without the plan this same card is saving.
      const mine = data.snapshot.memberships.filter((m) => m.memberId === dr.memberId && m.requestId !== dr.requestId);
      const oldP = oldDueTotalP(oldDuesOf(mine, data.snapshot.payments, data.today));
      return [
        { label: 'Member', value: member(dr.memberId), strong: true },
        { label: 'Plan', value: pl ? planWords(pl) : '—' },
        ...(pl ? [{ label: 'Dates', value: `${day(dr.startsOn)} → ${day(endDateForPlan(dr.startsOn, pl))}` }] : []),
        { label: 'Price', value: money(dr.priceP + dr.joiningFeeP), strong: true, note: pl && pl.priceP !== dr.priceP ? t('(list price {amount})', { amount: money(pl.priceP) }) : undefined },
        { label: 'Paid now', value: paid(dr.collectNowP, dr.method), strong: true },
        ...(oldP > 0 ? [{ label: 'Still due on their other plans', value: money(oldP), note: t('(not part of this payment)') }] : []), // member-words
      ];
    }
    case 'record_payment': {
      const ms = dr.membershipId ? data.snapshot.memberships.find((m) => m.id === dr.membershipId) : undefined;
      return [
        { label: 'Member', value: member(dr.memberId), strong: true },
        { label: 'Amount', value: money(dr.amountP), strong: true },
        { label: 'Paid by', value: methodLabel(dr.method) },
        { label: 'For', value: ms ? ms.planName : '—' },
        ...(dr.note ? [{ label: 'Note', value: dr.note }] : []),
      ];
    }
    case 'extend': {
      const ms = dr.membershipId ? data.snapshot.memberships.find((m) => m.id === dr.membershipId) : undefined;
      return [
        { label: 'Member', value: member(dr.memberId), strong: true },
        { label: 'Extra days', value: dr.days === 1 ? t('1 day') : t('{n} days', { n: dr.days }), strong: true },
        ...(ms ? [{ label: 'New end date', value: day(addDays(dr.seenEndsOn ?? ms.endsOn, dr.days)) }] : []),
        { label: 'Why', value: dr.reason || '—' },
      ];
    }
    case 'add_enquiry':
      return [
        { label: 'Name', value: dr.form.name || '—', strong: true },
        { label: 'Mobile', value: dr.form.phone ? `${dr.form.dialCode} ${dr.form.phone}` : '—' },
        { label: 'Interested in', value: dr.form.interest || '—' },
        { label: 'Call back on', value: dr.form.followUpOn ? day(dr.form.followUpOn) : '—' },
      ];
    case 'add_expense':
      return [
        { label: 'Amount', value: money(dr.amountP), strong: true },
        { label: 'For', value: categoryLabel(dr.category) },
        { label: 'Date', value: day(dr.spentOn) },
        ...(dr.note ? [{ label: 'Note', value: dr.note }] : []),
      ];
    case 'draft_workout_plan':
    case 'draft_diet_plan':
      return [];
  }
}

/** What a money box holds, in paise: 0 when empty, UNREAD_AMOUNT when the text cannot be read. */
const boxAmount = (text: string): number => (text.trim() ? (readTypedRupees(text) ?? UNREAD_AMOUNT) : 0);

/**
 * R-1201 (D5): the money box of a change card. It shows the text as typed ("1499.", "Rs. 1500") while that text is the
 * amount of the draft, else the amount itself. The text lives on the draft, so it is still there after "Done changing".
 */
function RupeeBox({ label, dr, valueP, onChange, onTyping }: { label: string; dr: { amountText?: string }; valueP: number; onChange: (valueP: number, amountText: string) => void; onTyping: (typing: boolean) => void }) {
  const typed = dr.amountText;
  const [inBox, setInBox] = useState(false);
  const unread = !inBox && valueP === UNREAD_AMOUNT;
  const goIn = (on: boolean) => {
    setInBox(on);
    onTyping(on);
  };
  const value = typed !== undefined && boxAmount(typed) === valueP ? typed : valueP > 0 ? String(paiseToRupees(valueP)) : '';
  return (
    <div onFocus={() => goIn(true)} onBlur={() => goIn(false)}>
      <TextField label={label} prefix="₹" inputMode="decimal" value={value} onChange={(v) => onChange(boxAmount(v), v)} error={unread ? t(UNREAD_AMOUNT_WORDS) : null} />
    </div>
  );
}

function EditFields({ dr, data, set, onTyping }: { dr: Exclude<Draft, MessageDraftA>; data: PlanData; set: (d: Draft) => void; onTyping: (typing: boolean) => void }) {
  const methods = methodOptions();
  const plans = data.snapshot.plans.filter((p) => p.active).map((p) => ({ value: p.id, label: `${p.name} · ${formatINR(p.priceP)}` }));
  const box = (children: ReactNode) => <div style={{ padding: `0 ${space.lg}px`, display: 'grid' }}>{children}</div>;
  switch (dr.tool) {
    case 'add_member':
    case 'renew': {
      const pickPlan = (id: string) => set(pickedPlan(dr, id, data));
      return box(
        <>
          {dr.tool === 'add_member' ? (
            <>
              <TextField label={t('Name')} value={dr.form.fullName} onChange={(v) => set({ ...dr, form: { ...dr.form, fullName: v } })} />
              <TextField label={t('Mobile')} inputMode="tel" value={dr.form.phone} onChange={(v) => set({ ...dr, form: { ...dr.form, phone: dialMobileInput(dr.form.dialCode, dr.form.phone, v) } })} />
            </>
          ) : null}
          <SelectField
            label={t('Plan')}
            value={dr.planId ?? ''}
            onChange={pickPlan}
            options={[...(dr.tool === 'add_member' ? [{ value: '', label: t('No plan yet') }] : []), ...plans]}
          />
          <DayField label={t('Starts on')} value={dr.startsOn} onChange={(v) => set({ ...dr, startsOn: v })} hint={dayInWords(dr.startsOn) ?? undefined} />
          <RupeeBox label={t('Paid now')} dr={dr} valueP={dr.collectNowP} onChange={(collectNowP, amountText) => set({ ...dr, collectNowP, amountText })} onTyping={onTyping} />
          <SelectField label={t('Paid by')} value={dr.method} onChange={(v) => set({ ...dr, method: v as PaymentMethod })} options={methods} />
        </>,
      );
    }
    case 'record_payment':
      return box(
        <>
          <RupeeBox label={t('Amount')} dr={dr} valueP={dr.amountP} onChange={(amountP, amountText) => set({ ...dr, amountP, amountText })} onTyping={onTyping} />
          <SelectField label={t('Paid by')} value={dr.method} onChange={(v) => set({ ...dr, method: v as PaymentMethod })} options={methods} />
          <TextField label={t('Note')} value={dr.note} onChange={(v) => set({ ...dr, note: v })} />
        </>,
      );
    case 'extend':
      return box(
        <>
          <TextField label={t('Extra days')} inputMode="numeric" value={dr.days ? String(dr.days) : ''} onChange={(v) => set({ ...dr, days: Math.max(0, Math.round(Number(v.replace(/\D/g, '')) || 0)) })} />
          <TextField label={t('Why')} value={dr.reason} onChange={(v) => set({ ...dr, reason: v })} />
        </>,
      );
    case 'add_enquiry':
      return box(
        <>
          <TextField label={t('Name')} value={dr.form.name} onChange={(v) => set({ ...dr, form: { ...dr.form, name: v } })} />
          <TextField label={t('Mobile')} inputMode="tel" value={dr.form.phone} onChange={(v) => set({ ...dr, form: { ...dr.form, phone: dialMobileInput(dr.form.dialCode, dr.form.phone, v) } })} />
          <TextField label={t('Interested in')} value={dr.form.interest} onChange={(v) => set({ ...dr, form: { ...dr.form, interest: v } })} />
          <DayField label={t('Call back on')} value={dr.form.followUpOn} onChange={(v) => set({ ...dr, form: { ...dr.form, followUpOn: v } })} hint={dayInWords(dr.form.followUpOn) ?? undefined} />
        </>,
      );
    case 'add_expense':
      return box(
        <>
          <RupeeBox label={t('Amount')} dr={dr} valueP={dr.amountP} onChange={(amountP, amountText) => set({ ...dr, amountP, amountText })} onTyping={onTyping} />
          <SelectField
            label={t('For')}
            value={dr.category}
            onChange={(v) => set({ ...dr, category: v as ExpenseCategory })}
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))}
          />
          <DayField label={t('Date')} value={dr.spentOn} onChange={(v) => set({ ...dr, spentOn: v })} hint={dayInWords(dr.spentOn) ?? undefined} />
          <TextField label={t('Note')} value={dr.note} onChange={(v) => set({ ...dr, note: v })} />
        </>,
      );
    case 'draft_workout_plan':
    case 'draft_diet_plan':
      return null;
  }
}

/** For the conversation: the user's own request bubble. */
export function RequestBubble({ text, spoken }: { text: string; spoken: boolean }) {
  return (
    <div
      style={{
        alignSelf: 'flex-end',
        maxWidth: '86%',
        padding: '12px 14px',
        borderRadius: '16px 16px 4px 16px',
        background: color.surfaceSunken,
        border: `1px solid ${color.border}`,
        fontFamily: font.body,
        fontSize: 15,
        lineHeight: 1.45,
        color: color.ink,
        overflowWrap: 'anywhere',
      }}
    >
      {spoken ? <span style={{ display: 'block', fontSize: 12, color: color.inkMuted, marginBottom: 4 }}>{t('Spoken')}</span> : null}
      {text}
    </div>
  );
}

/** A calm line from the assistant (its note, a failure). */
export function AssistantLine({ words, tone }: { words: Line | string; tone?: 'fail' }) {
  return (
    <p
      role={tone === 'fail' ? 'alert' : undefined}
      style={{
        margin: 0,
        padding: '10px 12px',
        borderRadius: radius.md,
        background: tone === 'fail' ? 'rgba(198,40,40,0.10)' : color.surface,
        border: `1px solid ${color.border}`,
        fontFamily: font.body,
        fontSize: 14,
        lineHeight: 1.45,
        color: tone === 'fail' ? color.criticalText : color.ink,
      }}
    >
      {typeof words === 'string' ? words : say(words)}
    </p>
  );
}
