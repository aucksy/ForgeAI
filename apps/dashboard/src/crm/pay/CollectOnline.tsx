/**
 * F79 online payments (R-328): "Pay online" inside the desk's money sheets (Collect payment, Sell /
 * Renew) and a shop order's pay sheet.
 *
 *  1. UPI QR (works today, no server needed): the gym's own UPI ID with the amount, the member's first
 *     name and the plan in the note. The member scans it with any UPI app; the desk sees the money in its UPI app
 *     or sound box and taps the sheet's own "Save payment" (the sheet switches "Paid by" to UPI).
 *     Owner research: scanning works for every UPI ID; tapping a upi:// link with an amount is often
 *     refused for a personal UPI ID. So: QR first, the UPI ID to copy as the fallback.
 *  2. Payment link (when the gym connected Razorpay or Cashfree (or an older PayU or PhonePe) in Settings -> Payments):
 *     a QR of the company's payment page (UPI, cards, net banking), a link to copy or send on WhatsApp,
 *     and "Waiting for the payment…". While the sheet is open it asks every 4 seconds; when the company
 *     says paid, the receipt is saved by itself (onPaid) with the company's payment id. If the sheet is
 *     closed first, the receipt is made the next time the admin app checks, on any page (paidOnlineJob.tsx, R-775).
 *  3. "Send to their app" (server on, no company connected): a UPI-only request the member sees on My
 *     membership in the MettleUp app. The desk still taps Save payment when the money shows. SendToApp.tsx (R-1186)
 *     holds the button and its words: grey when the app cannot reach this member.
 * Test mode: every company link says "Test mode: no real money moves." until MettleUp switches live on, and a test
 * payment never becomes a receipt (payment sweep R-542: anyone can "pay" a test link with a test card).
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { useCan } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { isRealMoney } from '../logic/joinPay';
import { formatINR, type Paise } from '../logic/money';
import { upiPayLink, validUpiId } from '../logic/upiPay';
import { useCrm } from '../store';
import { Button, ErrorBanner, Pill, Row, color, font, space } from '../ui/kit';
import { navigate } from '../ui/router';
import { PayQr } from './PayQr';
import { CLAIM_MS, sweepSoon } from './paidOnlineJob';
import { checkRequest, claimReceipt, makeRequest, markRecorded, tenDigits, type PayRequest } from './payApi';
import { SendToApp, type SentReach } from './SendToApp';
import { linkProblem, payCaption, requestLine } from './payWords';
import { addShopPaid, shopPaidOf } from './shopPaid';
import { activeProvider, forgetFeeAsk, useDeskPay } from './useDeskPay';

const POLL_MS = 4000;

export interface CollectOnlineProps {
  amountP: Paise | null;
  /** shop: what the whole order costs (`amountP` is the rest when a part is paid online). */
  totalP?: Paise;
  kind: 'fee' | 'shop';
  /** fee: the gym's member id; shop: unused. */
  memberId?: string;
  /** fee: the membership id; shop: the order id. Null = not ready yet (a sale not saved). */
  payRef: string | null;
  label: string;
  /** What the payer's UPI app shows: "Rahul, Gold" or "Order 12". */
  note: string;
  memberName?: string;
  phone?: string | null;
  /** The QR is on screen, or a UPI request went to their app: the sheet switches "Paid by" to UPI. */
  onUpiShown?: () => void;
  /** R-1314: the amount went out (a payment link, or a request in the member's app), so closing the form loses nothing. */
  onAsked?: () => void;
  /** R-978 redesign: Paid by UPI in the step form shows the QR at once (no "Show UPI QR" tap). */
  autoUpi?: boolean;
  /** Paid online: save the receipt (method, amount, reference) and return its number. */
  onPaid?: (r: PayRequest) => Promise<string | null>;
  /** Show nothing at all (not even the owner's "add your UPI ID" hint) when there is no way to pay online. */
  quietWhenEmpty?: boolean;
}

type Shown = 'none' | 'upi' | 'link';

export function CollectOnline(p: CollectOnlineProps) {
  const { gym } = useCrm().snapshot;
  const canManage = useCan()('manageGym');
  const upiId = validUpiId(gym.upiId);
  const { state, key } = useDeskPay();
  const provider = activeProvider(state);
  const serverOn = state?.on === true;
  const [shown, setShown] = useState<Shown>(p.autoUpi && upiId ? 'upi' : 'none');
  const [req, setReq] = useState<PayRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [sentToApp, setSentToApp] = useState<SentReach | null>(null);
  const saving = useRef(false);
  const amountOk = p.amountP !== null && p.amountP >= 100;

  // A new amount or membership is a new payment: what was shown for the old one goes.
  useEffect(() => {
    setShown(p.autoUpi && upiId ? 'upi' : 'none');
    setReq(null);
    setError(null);
    setSentToApp(null);
  }, [p.amountP, p.payRef, p.autoUpi, upiId]);

  const record = useCallback(
    async (r: PayRequest) => {
      if (!key || !p.onPaid || saving.current) return;
      saving.current = true;
      try {
        const { token } = await claimReceipt(key, r.id);
        if (!token) return; // another desk is making this receipt
        // Payment sweep (R-542): a test-mode payment is never a receipt (anyone can "pay" a test link); the server is
        // told it is dealt with, so the receipts sweep does not offer it again.
        if (!isRealMoney(r)) {
          await markRecorded(key, r.id, { token, receiptNo: '' });
          return;
        }
        const receiptNo = await p.onPaid(r);
        await markRecorded(key, r.id, { token, receiptNo: receiptNo ?? '' });
      } catch (e) {
        console.warn('[pay] the receipt for an online payment was not saved here', e instanceof Error ? e.message : e);
        // R-775 (D-66): this desk still holds the payment for CLAIM_MS (5 minutes), so no sweep can make the
        // receipt before then: one more sweep just after, on whatever page is open; the 5-minute check covers the rest.
        sweepSoon(CLAIM_MS + 15_000);
        setError(t('The member paid online, but the receipt was not saved. The admin panel makes it by itself within 10 minutes if it stays open.'));
      } finally {
        saving.current = false;
      }
    },
    [key, p],
  );

  // While a link is on screen: ask every 4 seconds until it is paid, cancelled or ran out.
  useEffect(() => {
    if (!key || !req || req.status !== 'open') return;
    const id = window.setInterval(() => {
      checkRequest(key, req.id).then(
        (fresh) => {
          setReq(fresh);
          // R-1381: the order's card says "Paid online" at once.
          const paid = p.kind === 'shop' && p.payRef ? shopPaidOf(p.payRef, fresh) : null;
          if (paid) addShopPaid(key, [paid]);
          if (fresh.status === 'paid' && !fresh.recorded) void record(fresh);
        },
        (e) => console.warn('[pay] check failed; trying again', e instanceof Error ? e.message : e),
      );
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [key, req, record, p.kind, p.payRef]);

  if (!amountOk) return null;
  // R-1186: no box when it holds nothing for this person. Only the owner can add the UPI ID, so only the owner reads it.
  const canPayHere = Boolean(upiId) || Boolean(provider && p.payRef);
  if (!canPayHere && (p.quietWhenEmpty || !canManage)) return null;
  const canSendToApp = serverOn && !provider && p.kind === 'fee' && Boolean(p.payRef) && Boolean(upiId);
  const amount = p.amountP as Paise;
  const payee = gym.name;

  const showUpi = () => {
    setShown('upi');
    p.onUpiShown?.();
  };

  const makeLink = async (online: boolean, reach: SentReach = 'maybe') => {
    if (!key || !p.payRef) return;
    setBusy(true);
    setError(null);
    try {
      const made = await makeRequest(key, {
        kind: p.kind,
        memberId: p.memberId,
        ref: p.payRef,
        amountP: amount,
        ...(p.totalP ? { totalP: p.totalP } : {}),
        label: p.label,
        note: p.note,
        upiId: upiId,
        payee,
        name: p.memberName,
        phone: tenDigits(p.phone),
        online,
      });
      // R-1199: an old note ("close the request of this plan") must not close this new request.
      forgetFeeAsk(gym.gymId, p.kind, p.payRef);
      if (made.shopPaid) {
        // R-1381: this order has online money that this desk did not know. The card says it, and asks only for what is left.
        addShopPaid(key, made.shopPaid);
        return;
      }
      setReq(made.request);
      if (!online || made.request.url) p.onAsked?.();
      if (online) {
        // R-1398: no link, no link view: both buttons stay, as the line below says.
        if (made.request.url) {
          setShown('link');
        } else {
          setShown('none'); // also when an old link was on screen
          setError(
            made.linkError === 'NEEDS_PHONE'
              ? t('{name} needs the member’s mobile number for a payment link. Add it to the member, or show the UPI QR.', { name: provider?.name ?? '' })
              : t('The payment link could not be made just now. Show the UPI QR instead, or try again.'),
          );
        }
      } else {
        setSentToApp(reach);
        // They pay this request by UPI: "Paid by" says so, or the receipt would say cash.
        p.onUpiShown?.();
      }
      if (made.request.status === 'paid' && !made.request.recorded) void record(made.request);
    } catch (e) {
      setError(linkProblem(e, !online));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch (e) {
      console.warn('[pay] copy refused by the browser', e);
      setCopied(null);
    }
  };

  const linkReady = shown === 'link' && req?.url;
  const waText = req?.url
    ? t('{payee}: please pay {amount} for {label}. Pay here: {url}', { payee, amount: formatINR(amount), label: p.label, url: req.url })
    : '';
  const wa = req?.url ? `https://wa.me/${tenDigits(p.phone) ? `91${tenDigits(p.phone)}` : ''}?text=${encodeURIComponent(waText)}` : '';

  return (
    <div
      style={{
        marginTop: space.md,
        padding: space.md,
        borderRadius: 14,
        border: `1px solid ${color.border}`,
        background: color.surface,
        display: 'grid',
        gap: space.sm,
      }}
    >
      <Row gap={space.sm} align="center">
        <span style={{ flex: 1, fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>{t('Pay online')}</span>
        {provider?.connection?.testMode && shown === 'link' && <Pill tone="warn">{t('Test mode')}</Pill>}
      </Row>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {(shown === 'none' || (canSendToApp && sentToApp)) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
          {shown === 'none' && upiId && (
            <Button variant="ghost" onClick={showUpi}>
              {t('Show UPI QR for {amount}', { amount: formatINR(amount) })}
            </Button>
          )}
          {shown === 'none' && provider && p.payRef && (
            <Button variant="ghost" disabled={busy} needsInternet onClick={() => makeLink(true)}>
              {busy ? t('Making the link…') : t('Make a payment link')}
            </Button>
          )}
          {canSendToApp && (
            <SendToApp memberId={p.memberId} memberName={p.memberName} busy={busy} sent={sentToApp} onSend={(reach) => void makeLink(false, reach)} />
          )}
        </div>
      )}

      {shown === 'none' && !upiId && canManage && (
        <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
          {t('Add your gym’s UPI ID in Settings to show a UPI QR here.')}{' '}
          <button type="button" onClick={() => navigate('/settings/payments')} style={linkStyle}>
            {t('Open payments')}
          </button>
        </p>
      )}

      {shown === 'upi' && upiId && (
        <div style={{ display: 'grid', justifyItems: 'center', gap: space.sm, textAlign: 'center' }}>
          <div style={{ fontFamily: font.display, fontSize: 18, fontWeight: 700, color: color.ink }}>{payCaption(amount, payee)}</div>
          <PayQr text={upiPayLink({ upiId, payee, amountP: amount, note: p.note })} label={t('UPI QR code to pay {amount}', { amount: formatINR(amount) })} />
          <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
            {t('Scan with any UPI app: Google Pay, PhonePe, Paytm or BHIM.')}
          </div>
          <Row gap={space.sm} align="center">
            <span style={{ fontFamily: font.mono, fontSize: 14, color: color.ink }}>{upiId}</span>
            <Button variant="quiet" onClick={() => copy(upiId, 'upi')}>
              {copied === 'upi' ? t('Copied') : t('Copy UPI ID')}
            </Button>
          </Row>
          <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkMuted }}>
            {t('When the money shows in your UPI app or sound box, tap Save payment.')}
          </div>
          <Button variant="quiet" onClick={() => setShown('none')}>
            {t('Hide QR')}
          </Button>
        </div>
      )}

      {linkReady && req && (
        <div style={{ display: 'grid', justifyItems: 'center', gap: space.sm, textAlign: 'center' }}>
          <div style={{ fontFamily: font.display, fontSize: 18, fontWeight: 700, color: color.ink }}>{payCaption(amount, payee)}</div>
          {req.status === 'open' && <PayQr text={req.url as string} label={t('QR code of the payment link for {amount}', { amount: formatINR(amount) })} />}
          {req.status === 'open' && (
            <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
              {t('Scan with the phone camera to pay by UPI, card or net banking on {name}.', { name: req.providerName ?? '' })}
            </div>
          )}
          {req.testMode && (
            <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color: color.warning }}>{t('Test mode: no real money moves.')}</div>
          )}
          <div
            role="status"
            style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: req.status === 'paid' ? color.goodText : req.failed ? color.warning : color.ink }}
          >
            {requestLine(req)}
            {req.status === 'paid' && !isRealMoney(req)
              ? ` ${t('Test mode: no real money came in, so no receipt was saved.')}`
              : req.status === 'paid' && req.recorded
                ? ` ${t('Receipt saved.')}`
                : ''}
          </div>
          {req.status === 'open' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' }}>
              <Button variant="quiet" onClick={() => copy(req.url as string, 'link')}>
                {copied === 'link' ? t('Copied') : t('Copy link')}
              </Button>
              <Button variant="quiet" onClick={() => window.open(wa, '_blank', 'noopener')}>
                {t('Send on WhatsApp')}
              </Button>
            </div>
          )}
          {(req.status === 'expired' || req.status === 'cancelled') && (
            <Button variant="ghost" disabled={busy} onClick={() => makeLink(true)}>
              {t('Make a payment link')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

const linkStyle = {
  background: 'none',
  border: 'none',
  padding: 0,
  font: 'inherit',
  color: color.accentBright,
  textDecoration: 'underline',
  cursor: 'pointer',
} as const;
