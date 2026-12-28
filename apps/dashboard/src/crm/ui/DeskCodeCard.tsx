/**
 * "MettleUp’s WhatsApp is not working now" on Today (R-1403, plan desk-types-the-code): while WhatsApp is down, the owner or the
 * front desk (every staff person) confirms a new member's number with the 6-digit code from the member's own phone. The server says if the
 * card may show (closed as built); this try-out asks once when Today opens (the build reads GET /api/switches). Words and calls: logic/deskCode.ts.
 */
import { useEffect, useState } from 'react';

import { t } from '../lang/lang';
import { DESK_CODE_ERRORS, DESK_CODE_WORDS as W, confirmDeskCode, deskCodeInput, deskCodeOpen, type DeskPerson } from '../logic/deskCode';
import { useShop } from '../shop/ShopProvider';
import { Button, Card, SectionTitle, TextField, color, font, space, useIsCompact } from './kit';
import { navigate } from './router';

const text = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary, overflowWrap: 'anywhere' } as const;

export function DeskCodeCard() {
  const key = useShop().cloud?.ownerKey ?? null;
  const compact = useIsCompact();
  const may = key != null;
  const [open, setOpen] = useState(false);
  // The form opens with a tap, so the day's buttons under the card stay in view while WhatsApp is down.
  const [form, setForm] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<DeskPerson[]>([]);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!may) return undefined;
    let live = true;
    void deskCodeOpen().then((on) => live && setOpen(on));
    return () => {
      live = false;
    };
  }, [may]);

  if (!may || !open || !key) return null;

  const clean = deskCodeInput(phone, code);
  const changed = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
    setPeople([]);
  };
  const verify = async (person?: string) => {
    setTried(true);
    if (!clean.phone || !clean.code || busy) return;
    setBusy(true);
    setError(null);
    const a = await confirmDeskCode(key, clean.phone, clean.code, person);
    setBusy(false);
    setPeople(a.ok ? [] : a.people);
    if (a.ok) setDone(a.name);
    else if (a.error !== 'WHO') setError(a.error);
  };
  const again = () => {
    setDone(null);
    setError(null);
    setPeople([]);
    setPhone('');
    setCode('');
    setTried(false);
  };

  const fold = () => {
    again();
    setForm(false);
  };
  const row = { display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg } as const;
  const notOnList = error === 'NOT_ON_LIST';

  return (
    <div data-testid="desk-code-card">
      <Card pad={space.lg} style={{ marginBottom: space.lg, borderColor: done === null ? color.warning : color.border }}>
        <SectionTitle>{done === null ? t(W.title) : t(W.doneTitle, { name: done })}</SectionTitle>
        {done !== null ? (
          <>
            <p role="status" data-testid="desk-code-done" style={text}>
              {t(W.done)}
            </p>
            <div style={row}>
              <Button full={compact} onClick={fold} data-testid="desk-code-finish">
                {t(W.finish)}
              </Button>
              <Button variant="ghost" full={compact} onClick={again} data-testid="desk-code-another">
                {t(W.another)}
              </Button>
            </div>
          </>
        ) : !form ? (
          <>
            <p style={text}>{t(W.text)}</p>
            <div style={row}>
              <Button full={compact} onClick={() => setForm(true)} data-testid="desk-code-start">
                {t(W.start)}
              </Button>
            </div>
          </>
        ) : people.length > 0 ? (
          <div data-testid="desk-code-who">
            <p style={{ ...text, fontWeight: 600, color: color.ink }}>{t(W.who)}</p>
            <div style={row}>
              {people.map((p) => (
                <Button key={p.id} variant="ghost" full={compact} wrap disabled={busy} needsInternet onClick={() => verify(p.id)} data-testid="desk-code-person">
                  {p.name}
                </Button>
              ))}
              <Button variant="quiet" full={compact} onClick={() => setPeople([])} data-testid="desk-code-back">
                {t(W.back)}
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <p style={text}>{t(W.ask)}</p>
            <div style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : '260px 260px', columnGap: space.lg }}>
              <TextField label={t(W.phone)} prefix="+91" value={phone} onChange={changed(setPhone)} inputMode="tel" error={tried && !clean.phone ? t(W.badPhone) : null} />
              <TextField label={t(W.code)} value={code} onChange={changed(setCode)} inputMode="numeric" error={tried && !clean.code ? t(W.badCode) : null} hint={t(W.codeHint)} />
            </div>
            {error ? (
              <p role="alert" data-testid="desk-code-error" style={{ ...text, marginTop: space.md, fontWeight: 600, color: color.criticalText }}>
                {t(DESK_CODE_ERRORS[error] ?? DESK_CODE_ERRORS.FAILED!)}
              </p>
            ) : null}
            <div style={row}>
              {/* Not on the list: "Verify member" can only fail again, so the way on is the strong button until the number changes. */}
              {notOnList ? (
                <Button full={compact} onClick={() => navigate('/members')} data-testid="desk-code-add">
                  {t('Add member')}
                </Button>
              ) : null}
              <Button type="submit" variant={notOnList ? 'ghost' : 'primary'} full={compact} disabled={busy} needsInternet data-testid="desk-code-confirm">
                {t(busy ? W.busy : W.button)}
              </Button>
              <Button variant="quiet" full={compact} onClick={fold} data-testid="desk-code-close">
                {t(W.close)}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
