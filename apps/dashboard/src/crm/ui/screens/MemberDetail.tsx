/**
 * One member — everything the desk needs while they're standing there.
 *
 * Order is deliberate: status and what they owe first (the two things that decide
 * whether they train today), then the actions, then history. Contact details sit
 * below, because the person is usually in front of you.
 */

import { countOf } from '../../logic/plural';
import { WhatsAppSheet } from '../WhatsAppSheet';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useCrm } from '../../store';
import { appLinkMessage, whatsAppHref } from '../../shop/invite';
import { Icon } from '../icons';
import { useShop } from '../../shop/ShopProvider';
import {
  attendanceProfile,
  hourLabel,
  lastVisitIsLate,
  patternSummary,
  quietDays,
  riskBandFor,
  riskReason,
  RHYTHM_WINDOW_DAYS,
} from '../../logic/attendance';
import { addDays, diffDays, formatDay, formatDayShort, relativeDay } from '../../logic/dates';
import { bookedP, coverageStartsOn, daysLeftTile, historyLine, isBooked, isChased, receiptDueP, STATE_LABEL, stateTone, toMembershipView, unpaidForMembership } from '../../logic/membership';
import { notChasedLine, oldPlanPrice } from '../../logic/importTerms';
import { formatINR } from '../../logic/money';
import { formatPhone } from '../../logic/members';
import { GUARDIAN_WORDS, isUnder18 } from '../../logic/guardian';
import { memberBatch } from '../../logic/batches';
import { methodLabel, savedPaymentWords } from '../../logic/payments';
import {
  canUndoPtSession,
  endedPtPacksWithSessionsLeft,
  isPtMembership,
  lastPtDay,
  livePtPack,
  PT_ENDING_DAYS,
  gymTerms,
  PT_LOW_LEFT,
  ptDays,
  ptLeft,
  ptPackToMark,
  ptPackToUndo,
  ptSummary,
  ptTotal,
  ptUsed,
  runningPtPacks,
} from '../../logic/pt';
import type { Membership, Payment, WorkoutPlan, WorkoutPlanDraft } from '../../types';
import { CollectPaymentSheet } from '../forms/CollectPaymentSheet';
import { ChangeStartSheet } from '../forms/ChangeStartSheet';
import { DueDaySheet } from '../forms/DueDaySheet';
import { dueState, stillDueLine, weekdayDay } from '../../logic/feeDue';
import { ExtendMembershipSheet } from '../forms/ExtendMembershipSheet';
import { useAuth, useCan } from '../../auth/AuthProvider';
import { useCloseFeeAsk } from '../../pay/useDeskPay';
import { MemberFormSheet } from '../forms/MemberFormSheet';
import { AppNumberNote, DeskConfirmedLine, appUnconfirmedPillText, useAppSplit } from '../AppMemberNote';
import { JoinedNote, SavedScreen, useJustJoined } from '../JoinedNote';
import { SellMembershipSheet } from '../forms/SellMembershipSheet';
import { VoidPaymentSheet } from '../forms/VoidPaymentSheet';
import { MemberCardSheet } from '../MemberCardSheet';
import { memberCardFacts } from '../../logic/memberCard';
import { plansForMember, withoutMember } from '../../logic/workoutPlans';
import { NOT_ONLINE_YET, SendPlanSheet, WorkoutPlanSheet } from './WorkoutPlans';
import { MemberMeasurementsCard } from './MemberMeasurements';
import { useHasFeature } from '../../plan/GymPackProvider';
import { ProNote } from '../../plan/ProNote';
import { MemberDietCard } from './DietPlans';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Grid,
  PageHeader,
  Pill,
  Row,
  SectionTitle,
  Sheet,
  StatTile,
  TextField,
  Toast,
  UndoBar,
  color,
  font,
  radius,
  space,
  TOUCH,
  useIsCompact,
} from '../kit';
import { Link, navigate } from '../router';
import { HeldMoneyLine, WaitingPill } from '../offline';
import { RemoveTestMemberButton } from '../RemoveTestMember';
import { NEEDS_INTERNET_WORDS, useOffline } from '../offlineContext';
import { DeskCameraSheet } from '../DeskCameraSheet';
import { GymReportCard } from '../GymReportCard';
import { MachineNumberCard } from './EntryMachines';
import { MemberTrainerCard } from '../TrainerParts';
import { MemberProgressCard } from '../QuestionParts';
import { MemberAvatar, useDeskPhotoKey, useMemberPhoto } from '../MemberPhoto';
import { MemberPhotoError, removeMemberPhoto, saveMemberPhoto } from '../../shop/memberPhotoApi';
import { photoServerWords } from '../../logic/memberPhoto';
import { errorWords } from '../../shop/logic';
import { passCompanyOf, passVisitsForTile } from '../../logic/passMembers';
import { t } from '../../lang/lang';
import { WENT_TO_WORDS } from '../../logic/oneForm';
import { discountOf } from '../../logic/receiptDoc';
import { boughtAfterArchive } from '../../logic/selling';

/** R-579: the member page's button that sends the smart app link on WhatsApp (help articles name it). */
export const SHARE_APP_LINK = 'Share app link'; // member-words

/** The photo under the member's initials (F107). */
export const MEMBER_PHOTO_WORDS = {
  take: 'Take photo', // member-words
  change: 'Change photo', // member-words
  saved: 'Photo saved.', // member-words
  removed: 'Photo removed.', // member-words
} as const;

export function MemberDetailScreen({ memberId }: { memberId: string }) {
  const {
    snapshot,
    today,
    viewFor,
    checkIn,
    setMemberArchived,
    cancelMembership,
    uncancelMembership,
    markPtSession,
    undoPtSession,
    saveWorkoutPlan,
    updateMember,
  } = useCrm();
  const { offline } = useOffline();
  const compact = useIsCompact();
  const { cloud } = useShop();
  // R-916: is this person shown as one with an app entry whose number is not confirmed yet?
  const appSplit = useAppSplit();
  // R-1403: the staff person who verified this member's number at the desk while WhatsApp was down.
  const deskConfirmedBy = appSplit.byRosterId.get(memberId)?.confirmedBy;
  // Staff (front desk) can sell, collect and check in, but cannot cancel, freeze or void (permissions.ts).
  const allowed = useCan();
  const online = Boolean(useAuth().session?.online);
  // R-1199: a cancelled plan's "please pay" request leaves the member's app too.
  const closeFeeAsk = useCloseFeeAsk();
  const canCancel = allowed('cancelMembership');
  const canFreeze = allowed('freeze');
  const canVoid = allowed('voidReceipt');
  const canUndoOldPt = allowed('undoOldPtSession');
  const [editing, setEditing] = useState(false);
  const [selling, setSelling] = useState(false);
  /** Renew the PT plan: the sell sheet opens on this plan. */
  const [sellPlanId, setSellPlanId] = useState<string | undefined>(undefined);
  const [ptBusy, setPtBusy] = useState(false);
  // C7-26: one "Undo cancel" at a time.
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [cancelling, setCancelling] = useState<Membership | null>(null);
  const [extending, setExtending] = useState<Membership | null>(null);
  /** R-250: the not-started plan whose start date is being changed. */
  const [movingStart, setMovingStart] = useState<Membership | null>(null);
  /** R-893 G5: the plan whose pay-by day is being set or moved. */
  const [movingDue, setMovingDue] = useState<Membership | null>(null);
  const [voiding, setVoiding] = useState<Payment | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // R-995 item 1: right after the one form sold a plan, the Saved screen shows first (until "Open {name}’s page").
  const joined = useJustJoined(memberId);
  const [addingAnother, setAddingAnother] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [whatsApp, setWhatsApp] = useState(false);
  /** The member ID card sheet (owner and staff alike). */
  const [card, setCard] = useState(false);
  /**
   * "Send a plan": a chooser (one tap sends one of the gym's plans), then, for a ready or new plan,
   * the builder with this member already ticked.
   */
  const [sendingPlan, setSendingPlan] = useState(false);
  const [buildingPlan, setBuildingPlan] = useState<WorkoutPlanDraft | null>(null);
  /** A plan just sent in one tap: the Undo bar takes this member off it again. */
  const [sentPlan, setSentPlan] = useState<WorkoutPlan | null>(null);
  // T66: workout plans, diet plans and measurements are Pro. `trainerOn` is always true while
  // PLAN_GATE_ON is off; with it on, a Starter gym sees one Pro note in their place.
  const trainerOn = useHasFeature('trainerPlans');
  const mayPlan = allowed('editWorkoutPlans');
  const canSendPlan = mayPlan && trainerOn;
  // F107: the member's photo (owner and desk alike), when this gym's server keeps photos (0043).
  const photoKey = useDeskPhotoKey();
  const memberPhoto = useMemberPhoto(memberId);
  const [photoSheet, setPhotoSheet] = useState(false);

  // A stray `setTimeout` that outlives the screen sets state on an unmounted tree.
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  // The Undo bar goes away on its own (the plan stays sent).
  useEffect(() => {
    if (!sentPlan) return;
    const t = window.setTimeout(() => setSentPlan(null), 8000);
    return () => window.clearTimeout(t);
  }, [sentPlan]);

  const view = viewFor(memberId);

  const memberships = useMemo(
    () =>
      snapshot.memberships
        .filter((m) => m.memberId === memberId)
        .sort((a, b) => b.startsOn.localeCompare(a.startsOn)),
    [snapshot.memberships, memberId],
  );

  // Freeze / Extra din goes on the GYM plan that ends LAST (not cancelled): extending an earlier
  // term when a renewal is already queued would make the two overlap and give the member nothing.
  // An ended plan qualifies too — the days are given back from its old last day.
  // A PT pack runs beside the gym plan (logic/pt.ts) and has its own Freeze / extra days: any PT
  // pack, not cancelled, with sessions still unused (see `canExtendRow`).
  const extendTarget = useMemo(
    () =>
      memberships
        .filter((m) => !m.cancelled && !isPtMembership(m))
        .reduce<Membership | null>((best, m) => (!best || m.endsOn > best.endsOn ? m : best), null),
    [memberships],
  );
  const canExtendRow = (m: Membership) =>
    canFreeze && !m.cancelled && (isPtMembership(m) ? ptLeft(m) > 0 : extendTarget?.id === m.id);

  // PT: every pack running today (sessions used oldest pack first), the pack the next session
  // comes off, the pack Undo takes back from, and packs that ended with sessions unused.
  const ptRunning = useMemo(() => runningPtPacks(memberships, today), [memberships, today]);
  const ptMark = useMemo(() => ptPackToMark(memberships, today), [memberships, today]);
  const ptUndo = useMemo(() => ptPackToUndo(memberships, today), [memberships, today]);
  const ptNewest = useMemo(() => livePtPack(memberships, today), [memberships, today]);
  const ptEnded = useMemo(() => endedPtPacksWithSessionsLeft(memberships, today), [memberships, today]);
  const ptRenewFrom = ptNewest ?? ptEnded[0] ?? null;

  const payments = useMemo(
    () =>
      snapshot.payments
        .filter((p) => p.memberId === memberId)
        .sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.createdAt - a.createdAt),
    [snapshot.payments, memberId],
  );

  const memberVisits = useMemo(
    () => snapshot.visits.filter((v) => v.memberId === memberId),
    [snapshot.visits, memberId],
  );

  // Workout plans this member gets: sent to them by name, or to a plan they have today.
  const workoutPlans = useMemo(
    () => plansForMember(snapshot.workoutPlans ?? [], memberId, snapshot.memberships, today),
    [snapshot.workoutPlans, snapshot.memberships, memberId, today],
  );

  const visitCount = memberVisits.length;
  // F123: a pass member (FITPASS, cultpass...): their page counts this month's pass visits instead of days left.
  const passCompany = memberRowPass(snapshot.members, memberId);
  // R-829: only the company named under the number; earlier visits of another company stay with that company.
  const passVisitsThisMonth = useMemo(
    () => passVisitsForTile(snapshot.members.find((x) => x.id === memberId), memberVisits, today),
    [snapshot.members, memberVisits, memberId, today],
  );
  const daysTile = view
    ? passCompany
      ? {
          label: t('Pass visits this month'),
          value: String(passVisitsThisMonth),
          sub: t('For {company}', { company: passCompany }),
        }
      : daysLeftTile(view, today)
    : null;

  // F221 (D4): a visit by location leaves "Check in" usable: the desk's tap makes that visit the desk's own.
  const visitedToday = useMemo(
    () => memberVisits.some((v) => v.visitedOn === today && v.how !== 'near'),
    [memberVisits, today],
  );

  const memberRow = useMemo(
    () => snapshot.members.find((m) => m.id === memberId) ?? null,
    [snapshot.members, memberId],
  );

  // Their own rhythm, and what it says. Built here rather than read off the roster
  // view because the profile needs the raw visits, not just the last one.
  // R-1364: the days when nobody came at all are read from everybody's visits.
  const quiet = useMemo(() => quietDays(snapshot.visits, today), [snapshot.visits, today]);
  const profile = useMemo(
    () => (memberRow ? attendanceProfile(memberRow, memberships, memberVisits, today, quiet) : null),
    [memberRow, memberships, memberVisits, today, quiet],
  );
  const visitLate = profile !== null && lastVisitIsLate(profile, coverageStartsOn(gymTerms(memberships), today) !== null);

  if (!view) {
    return (
      <Card>
        <EmptyState
          title="Member not found"
          body="They may have been removed."
          action={<Button onClick={() => navigate('/members')}>Back to members</Button>}
        />
      </Card>
    );
  }

  const { member, current } = view;
  // R-1392: the server's own match (a confirmed number), as the member list shows it; or the saved link, as before.
  const inApp = Boolean(member.appUserId) || (appSplit.byRosterId.has(member.id) && !appSplit.unconfirmed.has(member.id));

  const flash = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };

  const run = async (fn: () => Promise<void>, done: string) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      flash(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // One PT action at a time: a second tap while the first is saving does nothing.
  const runPt = async (fn: () => Promise<void>, done: string) => {
    if (ptBusy) return;
    setPtBusy(true);
    try {
      await run(fn, done);
    } finally {
      setPtBusy(false);
    }
  };

  // Check-in and archive live inside the member's card. On their own they floated
  // between two cards, anchored to nothing, with "Archive" drawn as bare text.
  const heroActions = (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: compact ? 'repeat(2, minmax(0, 1fr))' : 'auto',
        gap: space.sm,
        flexShrink: 0,
        alignSelf: 'center',
      }}
    >
      <Button
        full
        variant="ghost"
        disabled={visitedToday || busy}
        onClick={() =>
          run(
            () => checkIn(memberId, 'desk'),
            passCompany ? t('Pass visit counted for {company}.', { company: passCompany }) : 'Checked in for today.',
          )
        }
      >
        {/* UAT A-31 (30 Oct 2026): no sign for a second after the tap, and a second tap was possible. */}
        {/* F123: for a pass member the same check-in is their pass visit. */}
        {visitedToday
          ? passCompany
            ? t('Pass counted today')
            : 'Checked in today'
          : busy
            ? 'Saving…'
            : passCompany
              ? t('Pass visit')
              : 'Check in'}
      </Button>
      <Button
        full
        variant="ghost"
        tone={member.archived ? undefined : 'danger'}
        needsInternet
        onClick={() =>
          run(
            () => setMemberArchived(memberId, !member.archived),
            member.archived
              ? 'Member restored.'
              : 'Member archived.',
          )
        }
      >
        {member.archived ? 'Restore member' : 'Archive member'}
      </Button>
      {/* Owner and staff both: the card is printed at the desk. Full width under the two on a phone. */}
      <div style={{ gridColumn: compact ? '1 / -1' : undefined }}>
        <Button full variant="ghost" onClick={() => setCard(true)}>
          Member card
        </Button>
      </div>
      {/* R-579 (owner, 15 Nov 2026): "a permanent share app link button on each member's profile". Every member, on the app
          or not: WhatsApp opens on this member's chat with the smart link (each phone goes to its own store) and the gym
          code. Owner and staff both. */}
      <div style={{ gridColumn: compact ? '1 / -1' : undefined }}>
        <Button
          full
          variant="ghost"
          needsInternet
          data-testid="share-app-link"
          onClick={() =>
            window.open(
              whatsAppHref(appLinkMessage(cloud?.name ?? snapshot.gym.name, cloud?.joinCode, member.fullName, inApp), member.phone),
              '_blank',
              'noopener',
            )
          }
        >
          <Icon name="whatsapp" size={18} />
          {SHARE_APP_LINK}
        </Button>
      </div>
      {/* R-915 (owner, 5 Dec 2026): the owner's test gym only; draws nothing anywhere else. */}
      {/* Its own key: a pop-up left open with REMOVE typed never carries over to the next member's page. */}
      <RemoveTestMemberButton
        key={memberId}
        name={member.fullName}
        target={{ memberId }}
        phone={member.phone}
        others={snapshot.members.filter((x) => x.id !== memberId).map((x) => ({ name: x.fullName, phone: x.phone }))}
      />
    </div>
  );

  // R-1186: the receipt of the plan just sold asks for that plan and for what is due now on their other plans.
  const joinedDueP = receiptDueP(
    joined.done?.sold?.membership.id ?? null,
    snapshot.memberships.filter((m) => m.memberId === memberId),
    snapshot.payments.filter((p) => p.memberId === memberId),
    today,
  );
  const laterP = bookedP(view);
  // What the tile "Dues" shows: the money due now, else the money for a plan that starts later.
  const owesP = view.dueNowP > 0 ? view.dueNowP : laterP;
  // R-1207, line 11: "Fully paid" only with a plan that stands, and no cancelled plan that was not fully paid.
  const mine = snapshot.memberships.filter((m) => m.memberId === memberId);
  // R-1065: nor with an imported plan that is not chased: nobody knows that it was paid.
  const allPaid =
    mine.some((m) => !m.cancelled) &&
    !mine.some((m) => (m.cancelled && unpaidForMembership(m, snapshot.payments) > 0) || notChasedLine(m.notes) !== null);
  if (joined.saved && joined.done) {
    return (
      <>
        <SavedScreen done={joined.done} stillDueP={joinedDueP} onOpenPage={joined.openPage} onAddAnother={() => setAddingAnother(true)} />
        {addingAnother && <MemberFormSheet onClose={() => setAddingAnother(false)} onSaved={(m) => navigate(`/members/${m.id}`)} />}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={member.fullName}
        subtitle={
          (memberBatch(member) ? `${memberBatch(member)} batch · ` : '') +
          `Member since ${formatDay(member.joinedOn)}`
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => setEditing(true)}>
              Edit
            </Button>
            {view.outstandingP > 0 && (
              <Button variant="ghost" onClick={() => setCollecting(true)}>
                Collect payment
              </Button>
            )}
            {/* F123: a pass member is never "renewed"; selling them a plan (they start paying the gym) stays possible,
                but quieter, since their everyday button is "Pass visit". */}
            <Button variant={passCompany ? 'ghost' : undefined} onClick={() => setSelling(true)}>
              {view.coversUntil && !passCompany ? 'Renew' : 'Sell membership'}
            </Button>
          </>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {/* Step 3: added offline while another device added the same mobile. Both kept, never merged. */}
      {member.duplicateOf && (
        <Card style={{ marginBottom: space.lg, borderColor: color.warning }}>
          <div role="note" style={{ fontFamily: font.body, fontSize: 14, color: color.ink, display: 'grid', gap: space.sm }}>
            <span>
              <strong>Check this member.</strong>{' '}
              {(() => {
                const other = snapshot.members.find((m) => m.id === member.duplicateOf);
                return other ? (
                  <>
                    <Link to={`/members/${other.id}`}>{other.fullName}</Link> has the same mobile number. Both are kept. If they
                    are the same person, archive one of them.
                  </>
                ) : (
                  'Another member has the same mobile number. Both are kept.'
                );
              })()}
            </span>
            <span>
              <Button variant="ghost" onClick={() => run(() => updateMember(memberId, { duplicateOf: null }).then(() => undefined), 'Marked as checked.')}>
                Checked
              </Button>
            </span>
          </div>
        </Card>
      )}

      {/* R-978: just joined (any way in): the same note, receipt and optional WhatsApp message. */}
      <JoinedNote done={joined.done} memberId={member.id} stillDueP={joinedDueP} />

      {/* desk-day-fixes: a plan sold after he was archived, and he could not be restored (no internet, no answer). */}
      {boughtAfterArchive(member, memberships, today) && (
        <Card style={{ marginBottom: space.lg, borderColor: color.warning }}>
          <div role="note" data-testid="archived-with-plan" style={{ fontFamily: font.body, fontSize: 14, color: color.ink }}>
            {t('{name} is archived but has a plan. When the internet is on, tap “Restore member”.', { name: member.fullName })}
          </div>
        </Card>
      )}

      {/* R-916: added from an app entry whose number is not confirmed yet: the next step, and "Separate them". */}
      <AppNumberNote member={member} split={appSplit} />

      <Card style={{ marginBottom: space.lg }}>
        <Row gap={space.lg} wrap={false} align="flex-start">
          <div style={{ display: 'grid', justifyItems: 'center', gap: space.xs, flexShrink: 0 }}>
            <MemberAvatar memberId={member.id} name={member.fullName} size={photoKey ? 72 : 52} />
            {photoKey && (
              <Button variant="quiet" onClick={() => setPhotoSheet(true)}>
                {memberPhoto ? MEMBER_PHOTO_WORDS.change : MEMBER_PHOTO_WORDS.take}
              </Button>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Row gap={space.sm}>
              {/* R-995 nit (board): a plan that has not started says the day it starts; "Upcoming" stays elsewhere. */}
              <Pill tone={stateTone(view.state)}>
                {view.state === 'upcoming' && current ? `Starts ${formatDayShort(current.startsOn)}` : STATE_LABEL[view.state]}
              </Pill>
              {member.archived && <Pill tone="muted">Archived</Pill>}
              {inApp && <Pill tone="accent">Using the app</Pill>}
              {!inApp && appSplit.unconfirmed.has(member.id) && <Pill tone="accent">{appUnconfirmedPillText()}</Pill>}
              {/* #41: may train at every branch (set on the member's form by an owner). */}
              {member.allBranches && <Pill tone="muted">Every branch</Pill>}
              {passCompany && (
                <Pill tone="accent" wrap>
                  {passCompany}
                </Pill>
              )}
              <WaitingPill id={member.id} />
            </Row>
            <div style={{ marginTop: space.sm, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
              {passCompany ? (
                owesP > 0 ? (
                  // R-1391 (A-28): money of an earlier plan is still owed. The same number as the tile "Dues" below.
                  t('Comes with {company}, so no plan is needed: {company} pays your gym for each visit. They still owe your gym {amount}.', { company: passCompany, amount: formatINR(owesP) })
                ) : (
                  t('Comes with {company}. No plan and no dues: {company} pays your gym for each visit.', { company: passCompany })
                )
              ) : current ? (
                <>
                  {current.planName} · {formatDay(current.startsOn)} → {formatDay(current.endsOn)}
                  {view.coversUntil && view.coversUntil !== current.endsOn ? (
                    // Already renewed: lead with where the cover actually runs to,
                    // so nobody chases a member who has paid.
                    <>
                      {` · renewed till ${formatDay(view.coversUntil)} (${relativeDay(view.coversUntil, today)})`}
                    </>
                  ) : (
                    <> ({relativeDay(current.endsOn, today)})</>
                  )}
                  {/* R-1186: the next plan is booked, after any gap; the last day above stays true. */}
                  {view.renewsOn && ` · renewed, starts ${formatDay(view.renewsOn)}`}
                </>
              ) : view.state === 'cancelled' ? (
                t('Their plan was cancelled. They have no plan now.')
              ) : (
                'No membership yet.'
              )}
            </div>
            <Row gap={space.sm}>
              <a href={`tel:${member.phone}`} style={linkStyle}>
                {formatPhone(member.phone)}
              </a>
              {/* Step 4: WhatsApp with the message already typed (fees, plan ending, birthday…). */}
              {/* Step 3: sending messages needs the internet. */}
              <button
                type="button"
                disabled={offline}
                aria-description={offline ? NEEDS_INTERNET_WORDS : undefined}
                onClick={() => setWhatsApp(true)}
                style={{ ...linkStyle, background: 'none', border: 'none', padding: 0, cursor: offline ? 'not-allowed' : 'pointer', font: 'inherit', opacity: offline ? 0.45 : 1 }}
              >
                {offline ? `WhatsApp (${NEEDS_INTERNET_WORDS.toLowerCase()})` : 'WhatsApp'}
              </button>
            </Row>
            {deskConfirmedBy && <DeskConfirmedLine by={deskConfirmedBy} style={{ marginTop: space.xs }} />}
          </div>
          {!compact && heroActions}
        </Row>
        {compact && <div style={{ marginTop: space.md }}>{heroActions}</div>}
      </Card>

      <Grid min={150}>
        <StatTile
          label="Dues"
          value={owesP > 0 ? formatINR(owesP) : passCompany ? '—' : formatINR(0)}
          tone={view.dueNowP > 0 ? 'warn' : undefined}
          sub={
            view.dueNowP > 0
              ? laterP > 0
                ? `Still to pay. Booked, not started: ${formatINR(laterP)}`
                : 'Still to pay'
              : laterP > 0
                ? 'Booked, not started'
                : passCompany
                  ? t('No dues on a pass')
                  : allPaid
                    ? 'Fully paid'
                    : t('Nothing due now')
          }
        />
        <StatTile
          label="Last visit"
          value={view.lastVisitOn ? relativeDay(view.lastVisitOn, today) : 'never'}
          tone={visitLate ? 'critical' : undefined}
          sub={view.lastVisitOn ? formatDay(view.lastVisitOn) : 'No check-ins yet'}
        />
        {/* C7-33: a plan paid ahead says when it starts, not the days to its end. */}
        <StatTile
          label={daysTile?.label ?? ''}
          value={daysTile?.value ?? '—'}
          tone={!passCompany && !view.renewsOn && view.coversUntil && view.daysRemaining !== null && view.daysRemaining <= 7 ? 'warn' : undefined}
          sub={daysTile?.sub}
        />
        <StatTile
          label="Total visits"
          value={visitCount}
          sub={`Since ${formatDay(member.joinedOn)}`}
        />
      </Grid>
      {/* R-1183: money taken here that the server refused: under "Still to pay", and also when nothing is due. */}
      <HeldMoneyLine memberId={member.id} style={{ marginTop: space.sm }} />

      <div style={{ height: space.lg }} />

      {(ptRunning.length > 0 || ptEnded.length > 0) && (
        <PtCard
          running={ptRunning}
          markPack={ptMark}
          newest={ptNewest}
          ended={ptEnded}
          today={today}
          busy={ptBusy}
          canUndo={canUndoPtSession(ptUndo ? lastPtDay(ptUndo) : null, today, canUndoOldPt)}
          canRenew={ptRenewFrom !== null && snapshot.plans.some((p) => p.id === ptRenewFrom.planId && p.active)}
          canExtend={canFreeze}
          onMark={() => {
            if (ptMark) void runPt(() => markPtSession(ptMark.id), 'PT session marked.');
          }}
          onUndo={() => {
            const last = ptUndo ? lastPtDay(ptUndo) : null;
            if (ptUndo && last) void runPt(() => undoPtSession(ptUndo.id, last), 'Last PT session undone.');
          }}
          onRenew={() => {
            if (!ptRenewFrom) return;
            setSellPlanId(ptRenewFrom.planId);
            setSelling(true);
          }}
          onExtend={(m) => setExtending(m)}
        />
      )}

      {profile && (
        <Card style={{ marginBottom: space.lg }}>
          <SectionTitle>Training pattern</SectionTitle>
          <AttendanceStrip profile={profile} today={today} />
        </Card>
      )}

      {/* F103 step 2: the member's machine number (the PIN typed on the entry machine); only when the gym has a machine. */}
      <MachineNumberCard memberId={memberId} />

      {/* R-319 item 11: live Progress for the owner and the member's own trainer while the member shares; hidden until 0053. */}
      <MemberProgressCard memberId={memberId} />

      {/* F121: ask for the member's workout report from the app ("Full workout history", the secondary option since R-319); hidden until the server has 0045. */}
      <GymReportCard memberId={memberId} />

      {/* F109: the owner picks this member's trainer; hidden until 0050 and until a trainer is ticked. */}
      <MemberTrainerCard memberId={memberId} />

      <Card style={{ marginBottom: space.lg }}>
        <SectionTitle>Memberships</SectionTitle>
        {memberships.length === 0 && passCompany ? (
          // UAT 5 Nov 2026: a pass member needs no plan (F123), so no second "Sell membership" here:
          // the one at the top stays for a pass member who also buys a plan.
          <EmptyState
            title="No membership needed"
            body={t('{company} pays for each visit. Sell a membership only if they also want a plan of their own.', { company: passCompany })}
          />
        ) : memberships.length === 0 ? (
          <EmptyState
            title="No memberships yet"
            body="Sell one. Then they show in the renewals list when their plan is ending."
            action={<Button onClick={() => setSelling(true)}>Sell membership</Button>}
          />
        ) : (
          <div style={{ display: 'grid', gap: space.sm }}>
            {memberships.map((m) => (
              <MembershipRow
                key={m.id}
                membership={m}
                payments={payments}
                today={today}
                onCancel={canCancel ? () => setCancelling(m) : undefined}
                onExtend={canExtendRow(m) ? () => setExtending(m) : undefined}
                // R-250: owners only (the server refuses a Staff change to a plan), a plan not started yet.
                onMoveStart={canFreeze && !m.cancelled && m.startsOn > today ? () => setMovingStart(m) : undefined}
                // R-893 G5: owner and front desk (the desk's one move of up to 15 days: DueDaySheet).
                onChangeDueDay={!m.cancelled ? () => setMovingDue(m) : undefined}
                onRestore={
                  canCancel && !restoreBusy
                    ? () => {
                        setRestoreBusy(true);
                        void run(() => uncancelMembership(m.id).then(() => undefined), 'Cancel undone.').finally(() =>
                          setRestoreBusy(false),
                        );
                      }
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </Card>

      {mayPlan && !trainerOn && <ProNote feature="trainerPlans" />}
      {canSendPlan && (
        <Card style={{ marginBottom: space.lg }}>
          <SectionTitle
            action={
              <Button variant="ghost" needsInternet onClick={() => setSendingPlan(true)}>
                Send a plan
              </Button>
            }
          >
            Workout plans
          </SectionTitle>
          <div style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            {workoutPlans.length === 0 ? (
              online ? (
                'No workout plan sent yet. They see one in the MettleUp app after one check-in at the gym.'
              ) : (
                `No workout plan sent yet. ${NOT_ONLINE_YET}`
              )
            ) : (
              <div style={{ display: 'grid', gap: space.xs }}>
                {workoutPlans.map((w) => (
                  <Link key={w.id} to="/workouts">
                    <span style={{ color: color.ink, fontWeight: 600 }}>{w.name}</span>
                    {w.assign.memberIds.includes(memberId) ? '' : ' · through their membership plan'}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* R-120: measured at the desk, and what to eat (both on the gym's server, 0035). */}
      {canSendPlan && <MemberMeasurementsCard memberId={memberId} memberName={member.fullName} onSaved={flash} />}
      {canSendPlan && <MemberDietCard memberId={memberId} memberName={member.fullName} />}

      <Card style={{ marginBottom: space.lg }}>
        <SectionTitle>Payments</SectionTitle>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" />
        ) : (
          <div style={{ display: 'grid', gap: space.xs }}>
            {payments.map((p) => (
              <PaymentRow key={p.id} payment={p} onVoid={canVoid ? () => setVoiding(p) : undefined} />
            ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle>Details</SectionTitle>
        {/* Three across on a desk screen: one column of six short pairs left a
            thousand pixels of empty card beside them. */}
        <dl
          style={{
            margin: 0,
            display: 'grid',
            gap: `${space.lg}px ${space.xl}px`,
            gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))',
          }}
        >
          <Detail label="Mobile" value={formatPhone(member.phone)} />
          <Detail label="Email" value={member.email} />
          <Detail label="Date of birth" value={member.dateOfBirth ? formatDay(member.dateOfBirth) : null} />
          {/* R-1244: a member under 18: who agreed and when, or that nobody was asked yet. */}
          {isUnder18(member.dateOfBirth, today) && (
            <Detail
              label={t(GUARDIAN_WORDS.pageLabel)}
              value={member.guardian ? t(GUARDIAN_WORDS.pageYes, { name: member.guardian.name, day: formatDay(member.guardian.on) }) : t(GUARDIAN_WORDS.pageEmpty)}
            />
          )}
          <Detail label="Address" value={member.address} />
          <Detail
            label="Emergency contact"
            value={
              member.emergencyName || member.emergencyPhone
                ? `${member.emergencyName ?? ''} ${member.emergencyPhone ? formatPhone(member.emergencyPhone) : ''}`.trim()
                : null
            }
          />
          <Detail label="Notes" value={member.notes} />
          {/* #47: the gym's own details brought in from an old file (Locker No., Blood Group). */}
          {Object.entries(member.extra ?? {})
            .filter(([, v]) => typeof v === 'string' && v !== '')
            .map(([k, v]) => (
              <Detail key={`extra-${k}`} label={k} value={v} />
            ))}
        </dl>
      </Card>

      {card && (
        <MemberCardSheet
          facts={{ ...memberCardFacts(snapshot.gym.name, member, view), photoUrl: memberPhoto }}
          phone={member.phone}
          onClose={() => setCard(false)}
          say={flash}
        />
      )}
      {editing && <MemberFormSheet editing={member} onClose={() => setEditing(false)} onMoved={flash} />}
      {photoSheet && photoKey && (
        <DeskCameraSheet
          title={memberPhoto ? MEMBER_PHOTO_WORDS.change : MEMBER_PHOTO_WORDS.take}
          onClose={() => setPhotoSheet(false)}
          onUse={async (blob) => {
            try {
              await saveMemberPhoto(photoKey, member.id, blob);
            } catch (e) {
              if (e instanceof MemberPhotoError) throw e;
              throw new MemberPhotoError(photoServerWords(e) ?? errorWords(e));
            }
            flash(MEMBER_PHOTO_WORDS.saved);
          }}
          onRemove={
            memberPhoto
              ? async () => {
                  try {
                    await removeMemberPhoto(photoKey, member.id);
                  } catch (e) {
                    throw new MemberPhotoError(errorWords(e));
                  }
                  flash(MEMBER_PHOTO_WORDS.removed);
                }
              : undefined
          }
        />
      )}
      {sendingPlan && (
        <SendPlanSheet
          member={member}
          onClose={() => setSendingPlan(false)}
          onSent={(plan) => {
            setToast(null);
            setSentPlan(plan);
          }}
          onBuild={(draft) => {
            setSendingPlan(false);
            setBuildingPlan(draft);
          }}
        />
      )}
      {buildingPlan && (
        <WorkoutPlanSheet
          initial={buildingPlan}
          onClose={() => setBuildingPlan(null)}
          onSaved={(plan) =>
            flash(plan.assign.memberIds.includes(member.id) ? `“${plan.name}” sent to ${member.fullName}.` : `“${plan.name}” saved.`)
          }
        />
      )}
      {selling && (
        <SellMembershipSheet
          view={view}
          initialPlanId={sellPlanId}
          onClose={() => {
            setSelling(false);
            setSellPlanId(undefined);
          }}
          onSold={(result, back) => {
            const saved = result.payment
              ? result.payment.offline
                ? `Membership saved on this device. Receipt ${result.payment.receiptNo}. It goes online when the internet is back.`
                : `Membership saved. Receipt ${result.payment.receiptNo}.`
              : 'Membership saved. No money taken yet.';
            flash(back === 'back' ? `${saved} ${t('{name} is back in your Members list.', { name: member.fullName })}` : saved);
          }}
        />
      )}
      {collecting && (
        <CollectPaymentSheet
          view={view}
          onClose={() => setCollecting(false)}
          onCollected={(payment) => flash(savedPaymentWords(payment))}
        />
      )}
      {cancelling && (
        <CancelMembershipSheet
          membership={cancelling}
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            // C7-26: a failure is shown inside the sheet (it used to land on the page behind it).
            await cancelMembership(cancelling.id, reason);
            closeFeeAsk(cancelling.id);
            setCancelling(null);
            flash('Membership cancelled.');
          }}
        />
      )}
      {movingDue && (
        <DueDaySheet
          membership={movingDue}
          unpaidP={unpaidForMembership(movingDue, payments)}
          onClose={() => setMovingDue(null)}
          onSaved={(day) => flash(`Pay-by day set to ${weekdayDay(day)}.`)}
        />
      )}
      {movingStart && (
        <ChangeStartSheet
          membership={movingStart}
          others={memberships}
          onClose={() => setMovingStart(null)}
          onDone={(day) => flash(`Start date changed to ${formatDay(day)}.`)}
        />
      )}
      {extending && (
        <ExtendMembershipSheet
          membership={extending}
          onClose={() => setExtending(null)}
          onDone={(days) => flash(`Plan moved ${countOf(days, 'day')} later.`)}
        />
      )}
      {voiding && (
        <VoidPaymentSheet
          payment={voiding}
          onClose={() => setVoiding(null)}
          onVoided={(restored) =>
            flash(
              restored
                ? 'Receipt cancelled. The amount is back in their dues.'
                : 'Receipt cancelled.',
            )
          }
        />
      )}
      {whatsApp && view && <WhatsAppSheet view={view} onClose={() => setWhatsApp(false)} />}
      {sentPlan ? (
        <UndoBar
          message={`“${sentPlan.name}” sent to ${member.fullName}.`}
          undoLabel={`Undo sending ${sentPlan.name} to ${member.fullName}`}
          onUndo={() => {
            const plan = sentPlan;
            setSentPlan(null);
            // The saved plan is the base: a change another desk made since is refused, never dropped.
            void run(async () => {
              try {
                await saveWorkoutPlan(withoutMember(plan, member.id));
              } catch (e) {
                // Review fix: nothing is "open" on this page; say where to take them off instead.
                if (e instanceof Error && e.message.startsWith('Someone else changed this plan')) {
                  throw new Error(`Someone changed “${plan.name}” just now. To take ${member.fullName} off it, open it under Workout plans.`);
                }
                throw e;
              }
            }, `“${plan.name}” is no longer sent to ${member.fullName}.`);
          }}
        />
      ) : (
        toast && <Toast message={toast} />
      )}
    </>
  );
}

/**
 * Cancelling a membership moves money, so it is never a single unconfirmed click —
 * the review's point was that "Load demo gym" asked for confirmation while the
 * irreversible money actions did not. Voiding a receipt has the same rule and now
 * lives in its own `VoidPaymentSheet`, shared with the money ledger, so the two
 * places a receipt can be voided cannot drift apart.
 */
function CancelMembershipSheet({
  membership,
  onClose,
  onConfirm,
}: {
  membership: Membership;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  // C7-26: a double tap saved the cancel twice; now one save at a time, and its error shows here.
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await onConfirm(reason.trim());
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That didn’t work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Cancel this membership?"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep it
          </Button>
          <Button tone="danger" disabled={busy || reason.trim().length < 3} onClick={() => void confirm()}>
            {busy ? 'Saving…' : 'Cancel membership'}
          </Button>
        </>
      }
    >
      {failed && <ErrorBanner>{failed}</ErrorBanner>}
      <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        <strong style={{ color: color.ink }}>{membership.planName}</strong>
        {` (${formatDay(membership.startsOn)} → ${formatDay(membership.endsOn)}) will no longer count, and its unpaid amount is removed from their dues. It stays on their page, and you can undo this later.`}
      </p>

      <TextField
        label="Reason"
        value={reason}
        onChange={setReason}
        autoFocus
        placeholder="Moved city"
        hint="Saved with the membership, so it is clear months later."
      />
    </Sheet>
  );
}

/**
 * Eight weeks of attendance as a row of squares, plus what their rhythm says.
 *
 * A calendar strip rather than a count, because "18 visits" answers nothing an owner
 * asks: a member who came 18 times in the first fortnight and never since is a
 * different conversation from one who comes twice a week without fail, and the two
 * are the same number.
 */
function AttendanceStrip({
  profile,
  today,
}: {
  profile: ReturnType<typeof attendanceProfile>;
  today: string;
}) {
  const band = riskBandFor(profile);
  // NOT the raw band: `ok` covers "training fine", "no plan running" and "too new to
  // judge", and showing a green "Training" pill above "0 visits in 56 days" is a
  // label contradicting the number beneath it.
  const verdict = patternSummary(profile, band);
  const present = new Set(profile.recentDays);
  const days: string[] = [];
  for (let i = RHYTHM_WINDOW_DAYS - 1; i >= 0; i -= 1) days.push(addDays(today, -i));

  return (
    <>
      <Row gap={space.xs}>
        <Pill tone={verdict.tone}>{verdict.label}</Pill>
        {profile.usualHour !== null && <Pill tone="muted">
            {`Usually ${hourLabel(profile.usualHour)}`}
          </Pill>}
        {profile.medianGapDays !== null && (
          <Pill tone="muted">
            {Math.round(profile.medianGapDays) === 1
              ? `Every ${Math.round(profile.medianGapDays)} day`
              : `Every ${Math.round(profile.medianGapDays)} days`}
          </Pill>
        )}
      </Row>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 3,
          margin: `${space.md}px 0`,
        }}
      >
        {days.map((day) => (
          <span
            key={day}
            title={`${formatDay(day)}${present.has(day) ? ' — trained' : ''}`}
            style={{
              width: 12,
              height: 12,
              borderRadius: 3,
              background: present.has(day) ? color.accent : color.surfaceSunken,
              border: `1px solid ${color.border}`,
            }}
          />
        ))}
      </div>

      <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
        {profile.visitsInWindowN === 1
          ? `${profile.visitsInWindowN} visit in the last ${RHYTHM_WINDOW_DAYS} days`
          : `${profile.visitsInWindowN} visits in the last ${RHYTHM_WINDOW_DAYS} days`}
        {/* The rate is measured over the days their plan actually covered, so it says
            so — otherwise a member who renewed six days ago reads "20 visits in 56
            days · about 20.0 a week" and the two numbers cannot both be true. */}
        {/* UAT A-23 (30 Oct 2026): one visit on day one read "about 7.0 a week". Wait for 2 weeks of plan. */}
        {profile.weeklyRate > 0 && profile.coveredDaysN >= 14 &&
          ` · about ${profile.weeklyRate.toFixed(1)} a week while their plan was running`}
        {band !== 'ok' && ` · ${riskReason({ profile, band })}`}
      </div>
    </>
  );
}

/**
 * The member's PT: the running pack(s) — how many sessions are used, Mark session (owner and Staff;
 * the session comes off the OLDEST running pack with sessions left, so an early renewal never
 * strands paid sessions), Undo last session (anyone the same day, only an owner for an older day),
 * the days used, a Renew prompt when they run out — and every pack that ENDED with sessions unused,
 * which an owner can Extend (logic/pt.ts).
 */
function PtCard({
  running,
  markPack,
  newest,
  ended,
  today,
  busy,
  canUndo,
  canRenew,
  canExtend,
  onMark,
  onUndo,
  onRenew,
  onExtend,
}: {
  /** Running packs, in the order sessions are used. */
  running: Membership[];
  /** The pack the next session comes off; null when every running pack is used up. */
  markPack: Membership | null;
  /** The newest running pack (shown when all are used up). */
  newest: Membership | null;
  /** Packs that ended with sessions unused, latest first. */
  ended: Membership[];
  today: string;
  busy: boolean;
  canUndo: boolean;
  /** The PT plan is still on sale, so Renew can open on it. */
  canRenew: boolean;
  /** Owner: may move a pack's last day (Freeze / extra days). Staff see a plain note. */
  canExtend: boolean;
  onMark: () => void;
  onUndo: () => void;
  onRenew: () => void;
  onExtend: (pack: Membership) => void;
}) {
  const main = markPack ?? newest;
  const total = main ? ptTotal(main) : 0;
  const left = main ? ptLeft(main) : 0;
  const days = main ? ptDays(main) : [];
  const leftAll = running.reduce((sum, m) => sum + ptLeft(m), 0);
  // One session a day at the desk: marked on any running pack today greys the button.
  const markedToday = running.some((m) => ptDays(m).includes(today));
  const usedUp = running.length > 0 && markPack === null;
  const pct = total > 0 ? Math.round(((total - left) / total) * 100) : 0;
  const lastEnd = running.reduce<string | null>((max, m) => (max === null || m.endsOn > max ? m.endsOn : max), null);
  const endsSoon = !usedUp && lastEnd !== null && diffDays(today, lastEnd) <= PT_ENDING_DAYS;
  const note = { fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.warning, marginTop: space.md } as const;

  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>Personal training (PT)</SectionTitle>
      {main && (
        <>
          <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' }}>
            {ptSummary(main)}
          </div>
          <div
            role="progressbar"
            aria-label="PT sessions used"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={total - left}
            style={{ height: 8, borderRadius: 999, background: color.surfaceSunken, border: `1px solid ${color.border}`, margin: `${space.sm}px 0`, overflow: 'hidden' }}
          >
            <div style={{ width: `${pct}%`, height: '100%', background: usedUp ? color.warning : color.accent }} />
          </div>
          <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, overflowWrap: 'anywhere' }}>
            {main.planName} · {`runs until ${formatDay(main.endsOn)}`}
          </div>
        </>
      )}

      {running.length > 1 && (
        // Two packs at once (one renewed early): each pack's own count, and which one is in use.
        <div style={{ marginTop: space.md, display: 'grid', gap: 4 }}>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            {`${running.length} PT packs running. Sessions are used from the oldest pack first.`}
          </div>
          {running.map((m) => (
            <div key={m.id} style={{ fontFamily: font.body, fontSize: 13, color: color.ink, overflowWrap: 'anywhere' }}>
              {m.planName} · {`${ptUsed(m)} of ${ptTotal(m)} used`} ·{' '}
              {`until ${formatDay(m.endsOn)}`}
              {m.id === markPack?.id && (
                <span style={{ color: color.accentBright, fontWeight: 700 }}>{' · next session'}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {running.length > 0 &&
        (usedUp ? (
          <div style={{ ...note, fontSize: 14, fontWeight: 700 }}>
            {running.length === 1
              ? `All ${total} PT sessions used. Time to renew.`
              : 'All PT sessions used. Time to renew.'}
          </div>
        ) : leftAll <= PT_LOW_LEFT ? (
          <div style={note}>
            {leftAll === 1
              ? 'Only 1 PT session left'
              : `Only ${leftAll} PT sessions left`}
          </div>
        ) : (
          endsSoon &&
          lastEnd && (
            <div style={note}>
              {`PT ends ${formatDay(lastEnd)} (${relativeDay(lastEnd, today)}) with ${countOf(leftAll, 'session')} left`}
            </div>
          )
        ))}

      {running.length > 0 && (
        <div style={{ marginTop: space.md, display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
          {usedUp ? (
            canRenew && <Button onClick={onRenew}>Renew PT</Button>
          ) : (
            <Button onClick={onMark} disabled={busy || markedToday} needsInternet>
              {markedToday ? 'Session marked today' : 'Mark session'}
            </Button>
          )}
          {canUndo && (
            <Button variant="ghost" onClick={onUndo} disabled={busy} needsInternet>
              Undo last session
            </Button>
          )}
        </div>
      )}

      {main && (
        <>
          <div style={{ marginTop: space.md, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            {days.length === 0 ? 'No sessions used yet.' : 'Sessions used on'}
          </div>
          {days.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
              {[...days].reverse().map((d, i) => (
                <Pill key={d} tone={i === 0 ? 'accent' : 'muted'}>
                  {formatDay(d)}
                </Pill>
              ))}
            </div>
          )}
        </>
      )}

      {ended.map((m) => {
        const n = ptLeft(m);
        return (
          <div
            key={m.id}
            style={{
              marginTop: space.md,
              padding: space.md,
              border: `1px solid ${color.border}`,
              borderRadius: radius.md,
              background: color.surfaceSunken,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: space.sm,
            }}
          >
            <span style={{ flex: '1 1 220px', minWidth: 0, fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.warning, overflowWrap: 'anywhere' }}>
              {m.planName} ·{' '}
              {n === 1
                ? `Ended on ${formatDay(m.endsOn)} with 1 session left`
                : `Ended on ${formatDay(m.endsOn)} with ${countOf(n, 'session')} left`}
              {!canExtend && (
                <span style={{ display: 'block', fontWeight: 400, color: color.inkSecondary }}>
                  Only the owner can extend it.
                </span>
              )}
            </span>
            {canExtend && (
              <Button variant="ghost" needsInternet onClick={() => onExtend(m)}>
                Extend
              </Button>
            )}
          </div>
        );
      })}

      {running.length === 0 && canRenew && (
        <div style={{ marginTop: space.md }}>
          <Button onClick={onRenew}>Renew PT</Button>
        </div>
      )}
    </Card>
  );
}

function MembershipRow({
  membership,
  payments,
  today,
  onCancel,
  onRestore,
  onExtend,
  onMoveStart,
  onChangeDueDay,
}: {
  membership: Membership;
  payments: Payment[];
  today: string;
  /** Owners only: absent for Staff, and the button is not drawn. */
  onCancel?: () => void;
  onRestore?: () => void;
  /** Only on the plan that ends last: opens Freeze / Extra din. */
  onExtend?: () => void;
  /** R-250: only on a plan that has not started yet: opens Change start date. */
  onMoveStart?: () => void;
  /** R-893 G5: a plan with money still due: opens "Change pay-by day" / "Set pay-by day". */
  onChangeDueDay?: () => void;
}) {
  const view = toMembershipView(membership, today);
  const unpaid = unpaidForMembership(membership, payments);
  const chased = isChased(membership);
  // R-1186: the plan's own card says the same as the Dues tile above it.
  const booked = chased && isBooked(membership, today);
  // R-893 G5 (approved board): the pay-by day under the figures, "Still due: Rs 700 by Tue, 20 Oct".
  const due = chased ? dueState(membership, payments, today) : null;
  const dueLine = due ? stillDueLine(due, formatINR(due.unpaidP)) : null;

  return (
    <div
      style={{
        border: `1px solid ${color.border}`,
        borderRadius: radius.md,
        padding: space.md,
        background: color.surfaceSunken,
      }}
    >
      <Row gap={space.sm}>
        <span style={{ fontFamily: font.body, fontWeight: 600, fontSize: 14, color: color.ink, flex: 1 }}>
          {membership.planName}
        </span>
        <WaitingPill id={membership.id} />
        <Pill tone={stateTone(view.state)}>{STATE_LABEL[view.state]}</Pill>
      </Row>
      <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginTop: 4 }}>
        {formatDay(membership.startsOn)} → {formatDay(membership.endsOn)}
      </div>
      {isPtMembership(membership) && (
        <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: color.accentBright, marginTop: 4, overflowWrap: 'anywhere' }}>
          {ptSummary(membership)}
        </div>
      )}
      {/* The plan's own notes, which is where Freeze / Extra din records itself
          ("+15 days (Freeze - medical): …"), so the owner can see why the end date moved. */}
      {membership.notes?.trim() && (
        <div
          style={{
            fontFamily: font.body,
            fontSize: 12,
            color: color.inkMuted,
            marginTop: 4,
            whiteSpace: 'pre-line',
            overflowWrap: 'anywhere',
          }}
        >
          {/* C7-32: dates and words as the rest of the page shows them. */}
          {membership.notes
            .trim()
            .split('\n')
            .map((line) => {
              const price = oldPlanPrice(line);
              return price === null ? historyLine(line) : t('Old plan, price {price}. Not counted as owed.', { price });
            })
            .join('\n')}
        </div>
      )}
      {/* Figures wrap inside their own box; Cancel stays on the same line at the
          right. It used to wrap onto its own indented row on a phone for two of
          three cards and not the third. */}
      <Row gap={space.sm} wrap={false}>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            columnGap: space.md,
            rowGap: 2,
          }}
        >
          <span style={{ fontFamily: font.mono, fontSize: 13, color: color.ink }}>{formatINR(view.totalDueP)}</span>
          {unpaid > 0 ? (
            // A cancelled term still shows what was never collected, but says
            // plainly that it is not being chased — otherwise this figure and the
            // "Outstanding" tile above disagree with no explanation.
            <span
              style={{
                fontFamily: font.mono,
                fontSize: 13,
                color: booked ? color.inkSecondary : chased ? color.warning : color.inkMuted,
                fontWeight: 700,
              }}
            >
              {formatINR(unpaid)}{' '}
              {booked ? 'booked, not started' : chased ? 'due' : 'unpaid · not in dues'}
            </span>
          ) : notChasedLine(membership.notes) !== null ? (
            <span style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{t('Nothing due now')}</span>
          ) : (
            <span style={{ fontFamily: font.body, fontSize: 12, color: color.goodText }}>Paid</span>
          )}
          {discountOf(membership) > 0 && (
            <span style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
              {/* R-893: the reason the desk or the owner picked (never on the receipt or a member message). */}
              {`${formatINR(discountOf(membership))} discount`}
              {membership.discountReason ? ` · ${membership.discountReason}` : ''}
            </span>
          )}
        </div>
        {membership.cancelled
          ? onRestore && (
              <Button variant="quiet" needsInternet onClick={onRestore}>
                Undo cancel
              </Button>
            )
          : onCancel && (
              <Button variant="quiet" tone="danger" needsInternet onClick={onCancel}>
                Cancel
              </Button>
            )}
      </Row>
      {dueLine && (
        <div data-testid="still-due-line" style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: due?.state === 'late' ? color.criticalText : color.warning, marginTop: 4 }}>
          {dueLine}
        </div>
      )}
      {dueLine && onChangeDueDay && (
        <div style={{ marginTop: space.sm }}>
          <Button variant="ghost" full needsInternet onClick={onChangeDueDay}>
            Change pay-by day
          </Button>
        </div>
      )}
      {onMoveStart && (
        <div style={{ marginTop: space.sm }}>
          <Button variant="ghost" full needsInternet onClick={onMoveStart}>
            Change start date
          </Button>
        </div>
      )}
      {onExtend && (
        <div style={{ marginTop: space.sm }}>
          <Button variant="ghost" full needsInternet onClick={onExtend}>
            Freeze / extra days
          </Button>
        </div>
      )}
    </div>
  );
}

function PaymentRow({ payment, onVoid }: { payment: Payment; onVoid?: () => void }) {
  return (
    <Row gap={space.md} wrap={false}>
      {/* The receipt number is the handle on the printable copy — a member asking
          for "the receipt for July" is the commonest counter request there is. */}
      {/* Receipt number over date and method, as one tap target: side by side
          they left the date 60px on a phone and it broke into three lines. */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link to={`/receipts/${payment.id}`} title="Open printable receipt">
          <span style={{ display: 'block', minHeight: TOUCH, padding: '4px 0' }}>
            <span style={{ display: 'block', fontFamily: font.mono, fontSize: 13, color: color.ink }}>
              {payment.receiptNo}
            </span>
            <span
              style={{
                display: 'block',
                fontFamily: font.body,
                fontSize: 12,
                color: color.inkSecondary,
                marginTop: 2,
              }}
            >
              {formatDay(payment.paidOn)} · {methodLabel(payment.method)}
              {payment.reference ? ` · ${payment.reference}` : ''}
              {/* R-978: the UPI ID this payment went to (desk only; never printed or sent). */}
              {payment.upiTo ? <span data-testid="r978-went-to-row">{` · ${t(WENT_TO_WORDS.label)} ${payment.upiTo}`}</span> : null}
            </span>
            {/* F587: the number alone does not look like a way to open the receipt. */}
            <span
              data-testid="view-receipt"
              style={{ display: 'block', fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.accentBright, marginTop: 2 }}
            >
              View receipt
            </span>
          </span>
        </Link>
        <WaitingPill id={payment.id} />
        {payment.importId ? (
          <div data-testid="r1065-imported" style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>Imported</div>
        ) : null}
        {payment.voided && (
          // Colour + strikethrough alone is invisible to a screen reader, which
          // would read a cancelled receipt as a normal one.
          <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 700, color: color.criticalText }}>
            Cancelled
            {payment.voidReason ? `: ${payment.voidReason}` : ''}
          </div>
        )}
      </div>
      <span
        style={{
          fontFamily: font.mono,
          fontSize: 14,
          fontWeight: 700,
          color: payment.voided ? color.inkFaint : color.ink,
          textDecoration: payment.voided ? 'line-through' : undefined,
        }}
      >
        {formatINR(payment.amountP)}
      </span>
      {!payment.voided && onVoid && (
        <Button variant="quiet" tone="danger" needsInternet onClick={onVoid}>
          Cancel receipt
        </Button>
      )}
    </Row>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{label}</dt>
      <dd
        style={{
          margin: '2px 0 0',
          fontFamily: font.body,
          fontSize: 14,
          color: value ? color.ink : color.inkMuted,
          whiteSpace: 'pre-wrap',
        }}
      >
        {value || 'Not added'}
      </dd>
    </div>
  );
}

const linkStyle: React.CSSProperties = {
  fontFamily: "'Manrope', system-ui, sans-serif",
  fontSize: 13,
  color: color.accentBright,
  textDecoration: 'none',
  marginTop: space.sm,
  display: 'inline-block',
  minHeight: 44,
  lineHeight: '44px',
};

/** F123: the member's pass company, or null for someone who pays the gym. */
function memberRowPass(members: readonly { id: string; passCompany?: string | null }[], memberId: string): string | null {
  const m = members.find((x) => x.id === memberId);
  return m ? passCompanyOf(m) : null;
}
