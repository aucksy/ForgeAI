/**
 * R-914 slice 1 (owner, 5 Dec 2026 "Yes, both"; docs/designs/R-914.md "G2 round 1 and slice 1"): under the OLDER of two
 * same-name app entries in "Joined in the app": the "Possible duplicate" tag, one line with both dates, and for the
 * owner "Remove older one" (a pop-up first) and "Keep both". The front desk sees the tag and the line, and that only the
 * owner can remove it (the server says OWNER_ONLY to anyone else). Remove = the older entry leaves the gym; nothing
 * moves to the newer one.
 */

import { useState } from 'react';

import { useRole } from '../auth/AuthProvider';
import { Button, ErrorBanner, Pill, Row, Sheet, color, font, space } from '../ui/kit';
import { useOffline } from '../ui/offlineContext';
import * as api from './api';
import { errorText, twinErrorWords, twinWords, type AppMember } from './logic';

export function TwinNote({
  older,
  newer,
  ownerKey,
  onDone,
}: {
  older: AppMember;
  newer: AppMember;
  ownerKey: string;
  /** After the server said yes: the confirmation line, and the list reloads. */
  onDone: (line: string) => void;
}) {
  const role = useRole();
  const { offline } = useOffline();
  const w = twinWords(older, newer);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<null | 'remove' | 'keep'>(null);
  const [error, setError] = useState<string | null>(null);
  const isOwner = role === 'owner';

  const act = async (action: 'remove' | 'keep') => {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      await api.appMemberTwin(ownerKey, older.memberId, newer.memberId, action);
    } catch (e) {
      // R-914 UAT: supabase-js hands back a plain object, not an Error; String() of it read as "offline".
      const code = errorText(e);
      console.warn('[possible-duplicate] refused', code);
      // The server's final no (they opened the app again, two different people, or the pair changed): the pop-up
      // closes, the reason shows at the top and the list reads again, so no stale date or live button stays
      // (R-914 feel review A). Offline or unknown: the pop-up stays with the words, to try again.
      if (/NOT_QUIET|DIFFERENT|NOT_FOUND|GONE|NOT_A_REPEAT/.test(code)) {
        setBusy(null);
        setOpen(false);
        // Screen critic A (10 Dec): after the re-read there is no "Keep both" left to tap, so the line says the outcome.
        onDone(code.includes('NOT_QUIET') ? w.notQuietDone : twinErrorWords(code, w));
        return;
      }
      setError(twinErrorWords(code, w));
      setBusy(null);
      return;
    }
    setBusy(null);
    setOpen(false);
    onDone(action === 'remove' ? w.done : w.kept);
  };

  return (
    <div data-testid="twin-note" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: space.xs }}>
      <Row gap={space.sm} align="center">
        <Pill tone="warn">{w.tag}</Pill>
      </Row>
      <div style={{ fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>{isOwner ? w.line : w.lineDesk}</div>
      {error && !open && <ErrorBanner>{error}</ErrorBanner>}
      {isOwner ? (
        <Row gap={space.sm}>
          <Button data-testid="twin-remove" variant="ghost" tone="danger" needsInternet disabled={offline || busy !== null} onClick={() => { setError(null); setOpen(true); }}>
            {w.remove}
          </Button>
          <Button data-testid="twin-keep" variant="ghost" needsInternet disabled={offline || busy !== null} onClick={() => void act('keep')}>
            {w.keep}
          </Button>
        </Row>
      ) : null}
      {open && (
        <Sheet
          title={w.title}
          onClose={() => (busy ? undefined : setOpen(false))}
          footer={
            <>
              <Button data-testid="twin-cancel" variant="ghost" disabled={busy !== null} onClick={() => setOpen(false)}>
                {w.cancel}
              </Button>
              <Button data-testid="twin-confirm" tone="danger" needsInternet disabled={busy !== null || offline} onClick={() => void act('remove')}>
                {busy === 'remove' ? w.removing : w.remove}
              </Button>
            </>
          }
        >
          {error && <ErrorBanner>{error}</ErrorBanner>}
          <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>{w.body1}</p>
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>{w.body2}</p>
        </Sheet>
      )}
    </div>
  );
}
