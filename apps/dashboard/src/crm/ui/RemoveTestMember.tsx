/**
 * R-915 (owner, 5 Dec 2026): "Remove test member", on the owner's TEST gym only (Crispy Curves, marked by id in
 * supabase 0132). The red-outline button with its grey caption, the pop-up, and the one-time line on Members after.
 * Board: docs/designs/R-915-board.dc.html. Words: logic/removeTestMember.ts (approved; keep exactly).
 *
 * Shown only when the server says this is a test gym (owner_test_gym_status), to the owner, never in "Start demo".
 * The server checks all of it again. Off while offline ("Needs internet") and while any row of this person still waits
 * to be sent from this computer (G2 A3). After removing: the panel's own payment rows go (Worker route, best effort),
 * the panel pulls, and Members opens with "You removed … completely."
 *
 * F395 (17 Dec 2026): "Start as a new member" sits above it, same rules and style. It also deletes the MettleUp app
 * account made for the test (supabase 0165, Crispy Curves only); Members then shows startFreshDoneWords' line.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

import { useAuth, useRole } from '../auth/AuthProvider';
import { isDemoLocked } from '../../lib/demoLock';
import {
  canShowRemove,
  removeBlockedByWaiting,
  removeErrorWords,
  removeWhoLine,
  REMOVE_TEST_WORDS as W,
  START_FRESH_WORDS as F,
  startFreshDoneWords,
  type WhoOther,
} from '../logic/removeTestMember';
import { payCall } from '../pay/payApi';
import { removeTestMember, startTestMemberFresh, testGymStatus, type RemoveTarget } from '../shop/api';
import { useCrm } from '../store';
import { Button, color, ErrorBanner, font, radius, Sheet, space } from './kit';
import { useOffline } from './offlineContext';
import { navigate } from './router';

// ------------------------------------------------------------------ is this the test gym? (read once per key)

const statusByKey = new Map<string, boolean>();

/** owner_test_gym_status for this owner key; null while not known (no key, offline, not read yet). */
function useTestGymStatus(key: string | null): boolean | null {
  const [status, setStatus] = useState<boolean | null>(() => (key ? (statusByKey.get(key) ?? null) : null));
  useEffect(() => {
    if (!key) return setStatus(null);
    const known = statusByKey.get(key);
    if (known !== undefined) return setStatus(known);
    let live = true;
    void testGymStatus(key).then((s) => {
      statusByKey.set(key, s);
      if (live) setStatus(s);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return status;
}

// ------------------------------------------------------------------ the one-time line on Members, and a removal count

// warn: F395 3.2 review (A3): a result that did not finish the job (an app account kept, or none found) gets the
// panel's amber warning border (as MemberSheet and Attendance use), so it never looks like full success.
let notice: { line: string; warn: boolean } | null = null;
let removedCount = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** How many people were removed in this tab: a list that shows app members reloads when it changes. */
export function useRemovedCount(): number {
  return useSyncExternalStore(subscribe, () => removedCount);
}

/** "You removed … completely." under the Members header, once; gone when the owner leaves Members. */
export function RemovedNotice() {
  const note = useSyncExternalStore(subscribe, () => notice);
  useEffect(
    () => () => {
      notice = null;
    },
    [],
  );
  if (!note) return null;
  return (
    <div
      role="status"
      data-warn={note.warn ? 'true' : undefined}
      style={{
        border: `1px solid ${note.warn ? color.warning : color.border}`,
        borderRadius: radius.md,
        padding: `${space.md}px ${space.lg}px`,
        marginBottom: space.lg,
        fontFamily: font.body,
        fontSize: 14,
        color: color.ink,
      }}
    >
      {note.line}
    </div>
  );
}

/** The owner key when the button may show here (owner, test gym, not the demo), else null. */
function useRemoveKey(): string | null {
  const { session } = useAuth();
  const role = useRole();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const status = useTestGymStatus(key);
  return key && canShowRemove({ status, role, demo: isDemoLocked() }) ? key : null;
}

/** True when "Remove test member" shows on this gym for this person (a list cell can then drop its dash). */
export function useShowsRemove(): boolean {
  return useRemoveKey() !== null;
}

// ------------------------------------------------------------------ the button and its pop-up

export function RemoveTestMemberButton({
  name,
  target,
  compactCaption,
  phone = null,
  others = [],
}: {
  name: string;
  /** Their number, when the screen knows it: only its last 4 digits are ever shown, and only on a collision. */
  phone?: string | null;
  /** Everyone else this screen knows (fix 6 Dec 2026): a shared name or number gets one line telling them apart. */
  others?: readonly WhoOther[];
  /** A list person (member page), or someone who only joined in the app ("Joined in the app" card). */
  target: RemoveTarget;
  /** Inside a list card: the caption is left out (the card has no room; the pop-up says what happens). */
  compactCaption?: boolean;
}) {
  const key = useRemoveKey();
  const { snapshot, refreshNow } = useCrm();
  const { offline, waitingIds } = useOffline();
  const [open, setOpen] = useState(false);
  const [freshOpen, setFreshOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!key) return null;

  const whoLine = removeWhoLine(name, phone, others);
  const blocked =
    'memberId' in target &&
    removeBlockedByWaiting(target.memberId, waitingIds, {
      memberships: snapshot.memberships,
      payments: snapshot.payments,
      visits: snapshot.visits,
    });

  const start = () => {
    setError(blocked ? W.errSaving(name) : null);
    setOpen(true);
  };

  const startFresh = () => {
    setError(blocked ? W.errSaving(name) : null);
    setFreshOpen(true);
  };

  const confirm = async (fresh = false) => {
    if (busy) return;
    if (blocked) return setError(W.errSaving(name));
    setBusy(true);
    setError(null);
    let done = W.done(name);
    let warn = false;
    try {
      if (fresh) {
        const ans = await startTestMemberFresh(key, target);
        done = startFreshDoneWords(name, ans.accounts);
        warn = ans.accounts.reset === 0 || ans.accounts.kept.length > 0;
      } else {
        await removeTestMember(key, target);
      }
    } catch (e) {
      console.warn(fresh ? '[start-as-new-member] refused' : '[remove-test-member] refused', e instanceof Error ? e.message : e);
      setError(removeErrorWords(e, name));
      setBusy(false);
      return;
    }
    // The panel's own online-payment rows (deploy/panel/removeTestMember.js). Best effort: the person is already gone
    // on the gym server; until the Worker is deployed this answers "not ready" and nothing else changes.
    try {
      await payCall('remove-test-member', { key });
    } catch (e) {
      console.warn('[remove-test-member] payment rows not cleared', e instanceof Error ? e.message : e);
    }
    await refreshNow().catch((e: unknown) => console.warn('[remove-test-member] refresh after removing', e));
    notice = { line: done, warn };
    removedCount += 1;
    tell();
    setBusy(false);
    setOpen(false);
    setFreshOpen(false);
    navigate('/members');
  };

  // F395: "Start as a new member" is "Remove test member" with the server call that also resets the app account.
  const confirmFresh = () => confirm(true);

  return (
    <div
      data-testid="remove-test-member-area"
      style={{
        gridColumn: '1 / -1',
        borderTop: compactCaption ? undefined : `1px solid ${color.border}`,
        paddingTop: compactCaption ? 0 : space.sm,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ marginBottom: space.sm }}>
        <Button data-testid="start-as-new-member" full variant="ghost" tone="danger" needsInternet disabled={offline} onClick={startFresh}>
          {F.button}
        </Button>
      </div>
      <Button data-testid="remove-test-member" full variant="ghost" tone="danger" needsInternet disabled={offline} onClick={start}>
        {W.button}
      </Button>
      {!compactCaption && (
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: space.xs, textAlign: 'center' }}>
          {W.caption}
        </div>
      )}
      {open && (
        <Sheet
          title={W.title(name)}
          onClose={() => (busy ? undefined : setOpen(false))}
          footer={
            <>
              <Button data-testid="remove-test-member-keep" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
                {W.keep}
              </Button>
              <Button
                data-testid="remove-test-member-confirm"
                tone="danger"
                needsInternet
                disabled={busy || offline || blocked}
                onClick={() => void confirm()}
              >
                {busy ? W.removing : W.remove}
              </Button>
            </>
          }
        >
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {whoLine && (
            <p data-testid="remove-test-member-who" style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
              {whoLine}
            </p>
          )}
          <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            {W.body1(name)}
          </p>
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            <strong style={{ color: color.ink }}>{W.body2a}</strong> {W.body2b}
          </p>
        </Sheet>
      )}
      {freshOpen && (
        <Sheet
          title={F.title(name)}
          onClose={() => (busy ? undefined : setFreshOpen(false))}
          footer={
            <>
              <Button data-testid="start-as-new-member-keep" variant="ghost" disabled={busy} onClick={() => setFreshOpen(false)}>
                {W.keep}
              </Button>
              <Button
                data-testid="start-as-new-member-confirm"
                tone="danger"
                needsInternet
                disabled={busy || offline || blocked}
                onClick={() => void confirmFresh()}
              >
                {busy ? F.busy : F.confirm}
              </Button>
            </>
          }
        >
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {whoLine && (
            <p data-testid="start-as-new-member-who" style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
              {whoLine}
            </p>
          )}
          <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            {F.body1(name)}
          </p>
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            <strong style={{ color: color.ink }}>{W.body2a}</strong> {F.body2b}
          </p>
        </Sheet>
      )}
    </div>
  );
}
