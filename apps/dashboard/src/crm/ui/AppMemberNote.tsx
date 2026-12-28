/**
 * R-916 (owner approved the board Sat 5 Dec 2026 ~17:40 IST: "Yes, build it"; docs/designs/R-916.md).
 *
 * A member who joined in the MettleUp app with no confirmed number matches nobody on the gym's list (R-653: a typed
 * number is never identity). The desk can add them from their row, and the list person then keeps a note of the app
 * entry (`Member.appMemberId`), so the panel shows ONE person. This file draws:
 *  - the question on an "Only in the app" row: same full name on the list (F322), or the app later confirmed a
 *    different number than the one the desk typed;
 *  - the one-time line after "Yes, same person" on Members;
 *  - the note on the member's page while the number is not confirmed, with the next step, "Remind on WhatsApp" and
 *    "Not the same person? Separate them".
 * The note is display only: no server function reads it, so nothing reaches the member's app on the desk's word.
 * Words: member-words step 0 + Gemini, 5 Dec 2026 (R-916.md section 5).
 */

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react';

import { DuplicatePhoneError } from '../data/adapter';
import { DESK_CODE_WORDS } from '../logic/deskCode';
import { formatPhone } from '../logic/members';
import { t } from '../lang/lang';
import { useAppMembers } from '../shop/AppMembers';
import { whatsAppHref } from '../shop/invite';
import { APP_UNCONFIRMED_LINE, splitAppMembers, type AppMember, type AppRowQuestion, type AppSplit } from '../shop/logic';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import type { Member } from '../types';
import { Button, Card, ErrorBanner, Row, Sheet, color, font, space } from './kit';

/** The app's confirmed number as +91XXXXXXXXXX (the app keeps "+91…" or the bare number). PURE. */
export function appPhoneE164(phone: string): string {
  return phone.startsWith('+') ? phone : `+91${phone.replace(/\D/g, '').slice(-10)}`;
}

/** The member's own WhatsApp message (W11; English, as every member message). PURE. */
export function confirmNumberMessage(fullName: string, gymName: string): string {
  const first = fullName.trim().split(/\s+/)[0] || '';
  return `Hi ${first}, please confirm your mobile number in the MettleUp app next time you visit ${gymName.trim()}. Scan our check-in QR code in the app, type this number, and ask the front desk to confirm it. After that, your plan will show in the app.`;
}

// ------------------------------------------------------------------ the one-time line on Members

let notice: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
function tell(line: string | null): void {
  notice = line;
  listeners.forEach((l) => l());
}

/** W6, after "Yes, same person". Shown once on Members; gone when the page closes. */
export function JoinedNotice() {
  const line = useSyncExternalStore(subscribe, () => notice);
  useEffect(() => () => tell(null), []);
  if (!line) return null;
  return (
    <div
      role="status"
      style={{
        border: `1px solid ${color.borderStrong}`,
        borderRadius: 14,
        background: color.surface,
        padding: `${space.md}px ${space.lg}px`,
        marginBottom: space.lg,
        fontFamily: font.body,
        fontSize: 14,
        color: color.ink,
      }}
    >
      {line}
    </div>
  );
}

// ------------------------------------------------------------------ the question on an "Only in the app" row

export function AppRowQuestionBlock({ m, q }: { m: AppMember; q: AppRowQuestion }) {
  const { snapshot, updateMember } = useCrm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = snapshot.members.find((x) => x.id === q.rosterId);
  if (!p) return null;
  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    setError(null);
    tell(null); // G5 feel review: an older "now shows as one person" line never stays over a different answer.
    try {
      await fn();
      after?.();
    } catch (e) {
      if (e instanceof DuplicatePhoneError) {
        setError(t('{name} already has this mobile number in Members.', { name: e.existing.fullName }));
      } else {
        console.warn('[ForgeErr] R-916 app row answer not saved', e);
        setError(t('Could not save. Check the internet and try again.'));
      }
    } finally {
      setBusy(false);
    }
  };
  const notSame = () =>
    run(() =>
      updateMember(p.id, {
        notSameAppMembers: [...(p.notSameAppMembers ?? []).filter((id) => id !== m.memberId), m.memberId],
        ...(q.kind === 'other-number' ? { appMemberId: null } : {}),
      }),
    );
  return (
    // Inside a row or under a card that opens "Add member": a tap here answers the question only.
    <div data-testid="r916-question" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: space.xs, cursor: 'default' }}>
      <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>
        {t('Is this the {name} on your list?', { name: p.fullName })}
      </div>
      <div style={{ fontFamily: font.body, fontSize: 13, lineHeight: '19px', color: color.inkSecondary }}>
        {q.kind === 'same-name'
          ? t('The person on your list has the mobile number {phone}. Check with them at the desk before you tap “Yes, same person”.', {
              phone: formatPhone(p.phone),
            })
          : t('This person confirmed {app} in their app, but your list has {list} for that name. Ask them at the desk which number is theirs.', {
              app: formatPhone(appPhoneE164(m.phone ?? '')),
              list: formatPhone(p.phone),
            })}
      </div>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <Row gap={space.sm}>
        {q.kind === 'same-name' ? (
          <Button
            data-testid="r916-same-yes"
            disabled={busy}
            onClick={() =>
              run(
                () => updateMember(p.id, { appMemberId: m.memberId }),
                () =>
                  tell(
                    t('{name} now shows as one person in your member list. Their plan shows in their MettleUp app after they confirm their number at the desk.', {
                      name: p.fullName,
                    }),
                  ),
              )
            }
          >
            {t('Yes, same person')}
          </Button>
        ) : (
          <Button data-testid="r916-use-app-number" disabled={busy} onClick={() => run(() => updateMember(p.id, { phone: appPhoneE164(m.phone ?? '') }))}>
            {t('Use the app’s number')}
          </Button>
        )}
        <Button data-testid="r916-not-same" variant="ghost" disabled={busy} onClick={notSame}>
          {t('Not the same person')}
        </Button>
      </Row>
    </div>
  );
}

// ------------------------------------------------------------------ the note on the member's page

/** The one app split for a page (one app list read; Members draws its own). */
export function useAppSplit(): AppSplit {
  const { snapshot } = useCrm();
  const { members: appMembers } = useAppMembers();
  return useMemo(() => splitAppMembers(appMembers, snapshot.members), [appMembers, snapshot.members]);
}

export function AppNumberNote({ member, split }: { member: Member; split: AppSplit }) {
  const { snapshot, updateMember } = useCrm();
  const { cloud } = useShop();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!split.unconfirmed.has(member.id)) return null;
  const app = split.byRosterId.get(member.id);
  // 0105 "not here": on a number two live list people share, the server picks nobody, so the check-in route fails.
  const shared = snapshot.members.some((x) => x.id !== member.id && !x.archived && x.phone === member.phone);
  const separate = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateMember(member.id, {
        appMemberId: null,
        notSameAppMembers: app ? [...(member.notSameAppMembers ?? []).filter((id) => id !== app.memberId), app.memberId] : member.notSameAppMembers ?? null,
      });
      setConfirming(false);
    } catch (e) {
      console.warn('[ForgeErr] R-916 separate not saved', e);
      setError(t('Could not save. Check the internet and try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ marginBottom: space.lg }}>
      <div role="note" style={{ display: 'grid', gap: space.sm, fontFamily: font.body }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: color.ink }}>{t('Number not confirmed in the app')}</div>
        <div style={{ fontSize: 14, lineHeight: '21px', color: color.inkSecondary }}>
          {shared
            ? t('Two members on your list share this mobile number, so the phone app cannot tell which one they are. Check them in at the desk.')
            : t('{name}’s plan will show in their MettleUp app only after they confirm this mobile number. To do this now, ask them to scan your gym’s check-in QR code in their app and type this number. Then tap “Yes, it’s theirs” under “Numbers to confirm”.', {
                name: member.fullName,
              })}
        </div>
        {error && <ErrorBanner>{error}</ErrorBanner>}
        <Row gap={space.md}>
          {!shared && (
            <Button
              data-testid="r916-remind-whatsapp"
              variant="ghost"
              onClick={() =>
                window.open(whatsAppHref(confirmNumberMessage(member.fullName, cloud?.name ?? snapshot.gym.name), member.phone), '_blank', 'noopener')
              }
            >
              {t('Remind on WhatsApp')}
            </Button>
          )}
          <button
            data-testid="r916-separate"
            type="button"
            onClick={() => setConfirming(true)}
            style={{ all: 'unset', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: color.accentBright, textDecoration: 'underline', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}
          >
            {t('Not the same person? Separate them')}
          </button>
        </Row>
      </div>
      {confirming && (
        <Sheet
          title={t('Separate {name} from the app entry?', { name: member.fullName })}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <Button data-testid="r916-separate-keep" variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                {t('Keep')}
              </Button>
              <Button data-testid="r916-separate-confirm" onClick={separate} disabled={busy}>
                {t('Separate')}
              </Button>
            </>
          }
        >
          <div style={{ fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.inkSecondary }}>
            {t('If you tap “Separate”, Members shows them as two rows again: one for this member on your list, and one for the app entry under “Only in the app”.')}
          </div>
        </Sheet>
      )}
    </Card>
  );
}

/** R-1403: who verified this number at the desk while WhatsApp was down (Joined in the app, and the member's page). */
export function DeskConfirmedLine({ by, style }: { by: string; style?: CSSProperties }) {
  return (
    <div data-testid="desk-confirmed-by" style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, overflowWrap: 'anywhere', ...style }}>
      {t(DESK_CODE_WORDS.confirmedBy, { name: by })}
    </div>
  );
}

/** The member page's pill while the app entry's number is not confirmed (board: "In the app · number not confirmed"). */
export function appUnconfirmedPillText(): string {
  return APP_UNCONFIRMED_LINE;
}
