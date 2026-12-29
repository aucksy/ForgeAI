/**
 * Membership plans — the gym's price list.
 *
 * Editing a plan never rewrites history: memberships snapshot their name and price
 * at the moment of sale, so raising prices tomorrow leaves every receipt printed
 * today exactly as it was. Retiring a plan hides it from the sell flow without
 * touching the members who are on it.
 */

import { useMemo, useRef, useState } from 'react';

import { useCan } from '../../auth/AuthProvider';
import { useCrm } from '../../store';
import { formatDay } from '../../logic/dates';
import { gstAppliesTo } from '../../logic/gst';
import { computeEndDate } from '../../logic/membership';
import { formatINR, parseCount, parseRupeeInput } from '../../logic/money';
import { durationLabel } from '../../logic/planLength';
import { starterPlans } from '../../data/demo';
import { t } from '../../lang/lang';
import { planEditPatch } from '../../logic/ownChanges';
import { cleanTrainer, isPtPlan, PT_MAX_SESSIONS, ptPlanLine } from '../../logic/pt';
import type { DurationUnit, Plan, PlanDraft } from '../../types';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Grid,
  PageHeader,
  Pill,
  Row,
  SelectField,
  Sheet,
  TextField,
  color,
  font,
  space,
  useIsCompact,
} from '../kit';

export function PlansScreen() {
  const { snapshot, today, createPlan } = useCrm();
  // Staff (front desk) reads the price list to sell from; only an owner adds or edits plans.
  const canEdit = useCan()('editPlans');
  const [editing, setEditing] = useState<Plan | null>(null);
  const [adding, setAdding] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plans = useMemo(
    () => [...snapshot.plans].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [snapshot.plans],
  );

  /**
   * Five sequential writes, each yielding through a full reload and re-render —
   * so without a guard the button stays clickable and a double-click produces ten
   * plans with duplicate names that can only be retired, never deleted.
   */
  const addStarterPlans = async () => {
    if (seeding) return;
    setSeeding(true);
    setError(null);
    try {
      for (const p of starterPlans(today)) {
        await createPlan({
          name: p.name,
          durationUnit: p.durationUnit,
          durationCount: p.durationCount,
          priceP: p.priceP,
          joiningFeeP: p.joiningFeeP,
          description: p.description,
          active: p.active,
          sortOrder: p.sortOrder,
        });
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? `${e.message} ${t('Some plans may already be added. Check the list.')}`
          : t('Could not add the starter plans. Please try again.'),
      );
    } finally {
      setSeeding(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t('Plans')}
        subtitle={t('What you sell, and for how much')}
        actions={canEdit ? <Button needsInternet onClick={() => setAdding(true)}>{t('+ Add plan')}</Button> : undefined}
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {plans.length === 0 ? (
        <Card>
          <EmptyState
            title={t('No plans yet')}
            body={
              canEdit
                ? t('Add your own, or start from a typical Indian gym price list and edit the numbers.')
                : t('Ask your gym owner to add the plans you sell.')
            }
            action={
              canEdit && (
              <Row gap={space.sm}>
                <Button needsInternet onClick={() => setAdding(true)}>{t('+ Add plan')}</Button>
                <Button variant="ghost" needsInternet onClick={addStarterPlans} disabled={seeding}>
                  {seeding ? t('Adding…') : t('Use a starter price list')}
                </Button>
              </Row>
              )
            }
          />
        </Card>
      ) : (
        // One price list, one row per plan. As cards, five plans left two on the
        // second row beside an empty slot — and a gym can have any number of plans,
        // so any card count orphans somewhere. A list has no last row to be short.
        <Card pad={0}>
          {plans.map((plan, i) => (
            <PlanRow
              key={plan.id}
              plan={plan}
              today={today}
              first={i === 0}
              onEdit={canEdit ? () => setEditing(plan) : undefined}
            />
          ))}
        </Card>
      )}

      {(adding || editing) && (
        <PlanSheet
          editing={editing ?? undefined}
          nextSortOrder={plans.length + 1}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function PlanRow({
  plan,
  today,
  first,
  onEdit,
}: {
  plan: Plan;
  today: string;
  first: boolean;
  /** Owners only: absent for Staff, and the Edit button is not drawn. */
  onEdit?: () => void;
}) {
  const compact = useIsCompact();
  const sample = computeEndDate(today, plan.durationUnit, plan.durationCount);

  const name = (
    <div style={{ minWidth: 0 }}>
      <Row gap={space.sm}>
        <span style={{ fontFamily: font.display, fontSize: 16, fontWeight: 700, color: color.ink }}>{plan.name}</span>
        {!plan.active && <Pill tone="muted">{t('Not for sale')}</Pill>}
      </Row>
      {ptPlanLine(plan) && (
        <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, color: color.accentBright, marginTop: 2, overflowWrap: 'anywhere' }}>
          {ptPlanLine(plan)}
        </div>
      )}
      {plan.description && (
        <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary, marginTop: 2 }}>
          {plan.description}
        </div>
      )}
    </div>
  );
  const price = (
    <div style={{ fontFamily: font.mono, fontSize: 22, fontWeight: 700, color: color.accentBright, whiteSpace: 'nowrap' }}>
      {formatINR(plan.priceP)}
    </div>
  );
  const terms = (
    <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
      {durationLabel(plan.durationUnit, plan.durationCount)}
      <div style={{ color: color.inkMuted, fontSize: 12, marginTop: 2 }}>
        {plan.joiningFeeP > 0
          ? t('+ {amount} joining fee', { amount: formatINR(plan.joiningFeeP) })
          : t('No joining fee')}
      </div>
    </div>
  );
  const runs = (
    <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
      {t('Sold today, runs until')}
      <div style={{ color: color.inkSecondary, fontSize: 13, marginTop: 2 }}>{formatDay(sample)}</div>
    </div>
  );
  const edit = onEdit ? (
    <Button variant="ghost" needsInternet onClick={onEdit} ariaLabel={t('Edit {name}', { name: plan.name })}>
      {t('Edit')}
    </Button>
  ) : null;

  const shell: React.CSSProperties = {
    padding: `${space.lg}px ${space.xl}px`,
    borderTop: first ? 'none' : `1px solid ${color.border}`,
  };

  if (compact) {
    return (
      <div style={{ ...shell, display: 'grid', gap: space.md }}>
        <Row gap={space.md} wrap={false} align="flex-start">
          <div style={{ flex: 1, minWidth: 0 }}>{name}</div>
          {price}
        </Row>
        <Row gap={space.md} wrap={false} align="center">
          <div style={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: space.md }}>
            {terms}
            {runs}
          </div>
          {edit}
        </Row>
      </div>
    );
  }

  return (
    <div
      style={{
        ...shell,
        display: 'grid',
        // No Edit column for Staff: an empty fifth column would still add a gap at the right.
        gridTemplateColumns: `minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.2fr)${edit ? ' auto' : ''}`,
        gap: space.lg,
        alignItems: 'center',
      }}
    >
      {name}
      {price}
      {terms}
      {runs}
      {edit}
    </div>
  );
}

function PlanSheet({
  editing,
  nextSortOrder,
  onClose,
}: {
  editing?: Plan;
  nextSortOrder: number;
  onClose: () => void;
}) {
  const { snapshot, createPlan, updatePlan } = useCrm();
  const [name, setName] = useState(editing?.name ?? '');
  const [unit, setUnit] = useState<DurationUnit>(editing?.durationUnit ?? 'month');
  const [count, setCount] = useState(String(editing?.durationCount ?? 1));
  const [price, setPrice] = useState(editing ? String(editing.priceP / 100) : '');
  const [joining, setJoining] = useState(editing ? String(editing.joiningFeeP / 100) : '0');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [active, setActive] = useState(editing ? editing.active : true);
  // PT plan (15 Oct 2026): a pack of sessions, maybe with a named trainer (logic/pt.ts).
  const [pt, setPt] = useState(editing ? isPtPlan(editing) : false);
  const [sessions, setSessions] = useState(editing && isPtPlan(editing) ? String(editing.ptSessions) : '12');
  const [trainer, setTrainer] = useState(editing?.trainer ?? '');
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // R-1204: the details an earlier tap on "Save plan" sent from this open form (planEditPatch).
  const tried = useRef<(keyof PlanDraft)[]>([]);

  const submit = async () => {
    const trimmed = name.trim();
    // UAT A-27 (30 Oct 2026): every other form puts the error under the box that is wrong.
    if (trimmed.length < 2) return setNameError(t('Give the plan a name.'));
    setNameError(null);

    // Strict: `Number('0x10')` is 16 and `Number('1e2')` is 100 — the same trap
    // `parseRupeeInput` two lines below already guards against.
    const countNum = parseCount(count, 1, 120);
    if (countNum === null) {
      return setError(
        t('Duration must be a whole number between 1 and 120.'),
      );
    }

    const priceP = parseRupeeInput(price);
    if (priceP === null) return setError(t('The price looks wrong. Type it again.'));

    const joiningFeeP = joining.trim() === '' ? 0 : parseRupeeInput(joining);
    if (joiningFeeP === null) return setError(t('The joining fee looks wrong. Type it again.'));

    const ptSessions = pt ? parseCount(sessions, 1, PT_MAX_SESSIONS) : null;
    if (pt && ptSessions === null) {
      return setError(
        t('PT sessions must be a whole number between 1 and {max}.', { max: PT_MAX_SESSIONS }),
      );
    }

    const draft: PlanDraft = {
      name: trimmed,
      durationUnit: unit,
      durationCount: countNum,
      priceP,
      joiningFeeP,
      description: description.trim() || null,
      active,
      sortOrder: editing?.sortOrder ?? nextSortOrder,
      ptSessions,
      trainer: pt ? cleanTrainer(trainer) : null,
    };

    setSaving(true);
    setError(null);
    try {
      if (editing) {
        // owner-forms-own-fields (R-1204): a save sends only what this person changed (`editing` is the plan as it was
        // when the form opened). Nothing changed: nothing is sent.
        const patch = planEditPatch(editing, draft, tried.current);
        tried.current = Object.keys(patch) as (keyof PlanDraft)[];
        if (Object.keys(patch).length > 0) await updatePlan(editing.id, patch);
      } else await createPlan(draft);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not save this plan. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title={editing ? t('Edit plan') : t('Add plan')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? t('Saving…') : t('Save plan')}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}

      {editing && (
        <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
          {t('A new price is used only for new sales. Memberships already sold keep their old price.')}
        </p>
      )}

      <TextField label={t('Plan name')} value={name} onChange={(v) => { setName(v); setNameError(null); }} placeholder="Quarterly" autoFocus error={nameError} />

      <Grid min={200}>
        <TextField label={t('Duration')} value={count} onChange={setCount} inputMode="numeric" />
        <SelectField
          label={t('Unit')}
          value={unit}
          onChange={(v) => setUnit(v as DurationUnit)}
          options={[
            { value: 'month', label: t('Months') },
            { value: 'day', label: t('Days') },
          ]}
        />
      </Grid>

      <Grid min={200}>
        <TextField
          label={t('Price (₹)')}
          value={price}
          onChange={setPrice}
          inputMode="decimal"
          placeholder="3000"
          hint={gstAppliesTo(snapshot.gym.gstin) ? t('GST is inside this price. Your receipts show it.') : undefined}
        />
        <TextField
          label={t('Joining fee (₹)')}
          value={joining}
          onChange={setJoining}
          inputMode="decimal"
          hint={t('Charged once, on a member’s first plan.')}
        />
      </Grid>

      <PtSwitch on={pt} onChange={setPt} />
      {pt && (
        <Grid min={200}>
          <TextField
            label={t('PT sessions')}
            value={sessions}
            onChange={setSessions}
            inputMode="numeric"
            placeholder="12"
            hint={t('How many sessions this plan includes.')}
          />
          <TextField
            label={t('Trainer (optional)')}
            value={trainer}
            onChange={setTrainer}
            placeholder="Rohit"
          />
        </Grid>
      )}

      <TextField label={t('Description (optional)')} value={description} onChange={setDescription} multiline />

      <SelectField
        label={t('For sale?')}
        value={active ? 'active' : 'retired'}
        onChange={(v) => setActive(v === 'active')}
        options={[
          { value: 'active', label: t('For sale') },
          { value: 'retired', label: t('Not for sale (hidden when selling)') },
        ]}
      />
    </Sheet>
  );
}

/**
 * "PT plan" on or off. A real checkbox with role="switch", inside its label, so the whole row is
 * one 44 px tap target and a screen reader says "PT plan, switch, on".
 */
function PtSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: space.md,
        minHeight: 44,
        marginTop: space.md,
        padding: `${space.sm}px ${space.md}px`,
        borderRadius: 12,
        border: `1px solid ${on ? color.accent : color.border}`,
        background: on ? color.accentSoft : color.surfaceSunken,
        cursor: 'pointer',
      }}
    >
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: 20, height: 20, margin: 0, accentColor: color.accent, flexShrink: 0 }}
      />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>
          {t('PT plan')}
        </span>
        <span style={{ display: 'block', fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>
          {t('Personal training with a set number of sessions. Sold on top of their gym plan.')}
        </span>
      </span>
    </label>
  );
}
