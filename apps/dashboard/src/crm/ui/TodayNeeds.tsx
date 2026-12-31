/**
 * F658 (R-1415): "Needs you", the first card of the calm Today page. It answers one question: who needs somebody now? One
 * line for each job, one button on each line; under them the members who stopped coming, each with a ready message. A line
 * is there only when it has something. The four request cards open in place, under their own line.
 * Rules and words: logic/todayCalm.ts and logic/needsYou.ts. The older words of the page: git history of screens/Today.tsx.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';

import { canOpen } from '../auth/permissions';
import { useAuth, useCan, useRole } from '../auth/AuthProvider';
import { getsAutoWish } from '../assistant/answer';
import { t } from '../lang/lang';
import { atRiskList, FEW_CHECKED_IN_BODY, JUST_BEGAN_BODY, fewAreCheckedIn, isRegisterInUse, registerJustBegan, JUST_QUIET_BODY, JUST_QUIET_TITLE, justQuiet } from '../logic/attendance';
import { APP_SENDS_WORDS } from '../logic/appSends';
import { endingSoon, hasPlansToRenew } from '../logic/audience';
import { cameInWithProblem, type CameInRow } from '../logic/cameInToday';
import { formatDay } from '../logic/dates';
import { enquiriesPath } from '../logic/enquiries';
import { feeDueRows } from '../logic/feeDue';
import { freshAt, lastLookFailed, subscribeFresh } from '../logic/freshness';
import { gymHasRecords, inTile, isBirthdayToday } from '../logic/homeTiles';
import { deskAskOf, sameNameOthers } from '../logic/deskAsk';
import { validateE164 } from '../logic/members';
import { writtenLast, wroteAbout } from '../logic/messageMarks';
import { formatINR } from '../logic/money';
import { callLine, callsToday, joinChosen, moneyBackLine, needsLines, NEEDS_ACTION, NEEDS_WORDS as W, type NeedsLine } from '../logic/needsYou';
import { PLAN_REQUEST_ASK_WORDS as ASK } from '../logic/planRequests';
import { firstLines, isSlot, namesLine, planAskers, quietJoins, SLOT_ANCHOR, SLOTS, STOPPED_FIRST, stoppedWords, type Say, type SlotKind } from '../logic/todayCalm';
import { deskOpenStep } from '../logic/openRequest';
import { rewardsToGive } from '../logic/workoutOffer';
import { mustGoBack, orderMoney, useShopPaid } from '../pay/shopPaid';
import { useAppSends, useAutoWish } from '../shop/birthdayAuto';
import { useMessageMarks, useWrittenOrder } from '../shop/messageMarks';
import { probeOffers } from '../shop/offerServer';
import { usePoll, useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import type { Enquiry, MemberView } from '../types';
import { AlertsRow, type AlertsHere } from './AlertsHere';
import { DeskAskCard } from './DeskAskCard';
import { JoinedOnlineCard } from './JoinedOnlineCard';
import { gradients } from '../../theme';
import { AnswerHomeContext, Button, Card, PlainCard, SheetHomeContext, TOUCH, color, font, radius, space } from './kit';
import { MessagedMark } from './MessagedMark';
import { useNeedsYou } from './NeedsYou';
import { HeldMoneyMark } from './offline';
import { useOffline } from './offlineContext';
import { askRow, type JoinToOpen } from './openRequest';
import { PhoneLinksCard } from './PhoneLinksCard';
import { PlanRequestsCard } from './PlanRequestsCard';
import { Link, navigate } from './router';
import { WhatsAppSheet } from './WhatsAppSheet';

const say = (s: Say): string => t(s.key, s.vars);

const small: CSSProperties = { fontFamily: font.body, fontSize: 13, lineHeight: 1.45, color: color.inkSecondary };
const strong: CSSProperties = { fontFamily: font.body, fontSize: 15, fontWeight: 600, lineHeight: 1.35, color: color.ink };

/** How long the first answer of the server may take before the card says that it did not come. */
const FIRST_LOOK_MS = 10_000;

// ---------------------------------------------------------------- what the lines are made of

/** The birthdays to wish and the plans to remind, as the ready messages count them (R-608, F592, R-1392); owner only. */
export function useNudges(): { birthdays: { text: string; names: Say | null } | null; ending: { text: string; also: string | null } | null } {
  const { memberViews, today } = useCrm();
  const may = canOpen(useRole(), '/messages');
  const wish = useAutoWish();
  const ids = wish instanceof Set ? wish : null;
  const { markOf } = useMessageMarks();
  const appSends = useAppSends();
  return useMemo(() => {
    if (!may) return { birthdays: null, ending: null };
    const now = Date.now();
    const wishes = wish === 'waiting' ? [] : memberViews.filter((v) => isBirthdayToday(v.member.dateOfBirth, today) && !(ids && getsAutoWish(v, ids)));
    const plans = memberViews.filter((v) => endingSoon(v, today));
    // F592: only the people who are left; once somebody is written to, one without a full number does not keep the line.
    const left = (list: MemberView[], kind: 'birthday' | 'ending'): MemberView[] => {
      const open = list.filter((v) => !wroteAbout(markOf(v.member.id), kind, now));
      return open.length === list.length ? open : open.filter((v) => validateE164(v.member.phone) !== null);
    };
    const b = left(wishes, 'birthday');
    const e = left(plans, 'ending');
    const byApp = plans.filter((v) => !wroteAbout(markOf(v.member.id), 'ending', now) && appSends('ending', v)).length;
    const birthdayText = b.length < wishes.length
      ? b.length === 1
        ? t('1 more birthday wish to send today')
        : t('{n} more birthday wishes to send today', { n: b.length })
      : ids
        ? b.length === 1
          ? t('1 member gets no automatic birthday wish today')
          : t('{n} members get no automatic birthday wish today', { n: b.length })
        : b.length === 1
          ? t('1 birthday today')
          : t('{n} birthdays today', { n: b.length });
    const endingText = e.length < plans.length
      ? e.length === 1
        ? t('1 more member to remind before their plan ends')
        : t('{n} more members to remind before their plan ends', { n: e.length })
      : e.length === 1
        ? t('1 plan ends in the next 7 days')
        : t('{n} plans end in the next 7 days', { n: e.length });
    return {
      birthdays: b.length ? { text: birthdayText, names: namesLine(b.map((v) => v.member.fullName)) } : null,
      ending: e.length ? { text: endingText, also: byApp === 0 ? null : byApp === 1 ? t(APP_SENDS_WORDS.one) : t(APP_SENDS_WORDS.many, { n: byApp }) } : null,
    };
  }, [may, memberViews, today, wish, ids, markOf, appSends]);
}

const NO_REWARDS = { rewards: 0, winners: 0 };

/**
 * #49 step 2: members who reached a workout offer's target, whose days wait for the desk (a server with 0025 only).
 * F673: with them the winners of ended challenges that wait for the owner (0236; the server says 0 to everybody else).
 */
function useRewardCount(): { rewards: number; winners: number } {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const [count, setCount] = useState(NO_REWARDS);
  const [server, setServer] = useState<'yes' | 'no' | 'unknown'>('unknown');
  const load = useCallback(async () => {
    if (!key) return;
    try {
      const r = await probeOffers(key);
      setServer(r.server);
      setCount(r.server === 'yes' ? { rewards: rewardsToGive(r.answer), winners: r.answer.challengeWinners ?? 0 } : NO_REWARDS);
    } catch (e) {
      console.warn('[ForgeErr] today: rewards to give', e);
    }
  }, [key]);
  usePoll(load, 60_000, key !== null && server !== 'no');
  return key ? count : NO_REWARDS;
}

/** The server's lists: read at least once, or still on their way, or no answer came. A gym without a server has them. */
function useFirstLook(): { state: 'read' | 'looking' | 'failed'; again: () => void } {
  const online = useAuth().session?.online === true;
  const { refreshAll } = useNeedsYou();
  const { refreshNow } = useCrm();
  const at = useSyncExternalStore(subscribeFresh, () => freshAt('needs'), () => null);
  // A request to join or to be added comes with the gym's records, the others with the lists: both must be answered.
  const broke = useSyncExternalStore(subscribeFresh, () => lastLookFailed('needs') || lastLookFailed('records'), () => false);
  const [round, setRound] = useState(0);
  const [late, setLate] = useState(-1);
  // The shop's orders have their own look (ShopProvider): a waiting order must not hide behind "nobody waits" either.
  const { cloud, ordersLoaded, ordersError } = useShop();
  const shop = online && cloud !== null;
  const waits = online && (at === null || (shop && !ordersLoaded && ordersError === null));
  useEffect(() => {
    if (!waits) return undefined;
    const timer = window.setTimeout(() => setLate(round), FIRST_LOOK_MS);
    return () => window.clearTimeout(timer);
  }, [waits, round]);
  const again = () => {
    setRound((r) => r + 1);
    void refreshAll();
    void refreshNow();
  };
  // Read before, and the newest look was not answered: what stands here may be old, so nobody says "nobody waits".
  if (!waits) return { state: (online && broke) || (shop && ordersError !== null) ? 'failed' : 'read', again };
  return { state: late === round ? 'failed' : 'looking', again };
}

/** "Plan ended 1 Nov · ₹1,500 due", "No plan bought", "₹800 due". */
function cameInDetail(r: CameInRow): string {
  const parts: string[] = [];
  if (r.noPlan) {
    const ended = r.view.current?.endsOn;
    parts.push(
      r.view.state === 'expired' && ended
        ? t('Plan ended {date}', { date: formatDay(r.view.coversUntil ?? ended) })
        : r.view.state === 'never'
          ? t('No plan bought')
          : t('No running plan today'),
    );
  }
  if (r.dueP > 0) parts.push(t('{amount} due', { amount: formatINR(r.dueP) }));
  return parts.join(' · ');
}

// ---------------------------------------------------------------- one line

interface Job {
  id: string;
  text: string;
  small?: string | null;
  /** The words under "Show 3 more", when `text` alone does not say why the line is there. */
  closed?: string;
  /** The one member of this line: a payment of theirs that is not saved is said here too (R-1183). */
  memberId?: string;
  action: string;
  go: () => void;
  testid: string;
}

/** The look of kit's Button, on a line that is one button itself: the words do the same as the button. */
function Pill({ first, children }: { first: boolean; children: ReactNode }) {
  return (
    <span
      style={{
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 40,
        minWidth: 72,
        padding: '6px 14px',
        borderRadius: radius.pill,
        border: first ? '1px solid transparent' : `1px solid ${color.borderStrong}`,
        background: first ? gradients.ember : 'transparent',
        color: first ? '#1F0D05' : color.ink,
        fontFamily: font.body,
        fontSize: 14,
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}

function JobLine({ job, first, open }: { job: Job; first: boolean; open: boolean | null }) {
  return (
    <button
      type="button"
      className="tap-row bell-fold"
      data-testid={job.testid}
      aria-expanded={open ?? undefined}
      onClick={job.go}
      style={{
        width: '100%',
        minHeight: TOUCH + 12,
        display: 'flex',
        alignItems: 'center',
        gap: space.md,
        padding: `${space.sm}px 0`,
        border: 'none',
        background: 'transparent',
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...strong, display: 'block', overflowWrap: 'anywhere', textWrap: 'pretty' }}>{job.text}</span>
        {job.small ? <span style={{ ...small, display: 'block', overflowWrap: 'anywhere' }}>{job.small}</span> : null}
        {job.memberId ? <HeldMoneyMark memberId={job.memberId} /> : null}
      </span>
      {/* A space for a screen reader and for copied text: "2 plans end today See who". */}
      {' '}
      <Pill first={first && !open}>{open ? t('Close') : job.action}</Pill>
    </button>
  );
}

const rowLine: CSSProperties = { borderTop: `1px solid ${color.border}` };

/** The members who came in today with an ended plan or fees due, when there are more than one. */
function CameInRows({ rows, onMessage }: { rows: readonly CameInRow[]; onMessage: (r: CameInRow) => void }) {
  return (
    <div data-testid="came-in-rows" style={{ display: 'grid', gap: space.xs }}>
      <p style={{ ...small, margin: 0 }}>{t('They checked in today. Ask them to renew or pay before they leave.')}</p>
      {rows.slice(0, 5).map((r) => (
        <PersonLine key={r.view.member.id} view={r.view} detail={cameInDetail(r)} tone={r.noPlan ? color.criticalText : color.warning} onMessage={() => onMessage(r)} />
      ))}
      {rows.length > 5 ? (
        <Link to="/attendance">
          <span style={moreLink}>{t('{n} more in the register.', { n: rows.length - 5 })}</span>
        </Link>
      ) : null}
    </div>
  );
}

const moreLink: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: TOUCH,
  fontFamily: font.body,
  fontSize: 13,
  fontWeight: 600,
  color: color.accentBright,
  whiteSpace: 'nowrap',
};

/** One person: the name opens their page, "Message" opens the ready message. */
function PersonLine({ view, detail, tone, isNew = false, line = false, onMessage, testid }: {
  view: MemberView;
  detail: string;
  tone: string;
  isNew?: boolean;
  /** The same thin line above it as between the lines of the card. */
  line?: boolean;
  onMessage: () => void;
  testid?: string;
}) {
  const { id, fullName } = view.member;
  return (
    <div data-testid={testid} style={{ ...(line ? rowLine : {}), display: 'flex', alignItems: 'center', gap: space.md, minHeight: TOUCH + 12, padding: `${space.sm}px 0` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link to={`/members/${id}`}>
          <span style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: TOUCH }}>
            <span style={{ ...strong, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: `0 ${space.sm}px`, overflowWrap: 'anywhere' }}>
              {fullName}
              {isNew ? (
                <span style={{ padding: '1px 8px', borderRadius: radius.pill, border: `1px solid ${color.borderStrong}`, fontSize: 12, fontWeight: 600, color: color.inkSecondary }}>{t('New')}</span>
              ) : null}
            </span>
            <span style={{ ...small, color: tone, textWrap: 'pretty' }}>{detail}</span>
          </span>
        </Link>
        <MessagedMark memberId={id} />
        <HeldMoneyMark memberId={id} />
      </div>
      <Button variant="ghost" onClick={onMessage} data-testid="today-ready-message" ariaLabel={`${t('Message')}: ${fullName}`}>
        {t('Message')}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------- the members who stopped coming

function StoppedComing({ onMessage }: { onMessage: (v: MemberView) => void }) {
  const { snapshot, memberViews, allMemberViews, today } = useCrm();
  const written = useWrittenOrder();
  const { markOf } = useMessageMarks();
  const all = useMemo(
    () => writtenLast(atRiskList(snapshot.members, snapshot.memberships, snapshot.visits, today), (r) => r.member.id, written),
    [snapshot.members, snapshot.memberships, snapshot.visits, today, written],
  );
  const used = useMemo(() => isRegisterInUse(snapshot.visits, today), [snapshot.visits, today]);
  const began = useMemo(() => registerJustBegan(snapshot.visits, today), [snapshot.visits, today]);
  const quiet = useMemo(() => justQuiet(snapshot.visits, today), [snapshot.visits, today]);
  const fewSeen = useMemo(
    () => fewAreCheckedIn(snapshot.members, snapshot.memberships, snapshot.visits, today),
    [snapshot.members, snapshot.memberships, snapshot.visits, today],
  );
  const views = useMemo(() => new Map(allMemberViews.map((v) => [v.member.id, v] as const)), [allMemberViews]);
  // Somebody wrote to them in the last 3 days: the next one takes the place. The number stays, they are still away.
  const now = Date.now();
  const rows = all.filter((r) => !wroteAbout(markOf(r.member.id), 'away', now)).slice(0, STOPPED_FIRST);
  let body: ReactNode;
  if (rows.length > 0) {
    body = rows.map((r) => {
      const view = views.get(r.member.id);
      if (!view) return null;
      const w = stoppedWords(r);
      return <PersonLine key={r.member.id} testid="stopped-row" line view={view} detail={say(w.say)} isNew={w.isNew} tone={w.isNew ? color.inkSecondary : color.warning} onMessage={() => onMessage(view)} />;
    });
  } else if (all.length > 0) {
    body = <p style={{ ...small, margin: 0 }}>{t('You wrote to all of them in the last 3 days.')}</p>;
  } else if (!used) {
    // Saying that nobody stays away would be inventing something this gym has not shown yet.
    body = (
      <div style={{ display: 'flex', alignItems: 'center', gap: space.md }}>
        <p style={{ ...small, margin: 0, flex: 1, minWidth: 0 }}>{t('Check members in for a few days. Then you see here who stops coming.')}</p>
        <Button variant="ghost" data-testid="stopped-check-in" onClick={() => navigate('/attendance')}>
          {t('Check in')}
        </Button>
      </div>
    );
  } else if (began) {
    body = <p style={{ ...small, margin: 0 }}>{t(JUST_BEGAN_BODY)}</p>;
  } else if (quiet) {
    body = (
      <p style={{ ...small, margin: 0 }}>
        <span style={{ display: 'block', color: color.ink, fontWeight: 600 }}>{t(JUST_QUIET_TITLE)}</span>
        {t(JUST_QUIET_BODY, { from: formatDay(quiet.from), to: formatDay(quiet.to) })}
      </p>
    );
  } else if (fewSeen) {
    body = <p style={{ ...small, margin: 0 }}>{t(FEW_CHECKED_IN_BODY)}</p>;
  } else {
    // The row is named only when it is on the page.
    body = (
      <p style={{ ...small, margin: 0 }}>
        {hasPlansToRenew(memberViews, today) ? t('Nobody stopped coming. If a plan ends in the next 7 days, look in “Plans to renew”.') : t('Nobody stopped coming.')}
      </p>
    );
  }
  return (
    <section data-testid="stopped-coming" aria-labelledby="stopped-coming" style={{ ...rowLine, padding: `${space.xs}px 0 ${rows.length > 0 ? 0 : space.lg}px` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: TOUCH }}>
        <h3 id="stopped-coming" style={{ margin: 0, fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>
          {t('Stopped coming')}
          {all.length > 0 ? <span style={{ color: color.inkSecondary }}>{` · ${all.length}`}</span> : null}
        </h3>
        {all.length > 0 ? (
          <Link to="/attendance/risk">
            <span data-testid="stopped-see-all" style={{ ...moreLink, paddingLeft: space.sm }}>{t('See all')}</span>
          </Link>
        ) : null}
      </div>
      {body}
    </section>
  );
}

// ---------------------------------------------------------------- the card

export interface OpenRequests {
  /** The join request whose form opens by itself (R-1124), and the one that is only shown (F592). */
  join: JoinToOpen | null;
  show: JoinToOpen | null;
  /** F478: the same for a request to be added as a member. */
  desk: JoinToOpen | null;
}

/** `open`: the line that is open ("plan-request", "came-in" ...); an alert that names one request sets it too. */
export function TodayNeeds({ here, asked, open, onOpen }: { here: AlertsHere; asked: OpenRequests; open: string | null; onOpen: (id: string | null) => void }) {
  const { items, planRows, linkRows } = useNeedsYou();
  const { snapshot, memberViews, allMemberViews, today } = useCrm();
  const role = useRole();
  const canFreeze = useCan()('freeze');
  const { offline } = useOffline();
  const look = useFirstLook();
  const nudges = useNudges();
  const { rewards, winners } = useRewardCount();
  const { orders, cloud } = useShop();
  const shopPaid = useShopPaid(cloud?.ownerKey ?? null);
  const [all, setAll] = useState(false);
  const [message, setMessage] = useState<{ view: MemberView; kind: 'fees' | 'ended' | 'ending' | 'away' } | null>(null);

  // R-1381: a cancelled order that was paid online, or one that was paid two times: the money must go back.
  const backN = useMemo(() => orders.filter((o) => mustGoBack(orderMoney(o, shopPaid))).length, [orders, shopPaid]);
  // Launch audit 3 Nov 2026: an ended plan does not stop a check-in, so the desk hears it before they leave.
  const came = useMemo(() => cameInWithProblem(snapshot.visits, allMemberViews, today), [snapshot.visits, allMemberViews, today]);
  // R-893: the same rows as the desk's "Due amount reminders", so the two never disagree.
  const fees = useMemo(
    () => feeDueRows({ members: snapshot.members, memberships: snapshot.memberships, payments: snapshot.payments, today }),
    [snapshot.members, snapshot.memberships, snapshot.payments, today],
  );
  // Somebody wrote to them about it in the last days: done, also for the next desk.
  const { markOf } = useMessageMarks();
  const now = Date.now();
  const ends = memberViews.filter((v) => inTile(v, 'exp-today', today) && !wroteAbout(markOf(v.member.id), 'ending', now));
  const quietJoin = useMemo(() => quietJoins(snapshot.enquiries, today), [snapshot.enquiries, today]);

  const askers = useMemo(
    () => [
      ...(snapshot.enquiries ?? []).map((e) => ({ id: e.id, name: e.name })),
      ...(linkRows ?? []).map((r) => ({ id: r.id, name: r.memberName })),
      ...orders.map((o) => ({ id: o.orderId, name: o.memberName })),
    ],
    [snapshot.enquiries, linkRows, orders],
  );
  const planAsks = useMemo(() => {
    const never = new Set(allMemberViews.filter((v) => v.state === 'never').map((v) => v.member.id));
    return (planRows ?? []).map((r) => ({ ...r, first: never.has(r.rosterId) }));
  }, [planRows, allMemberViews]);
  const lines = [
    ...needsLines(items, planAsks, askers),
    ...[canOpen(role, '/shop') ? moneyBackLine(backN) : null, canOpen(role, '/enquiries') ? callLine(callsToday(snapshot.enquiries, today)) : null].filter((l): l is NeedsLine => l !== null),
  ];

  const toggle = (id: string) => onOpen(open === id ? null : id);
  // R-1415: how many sheets are open in each request card. A card with one is never closed, and its line is the open one.
  const [forms, setForms] = useState<Partial<Record<SlotKind, number>>>({});
  const holdsForm = (id: string): boolean => isSlot(id) && (forms[id] ?? 0) > 0;
  const onForm = useCallback(
    (kind: SlotKind, opened: boolean) => {
      setForms((f) => ({ ...f, [kind]: Math.max(0, (f[kind] ?? 0) + (opened ? 1 : -1)) }));
      if (opened) onOpen(kind);
    },
    [onOpen],
  );
  // F478: one waiting request opens as "See request" in the bell does (RequestLander.tsx); several show their list.
  const openLine = (l: NeedsLine): void => {
    if (!isSlot(l.kind)) return navigate(l.to);
    const opening = open !== l.kind;
    toggle(l.kind);
    if (opening && l.one) askRow(l.kind, l.one);
    return undefined;
  };
  const enquiry = (id: string | null) => (id ? (snapshot.enquiries ?? []).find((e) => e.id === id) : undefined);
  /** The desk request names a record that the gym still has. */
  const onOldRecord = (e: Enquiry | undefined): boolean => {
    const old = e ? deskAskOf(e)?.oldRecord : undefined;
    return Boolean(old) && snapshot.members.some((m) => m.id === old);
  };
  /** The small line: for one request what they want, for several who they are. */
  const people = (l: NeedsLine): string | null => {
    if (l.one) {
      const e = enquiry(l.one);
      if (l.kind === 'online-join') {
        const chose = e ? joinChosen(e, today) : null;
        return chose ? t(chose.key, chose.vars) : null;
      }
      if (l.kind === 'desk-ask') return t(onOldRecord(e) ? 'Their number is on an old record' : 'Their number is not on your list');
      if (l.kind === 'phone-link') return t('They typed it at the check-in poster');
      const r = (planRows ?? []).find((x) => x.id === l.one);
      if (!r) return null;
      if (r.kind === 'freeze' && !canFreeze) return t(ASK.pauseStaff);
      if (r.kind === 'renew') return r.planName;
      return r.from && r.to ? (r.from === r.to ? formatDay(r.from) : t('{from} to {to}', { from: formatDay(r.from), to: formatDay(r.to) })) : null;
    }
    const ids = new Set(items.filter((i) => i.kind === l.kind).map((i) => i.id));
    let names: string[] = [];
    if (l.kind === 'online-join' || l.kind === 'desk-ask') names = (snapshot.enquiries ?? []).filter((e) => ids.has(e.id)).map((e) => e.name);
    else if (l.kind === 'phone-link') names = (linkRows ?? []).filter((r) => ids.has(r.id)).map((r) => r.memberName);
    else if (l.kind === 'plan-request' && l.count > 1) return planAskers(planAsks.filter((r) => ids.has(r.id))).map(say).join(' ') || null;
    const w = namesLine(names);
    return w ? say(w) : null;
  };
  /** The button says what the tap does. Somebody on the list has the same name, or an old record: the desk decides first. */
  const verb = (l: NeedsLine): string => {
    // Only the owner gives free days: the desk can look at a pause, and decline it.
    if (l.kind === 'plan-request' && l.one && !canFreeze && planAsks.find((r) => r.id === l.one)?.kind === 'freeze') return t('Open');
    const e = l.kind === 'desk-ask' ? enquiry(l.one) : undefined;
    if (!e) return t(NEEDS_ACTION[l.kind][l.count === 1 ? 0 : 1]);
    const adds = deskOpenStep({ showAdd: !onOldRecord(e), sameName: sameNameOthers(snapshot.members, e).length > 0, offline });
    return t(NEEDS_ACTION['desk-ask'][adds === 'add' ? 0 : 1]);
  };
  const jobOf = (kind: NeedsLine['kind']): Job[] =>
    lines
      .filter((l) => l.kind === kind)
      .map((l) => ({
        id: l.kind,
        text: l.say ? t(l.say.key, l.say.vars) : t(l.text),
        small: people(l),
        action: verb(l),
        go: () => openLine(l),
        testid: `needs-you-${l.kind}`,
      }));

  // Owner, 29 Dec 2026: the jobs a gym gets most stand first: a new person, then a member's request, then who is here with
  // money to pay, then who wrote, the shop, and what can wait an hour. A number typed at the poster is the last one.
  const jobs: Job[] = [...jobOf('desk-ask'), ...jobOf('online-join'), ...jobOf('plan-request')];
  if (came.length === 1) {
    const r = came[0];
    const text = t('{name} came in today', { name: r.view.member.fullName });
    jobs.push({ id: 'came-in', text, small: cameInDetail(r), closed: `${text}: ${cameInDetail(r)}`, memberId: r.view.member.id, action: t('Open'), go: () => navigate(`/members/${r.view.member.id}`), testid: 'needs-you-came-in' });
  } else if (came.length > 1) {
    // The reason stands in the line itself: "10 came in" is another number of the same page.
    const names = namesLine(came.map((r) => r.view.member.fullName));
    jobs.push({ id: 'came-in', text: t('{n} members came in with an ended plan or fees due', { n: came.length }), small: names ? say(names) : null, action: t('See who'), go: () => toggle('came-in'), testid: 'needs-you-came-in' });
  }
  if (fees.total > 0) {
    const one = fees.total === 1 ? fees.rows[0] : undefined;
    const names = fees.rows.length === fees.total ? namesLine(fees.rows.map((r) => r.name)) : null;
    jobs.push({
      id: 'fees-today',
      text: one ? t('{name}: fees due today', { name: one.name }) : t('Fees due today: {n} members', { n: fees.total }),
      small: names && !one ? say(names) : null,
      memberId: one?.memberId,
      action: one ? t('Collect') : t('See who'),
      go: () => navigate(one ? `/members/${one.memberId}` : '/money/dues'),
      testid: 'fees-due-today',
    });
  }
  jobs.push(...jobOf('member-message'), ...jobOf('trainer-question'), ...jobOf('shop-order'), ...jobOf('shop-money'), ...jobOf('call-today'));
  if (rewards > 0) {
    jobs.push({ id: 'rewards', text: rewards === 1 ? t('1 reward to give') : t('{n} rewards to give', { n: rewards }), small: t('Workout offer'), action: t('Give'), go: () => navigate('/messages/offer'), testid: 'needs-you-rewards' });
  }
  if (winners > 0) {
    jobs.push({ id: 'winners', text: winners === 1 ? t('1 challenge winner to check') : t('{n} challenge winners to check', { n: winners }), small: t('Challenges'), action: t('Open'), go: () => navigate('/challenges'), testid: 'needs-you-winners' });
  }
  if (nudges.birthdays) {
    jobs.push({ id: 'birthdays', text: nudges.birthdays.text, small: nudges.birthdays.names ? say(nudges.birthdays.names) : null, action: t('Send wishes'), go: () => navigate('/messages/birthday'), testid: 'needs-you-birthdays' });
  }
  if (ends.length > 0) {
    const one = ends.length === 1 ? ends[0] : null;
    const names = namesLine(ends.map((v) => v.member.fullName));
    jobs.push({
      id: 'ends-today',
      text: one ? t('{name}: plan ends today', { name: one.member.fullName }) : t('{n} plans end today', { n: ends.length }),
      small: names && !one ? say(names) : null,
      memberId: one?.member.id,
      action: one ? t('Message') : t('See who'),
      go: () => (one ? setMessage({ view: one, kind: 'ending' }) : navigate('/members/f/exp-today')),
      testid: 'needs-you-ends-today',
    });
  }
  // Only somebody who joined with an old app and never verified the number still types it at the poster.
  jobs.push(...jobOf('phone-link'));
  /** So many lines wait for somebody. The quiet ones after them do not, but the desk must be able to find them. */
  const waiting = jobs.length;
  // R-950: an answered request stays readable here, and a renewal said paid by UPI is saved in this card.
  const answered = (planRows ?? []).filter((r) => r.status !== 'pending').length;
  if (answered > 0 && !jobs.some((j) => j.id === 'plan-request')) {
    jobs.push({ id: 'plan-request', text: answered === 1 ? t('1 answered request from the app') : t('{n} answered requests from the app', { n: answered }), action: t('See'), go: () => toggle('plan-request'), testid: 'needs-you-plan-answered' });
  }
  // A free trial that runs, or a request moved to a later day.
  const { trials, later } = quietJoin;
  if (trials > 0 && !jobs.some((j) => j.id === 'online-join')) {
    jobs.push({ id: 'online-join', text: trials === 1 ? t('1 free trial is running') : t('{n} free trials are running', { n: trials }), action: t('See who'), go: () => toggle('online-join'), testid: 'needs-you-free-trials' });
  }
  // Their rows are not on Today until that day (waitsOnToday), so the line goes to Enquiries.
  if (later > 0) {
    jobs.push({ id: 'join-later', text: later === 1 ? t('1 join request for a later day') : t('{n} join requests for a later day', { n: later }), action: t('See who'), go: () => navigate(enquiriesPath('later')), testid: 'needs-you-join-later' });
  }

  const { shown, more } = firstLines(jobs, all, open);
  /** What stands behind "Show 3 more": a complaint must not hide behind a number. */
  const behind = more > 0 ? jobs.filter((j) => !shown.includes(j)).slice(0, 2).map((j) => j.closed ?? j.text).join(' · ') : '';
  const slots: Record<SlotKind, ReactNode> = {
    'phone-link': <PhoneLinksCard />,
    'plan-request': <PlanRequestsCard />,
    'online-join': <JoinedOnlineCard open={asked.join} show={asked.show} />,
    'desk-ask': <DeskAskCard open={asked.desk} />,
  };
  const opensHere = (id: string) => isSlot(id) || (id === 'came-in' && came.length > 1);

  // What a tap opened under its line is moved into view when it stands below the screen.
  const list = useRef<HTMLUListElement>(null);
  const was = useRef(open);
  useEffect(() => {
    if (open && was.current !== open) list.current?.querySelector(`[data-job="${open}"]`)?.scrollIntoView({ block: 'nearest' });
    was.current = open;
  }, [open]);

  const hasRecords = gymHasRecords(snapshot);
  const nobodyWaits = waiting === 0 && look.state === 'read' && !offline;
  // Unless this device has something to say about its alerts: "This device now gets the alerts" is the answer to a tap.
  const newGym = !hasRecords && jobs.length === 0 && !here.lost && !here.lostOn && !SLOTS.some(holdsForm);
  return (
    <Card pad={space.lg} style={{ marginBottom: space.lg, display: newGym ? 'none' : undefined }}>
      <h2 style={{ margin: 0, fontFamily: font.display, fontSize: 18, color: color.ink }}>{t(W.title)}</h2>
      {offline ? <p data-testid="needs-offline" style={{ ...small, margin: `${space.xs}px 0 0` }}>{t('No internet. New requests show here when it is back.')}</p> : null}
      {nobodyWaits ? (
        <div data-testid="needs-nobody-waits" style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: TOUCH + 12, paddingBottom: space.xs }}>
          <svg aria-hidden width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={color.goodText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <circle cx={12} cy={12} r={9} />
            <path d="M8.2 12.3l2.6 2.6 5-5.4" />
          </svg>
          <div style={{ minWidth: 0 }}>
            <p style={{ ...strong, margin: 0 }}>{t('Nobody is waiting for you')}</p>
            <p style={{ ...small, margin: 0 }}>{t('New requests show here by themselves.')}</p>
          </div>
        </div>
      ) : null}
      <ul ref={list} data-testid="needs-lines" style={{ listStyle: 'none', margin: `${space.xs}px 0 0`, padding: 0 }}>
        {[...jobs, ...SLOTS.filter((k) => !jobs.some((j) => j.id === k))].map((x) => {
          const j = typeof x === 'string' ? null : x;
          const id = typeof x === 'string' ? x : x.id;
          const at = j ? shown.indexOf(j) : -1;
          const isOpen = opensHere(id) ? open === id : null;
          if (at < 0 && !isSlot(id)) return null;
          // One list and one shape for all: a card keeps what it holds (Undo, an error, "saved, but still archived") when its
          // last request is answered and its line goes. Then it has no line, and stays in view as long as it has something to say.
          return (
            <li key={id} data-job={id} style={j && at < 0 && !holdsForm(id) ? { display: 'none' } : { ...(at > 0 || (waiting === 0 && at === 0) ? rowLine : {}), scrollMarginBottom: 80 }}>
              {j ? <JobLine job={j} first={at === 0 && waiting > 0} open={isOpen} /> : null}
              {isSlot(id) ? (
                <Slot kind={id} shown={j === null || isOpen === true || holdsForm(id)} onForm={onForm} onAnswer={onOpen}>{slots[id]}</Slot>
              ) : isOpen ? (
                <div className="fold-in" style={slotStyle}>
                  <CameInRows rows={came} onMessage={(r) => setMessage({ view: r.view, kind: r.dueP > 0 ? 'fees' : 'ended' })} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {more > 0 || all ? (
        <button type="button" data-testid="needs-show-more" aria-expanded={all} onClick={() => setAll(!all)} style={{ ...rowLine, width: '100%', minHeight: TOUCH, padding: behind ? `${space.sm}px 0 0` : 0, borderWidth: '1px 0 0', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.accentBright }}>
          {all ? t('Show less') : t('Show {n} more', { n: more })}
          {behind ? <span data-testid="needs-behind" style={{ ...small, display: 'block', fontWeight: 400, paddingBottom: space.sm, overflowWrap: 'anywhere' }}>{behind}</span> : null}
        </button>
      ) : null}
      {look.state === 'looking' && !offline ? (
        <p role="status" data-testid="needs-looking" style={{ ...small, margin: 0, minHeight: TOUCH + 12, display: 'flex', alignItems: 'center' }}>{t('Looking for new requests…')}</p>
      ) : look.state === 'failed' && !offline ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: TOUCH + 12 }}>
          <p style={{ ...small, margin: 0, flex: 1 }}>{t('Could not look for new requests.')}</p>
          <Button variant="ghost" data-testid="needs-look-again" onClick={look.again}>{t('Try again')}</Button>
        </div>
      ) : null}
      {nobodyWaits && nudges.ending ? (
        <div style={{ ...rowLine }}>
          <JobLine job={{ id: 'ending', text: nudges.ending.text, small: nudges.ending.also ?? t('If you have time, send them a reminder.'), action: t('Remind them'), go: () => navigate('/messages/ending'), testid: 'needs-you-ending' }} first={false} open={null} />
        </div>
      ) : null}
      {hasRecords ? <StoppedComing onMessage={(view) => setMessage({ view, kind: 'away' })} /> : null}
      <AlertsRow here={here} />
      {message ? <WhatsAppSheet view={message.view} startWith={message.kind} onClose={() => setMessage(null)} /> : null}
    </Card>
  );
}

const slotStyle: CSSProperties = { padding: `${space.xs}px 0 ${space.lg}px` };

/**
 * One request card under its line. It is never taken off the page while it is closed: a half-filled form, an Undo or an
 * error in it would be lost (and an alert must find the row again). The id is where an alert lands. A form that opens in it
 * says so (kit.tsx SheetHomeContext), so the card is always open around it; an answer in words opens it too (AnswerHomeContext).
 */
function Slot({ kind, shown, onForm, onAnswer, children }: { kind: SlotKind; shown: boolean; onForm: (kind: SlotKind, opened: boolean) => void; onAnswer: (kind: SlotKind) => void; children: ReactNode }) {
  const home = useCallback((opened: boolean) => onForm(kind, opened), [kind, onForm]);
  const answer = useCallback(() => onAnswer(kind), [kind, onAnswer]);
  return (
    <div id={SLOT_ANCHOR[kind]} className={shown ? 'needs-slot fold-in' : 'needs-slot'} style={shown ? { scrollMarginTop: 80 } : { display: 'none' }}>
      <SheetHomeContext.Provider value={home}>
        <AnswerHomeContext.Provider value={answer}>
          <PlainCard>{children}</PlainCard>
        </AnswerHomeContext.Provider>
      </SheetHomeContext.Provider>
    </div>
  );
}
