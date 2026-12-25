/**
 * Help and feedback → MettleUp access (R-449; was Settings → Sign-in & data) (#51, MettleUp HQ step 3). The gym owner sees every time
 * MettleUp support opened this gym's records (the gym's own "Let MettleUp support look" button, or
 * MettleUp in an emergency), what was looked at, and every other MettleUp action on the gym. Under
 * the list the card names what is not in it (R-1250). The
 * button opens read-only support access for one hour; "Close it now" ends it early.
 * Owners of an online gym only (the server refuses anyone else). Before migration 0028 is live the
 * card says so and shows nothing else.
 */
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import {
  accessEntries,
  closeSupportAccess,
  letSupportLook,
  listIsFull,
  loadHqAccess,
  notLiveYet,
  openGrant,
  type HqAccess,
} from '../auth/hqAccess';
import { authErrorWords, SUSPENDED_WORDS } from '../auth/signin';
import { t } from '../lang/lang';
import { Button, Card, ErrorBanner, SectionTitle, Sheet, color, font, space } from './kit';

export const FORGE_ACCESS_WORDS = {
  title: 'MettleUp access',
  intro:
    'Day to day, MettleUp support sees only your gym’s totals (how many members, check-ins and money in all) and the owner’s own name and number, never a member’s name or number. MettleUp support can read your records when you let them, for one hour at most. In an emergency, such as a data leak or a legal order, MettleUp can open them itself for up to one hour, only to read them, never to change them. You then get an alert in the bell at once. The list below shows each of these emergencies and its reason.',
  ask: 'Let MettleUp support look (1 hour)',
  sheetTitle: 'Let MettleUp support look?',
  sheetBody:
    'MettleUp support can read your members, plans, receipts, check-ins, shop orders and staff list for the next hour, to help with what you asked. They cannot change anything. It closes by itself after an hour, and what they looked at is listed here.',
  yes: 'Yes, for 1 hour',
  close: 'Close it now',
  none: 'MettleUp support has not opened your records in the last 2 years.',
  notListed:
    'The person who runs MettleUp’s systems can also read or change records without support access. Those reads and changes are not in this list. Automatic work by our servers, and looks at the nightly backup copy, are not in this list either.',
  older: 'This list shows only the newest entries. There may be older ones.',
  loading: 'Loading…',
  tryAgain: 'Try again',
  notLive: 'MettleUp access is not switched on for your gym yet.',
} as const;

const small = { margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkMuted } as const;
const body = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;

export function ForgeAccessCard() {
  const { session } = useAuth();
  const key = session?.ownerKey ?? '';
  const [access, setAccess] = useState<HqAccess | null>(null);
  const [notLive, setNotLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const closeAsk = useCallback(() => setAsking(false), []);

  const load = useCallback(async () => {
    if (!key) return;
    try {
      setAccess(await loadHqAccess(key));
      setNotLive(false);
      setError(null);
      setLoadFailed(false);
    } catch (e) {
      if (notLiveYet(e)) {
        console.warn('[ForgeErr] owner_hq_access not on the server yet (migration 0028)', e);
        setNotLive(true);
        setError(null);
        setLoadFailed(false);
        return;
      }
      console.warn('[ForgeErr] owner_hq_access failed', e);
      setError(authErrorWords(e));
      setLoadFailed(true);
    }
  }, [key]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      console.warn('[ForgeErr] support access change failed', e);
      setError(authErrorWords(e));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  const retry = async () => {
    setBusy(true);
    try {
      await load();
    } finally {
      setBusy(false);
    }
  };

  const open = access ? openGrant(access) : null;

  return (
    <Card style={{ marginTop: space.lg }}>
      <SectionTitle>{FORGE_ACCESS_WORDS.title}</SectionTitle>
      {access?.status === 'suspended' && <ErrorBanner>{SUSPENDED_WORDS}</ErrorBanner>}
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {loadFailed && (
        <div style={{ marginBottom: space.lg }}>
          <Button variant="ghost" disabled={busy} data-testid="access-try-again" onClick={() => void retry()}>
            {t(FORGE_ACCESS_WORDS.tryAgain)}
          </Button>
        </div>
      )}
      <p style={body}>{t(FORGE_ACCESS_WORDS.intro)}</p>

      {notLive ? (
        <p style={small}>{t(FORGE_ACCESS_WORDS.notLive)}</p>
      ) : (
        <>
          <div style={{ marginTop: space.lg }}>
            {open ? (
              <Button variant="ghost" tone="danger" disabled={busy || !key} onClick={() => run(() => closeSupportAccess(key))}>
                {t(FORGE_ACCESS_WORDS.close)}
              </Button>
            ) : (
              <Button variant="ghost" wrap data-testid="access-ask" disabled={busy || !key || !access || loadFailed} onClick={() => setAsking(true)}>
                {t(FORGE_ACCESS_WORDS.ask)}
              </Button>
            )}
          </div>
          {!access && !loadFailed && <p style={small}>{t(FORGE_ACCESS_WORDS.loading)}</p>}
          {/* After a failed read the old list can be wrong (a look he just allowed is missing), so it goes until it is read again. */}
          {access && !loadFailed && (
            <ul style={{ margin: `${space.lg}px 0 0`, padding: 0, listStyle: 'none' }} aria-label="MettleUp access list">
              {access.grants.length === 0 && <li style={{ ...body, padding: `${space.sm}px 0` }}>{t(FORGE_ACCESS_WORDS.none)}</li>}
              {accessEntries(access).map((e) => (
                <li key={e.key} style={{ ...body, padding: `${space.sm}px 0`, borderTop: `1px solid ${color.border}` }}>
                  {e.line}
                </li>
              ))}
              {listIsFull(access) && (
                <li style={{ ...small, margin: 0, padding: `${space.sm}px 0`, borderTop: `1px solid ${color.border}` }}>{t(FORGE_ACCESS_WORDS.older)}</li>
              )}
            </ul>
          )}
          {access && !loadFailed && <p style={{ ...body, marginTop: space.sm }}>{t(FORGE_ACCESS_WORDS.notListed)}</p>}
        </>
      )}

      {asking && (
        <Sheet
          title={t(FORGE_ACCESS_WORDS.sheetTitle)}
          onClose={closeAsk}
          footer={
            <>
              <Button variant="ghost" data-testid="access-cancel" onClick={closeAsk}>
                {t('Cancel')}
              </Button>
              <Button disabled={busy} onClick={() => run(() => letSupportLook(key))}>
                {t(FORGE_ACCESS_WORDS.yes)}
              </Button>
            </>
          }
        >
          <p style={body}>{t(FORGE_ACCESS_WORDS.sheetBody)}</p>
        </Sheet>
      )}
    </Card>
  );
}
