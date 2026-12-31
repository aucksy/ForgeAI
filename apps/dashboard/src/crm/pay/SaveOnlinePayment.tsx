/**
 * R-950 B1 family (code review, 10 Dec 2026): the one-tap save under money that came in online but has no receipt yet
 * ("Paid online, receipt not made", and money for a renewal taken back or declined). Rules: saveOnline.ts.
 *   - a receipt with this payment's own id already exists (a reply was lost, or another desk saved it): "Saved as
 *     receipt N" and Clear this line, which only tells the server; never a second save;
 *   - the member has a plan with something due: "Save ₹X" (a picker when there are two or more), at most what is due;
 *     anything more is said, to give back;
 *   - nothing due, or no member known: nothing here (the card's own line says what to do first).
 * The button is locked while it saves, so a double tap is one save.
 */

import { useRef, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import { t } from '../lang/lang';
import { formatDay } from '../logic/dates';
import { formatINR } from '../logic/money';
import { useCrm } from '../store';
import { Button, ErrorBanner, Row, SelectField, color, font, space } from '../ui/kit';
import { claimReceipt, markRecorded, PayRefused, type PayRequest } from './payApi';
import { onlineReceipt, saveOptions, savedReceipt, settleOnline } from './saveOnline';

const SERVER = { claim: claimReceipt, recorded: markRecorded };

export function SaveOnlinePayment({ payKey, r, memberId, onDone }: { payKey: string; r: PayRequest; memberId: string | null; onDone: () => void }) {
  const { snapshot, today, recordPayment } = useCrm();
  const taker = takerOf(useAuth().session);
  const [busy, setBusy] = useState(false);
  // A double tap lands before the button is drawn as busy: this lock makes it one save (R-946's tap guard idea).
  const running = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const saved = savedReceipt(r, snapshot.payments);
  const opts = saved ? [] : saveOptions(r, memberId, snapshot.memberships, snapshot.payments);
  const [pickedId, setPickedId] = useState<string>('');
  const picked = opts.find((o) => o.membershipId === pickedId) ?? opts[0] ?? null;
  if (!saved && (!picked || !memberId)) return null;

  const run = async (): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (saved) {
        await settleOnline(payKey, r, saved.receiptNo, SERVER, saved.amountP);
      } else if (picked && memberId) {
        const payment = await recordPayment(onlineReceipt(r, picked, memberId, today, taker));
        await settleOnline(payKey, r, payment.receiptNo, SERVER, payment.amountP);
      }
      onDone();
    } catch (e) {
      console.warn('[pay] could not save an online payment', e instanceof Error ? e.message : e);
      // The store's own plain words (already saved, more than is due) are shown; a server code never is.
      setProblem(!(e instanceof PayRefused) && e instanceof Error && /already|saved|due/i.test(e.message) ? e.message : t('Could not save. Check the internet and try again.'));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: space.sm }}>
      {saved ? (
        <div style={{ fontFamily: font.body, fontSize: 13, color: color.goodText }}>{t('Saved as receipt {no}.', { no: saved.receiptNo })}</div>
      ) : null}
      {!saved && picked && opts.length > 1 ? (
        <SelectField
          label={t('Save it to')}
          value={picked.membershipId}
          onChange={setPickedId}
          options={opts.map((o) => ({ value: o.membershipId, label: t('{plan} from {day}, {due} due', { plan: o.planName, day: formatDay(o.startsOn), due: formatINR(o.unpaidP) }) }))}
        />
      ) : null}
      {!saved && picked && picked.extraP > 0 ? (
        <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
          {opts.length > 1 // R-1203: another plan has money due too
            ? t('Only {due} is due on this plan, so {extra} is extra. They also owe money on another plan, so do not give it back yet.', { due: formatINR(picked.saveP), extra: formatINR(picked.extraP) }) // member-words
            : t('Only {due} is due on this plan, so {extra} is extra: give it back to them.', { due: formatINR(picked.saveP), extra: formatINR(picked.extraP) })}
        </div>
      ) : null}
      <Row gap={space.sm} align="center">
        <Button
          variant={saved ? 'quiet' : 'primary'}
          disabled={busy}
          onClick={run}
          ariaLabel={saved ? t('Clear this line') : t('Save {amount} as a receipt', { amount: formatINR(picked ? picked.saveP : 0) })}
          data-testid="save-online-payment"
        >
          {busy ? t('Saving…') : saved ? t('Clear this line') : t('Save {amount}', { amount: formatINR(picked ? picked.saveP : 0) })}
        </Button>
      </Row>
      {problem ? <ErrorBanner>{problem}</ErrorBanner> : null}
    </div>
  );
}
