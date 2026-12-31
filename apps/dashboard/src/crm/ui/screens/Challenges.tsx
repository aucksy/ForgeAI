/**
 * Challenges (R-133, 26 Oct 2026): a monthly challenge for the gym's members, and the leaderboard.
 *
 * The owner sets a goal (workouts, or kg lifted), the days it runs and the free days for EVERYONE who
 * reaches it. Members see it, with how far they have got, on the Gym tab of the MettleUp app. This
 * page shows the one running now with who has reached the goal (name and phone, to copy), the next
 * ones, past ones, and the Leaderboard: the top 10 of the last 30 days with full names, where the
 * owner can hide a member from what members see. Saved on the gym's server (0037), per branch, so it
 * needs the gym online. The owner changes things; the front desk reads. Rules and words:
 * logic/challenges.ts.
 * F673 (31 Dec 2026): winners that wait stand first ("Check the winners"); an ended challenge says when its winners are
 * final; days that were given by hand are asked about before Give; the running challenge can be replaced in one step
 * (logic/challengeReplace.ts).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '../../auth/AuthProvider';
import { useBranches } from '../../branches/context';
import { t } from '../../lang/lang';
import {
  blockedWords,
  endsWords,
  isSavedAlready,
  gapWords,
  laterChoices,
  laterWords,
  pastStartWords,
  replaceDraft,
  replacePlan,
  replacedToast,
  saveQuestions,
  type ReplacePlan,
} from '../../logic/challengeReplace';
import { dateISOFromEpoch, diffDays, formatDay, formatDayShort, todayISO } from '../../logic/dates';
import { oneOrMany } from '../../logic/plural';
import {
  READY_WORDS,
  readyAsk,
  readyDraft,
  readyMatch,
  readyOnToast,
  readyReward,
  readySettling,
  readyShown,
  readyStart,
  readyState,
  readyTurnOnLabel,
  readyWaits,
  type Line,
  type ReadyChallenge,
} from '../../logic/readyChallenges';
import {
  MEMBERS_SEE_CHALLENGE,
  MEMBERS_SEE_LEADERBOARD,
  OLD_LIMITS,
  askWords,
  canGiveNow,
  challengeErrorWords,
  challengePayload,
  challengesToCheck,
  confirmedWords,
  countedWords,
  draftFromChallenge,
  giveAllLabel,
  giveLabel,
  goalReach,
  measureLabel,
  needsConfirm,
  needsHand,
  markedPrize,
  newDraft,
  pastChallenges,
  lastDayWords,
  pastSummary,
  renewHint,
  periodWords,
  prizeNote,
  prizeWords,
  reachedWords,
  rewardWords,
  runningChallenge,
  settlingChallenges,
  settlingWords,
  statusLabel,
  upcomingChallenges,
  valueWords,
  waitsForOwner,
  whenWords,
  winnerValue,
  winnersText,
  withMeasure,
  type BoardAnswer,
  type BoardMeasure,
  type BoardRow,
  type Challenge,
  type ChallengeDraft,
  type ChallengeMeasure,
  type ChallengePayload,
  type ChallengesAnswer,
  type Hitter,
} from '../../logic/challenges';
import { ownChallenge } from '../../logic/ownForms';
import { handDaysFor, isNoSuchFunction } from '../../logic/workoutOffer';
import * as challengesApi from '../../shop/challengesApi';
import { copyText } from '../../shop/JoinCode';
import { errorWords } from '../../shop/logic';
import {
  Button,
  Card,
  ChipToggle,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pill,
  SectionTitle,
  Sheet,
  TextField,
  Toast,
  color,
  font,
  radius,
  space,
} from '../kit';
import { useCrm } from '../../store';
import { AppReachLine } from '../AppReachLine';
import { DayField } from '../DayField';
import { navigate } from '../router';

type Load = { state: 'loading' } | { state: 'missing' } | { state: 'error'; message: string } | { state: 'ready'; challenges: ChallengesAnswer; board: BoardAnswer };

const quiet = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;
const small = { ...quiet, fontSize: 13 } as const;

function failWords(e: unknown): string {
  return challengeErrorWords(e) ?? errorWords(e);
}

/** A line from logic/readyChallenges.ts in the owner's language (English or Hinglish). */
const tl = (l: Line): string => t(l.en, l.vars);

export function ChallengesScreen() {
  const { session } = useAuth();
  const online = Boolean(session?.online);
  const key = online ? (session?.ownerKey ?? null) : null;
  const { multi, branches, currentGymId } = useBranches();
  const branchName = multi ? branches.find((b) => b.gymId === currentGymId)?.name ?? null : null;
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const flash = useCallback((m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), Math.max(3500, m.length * 60));
  }, []);

  const fetchAll = useCallback(async () => {
    if (!key) return;
    try {
      const [challenges, board] = await Promise.all([challengesApi.getChallenges(key), challengesApi.getBoard(key)]);
      setLoad({ state: 'ready', challenges, board });
    } catch (e) {
      if (isNoSuchFunction(e)) return setLoad({ state: 'missing' });
      console.warn('[ForgeErr] challenges: reading', e);
      setLoad({ state: 'error', message: failWords(e) });
    }
  }, [key]);

  useEffect(() => {
    setLoad({ state: 'loading' });
    void fetchAll();
  }, [fetchAll]);

  return (
    <>
      <PageHeader
        title={t('Challenges')}
        subtitle={
          branchName
            ? t('A challenge for {branch}’s members. Each branch has its own.', { branch: branchName })
            : t('A challenge for your members. Set a goal, and see who reaches it.')
        }
      />
      {!online || !key ? (
        <Card>
          <EmptyState
            title={t('Challenges need your gym online')}
            body={t('Members’ phones read the challenge from your gym’s server. Put your gym online first (Settings → Sign-in & data).')}
          />
        </Card>
      ) : load.state === 'missing' ? (
        <Card>
          <EmptyState title={t('Challenges are not switched on for your gym yet')} body={t('They will appear here once your gym’s server has them.')} />
        </Card>
      ) : load.state === 'error' ? (
        <Card>
          <ErrorBanner>{load.message}</ErrorBanner>
          <Button variant="ghost" onClick={() => void fetchAll()}>
            {t('Try again')}
          </Button>
        </Card>
      ) : load.state === 'loading' ? (
        <p style={quiet}>{t('Loading…')}</p>
      ) : (
        <Ready ownerKey={key} challenges={load.challenges} board={load.board} reload={fetchAll} flash={flash} />
      )}
      {toast && <Toast message={toast} />}
    </>
  );
}

// ---------------------------------------------------------------- the page

function Ready({
  ownerKey,
  challenges,
  board,
  reload,
  flash,
}: {
  ownerKey: string;
  challenges: ChallengesAnswer;
  board: BoardAnswer;
  reload: () => Promise<void>;
  flash: (m: string) => void;
}) {
  const today = todayISO();
  const canEdit = challenges.canEdit;
  const running = runningChallenge(challenges.challenges);
  // F673: ended, and final at 12 noon today. It has its own card, so a new challenge of the same day never hides it.
  const settling = settlingChallenges(challenges.challenges);
  const next = upcomingChallenges(challenges.challenges);
  // F673: the winners that wait for the owner stand first, and then not in "Past challenges" too.
  const toCheck = canEdit ? challengesToCheck(challenges.challenges) : [];
  const past = pastChallenges(challenges.challenges).filter((c) => !toCheck.includes(c));
  const limits = challenges.limits ?? OLD_LIMITS;
  const offerRuns = challenges.offerRuns === true;
  // The form is either a challenge of the owner's own, or a ready-made card's (`ready`: name and measure fixed), or the
  // one that replaces the running challenge (`replaces`).
  const [form, setForm] = useState<{ draft: ChallengeDraft; ready: boolean; replaces?: Challenge } | null>(null);
  // `ready`: turned off from a ready-made card (its own words), else cancelled from the challenge's card.
  const [cancelling, setCancelling] = useState<{ c: Challenge; ready: boolean } | null>(null);
  const closeForm = useCallback(() => setForm(null), []);
  const closeCancel = useCallback(() => setCancelling(null), []);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const cards = readyShown(challenges);

  const cancel = async () => {
    if (!cancelling) return;
    setCancelError(null);
    try {
      await challengesApi.cancelChallenge(ownerKey, cancelling.c.id);
      setCancelling(null);
      await reload();
      flash(cancelling.ready ? t(READY_WORDS.toastOff, { title: cancelling.c.title }) : t('Challenge cancelled. Members no longer see it.'));
    } catch (e) {
      console.warn('[ForgeErr] challenges: cancelling', e);
      setCancelError(failWords(e));
    }
  };

  // One tap: the card's own numbers, from today or the day after the challenge in its way ends.
  const turnOn = async (r: ReadyChallenge) => {
    if (busy) return;
    const start = readyStart(challenges.challenges, r.days, today);
    if (!start) return flash(t(READY_WORDS.blocked));
    const { payload, problem } = challengePayload(readyDraft(r, start.startsOn), today, { limits });
    if (!payload) return flash(problem ?? '');
    if (!saveQuestions(payload, null, offerRuns).every((q) => window.confirm(q))) return;
    setBusy(r.id);
    try {
      await challengesApi.saveChallenge(ownerKey, payload);
      await reload();
      flash(tl(readyOnToast(r.title, payload.startsOn, today, false)));
    } catch (e) {
      console.warn('[ForgeErr] challenges: turning on a ready-made challenge', e);
      flash(failWords(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {toCheck.length > 0 && (
        <Card style={{ marginBottom: space.lg }}>
          <SectionTitle>{t('Check the winners')}</SectionTitle>
          <div data-testid="check-winners" style={{ display: 'grid', gap: space.md }}>
            {toCheck.map((c) => (
              <PastRow key={c.id} c={c} open canEdit={canEdit} autoRewards={challenges.autoRewards} flash={flash} ownerKey={ownerKey} reload={reload} />
            ))}
          </div>
        </Card>
      )}

      <ReadyList
        cards={cards}
        list={challenges.challenges}
        today={today}
        canEdit={canEdit}
        busy={busy}
        onTurnOn={(r) => void turnOn(r)}
        onChange={(r, on) => {
          if (on) return setForm({ draft: draftFromChallenge(on), ready: true });
          const start = readyStart(challenges.challenges, r.days, today);
          setForm({ draft: readyDraft(r, start?.startsOn ?? today), ready: true });
        }}
        onTurnOff={(c) => setCancelling({ c, ready: true })}
      />

      {canEdit ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: space.md, marginBottom: space.lg }}>
          <Button variant="ghost" needsInternet onClick={() => setForm({ draft: newDraft(today), ready: false })}>
            {t('New challenge')}
          </Button>
          <p style={{ ...small, flex: '1 1 220px' }}>{t(READY_WORDS.ownLine)}</p>
        </div>
      ) : (
        <p style={{ ...small, marginBottom: space.lg }}>{t('Only the owner can start, change or cancel a challenge. You can see who has reached the goal.')}</p>
      )}

      {/* Once, above the first challenge; with no challenge there is nothing for members to see. */}
      {running && <AppReachLine margin={`0 0 ${space.md}px`} />}
      {running ? (
        <ChallengeCard
          c={running}
          today={today}
          canEdit={canEdit}
          autoRewards={challenges.autoRewards}
          onReplace={challenges.canReplace ? () => setForm({ draft: replaceDraft(running, today, limits), ready: false, replaces: running }) : undefined}
          onCancel={() => setCancelling({ c: running, ready: false })}
          flash={flash}
          ownerKey={ownerKey}
          reload={reload}
          showWinners
        />
      ) : (
        <Card style={{ marginBottom: space.lg }}>
          <SectionTitle>{t('No challenge is running')}</SectionTitle>
          <p style={quiet}>
            {canEdit
              ? cards.length > 0
                ? t('Turn on a ready-made challenge above, or make your own with “New challenge”.')
                : t('Start one to give members a goal for the month. Members who reach it win free days on their membership.')
              : t('The owner has not started one.')}
          </p>
        </Card>
      )}

      {settling.map((c) => (
        <ChallengeCard key={c.id} c={c} today={today} canEdit={canEdit} autoRewards={challenges.autoRewards} flash={flash} ownerKey={ownerKey} reload={reload} showWinners />
      ))}

      {!running && next.length > 0 && <AppReachLine margin={`0 0 ${space.md}px`} />}
      {next.map((c) => (
        <ChallengeCard
          key={c.id}
          c={c}
          today={today}
          canEdit={canEdit}
          autoRewards={challenges.autoRewards}
          onChange={() => setForm({ draft: draftFromChallenge(c), ready: false })}
          onCancel={() => setCancelling({ c, ready: false })}
          flash={flash}
          ownerKey={ownerKey}
          reload={reload}
        />
      ))}

      <Leaderboard ownerKey={ownerKey} board={board} canEdit={canEdit} reload={reload} flash={flash} />

      {past.length > 0 && (
        <Card style={{ marginBottom: space.lg }}>
          <SectionTitle>{t('Past challenges')}</SectionTitle>
          <div style={{ display: 'grid', gap: space.md }}>
            {past.map((c) => (
              <PastRow key={c.id} c={c} canEdit={canEdit} autoRewards={challenges.autoRewards} flash={flash} ownerKey={ownerKey} reload={reload} />
            ))}
          </div>
        </Card>
      )}

      {form && (
        <ChallengeForm
          ownerKey={ownerKey}
          start={form.draft}
          ready={form.ready}
          replaces={form.replaces ?? null}
          answer={challenges}
          today={today}
          reload={reload}
          onClose={closeForm}
          onSaved={async (p, said) => {
            const ready = form.ready;
            setForm(null);
            await reload();
            flash(said ? said : ready ? tl(readyOnToast(p.title, p.startsOn, today, Boolean(p.id))) : t('Challenge saved. Members see it in the MettleUp app within 10 minutes.'));
          }}
        />
      )}

      {cancelling && (
        <Sheet
          title={cancelling.ready ? t(READY_WORDS.offTitle) : t('Cancel this challenge?')}
          onClose={closeCancel}
          footer={
            <>
              <Button variant="ghost" onClick={closeCancel}>
                {cancelling.ready ? t(READY_WORDS.keepOn) : t('Keep it')}
              </Button>
              <Button tone="danger" needsInternet onClick={() => void cancel()}>
                {cancelling.ready ? t(READY_WORDS.turnOff) : t('Cancel challenge')}
              </Button>
            </>
          }
        >
          {cancelError && <ErrorBanner>{cancelError}</ErrorBanner>}
          <p style={quiet}>
            {cancelling.ready
              ? t(READY_WORDS.offBody, { title: cancelling.c.title })
              : t('“{title}” will disappear from members’ phones. Nobody gets free days for it. This cannot be undone, but you can start a new one.', { title: cancelling.c.title })}
          </p>
        </Sheet>
      )}
    </>
  );
}

// ---------------------------------------------------------------- ready-made challenges

function ReadyList({
  cards,
  list,
  today,
  canEdit,
  busy,
  onTurnOn,
  onChange,
  onTurnOff,
}: {
  cards: readonly ReadyChallenge[];
  list: readonly Challenge[];
  today: string;
  canEdit: boolean;
  busy: string | null;
  onTurnOn: (r: ReadyChallenge) => void;
  onChange: (r: ReadyChallenge, on: Challenge | null) => void;
  onTurnOff: (c: Challenge) => void;
}) {
  if (cards.length === 0) return null;
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>{t(READY_WORDS.section)}</SectionTitle>
      <p style={quiet}>{t(READY_WORDS.intro)}</p>
      {!canEdit && <p style={{ ...small, marginTop: space.xs }}>{t(READY_WORDS.deskOnly)}</p>}
      <ul
        aria-label={t(READY_WORDS.section)}
        style={{ margin: `${space.md}px 0 0`, padding: 0, listStyle: 'none', display: 'grid', gap: space.md, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}
      >
        {cards.map((r) => (
          <ReadyCard
            key={r.id}
            r={r}
            list={list}
            today={today}
            canEdit={canEdit}
            busy={busy === r.id}
            anyBusy={busy !== null}
            onTurnOn={() => onTurnOn(r)}
            onChange={(on) => onChange(r, on)}
            onTurnOff={onTurnOff}
          />
        ))}
      </ul>
    </Card>
  );
}

function ReadyCard({
  r,
  list,
  today,
  canEdit,
  busy,
  anyBusy,
  onTurnOn,
  onChange,
  onTurnOff,
}: {
  r: ReadyChallenge;
  list: readonly Challenge[];
  today: string;
  canEdit: boolean;
  busy: boolean;
  anyBusy: boolean;
  onTurnOn: () => void;
  onChange: (on: Challenge | null) => void;
  onTurnOff: (c: Challenge) => void;
}) {
  const on = readyMatch(r, list);
  const start = on ? null : readyStart(list, r.days, today);
  const ended = on ? null : readySettling(r, list);
  // An "on" card shows the numbers the owner saved; an "off" card the ready-made ones.
  const goal = on ? on.goal : r.goal;
  const days = on ? diffDays(on.startsOn, on.endsOn) + 1 : r.days;
  const prize = on ? on.prizeDays : r.prizeDays;
  const waits = on ? null : readyWaits(start);
  return (
    <li
      data-testid={`ready-${r.id}`}
      aria-label={r.title}
      style={{
        display: 'grid',
        gap: space.xs,
        alignContent: 'start',
        padding: space.md,
        border: `1px solid ${on ? color.accent : color.border}`,
        borderRadius: radius.md,
        background: color.surface,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0, fontFamily: font.display, fontSize: 16, fontWeight: 700, color: color.ink }}>{r.title}</h3>
        <Pill tone={on ? 'good' : 'muted'}>{on ? t(READY_WORDS.on) : t(READY_WORDS.off)}</Pill>
      </div>
      <p style={quiet}>{t(r.why)}</p>
      <p style={{ ...quiet, color: color.ink }}>
        {tl(readyAsk(r.measure, goal, days))} {tl(readyReward(prize))}
      </p>
      <p style={{ ...small, fontWeight: on ? 700 : 400, color: on ? color.ink : color.inkSecondary }}>{tl(readyState(on))}</p>
      {ended && <p style={small}>{settlingWords(ended.measure)}</p>}
      {canEdit && waits && <p style={small}>{tl(waits)}</p>}
      {canEdit && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs }}>
          {!on && start && (
            <Button needsInternet disabled={anyBusy} onClick={onTurnOn} ariaLabel={`${tl(readyTurnOnLabel(start))}: ${r.title}`}>
              {busy ? t(READY_WORDS.saving) : tl(readyTurnOnLabel(start))}
            </Button>
          )}
          {(!on ? start !== null : on.status === 'upcoming') && (
            <Button variant="ghost" needsInternet disabled={anyBusy} onClick={() => onChange(on)} ariaLabel={`${t(READY_WORDS.change)}: ${r.title}`}>
              {t(READY_WORDS.change)}
            </Button>
          )}
          {on && (
            <Button variant="quiet" tone="danger" needsInternet disabled={anyBusy} onClick={() => onTurnOff(on)} ariaLabel={`${t(READY_WORDS.turnOff)}: ${r.title}`}>
              {t(READY_WORDS.turnOff)}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------- one challenge

type WinnerLinks = { ownerKey: string; reload: () => Promise<void> };

/** F673: somebody gave this winner days by hand since the challenge began: asked first if these were the reward. */
interface HandQuestion {
  h: Hitter;
  hand: { days: number; at: number; reason: string };
}

function Winners({
  c,
  canEdit,
  autoRewards,
  flash,
  ownerKey,
  reload,
}: {
  c: Challenge;
  canEdit: boolean;
  autoRewards: boolean;
  flash: (m: string) => void;
} & WinnerLinks) {
  // F143: under the list, how the free days reach the winners (by themselves, or by hand).
  const note = prizeNote(c, canEdit, autoRewards);
  // 0048: a finished challenge's winners wait for the owner's Give or Skip (the desk only reads).
  const waiting = canEdit ? c.hitters.filter(waitsForOwner) : [];
  const { freshSnapshot } = useCrm();
  const [question, setQuestion] = useState<HandQuestion | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const confirm = async (who: readonly Hitter[], give: boolean, one: string | null, left = 0) => {
    setBusy(one ?? 'all');
    let last = '';
    try {
      for (const h of who) {
        const r = await challengesApi.confirmChallengeReward(ownerKey, c.id, h.memberId, give);
        last = confirmedWords(h.name, r);
      }
      const all = who.length === 1 ? last : t('Done for {n} winners. Each line says what happened.', { n: who.length });
      const said = left === 0 ? all : who.length === 1 ? t('1 winner is done.') : t('{n} winners are done.', { n: who.length });
      const more =
        left === 0
          ? null
          : left === 1
            ? t('1 more got free days by hand before, so nothing was added for that member. Tap Give on that line to decide.')
            : t('{m} more got free days by hand before, so nothing was added for them. Tap Give on their line to decide.', { m: left });
      flash([who.length > 0 ? said : null, more].filter(Boolean).join(' '));
    } catch (e) {
      console.warn('[ForgeErr] challenges: giving free days', e);
      flash(failWords(e));
    } finally {
      await reload();
      setBusy(null);
    }
  };
  // A skip is final on the server, and the button stands next to Give: ask first.
  const skip = (h: Hitter) => {
    if (busy !== null || !window.confirm(t('Skip {name}? This member gets no free days for this challenge, and you cannot change it here later.', { name: h.name }))) return;
    void confirm([h], false, h.memberId);
  };
  /**
   * F673: Give. The records are read again first: when a winner got days by hand since the challenge began, the owner is
   * asked if these were the reward, so nobody gets them two times. When they can not be read, nothing is given.
   */
  const give = async (who: readonly Hitter[], one: string | null) => {
    if (busy !== null) return;
    // "Give all" stands next to "Copy this list", and days that were given have no undo here: ask first.
    if (one === null && !window.confirm(t('Give {prize} to all {n} winners? You cannot undo this here.', { prize: prizeWords(c.prizeDays).toLowerCase(), n: who.length }))) return;
    setBusy(one ?? 'all');
    const byHand: HandQuestion[] = [];
    try {
      if (who.some((h) => h.rosterId)) {
        const { memberships } = await freshSnapshot();
        for (const h of who) {
          const hand = h.rosterId ? handDaysFor({ rosterId: h.rosterId, joinedOn: c.startsOn }, memberships, { anyReason: true, since: c.createdAt }) : null;
          if (hand) byHand.push({ h, hand });
        }
      }
    } catch (e) {
      console.warn('[ForgeErr] challenges: reading the records before giving free days', e);
      setBusy(null);
      return flash(failWords(e));
    }
    if (one !== null && byHand[0]) {
      setBusy(null);
      return setQuestion(byHand[0]);
    }
    await confirm(who.filter((h) => !byHand.some((q) => q.h === h)), true, one, byHand.length);
  };
  // R-1369 (0222): a prize that the owner gave by hand is marked, so nobody gives it again. No plan changes.
  const mark = async (h: Hitter, undo: boolean) => {
    if (undo && !window.confirm(t('Take the mark back? {name} keeps the days that you gave by hand.', { name: h.name }))) return;
    setBusy(h.memberId);
    try {
      await challengesApi.markPrizeByHand(ownerKey, c.id, h.memberId, undo);
      flash(undo ? t('The mark is taken back.') : t('Marked as given.'));
    } catch (e) {
      console.warn('[ForgeErr] challenges: marking a prize as given by hand', e);
      flash(failWords(e));
    } finally {
      await reload();
      setBusy(null);
    }
  };
  const copy = async () => {
    const ok = await copyText(winnersText(c));
    flash(ok ? t('List copied. You can paste it into WhatsApp.') : t('Could not copy. Select the names and copy them by hand.'));
  };
  return (
    <div style={{ marginTop: space.md }}>
      <p style={{ ...quiet, color: color.ink, fontWeight: 700 }}>{reachedWords(c)}</p>
      {c.hitters.length > 0 && (
        <>
          {(c.status !== 'ended' || c.hitters.some((h) => needsConfirm(h) || canGiveNow(h) || needsHand(h))) && (
            <p style={{ ...small, marginTop: space.xs }}>{countedWords(c.measure)}</p>
          )}
          <ul aria-label={t('Members who reached the goal of {title}', { title: c.title })} style={{ margin: `${space.sm}px 0 0`, padding: 0, listStyle: 'none', display: 'grid', gap: c.hitters.some((h) => canEdit && h.reward) ? space.lg : space.xs }}>
            {c.hitters.map((h) => {
              const ask = canEdit && needsConfirm(h);
              const now = canEdit && canGiveNow(h);
              const reward = ask ? null : rewardWords(h, canEdit);
              return (
                <li
                  key={h.memberId}
                  style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between', fontFamily: font.body, fontSize: 14, color: color.ink }}
                >
                  <span style={{ fontWeight: 700 }}>{h.name}</span>
                  <span style={{ color: color.inkSecondary }}>{[h.phone, winnerValue(c.measure, h)].filter(Boolean).join(' · ')}</span>
                  {reward && (
                    <span style={{ flexBasis: '100%', fontSize: 13, fontWeight: needsHand(h) ? 700 : 400, color: needsHand(h) ? color.ink : color.inkSecondary }}>
                      {reward}
                    </span>
                  )}
                  {canEdit && renewHint(h) && <span style={{ ...small, flexBasis: '100%' }}>{renewHint(h)}</span>}
                  {canEdit && (needsHand(h) || markedPrize(h)) && (
                    <span style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
                      {now && h.reward && (
                        <Button data-testid="prize-give" needsInternet disabled={busy !== null} onClick={() => void give([h], h.memberId)} ariaLabel={`${giveLabel(h.reward.days)}: ${h.name}`}>
                          {busy === h.memberId ? t('Saving…') : giveLabel(h.reward.days)}
                        </Button>
                      )}
                      <Button
                        variant={needsHand(h) ? 'ghost' : 'quiet'}
                        needsInternet
                        disabled={busy !== null}
                        onClick={() => void mark(h, !needsHand(h))}
                        data-testid={needsHand(h) ? 'prize-mark-given' : 'prize-mark-undo'}
                        ariaLabel={`${needsHand(h) ? t('Mark as given') : t('Undo')}: ${h.name}`}
                      >
                        {busy === h.memberId && !now ? t('Saving…') : needsHand(h) ? t('Mark as given') : t('Undo')}
                      </Button>
                    </span>
                  )}
                  {ask && h.reward && (
                    <span style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
                      <Button
                        data-testid="prize-give"
                        needsInternet
                        disabled={busy !== null}
                        onClick={() => void give([h], h.memberId)}
                        ariaLabel={`${giveLabel(h.reward.days)}: ${h.name}`}
                      >
                        {busy === h.memberId ? t('Saving…') : giveLabel(h.reward.days)}
                      </Button>
                      <Button data-testid="prize-skip" variant="ghost" needsInternet disabled={busy !== null} onClick={() => skip(h)} ariaLabel={`${t('Skip')}: ${h.name}`}>
                        {t('Skip')}
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {/* For the whole list: away from the last winner's own Give, and not in its colour. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg, paddingTop: space.md, borderTop: `1px solid ${color.border}` }}>
            {waiting.length > 1 && (
              <Button data-testid="prize-give-all" variant="ghost" needsInternet disabled={busy !== null} onClick={() => void give(waiting, null)}>
                {busy === 'all' ? t('Saving…') : giveAllLabel(waiting.length)}
              </Button>
            )}
            <Button variant="ghost" onClick={copy}>
              {t('Copy this list')}
            </Button>
            {c.status !== 'cancelled' && (
              <Button variant="quiet" onClick={() => navigate('/members')}>
                {t('Open Members')}
              </Button>
            )}
          </div>
          {note && <p style={{ ...small, marginTop: space.sm }}>{note}</p>}
        </>
      )}
      {question && question.h.reward && (
        <Sheet
          title={t('Was this the reward?')}
          onClose={() => setQuestion(null)}
          footer={
            <>
              <Button
                wrap
                needsInternet
                data-testid="challenge-by-hand-yes"
                onClick={() => {
                  setQuestion(null);
                  void mark(question.h, false);
                }}
              >
                {t('Yes, it is done')}
              </Button>
              <Button
                wrap
                variant="ghost"
                needsInternet
                data-testid="challenge-by-hand-no"
                onClick={() => {
                  setQuestion(null);
                  void confirm([question.h], true, question.h.memberId);
                }}
              >
                {oneOrMany(question.h.reward.days, t('No, give 1 more day'), t('No, give {n} more days', { n: question.h.reward.days }))}
              </Button>
            </>
          }
        >
          <p data-testid="challenge-by-hand" style={{ ...quiet, color: color.ink, overflowWrap: 'anywhere' }}>
            {t('{name} got {days} by hand on {day} ({reason}).', {
              name: question.h.name,
              days: oneOrMany(question.hand.days, t('1 extra day'), t('{n} extra days', { n: question.hand.days })),
              day: formatDay(dateISOFromEpoch(question.hand.at)),
              reason: question.hand.reason,
            })}
          </p>
          <p style={{ ...quiet, marginTop: space.sm, color: color.ink }}>{t('If this was the reward for “{title}”, no more days are needed. If it was for something else, tap “No”.', { title: c.title })}</p>
        </Sheet>
      )}
    </div>
  );
}

function ChallengeCard({
  c,
  today,
  canEdit,
  autoRewards,
  onChange,
  onReplace,
  onCancel,
  flash,
  showWinners,
  ownerKey,
  reload,
}: {
  c: Challenge;
  today: string;
  canEdit: boolean;
  autoRewards: boolean;
  onChange?: () => void;
  /** F673: end this one and start a new one in one step. */
  onReplace?: () => void;
  /** Missing on one that has ended (F673). */
  onCancel?: () => void;
  flash: (m: string) => void;
  showWinners?: boolean;
} & WinnerLinks) {
  return (
    <Card style={{ marginBottom: space.lg }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0, fontFamily: font.display, fontSize: 18, fontWeight: 700, color: color.ink }}>{c.title}</h2>
        <Pill tone={c.settling ? 'muted' : c.status === 'running' ? 'good' : 'accent'}>{c.settling ? t('Ended') : statusLabel(c.status)}</Pill>
      </div>
      <p style={{ ...quiet, marginTop: space.xs, color: color.ink }}>{askWords(c)}</p>
      <p style={{ ...small, marginTop: space.xs }}>
        {periodWords(c)} · {whenWords(c, today)}
      </p>
      {c.settling && <p style={{ ...quiet, marginTop: space.sm, color: color.ink }}>{settlingWords(c.measure)}</p>}
      {showWinners && <Winners c={c} canEdit={canEdit} autoRewards={autoRewards} flash={flash} ownerKey={ownerKey} reload={reload} />}
      {!c.settling && <p style={{ ...small, marginTop: space.md }}>{t(MEMBERS_SEE_CHALLENGE)}</p>}
      {canEdit && onCancel && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
          {onChange && (
            <Button variant="ghost" needsInternet onClick={onChange}>
              {t('Change')}
            </Button>
          )}
          {onReplace && (
            <Button data-testid="challenge-replace" variant="ghost" needsInternet onClick={onReplace}>
              {t('Replace this challenge')}
            </Button>
          )}
          <Button variant="quiet" tone="danger" needsInternet onClick={onCancel}>
            {t('Cancel challenge')}
          </Button>
        </div>
      )}
    </Card>
  );
}

function PastRow({
  c,
  open = false,
  canEdit,
  autoRewards,
  flash,
  ownerKey,
  reload,
}: { c: Challenge; /** Its winners wait: the list is open. */ open?: boolean; canEdit: boolean; autoRewards: boolean; flash: (m: string) => void } & WinnerLinks) {
  return (
    <details open={open || undefined} style={{ borderTop: `1px solid ${color.border}`, paddingTop: space.sm }}>
      <summary style={{ cursor: 'pointer', fontFamily: font.body, fontSize: 15, color: color.ink }}>
        <strong>{c.title}</strong>
        <span style={{ color: color.inkSecondary }}>
          {' · '}
          {periodWords(c)}
          {' · '}
          {c.status === 'cancelled' ? t('Cancelled') : pastSummary(c, canEdit)}
        </span>
      </summary>
      <p style={{ ...small, marginTop: space.sm }}>{askWords(c)}</p>
      {c.status !== 'cancelled' && <Winners c={c} canEdit={canEdit} autoRewards={autoRewards} flash={flash} ownerKey={ownerKey} reload={reload} />}
    </details>
  );
}

// ---------------------------------------------------------------- the form

function ChallengeForm({
  ownerKey,
  start,
  ready,
  replaces,
  answer,
  today,
  reload,
  onClose,
  onSaved,
}: {
  ownerKey: string;
  start: ChallengeDraft;
  /** A ready-made card's form: its name and what counts stay as they are; Save turns it on. */
  ready: boolean;
  /** F673: opened with "Replace this challenge". */
  replaces: Challenge | null;
  /** The newest list: what is in the way, what this server takes, and if it counts visits (0223). */
  answer: ChallengesAnswer;
  today: string;
  reload: () => Promise<void>;
  onClose: () => void;
  /** `said`: the words for a replace. */
  onSaved: (payload: ChallengePayload, said?: string) => Promise<void>;
}) {
  const { checkins, limits = OLD_LIMITS, canReplace = false } = answer;
  const free = limits.pastDays > 0;
  const [d, setD] = useState<ChallengeDraft>(start);
  const [tried, setTried] = useState<ChallengePayload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [way, setWay] = useState<'move' | 'cancel'>('move');
  const checked = useMemo(() => challengePayload(d, today, { limits, savedStart: start.id ? start.startsOn : null }), [d, today, limits, start]);
  // F673: what is in the way of a NEW challenge. One that is being changed keeps the server's own "these days are taken".
  const plan = useMemo(() => (canReplace && checked.payload && !checked.payload.id ? replacePlan(answer.challenges, checked.payload) : null), [canReplace, checked, answer]);
  const blocked = plan && checked.payload ? blockedWords(plan, checked.payload, today) : null;
  const replacing = plan !== null && blocked === null && (plan.old !== null || plan.later.length > 0);
  const set = (next: ChallengeDraft) => {
    setError(null);
    setD(next);
  };

  const save = async () => {
    if (saving) return;
    if (!checked.payload) return setError(checked.problem);
    if (blocked) return setError(blocked);
    const savedPrize = start.id ? Number(start.prizeDays) : null;
    if (!saveQuestions(checked.payload, savedPrize, answer.offerRuns === true).every((q) => window.confirm(q))) return;
    if (replacing && plan) return replace(checked.payload, plan);
    setSaving(true);
    setError(null);
    try {
      // A saved challenge: only what was changed here goes on top of the newest one (R-1205).
      const now = start.id ? await challengesApi.getChallenges(ownerKey) : null;
      if (now && !now.canEdit) throw new Error('no answer for the challenges');
      const newest = now?.challenges.find((c) => c.id === start.id);
      const sent = ownChallenge(start, checked.payload, newest, today, tried, limits);
      setTried([...tried, checked.payload]);
      await challengesApi.saveChallenge(ownerKey, sent);
      await onSaved(sent);
    } catch (e) {
      console.warn('[ForgeErr] challenges: saving', e);
      setError(failWords(e));
      setSaving(false);
    }
  };

  const replace = async (sent: ChallengePayload, now: ReplacePlan) => {
    const said = replacedToast(sent, now, way);
    const oldId = now.old?.id ?? null;
    const later = now.later.length > 0 ? { do: way, seen: now.later.map(({ c }) => ({ id: c.id, startsOn: c.startsOn, endsOn: c.endsOn })) } : null;
    setSaving(true);
    setError(null);
    try {
      await challengesApi.replaceChallenge(ownerKey, oldId, sent, later);
      await onSaved(sent, said);
    } catch (e) {
      console.warn('[ForgeErr] challenges: replacing', e);
      // The answer can be lost after the server did it, and a second tap is told GONE: the list knows.
      try {
        const list = await challengesApi.getChallenges(ownerKey);
        if (isSavedAlready(list.challenges, sent, oldId)) return await onSaved(sent, said);
        await reload();
      } catch (again) {
        console.warn('[ForgeErr] challenges: reading the list after a replace', again);
      }
      setError(failWords(e));
    } finally {
      setSaving(false);
    }
  };

  // What members will read, in the owner's language: the dates, the goal, the reward.
  const p = checked.payload;
  const preview = p
    ? [
        t(READY_WORDS.runs, { start: formatDayShort(p.startsOn), end: formatDay(p.endsOn) }),
        tl(readyAsk(p.measure, p.goal, diffDays(p.startsOn, p.endsOn) + 1)),
        tl(readyReward(p.prizeDays)),
      ].join(' ')
    : null;
  const measures = [
    { value: 'workouts', label: t('Workouts') },
    { value: 'kg', label: t('Kg lifted') },
    ...(checkins || d.measure === 'checkins' ? [{ value: 'checkins', label: t('Visits') }] : []),
  ];
  const days = p ? diffDays(p.startsOn, p.endsOn) + 1 : null;
  const goalLabel =
    d.measure === 'kg' ? t('Goal (kg lifted in total)') : d.measure === 'checkins' ? t('Goal (number of days with a visit)') : t('Goal (number of workouts)');
  const goalHint =
    d.measure === 'kg'
      ? t('Total kg that each member lifts on the days of the challenge, from the workouts saved in the app. From app version 0.88.0, pull-ups and dips count only the added weight. For these two, older versions also count body weight.')
      : d.measure === 'checkins'
        ? t('A member counts once a day, however they check in.')
        : free && days !== null
          ? t('The app counts up to 3 workouts a day for each member, so {days} days can reach {max} at most.', { days, max: goalReach(days) })
          : t('The app counts up to 3 workouts a day for each member.');

  return (
    <Sheet
      title={replaces ? t('Replace the running challenge') : ready ? d.title : d.id ? t('Change the challenge') : t('New challenge')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Not now')}
          </Button>
          <Button data-testid="challenge-save" wrap needsInternet disabled={saving} onClick={save}>
            {saving ? t('Saving…') : replaces ? t('Replace challenge') : replacing && plan?.old ? t('Replace “{title}” instead', { title: plan.old.title }) : d.id ? t('Save changes') : ready ? t(READY_WORDS.turnOn) : t('Start challenge')}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {ready ? (
        <p style={{ ...quiet, marginBottom: space.md }}>{t(d.id ? READY_WORDS.formIntroUpcoming : READY_WORDS.formIntro, { title: d.title })}</p>
      ) : (
        <>
          <TextField
            label={t('Name')}
            value={d.title}
            onChange={(v) => set({ ...d, title: v })}
            placeholder={t('November challenge')}
            hint={t('Members see this name. At most 60 letters.')}
          />
          <div style={{ marginTop: space.md }}>
            <ChipToggle variant="tabs" label={t('What counts')} options={measures} value={d.measure} onChange={(v) => set(withMeasure(d, v as ChallengeMeasure))} />
          </div>
        </>
      )}
      <TextField label={goalLabel} value={d.goal} onChange={(v) => set({ ...d, goal: v })} inputMode={d.measure === 'kg' ? 'decimal' : 'numeric'} hint={goalHint} />
      <DayField label={t('First day')}
        value={d.startsOn}
        onChange={(v) => set({ ...d, startsOn: v })}
        hint={
          (free ? pastStartWords(d.measure, d.startsOn, today) : null) ??
          (free ? t('Pick a day from {n} days ago to 60 days from today.', { n: limits.pastDays }) : t('Today or a later day, up to 60 days from today.'))
        }
      />
      <TextField label={t('How many days')} value={d.days} onChange={(v) => set({ ...d, days: v })} inputMode="numeric" hint={[t('From 7 to 31 days.'), lastDayWords(d)].filter(Boolean).join(' ')} />
      <TextField
        label={t('Free days for each member who reaches the goal')}
        value={d.prizeDays}
        onChange={(v) => set({ ...d, prizeDays: v })}
        inputMode="numeric"
        hint={`${t('From 0 to {max}. You check each winner before the days are added.', { max: limits.prizeMax })} ${t('Pass members (Fitpass, Cult) take part, but get no free days.')}`}
      />
      {replacing && plan && p && (
        <div data-testid="replace-box" style={{ display: 'grid', gap: space.xs, marginTop: space.md, padding: space.md, border: `1px solid ${color.accent}`, borderRadius: radius.md }}>
          {plan.old && endsWords(plan.old, p).map((line) => (
            <p key={line} style={{ ...quiet, color: color.ink, overflowWrap: 'anywhere' }}>
              {line}
            </p>
          ))}
          {laterWords(plan.later).map((line) => (
            <p key={line} style={{ ...quiet, color: color.ink, overflowWrap: 'anywhere' }}>
              {line}
            </p>
          ))}
          {plan.later.length > 0 && (
            <ChipToggle label={t('The later challenge')} wrap options={laterChoices(plan.later)} value={way} onChange={(v) => setWay(v as 'move' | 'cancel')} />
          )}
          {plan.later.length > 0 && way === 'move' && <p style={quiet}>{gapWords()}</p>}
        </div>
      )}
      {blocked && <p style={{ ...quiet, marginTop: space.md, color: color.ink, fontWeight: 700 }}>{blocked}</p>}
      <p aria-live="polite" style={{ ...quiet, marginTop: space.md, color: color.ink }}>
        {preview ?? t('Fill in the boxes above to see your challenge in words.')}
      </p>
    </Sheet>
  );
}

// ---------------------------------------------------------------- the leaderboard

function Leaderboard({
  ownerKey,
  board,
  canEdit,
  reload,
  flash,
}: {
  ownerKey: string;
  board: BoardAnswer;
  canEdit: boolean;
  reload: () => Promise<void>;
  flash: (m: string) => void;
}) {
  const [tab, setTab] = useState<BoardMeasure>('workouts');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows = tab === 'kg' ? board.kg : board.workouts;

  const hide = async (memberId: string, name: string, hidden: boolean) => {
    if (busy) return;
    setBusy(memberId);
    setError(null);
    try {
      await challengesApi.hideOnBoard(ownerKey, memberId, hidden);
      await reload();
      flash(hidden ? t('{name} is hidden from the leaderboard.', { name }) : t('{name} is on the leaderboard again.', { name }));
    } catch (e) {
      console.warn('[ForgeErr] challenges: hiding on the leaderboard', e);
      setError(failWords(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>{t('Leaderboard · last 30 days')}</SectionTitle>
      <p style={small}>
        {board.members === 0
          ? t('No member has logged a workout in the last 30 days yet.')
          : t('{n} of your members trained in the last 30 days.', { n: board.members })}{' '}
        {t(MEMBERS_SEE_LEADERBOARD)}
      </p>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <div style={{ marginTop: space.md }}>
        <ChipToggle
          variant="tabs"
          label={t('Rank by')}
          options={[
            { value: 'workouts', label: measureLabel('workouts') },
            { value: 'kg', label: measureLabel('kg') },
          ]}
          value={tab}
          onChange={(v) => setTab(v as BoardMeasure)}
        />
      </div>
      {rows.length === 0 ? (
        <p style={{ ...quiet, marginTop: space.md }}>{tab === 'kg' ? t('No kg to show yet. Totals appear after members save a workout with weights in the MettleUp app.') : t('Nobody to show yet. Totals appear after members train and open the MettleUp app.')}</p>
      ) : (
        <ol aria-label={t('Top {n} by {what}', { n: rows.length, what: measureLabel(tab).toLowerCase() })} style={{ margin: `${space.md}px 0 0`, padding: 0, listStyle: 'none', display: 'grid', gap: space.sm }}>
          {rows.map((r) => (
            <BoardLine key={r.memberId} row={r} measure={tab} canEdit={canEdit} busy={busy === r.memberId} onHide={(hidden) => void hide(r.memberId, r.name, hidden)} />
          ))}
        </ol>
      )}

      {board.hiddenMembers.length > 0 && (
        <div style={{ marginTop: space.lg }}>
          <p style={{ ...quiet, color: color.ink, fontWeight: 700 }}>{t('Hidden from members')}</p>
          <ul aria-label={t('Hidden from the leaderboard')} style={{ margin: `${space.xs}px 0 0`, padding: 0, listStyle: 'none', display: 'grid', gap: space.xs }}>
            {board.hiddenMembers.map((h) => (
              <li key={h.memberId} style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', justifyContent: 'space-between', fontFamily: font.body, fontSize: 14, color: color.ink }}>
                <span>{h.name}</span>
                {canEdit && (
                  <Button variant="quiet" needsInternet disabled={busy === h.memberId} ariaLabel={t('Show {name} on the leaderboard again', { name: h.name })} onClick={() => void hide(h.memberId, h.name, false)}>
                    {t('Show again')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function BoardLine({ row, measure, canEdit, busy, onHide }: { row: BoardRow; measure: BoardMeasure; canEdit: boolean; busy: boolean; onHide: (hidden: boolean) => void }) {
  return (
    <li
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: space.sm,
        padding: `${space.xs}px ${space.sm}px`,
        border: `1px solid ${color.border}`,
        borderRadius: radius.md,
        opacity: row.hidden ? 0.7 : 1,
      }}
    >
      <span style={{ minWidth: 28, fontFamily: font.display, fontWeight: 700, color: color.ink }}>{row.rank}</span>
      <span style={{ flex: 1, minWidth: 120, fontFamily: font.body, fontSize: 14, color: color.ink }}>
        <strong>{row.name}</strong>
        {row.phone && <span style={{ color: color.inkSecondary }}>{` · ${row.phone}`}</span>}
      </span>
      <span style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>{valueWords(measure, row.value)}</span>
      {row.hidden && <Pill>{t('Hidden')}</Pill>}
      {canEdit && (
        <Button
          variant="quiet"
          needsInternet
          disabled={busy}
          ariaLabel={row.hidden ? t('Show {name} on the leaderboard again', { name: row.name }) : t('Hide {name} from the leaderboard', { name: row.name })}
          onClick={() => onHide(!row.hidden)}
        >
          {row.hidden ? t('Show again') : t('Hide from the leaderboard')}
        </Button>
      )}
    </li>
  );
}
