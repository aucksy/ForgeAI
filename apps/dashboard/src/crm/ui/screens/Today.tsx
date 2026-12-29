/**
 * Today: the screen the owner opens first. F658 (R-1415, owner, 29 Dec 2026: "make it look less intimidating and show only
 * what's important at the time"): it answers one question, who needs me now? The desk's buttons, then one card with one
 * button a line and the members who stopped coming (ui/TodayNeeds.tsx), then closed rows that already tell their number
 * (ui/Fold.tsx). Nothing of the older, longer page is gone: every tile, list and card is in one of those rows.
 */
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { useAuth, useCan, useRole } from '../../auth/AuthProvider';
import { TodayAiCard } from '../../assistant/ui/TodayAiCard';
import { useAssistant } from '../../assistant/useAssistant';
import { t } from '../../lang/lang';
import { compareCalls, onCallList } from '../../logic/audience';
import { formatDay, monthKey, relativeDay } from '../../logic/dates';
import { dueCount } from '../../logic/enquiries';
import { collectedOn, gymHasRecords, tileCounts } from '../../logic/homeTiles';
import { bookedP, lastPlanDay, needsAttentionToday, WINBACK_WINDOW_DAYS } from '../../logic/membership';
import { formatPhone, initials, phoneDigits } from '../../logic/members';
import { writtenLast } from '../../logic/messageMarks';
import { formatINR, sumPaise } from '../../logic/money';
import { takenHere } from '../../logic/payments';
import type { SlotKind } from '../../logic/todayCalm';
import { trialBanner } from '../../logic/trial';
import { isMonday, weekNumbers, weekSummaryText } from '../../logic/weekSummary';
import { PaidOnlineCard } from '../../pay/PaidOnline';
import { useHasFeature } from '../../plan/GymPackProvider';
import { ProNote } from '../../plan/ProNote';
import { whatsAppHref } from '../../shop/invite';
import { JoinCodeCard } from '../../shop/JoinCode';
import { useMessageMarks, useWrittenOrder } from '../../shop/messageMarks';
import { useShop } from '../../shop/ShopProvider';
import { ShopTodayCard } from '../../shop/ShopTodayCard';
import { useCrm } from '../../store';
import type { Member } from '../../types';
import { NobodyToldStrip, useAlertsHere } from '../AlertsHere';
import { RenewReminder, useRenewWords } from '../BillingOnline';
import { Fold, useFolds } from '../Fold';
import { InstallCard, useInstallRow } from '../InstallCard';
import { Avatar, Button, Card, Grid, PageHeader, Row, SectionTitle, StatTile, TOUCH, color, font, space, useIsCompact } from '../kit';
import { LapseBanner, useLapseWords } from '../LapseBanner';
import { MessagedMark } from '../MessagedMark';
import { LatestAlertsCard, useLatestRow } from '../NeedsYou';
import { HeldMoneyMark, WaitingMoneyLine } from '../offline';
import type { JoinToOpen } from '../openRequest';
import { NumbersSection } from '../OwnerNumbers';
import { QuickActions } from '../QuickActions';
import { RequestLander } from '../RequestLander';
import { Link, navigate } from '../router';
import { TodayNeeds, useNudges } from '../TodayNeeds';
import { TrialBanner, useGymTrial } from '../TrialBanner';

/**
 * From this width of the page's own box two columns stand side by side: who needs you on the left, the closed rows on the
 * right. Not the width of the window: the open side panel of the AI Assistant takes a part of it.
 */
const TWO_COLUMNS = 820;

/** True while the box is at least `min` pixels wide; it is measured before the first paint. */
function useWiderThan(box: { current: HTMLElement | null }, min: number): boolean {
  const [wider, setWider] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setWider(el.getBoundingClientRect().width >= min);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, [box, min]);
  return wider;
}

/** `request`: the alert id of the address `/request/<id>` (R-1124), a push alert that names one request. */
export function TodayScreen({ request }: { request?: string } = {}) {
  // R-1124: the join request a tap on its alert opened: its form opens by itself (JoinedOnlineCard).
  const [joinToOpen, setJoinToOpen] = useState<JoinToOpen | null>(null);
  // F592: the join request an alert asks for, before the page goes to its row (it may have a later day).
  const [joinToShow, setJoinToShow] = useState<JoinToOpen | null>(null);
  // F478: the same for a request to be added as a member (DeskAskCard).
  const [deskToOpen, setDeskToOpen] = useState<JoinToOpen | null>(null);
  /** The line of "Needs you" that is open; an alert that names a request opens its line too. */
  const [line, setLine] = useState<string | null>(null);
  const openSlot = (slot: SlotKind) => setLine(slot);
  const { snapshot, today, desk } = useCrm();
  const compact = useIsCompact();
  const box = useRef<HTMLDivElement>(null);
  const wide = useWiderThan(box, TWO_COLUMNS);
  const owner = useCan()('eraseOrDemo');
  const here = useAlertsHere();
  // Billing step 1 (R-384): grace / basic mode / read-only, only once PLAN_GATE_ON is on.
  const lapse = useLapseWords();
  // Billing step 3 (0063): the last 7 days of a paid plan, owner only, while online buying is switched on.
  const renew = useRenewWords();
  // R-97 (0030): the owner's free trial, in words. Calm words wait at the end of the page; a payment that is near does not.
  const trial = trialBanner(useGymTrial(), Date.now());
  const calmTrial = !lapse && !renew && trial?.tone === 'calm' ? trial : null;
  /** Where "Change buttons" stands: beside the title on a computer, at the end of the page on a phone. */
  const [changeAt, setChangeAt] = useState<HTMLElement | null>(null);
  const changeSpot = owner ? <div ref={setChangeAt} style={{ minHeight: TOUCH }} /> : undefined;
  // Owner, 1 Nov 2026: a brand-new gym is not shown a wall of zeros (its first steps are on Set up your gym, R-526).
  const hasRecords = gymHasRecords(snapshot);

  const needs = (
    <>
      {!hasRecords ? <FirstMember owner={owner} /> : null}
      <TodayNeeds here={here} asked={{ join: joinToOpen, show: joinToShow, desk: deskToOpen }} open={line} onOpen={setLine} />
    </>
  );

  return (
    <>
      <PageHeader
        // The gym's name is already in the sidebar (and the phone's top bar); a
        // second copy as the page title said nothing about which page this is.
        title={t('Today')}
        subtitle={formatDay(today)}
        beside
        actions={compact ? undefined : changeSpot}
      />

      {/* Backlog (21 Oct): big buttons for the desk's common jobs, chosen and ordered by the owner. They never move. */}
      <QuickActions changeAt={changeAt} />

      {/* Only what must not wait: money that is only on this device, the gym's own plan, and a gym that hears nothing. */}
      <WaitingMoneyLine state={desk} />
      {lapse ? <LapseBanner words={lapse} /> : renew ? <RenewReminder text={renew} /> : calmTrial ? null : <TrialBanner words={trial} />}
      <NobodyToldStrip here={here} />
      {/* F79 (R-328): online payments whose receipt could not be made by itself (hidden when none). */}
      <PaidOnlineCard />

      {/* R-1124: opens the request a bell card, an alert or a line of "Needs you" names; a small card only when that cannot be done. */}
      <RequestLander request={request} onShow={setJoinToShow} onJoin={setJoinToOpen} onDesk={setDeskToOpen} onPlace={openSlot} />

      {/* One tree for both widths: a form that is open stays open when the window grows or the phone turns. */}
      <div ref={box} style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) 368px' : 'minmax(0, 1fr)', gap: wide ? space.lg : 0, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>{needs}</div>
        <div style={{ minWidth: 0 }}>
          <Folds hasRecords={hasRecords} narrow={wide} />
        </div>
      </div>

      {calmTrial ? <TrialBanner words={calmTrial} /> : null}
      {compact ? changeSpot : null}
    </>
  );
}

/** A gym with no records yet: what to do first, and no zeros. */
function FirstMember({ owner }: { owner: boolean }) {
  return (
    <Card pad={space.lg} style={{ marginBottom: space.lg }}>
      <h2 style={{ margin: 0, fontFamily: font.display, fontSize: 18, color: color.ink }}>{t('Start with your first member')}</h2>
      <p style={{ margin: `${space.xs}px 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary }}>
        {t('This page fills up as you add members, plans and visits.')}
      </p>
      <Row gap={space.sm}>
        <Button data-testid="first-member" onClick={() => navigate('/members/new')}>
          {t('New member')}
        </Button>
        {owner ? (
          <Button variant="ghost" data-testid="first-setup" onClick={() => navigate('/setup')}>
            {t('Set up your gym')}
          </Button>
        ) : null}
      </Row>
    </Card>
  );
}

/** Everything of Today that can wait: closed rows, each with its number. What is inside is drawn only when it is open. */
function Folds({ hasRecords, narrow }: { hasRecords: boolean; narrow: boolean }) {
  const { snapshot, memberViews, allMemberViews, today } = useCrm();
  const { session } = useAuth();
  const role = useRole();
  const compact = useIsCompact();
  const folds = useFolds(String(session?.gymId ?? snapshot.gym.gymId), role);
  // R-1199: this page reads who opened WhatsApp for whom; a plain "Message" opens an empty chat, so it has no kind.
  const { noteOpened } = useMessageMarks();
  // F592: the people somebody wrote to stand at the end of their list. It changes only while nobody touches the page.
  const written = useWrittenOrder();
  const messaged = (memberId: string) => noteOpened(memberId, 'other');
  const numbersOn = useHasFeature('yourNumbers');
  // Staff (front desk) sees counts of people, never the gym's money totals (permissions.ts).
  const seeTotals = useCan()('seeTotals');
  const { count: latest, mettleup } = useLatestRow();
  const { on: aiOn, wallet } = useAssistant();
  const { cloud, orders } = useShop();
  const nudges = useNudges();
  const install = useInstallRow();

  const stats = useMemo(() => {
    const expired = memberViews.filter((v) => v.state === 'expired');
    // Over EVERY member, archived included: archiving someone who owes ₹5,000
    // must not quietly remove ₹5,000 from what the gym is owed.
    // R-1186: what is due now. The money for plans that have not started stands beside it, never in it.
    const dues = allMemberViews.filter((v) => v.dueNowP > 0);
    const thisMonth = monthKey(today);
    return {
      recentlyLapsed: expired.filter((v) => needsAttentionToday(v)).length,
      dues,
      duesTotalP: sumPaise(dues.map((v) => v.dueNowP)),
      bookedTotalP: sumPaise(allMemberViews.map((v) => bookedP(v))),
      collectedThisMonth: sumPaise(snapshot.payments.filter((p) => takenHere(p) && monthKey(p.paidOn) === thisMonth).map((p) => p.amountP)),
      visitsToday: snapshot.visits.filter((v) => v.visitedOn === today).length,
    };
  }, [memberViews, allMemberViews, snapshot, today]);

  const tiles = useMemo(() => tileCounts(memberViews, today), [memberViews, today]);
  const collectedToday = useMemo(() => collectedOn(snapshot.payments, today), [snapshot.payments, today]);
  const enquiriesDue = useMemo(() => dueCount(snapshot.enquiries ?? [], today), [snapshot.enquiries, today]);

  // Only people still worth a conversation today. A member who left two years ago
  // is a win-back campaign, not a phone call this morning, and a list that never
  // forgets anyone is a list the owner stops opening.
  const renewals = useMemo(
    () => writtenLast(memberViews.filter((v) => onCallList(v, today)).sort(compareCalls(today)), (v) => v.member.id, written),
    [memberViews, today, written],
  );
  const duesList = useMemo(() => [...stats.dues].sort((a, b) => b.dueNowP - a.dueNowP).slice(0, 6), [stats.dues]);

  const row = (id: string) => ({ id, open: folds.isOpen(id), onToggle: () => folds.toggle(id) });
  const people = (n: number) => (n === 1 ? t('1 member') : t('{n} members', { n }));

  const soon = tiles['exp-today'] + tiles['exp-1-3'] + tiles['exp-4-7'];
  const renewClosed = [
    soon > 0 ? (soon === 1 ? t('1 ends in 7 days') : t('{n} end in 7 days', { n: soon })) : null,
    stats.recentlyLapsed > 0 ? t('{n} ended', { n: stats.recentlyLapsed }) : null,
  ].filter(Boolean).join(' · ');
  const noDues = stats.bookedTotalP > 0 ? t('Nothing to collect now') : t('Everyone has paid');
  const duesClosed = stats.dues.length === 0 ? noDues : [people(stats.dues.length), seeTotals ? formatINR(stats.duesTotalP) : null].filter(Boolean).join(' · ');
  const cameIn = t('{n} came in', { n: stats.visitsToday });
  const numbersClosed = seeTotals ? `${t('{amount} collected', { amount: formatINR(collectedToday) })} · ${cameIn}` : cameIn;
  const monday = seeTotals && isMonday(today);

  const later = [
    latest > 0 || folds.isOpen('latest') ? (
      <Fold key="latest" {...row('latest')} icon="bell" name={mettleup ? t('Latest from your members and MettleUp') : t('Latest from your members')} closed={latest > 0 ? t('{n} new', { n: latest }) : t('Nothing new')}>
        {latest === 0 ? <p style={quietLine}>{t('Nothing new in the last 24 hours.')}</p> : null}
        <LatestAlertsCard />
      </Fold>
    ) : null,
    hasRecords && (renewals.length > 0 || nudges.ending) ? (
      <Fold key="renew" {...row('renew')} icon="members" name={t('Plans to renew')} closed={renewClosed}>
        <Card>
          {nudges.ending ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: space.md, marginBottom: space.sm }}>
              <span style={{ flex: 1, minWidth: 0, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
                {nudges.ending.text}
                {nudges.ending.also ? (
                  <span data-testid="nudge-app-sends" style={{ display: 'block', marginTop: 2, fontSize: 13, fontWeight: 400, color: color.inkSecondary }}>
                    {nudges.ending.also}
                  </span>
                ) : null}
              </span>
              <Button variant="ghost" data-testid="renew-remind" onClick={() => navigate('/messages/ending')} ariaLabel={`${t('Remind them')}: ${nudges.ending.text}`}>
                {t('Remind them')}
              </Button>
            </div>
          ) : null}
          <div style={{ display: 'grid', gap: space.sm }}>
            {renewals.slice(0, 6).map((v) => (
              <div key={v.member.id}>
                <PersonRow
                  member={v.member}
                  detail={
                    v.current
                      ? `${v.current.planName} · ${v.state === 'expired' ? 'expired' : 'ends'} ${relativeDay(lastPlanDay(v) ?? v.current.endsOn, today)}`
                      : t('No membership')
                  }
                  tone={v.state === 'expired' ? color.criticalText : color.warning}
                  onMessage={messaged}
                />
                <HeldMoneyMark memberId={v.member.id} style={{ marginLeft: 32 + space.md }} />
              </div>
            ))}
          </div>
          <Link to="/members">
            <span style={moreLink}>{t('See all')}</span>
          </Link>
        </Card>
      </Fold>
    ) : null,
    hasRecords ? (
      <Fold key="dues" {...row('dues')} icon="money" name={t('Fees to collect')} closed={duesClosed}>
        <Card>
          {duesList.length === 0 ? (
            <p style={quietLine}>{noDues}</p>
          ) : (
            <div style={{ display: 'grid', gap: space.sm }}>
              {duesList.map((v) => (
                <div key={v.member.id}>
                  <PersonRow member={v.member} detail={t('{amount} due', { amount: formatINR(v.dueNowP) })} tone={color.warning} onMessage={messaged} />
                  <HeldMoneyMark memberId={v.member.id} style={{ marginLeft: 32 + space.md }} />
                </div>
              ))}
            </div>
          )}
          <Link to="/money/dues">
            <span style={moreLink}>{t('See all')}</span>
          </Link>
        </Card>
      </Fold>
    ) : null,
    aiOn && wallet ? (
      <Fold key="ai" {...row('ai')} icon="sparkle" name={t('AI Assistant')} closed={t('Ask, or see the ideas for today')}>
        <TodayAiCard />
      </Fold>
    ) : null,
  ].filter((x) => x !== null);

  const yours = [
    hasRecords ? (
      <Fold key="numbers" {...row('numbers')} icon="today" name={t('Today in numbers')} closed={numbersClosed} keepTitles>
        {/* The owner's tiles of 15 Oct 2026 in their order; what each one counts: logic/homeTiles.ts. */}
        <Grid min={narrow || compact ? 130 : 200}>
          {seeTotals && (
            <StatTile
              data-testid="today-tile-collection" label={t("Today's collection")}
              value={formatINR(collectedToday)}
              tone="good"
              onClick={() => navigate('/money/today')}
              sub={t('This month {amount}', { amount: formatINR(stats.collectedThisMonth) })}
            />
          )}
          <StatTile
            data-testid="today-tile-active" label={t('Active members')}
            value={tiles.active}
            tone="accent"
            onClick={() => navigate('/members/f/active')}
            sub={t('With a running plan')}
          />
          <StatTile
            data-testid="today-tile-ends-today" label={t('Ending today')}
            value={tiles['exp-today']}
            tone={tiles['exp-today'] > 0 ? 'critical' : undefined}
            onClick={() => navigate('/members/f/exp-today')}
            sub={t('Last day of their plan')}
          />
          <StatTile
            data-testid="today-tile-ends-1-3" label={t('Ending in 1-3 days')}
            value={tiles['exp-1-3']}
            tone={tiles['exp-1-3'] > 0 ? 'warn' : undefined}
            onClick={() => navigate('/members/f/exp-1-3')}
            sub={t('Renew them now')}
          />
          <StatTile
            data-testid="today-tile-ends-4-7" label={t('Ending in 4-7 days')}
            value={tiles['exp-4-7']}
            tone={tiles['exp-4-7'] > 0 ? 'warn' : undefined}
            onClick={() => navigate('/members/f/exp-4-7')}
            sub={t('Remind them this week')}
          />
          <StatTile
            data-testid="today-tile-ends-8-15" label={t('Ending in 8-15 days')}
            value={tiles['exp-8-15']}
            onClick={() => navigate('/members/f/exp-8-15')}
            sub={t('Coming up')}
          />
          <StatTile
            data-testid="today-tile-expired" label={t('Expired')}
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
            data-testid="today-tile-birthdays" label={t('Birthdays today')}
            value={tiles.birthday}
            onClick={() => navigate('/members/f/birthday')}
            sub={t('Send a wish')}
          />
          <StatTile
            data-testid="today-tile-came-in" label={t('Came in today')}
            value={stats.visitsToday}
            onClick={() => navigate('/attendance')}
            sub={t('Open the register')}
          />
          <StatTile
            data-testid="today-tile-enquiries" label={t('Enquiries to call')}
            value={enquiriesDue}
            tone={enquiriesDue > 0 ? 'warn' : undefined}
            onClick={() => navigate('/enquiries')}
            sub={t('Follow-ups due')}
          />
        </Grid>
        <div style={{ height: space.lg }} />
        <ShopTodayCard flush />
      </Fold>
    ) : null,
    hasRecords ? (
      <Fold key="trends" {...row('trends')} icon="growth" name={t('Your numbers')} closed={monday ? t('Last week is ready to share') : t('How your gym is doing')} keepTitles>
        {/* Launch audit 3 Nov 2026: Mondays, last week's numbers for the owner's own WhatsApp. */}
        {monday ? (
          <div style={{ marginBottom: space.xl }}>
            <WeekSummaryCard />
          </div>
        ) : null}
        {/* R-168: five numbers with a trend line each (money owed is the owner's); a tap opens the list. */}
        {/* T66: Pro (closed only once PLAN_GATE_ON is on and the gym is on Starter). */}
        {numbersOn ? <NumbersSection narrow={narrow} /> : <ProNote feature="yourNumbers" />}
      </Fold>
    ) : null,
    // A gym with no records yet sees its code at once: it is how the first members get into the app.
    <Fold key="code" {...(hasRecords ? row('code') : { id: 'code', open: !folds.isOpen('code-closed'), onToggle: () => folds.toggle('code-closed') })} icon="invite" name={t('Gym code & QR poster')} closed={cloud ? cloud.joinCode : t('Not turned on yet')} keepTitles>
      <JoinCodeCard compact flush />
      {/* No zeros for a new gym: the shop shows here only when somebody ordered. */}
      {hasRecords || orders.length === 0 ? null : (
        <div style={{ marginTop: space.lg }}>
          <ShopTodayCard flush />
        </div>
      )}
    </Fold>,
    install.shown ? (
      <Fold key="install" {...row('install')} icon="setup" name={install.name} closed={t('It opens from your home screen, in one tap.')}>
        <div data-testid="install-row">
          <InstallCard variant="row" onClose={install.close} />
        </div>
      </Fold>
    ) : null,
  ].filter((x) => x !== null);

  return (
    <>
      {later.length > 0 ? (
        <Card pad={space.lg} style={foldCard}>
          <h2 style={foldTitle}>{t('When you have time')}</h2>
          {later}
        </Card>
      ) : null}
      <Card pad={space.lg} style={foldCard}>
        <h2 style={foldTitle}>{t('Your gym')}</h2>
        {yours}
      </Card>
    </>
  );
}

const foldCard: CSSProperties = { marginBottom: space.lg, paddingBottom: space.xs };
const foldTitle: CSSProperties = { margin: `0 0 ${space.xs}px`, fontFamily: font.display, fontSize: 18, color: color.ink };
const quietLine: CSSProperties = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary };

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

const moreLink: CSSProperties = {
  fontFamily: "'Manrope', system-ui, sans-serif",
  fontSize: 13,
  color: color.accentBright,
  // An 18px text link is not a tap target.
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: TOUCH,
  // R-593: "Sab dekho" broke onto two lines on a 320 px phone; a two-word link stays whole (the title wraps instead).
  whiteSpace: 'nowrap',
};
