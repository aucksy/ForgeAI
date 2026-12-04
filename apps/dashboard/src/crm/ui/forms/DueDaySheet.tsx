/**
 * R-893 G5 (approved board, Money > Dues artboard, member page): "Change pay-by day" (or "Set pay-by day" on a plan
 * with none) for a plan with money still due. The same day box and quick chips as the sell sheet's "Due amount
 * reminder". The front desk may move a set day once, by up to 15 days; after that only the owner can (the rule line
 * says so; logic/feeDue.ts dueDayProblem, and the server's own check, supabase 0126). A new day ends any "Remind me
 * later" snooze, so the staff alert rings again on the new day.
 */

import { useState } from 'react';

import { useAuth, useRole } from '../../auth/AuthProvider';
import { takerOf } from '../../auth/permissions';
import { addDays } from '../../logic/dates';
import { DESK_MOVE_RULE, dueDayProblem, dueOnOf, PAY_BY_MAX_DAYS, weekdayDay } from '../../logic/feeDue';
import { formatINR } from '../../logic/money';
import { useCrm } from '../../store';
import type { Membership, Paise } from '../../types';
import { Button, ChipToggle, Sheet, color, font } from '../kit';
import { DayField } from '../DayField';

const QUICK: readonly (readonly [number, string])[] = [
  [3, 'In 3 days'],
  [7, 'In 7 days'],
  [15, 'In 15 days'],
];

export function DueDaySheet({
  membership,
  unpaidP,
  onClose,
  onSaved,
}: {
  membership: Membership;
  unpaidP: Paise;
  onClose: () => void;
  onSaved: (day: string) => void;
}) {
  const { today, setDueOn } = useCrm();
  const owner = useRole() === 'owner';
  const taker = takerOf(useAuth().session);
  const old = dueOnOf(membership);
  const [day, setDay] = useState(old && old >= today ? old : addDays(today, 7));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const problem = dueDayProblem(membership, day, today, owner);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      await setDueOn(membership.id, day, taker, owner);
      onSaved(day);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the pay-by day. Check the internet and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title={old ? 'Change pay-by day' : 'Set pay-by day'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            Save
          </Button>
        </>
      }
    >
      <div style={{ fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        {old
          ? `${membership.planName}: ${formatINR(unpaidP)} still due, now by ${weekdayDay(old)}.`
          : `${membership.planName}: ${formatINR(unpaidP)} still due, with no pay-by day yet.`}
      </div>
      <DayField
        label="Pay the rest by"
        value={day}
        min={today}
        max={addDays(today, PAY_BY_MAX_DAYS)}
        onChange={(v) => {
          setDay(v);
          setError(null);
        }}
        error={error}
        hint="Your staff get an alert in the admin app at 9:30 am on this day."
      />
      <ChipToggle
        label="Quick choice for the pay-by day"
        wrap // picture r893-05c (largest text): "In 15 days" was cut off at the edge
        value={QUICK.map(([n]) => addDays(today, n)).includes(day) ? day : ''}
        onChange={(v) => {
          setDay(v);
          setError(null);
        }}
        options={QUICK.map(([n, label]) => ({ value: addDays(today, n), label }))}
      />
      {!owner && <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>{DESK_MOVE_RULE}</div>}
    </Sheet>
  );
}
