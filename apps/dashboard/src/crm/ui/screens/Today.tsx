/**
 * Today — the screen the owner opens first.
 *
 * It answers three questions in order: what is my gym worth right now, who do I
 * need to talk to today, and who owes me money. Everything else is one tap away.
 * Deliberately no vanity charts: the research is blunt that owners judge this
 * category on whether it saves them a task, not on how it looks.
 */

import { collectedOn, gymHasRecords, tileCounts } from '../../logic/homeTiles';
import { t } from '../../lang/lang';
import { dueCount } from '../../logic/enquiries';
import { QuickActions } from '../QuickActions';
import { InstallCard } from '../InstallCard';
import { PhoneLinksCard } from '../PhoneLinksCard';
import { PlanRequestsCard } from '../PlanRequestsCard';
import { SetupSlotProvider } from '../SetupSlot';
import { JoinedOnlineCard } from '../JoinedOnlineCard';
import { DeskAskCard } from '../DeskAskCard';
import { DeskCodeCard } from '../DeskCodeCard';
import type { JoinToOpen } from '../openRequest';
import { RequestLander } from '../RequestLander';
import { LatestAlertsCard, NeedsYouCard } from '../NeedsYou';
import { TodayAiCard } from '../../assistant/ui/TodayAiCard';
import { getsAutoWish } from '../../assistant/answer';
import { useAppSends, useAutoWish } from '../../shop/birthdayAuto';
import { TrialBanner } from '../TrialBanner';
import { LapseBanner, useLapseWords } from '../LapseBanner';
import { RenewReminder, useRenewWords } from '../BillingOnline';
import { useCan, useRole } from '../../auth/AuthProvider';
import { canOpen } from '../../auth/permissions';
import { APP_SENDS_WORDS } from '../../logic/appSends';
import { compareCalls, endingSoon, onCallList } from '../../logic/audience';
import { isBirthdayToday } from '../../logic/homeTiles';
import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { rewardsToGive } from '../../logic/workoutOffer';
import { probeOffers } from '../../shop/offerServer';
import { usePoll } from '../../shop/ShopProvider';

import { JoinCodeCard } from '../../shop/JoinCode';
import { ShopTodayCard } from '../../shop/ShopTodayCard';
import { useCrm } from '../../store';
import { atRiskList, isRegisterInUse, JUST_QUIET_BODY, JUST_QUIET_TITLE, justQuiet, riskReasonShort } from '../../logic/attendance';
import { formatDay, monthKey, relativeDay } from '../../logic/dates';
import { bookedP, lastPlanDay, needsAttentionToday, WINBACK_WINDOW_DAYS } from '../../logic/membership';
import { formatINR, sumPaise } from '../../logic/money';
import { takenHere } from '../../logic/payments';
import { formatPhone, initials, phoneDigits } from '../../logic/members';
import type { Member } from '../../types';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  Grid,
  PageHeader,
  Row,
  SectionTitle,
  StatTile,
  TOUCH,
  color,
  useIsCompact,
  font,
  space,
} from '../kit';
import { HeldMoneyMark, WaitingMoneyLine } from '../offline';
import { NumbersSection } from '../OwnerNumbers';
import { MessagedMark } from '../MessagedMark';
import { WhatsAppSheet } from '../WhatsAppSheet';
import { cameInWithProblem, type CameInRow } from '../../logic/cameInToday';
import { isMonday, weekNumbers, weekSummaryText } from '../../logic/weekSummary';
import { whatsAppHref } from '../../shop/invite';
import { useMessageMarks, useWrittenOrder } from '../../shop/messageMarks';
import { writtenLast, wroteAbout } from '../../logic/messageMarks';
import { validateE164 } from '../../logic/members';
import { useHasFeature } from '../../plan/GymPackProvider';
import { ProNote } from '../../plan/ProNote';
import { Link, navigate } from '../router';
import { PaidOnlineCard } from '../../pay/PaidOnline';
import { feeDueRows } from '../../logic/feeDue';

/**
 * R-893 G5 (approved board, Today): "Fees due today: 2 members" and "See who" (Money > Dues). The same rows as the
 * staff "Due amount reminders" card (logic/feeDue.ts feeDueRows), so the two never disagree. Hidden when nobody's
 * pay-by day is today. A count of people, never money, so the front desk sees it too.
 */
function FeesDueTodayLine() {
  const { snapshot, today } = useCrm();
  const total = useMemo(
    () => feeDueRows({ members: snapshot.members, memberships: snapshot.memberships, payments: snapshot.payments, today }).total,
    [snapshot.members, snapshot.memberships, snapshot.payments, today],
  );
  if (total === 0) return null;
  return (
    <Card style={{ marginBottom: space.lg }}>
      <div data-testid="fees-due-today" style={{ display: 'flex', alignItems: 'center', gap: space.md, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 180px', minWidth: 0, fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.ink }}>
          {`Fees due today: ${total === 1 ? '1 member' : `${total} members`}`}
        </div>
        <Button variant="ghost" onClick={() => navigate('/money/dues')}>
          See who
        </Button>
      </div>
    </Card>
  );
}

/** `request`: the alert id of the address `/request/<id>` (R-1124), a push alert that names one request. */
export function TodayScreen({ request }: { request?: string } = {}) {
  // R-1124: the join request a tap on its alert opened: its form opens by itself (JoinedOnlineCard).
  const [joinToOpen, setJoinToOpen] = useState<JoinToOpen | null>(null);
  // F592: the join request an alert asks for, before the page goes to its row (it may have a later day).
  const [joinToShow, setJoinToShow] = useState<JoinToOpen | null>(null);
  // F478: the same for a request to be added as a member (DeskAskCard).
  const [deskToOpen, setDeskToOpen] = useState<JoinToOpen | null>(null);
  const { snapshot, memberViews, allMemberViews, today, desk } = useCrm();
  // R-1199: this page reads who opened WhatsApp for whom; a plain "Message" opens an empty chat, so it has no kind.
  const { noteOpened } = useMessageMarks();
  // F592: the people somebody wrote to stand at the end of their list. It changes only while nobody touches the page.
  const written = useWrittenOrder();
  const messaged = (memberId: string) => noteOpened(memberId, 'other');
  const compact = useIsCompact();
  const numbersOn = useHasFeature('yourNumbers');
  // Billing step 1 (R-384): grace / basic mode / read-only, only once PLAN_GATE_ON is on.
  const lapse = useLapseWords();
  // Billing step 3 (0063): the last 7 days of a paid plan, owner only, while online buying is switched on.
  const renew = useRenewWords();
  // Staff (front desk) sees counts of people, never the gym's money totals (permissions.ts).
  const seeTotals = useCan()('seeTotals');

  const stats = useMemo(() => {
    const expiring = memberViews.filter((v) => v.state === 'expiring');
    const expired = memberViews.filter((v) => v.state === 'expired');
    // Over EVERY member, archived included: archiving someone who owes ₹5,000
    // must not quietly remove ₹5,000 from what the gym is owed.
    // R-1186: what is due now. The money for plans that have not started stands beside it, never in it.
    const dues = allMemberViews.filter((v) => v.dueNowP > 0);

    const thisMonth = monthKey(today);
    const collectedThisMonth = sumPaise(
      snapshot.payments.filter((p) => takenHere(p) && monthKey(p.paidOn) === thisMonth).map((p) => p.amountP),
    );

    const visitsToday = snapshot.visits.filter((v) => v.visitedOn === today).length;

    return {
      expiring,
      expired,
      recentlyLapsed: expired.filter((v) => needsAttentionToday(v)).length,
      dues,
      duesTotalP: sumPaise(dues.map((v) => v.dueNowP)),
      bookedTotalP: sumPaise(allMemberViews.map((v) => bookedP(v))),
      collectedThisMonth,
      visitsToday,
    };
  }, [memberViews, allMemberViews, snapshot, today]);

  const tiles = useMemo(() => tileCounts(memberViews, today), [memberViews, today]);
  const collectedToday = useMemo(() => collectedOn(snapshot.payments, today), [snapshot.payments, today]);
  const enquiriesDue = useMemo(() => dueCount(snapshot.enquiries ?? [], today), [snapshot.enquiries, today]);

  // Only people still worth a conversation today. A member who left two years ago
  // is a win-back campaign, not a phone call this morning — and a list that never
  // forgets anyone is a list the owner stops opening.
  const renewals = useMemo(
    () => writtenLast(memberViews.filter((v) => onCallList(v, today)).sort(compareCalls(today)), (v) => v.member.id, written),
    [memberViews, today, written],
  );

  const duesList = useMemo(
    () => [...stats.dues].sort((a, b) => b.dueNowP - a.dueNowP).slice(0, 6),
    [stats.dues],
  );

  // Paying members who have stopped showing up. A different list from the one above
  // it on purpose: those people's memberships are running out, these people's
  // memberships are fine and they have quietly stopped coming — which is the thing
  // an owner cannot see without this product.
  const atRisk = useMemo(
    () => writtenLast(atRiskList(snapshot.members, snapshot.memberships, snapshot.visits, today), (r) => r.member.id, written),
    [snapshot.members, snapshot.memberships, snapshot.visits, today, written],
  );

  // An empty list means "nobody has drifted" or "we have no attendance to read" —
  // two completely different messages.
  const registerUsed = useMemo(() => isRegisterInUse(snapshot.visits, today), [snapshot.visits, today]);
  const quiet = useMemo(() => justQuiet(snapshot.visits, today), [snapshot.visits, today]);

  // Owner, 1 Nov 2026: a brand-new gym is not shown a wall of zeros (its first steps are on Set up your gym, R-526).
  // The tiles and lists come back by themselves with the first member, sale, payment, visit or enquiry.
  const hasRecords = gymHasRecords(snapshot);

  // Launch audit 3 Nov 2026: on a phone, once a member has joined in the app (the last Get started
  // step) the gym code card has done its job on Today; it stays in Settings -> Member app and Invite.
  // The shop card moves below the lists. A new gym, and a computer, keep both at the top.
  const appInUse = useMemo(() => snapshot.members.some((m) => !m.archived && Boolean(m.appUserId)), [snapshot.members]);
  const setupAtBottom = compact && hasRecords && appInUse;

  return (
    // Fresh eyes (14 Nov 2026): the alerts offer and the install banner take turns (one at a time).
    <SetupSlotProvider>
      <PageHeader
        // The gym's name is already in the sidebar (and the phone's top bar); a
        // second copy as the page title said nothing about which page this is.
        title={t('Today')}
        subtitle={formatDay(today)}
      />

      {/* R-1124: opens the request a bell card, an alert or a line of "Needs you" names; a small card only when that cannot be done. */}
      <RequestLander request={request} onShow={setJoinToShow} onJoin={setJoinToOpen} onDesk={setDeskToOpen} />

      {/* R-1403: only while WhatsApp is down: the desk verifies a member's number with the code on their phone. */}
      <DeskCodeCard />

      {/* R-97 (0030): the owner's free trial, in words (nothing locks when it ends). */}
      {/* R-319 item 8a: everything waiting for the desk or the owner, at the top (hidden when nothing waits). */}
      <NeedsYouCard />
      {/* R-506 (0075): the latest from members, the last 24 hours (hidden when none or before 0075). */}
      <LatestAlertsCard />
      {/* R-561: the offer of alerts with the admin app closed moved to the top of the bell panel (BellAlertsCard). */}

      {/* F201: the AI Assistant's box and today's ideas (owner only; hidden until the gym's server has 0071). */}
      <TodayAiCard />

      {/* R-893 G5 (approved board): members whose pay-by day is today, one line and a way to the list (hidden when none). */}
      <FeesDueTodayLine />

      {/* Billing step 1: when the plan has run out, that line replaces the trial line. */}
      {lapse ? <LapseBanner words={lapse} /> : renew ? <RenewReminder text={renew} /> : <TrialBanner />}

      {/* Offline front desk, step 3: money taken on this device that is not on the server yet. */}
      <WaitingMoneyLine state={desk} />

      {/* F79 (R-328): online payments whose receipt could not be made by itself (hidden when none). */}
      <PaidOnlineCard />

      {/* Backlog (21 Oct): big buttons for the desk's common jobs, chosen and ordered by the owner. */}
      <QuickActions />

      {/* R-526 (owner, 14 Nov 2026): the first steps of a new gym moved to their own page, Set up your gym. */}

      {/* Phones only, until installed or closed: "Phone par app lagao". */}
      <InstallCard variant="banner" />

      {/* Messages & offers (22 Oct 2026): who to message today, each opening its ready message. */}
      <MessageNudges />

      {/* #49 step 2: earned workout-offer rewards waiting for the desk's one tap (owner and desk). */}
      <RewardNudge />

      {/* F150: members' "Pause my plan" / "Renew my plan" from the app, one tap to approve (owner and
          desk). Hidden until the gym server has 0044, and when there is nothing to show. */}
      <div id="needs-plan-requests">
        <PlanRequestsCard />
      </div>

      {/* R-513: people who filled the gym's "Become a member" page, one tap to make them a member (owner and
          desk). Hidden when nobody is waiting. */}
      <div id="needs-online-joins">
        <JoinedOnlineCard open={joinToOpen} show={joinToShow} />
      </div>

      {/* R-1082: members whose verified number is not on the list asked the desk from the app (owner and desk).
          Hidden when nobody is waiting. The bell's "See request" opens the person's row and, when nothing
          else must be decided first, the Add member form (RequestLander, F478). */}
      <div id="needs-desk-asks">
        <DeskAskCard open={deskToOpen} />
      </div>

      {/* 0048 (R-287): numbers members typed at the poster check-in, waiting for the desk's yes (owner
          and desk). Hidden until the gym server has 0048, and when none are waiting. */}
      <div id="needs-phone-links">
        <PhoneLinksCard />
      </div>

      {/* The join code first: it is how members get into the app, and the shop
          card beside it is the part of the demo that moves on its own. */}
      {!setupAtBottom && (
        <>
          <Grid min={320}>
            <JoinCodeCard compact flush />
            <ShopTodayCard flush />
          </Grid>
          <div style={{ height: space.md }} />
        </>
      )}

      {hasRecords && (
      <>
      {/* Gym Panel step 3 (15 Oct 2026): the tiles Jaipur owners already know from GoGym4U and
          GymBook, in their order — today's money first, then who is about to end (today, 1-3,
          4-7, 8-15 days), who has ended, fees due, birthdays and who came in today. Every tile
          opens its own list, filtered by the same rule as the number (logic/homeTiles.ts). */}
      <Grid min={compact ? 140 : 200}>
        {seeTotals && (
          <StatTile
            label={t("Today's collection")}
            value={formatINR(collectedToday)}
            tone="good"
            onClick={() => navigate('/money/today')}
            sub={t('This month {amount}', { amount: formatINR(stats.collectedThisMonth) })}
          />
        )}
        <StatTile
          label={t('Active members')}
          value={tiles.active}
          tone="accent"
          onClick={() => navigate('/members/f/active')}
          sub={t('With a running plan')}
        />
        <StatTile
          label={t('Ending today')}
          value={tiles['exp-today']}
          tone={tiles['exp-today'] > 0 ? 'critical' : undefined}
          onClick={() => navigate('/members/f/exp-today')}
          sub={t('Last day of their plan')}
        />
        <StatTile
          label={t('Ending in 1-3 days')}
          value={tiles['exp-1-3']}
          tone={tiles['exp-1-3'] > 0 ? 'warn' : undefined}
          onClick={() => navigate('/members/f/exp-1-3')}
          sub={t('Renew them now')}
        />
        <StatTile
          label={t('Ending in 4-7 days')}
          value={tiles['exp-4-7']}
          tone={tiles['exp-4-7'] > 0 ? 'warn' : undefined}
          onClick={() => navigate('/members/f/exp-4-7')}
          sub={t('Remind them this week')}
        />
        <StatTile
          label={t('Ending in 8-15 days')}
          value={tiles['exp-8-15']}
          onClick={() => navigate('/members/f/exp-8-15')}
          sub={t('Coming up')}
        />
        <StatTile
          label={t('Expired')}
          value={tiles.expired}
          tone={tiles.expired > 0 ? 'critical' : undefined}
          onClick={() => navigate('/members/f/expired')}
          sub={t('{n} in the last {days} days', { n: stats.recentlyLapsed, days: WINBACK_WINDOW_DAYS })}
        />
        {seeTotals && (
          <StatTile
            data-testid="today-fees-due"
            label={t('Fees due')}
            value={formatINR(stats.duesTotalP)}
            tone={stats.duesTotalP > 0 ? 'warn' : undefined}
            onClick={() => navigate('/money/dues')}
            sub={
              stats.bookedTotalP > 0
                ? stats.dues.length === 1
                  ? t('1 member. Booked, not started: {amount}', { amount: formatINR(stats.bookedTotalP) })
                  : t('{n} members. Booked, not started: {amount}', { n: stats.dues.length, amount: formatINR(stats.bookedTotalP) })
                : stats.dues.length === 1
                  ? t('1 member')
                  : t('{n} members', { n: stats.dues.length })
            }
          />
        )}
        <StatTile
          label={t('Birthdays today')}
          value={tiles.birthday}
          onClick={() => navigate('/members/f/birthday')}
          sub={t('Send a wish')}
        />
        <StatTile
          label={t('Came in today')}
          value={stats.visitsToday}
          onClick={() => navigate('/attendance')}
          sub={t('Open the register')}
        />
        <StatTile
          label={t('Enquiries to call')}
          value={enquiriesDue}
          tone={enquiriesDue > 0 ? 'warn' : undefined}
          onClick={() => navigate('/enquiries')}
          sub={t('Follow-ups due')}
        />
        {/* "Losing the habit" is not a tile: it is the list right below, and the
            same number twice on one screen is a duplicate, not a summary. */}
      </Grid>

      <div style={{ height: space.lg }} />

      {/* Launch audit 3 Nov 2026: came in today with no running plan or owing money. */}
      <CameInCard />

      {/* Launch audit 3 Nov 2026: Mondays, last week's numbers for the owner's own WhatsApp. */}
      {seeTotals && isMonday(today) && <WeekSummaryCard />}

      {/* Launch audit 3 Nov 2026: the people to act on come right under the tiles, money to
          collect second (it sat at the very bottom of a ~12-screen phone page), then the habit list. */}
      <Grid min={290}>
        <Card>
          <SectionTitle
            action={
              <Link to="/members">
                <span style={moreLink}>{t('See all')}</span>
              </Link>
            }
          >
            {t('Talk to these members')}
          </SectionTitle>
          {renewals.length === 0 ? (
            <EmptyState
              title={t('Nobody to follow up')}
              body={t('No plans are ending soon, and no plan ended in the last {days} days.', { days: WINBACK_WINDOW_DAYS })}
            />
          ) : (
            <div style={{ display: 'grid', gap: space.sm }}>
              {renewals.slice(0, 6).map((v) => (
                <div key={v.member.id}>
                  <PersonRow
                    member={v.member}
                    detail={
                      v.current
                        ? `${v.current.planName} · ${
                            v.state === 'expired' ? 'expired' : 'ends'
                          } ${relativeDay(lastPlanDay(v) ?? v.current.endsOn, today)}`
                        : t('No membership')
                    }
                    tone={v.state === 'expired' ? color.criticalText : color.warning}
                    onMessage={messaged}
                  />
                  <HeldMoneyMark memberId={v.member.id} style={{ marginLeft: 32 + space.md }} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          {/* Every list on this screen has a "See all" — without one this title sat
              11px higher than its neighbours. */}
          <SectionTitle
            action={
              <Link to="/money/dues">
                <span style={moreLink}>{t('See all')}</span>
              </Link>
            }
          >
            {t('Money to collect')}
          </SectionTitle>
          {duesList.length === 0 ? (
            <EmptyState
              title={stats.bookedTotalP > 0 ? t('Nothing to collect now') : t('Everyone has paid')}
              body={t('No member has dues.')}
            />
          ) : (
            <div style={{ display: 'grid', gap: space.sm }}>
              {duesList.map((v) => (
                <div key={v.member.id}>
                  <PersonRow
                    member={v.member}
                    detail={t('{amount} due', { amount: formatINR(v.dueNowP) })}
                    tone={color.warning}
                    onMessage={messaged}
                  />
                  <HeldMoneyMark memberId={v.member.id} style={{ marginLeft: 32 + space.md }} />
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <SectionTitle
            action={
              <Link to="/attendance/risk">
                <span style={moreLink}>{t('See all')}</span>
              </Link>
            }
          >
            {t('Losing the habit')}
          </SectionTitle>
          {atRisk.length === 0 ? (
            registerUsed ? (
              <EmptyState
                title={t(quiet ? JUST_QUIET_TITLE : 'Nobody is losing the habit')}
                body={
                  quiet
                    ? t(JUST_QUIET_BODY, { from: formatDay(quiet.from), to: formatDay(quiet.to) })
                    : t('Every member with a running plan is coming as usual, or is on a freeze.')
                }
              />
            ) : (
              // Claiming that nobody stays away would be inventing evidence this gym
              // has not yet produced.
              <EmptyState
                title={t('Start checking members in')}
                body={t('After a few days of check-ins, this fills in by itself.')}
              />
            )
          ) : (
            <div style={{ display: 'grid', gap: space.sm }}>
              {atRisk.slice(0, 6).map((r) => (
                <PersonRow
                  key={r.member.id}
                  member={r.member}
                  detail={riskReasonShort(r)}
                  tone={r.band === 'settling_in' ? color.criticalText : color.warning}
                  onMessage={messaged}
                />
              ))}
            </div>
          )}
        </Card>
      </Grid>

      <div style={{ height: space.xl }} />

      {/* R-168: five numbers with a trend line each (money owed is the owner's); a tap opens the list. */}
      {/* T66: Pro (closed only once PLAN_GATE_ON is on and the gym is on Starter). */}
      {numbersOn ? <NumbersSection /> : <ProNote feature="yourNumbers" />}

      {setupAtBottom && (
        <div style={{ marginTop: space.xl }}>
          <ShopTodayCard flush />
        </div>
      )}
      </>
      )}
    </SetupSlotProvider>
  );
}

/**
 * Launch audit 3 Nov 2026 (owner side #5): members who checked in today with no running plan or
 * owing money (an ended plan does not stop a check-in, at the desk or by the QR poster). Each row
 * opens the ready WhatsApp message: fees when they owe, plan ended otherwise. Gone when nobody.
 */
function CameInCard() {
  const { snapshot, allMemberViews, today } = useCrm();
  const rows = useMemo(() => cameInWithProblem(snapshot.visits, allMemberViews, today), [snapshot.visits, allMemberViews, today]);
  const [open, setOpen] = useState<CameInRow | null>(null);
  if (rows.length === 0) return null;
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>{t('Came in today with an ended plan or fees due')}</SectionTitle>
      <p style={{ margin: `-${space.sm}px 0 ${space.md}px`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
        {t('They checked in today. Ask them to renew or pay before they leave.')}
      </p>
      <div style={{ display: 'grid', gap: space.sm }}>
        {rows.slice(0, 5).map((r) => (
          <Row key={r.view.member.id} gap={space.md} wrap={false}>
            <Link to={`/members/${r.view.member.id}`}>
              <span style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: TOUCH, minWidth: 0 }}>
                <Avatar text={initials(r.view.member.fullName)} size={32} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>{r.view.member.fullName}</div>
                  <div style={{ fontFamily: font.body, fontSize: 12, color: r.noPlan ? color.criticalText : color.warning, textWrap: 'pretty' }}>
                    {cameInDetail(r)}
                  </div>
                  <MessagedMark memberId={r.view.member.id} />
                  <HeldMoneyMark memberId={r.view.member.id} />
                </div>
              </span>
            </Link>
            <span style={{ flex: 1 }} />
            <Button variant="ghost" onClick={() => setOpen(r)} ariaLabel={`${t('Message')}: ${r.view.member.fullName}`}>
              {t('Message')}
            </Button>
          </Row>
        ))}
      </div>
      {rows.length > 5 && (
        <p style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
          <Link to="/attendance">
            <span style={moreLink}>{t('{n} more in the register.', { n: rows.length - 5 })}</span>
          </Link>
        </p>
      )}
      {open && (
        <WhatsAppSheet view={open.view} startWith={open.dueP > 0 ? 'fees' : 'ended'} onClose={() => setOpen(null)} />
      )}
    </Card>
  );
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

/**
 * Launch audit 3 Nov 2026 (revenue ideas): Mondays, the owner sends last week's numbers to himself
 * or a partner from his own WhatsApp (logic/weekSummary.ts). Owner and money-seeing roles only.
 */
function WeekSummaryCard() {
  const { snapshot, allMemberViews, today } = useCrm();
  const text = useMemo(
    () => weekSummaryText(snapshot.gym.name, weekNumbers(snapshot, allMemberViews, today)),
    [snapshot, allMemberViews, today],
  );
  return (
    <Card style={{ marginBottom: space.lg }}>
      <SectionTitle>{t('Last week at your gym')}</SectionTitle>
      <p style={{ margin: `-${space.sm}px 0 ${space.md}px`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
        {t('Send last week’s money, plans sold and check-ins to yourself or your partner on WhatsApp.')}
      </p>
      <Button variant="ghost" onClick={() => window.open(whatsAppHref(text), '_blank', 'noopener')}>
        {t('Share on WhatsApp')}
      </Button>
    </Card>
  );
}

/**
 * Messages & offers step 1 (22 Oct 2026, R-offers-notices §6): "3 birthdays today", "5 plans end this
 * week", each opening the ready message with its group picked. The owner's (messages are owner-only);
 * gone when there is nobody to message. R-608 (16 Nov 2026): with the automatic birthday wish on, only the birthdays
 * it will not reach are counted (logic/autoWish.ts), as on the AI Assistant's idea; none: no row. Online and not
 * answered yet: no birthday row for that moment.
 * F592: only the people who are left count: not those somebody opened WhatsApp for with the same message in the last 3 days.
 * Once somebody is written to, a member without a full mobile number does not keep the line: WhatsApp cannot reach them.
 */
function MessageNudges() {
  const { memberViews, today } = useCrm();
  const role = useRole();
  const wish = useAutoWish();
  const ids = wish instanceof Set ? wish : null;
  const { markOf } = useMessageMarks();
  const appSends = useAppSends();
  const counts = useMemo(() => {
    const now = Date.now();
    const wishes = wish === 'waiting' ? [] : memberViews.filter((v) => isBirthdayToday(v.member.dateOfBirth, today) && !(ids && getsAutoWish(v, ids)));
    const plans = memberViews.filter((v) => endingSoon(v, today));
    const left = (list: typeof plans, kind: 'birthday' | 'ending') => {
      const open = list.filter((v) => !wroteAbout(markOf(v.member.id), kind, now));
      return open.length === list.length ? open.length : open.filter((v) => validateE164(v.member.phone) !== null).length;
    };
    return { birthdays: left(wishes, 'birthday'), allBirthdays: wishes.length, ending: left(plans, 'ending'), allEnding: plans.length, byApp: plans.filter((v) => !wroteAbout(markOf(v.member.id), 'ending', now) && appSends('ending', v)).length };
  }, [memberViews, today, wish, ids, markOf, appSends]);
  if (!canOpen(role, '/messages') || (counts.birthdays === 0 && counts.ending === 0)) return null;
  const birthdayText = counts.birthdays < counts.allBirthdays
    ? counts.birthdays === 1
      ? t('1 more birthday wish to send today')
      : t('{n} more birthday wishes to send today', { n: counts.birthdays })
    : ids
    ? counts.birthdays === 1
      ? t('1 member gets no automatic birthday wish today')
      : t('{n} members get no automatic birthday wish today', { n: counts.birthdays })
    : counts.birthdays === 1
      ? t('1 birthday today')
      : t('{n} birthdays today', { n: counts.birthdays });
  const endingText = counts.ending < counts.allEnding
    ? counts.ending === 1
      ? t('1 more member to remind before their plan ends')
      : t('{n} more members to remind before their plan ends', { n: counts.ending })
    : counts.ending === 1
      ? t('1 plan ends in the next 7 days')
      : t('{n} plans end in the next 7 days', { n: counts.ending });
  const rows = [
    counts.birthdays > 0 && {
      text: birthdayText,
      also: null,
      action: t('Send wishes'),
      to: '/messages/birthday',
    },
    counts.ending > 0 && {
      text: endingText,
      // R-1392: the desk decides, and knows that these people hear it from their app too.
      also: counts.byApp === 0 ? null : counts.byApp === 1 ? t(APP_SENDS_WORDS.one) : t(APP_SENDS_WORDS.many, { n: counts.byApp }),
      action: t('Remind them'),
      to: '/messages/ending',
    },
  ].filter((r): r is { text: string; also: string | null; action: string; to: string } => Boolean(r));
  return (
    <Card pad={space.lg} style={{ marginBottom: space.md }}>
      <SectionTitle>{t('Messages to send')}</SectionTitle>
      <div style={{ display: 'grid', gap: space.sm, marginTop: -space.sm }}>
        {rows.map((r) => (
          <Row key={r.to} gap={space.md} wrap={false}>
            <span style={{ flex: 1, minWidth: 0, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
              {r.text}
              {r.also ? (
                <span data-testid="nudge-app-sends" style={{ display: 'block', marginTop: 2, fontSize: 13, fontWeight: 400, color: color.inkSecondary }}>
                  {r.also}
                </span>
              ) : null}
            </span>
            <Button variant="ghost" onClick={() => navigate(r.to)} ariaLabel={`${r.action}: ${r.text}`}>
              {r.action}
            </Button>
          </Row>
        ))}
      </div>
    </Card>
  );
}

/**
 * #49 step 2 (23 Oct 2026): "2 rewards to give" when members reached a workout offer's target and
 * the days wait for the desk. Online gyms on a server with 0025 only; nothing otherwise.
 */
function RewardNudge() {
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const [count, setCount] = useState(0);
  const [server, setServer] = useState<'yes' | 'no' | 'unknown'>('unknown');
  const load = useCallback(async () => {
    if (!key) return;
    try {
      const r = await probeOffers(key);
      setServer(r.server);
      setCount(r.server === 'yes' ? rewardsToGive(r.answer) : 0);
    } catch (e) {
      console.warn('[ForgeErr] today: rewards to give', e);
    }
  }, [key]);
  usePoll(load, 60_000, key !== null && server !== 'no');
  if (!key || count === 0) return null;
  const text = count === 1 ? '1 reward to give' : `${count} rewards to give`;
  return (
    <Card pad={space.lg} style={{ marginBottom: space.md }}>
      <SectionTitle>Workout offer</SectionTitle>
      <Row gap={space.md} wrap={false}>
        <span style={{ flex: 1, minWidth: 0, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>{text}</span>
        <Button variant="ghost" onClick={() => navigate('/messages/offer')} ariaLabel={`Give rewards: ${text}`}>
          Give
        </Button>
      </Row>
    </Card>
  );
}

function PersonRow({ member, detail, tone, onMessage }: {
  member: Member;
  detail: string;
  tone: string;
  /** "Message" was tapped (R-1199). The link opens by itself; nothing here holds it up. */
  onMessage: (memberId: string) => void;
}) {
  return (
    <Row gap={space.md} wrap={false}>
      <Link to={`/members/${member.id}`}>
        {/* The whole name-and-status block is one 44px target. It measured 36px:
            the kit commits to 44 and the "Message" link beside it already is, so
            the two halves of the same row disagreed under a thumb. */}
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: space.md,
            minHeight: TOUCH,
            minWidth: 0,
          }}
        >
          <Avatar text={initials(member.fullName)} size={32} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
              {member.fullName}
            </div>
            {/* `pretty` keeps a lone last word ("ago") off a line of its own. */}
            <div style={{ fontFamily: font.body, fontSize: 12, color: tone, textWrap: 'pretty' }}>{detail}</div>
            <MessagedMark memberId={member.id} />
          </div>
        </span>
      </Link>
      <span style={{ flex: 1 }} />
      <a
        href={`https://wa.me/${phoneDigits(member.phone)}`}
        target="_blank"
        rel="noreferrer"
        title={`WhatsApp ${formatPhone(member.phone)}`}
        data-testid="today-message"
        onClick={() => onMessage(member.id)}
        style={{
          fontFamily: font.body,
          fontSize: 12,
          fontWeight: 700,
          color: color.accentBright,
          textDecoration: 'none',
          whiteSpace: 'nowrap',
          // The kit commits to 44px targets; this link was 55x32.
          minHeight: 44,
          minWidth: 64,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {t('Message')}
      </a>
    </Row>
  );
}

const moreLink: React.CSSProperties = {
  fontFamily: "'Manrope', system-ui, sans-serif",
  fontSize: 13,
  color: color.accentBright,
  // An 18px text link is not a tap target.
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: TOUCH,
  paddingLeft: space.sm,
  // R-593: "Sab dekho" broke onto two lines on a 320 px phone; a two-word link stays whole (the title wraps instead).
  whiteSpace: 'nowrap',
};
