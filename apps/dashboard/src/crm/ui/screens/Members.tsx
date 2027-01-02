/**
 * The roster. Search, filter by status, and open anyone.
 *
 * Sorted by who needs attention (expired, then expiring soonest) rather than
 * alphabetically, because the list's job is to answer "who do I deal with today",
 * not "find me the S's". Alphabetical is one click away via search.
 */

import type { MessageKind } from '../../logic/whatsapp';
import { AppNoticeSheet } from '../AppNoticeSheet';
import { Icon } from '../icons';
import { MessagedMark } from '../MessagedMark';
import { WhatsAppQueue } from '../WhatsAppSheet';
import { inTile, isTileFilter, tileLabel, type TileFilter } from '../../logic/homeTiles';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useCrm } from '../../store';
import { formatDay, relativeDay } from '../../logic/dates';
import { compareByAttention, STATE_LABEL, stateTone } from '../../logic/membership';
import { formatINR } from '../../logic/money';
import { emptyMembersCase, formatPhone, initials, matchesQuery, numberHit } from '../../logic/members';
import { isPtMembership, ptEndingMemberIds } from '../../logic/pt';
import { activeBatches, ALL_BATCHES, countWithoutBatch, inBatch, listBatches, memberBatch, NO_BATCH } from '../../logic/batches';
import type { MemberState, MemberView } from '../../types';
import { AppMembersSection, useAppMembers } from '../../shop/AppMembers';
import { AppRowQuestionBlock, JoinedNotice } from '../AppMemberNote';
import { appLine, splitAppMembers, timeAgo, type AppMember, type AppRowQuestion } from '../../shop/logic';
import { useMessageMarks } from '../../shop/messageMarks';
import { useShop } from '../../shop/ShopProvider';
import { MemberFormSheet } from '../forms/MemberFormSheet';
import {
  Avatar,
  Button,
  Card,
  ChipToggle,
  EmptyState,
  PageHeader,
  Pill,
  Row,
  ScrollX,
  SearchField,
  color,
  font,
  radius,
  space,
  useIsCompact,
} from '../kit';
import { HeldMoneyMark } from '../offline';
import { Link, navigate, useReopenCount } from '../router';
import { useLandOnFound } from '../landOn';
import { foundExactly } from '../../logic/alertInbox';
import { t } from '../../lang/lang';
import { RemovedNotice, RemoveTestMemberButton, useShowsRemove } from '../RemoveTestMember';
import { passCompanyOf } from '../../logic/passMembers';

/**
 * A home tile's list is kept apart from the status chips (`tile:<id>`): the "Active members" tile
 * counts active AND ending-soon members, while the "Active" chip is only the first of those.
 */
type Filter = 'all' | MemberState | 'dues' | 'archived' | 'pt-ending' | 'app-only' | `tile:${TileFilter}`;

/**
 * Two lists under one tab: the gym's own roster (everyone who pays), and the
 * members who joined in the MettleUp app with the gym's code (`/members/app`).
 */
/**
 * UAT A-30 (30 Oct 2026): "Joined in the app" opened an EMPTY add form, so the desk retyped a name and
 * phone the app already had (and a typo made the very mismatch it was fixing). The list hands them over here.
 */
/** R-916: `fromAppMember` = the app entry (no confirmed number) the desk is adding; the new list person keeps it. */
export type PendingAdd = { fullName?: string; phone?: string; fromAppMember?: string };
let pendingAdd: PendingAdd | null = null;
export function prefillNextAdd(p: PendingAdd): void {
  pendingAdd = p;
}

export function MembersScreen({
  section,
  filter: initialFilter,
  startAdding,
  find,
}: {
  section?: 'app';
  filter?: TileFilter;
  startAdding?: boolean;
  /** R-687 G5: a bell card's person, from /members/find/<name> or /members/app/find/<name>. */
  find?: string;
} = {}) {
  const { memberViews } = useCrm();
  const [adding, setAdding] = useState(Boolean(startAdding));
  const [addInitial] = useState(() => {
    const p = startAdding ? pendingAdd : null;
    pendingAdd = null;
    return p ?? undefined;
  });
  const app = section === 'app';
  return (
    <>
      <PageHeader
        title={t('Members')}
        subtitle={
          app
            ? t('Who has the MettleUp app on their phone')
            : memberViews.length === 1
              ? t('1 member')
              : t('{n} members', { n: memberViews.length })
        }
        actions={
          app ? undefined : (
            <>
              <Button wrap onClick={() => setAdding(true)}>{t('+ Add member')}</Button>
              {/* Day one: a register or sheet comes in all at once (RESEARCH.md §9 rec 9). */}
              <Button variant="ghost" wrap needsInternet onClick={() => navigate('/members/import')}>
                {t('Import from Excel')}
              </Button>
            </>
          )
        }
      />
      <RemovedNotice />
      <JoinedNotice />
      <div style={{ marginBottom: space.lg }}>
        <ChipToggle
          variant="tabs"
          label={t('Which members')}
          value={app ? 'app' : 'roster'}
          onChange={(v) => navigate(v === 'app' ? '/members/app' : '/members')}
          options={[
            { value: 'roster', label: t('All members') },
            { value: 'app', label: t('Joined in the app') },
          ]}
        />
      </div>
      {app ? (
        <AppMembersSection find={find} />
      ) : (
        <RosterSection adding={adding} setAdding={setAdding} addInitial={addInitial} initialFilter={initialFilter} find={find} />
      )}
    </>
  );
}

function RosterSection({
  adding,
  setAdding,
  addInitial,
  initialFilter,
  find,
}: {
  adding: boolean;
  setAdding: (v: boolean) => void;
  addInitial?: { fullName?: string; phone?: string };
  /** Opened from a home tile: the same rule as the tile's number. */
  initialFilter?: TileFilter;
  /** R-687 G5: opened from a bell card: All, every batch, this name in the search box. */
  find?: string;
}) {
  const { memberViews, allMemberViews, today, snapshot } = useCrm();
  const [query, setQuery] = useState(find ?? '');
  // R-779 (owner, 1 Dec 2026): people who joined the gym in the MettleUp app but are not on this list show at the
  // top with an "Only in the app" tag, and every list person gets an "App" line. Cloud off = nothing extra.
  const { now } = useShop();
  const { members: appMembers } = useAppMembers();
  const app = useMemo(() => splitAppMembers(appMembers, snapshot.members), [appMembers, snapshot.members]);
  const appOn = appMembers !== null;
  // PT ending (15 Oct 2026, logic/pt.ts): their PT pack has 2 sessions left or fewer. The chip is
  // drawn only once the gym has sold a PT plan — a filter that can never hold anyone is a blank hole.
  const ptEnding = useMemo(() => ptEndingMemberIds(snapshot.memberships, today), [snapshot.memberships, today]);
  const sellsPt = useMemo(() => snapshot.memberships.some(isPtMembership), [snapshot.memberships]);
  const [filter, setFilter] = useState<Filter>(initialFilter && !find ? `tile:${initialFilter}` : 'all');
  const tileId = filter.startsWith('tile:') ? filter.slice(5) : undefined;
  const tile: TileFilter | null = isTileFilter(tileId) ? tileId : null;
  const which = tile ?? filter;
  const queueKind: MessageKind | null =
    which === 'dues'
      ? 'fees'
      : which === 'expired'
        ? 'ended'
        : which === 'birthday'
          ? 'birthday'
          : which === 'expiring' || which.startsWith('exp-')
            ? 'ending'
            : null;
  const compact = useIsCompact();
  // Batch filter (15 Oct 2026): combines with the status chips — "Expired" + "Morning 6-8". Each
  // side's counts are worked out with the other side applied, so every number is what a tap shows.
  const [batch, setBatch] = useState<string>(ALL_BATCHES);
  // From members who are not archived: a batch only archived members carry is not offered as "(0)".
  const batches = useMemo(() => activeBatches(allMemberViews.map((v) => v.member)), [allMemberViews]);

  // R-687 G5 (feel review 30 Nov 2026): Meena's card opened the plain list on "All" with her nowhere in sight. A card
  // for another person, or the same card tapped again (reopenPage), puts that name back in the search box.
  const reopens = useReopenCount();
  const firstOpen = useRef(true);
  useEffect(() => {
    if (firstOpen.current) {
      firstOpen.current = false;
      return;
    }
    if (!find) return;
    setQuery(find);
    setFilter('all');
    setBatch(ALL_BATCHES);
  }, [find, reopens]);

  const counts = useMemo(() => {
    const inB = (v: MemberView) => inBatch(v.member, batch);
    const c: Record<string, number> = { all: memberViews.filter(inB).length, dues: 0, archived: 0, 'pt-ending': 0 };
    for (const v of memberViews) {
      if (!inB(v)) continue;
      c[v.state] = (c[v.state] ?? 0) + 1;
      if (ptEnding.has(v.member.id)) c['pt-ending'] += 1;
    }
    // Dues count over EVERY member: archiving someone does not cancel their debt,
    // and a dues figure that quietly drops when you archive is a way to lose money.
    for (const v of allMemberViews) {
      if (!inB(v)) continue;
      if (v.dueNowP > 0) c.dues += 1;
      if (v.member.archived) c.archived += 1;
    }
    return c;
  }, [memberViews, allMemberViews, batch, ptEnding]);

  const statusRows = useMemo(() => {
    // Archived members are reachable through their own filter and through the
    // dues filter — otherwise an archived debtor is invisible everywhere.
    const source = filter === 'archived' || filter === 'dues' ? allMemberViews : memberViews;
    const filtered = source.filter((v) => {
      if (filter === 'app-only') return false;
      if (!matchesQuery(v.member, query)) return false;
      if (filter === 'all') return true;
      if (filter === 'dues') return v.dueNowP > 0;
      if (filter === 'archived') return v.member.archived;
      if (filter === 'pt-ending') return ptEnding.has(v.member.id);
      if (tile) return inTile(v, tile, today);
      return v.state === filter;
    });
    return filtered;
  }, [memberViews, allMemberViews, query, filter, tile, today, ptEnding]);

  const rows = useMemo(
    () => statusRows.filter((v) => inBatch(v.member, batch)).sort(compareByAttention),
    [statusRows, batch],
  );

  // R-779: app-only people have no batch and no plan, so they show only under "All" (or their own chip) with no batch
  // picked. The search box finds them by name or mobile number too.
  const appOnlyRows = useMemo(() => {
    if ((filter !== 'all' && filter !== 'app-only') || batch !== ALL_BATCHES) return [];
    return app.appOnly.filter((m) => matchesAppQuery(m, query));
  }, [app.appOnly, filter, batch, query]);

  const batchOptions = useMemo(() => {
    const members = statusRows.map((v) => v.member);
    const inRows = listBatches(members);
    const here = new Map(inRows.map((b) => [b.key, b.countN]));
    const none = countWithoutBatch(members);
    // The batch picked a moment ago stays in the list even if its last member was just archived.
    const picked =
      batch !== ALL_BATCHES && batch !== NO_BATCH && !batches.some((b) => b.key === batch)
        ? [{ value: batch, label: `${inRows.find((b) => b.key === batch)?.name ?? batch} (${here.get(batch) ?? 0})` }]
        : [];
    return [
      { value: ALL_BATCHES, label: t('All batches ({n})', { n: members.length }) },
      ...batches.map((b) => ({ value: b.key, label: `${b.name} (${here.get(b.key) ?? 0})` })),
      ...picked,
      { value: NO_BATCH, label: t('No batch ({n})', { n: none }) },
    ];
  }, [statusRows, batches, batch]);
  // R-540: a chip or a home tile's list counts too, so an empty "Expiring" never says "No members yet".
  // R-687 G5: while the box still holds the card's name, the page opens at that person.
  // Code review 4 (30 Nov 2026): only the member who IS the person (first name or whole name) is ringed, never the
  // first partial match or the first row ("Kiran" must not ring Ravi Kiran).
  const wanted = find?.trim().toLowerCase() ?? '';
  const foundId =
    wanted !== '' && query.trim().toLowerCase() === wanted
      ? (foundExactly(rows, (v) => v.member.fullName, wanted)?.member.id ?? null)
      : null;
  useLandOnFound(foundId ? `${wanted}|${reopens}|${foundId}` : null);
  const emptyCase = emptyMembersCase({ query, batchPicked: batch !== ALL_BATCHES, filterPicked: filter !== 'all' });
  const narrowed = emptyCase !== 'no-members';
  const showAll = () => {
    setQuery('');
    setBatch(ALL_BATCHES);
    setFilter('all');
  };

  return (
    <>
      <Row gap={space.md}>
        <SearchField value={query} onChange={setQuery} placeholder={t('Search name or mobile number')} />
        {/* Only once the gym uses batches: a filter with nothing in it is a blank hole. */}
        {(batches.length > 0 || batch !== ALL_BATCHES) && (
          <select
            aria-label={t('Filter by batch')}
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            style={batchSelect}
          >
            {batchOptions.map((o) => (
              <option key={o.value} value={o.value} style={{ background: color.surface }}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </Row>

      <div style={{ margin: `${space.md}px 0 ${space.lg}px` }}>
        <ChipToggle
          label={t('Filter members')}
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
          options={[
            // R-779 G5: "All" lists app-only people too (with no batch picked), so its number counts them; "All 2" over
            // four rows read as a wrong count to both picture reviewers.
            { value: 'all', label: t('All'), count: counts.all + (batch === ALL_BATCHES ? app.appOnly.length : 0) },
            { value: 'expired', label: t('Expired'), count: counts.expired ?? 0 },
            { value: 'expiring', label: t('Expiring'), count: counts.expiring ?? 0 },
            { value: 'active', label: t('Active'), count: counts.active ?? 0 },
            { value: 'dues', label: t('Has dues'), count: counts.dues },
            { value: 'never', label: t('No membership'), count: counts.never ?? 0 },
            ...(app.appOnly.length > 0 || filter === 'app-only'
              ? [{ value: 'app-only', label: t('Only in the app'), count: app.appOnly.length }]
              : []),
            // F123: FITPASS, cultpass and other pass members, once the gym has one.
            ...((counts.pass ?? 0) > 0 || filter === 'pass'
              ? [{ value: 'pass', label: t('Pass members'), count: counts.pass ?? 0 }]
              : []),
            ...(sellsPt || filter === 'pt-ending'
              ? [{ value: 'pt-ending', label: t('PT ending'), count: counts['pt-ending'] ?? 0 }]
              : []),
            { value: 'archived', label: t('Archived'), count: counts.archived },
            // A home tile's list: its own chip, first in mind, until another chip is picked.
            ...(tile ? [{ value: filter, label: t(tileLabel(tile)), count: rows.length }] : []),
          ]}
        />
      </div>

      {queueKind && <MessageAll rows={rows} kind={queueKind} />}

      {rows.length === 0 && appOnlyRows.length === 0 ? (
        <Card>
          <EmptyState
            title={narrowed ? t('Nobody matches that') : t('No members yet')}
            body={
              emptyCase === 'batch'
                ? t('Nobody in this batch fits this filter. Pick “All batches” to see everyone.')
                : emptyCase === 'search'
                ? t('Try part of a name, or the last four digits of their mobile number.')
                : emptyCase === 'filter'
                ? t('Nobody on the list fits this filter right now.')
                : t('Add your first member. Then you can sell them a membership.')
            }
            action={
              narrowed ? (
                <Button variant="ghost" wrap onClick={showAll}>{t('Show all members')}</Button>
              ) : (
                <Row gap={space.sm}>
                  <Button wrap onClick={() => setAdding(true)}>{t('+ Add member')}</Button>
                  {memberViews.length === 0 && (
                    <Button variant="ghost" wrap needsInternet onClick={() => navigate('/members/import')}>
                      {t('Import from Excel')}
                    </Button>
                  )}
                </Row>
              )
            }
          />
        </Card>
      ) : compact ? (
        <div style={{ display: 'grid', gap: space.sm }}>
          {appOnlyRows.map((m) => (
            <AppOnlyCard key={`app-${m.memberId}`} m={m} now={now} ask={app.ask.get(m.memberId)} />
          ))}
          {rows.map((v) => (
            <MemberCard
              key={v.member.id}
              view={v}
              today={today}
              marks={queueKind !== null}
              found={v.member.id === foundId}
              appText={appOn ? appLine(app.byRosterId.get(v.member.id), now, app.unconfirmed.has(v.member.id)) : null}
            />
          ))}
        </div>
      ) : (
        <Card pad={0}>
          <ScrollX>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: font.body }}>
              <thead>
                <tr>
                  {(appOn
                    ? (['Member', 'Status', 'Plan', 'Expires', 'Last visit', 'App', 'Dues'] as const)
                    : (['Member', 'Status', 'Plan', 'Expires', 'Last visit', 'Dues'] as const)
                  ).map((h) => (
                    <th
                      key={h}
                      scope="col"
                      style={{
                        textAlign: h === 'Dues' ? 'right' : 'left',
                        padding: `${space.md}px ${space.lg}px`,
                        fontSize: 11,
                        letterSpacing: 0.6,
                        textTransform: 'uppercase',
                        color: color.inkMuted,
                        borderBottom: `1px solid ${color.border}`,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {appOnlyRows.map((m) => (
                  <AppOnlyRow key={`app-${m.memberId}`} m={m} now={now} appOn={appOn} ask={app.ask.get(m.memberId)} />
                ))}
                {rows.map((v) => (
                  <MemberRow
                    key={v.member.id}
                    view={v}
                    today={today}
                    marks={queueKind !== null}
                    found={v.member.id === foundId}
                    appText={appOn ? appLine(app.byRosterId.get(v.member.id), now, app.unconfirmed.has(v.member.id)) : null}
                  />
                ))}
              </tbody>
            </table>
          </ScrollX>
        </Card>
      )}

      {adding && (
        <MemberFormSheet
          initial={addInitial}
          onClose={() => setAdding(false)}
          onSaved={(m) => navigate(`/members/${m.id}`)}
        />
      )}
    </>
  );
}

/**
 * Step 4, and F687: a ready message to the whole list, in the MettleUp app first. A gym with no member app, or a server that
 * does not know messages in the app yet, gets the WhatsApp list of before. This also reads the line of each member.
 */
function MessageAll({ rows, kind }: { rows: MemberView[]; kind: MessageKind }) {
  const { cloud } = useShop();
  const { appOff } = useMessageMarks();
  const [open, setOpen] = useState<'app' | 'whatsapp' | null>(null);
  const way = cloud === null || appOff ? 'whatsapp' : 'app';
  const Page = open === 'app' ? AppNoticeSheet : WhatsAppQueue;
  return (
    <>
      {rows.length > 0 && (
        <div style={{ marginBottom: space.lg }}>
          <Button needsInternet data-testid="message-list-all" onClick={() => setOpen(way)}>
            {way === 'app' ? <><Icon name="messages" size={18} />{t('Message all {n}', { n: rows.length })}</> : t('WhatsApp all {n}, one by one', { n: rows.length })}
          </Button>
        </div>
      )}
      {open && <Page views={rows} kind={kind} onClose={() => setOpen(null)} />}
    </>
  );
}

function MemberRow({
  view,
  today,
  marks,
  found,
  appText,
}: {
  view: MemberView;
  today: string;
  /** F687: a list with a ready message: who told this member, or opened WhatsApp for them. */
  marks: boolean;
  found?: boolean;
  /** R-779: the "App" column; null = the shop cloud is off, so there is no column. */
  appText: string | null;
}) {
  const { member, current } = view;
  // Coverage, not the live term — a member who renewed early expires later than
  // the row they are currently sitting inside.
  // F123: a pass member has no plan to expire, even when an old one still runs (UAT picture, 5 Nov 2026).
  const expiresOn = view.state === 'pass' ? null : (view.coversUntil ?? current?.endsOn ?? null);
  return (
    <tr
      data-found-row={found ? '' : undefined}
      onClick={() => navigate(`/members/${member.id}`)}
      // Mouse convenience only — the member's name in the first cell is the real,
      // keyboard-reachable link, so this row is never the sole way in.
      style={{ cursor: 'pointer', borderBottom: `1px solid ${color.border}` }}
    >
      <td style={cell}>
        <Row gap={space.md} wrap={false}>
          <Avatar text={initials(member.fullName)} />
          <div style={{ minWidth: 0 }}>
            <Link to={`/members/${member.id}`}>
              <div style={{ fontSize: 14, fontWeight: 600, color: color.ink }}>{member.fullName}</div>
            </Link>
            {/* Fresh eyes (14 Nov 2026): with the AI side panel open the number broke over 3 lines; it stays whole. */}
            <div style={{ fontSize: 12, color: color.inkMuted, fontFamily: font.mono, whiteSpace: 'nowrap' }}>
              {formatPhone(member.phone)}
            </div>
            {memberBatch(member) && <BatchLine name={memberBatch(member) as string} />}
            <HeldMoneyMark memberId={member.id} style={{ maxWidth: 260 }} />
            {marks && <MessagedMark memberId={member.id} style={{ maxWidth: 260 }} />}
          </div>
        </Row>
      </td>
      <td style={cell}>
        <Pill tone={stateTone(view.state)}>{t(STATE_LABEL[view.state])}</Pill>
      </td>
      <td style={{ ...cell, color: color.inkSecondary, fontSize: 13 }}>
        {view.state === 'pass' ? passCompanyOf(member) : (current?.planName ?? '—')}
      </td>
      <td style={{ ...cell, fontSize: 13 }}>
        {expiresOn ? (
          <>
            <div style={{ color: color.ink }}>{formatDay(expiresOn)}</div>
            <div style={{ color: color.inkMuted, fontSize: 12 }}>
              {view.renewsOn ? t('Renewed, starts {day}', { day: formatDay(view.renewsOn) }) : relativeDay(expiresOn, today)}
            </div>
          </>
        ) : (
          <span style={{ color: color.inkMuted }}>—</span>
        )}
      </td>
      <td style={{ ...cell, fontSize: 13, color: color.inkSecondary }}>
        {view.lastVisitOn ? relativeDay(view.lastVisitOn, today) : t('never')}
      </td>
      {appText !== null && (
        <td style={{ ...cell, fontSize: 13, color: appText === 'Not in the app' ? color.inkMuted : color.inkSecondary }}>
          {appText}
        </td>
      )}
      <td style={{ ...cell, textAlign: 'right' }}>
        {view.dueNowP > 0 ? (
          <span style={{ color: color.warning, fontFamily: font.mono, fontWeight: 700, fontSize: 14 }}>
            {formatINR(view.dueNowP)}
          </span>
        ) : (
          <span style={{ color: color.inkFaint }}>—</span>
        )}
      </td>
    </tr>
  );
}

/** R-687 G5: `found` = the person a bell card opened this list at (landOn.ts brings them on screen). */
function MemberCard({
  view,
  today,
  marks,
  found,
  appText,
}: {
  view: MemberView;
  today: string;
  marks: boolean;
  found?: boolean;
  appText: string | null;
}) {
  return (
    <div data-found-row={found ? '' : undefined}>
      <MemberCardBody view={view} today={today} marks={marks} appText={appText} />
    </div>
  );
}

function MemberCardBody({ view, today, marks, appText }: { view: MemberView; today: string; marks: boolean; appText: string | null }) {
  const { member, current } = view;
  return (
    <Link to={`/members/${member.id}`}>
      <Card pad={space.lg}>
        <Row gap={space.md} wrap={false} align="flex-start">
          <Avatar text={initials(member.fullName)} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Row gap={space.sm}>
              <span style={{ fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.ink }}>
                {member.fullName}
              </span>
              <Pill tone={stateTone(view.state)}>{t(STATE_LABEL[view.state])}</Pill>
            </Row>
            <div style={{ fontFamily: font.mono, fontSize: 12, color: color.inkMuted, marginTop: 2, whiteSpace: 'nowrap' }}>
              {formatPhone(member.phone)}
            </div>
            {memberBatch(member) && <BatchLine name={memberBatch(member) as string} />}
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginTop: 6 }}>
              {view.state === 'pass'
                ? t('Comes with {company}', { company: passCompanyOf(member) ?? '' })
                : current
                ? view.renewsOn
                  ? `${current.planName} · ${t('Renewed, starts {day}', { day: formatDay(view.renewsOn) })}`
                  : `${current.planName} · ${view.state === 'expired' ? 'ended' : 'ends'} ${relativeDay(
                    view.coversUntil ?? current.endsOn,
                    today,
                  )}`
                : t('No membership')}
              {view.dueNowP > 0 && (
                <span style={{ color: color.warning, fontWeight: 700 }}>
                  {' '}
                  · {t('{amount} due', { amount: formatINR(view.dueNowP) })}
                </span>
              )}
            </div>
            <HeldMoneyMark memberId={member.id} style={{ marginTop: 2 }} />
            {marks && <MessagedMark memberId={member.id} />}
            {appText !== null && (
              <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 2 }}>{appText}</div>
            )}
          </div>
        </Row>
      </Card>
    </Link>
  );
}

/** R-779: the search box finds an app-only person by name or by 3+ digits of a confirmed mobile number. */
function matchesAppQuery(m: AppMember, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (numberHit(m.phone ?? '', q)) return true;
  return m.name.toLowerCase().includes(q);
}

/**
 * R-779: where a tap on an app-only person goes. A confirmed number opens the add form filled in with their name and
 * number. R-916 (owner approved 5 Dec 2026): no confirmed number opens the add form with their name and the app
 * entry, and the desk types the number the member gives them (before: a loop to "Joined in the app" and back).
 */
export function openAppOnly(m: AppMember): void {
  if (!m.phone) {
    prefillNextAdd({ fullName: m.name, fromAppMember: m.memberId });
    return navigate('/members/new');
  }
  const digits = m.phone.replace(/\D/g, '').slice(-10);
  prefillNextAdd({ fullName: m.name, phone: m.phone.startsWith('+') ? m.phone : `+91${digits}` });
  navigate('/members/new');
}

function appOnlyHint(_m: AppMember): string {
  return t('Not on your list yet. Tap to add them.');
}

function AppOnlyRow({ m, now, appOn, ask }: { m: AppMember; now: number; appOn: boolean; ask?: AppRowQuestion }) {
  const testGym = useShowsRemove();
  return (
    <tr onClick={() => openAppOnly(m)} style={{ cursor: 'pointer', borderBottom: `1px solid ${color.border}` }}>
      <td style={cell}>
        <Row gap={space.md} wrap={false}>
          <Avatar text={initials(m.name)} />
          <div style={{ minWidth: 0 }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openAppOnly(m);
              }}
              aria-label={`${m.name}: ${appOnlyHint(m)}`}
              style={{ all: 'unset', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: color.ink }}
            >
              {m.name}
            </button>
            <div style={{ fontSize: 12, color: color.inkMuted, fontFamily: font.mono, whiteSpace: 'nowrap' }}>
              {m.phone ? formatPhone(m.phone) : t('Number not confirmed')}
            </div>
          </div>
        </Row>
      </td>
      <td style={cell}>
        <Pill tone="accent">{t('Only in the app')}</Pill>
      </td>
      <td colSpan={3} style={{ ...cell, fontSize: 13, color: color.inkSecondary }}>
        {/* R-916: same name on the list, or the app confirmed another number: the row asks instead. */}
        {ask ? <AppRowQuestionBlock m={m} q={ask} /> : appOnlyHint(m)}
      </td>
      {appOn && (
        <td style={{ ...cell, fontSize: 13, color: color.inkSecondary }}>
          {m.joinedAt ? t('Joined {when}', { when: timeAgo(m.joinedAt, now) }) : null}
        </td>
      )}
      <td style={{ ...cell, textAlign: 'right' }}>
        {/* R-915: the owner's test gym only; everywhere else the dash as before. */}
        {testGym ? (
          <RemoveTestMemberButton name={m.name} target={{ appMemberId: m.memberId }} compactCaption />
        ) : (
          <span style={{ color: color.inkFaint }}>—</span>
        )}
      </td>
    </tr>
  );
}

function AppOnlyCard({ m, now, ask }: { m: AppMember; now: number; ask?: AppRowQuestion }) {
  // R-915: the remove button sits under the card, never inside it (the card is itself a button).
  return (
    <div style={{ display: 'grid', gap: space.xs }}>
    <button
      type="button"
      onClick={() => openAppOnly(m)}
      aria-label={`${m.name}: ${appOnlyHint(m)}`}
      style={{ all: 'unset', display: 'block', cursor: 'pointer', borderRadius: radius.lg }}
      className="tap-card"
    >
      <Card pad={space.lg}>
        <Row gap={space.md} wrap={false} align="flex-start">
          <Avatar text={initials(m.name)} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Row gap={space.sm}>
              <span style={{ fontFamily: font.body, fontSize: 15, fontWeight: 600, color: color.ink }}>{m.name}</span>
              <Pill tone="accent">{t('Only in the app')}</Pill>
            </Row>
            <div style={{ fontFamily: font.mono, fontSize: 12, color: color.inkMuted, marginTop: 2, whiteSpace: 'nowrap' }}>
              {m.phone ? formatPhone(m.phone) : t('Number not confirmed')}
            </div>
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginTop: 6 }}>
              {m.joinedAt ? t('Joined {when}', { when: timeAgo(m.joinedAt, now) }) : null}
            </div>
            {!ask && <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 2 }}>{appOnlyHint(m)}</div>}
          </div>
        </Row>
      </Card>
    </button>
    {/* R-916: the question sits under the card (the card is itself a button). */}
    {ask && (
      <Card pad={space.lg}>
        <AppRowQuestionBlock m={m} q={ask} />
      </Card>
    )}
    <RemoveTestMemberButton name={m.name} target={{ appMemberId: m.memberId }} compactCaption />
    </div>
  );
}

/** The member's batch under their mobile number, in a row or a card. */
function BatchLine({ name }: { name: string }) {
  return (
    <div
      style={{
        fontFamily: font.body,
        fontSize: 12,
        color: color.inkSecondary,
        marginTop: 2,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {t('Batch: {name}', { name })}
    </div>
  );
}

const batchSelect: React.CSSProperties = {
  minHeight: 44,
  maxWidth: '100%',
  padding: '0 12px',
  borderRadius: radius.md,
  border: `1px solid ${color.borderStrong}`,
  background: color.surfaceSunken,
  color: color.ink,
  fontFamily: font.body,
  fontSize: 15,
};

const cell: React.CSSProperties = { padding: `${space.md}px ${space.lg}px`, verticalAlign: 'middle' };
