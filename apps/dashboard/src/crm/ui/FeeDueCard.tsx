/**
 * R-893 (owner, approved design 4 Dec 2026): the "Due amount reminders" card in the bell.
 * The server sends one alert (kind fee_due) at 9:30 India time on a pay-by day; this card builds its rows LIVE from the
 * gym's data (logic/feeDue.ts feeDueRows), so a member who pays leaves the card at once and nobody else's tap is lost.
 *  - Each row: the member's name (opens their page) and phone (tap to call), or "No number saved".
 *  - "Remind me later" opens a month calendar in place (tomorrow .. 15 days, never past the plan's last day). Tapping a
 *    day takes the row away for the whole gym until that day; a 5-second Undo comes first, then it is saved.
 *  - At most 10 rows, then "See all N in Dues".
 *  - Never an amount: the bell can be read over a shoulder at the desk.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import { t } from '../lang/lang';
import { addDays, partsOf, type DateISO } from '../logic/dates';
import { feeDueRows, feeDueTitle, FEE_DUE_WORDS as W, snoozeRange, weekdayDay, type FeeDueRow } from '../logic/feeDue';
import { formatPhone } from '../logic/members';
import { useCrm } from '../store';
import { color, font, radius, space, TOUCH } from './kit';
import { HeldMoneyMark } from './offline';
import { Link } from './router';

const UNDO_MS = 5000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function iso(y: number, m: number, d: number): DateISO {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as DateISO;
}

/** The full month of `first` (YYYY-MM-01), Monday first; null = an empty cell before the 1st. */
function monthCells(y: number, m: number): (DateISO | null)[] {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const out: (DateISO | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) out.push(iso(y, m, d));
  return out;
}

function MonthPicker({ today, endsOn, name, onPick, onClose }: { today: DateISO; endsOn: DateISO; name: string; onPick: (d: DateISO) => void; onClose: () => void }) {
  const range = snoozeRange(today, endsOn);
  const start = partsOf(range ? range.from : addDays(today, 1));
  const [ym, setYm] = useState({ y: start.year, m: start.month });
  if (!range) return null;
  const cells = monthCells(ym.y, ym.m);
  const first = partsOf(range.from);
  const last = partsOf(range.to);
  const canPrev = ym.y * 12 + ym.m > first.year * 12 + first.month;
  const canNext = ym.y * 12 + ym.m < last.year * 12 + last.month;
  const step = (n: number) => setYm(({ y, m }) => ({ y: m + n > 12 ? y + 1 : m + n < 1 ? y - 1 : y, m: ((m + n + 11) % 12) + 1 }));
  const navBtn = { minWidth: TOUCH, minHeight: TOUCH, border: `1px solid ${color.border}`, borderRadius: radius.md, background: 'transparent', color: color.ink, cursor: 'pointer' } as const;
  return (
    <div data-testid="fee-due-calendar" role="group" aria-label={`${t(W.pickDay)} - ${name}`} style={{ display: 'grid', gap: space.xs, padding: space.sm, borderTop: `1px solid ${color.border}` }}>
      <span style={{ fontSize: 13, color: color.inkSecondary }}>{t(W.pickDay)}</span>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <button type="button" data-testid="fee-due-prev-month" aria-label={t(W.prevMonth)} disabled={!canPrev} onClick={() => step(-1)} style={{ ...navBtn, opacity: canPrev ? 1 : 0.4 }}>
          ‹
        </button>
        <strong style={{ fontFamily: font.body, fontSize: 14, flex: 1, minWidth: 0, textAlign: 'center', overflowWrap: 'anywhere' }}>
          {MONTHS[ym.m - 1]} {ym.y}
        </strong>
        <button type="button" data-testid="fee-due-next-month" aria-label={t(W.nextMonth)} disabled={!canNext} onClick={() => step(1)} style={{ ...navBtn, opacity: canNext ? 1 : 0.4 }}>
          ›
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, textAlign: 'center' }}>
        {WEEK.map((w, i) => (
          <span key={i} aria-hidden style={{ fontSize: 11, color: color.inkSecondary }}>
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const ok = d >= range.from && d <= range.to;
          return (
            <button
              key={d}
              type="button"
              data-testid={`fee-due-day-${d}`}
              data-day={d}
              disabled={!ok}
              aria-label={weekdayDay(d)}
              onClick={() => onPick(d)}
              style={{
                minHeight: 40,
                border: ok ? `1px solid ${color.border}` : 'none',
                borderRadius: radius.md,
                background: 'transparent',
                color: ok ? color.ink : color.inkSecondary,
                opacity: ok ? 1 : 0.4,
                cursor: ok ? 'pointer' : 'default',
                fontFamily: font.body,
              }}
            >
              {partsOf(d).day}
            </button>
          );
        })}
      </div>
      <button type="button" data-testid="fee-due-calendar-close" onClick={onClose} style={{ ...navBtn, justifySelf: 'end', padding: `0 ${space.md}px` }}>
        {t(W.close)}
      </button>
    </div>
  );
}

/** The card. `day` = the alert's pay-by day (its title); rows are always today's live list. */
export function FeeDueCard({ day }: { day: DateISO }) {
  const { snapshot, today, snoozeFeeDue } = useCrm();
  const taker = takerOf(useAuth().session);
  const [open, setOpen] = useState<string | null>(null);
  const [moved, setMoved] = useState<{ row: FeeDueRow; day: DateISO } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const list = useMemo(
    () => feeDueRows({ members: snapshot.members, memberships: snapshot.memberships, payments: snapshot.payments, today, max: Number.POSITIVE_INFINITY }),
    [snapshot.members, snapshot.memberships, snapshot.payments, today],
  );
  const rows = list.rows.filter((r) => r.memberId !== moved?.row.memberId).slice(0, 10);
  const total = list.total - (moved && list.rows.some((r) => r.memberId === moved.row.memberId) ? 1 : 0);

  // R-893 G5 B3: the row is the member, so the picked day moves EVERY due plan of theirs (the row leaves for good).
  const save = (p: { row: FeeDueRow; day: DateISO }) => {
    Promise.all(p.row.membershipIds.map((id) => snoozeFeeDue(id, p.day, { id: taker.id, name: taker.name }))).catch(() => setError(t(W.failed)));
  };
  // Leaving the bell during the 5 seconds still saves the tap (the Undo was the only way back).
  const undoRef = useRef(moved);
  undoRef.current = moved;
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (undoRef.current) save(undoRef.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const pick = (row: FeeDueRow, d: DateISO) => {
    if (timer.current) clearTimeout(timer.current);
    if (moved) save(moved); // last tap wins; the earlier one is kept
    const p = { row, day: d };
    setMoved(p);
    setOpen(null);
    setError(null);
    timer.current = setTimeout(() => {
      timer.current = null;
      setMoved(null);
      save(p);
    }, UNDO_MS);
  };
  const undo = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setMoved(null);
  };

  return (
    <li data-testid="fee-due-card" style={{ border: `1px solid ${color.border}`, borderLeft: `3px solid ${color.accent}`, borderRadius: radius.md, overflow: 'hidden', listStyle: 'none' }}>
      <div style={{ padding: `${space.sm}px ${space.md}px`, fontFamily: font.body, fontWeight: 700, fontSize: 15, color: color.ink }}>{feeDueTitle(day)}</div>
      {rows.length === 0 && !moved ? (
        <p style={{ margin: 0, padding: `0 ${space.md}px ${space.sm}px`, fontSize: 14, color: color.inkSecondary }}>{t(W.empty)}</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {rows.map((r) => (
            <li key={r.membershipId} data-fee-due-row={r.memberId} style={{ borderTop: `1px solid ${color.border}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: space.sm, flexWrap: 'wrap', padding: `${space.xs}px ${space.md}px` }}>
                <span style={{ display: 'grid', flex: '1 1 160px', minWidth: 0 }}>
                  <Link to={`/members/${r.memberId}`} style={{ fontWeight: 600, color: color.ink, minHeight: 32, display: 'flex', alignItems: 'center' }}>
                    {r.name}
                  </Link>
                  {r.phone ? (
                    <a href={`tel:${r.phone}`} style={{ fontSize: 13, color: color.accent }}>
                      {formatPhone(r.phone)}
                    </a>
                  ) : (
                    <span style={{ fontSize: 13, color: color.inkSecondary }}>{t(W.noNumber)}</span>
                  )}
                  <HeldMoneyMark memberId={r.memberId} />
                </span>
                {snoozeRange(today, r.endsOn) ? (
                  <button
                    type="button"
                    data-testid="fee-due-remind-later"
                    aria-expanded={open === r.membershipId}
                    onClick={() => setOpen(open === r.membershipId ? null : r.membershipId)}
                    style={{ minHeight: TOUCH, padding: `0 ${space.md}px`, border: `1px solid ${color.border}`, borderRadius: radius.pill, background: 'transparent', color: color.ink, cursor: 'pointer', fontFamily: font.body }}
                  >
                    {t(W.remindLater)}
                  </button>
                ) : null}
              </div>
              {open === r.membershipId ? <MonthPicker today={today} endsOn={r.endsOn} name={r.name} onPick={(d) => pick(r, d)} onClose={() => setOpen(null)} /> : null}
            </li>
          ))}
        </ul>
      )}
      {moved ? (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: space.sm, padding: `${space.xs}px ${space.md}px`, borderTop: `1px solid ${color.border}`, background: color.surfaceRaised }}>
          <span style={{ flex: '1 1 auto', fontSize: 13 }}>{t(W.moved, { name: moved.row.name, day: weekdayDay(moved.day) })}</span>
          <button type="button" data-testid="fee-due-undo" onClick={undo} style={{ minHeight: TOUCH, padding: `0 ${space.md}px`, border: 'none', background: 'transparent', color: color.accent, fontWeight: 700, cursor: 'pointer' }}>
            {t(W.undo)}
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" style={{ margin: 0, padding: `${space.xs}px ${space.md}px`, color: color.criticalText, fontSize: 13 }}>
          {error}
        </p>
      ) : null}
      {total > rows.length ? (
        <div style={{ padding: `${space.xs}px ${space.md}px ${space.sm}px`, borderTop: `1px solid ${color.border}` }}>
          <Link to="/money/dues">{t(W.seeAll, { n: String(total) })}</Link>
        </div>
      ) : null}
    </li>
  );
}
