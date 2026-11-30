/**
 * The roster. Search, filter by status, and open anyone.
 *
 * Sorted by who needs attention (expired, then expiring soonest) rather than
 * alphabetically, because the list's job is to answer "who do I deal with today",
 * not "find me the S's". Alphabetical is one click away via search.
 */

import type { MessageKind } from '../../logic/whatsapp';
import { WhatsAppQueue } from '../WhatsAppSheet';
import { inTile, isTileFilter, tileLabel, type TileFilter } from '../../logic/homeTiles';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useCrm } from '../../store';
import { formatDay, relativeDay } from '../../logic/dates';
import { compareByAttention, STATE_LABEL, stateTone } from '../../logic/membership';
import { formatINR } from '../../logic/money';
import { emptyMembersCase, formatPhone, initials, matchesQuery } from '../../logic/members';
import { isPtMembership, ptEndingMemberIds } from '../../logic/pt';
import { activeBatches, ALL_BATCHES, countWithoutBatch, inBatch, listBatches, memberBatch, NO_BATCH } from '../../logic/batches';
import type { MemberState, MemberView } from '../../types';
import { AppMembersSection } from '../../shop/AppMembers';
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
import { Link, navigate, useReopenCount } from '../router';
import { useLandOnFound } from '../landOn';
import { foundExactly } from '../../logic/alertInbox';
import { t } from '../../lang/lang';
import { passCompanyOf } from '../../logic/passMembers';

/**
 * A home tile's list is kept apart from the status chips (`tile:<id>`): the "Active members" tile
 * counts active AND ending-soon members, while the "Active" chip is only the first of those.
 */
type Filter = 'all' | MemberState | 'dues' | 'archived' | 'pt-ending' | `tile:${TileFilter}`;

/**
 * Two lists under one tab: the gym's own roster (everyone who pays), and the
 * members who joined in the MettleUp app with the gym's code (`/members/app`).
 */
/**
 * UAT A-30 (30 Oct 2026): "Joined in the app" opened an EMPTY add form, so the desk retyped a name and
 * phone the app already had (and a typo made the very mismatch it was fixing). The list hands them over here.
 */
let pendingAdd: { fullName?: string; phone?: string } | null = null;
export function prefillNextAdd(p: { fullName?: string; phone?: string }): void {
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
  // PT ending (15 Oct 2026, logic/pt.ts): their PT pack has 2 sessions left or fewer. The chip is
  // drawn only once the gym has sold a PT plan — a filter that can never hold anyone is a blank hole.
  const ptEnding = useMemo(() => ptEndingMemberIds(snapshot.memberships, today), [snapshot.memberships, today]);
  const sellsPt = useMemo(() => snapshot.memberships.some(isPtMembership), [snapshot.memberships]);
  const [filter, setFilter] = useState<Filter>(initialFilter && !find ? `tile:${initialFilter}` : 'all');
  const tileId = filter.startsWith('tile:') ? filter.slice(5) : undefined;
  const tile: TileFilter | null = isTileFilter(tileId) ? tileId : null;
  const [queue, setQueue] = useState(false);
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
      if (v.outstandingP > 0) c.dues += 1;
      if (v.member.archived) c.archived += 1;
    }
    return c;
  }, [memberViews, allMemberViews, batch, ptEnding]);

  const statusRows = useMemo(() => {
    // Archived members are reachable through their own filter and through the
    // dues filter — otherwise an archived debtor is invisible everywhere.
    const source = filter === 'archived' || filter === 'dues' ? allMemberViews : memberViews;
    const filtered = source.filter((v) => {
      if (!matchesQuery(v.member, query)) return false;
      if (filter === 'all') return true;
      if (filter === 'dues') return v.outstandingP > 0;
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
            { value: 'all', label: t('All'), count: counts.all },
            { value: 'expired', label: t('Expired'), count: counts.expired ?? 0 },
            { value: 'expiring', label: t('Expiring'), count: counts.expiring ?? 0 },
            { value: 'active', label: t('Active'), count: counts.active ?? 0 },
            { value: 'dues', label: t('Has dues'), count: counts.dues },
            { value: 'never', label: t('No membership'), count: counts.never ?? 0 },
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

      {/* Step 4: the whole list on WhatsApp, one person at a time, with the message typed. */}
      {queueKind && rows.length > 0 && (
        <div style={{ marginBottom: space.lg }}>
          <Button needsInternet onClick={() => setQueue(true)}>
            {t('WhatsApp all {n}, one by one', { n: rows.length })}
          </Button>
        </div>
      )}
      {queue && queueKind && <WhatsAppQueue views={rows} kind={queueKind} onClose={() => setQueue(false)} />}

      {rows.length === 0 ? (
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
          {rows.map((v) => (
            <MemberCard key={v.member.id} view={v} today={today} found={v.member.id === foundId} />
          ))}
        </div>
      ) : (
        <Card pad={0}>
          <ScrollX>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: font.body }}>
              <thead>
                <tr>
                  {(['Member', 'Status', 'Plan', 'Expires', 'Last visit', 'Dues'] as const).map((h) => (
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
                {rows.map((v) => (
                  <MemberRow key={v.member.id} view={v} today={today} found={v.member.id === foundId} />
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

function MemberRow({ view, today, found }: { view: MemberView; today: string; found?: boolean }) {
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
            <div style={{ color: color.inkMuted, fontSize: 12 }}>{relativeDay(expiresOn, today)}</div>
          </>
        ) : (
          <span style={{ color: color.inkMuted }}>—</span>
        )}
      </td>
      <td style={{ ...cell, fontSize: 13, color: color.inkSecondary }}>
        {view.lastVisitOn ? relativeDay(view.lastVisitOn, today) : t('never')}
      </td>
      <td style={{ ...cell, textAlign: 'right' }}>
        {view.outstandingP > 0 ? (
          <span style={{ color: color.warning, fontFamily: font.mono, fontWeight: 700, fontSize: 14 }}>
            {formatINR(view.outstandingP)}
          </span>
        ) : (
          <span style={{ color: color.inkFaint }}>—</span>
        )}
      </td>
    </tr>
  );
}

/** R-687 G5: `found` = the person a bell card opened this list at (landOn.ts brings them on screen). */
function MemberCard({ view, today, found }: { view: MemberView; today: string; found?: boolean }) {
  return (
    <div data-found-row={found ? '' : undefined}>
      <MemberCardBody view={view} today={today} />
    </div>
  );
}

function MemberCardBody({ view, today }: { view: MemberView; today: string }) {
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
                ? `${current.planName} · ${view.state === 'expired' ? 'ended' : 'ends'} ${relativeDay(
                    view.coversUntil ?? current.endsOn,
                    today,
                  )}`
                : t('No membership')}
              {view.outstandingP > 0 && (
                <span style={{ color: color.warning, fontWeight: 700 }}>
                  {' '}
                  · {t('{amount} due', { amount: formatINR(view.outstandingP) })}
                </span>
              )}
            </div>
          </div>
        </Row>
      </Card>
    </Link>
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
