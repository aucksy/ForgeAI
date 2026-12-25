/**
 * F314: "Family discount" on Plans, under the price list. The owner sets one discount for all gym plans (off, a percent
 * or rupees); the front desk reads the number here and gives it when it sells a plan (ui/forms/FamilyPick.tsx).
 * The rules are in logic/familyDiscount.ts. A save sends only this one setting.
 */

import { useEffect, useState } from 'react';

import { useCan } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { checkFamilyDiscount, familyBox, familyDiscountOf, familyExample, familyRateWords, plansBelow, type FamilyDiscount } from '../logic/familyDiscount';
import { formatINR } from '../logic/money';
import { useCrm } from '../store';
import { Button, Card, ChipToggle, ErrorBanner, SectionTitle, TextField, Toast, color, font, space } from './kit';

type Unit = 'off' | '%' | '₹';
interface Box {
  unit: Unit;
  text: string;
}

const quiet = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary, overflowWrap: 'anywhere' } as const;
const amber = { ...quiet, marginTop: space.md, color: color.warning } as const;

/** What the box shows for a saved value. */
function boxOf(d: FamilyDiscount | null): Box {
  if (d === null) return { unit: 'off', text: '' };
  const b = familyBox(d);
  return { unit: b.percent ? '%' : '₹', text: b.text };
}

export function FamilyDiscountCard() {
  const { snapshot, updateGym } = useCrm();
  const canEdit = useCan()('editPlans');
  const saved = familyDiscountOf(snapshot.gym);
  const savedBox = boxOf(saved);
  // Null = nothing is typed here, so the box follows the saved value, also one from another device.
  const [draft, setDraft] = useState<Box | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** He switched off or changed a number that was on: a family message set for later still has the old one. */
  const [oldMessage, setOldMessage] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  if (!canEdit) {
    if (saved === null) return null;
    return (
      <Card style={{ marginTop: space.lg }}>
        <p style={quiet}>{t('Family discount: {rate} off the plan price. Not for the joining fee or a PT plan.', { rate: familyRateWords(saved) })}</p>
      </Card>
    );
  }

  const box = draft ?? savedBox;
  const edit = (next: Box) => {
    setDraft(next.unit === savedBox.unit && next.text === savedBox.text ? null : next);
    setError(null);
    setFailed(null);
  };
  const pickUnit = (unit: Unit) => {
    if (unit !== box.unit) edit({ unit, text: unit === savedBox.unit ? savedBox.text : '' });
  };

  const save = async () => {
    if (busy) return;
    const c = checkFamilyDiscount(box.unit, box.text);
    if (!c.ok) {
      setError(c.message);
      return;
    }
    const before = saved === null ? null : familyRateWords(saved);
    const after = c.value === null ? null : familyRateWords(c.value);
    setError(null);
    setFailed(null);
    setBusy(true);
    try {
      await updateGym({ familyDiscount: c.value });
      setDraft(null);
      if (before !== null && before !== after) setOldMessage(true);
      setToast(after === null ? t('Saved. The family discount is off.') : t('Saved. The family discount is {rate} off.', { rate: after }));
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('Could not save. Check your internet and try again.'));
    } finally {
      setBusy(false);
    }
  };

  // What the owner has in the box now, so he sees the prices before he saves. A number that cannot be used says nothing.
  const typed = checkFamilyDiscount(box.unit, box.text);
  const now = typed.ok ? typed.value : null;
  const below = plansBelow(now, snapshot.plans);
  const example = familyExample(now, snapshot.plans);

  return (
    <Card style={{ marginTop: space.lg }}>
      <div data-testid="family-card">
        <SectionTitle>{t('Family discount')}</SectionTitle>
        <p style={quiet}>
          {t('Set one discount for families. When the front desk sells a plan, they tap “Family discount” and pick the family member. The discount is then filled in.')}
        </p>
        <div style={{ marginTop: space.lg }}>
          <ChipToggle
            label={t('Family discount')}
            value={box.unit}
            onChange={(v) => pickUnit(v as Unit)}
            options={[
              { value: 'off', label: t('Off') },
              { value: '%', label: '%' },
              { value: '₹', label: '₹' },
            ]}
          />
        </div>
        {box.unit !== 'off' && (
          <div style={{ maxWidth: 360 }}>
            <TextField
              label={box.unit === '%' ? t('Percent off the plan price') : t('Rupees off the plan price')}
              value={box.text}
              onChange={(text) => edit({ unit: box.unit, text })}
              inputMode="numeric"
              error={error}
              hint={t('It is not taken off the joining fee or a PT plan.')}
            />
            {example && (
              <p data-testid="family-example" style={{ ...quiet, marginTop: space.sm, color: color.ink }}>
                {t('{plan}: {from} becomes {to}.', { plan: example.plan, from: formatINR(example.fromP), to: formatINR(example.toP) })}
              </p>
            )}
          </div>
        )}
        {below.length === 1 && (
          <p style={amber}>
            {t('“{plan}” costs less than this discount. The front desk cannot use the family discount for it.', { plan: below[0]!.name })}
          </p>
        )}
        {below.length > 1 && (
          <p style={amber}>
            {t('{n} plans cost less than this discount. The front desk cannot use the family discount for them.', { n: below.length })}
          </p>
        )}
        {failed && (
          <div style={{ marginTop: space.md }}>
            <ErrorBanner>{failed}</ErrorBanner>
          </div>
        )}
        <div style={{ marginTop: space.md }}>
          <Button data-testid="family-save" needsInternet disabled={busy || draft === null} onClick={save}>
            {t('Save family discount')}
          </Button>
        </div>
        {oldMessage && (
          <p style={amber}>
            {t('If a family message is set to go out later, it still shows the old discount. Cancel it in “Messages & offers”.')}
          </p>
        )}
      </div>
      {toast && <Toast message={toast} />}
    </Card>
  );
}
