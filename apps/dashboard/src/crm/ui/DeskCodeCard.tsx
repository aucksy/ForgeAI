/**
 * "MettleUp’s WhatsApp is not working now" on Today (R-1403, plan desk-types-the-code): while WhatsApp is down, the owner or the
 * front desk (every staff person) verifies a new member's number with the 6 digits on the member's own phone. The server says
 * when the card shows (gympage/pagesOpen.ts `deskCode`; closed as built). Words and the call: logic/deskCode.ts.
 */
import { useEffect, useRef, useState } from 'react';

import { mobileInput } from '@forgeai/theme';

import { askSwitchesIfOlder, checkPagesOpen, useDeskCodeOn } from '../gympage/pagesOpen';
import { t } from '../lang/lang';
import { DESK_CODE_WORDS as W, confirmDeskCode, deskCodeErrorWords, deskCodeInput, deskPeopleLines, type DeskPerson } from '../logic/deskCode';
import { formatDay } from '../logic/dates';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import { MemberFormSheet } from './forms/MemberFormSheet';
import { Button, Card, SectionTitle, TextField, color, font, space, useIsCompact } from './kit';
import { navigate } from './router';
import { usePanelRefresh } from './usePanelRefresh';

const text = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary, overflowWrap: 'anywhere' } as const;
const row = { display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg } as const;

export function DeskCodeCard() {
  const { cloud, handleError } = useShop();
  const { memberViews, today, desk } = useCrm();
  // Only a signed-in person: the server keeps who verified the number.
  const key = cloud?.person ? cloud.ownerKey : null;
  const compact = useIsCompact();
  const on = useDeskCodeOn();
  // The form opens with a tap, so the day's buttons under the card stay in view while WhatsApp is down.
  const [form, setForm] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ word: string; id: string | null } | null>(null);
  const [people, setPeople] = useState<DeskPerson[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // Counts each change of the boxes, so a refusal that comes late never stands under another number.
  const turn = useRef(0);
  // Where the keyboard goes on after a button that was tapped is gone.
  const box = useRef<HTMLDivElement>(null);
  const [land, setLand] = useState<{ on: string } | null>(null);
  useEffect(() => {
    if (land) box.current?.querySelector<HTMLElement>(land.on)?.focus();
  }, [land]);

  // Asked when Today opens and with "Refresh"; never by a timer of its own.
  useEffect(() => {
    if (key) void askSwitchesIfOlder();
  }, [key]);
  usePanelRefresh(() => checkPagesOpen(), key !== null);

  // An open form stays when WhatsApp comes back meanwhile: the server's answer then says so.
  if (!key || (!on && !form) || desk?.blocked === 'paused') return null;

  const clean = deskCodeInput(phone, code);
  const changed = (set: (v: string) => void) => (v: string) => {
    turn.current += 1;
    set(v);
    setError(null);
  };
  const verify = async (person?: string) => {
    setTried(true);
    if (busy) return;
    if (!clean.phone || !clean.code) {
      setLand({ on: '[aria-invalid="true"]' });
      return;
    }
    const mine = turn.current;
    setBusy(true);
    setError(null);
    try {
      const a = await confirmDeskCode(key, clean.phone, clean.code, person);
      if (!a.ok && a.error === 'SIGN_IN') {
        handleError(new Error('BAD_KEY')); // the panel's usual way out: its sign-in page says why
        return;
      }
      if (!a.ok && mine !== turn.current) return;
      setPeople(a.ok ? [] : a.people);
      if (a.ok) setDone(a.name);
      else if (a.error !== 'WHO') setError({ word: a.error, id: a.id });
      setLand({ on: '[data-land]' });
    } finally {
      setBusy(false);
    }
  };
  const again = () => {
    turn.current += 1;
    setDone(null);
    setError(null);
    setPeople([]);
    setPhone('');
    setCode('');
    setTried(false);
  };
  const fold = () => {
    // The answer said that WhatsApp works again: ask now, so the card goes with the form.
    if (error?.word === 'OFF') void checkPagesOpen();
    again();
    setForm(false);
    setLand({ on: '[data-testid="desk-code-start"]' });
  };
  const openId = error?.word === 'OLD' ? error.id : null;
  const wayOn = error?.word === 'NOT_ON_LIST' || openId !== null;

  return (
    <div data-testid="desk-code-card" ref={box}>
      <Card pad={space.lg} style={{ marginBottom: space.lg, borderColor: done === null ? color.warning : color.border }}>
        <SectionTitle>{done === null ? t(W.title) : t(W.doneTitle, { name: done })}</SectionTitle>
        {done !== null ? (
          <>
            <p role="status" tabIndex={-1} data-land="" data-testid="desk-code-done" style={{ ...text, outline: 'none' }}>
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
            <p tabIndex={-1} data-land="" style={{ ...text, fontWeight: 600, color: color.ink, outline: 'none' }}>
              {t(W.who)}
            </p>
            <div style={row}>
              {deskPeopleLines(people, memberViews, today).map((p) => (
                <Button key={p.id} variant="ghost" full={compact} wrap disabled={busy} needsInternet onClick={() => verify(p.id)} data-testid="desk-code-person">
                  <span style={{ display: 'grid', gap: 2 }}>
                    <span>{p.name}</span>
                    {p.plan ? (
                      <span style={{ fontSize: 12, fontWeight: 400, color: color.inkMuted }}>
                        {p.plan.name && p.plan.endsOn
                          ? t(p.plan.ended ? '{plan} ended {date}' : '{plan} until {date}', { plan: p.plan.name, date: formatDay(p.plan.endsOn) })
                          : t('No plan bought')}
                      </span>
                    ) : null}
                  </span>
                </Button>
              ))}
              <Button variant="quiet" full={compact} disabled={busy} onClick={() => setPeople([])} data-testid="desk-code-back">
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
              <TextField autoFocus label={t(W.phone)} prefix="+91" value={phone} onChange={changed((v) => setPhone(mobileInput(phone, v)))} inputMode="tel" error={tried && !clean.phone ? t(W.badPhone) : null} />
              <TextField label={t(W.code)} value={code} onChange={changed(setCode)} inputMode="numeric" error={tried && !clean.code ? t(W.badCode) : null} hint={t(W.codeHint)} />
            </div>
            {error ? (
              <p role="alert" tabIndex={-1} data-land="" data-testid="desk-code-error" style={{ ...text, marginTop: space.md, fontWeight: 600, color: color.criticalText, outline: 'none' }}>
                {t(deskCodeErrorWords(error.word))}
              </p>
            ) : null}
            <div style={row}>
              {/* "Verify member" can only fail again here, so the way on is the strong button until something changes. */}
              {error?.word === 'NOT_ON_LIST' ? (
                <Button full={compact} onClick={() => setAdding(true)} data-testid="desk-code-add">
                  {t(W.add)}
                </Button>
              ) : openId !== null ? (
                <Button full={compact} onClick={() => navigate(`/members/${openId}`)} data-testid="desk-code-open-member">
                  {t(W.open)}
                </Button>
              ) : null}
              <Button type="submit" variant={wayOn ? 'ghost' : 'primary'} full={compact} disabled={busy} needsInternet data-testid="desk-code-confirm">
                {t(busy ? W.busy : W.button)}
              </Button>
              <Button variant="quiet" full={compact} onClick={fold} data-testid="desk-code-close">
                {t(W.close)}
              </Button>
            </div>
          </form>
        )}
      </Card>
      {/* After saving, the form stands there again with the same number and code. */}
      {adding && (
        <MemberFormSheet
          initial={{ phone: `+91${clean.phone ?? ''}` }}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setError(null);
            setLand({ on: '[data-testid="desk-code-confirm"]' });
          }}
        />
      )}
    </div>
  );
}
