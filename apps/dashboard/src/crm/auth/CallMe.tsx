/**
 * R-1194: way 3 of "Other ways back in": a button, then four boxes, then "We got your request". HQ shows the request at once.
 * Not a <form>: it stands inside the form of "Forgot your PIN?", so Enter in a box is caught here (else that form would
 * start a WhatsApp message).
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { mobileInput } from '@forgeai/theme';

import { t } from '../lang/lang';
import { Button, ErrorBanner, SelectField, TextField, color, font, radius, space } from '../ui/kit';
import { CALL_ME_WORDS as W, CALL_TIMES, callAskErrors, sendCallAsk, type CallTime } from './callAsk';

const line = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink } as const;

export function CallMe({ startPhone }: { startPhone: string }) {
  const [step, setStep] = useState<'closed' | 'open' | 'sent'>('closed');
  const [gym, setGym] = useState('');
  const [phone, setPhone] = useState(startPhone);
  const [other, setOther] = useState('');
  const [when, setWhen] = useState<CallTime>('any');
  const [errors, setErrors] = useState<ReturnType<typeof callAskErrors>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const top = useRef<HTMLDivElement>(null);
  // The page is long on a phone: the boxes, and then the answer, come on the screen by themselves.
  useEffect(() => {
    if (step !== 'closed') top.current?.scrollIntoView({ block: 'center' });
  }, [step]);

  const send = async () => {
    if (sending.current) return;
    const ask = { gym: gym.trim(), phone, other, when };
    const wrong = callAskErrors(ask);
    setErrors(wrong);
    setFailed(null);
    if (Object.keys(wrong).length > 0) return;
    sending.current = true;
    setBusy(true);
    const problem = await sendCallAsk(ask);
    sending.current = false;
    setBusy(false);
    setFailed(problem);
    if (!problem) setStep('sent');
  };
  const onEnter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    void send();
  };

  if (step === 'sent') {
    return (
      <div ref={top} role="status" data-testid="call-me-sent" style={{ display: 'grid', gap: space.xs, padding: space.md, borderRadius: radius.md, border: `1px solid ${color.good}`, background: color.surface }}>
        <p style={{ ...line, fontWeight: 700 }}>
          <span aria-hidden style={{ color: color.goodText }}>
            ✓{' '}
          </span>
          {t(W.sent)}
        </p>
        <p style={line}>{t(W.sentWhen, { when: t(CALL_TIMES.find((o) => o.value === when)!.label) })}</p>
        <p style={line}>{t(W.sentNext)}</p>
        <p style={line}>{t(W.sentPin)}</p>
      </div>
    );
  }
  if (step === 'closed') {
    return (
      <Button
        full
        wrap
        variant="ghost"
        data-testid="call-me-open"
        onClick={() => {
          // The number typed on the page since then.
          if (!phone) setPhone(startPhone);
          setStep('open');
        }}
      >
        {t(W.open)}
      </Button>
    );
  }
  return (
    <div ref={top} role="group" aria-label={t(W.open)} data-testid="call-me" onKeyDown={onEnter}>
      <p style={{ ...line, fontWeight: 700, marginBottom: space.sm }}>{t(W.open)}</p>
      <TextField label={t(W.gym)} value={gym} onChange={setGym} error={errors.gym ? t(errors.gym) : null} autoFocus />
      <TextField label={t(W.phone)} prefix="+91" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(v) => setPhone(mobileInput(phone, v))} placeholder="98290 12345" error={errors.phone ? t(errors.phone) : null} />
      <SelectField label={t(W.when)} value={when} onChange={(v) => setWhen(v as CallTime)} options={CALL_TIMES.map((o) => ({ value: o.value, label: t(o.label) }))} />
      <TextField label={t(W.other)} prefix="+91" inputMode="tel" value={other} onChange={(v) => setOther(mobileInput(other, v))} error={errors.other ? t(errors.other) : null} />
      {failed && (
        <div style={{ marginTop: space.md }}>
          <ErrorBanner>{failed}</ErrorBanner>
        </div>
      )}
      <div style={{ display: 'grid', gap: space.sm, marginTop: space.md }}>
        <Button full disabled={busy} data-testid="call-me-send" onClick={() => void send()}>
          {busy ? t(W.sending) : t(W.send)}
        </Button>
        <Button full variant="quiet" data-testid="call-me-cancel" disabled={busy} onClick={() => setStep('closed')}>
          {t(W.cancel)}
        </Button>
      </div>
    </div>
  );
}
