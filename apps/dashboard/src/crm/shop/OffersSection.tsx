/**
 * Messages & offers → Workout offer (OWNER-INBOX #49 step 2, 23 Oct 2026; R-82). The owner starts
 * "Train 10 times in 30 days, get 3 extra days" and picks how the days are given: by themselves when
 * a member qualifies, or by the desk with one tap. The list shows who joined, each member's count
 * (the SERVER's count: dates the phone sent that match a check-in in the register), "Ready for
 * reward" with one-tap Give (owner and front desk), and rewards given, each of which the owner can
 * take back. Server: supabase/migrations/0025_workout_offer.sql; words and states:
 * logic/workoutOffer.ts.
 *
 * Needs the gym's records online (the server matches dates against the online register) and a
 * server with 0025; otherwise it says so in one plain line.
 */

import { countOf } from '../logic/plural';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth, useCan } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { locationInUse } from '../logic/checkinSpot';
import { offerTwiceQuestion } from '../logic/challengeReplace';
import { addDays, dateISOFromEpoch, formatDay } from '../logic/dates';
import {
  OFFER_LIMITS,
  STATE_WORDS,
  byLocationLine,
  canGive,
  checkDraft,
  countsLine,
  givenLine,
  memberState,
  handDaysFor,
  markedByHand,
  modeWords,
  offerErrorWords,
  offerRuleLine,
  bigGiftQuestion,
  offerSum,
  offerTitle,
  progressLine,
  runningOffer,
  startingDraft,
  type CheckedDraft,
  type OfferDraft,
  type OfferMember,
  type OfferMemberState,
  type OffersAnswer,
  type WorkoutOffer,
} from '../logic/workoutOffer';
import { useCrm } from '../store';
import { Button, Card, ChipToggle, EmptyState, ErrorBanner, Pill, SectionTitle, Sheet, TOUCH, TextField, Toast, color, font, radius, space, useIsCompact, type Tone } from '../ui/kit';
import { Link } from '../ui/router';
import * as api from './api';
import { getCheckinSpot } from './checkinSpotApi';
import { probeOffers, type OfferServer } from './offerServer';
import { errorWords } from './logic';
import { usePoll } from './ShopProvider';
import { DayField } from '../ui/DayField';

const quiet = { margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkSecondary } as const;

const STATE_TONE: Record<OfferMemberState, Tone> = {
  in: 'muted',
  ready: 'accent',
  given: 'good',
  takenBack: 'warn',
  left: 'muted',
  ended: 'muted',
};

/** Plain words for any failed offer call. */
function failWords(e: unknown): string {
  return offerErrorWords(e) ?? errorWords(e);
}

export function OffersSection() {
  const { session } = useAuth();
  const allowed = useCan();
  const owner = allowed('manageGym');
  const { snapshot, today, refreshNow, freshSnapshot } = useCrm();
  const compact = useIsCompact();
  const online = Boolean(session?.online);
  const key = online ? (session?.ownerKey ?? null) : null;

  const [server, setServer] = useState<OfferServer>('unknown');
  const [answer, setAnswer] = useState<OffersAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const flash = useCallback((m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  /** True while the banner shows a failed refresh (a later good refresh clears it; an action's own error stays). */
  const pollFailed = useRef(false);
  const load = useCallback(async () => {
    if (!key) return;
    try {
      const r = await probeOffers(key);
      setServer(r.server);
      if (r.server === 'yes') setAnswer(r.answer);
      if (pollFailed.current) {
        pollFailed.current = false;
        setError(null);
      }
    } catch (e) {
      pollFailed.current = true;
      setError(failWords(e));
    }
  }, [key]);

  usePoll(load, 2 * 60_000, key !== null); // R-522: was 30 s; in view only

  // F221: the words name check-in by location only when this gym uses it. The owner's screen asks for the spot; the front
  // desk may not, and goes by the visits and the members.
  const [spotOn, setSpotOn] = useState(false);
  useEffect(() => {
    setSpotOn(false);
    if (!owner || !key) return undefined;
    let live = true;
    getCheckinSpot(key)
      .then((r) => {
        if (live && r !== 'missing') setSpotOn(r.spot?.on === true && !r.branches);
      })
      .catch((e: unknown) => console.warn('[workout offer] reading the check-in spot', e));
    return () => {
      live = false;
    };
  }, [owner, key]);
  const location = useMemo(
    () => locationInUse({ spotOn, visits: snapshot.visits, offerMembers: answer?.members ?? [] }),
    [spotOn, snapshot.visits, answer],
  );

  // R-1369: the member got days by hand since they joined the offer: asked first if these were the reward.
  const [rewardQuestion, setRewardQuestion] = useState<{ offer: WorkoutOffer; member: OfferMember; hand: { days: number; at: number; reason: string } } | null>(null);

  const names = useMemo(() => new Map(snapshot.members.map((m) => [m.id, m.fullName])), [snapshot.members]);

  /** One action, then the list again and the gym's records (a reward moved a plan's last day). */
  const act = async (id: string, fn: () => Promise<string>) => {
    if (busy) return;
    setBusy(id);
    setError(null);
    try {
      flash(await fn());
    } catch (e) {
      pollFailed.current = false;
      setError(failWords(e));
    } finally {
      setBusy(null);
      await load();
      await refreshNow();
    }
  };

  const give = (o: WorkoutOffer, m: OfferMember) =>
    act(`give:${m.rosterId}`, async () => {
      const r = await api.giveReward(key!, o.id, m.rosterId);
      const name = names.get(m.rosterId) ?? 'The member';
      const end = r.newEnd ? ` New last day: ${formatDay(r.newEnd)}.` : '';
      return r.alreadyGiven ? `${name} already has the reward.${end}` : `${countOf(r.days, 'day')} added for ${name}.${end}`;
    });

  /** R-1369: the records are read again first: another desk may have given days one minute ago. */
  const askOrGive = async (o: WorkoutOffer, m: OfferMember) => {
    if (busy) return;
    setBusy(`give:${m.rosterId}`);
    setError(null);
    let hand: ReturnType<typeof handDaysFor>;
    try {
      hand = handDaysFor(m, (await freshSnapshot()).memberships);
    } catch (e) {
      console.warn('[ForgeErr] workout offer: reading the records before a reward', e);
      setError(failWords(e));
      return;
    } finally {
      setBusy(null);
    }
    if (hand) setRewardQuestion({ offer: o, member: m, hand });
    else await give(o, m);
  };

  if (!online) {
    return (
      <Card>
        <EmptyState
          title="Workout offers need your gym online"
          body="The offer checks each workout against your check-in register on the server. Put your gym's records online first (Settings → Sign-in & data)."
        />
      </Card>
    );
  }

  if (server === 'no') {
    return (
      <Card>
        <SectionTitle>Workout offer</SectionTitle>
        <p style={{ ...quiet, fontSize: 14, color: color.ink }}>Workout offers in the app are not switched on for your gym yet.</p>
        <p style={{ ...quiet, marginTop: space.sm }}>
          Until then, you can give a member free days by hand: open the member, then Freeze / extra days.
        </p>
      </Card>
    );
  }

  if (answer === null) {
    return (
      <>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Card>
          <EmptyState title="Loading…" />
        </Card>
      </>
    );
  }

  const running = runningOffer(answer.offers);
  const day = answer.today ?? today;

  return (
    <>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {!running && owner && key && (
        <StartOfferForm
          today={day}
          compact={compact}
          location={location}
          busy={busy === 'start'}
          challengePrize={answer.challengePrize ?? null}
          onStart={(offer) =>
            void act('start', async () => {
              await api.saveOffer(key, offer);
              return 'Offer started. Members see it in the MettleUp app now.';
            })
          }
        />
      )}
      {!running && !owner && (
        <Card style={{ marginBottom: space.lg }}>
          <EmptyState title="No workout offer running" body="The owner starts one in Messages & offers." />
        </Card>
      )}

      {answer.offers.map((o) => (
        <OfferCard
          key={o.id}
          offer={o}
          members={answer.members.filter((m) => m.offerId === o.id)}
          today={day}
          owner={owner}
          location={location}
          busy={busy}
          nameOf={(id) => names.get(id) ?? null}
          onMode={(auto) =>
            key &&
            void act(`mode:${o.id}`, async () => {
              await api.saveOffer(key, { id: o.id, autoGive: auto });
              return auto ? 'MettleUp now gives the days when a member qualifies.' : 'The desk now gives the days with one tap.';
            })
          }
          onStop={() => {
            if (!key || !window.confirm('Stop this offer? Nobody new can join. Members already in keep their days to finish.')) return;
            void act(`stop:${o.id}`, async () => {
              await api.stopOffer(key, o.id);
              return 'Offer stopped. Members already in can still finish.';
            });
          }}
          onGive={(m) => {
            if (!key) return;
            void askOrGive(o, m);
          }}
          onTakeBack={(m) => {
            const name = names.get(m.rosterId) ?? 'this member';
            if (key && markedByHand(m)) {
              if (!window.confirm(`Take the mark back? ${name} keeps the days that you gave by hand.`)) return;
              void act(`undo:${m.rosterId}`, async () => {
                await api.markRewardByHand(key, o.id, m.rosterId, null);
                return 'The mark is taken back. Only the owner can give this reward now.';
              });
              return;
            }
            if (!key || !window.confirm(`Take back ${countOf(m.givenDays ?? o.rewardDays, 'reward day')} from ${name}? Their plan's last day goes back.`)) return;
            void act(`undo:${m.rosterId}`, async () => {
              const r = await api.undoReward(key, o.id, m.rosterId);
              return `Reward taken back. Last day: ${formatDay(r.endsOn)}.`;
            });
          }}
        />
      ))}
      {rewardQuestion && key && (
        <Sheet
          title="Was this the reward?"
          onClose={() => setRewardQuestion(null)}
          footer={
            <>
              <Button
                wrap
                needsInternet
                data-testid="offer-by-hand-yes"
                onClick={() => {
                  const { offer: o, member: m, hand } = rewardQuestion;
                  setRewardQuestion(null);
                  void act(`give:${m.rosterId}`, async () => {
                    await api.markRewardByHand(key, o.id, m.rosterId, hand.days);
                    return 'Marked as given. No more days were added.';
                  });
                }}
              >
                Yes, it is done
              </Button>
              <Button
                wrap
                variant="ghost"
                needsInternet
                data-testid="offer-by-hand-no"
                onClick={() => {
                  const { offer: o, member: m } = rewardQuestion;
                  setRewardQuestion(null);
                  void give(o, m);
                }}
              >
                {`No, give ${countOf(rewardQuestion.offer.rewardDays, 'more day')}`}
              </Button>
            </>
          }
        >
          <p data-testid="offer-by-hand" style={{ ...quiet, fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>
            {`${names.get(rewardQuestion.member.rosterId) ?? 'This member'} got ${countOf(rewardQuestion.hand.days, 'extra day')} by hand on ${formatDay(dateISOFromEpoch(rewardQuestion.hand.at))} (${rewardQuestion.hand.reason}).`}
          </p>
          <p style={{ ...quiet, marginTop: space.sm, fontSize: 14, color: color.ink }}>If this was the reward for the workouts, no more days are needed.</p>
        </Sheet>
      )}
      {toast && <Toast message={toast} />}
    </>
  );
}

// ---------------------------------------------------------------- start an offer

function StartOfferForm({
  today,
  compact,
  location,
  busy,
  challengePrize,
  onStart,
}: {
  today: string;
  compact: boolean;
  /** Check-in by location is in use at this gym. */
  location: boolean;
  busy: boolean;
  /** F673: a running or coming challenge that gives free days too. */
  challengePrize: string | null;
  onStart: (offer: CheckedDraft) => void;
}) {
  const [draft, setDraft] = useState<OfferDraft>(() => startingDraft(today));
  const checked = checkDraft(draft, today);
  const set = (patch: Partial<OfferDraft>) => setDraft((d) => ({ ...d, ...patch }));
  // 3 digits, so 180 stays 180 and is refused in words, and never turns into 18.
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 3);
  const sum = offerSum(draft);
  const L = OFFER_LIMITS;
  const go = () => {
    if (!checked.ok) return;
    const asks = [bigGiftQuestion(checked.offer), offerTwiceQuestion(challengePrize)];
    if (!asks.every((ask) => ask === null || window.confirm(ask))) return;
    onStart(checked.offer);
  };

  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>Start a workout offer</SectionTitle>
      <p style={quiet}>
        A workout counts only on a day your register shows a check-in for that member, and only if they logged 20+ minutes with 6+ sets
        in the MettleUp app. Once per member. Members with a plan running can join.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', columnGap: space.md }}>
        <TextField label="Workouts" value={draft.workouts} inputMode="numeric" onChange={(v) => set({ workouts: digits(v) })} hint={`${L.workouts.min} to ${L.workouts.max}`} />
        <TextField
          label="Within (days of joining)"
          value={draft.windowDays}
          inputMode="numeric"
          onChange={(v) => set({ windowDays: digits(v) })}
          hint={t('{min} to {max}. The day of joining is day 1.', { min: L.windowDays.min, max: L.windowDays.max })}
        />
        <TextField label="Reward (extra days)" value={draft.rewardDays} inputMode="numeric" onChange={(v) => set({ rewardDays: digits(v) })} hint={`${L.rewardDays.min} to ${L.rewardDays.max}`} />
      </div>
      <p data-testid="offer-sum" aria-live="polite" style={{ margin: `${space.sm}px 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink, minHeight: 20 }}>
        {sum}
      </p>
      <DayField
        label="Members can join until"
        value={draft.joinUntil}
        onChange={(v) => set({ joinUntil: v })}
        hint={`Up to ${formatDay(addDays(today, L.joinAheadMax))}.`}
      />
      <div style={{ marginTop: space.md, fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>Check-ins that count</div>
      <ChipToggle
        label="Check-ins that count"
        wrap
        value={draft.countAppCheckins ? 'both' : 'desk'}
        onChange={(v) => set({ countAppCheckins: v === 'both' })}
        options={[
          { value: 'both', label: location ? t('Desk, QR poster and location') : 'Desk and QR poster' },
          { value: 'desk', label: 'Desk only' },
        ]}
      />
      <div style={{ marginTop: space.md, fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>How the days are given</div>
      <div role="group" aria-label="How the days are given" style={{ display: 'grid', gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: space.sm }}>
        <Choice label="I give them (the desk gives with one tap)" pressed={!draft.autoGive} onClick={() => set({ autoGive: false })} />
        <Choice label="MettleUp gives them when a member qualifies" pressed={draft.autoGive} onClick={() => set({ autoGive: true })} />
      </div>
      <p style={{ ...quiet, marginTop: space.sm }}>
        {draft.autoGive
          ? 'When a member reaches the target, the days are added to their plan at once. You see it in the list and on their page, and you can take it back. '
          : 'When a member reaches the target, they show as “Ready for reward”. The owner or the front desk gives the days with one tap. '}
        {draft.autoGive && location && `${t('When a workout was checked in by location only, the member waits under “Ready for reward” for your tap.')} `}
        No receipt and no GST: free days are not a sale.
      </p>

      <div style={{ marginTop: space.lg, fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginBottom: 5 }}>What members see</div>
      <div style={{ background: '#07080C', borderRadius: 12, padding: space.lg, border: `1px solid ${color.border}` }}>
        <div style={{ fontFamily: font.body, fontSize: 11, fontWeight: 700, letterSpacing: 0.4, color: '#FF8B4A', marginBottom: 4 }}>OFFER</div>
        {sum ? (
          <>
            <div style={{ fontFamily: font.display, fontSize: 15, fontWeight: 600, color: '#F4F5F8', overflowWrap: 'anywhere' }}>
              {offerTitle(Number(draft.workouts), Number(draft.windowDays), Number(draft.rewardDays))}
            </div>
            <div style={{ marginTop: 4, fontFamily: font.body, fontSize: 13, color: '#B9BFCC' }}>{offerRuleLine()}</div>
          </>
        ) : (
          <div style={{ fontFamily: font.body, fontSize: 13, color: '#B9BFCC' }}>{t('The offer shows here when the numbers are right.')}</div>
        )}
      </div>

      {!checked.ok && (
        <p role="status" style={{ ...quiet, marginTop: space.md, color: color.warning }}>
          {checked.problem}
        </p>
      )}
      <p style={{ ...quiet, marginTop: space.md }}>{t('You cannot change these numbers after the start. Members who join keep them.')}</p>
      <div style={{ marginTop: space.lg }}>
        <Button disabled={busy || !checked.ok} onClick={go} data-testid="offer-start">
          {busy ? 'Starting…' : 'Start offer'}
        </Button>
      </div>
    </Card>
  );
}

/** One of two choices that each need a full sentence: a big target that wraps, pressed when picked. */
function Choice({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      style={{
        appearance: 'none',
        minHeight: TOUCH,
        padding: '10px 12px',
        borderRadius: radius.md,
        border: `1px solid ${pressed ? 'transparent' : color.borderStrong}`,
        background: pressed ? color.accentSoft : 'transparent',
        color: pressed ? color.accentBright : color.ink,
        fontFamily: font.body,
        fontSize: 14,
        fontWeight: 600,
        textAlign: 'left',
        cursor: 'pointer',
        minWidth: 0,
        overflowWrap: 'anywhere',
      }}
    >
      {label}
    </button>
  );
}

// ---------------------------------------------------------------- one offer and its members

function OfferCard({
  offer,
  members,
  today,
  owner,
  location,
  busy,
  nameOf,
  onMode,
  onStop,
  onGive,
  onTakeBack,
}: {
  offer: WorkoutOffer;
  members: OfferMember[];
  today: string;
  owner: boolean;
  /** Check-in by location is in use at this gym. */
  location: boolean;
  busy: string | null;
  nameOf: (rosterId: string) => string | null;
  onMode: (auto: boolean) => void;
  onStop: () => void;
  onGive: (m: OfferMember) => void;
  onTakeBack: (m: OfferMember) => void;
}) {
  const runningNow = offer.stoppedAt === null;
  // Ready first, then in the offer, then the rest; by name inside each.
  const order: OfferMemberState[] = ['ready', 'takenBack', 'in', 'given', 'ended', 'left'];
  const rows = [...members].sort(
    (a, b) =>
      order.indexOf(memberState(a, today)) - order.indexOf(memberState(b, today)) ||
      (nameOf(a.rosterId) ?? '').localeCompare(nameOf(b.rosterId) ?? ''),
  );
  return (
    <Card style={{ marginBottom: space.lg, opacity: runningNow ? 1 : 0.85 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', marginBottom: 6 }}>
        <Pill tone={runningNow ? (offer.open ? 'good' : 'muted') : 'muted'}>{runningNow ? (offer.open ? 'Running' : 'Joining closed') : 'Stopped'}</Pill>
        <span style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
          {runningNow ? `Join until ${formatDay(offer.joinUntil)}` : `Started ${formatDay(offer.startsOn)}`}
        </span>
      </div>
      <div style={{ fontFamily: font.display, fontSize: 17, fontWeight: 600, color: color.ink, overflowWrap: 'anywhere' }}>{offer.title}</div>
      <p style={{ ...quiet, marginTop: 4, fontSize: 14, color: color.ink }}>{countsLine(offer)}</p>
      <p style={{ ...quiet, marginTop: 4 }}>
        {modeWords(offer.autoGive, location)}{' '}
        {!offer.countAppCheckins ? 'Only desk check-ins count.' : location ? t('Desk, QR poster and location check-ins count.') : 'Desk and QR poster check-ins count.'}
      </p>
      {owner && runningNow && (
        <div style={{ marginTop: space.md }}>
          <ChipToggle
            label="How the days are given"
            wrap
            value={offer.autoGive ? 'auto' : 'desk'}
            onChange={(v) => {
              if ((v === 'auto') !== offer.autoGive && busy === null) onMode(v === 'auto');
            }}
            options={[
              { value: 'desk', label: 'I give them' },
              { value: 'auto', label: 'By themselves' },
            ]}
          />
        </div>
      )}

      <div style={{ marginTop: space.lg, display: 'grid', gap: space.sm }}>
        {rows.length === 0 ? (
          <p style={quiet}>Nobody has joined yet. Members join from the Gym tab in the MettleUp app.</p>
        ) : (
          rows.map((m) => {
            const state = memberState(m, today);
            const name = nameOf(m.rosterId);
            return (
              <div
                key={m.rosterId}
                aria-label={`${name ?? 'A member (removed)'}: ${STATE_WORDS[state]}`}
                role="group"
                style={{ border: `1px solid ${color.border}`, borderRadius: 10, padding: space.md, background: color.surfaceSunken }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', justifyContent: 'space-between' }}>
                  {name ? (
                    <Link to={`/members/${m.rosterId}`}>
                      <span style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>{name}</span>
                    </Link>
                  ) : (
                    <span style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.inkSecondary }}>A member (removed)</span>
                  )}
                  <Pill tone={STATE_TONE[state]}>{STATE_WORDS[state]}</Pill>
                </div>
                <div style={{ ...quiet, marginTop: 4, fontSize: 12 }}>{progressLine(m, offer)}</div>
                {m.givenAt !== null && <div style={{ ...quiet, marginTop: 4, fontSize: 12, color: color.goodText }}>{givenLine(m)}</div>}
                {state === 'takenBack' && m.undoneByName && (
                  <div style={{ ...quiet, marginTop: 4, fontSize: 12 }}>{`Taken back by ${m.undoneByName}.`}</div>
                )}
                {/* F221: before free days are given, the owner and the desk read how many days are by location only. */}
                {canGive(m, owner) && m.byLocation > 0 && (
                  <div data-testid="offer-by-location" style={{ ...quiet, marginTop: space.sm, color: color.ink }}>
                    {byLocationLine(m.byLocation, m.counted)}
                    {offer.autoGive && <div>{t('Please look, then tap Give.')}</div>}
                  </div>
                )}
                {(canGive(m, owner) || (owner && m.givenAt !== null)) && (
                  <div style={{ marginTop: space.sm, display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
                    {canGive(m, owner) && (
                      <Button disabled={busy !== null} onClick={() => onGive(m)} ariaLabel={`Give ${countOf(offer.rewardDays, 'day')} to ${name ?? 'this member'}`}>
                        {busy === `give:${m.rosterId}` ? 'Giving…' : `Give ${countOf(offer.rewardDays, 'day')}`}
                      </Button>
                    )}
                    {owner && m.givenAt !== null && (
                      <Button variant="quiet" disabled={busy !== null} onClick={() => onTakeBack(m)} ariaLabel={`Take back the reward from ${name ?? 'this member'}`}>
                        Take back
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {owner && runningNow && (
        <div style={{ marginTop: space.lg, paddingTop: space.md, borderTop: `1px solid ${color.border}` }}>
          <Button variant="ghost" tone="danger" disabled={busy !== null} onClick={onStop}>
            Stop offer
          </Button>
        </div>
      )}
    </Card>
  );
}
