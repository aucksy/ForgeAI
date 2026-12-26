/**
 * Money — the gym's cash book, and the list of who still owes.
 *
 * Two jobs a value gym does today on paper. "What came in this month, and by which
 * method" is the number the owner reconciles against the cash box every evening, so
 * the totals shown here ALWAYS describe exactly the rows listed underneath them: any
 * filter that narrows the list narrows the totals too. A report that disagrees with
 * the rows it sits on top of is a report nobody trusts twice.
 *
 * The dues side leads with AGE, not amount. ₹2,000 owed since last week and ₹2,000
 * owed since March are the same number and a completely different phone call.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useCan, useRole } from '../../auth/AuthProvider';
import { moneyTabFor, moneyTabs } from '../../auth/permissions';
import { useCrm } from '../../store';
import { formatDay, formatDayShort, isValidDateISO } from '../../logic/dates';
import {
  AGING_LABEL,
  agingTotals,
  buildLedger,
  collectionSummary,
  duesByMember,
  duesLedger,
  duesLines,
  filterLedger,
  lateMemberCount,
  ledgerTakers,
  periodHolding,
  presetRange,
  RANGE_PRESETS,
  RECEIPT_EXPORT_HEADERS,
  receiptExportRow,
  type AgingBucket,
  type DateRange,
  type LedgerRow,
  type PeriodPick,
  type RangePresetId,
} from '../../logic/collections';
import { csvDocument, csvFilename } from '../../logic/csv';
import { formatINR, paiseToRupees, sumPaise } from '../../logic/money';
import { countOf, unpaidMemberships } from '../../logic/plural';
import { formatPhone, phoneForExport } from '../../logic/members';
import { methodLabel, methodOptions, savedPaymentWords } from '../../logic/payments';
import type { MemberView, Payment, PaymentMethod } from '../../types';
import { CollectPaymentSheet } from '../forms/CollectPaymentSheet';
import { VoidPaymentSheet } from '../forms/VoidPaymentSheet';
import { memberBatch } from '../../logic/batches';
import { ptExportCells } from '../../logic/pt';
import { downloadCsv } from '../download';
import {
  Button,
  Card,
  ChipToggle,
  EmptyState,
  ErrorBanner,
  Grid,
  PageHeader,
  Pill,
  Row,
  ScrollX,
  SectionTitle,
  SelectField,
  StatTile,
  TextField,
  Toast,
  color,
  font,
  radius,
  space,
  useIsCompact,
} from '../kit';
import { Link, navigate, useReopenCount } from '../router';
import { t } from '../../lang/lang';
import { useLandOnFound } from '../landOn';
import { foundExactly } from '../../logic/alertInbox';
import { HeldMoneyLine, WaitingPill } from '../offline';
import { DayField } from '../DayField';
import type { DueRow } from '../../logic/collections';
import { dueState, payByWords } from '../../logic/feeDue';

/** R-687 G5: a "paid online" bell card's day and person, from /money/paid/<day>/<name>. */
type PaidFocus = { day: string; name?: string };

export function MoneyScreen({ section, paid }: { section?: string; paid?: PaidFocus }) {
  // Staff (front desk) gets only Dues — the PEOPLE to collect from — with no ₹ totals, charts or
  // exports; Collections is all totals (permissions.ts).
  const role = useRole();
  const tab = moneyTabFor(role, section);
  const tabs = moneyTabs(role);
  // R-692 (F267, owner 27 Nov 2026): the Dues tab always shows how many members are late to pay ("Dues 3",
  // also "Dues 0"): the same number as the Money badge on the menu and bottom bar.
  const { snapshot, today } = useCrm();
  const lateCount = useMemo(
    () => lateMemberCount(snapshot.members, snapshot.memberships, snapshot.payments, today),
    [snapshot, today],
  );

  // A toast with no timer is a banner. `Toast` is presentational — every other
  // screen pairs it with this dismissal, and without it "Receipt voided" sat
  // pinned over the content for the rest of the session. The counter is what lets
  // the SAME message fire twice: two exports in a row must both be acknowledged,
  // and setting identical state is a no-op.
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const toastSeq = useRef(0);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const flash = (text: string) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, text });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };

  return (
    <>
      <PageHeader
        title="Money"
        subtitle={
          tab === 'dues'
            ? tabs.length > 1
              ? 'All money still due to the gym'
              : 'Who still has fees to pay'
            : 'Every rupee that came in'
        }
      />

      {tabs.length > 1 && (
        <div style={{ marginBottom: space.lg }}>
          <ChipToggle
            variant="tabs"
            label="Money view"
            value={tab}
            onChange={(v) => navigate(v === 'dues' ? '/money/dues' : '/money')}
            options={[
              { value: 'collections', label: 'Collections' },
              { value: 'dues', label: 'Dues', count: lateCount },
            ]}
          />
        </div>
      )}

      {tab === 'collections' ? (
        // `/money/today` (the home screen's "Today's collection" tile) opens on today.
        <Collections onToast={flash} startOn={section === 'today' ? 'today' : 'thisMonth'} paid={paid} />
      ) : (
        <Dues onToast={flash} />
      )}

      {toast && <Toast key={toast.id} message={toast.text} />}
    </>
  );
}

// ---------------------------------------------------------------- collections

function Collections({
  onToast,
  startOn = 'thisMonth',
  paid,
}: {
  onToast: (msg: string) => void;
  startOn?: RangePresetId;
  paid?: PaidFocus;
}) {
  const { snapshot, today } = useCrm();
  const compact = useIsCompact();

  // R-687 G5 (feel review 30 Nov 2026): a "paid online" bell card opens the period that holds the day the money came,
  // with the person's name searched. On "This month" a payment from last month was not on the page at all.
  const paidDay = paid && isValidDateISO(paid.day) ? paid.day : null;
  const firstPick = (): PeriodPick => (paidDay ? periodHolding(paidDay, today) : { preset: startOn });
  const [presetId, setPresetId] = useState<RangePresetId | 'custom'>(() => firstPick().preset);
  const [custom, setCustom] = useState<DateRange>(() => rangeOf(firstPick(), today));
  const [method, setMethod] = useState<PaymentMethod | 'all'>('all');
  const [query, setQuery] = useState(paid?.name ?? '');
  const [includeVoided, setIncludeVoided] = useState(false);
  // C7-12: whose receipts (the desk's cash drawer is counted per person).
  const [takenBy, setTakenBy] = useState<string>('all');
  const [voiding, setVoiding] = useState<Payment | null>(null);
  const canVoid = useCan()('voidReceipt');

  // Another payment card, or the same one tapped again (reopenPage): its period, its name, every method and taker.
  const reopens = useReopenCount();
  const firstOpen = useRef(true);
  useEffect(() => {
    if (firstOpen.current) {
      firstOpen.current = false;
      return;
    }
    if (!paidDay) return;
    const pick = periodHolding(paidDay, today);
    setPresetId(pick.preset);
    setCustom(rangeOf(pick, today));
    setQuery(paid?.name ?? '');
    setMethod('all');
    setTakenBy('all');
    // Not on `today`: midnight must not undo a search the owner has changed since.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paidDay, paid?.name, reopens]);

  // A half-typed date in a `type="date"` field arrives as '' or as a partial
  // string. Falling back to the preset keeps the whole page from blanking out
  // mid-keystroke rather than throwing inside the date maths.
  const range = useMemo<DateRange>(() => {
    if (presetId !== 'custom') return presetRange(presetId, today);
    const from = isValidDateISO(custom.from) ? custom.from : today;
    const to = isValidDateISO(custom.to) ? custom.to : today;
    return { from, to };
  }, [presetId, custom, today]);

  const allRows = useMemo(
    () => buildLedger(snapshot.payments, snapshot.members, snapshot.memberships),
    [snapshot],
  );

  const takers = useMemo(() => ledgerTakers(allRows), [allRows]);

  const visible = useMemo(
    () => filterLedger(allRows, { range, method, query, includeVoided, takenBy }),
    [allRows, range, method, query, includeVoided, takenBy],
  );

  // R-687 G5: while the box still holds the card's name, the receipt from that day is the one the card opened at.
  // Code review 4 (30 Nov 2026): only that person's ONLINE receipt from that day (the panel makes it with a "pay-"
  // request id and the note Paid online, PaidOnline.tsx) is ringed, never the first row or a cash receipt of someone whose name only contains it.
  const wantName = paid?.name?.trim().toLowerCase() ?? '';
  const foundId =
    wantName && query.trim().toLowerCase() === wantName
      ? (foundExactly(
          visible.filter((r) => r.payment.paidOn === paidDay && ((r.payment.requestId ?? '').startsWith('pay-') || (r.payment.note ?? '').startsWith('Paid online'))),
          (r) => r.member?.fullName ?? '',
          wantName,
        )?.payment.id ?? null)
      : null;
  useLandOnFound(foundId ? `${wantName}|${reopens}|${foundId}` : null);

  // The summary always covers the SAME population as the table, plus the voided
  // rows the table may be hiding — so the two can never tell different stories.
  const summary = useMemo(() => {
    const population = filterLedger(allRows, { range, method, query, includeVoided: true, takenBy }).map(
      (r) => r.payment,
    );
    return collectionSummary(population, range);
  }, [allRows, range, method, query, takenBy]);

  const usePreset = (id: RangePresetId | 'custom') => {
    setPresetId(id);
    if (id !== 'custom') setCustom(presetRange(id, today));
  };

  const exportCsv = () => {
    // UAT F-09: Amount always adds up to Collected; cancelled money has its own column.
    const contents = csvDocument([...RECEIPT_EXPORT_HEADERS], visible.map(receiptExportRow));
    downloadCsv(csvFilename([snapshot.gym.name, 'collections', range.from, range.to]), contents);
    onToast(
      visible.length === 1
        ? `Exported ${visible.length} receipt.`
        : `Exported ${visible.length} receipts.`,
    );
  };

  const filterNote = [
    `${formatDay(range.from)} → ${formatDay(range.to)}`,
    method === 'all' ? null : methodLabel(method),
    takenBy === 'all' ? null : `Taken by ${takers.find((t) => t.id === takenBy)?.name ?? ''}`,
    query.trim() ? `“${query.trim()}”` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Card style={{ marginBottom: space.lg }}>
        <SectionTitle>Period</SectionTitle>
        {/* UAT A-20 (30 Oct 2026): on a phone the chips ran off the edge ("La...") with no hint. */}
        <ChipToggle
          wrap
          label="Period"
          value={presetId}
          onChange={(v) => usePreset(v as RangePresetId | 'custom')}
          options={[...RANGE_PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: 'custom', label: 'Custom' }]}
        />
        {presetId === 'custom' && (
          <Grid min={200}>
            <DayField
              label="From"
              value={custom.from}
              onChange={(v) => setCustom((c) => ({ ...c, from: v }))}
            />
            <DayField
              label="To"
              value={custom.to}
              onChange={(v) => setCustom((c) => ({ ...c, to: v }))}
            />
          </Grid>
        )}
      </Card>

      <Grid min={165}>
        <StatTile
          label="Collected"
          value={formatINR(summary.netP)}
          tone="good"
          sub={
            summary.receiptsN === 1
              ? `${summary.receiptsN} receipt`
              : `${summary.receiptsN} receipts`
          }
        />
        <StatTile
          label="Average receipt"
          value={formatINR(summary.averageP)}
          sub="Per payment in this period"
        />
        <StatTile
          label="Largest receipt"
          value={formatINR(summary.largestP)}
          sub="Single payment in this period"
        />
        <StatTile
          label="Cancelled"
          value={formatINR(summary.voidedP)}
          tone={summary.voidedN > 0 ? 'critical' : undefined}
          sub={`${summary.voidedN} not counted`}
        />
      </Grid>

      <div style={{ height: space.lg }} />

      <Card style={{ marginBottom: space.lg }}>
        <SectionTitle>How it came in</SectionTitle>
        {summary.netP === 0 ? (
          <EmptyState title="Nothing collected in this period" />
        ) : (
          <div style={{ display: 'grid', gap: space.sm }}>
            {summary.byMethod
              .filter((m) => m.amountP > 0)
              .sort((a, b) => b.amountP - a.amountP)
              .map((m) => (
                <MethodBar
                  key={m.method}
                  label={methodLabel(m.method)}
                  amountP={m.amountP}
                  countN={m.countN}
                  share={summary.netP === 0 ? 0 : m.amountP / summary.netP}
                />
              ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle
          action={
            <Button variant="ghost" needsInternet onClick={exportCsv} disabled={visible.length === 0}>
              Download Excel file
            </Button>
          }
        >
          Receipts
        </SectionTitle>

        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: -space.sm, marginBottom: space.md }}>
          {filterNote}
        </div>

        {/* Both controls carry a label so their boxes sit on one line — the search
            had none and the Method box sat 16px lower beside it. On a phone each
            takes the full width instead of the select floating at half. */}
        <Row gap={space.sm} align="flex-end">
          <div style={{ flex: '2 1 260px', maxWidth: 440, minWidth: 0 }}>
            <TextField
              label="Search"
              type="search"
              value={query}
              onChange={setQuery}
              placeholder="Receipt no, name, mobile or reference"
            />
          </div>
          <div style={{ flex: '1 1 180px', maxWidth: compact ? undefined : 240, minWidth: 0 }}>
            <SelectField
              label="Method"
              value={method}
              onChange={(v) => setMethod(v as PaymentMethod | 'all')}
              options={[{ value: 'all', label: 'All methods' }, ...methodOptions()]}
            />
          </div>
          {takers.length > 0 && (
            <div style={{ flex: '1 1 180px', maxWidth: compact ? undefined : 240, minWidth: 0 }}>
              <SelectField
                label="Taken by"
                value={takenBy}
                onChange={setTakenBy}
                options={[{ value: 'all', label: 'Everyone' }, ...takers.map((t) => ({ value: t.id, label: t.name }))]}
              />
            </div>
          )}
        </Row>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: space.sm,
            minHeight: 44,
            fontFamily: font.body,
            fontSize: 13,
            color: color.inkSecondary,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={includeVoided}
            onChange={(e) => setIncludeVoided(e.target.checked)}
          />
          Show cancelled receipts
        </label>

        {visible.some((r) => r.payment.importId) && (
          <p data-testid="imported-note" style={{ margin: `${space.xs}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
            Imported receipts are from your old records. They are not in &quot;Collected&quot;.
          </p>
        )}

        {visible.length === 0 ? (
          <EmptyState
            title="No receipts here"
            body="Nothing matches this period and these filters."
          />
        ) : compact ? (
          <div style={{ display: 'grid', gap: space.sm, marginTop: space.md }}>
            {visible.map((r) => (
              <LedgerCard key={r.payment.id} row={r} found={r.payment.id === foundId} onVoid={canVoid ? () => setVoiding(r.payment) : undefined} />
            ))}
          </div>
        ) : (
          <ScrollX>
            <table style={{ marginTop: space.md, minWidth: 780 }}>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Receipt</Th>
                  <Th>Member</Th>
                  <Th>For</Th>
                  <Th>Method</Th>
                  <Th align="right">Amount</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <LedgerTableRow
                    key={r.payment.id}
                    row={r}
                    found={r.payment.id === foundId}
                    withYear={range.from.slice(0, 4) !== range.to.slice(0, 4)}
                    onVoid={canVoid ? () => setVoiding(r.payment) : undefined}
                  />
                ))}
              </tbody>
            </table>
          </ScrollX>
        )}
      </Card>

      {voiding && (
        <VoidPaymentSheet
          payment={voiding}
          onClose={() => setVoiding(null)}
          onVoided={(restored) =>
            onToast(
              restored
                ? 'Receipt cancelled. The amount is back in their dues.'
                : 'Receipt cancelled.',
            )
          }
        />
      )}
    </>
  );
}

/** The days a period pick covers. */
function rangeOf(pick: PeriodPick, today: string): DateRange {
  return pick.preset === 'custom' ? pick.range : presetRange(pick.preset, today);
}

function MethodBar({
  label,
  amountP,
  countN,
  share,
}: {
  label: string;
  amountP: number;
  countN: number;
  share: number;
}) {
  const pct = Math.round(share * 100);
  return (
    <div>
      <Row gap={space.sm} wrap={false}>
        <span style={{ fontFamily: font.body, fontSize: 13, color: color.ink, flex: 1, minWidth: 0 }}>
          {label}
          <span style={{ color: color.inkMuted }}> · {countN}</span>
        </span>
        <span style={{ fontFamily: font.mono, fontSize: 13, color: color.ink }}>{formatINR(amountP)}</span>
        <span style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, minWidth: 38, textAlign: 'right' }}>
          {pct}%
        </span>
      </Row>
      <div
        aria-hidden
        style={{
          height: 6,
          marginTop: 5,
          borderRadius: radius.pill,
          background: color.surfaceSunken,
          overflow: 'hidden',
        }}
      >
        <div style={{ width: `${Math.max(2, pct)}%`, height: '100%', background: color.accent }} />
      </div>
    </div>
  );
}

/** C7-12: "Taken by Ramesh". */
function takenByWords(name: string): string {
  return `Taken by ${name}`;
}

/** C9-48: `withYear` when the range spans two years, so 26 Jul 2025 never reads as this July. */
function LedgerTableRow({
  row,
  withYear,
  onVoid,
  found,
}: {
  row: LedgerRow;
  withYear: boolean;
  onVoid?: () => void;
  /** R-687 G5: the receipt a bell card opened this page at (landOn.ts brings it on screen). */
  found?: boolean;
}) {
  const { payment, member, membership } = row;
  return (
    <tr data-found-row={found ? '' : undefined}>
      <Td>{withYear ? formatDay(payment.paidOn) : formatDayShort(payment.paidOn)}</Td>
      <Td mono>
        <Link to={`/receipts/${payment.id}`}>
          <span style={{ color: color.accentBright }}>{payment.receiptNo}</span>
        </Link>
        <WaitingPill id={payment.id} />
      </Td>
      <Td>
        {member ? (
          <Link to={`/members/${member.id}`}>
            <span style={{ color: color.ink }}>{member.fullName}</span>
          </Link>
        ) : (
          <span style={{ color: color.inkMuted }}>Unknown member</span>
        )}
      </Td>
      <Td>{membership?.planName ?? '—'}</Td>
      <Td>
        {methodLabel(payment.method)}
        {payment.reference ? (
          <span style={{ color: color.inkMuted }}> · {payment.reference}</span>
        ) : null}
        {payment.collectedByName ? (
          <div style={{ fontSize: 11, color: color.inkMuted }}>{takenByWords(payment.collectedByName)}</div>
        ) : null}
      </Td>
      <Td align="right" mono>
        <span
          style={{
            color: payment.voided ? color.inkFaint : color.ink,
            textDecoration: payment.voided ? 'line-through' : undefined,
            fontWeight: 700,
          }}
        >
          {formatINR(payment.amountP)}
        </span>
        {payment.voided && (
          // Never colour alone: struck-through text reads as a normal amount to a
          // screen reader, and as a normal amount on a mono printer.
          <div style={{ fontSize: 11, color: color.criticalText, fontFamily: font.body }}>CANCELLED</div>
        )}
        {/* R-1065: money from an import is history, so it is in no total above this list. */}
        {payment.importId ? <div style={{ fontSize: 11, color: color.inkMuted, fontFamily: font.body }}>Imported</div> : null}
      </Td>
      <Td align="right">
        {/* F587: the number alone does not look like a way to open the receipt. */}
        <div style={{ display: 'flex', gap: space.sm, justifyContent: 'flex-end' }}>
          <Link to={`/receipts/${payment.id}`}>
            <span data-testid="view-receipt" style={{ ...tapTarget, ...viewReceiptText }}>
              View receipt
            </span>
          </Link>
          {!payment.voided && onVoid && (
            <Button variant="quiet" tone="danger" needsInternet onClick={onVoid}>
              Cancel receipt
            </Button>
          )}
        </div>
      </Td>
    </tr>
  );
}

function LedgerCard({ row, onVoid, found }: { row: LedgerRow; onVoid?: () => void; found?: boolean }) {
  const { payment, member, membership } = row;
  return (
    <div
      data-found-row={found ? '' : undefined}
      style={{
        border: `1px solid ${color.border}`,
        borderRadius: radius.md,
        padding: space.md,
        background: color.surfaceSunken,
      }}
    >
      {/* Every tappable thing on this card is a 44px target. Two links stacked at
          their natural 19px each are a coin-flip under a thumb, and the kit
          committed to 44 in P1 — a new screen must not undo that. */}
      <Row gap={space.sm} wrap={false}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {member ? (
            <Link to={`/members/${member.id}`}>
              <span style={{ ...tapTarget, fontSize: 14, fontWeight: 600, color: color.ink }}>
                {member.fullName}
              </span>
            </Link>
          ) : (
            <span style={{ ...tapTarget, fontSize: 14, color: color.inkMuted }}>Unknown member</span>
          )}
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>
            {formatDay(payment.paidOn)} · {methodLabel(payment.method)}
            {membership ? ` · ${membership.planName}` : ''}
            {payment.collectedByName ? ` · ${takenByWords(payment.collectedByName)}` : ''}
            {payment.importId ? ' · Imported' : ''}
          </div>
        </div>
        <div
          style={{
            fontFamily: font.mono,
            fontSize: 15,
            fontWeight: 700,
            color: payment.voided ? color.inkFaint : color.ink,
            textDecoration: payment.voided ? 'line-through' : undefined,
            whiteSpace: 'nowrap',
          }}
        >
          {formatINR(payment.amountP)}
        </div>
      </Row>

      <Row gap={space.sm} wrap={false}>
        <Link to={`/receipts/${payment.id}`} title="Open printable receipt">
          {/* F587: one link with the number and the words; two buttons do not fit on a small phone. */}
          <span style={{ ...tapTarget, flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center' }}>
            <span style={{ fontFamily: font.mono, fontSize: 12, color: color.inkSecondary }}>{payment.receiptNo}</span>
            <span data-testid="view-receipt" style={viewReceiptText}>
              View receipt
            </span>
          </span>
        </Link>
        <WaitingPill id={payment.id} />
        <span style={{ flex: 1 }} />
        {payment.voided ? (
          <span style={{ ...tapTarget, fontSize: 11, color: color.criticalText }}>CANCELLED</span>
        ) : onVoid ? (
          <Button variant="quiet" tone="danger" needsInternet onClick={onVoid}>
            Cancel receipt
          </Button>
        ) : null}
      </Row>
    </div>
  );
}

// ---------------------------------------------------------------- dues

// Owed money is never green: green is this app's "good news" colour, and a debt
// under 30 days old is still a debt. Orange → amber → red as it ages.
const BUCKET_TONE: Record<AgingBucket, 'accent' | 'warn' | 'critical' | 'muted'> = {
  upcoming: 'muted',
  d0_30: 'accent',
  d31_60: 'warn',
  d60plus: 'critical',
};

/** A stat tile has no muted tone — an unfilled bucket simply reads as ordinary. */
function tileTone(bucket: AgingBucket): 'accent' | 'warn' | 'critical' | undefined {
  const tone = BUCKET_TONE[bucket];
  return tone === 'muted' ? undefined : tone;
}

function Dues({ onToast }: { onToast: (msg: string) => void }) {
  const { snapshot, today, viewFor } = useCrm();
  const compact = useIsCompact();
  const [collecting, setCollecting] = useState<{ view: MemberView; membershipId?: string } | null>(null);
  const [bucket, setBucket] = useState<AgingBucket | 'all'>('all');
  const [error, setError] = useState<string | null>(null);
  const seeTotals = useCan()('seeTotals');

  // Over EVERY member including archived ones: archiving somebody does not cancel
  // what they owe, and a dues total that drops when the roster is tidied is a way
  // to lose real money.
  const rows = useMemo(
    () => duesLedger(snapshot.members, snapshot.memberships, snapshot.payments, today),
    [snapshot, today],
  );

  const totals = useMemo(() => agingTotals(rows), [rows]);

  const allPeople = useMemo(() => duesByMember(rows), [rows]);
  // R-1186: what is due now, with booked money (a plan that has not started) apart from it.
  const people = useMemo(() => duesLines(allPeople, bucket), [allPeople, bucket]);

  // Follows the bucket filter, like every other number on this screen. A headline
  // "Total owed ₹1.2L" above a list summing ₹30,000 is the exact disagreement
  // between a total and its rows that this screen exists to avoid.
  // R-1186: only money that is due now, the same number as "Fees due" on Today. Booked money stands in the sub line.
  const shownRows = useMemo(() => people.flatMap((p) => p.terms), [people]);
  const dueLines = people.filter((p) => !p.booked);
  const owedP = sumPaise(dueLines.map((p) => p.amountP));
  const shownBookedP = sumPaise(people.map((p) => (p.booked ? p.amountP : p.alsoBookedP)));
  const allDueN = allPeople.filter((p) => p.dueNowP > 0).length;
  const dueSub =
    dueLines.length === allDueN
      ? countOf(allDueN, 'member')
      : `${dueLines.length} of ${countOf(allDueN, 'member')} shown`;

  const exportCsv = () => {
    // Exports what is on screen, matching the Collections tab. Exporting all 42
    // dues from a list filtered to 5 is a file that quietly disagrees with the
    // screen it came from.
    const contents = csvDocument(
      ['Member', 'Mobile', 'Batch', 'Membership', 'PT sessions used', 'Trainer', 'Started', 'Days due', 'Age', 'Unpaid (INR)', 'Archived'],
      shownRows.map((r) => [
        r.member.fullName,
        phoneForExport(r.member.phone),
        memberBatch(r.member) ?? '',
        r.membership.planName,
        // A PT pack on credit: how much of it was used, and with whom (blank for a gym plan).
        ...ptExportCells(r.membership),
        r.membership.startsOn,
        // R-1186: a plan that has not started is not late, so it has no days.
        r.bucket === 'upcoming' ? '' : r.ageDays,
        AGING_LABEL[r.bucket],
        paiseToRupees(r.unpaidP),
        r.member.archived ? 'Yes' : 'No',
      ]),
    );
    downloadCsv(csvFilename([snapshot.gym.name, 'dues', today]), contents);
    onToast(
      shownRows.length === 1
        ? `Exported ${shownRows.length} due.`
        : `Exported ${shownRows.length} dues.`,
    );
  };

  const openCollect = (memberId: string, membershipId?: string) => {
    const view = viewFor(memberId);
    if (!view) {
      setError(
        'That member could not be opened. Try reloading the page.',
      );
      return;
    }
    setError(null);
    setCollecting({ view, membershipId });
  };

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState
          title={t('No dues')}
          body={t('Nobody owes money now.')}
          action={<Button onClick={() => navigate('/members')}>Open Members</Button>}
        />
      </Card>
    );
  }

  return (
    <>
      {error && <ErrorBanner>{error}</ErrorBanner>}

      {seeTotals && (
        <>
        <Grid min={165}>
          {/* R-1186: with the filter "Booked, not started" the tile of that name is the sum of the list. */}
          {bucket === 'upcoming' ? null : (
            <StatTile
              label="Total due"
              value={formatINR(owedP)}
              tone={owedP > 0 ? 'warn' : undefined}
              sub={shownBookedP > 0 ? `${dueSub}. Booked, not started: ${formatINR(shownBookedP)}` : dueSub}
            />
          )}
          {totals.map((t) => (
            <StatTile
              key={t.bucket}
              label={AGING_LABEL[t.bucket]}
              value={formatINR(t.amountP)}
              tone={t.amountP > 0 ? tileTone(t.bucket) : undefined}
              sub={unpaidMemberships(t.countN)}
            />
          ))}
        </Grid>

        <div style={{ height: space.lg }} />
        </>
      )}

      <Card>
        <SectionTitle
          action={
            seeTotals ? (
              <Button variant="ghost" needsInternet onClick={exportCsv}>
                Download Excel file
              </Button>
            ) : undefined
          }
        >
          Who has dues
        </SectionTitle>

        <ChipToggle
          label="Filter by how long it is due"
          value={bucket}
          onChange={(v) => setBucket(v as AgingBucket | 'all')}
          options={[
            // R-450 (fresh eyes): each chip counts the PEOPLE it lists (a person sits in the age group of their oldest
            // due), so "All" agrees with the rows and with "Total due ... members". It counted memberships: "All 26"
            // over a list of 24.
            { value: 'all', label: 'All', count: allPeople.length },
            ...totals.map((t) => ({
              value: t.bucket,
              label: AGING_LABEL[t.bucket],
              count: duesLines(allPeople, t.bucket).length,
            })),
          ]}
        />
        {/* R-450 (fresh eyes): a tile counts memberships, a filter counts people ("23" over "21"). Say why, only
            when it can differ: someone with two unpaid memberships is listed once, by the oldest one. */}
        {allPeople.some((p) => p.terms.length > 1) && (
          <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            A member with more than one unpaid membership is listed once, in the group of the oldest one.
          </p>
        )}
        {allPeople.some((p) => p.dueNowP > 0 && p.bookedP > 0) && (
          <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
            Their booked plan is also in "Booked, not started".
          </p>
        )}

        {people.length === 0 ? (
          <EmptyState title="Nothing in this age group" />
        ) : compact ? (
          <div style={{ display: 'grid', gap: space.sm, marginTop: space.md }}>
            {people.map((p) => (
              <div
                key={p.member.id}
                style={{
                  border: `1px solid ${color.border}`,
                  borderRadius: radius.md,
                  padding: space.md,
                  background: color.surfaceSunken,
                }}
              >
                <Row gap={space.sm} wrap={false}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Link to={`/members/${p.member.id}`}>
                      <span style={{ ...tapTarget, fontSize: 14, fontWeight: 600, color: color.ink }}>
                        {p.member.fullName}
                      </span>
                    </Link>
                    <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>
                      {unpaidMemberships(p.terms.length)} ·{' '}
                      {/* R-693: the phone row has no 'Due for' header, so the words say it ('due for 70 days'). */}
                      <span style={{ whiteSpace: 'nowrap' }}>{dueForWords(p.ageDays)}</span>
                    </div>
                    {/* R-893 G5: the pay-by day, with its label (the phone row has no column header). */}
                    <div data-testid="dues-pay-by" style={{ fontFamily: font.body, fontSize: 12, color: payByOf(p.payTerms, snapshot.payments, today).late ? color.criticalText : color.inkSecondary }}>
                      {`Pay by: ${payByOf(p.payTerms, snapshot.payments, today).words}`}
                    </div>
                    <Row gap={space.xs}>
                      <Pill tone={BUCKET_TONE[p.bucket]}>{AGING_LABEL[p.bucket]}</Pill>
                      {p.member.archived && <Pill tone="muted">Archived</Pill>}
                    </Row>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontFamily: font.mono, fontSize: 15, fontWeight: 700, color: p.booked ? color.inkSecondary : color.warning }}>
                      {formatINR(p.amountP)}
                    </div>
                    <AlsoBooked amountP={p.alsoBookedP} />
                    <Button variant="quiet" onClick={() => openCollect(p.member.id, p.payTerms[0]?.membership.id)}>
                      Collect
                    </Button>
                  </div>
                </Row>
                <HeldMoneyLine memberId={p.member.id} style={{ marginTop: space.sm }} />
              </div>
            ))}
          </div>
        ) : (
          <ScrollX>
            <table style={{ marginTop: space.md, minWidth: 860 }}>
              <thead>
                <tr>
                  <Th>Member</Th>
                  <Th>Mobile</Th>
                  {/* R-450 (fresh eyes): the column shows "711 days", a length of time, not a date. */}
                  <Th>Due for</Th>
                  <Th>Age</Th>
                  <Th>Pay by</Th>
                  <Th align="right">Due</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.member.id}>
                    <Td>
                      <Link to={`/members/${p.member.id}`}>
                        <span style={{ color: color.ink }}>{p.member.fullName}</span>
                      </Link>
                      {p.member.archived && (
                        <span style={{ marginLeft: space.sm }}>
                          <Pill tone="muted">Archived</Pill>
                        </span>
                      )}
                      <HeldMoneyLine memberId={p.member.id} style={{ marginTop: space.xs, maxWidth: 320 }} />
                    </Td>
                    <Td mono>{formatPhone(p.member.phone)}</Td>
                    <Td>{ageLabel(p.ageDays)}</Td>
                    <Td>
                      <Pill tone={BUCKET_TONE[p.bucket]}>{AGING_LABEL[p.bucket]}</Pill>
                    </Td>
                    <Td>
                      <span data-testid="dues-pay-by" style={{ color: payByOf(p.payTerms, snapshot.payments, today).late ? color.criticalText : color.inkSecondary }}>
                        {payByOf(p.payTerms, snapshot.payments, today).words}
                      </span>
                    </Td>
                    <Td align="right" mono>
                      <span style={{ color: p.booked ? color.inkSecondary : color.warning, fontWeight: 700 }}>{formatINR(p.amountP)}</span>
                      <AlsoBooked amountP={p.alsoBookedP} />
                    </Td>
                    <Td align="right">
                      <Button variant="quiet" onClick={() => openCollect(p.member.id, p.payTerms[0]?.membership.id)}>
                        Collect
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollX>
        )}
      </Card>

      {collecting && (
        <CollectPaymentSheet
          view={collecting.view}
          startWith={collecting.membershipId}
          onClose={() => setCollecting(null)}
          onCollected={(p) => onToast(savedPaymentWords(p))}
        />
      )}
    </>
  );
}

/** R-1186: under the amount that is due, the money for a plan that has not started. */
function AlsoBooked({ amountP }: { amountP: number }) {
  if (amountP <= 0) return null;
  return (
    <div data-testid="dues-also-booked" style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>
      {`Booked, not started: ${formatINR(amountP)}`}
    </div>
  );
}

/**
 * An inline link that is still a comfortable thumb target. Text links default to
 * their line height (~19px); the kit's floor is 44.
 */
const viewReceiptText: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  color: color.accentBright,
  whiteSpace: 'nowrap',
};

const tapTarget: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
  fontFamily: font.body,
};

/**
 * R-893 G5 (approved board, Money > Dues "Pay by"): the member's pay-by words, from the plan due first ("Fri, 11 Dec
 * (in 7 days)" / "Today" / "3 days late (due on Fri, 11 Dec)" / "No day set" for a sale with no day).
 */
function payByOf(terms: readonly DueRow[], payments: readonly Payment[], today: string): { words: string; late: boolean } {
  const states = terms.map((r) => dueState(r.membership, payments, today));
  const withDay = states.filter((s) => s.dueOn).sort((a, b) => (a.dueOn! < b.dueOn! ? -1 : a.dueOn! > b.dueOn! ? 1 : 0));
  const first = withDay[0] ?? states[0];
  if (!first) return { words: 'No day set', late: false };
  return { words: payByWords(first, today), late: Boolean(first.dueOn) && first.state === 'late' };
}

/** How long the money has been owed, in the plainest words available. */
function ageLabel(ageDays: number): string {
  if (ageDays < 0) return 'Not due yet';
  if (ageDays === 0) return 'Due today';
  return ageDays === 1 ? `${ageDays} day` : `${ageDays} days`;
}

/** R-693: the same age for the phone row, which has no 'Due for' column header above it. */
function dueForWords(ageDays: number): string {
  if (ageDays < 0) return 'not due yet';
  if (ageDays === 0) return 'due today';
  return `due for ${ageLabel(ageDays)}`;
}

// ---------------------------------------------------------------- table bits

function Th({ children, align = 'left' }: { children: React.ReactNode; align?: 'left' | 'right' }) {
  return (
    <th
      style={{
        textAlign: align,
        padding: `0 ${space.md}px ${space.sm}px 0`,
        borderBottom: `1px solid ${color.border}`,
        fontFamily: font.body,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        color: color.inkMuted,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  align = 'left',
  mono,
}: {
  children: React.ReactNode;
  align?: 'left' | 'right';
  mono?: boolean;
}) {
  return (
    <td
      style={{
        textAlign: align,
        padding: `${space.sm}px ${space.md}px ${space.sm}px 0`,
        borderBottom: `1px solid ${color.border}`,
        fontFamily: mono ? font.mono : font.body,
        fontSize: 13,
        color: color.inkSecondary,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </td>
  );
}
