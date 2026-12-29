/**
 * R-978 (redesign of 11 Dec 2026): the pieces of the step-by-step member form. The same steps for every way in
 * (by hand, an enquiry, an app member, a request): Number -> Name -> Plan -> Payment -> Check and save. On a computer
 * the steps sit on the left and the live bill on the right; on a phone a step bar sits on top and the bill shows on
 * the Payment step.
 */

import type { ReactNode } from 'react';

import { t } from '../../lang/lang';
import { formatINR } from '../../logic/money';
import { initials } from '../../logic/members';
import { color, font, space } from '../kit';
import { radioKeys } from '../radioKeys';
import type { Sale } from './SellMembershipSheet';

export type StepKey = 'number' | 'name' | 'plan' | 'payment' | 'check';
export const STEP_KEYS: readonly StepKey[] = ['number', 'name', 'plan', 'payment', 'check'];

/** The step names, as the step list and the Next button say them. */
export const STEP_LABEL: Record<StepKey, string> = {
  number: 'Number', // member-words
  name: 'Name', // member-words
  plan: 'Plan', // member-words
  payment: 'Payment', // member-words
  check: 'Check', // member-words
};

/** The step after `k`. Payment is skipped when nothing is sold here (no plan now, a pass, a plan paid online). PURE. */
export function stepAfter(k: StepKey, withPayment: boolean): StepKey {
  let i = STEP_KEYS.indexOf(k) + 1;
  if (STEP_KEYS[i] === 'payment' && !withPayment) i += 1;
  return STEP_KEYS[Math.min(i, STEP_KEYS.length - 1)];
}

/** The step before `k` (null on the first). PURE. */
export function stepBefore(k: StepKey, withPayment: boolean): StepKey | null {
  let i = STEP_KEYS.indexOf(k) - 1;
  if (STEP_KEYS[i] === 'payment' && !withPayment) i -= 1;
  return i >= 0 ? STEP_KEYS[i] : null;
}

/** What the form knows when it opens (R-1189, design D4). */
export interface FirstStepFacts {
  /** A request, or an enquiry; not a new person typed by hand. */
  request: boolean;
  /** The person verified the number with WhatsApp. */
  verified: boolean;
  numberOk: boolean;
  /** A valid name that the person gave (never "App member"). */
  nameOk: boolean;
  /** Somebody on the member list has this number: the desk is asked who it is, never passed. */
  onList: boolean;
  /** Paid online. */
  locked: boolean;
  /** The gym sells at least one plan. */
  sells: boolean;
  /** The plan of the request is picked and still sold. */
  planPicked: boolean;
}

/**
 * R-1189: the step a form opens at: the first one that is not known yet. Paid online opens at the plan, never later:
 * only that step shows the money, and the desk sees it before it can approve. PURE.
 */
export function firstStep(f: FirstStepFacts): StepKey {
  if (!f.request || !f.verified || !f.numberOk || f.onList) return 'number';
  if (!f.nameOk) return 'name';
  if (f.locked) return 'plan';
  if (!f.sells) return 'check';
  return f.planPicked ? 'payment' : 'plan';
}

/** Save found a wrong box: the step it is on (the rarely used boxes are under More details, on Check). PURE. */
export function stepOfField(field: string): StepKey {
  return field === 'phone' || field === 'dialCode' ? 'number' : field === 'fullName' || field === 'joinedOn' ? 'name' : 'check';
}

/** R-978 redesign: the steps of Sell and Renew (Number and Name are already known). */
export const SELL_STEPS: readonly StepKey[] = ['plan', 'payment', 'check'];

/** The step after `k` when selling or renewing (null on Check). PURE. */
export function sellStepAfter(k: StepKey): StepKey | null {
  const i = SELL_STEPS.indexOf(k);
  return i >= 0 && i < SELL_STEPS.length - 1 ? SELL_STEPS[i + 1] : null;
}

/** The step before `k` when selling or renewing (null on Plan). PURE. */
export function sellStepBefore(k: StepKey): StepKey | null {
  const i = SELL_STEPS.indexOf(k);
  return i > 0 ? SELL_STEPS[i - 1] : null;
}

/** Save found a problem: the step that holds its box (the plan and its start day on Plan, the rest on Payment). PURE. */
export function sellStepOfProblem(field: string): StepKey {
  return field === 'plan' || field === 'startsOn' ? 'plan' : 'payment';
}

export interface StepItem {
  key: StepKey;
  /** What was chosen on this step (under its name, once done). */
  summary?: string | null;
  /** Not needed this time (no plan, a pass, a plan paid online): shown greyed. */
  skipped?: boolean;
}

/** The step list (computer) or the step bar (phone). A step already reached can be opened again. */
export function StepNav({
  items,
  current,
  reached,
  compact,
  onPick,
}: {
  items: readonly StepItem[];
  current: StepKey;
  reached: number;
  compact: boolean;
  onPick: (k: StepKey) => void;
}) {
  const at = STEP_KEYS.indexOf(current);
  if (compact) {
    return (
      // R-995 item 8 (11 Dec board; G2 critic 8): on a phone the step bar stays at the top of the sheet while the
      // step scrolls, on a solid background so the fields never show through it.
      // G5 feel review 12 Dec: it reaches up over the sheet's top padding too, so no line peeks out above it.
      <nav
        aria-label={t('Steps')}
        data-testid="r995-step-bar"
        style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, 1fr)`, gap: 4, marginBottom: space.md, position: 'sticky', top: -space.md, marginTop: -space.md, zIndex: 1, background: color.surfaceRaised, padding: `${space.md + space.xs}px 0 ${space.xs}px` }}
      >
        {items.map((it) => {
          const i = STEP_KEYS.indexOf(it.key);
          const done = i < at && !it.skipped;
          const here = it.key === current;
          return (
            <button
              key={it.key}
              type="button"
              data-testid={`r978-step-${it.key}`}
              aria-current={here ? 'step' : undefined}
              disabled={i > reached || it.skipped}
              onClick={() => onPick(it.key)}
              style={{ appearance: 'none', background: 'none', border: 0, padding: 0, minHeight: 32, cursor: i > reached ? 'default' : 'pointer', textAlign: 'left' }}
            >
              <span
                aria-hidden="true"
                style={{ display: 'block', height: 4, borderRadius: 2, background: here ? color.accent : done ? color.good : color.border }}
              />
              <span style={{ display: 'block', marginTop: 4, fontFamily: font.body, fontSize: 11, color: here ? color.ink : color.inkMuted, fontWeight: here ? 700 : 400 }}>
                {t(STEP_LABEL[it.key])}
              </span>
            </button>
          );
        })}
      </nav>
    );
  }
  return (
    <nav aria-label={t('Steps')} style={{ display: 'grid', gap: space.xs, alignContent: 'start' }}>
      {items.map((it, n) => {
        const i = STEP_KEYS.indexOf(it.key);
        const done = i < at && !it.skipped;
        const here = it.key === current;
        return (
          <button
            key={it.key}
            type="button"
            data-testid={`r978-step-${it.key}`}
            aria-current={here ? 'step' : undefined}
            disabled={i > reached || it.skipped}
            onClick={() => onPick(it.key)}
            style={{
              appearance: 'none',
              display: 'flex',
              gap: space.sm,
              alignItems: 'flex-start',
              width: '100%',
              minHeight: 44,
              padding: `${space.sm}px ${space.md}px`,
              borderRadius: 12,
              border: 0,
              background: here ? color.accentSoft : 'transparent',
              color: color.ink,
              textAlign: 'left',
              cursor: i > reached || it.skipped ? 'default' : 'pointer',
              opacity: it.skipped ? 0.55 : 1,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                flexShrink: 0,
                width: 22,
                height: 22,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                fontFamily: font.body,
                fontSize: 12,
                fontWeight: 700,
                background: done ? color.good : 'transparent',
                border: `1.5px solid ${here ? color.accentBright : done ? color.good : color.borderStrong}`,
                color: done ? color.surface : here ? color.accentBright : color.inkMuted,
              }}
            >
              {done ? '✓' : n + 1}
            </span>
            <span style={{ minWidth: 0 }}>
              <strong style={{ display: 'block', fontFamily: font.body, fontSize: 14 }}>{t(STEP_LABEL[it.key])}</strong>
              {it.summary ? (
                <small style={{ display: 'block', fontFamily: font.body, fontSize: 12, color: color.inkSecondary, overflowWrap: 'anywhere' }}>{it.summary}</small>
              ) : null}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

/** The step's question, big, with "Step 2 of 5" above it and one line under it. */
export function StepHead({ n, total, title, line }: { n: number; total: number; title: string; line?: string | null }) {
  return (
    <div style={{ marginBottom: space.md }}>
      <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{t('Step {n} of {total}', { n: String(n), total: String(total) })}</div>
      <h3 style={{ margin: `${space.xs}px 0 0`, fontFamily: font.display, fontSize: 22, lineHeight: '28px', fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' }}>{title}</h3>
      {line ? <p style={{ margin: `${space.xs}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary, overflowWrap: 'anywhere' }}>{line}</p> : null}
    </div>
  );
}

/** The live bill: who, then plan price, joining fee, discount, total, and what is paid or still due. */
/**
 * The bill beside the steps. `money` (R-1097, logic/memberFormPlan.ts billMoneyFor): 'none' hides the money box (the
 * Number and Name steps); 'pick' shows only its note; absent or 'numbers' shows the picked plan's numbers.
 */
export function JourneyBill({ name, phone, sale, withSale, note, money }: { name: string; phone: string; sale: Sale; withSale: boolean; note?: string | null; money?: 'none' | 'pick' | 'numbers' }) {
  const plan = sale.plan;
  const feeP = sale.joiningP ?? sale.defaults?.joiningFeeP ?? 0;
  const priceP = sale.baseP ?? plan?.priceP ?? null;
  const discountP = sale.shownDiscountP ?? 0;
  const paidP = sale.collectP ?? 0;
  const row = (label: string, value: string, strong = false) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: space.sm, alignItems: 'baseline', fontFamily: font.body, fontSize: strong ? 15 : 13, fontWeight: strong ? 700 : 400, color: strong ? color.ink : color.inkSecondary }}>
      <span>{label}</span>
      <span style={{ fontFamily: font.mono, fontSize: strong ? 20 : 13, color: color.ink }}>{value}</span>
    </div>
  );
  return (
    <aside data-testid="r978-bill" aria-label={t('Bill')} style={{ display: 'grid', gap: space.md, alignContent: 'start' }}>
      <div style={{ display: 'flex', gap: space.sm, alignItems: 'center', padding: space.md, borderRadius: 12, background: color.surfaceSunken, border: `1px solid ${color.border}` }}>
        <span aria-hidden="true" style={{ flexShrink: 0, width: 32, height: 32, borderRadius: '50%', display: 'grid', placeItems: 'center', background: color.accentSoft, color: color.accentBright, fontFamily: font.body, fontSize: 12, fontWeight: 700 }}>
          {name.trim() ? initials(name) : '+'}
        </span>
        <span style={{ minWidth: 0, fontFamily: font.body }}>
          <strong style={{ display: 'block', fontSize: 14, color: color.ink, overflowWrap: 'anywhere' }}>{name.trim() || t('New member')}</strong>
          {phone ? <small style={{ display: 'block', fontSize: 12, color: color.inkSecondary }}>{phone}</small> : null}
        </span>
      </div>
      {money === 'none' ? null : (
      <div style={{ display: 'grid', gap: space.sm, padding: space.md, borderRadius: 12, background: color.surfaceSunken, border: `1px solid ${color.border}` }}>
        {money === 'pick' || !withSale || !plan || priceP === null ? (
          <span style={{ fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>{note ?? t('Pick a plan to see the bill.')}</span>
        ) : (
          <>
            {row(t('Plan price'), formatINR(priceP))}
            {feeP > 0 ? row(t('Joining fee'), formatINR(feeP)) : null}
            {discountP > 0 ? row(t('Discount'), `− ${formatINR(discountP)}`) : null}
            {row(t('Total to pay'), sale.totalP === null ? '—' : formatINR(sale.totalP), true)}
          </>
        )}
      </div>
      )}
      {(money === undefined || money === 'numbers') && withSale && plan && sale.live === null && sale.totalP !== null && sale.totalP > 0 ? (
        sale.upiWaiting ? (
          <BillLine tone="due" label={t('Waiting for UPI')} value={formatINR(paidP)} />
        ) : sale.balanceP !== null && sale.balanceP > 0 ? (
          <BillLine tone="due" label={paidP > 0 ? t('Paid {amount}, still due', { amount: formatINR(paidP) }) : t('Still due')} value={formatINR(sale.balanceP)} />
        ) : paidP > 0 ? (
          <BillLine tone="paid" label={t('Paid')} value={formatINR(paidP)} />
        ) : null
      ) : null}
    </aside>
  );
}

function BillLine({ tone, label, value }: { tone: 'paid' | 'due'; label: string; value: string }) {
  const ink = tone === 'paid' ? color.goodText : color.warning;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: space.sm, alignItems: 'center', padding: space.md, borderRadius: 12, border: `1px solid ${ink}`, fontFamily: font.body, fontSize: 13, fontWeight: 700, color: ink }}>
      <span>{label}</span>
      <span style={{ fontFamily: font.mono, fontSize: 18 }}>{value}</span>
    </div>
  );
}

/** One line of "Check and save": what was typed, and Change to go back to that step. */
export function CheckRow({ label, value, onChange, testId }: { label: string; value: ReactNode; onChange?: () => void; testId: string }) {
  return (
    <div data-testid={testId} style={{ display: 'flex', gap: space.md, alignItems: 'center', padding: `${space.sm}px ${space.md}px`, minHeight: 52, borderBottom: `1px solid ${color.border}` }}>
      <span style={{ flex: 1, minWidth: 0, fontFamily: font.body }}>
        <small style={{ display: 'block', fontSize: 12, color: color.inkSecondary, overflowWrap: 'anywhere' }}>{label}</small>
        <strong style={{ display: 'block', fontSize: 15, color: color.ink, overflowWrap: 'anywhere' }}>{value}</strong>
      </span>
      {onChange ? (
        <button
          type="button"
          onClick={onChange}
          data-testid={`r978-change-${testId.replace('r978-check-', '')}`}
          aria-label={t('Change {part}', { part: label })}
          style={{ background: 'none', border: 0, padding: 0, minHeight: 44, minWidth: 44, color: color.accentBright, fontFamily: font.body, fontSize: 14, cursor: 'pointer', textDecoration: 'underline' }}
        >
          {t('Change')}
        </button>
      ) : null}
    </div>
  );
}

/** A row of picture-less tiles that act as one choice (Paid by, Plan). */
export function ChoiceTiles({
  label,
  value,
  onChange,
  options,
  min = 96,
  arrows = true,
  testIdPrefix,
}: {
  /** False where another pick clears what is typed (Plan): an arrow key, for example to scroll, then changes nothing. */
  arrows?: boolean;
  /** Each tile's hidden test name is "tile-", this, then its value ("tile-sale-paid-by-upi"). */
  testIdPrefix: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string; line?: string | null; side?: string | null }[];
  min?: number;
}) {
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={arrows ? radioKeys : undefined} style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))`, gap: space.sm, marginTop: space.xs }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            data-testid={`tile-${testIdPrefix}${o.value}`}
            aria-checked={on}
            aria-label={o.label}
            onClick={() => onChange(o.value)}
            style={{
              appearance: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: space.sm,
              minHeight: 52,
              padding: `${space.sm}px ${space.md}px`,
              borderRadius: 12,
              border: `1.5px solid ${on ? color.accentBright : color.border}`,
              background: on ? color.accentSoft : color.surfaceSunken,
              color: color.ink,
              textAlign: 'left',
              cursor: 'pointer',
              fontFamily: font.body,
            }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: 'block', fontSize: 15 }}>{o.label}</strong>
              {o.line ? <small style={{ display: 'block', fontSize: 12, color: color.inkSecondary }}>{o.line}</small> : null}
            </span>
            {o.side ? <span style={{ fontFamily: font.mono, fontSize: 16, fontWeight: 700 }}>{o.side}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
