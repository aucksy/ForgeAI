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
 *
 * F476 (join-answer-fixes, design D4, supabase 0175): a possible real member is protected. The server refuses
 * "Start as a new member" for someone with a number outside the owner's test numbers, and asks for the typed word
 * REMOVE in the other doubtful cases; `p_sure` is sent only after REMOVE is typed. The result also opens as a pop-up
 * on Members, so the owner sees it wherever he had scrolled to.
 */
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';

import { useAuth, useRole } from '../auth/AuthProvider';
import { isDemoLocked } from '../../lib/demoLock';
import {
  canShowRemove,
  removeBlockedByWaiting,
  removeErrorWords,
  removeRefusal,
  removeWhoLine,
  REMOVE_TEST_WORDS as W,
  START_FRESH_WORDS as F,
  startFreshDoneWords,
  sureTyped,
  type WhoOther,
} from '../logic/removeTestMember';
import { payCall } from '../pay/payApi';
import { removeTestMember, startTestMemberFresh, testGymStatus, type RemoveTarget } from '../shop/api';
import { useCrm } from '../store';
import { pathFromHash } from './addressChanges';
import { Button, color, ErrorBanner, font, radius, Sheet, space, TextField } from './kit';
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
// popup: F476, the result pop-up is still open; "Done" closes it and the line stays.
let notice: { name: string; line: string; warn: boolean; popup: boolean } | null = null;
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

const closeResult = () => {
  if (notice) notice = { ...notice, popup: false };
  tell();
};

const resultBox = (warn: boolean): CSSProperties => ({
  border: `1px solid ${warn ? color.warning : color.border}`,
  borderRadius: radius.md,
  padding: `${space.md}px ${space.lg}px`,
  fontFamily: font.body,
  fontSize: 14,
  color: color.ink,
});

/**
 * The result of a removal: a pop-up first (F476: it shows at any scroll place), and the same words under the Members
 * header until the owner leaves Members.
 */
export function RemovedNotice() {
  const note = useSyncExternalStore(subscribe, () => notice);
  useEffect(
    () => () => {
      // F476: a reset from /members/find/<name> or /members/f/<filter> goes to /members, and that page is built again
      // (another key in CrmApp). The result must outlive that, so it goes only when the address has left /members.
      if (pathFromHash(window.location.hash) !== '/members') notice = null;
    },
    [],
  );
  if (!note) return null;
  return (
    <>
      <div role="status" data-warn={note.warn ? 'true' : undefined} style={{ ...resultBox(note.warn), marginBottom: space.lg }}>
        {note.line}
      </div>
      {note.popup && (
        <Sheet
          title={W.resultTitle(note.name)}
          onClose={closeResult}
          footer={
            <Button data-testid="removed-result-done" onClick={closeResult}>
              {W.resultDone}
            </Button>
          }
        >
          <div data-testid="removed-result" style={resultBox(note.warn)}>
            {note.line}
          </div>
        </Sheet>
      )}
    </>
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
  // F476: what is typed in the "Type REMOVE" box; null = the server did not ask for it.
  const [sure, setSure] = useState<string | null>(null);
  // F476: NOT_TEST_PERSON. Trying again cannot help, so the confirm button of this pop-up goes off.
  const [refused, setRefused] = useState(false);

  if (!key) return null;

  const whoLine = removeWhoLine(name, phone, others);
  const blocked =
    'memberId' in target &&
    removeBlockedByWaiting(target.memberId, waitingIds, {
      memberships: snapshot.memberships,
      payments: snapshot.payments,
      visits: snapshot.visits,
    });

  /** Each pop-up opens clean: no answer of an earlier try, and an empty REMOVE box only when the server asks again. */
  const clean = () => {
    setError(blocked ? W.errSaving(name) : null);
    setSure(null);
    setRefused(false);
  };

  const start = () => {
    clean();
    setOpen(true);
  };

  const startFresh = () => {
    clean();
    setFreshOpen(true);
  };

  const confirmOff = busy || offline || blocked || refused || (sure !== null && !sureTyped(sure));

  const confirm = async (fresh = false) => {
    if (busy || refused || (sure !== null && !sureTyped(sure))) return;
    if (blocked) return setError(W.errSaving(name));
    const typed = sure !== null;
    setBusy(true);
    setError(null);
    let done = W.done(name);
    let warn = false;
    try {
      if (fresh) {
        const ans = await startTestMemberFresh(key, target, typed);
        done = startFreshDoneWords(name, ans.accounts);
        warn = ans.accounts.reset === 0 || ans.accounts.kept.length > 0;
      } else {
        await removeTestMember(key, target, typed);
      }
    } catch (e) {
      console.warn(fresh ? '[start-as-new-member] refused' : '[remove-test-member] refused', e instanceof Error ? e.message : e);
      const why = removeRefusal(e);
      if (why === 'NEEDS_SURE') {
        setSure(''); // the warning and the box show (sureBox)
      } else {
        if (why === 'NOT_TEST_PERSON') {
          setSure(null);
          setRefused(true);
        }
        setError(removeErrorWords(e, name, fresh));
      }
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
    // F476: this pop-up closes completely first. The result pop-up keeps the page's scroll setting it finds and puts it
    // back on "Done"; opened over this one it would find "locked" and leave the page behind locked.
    flushSync(() => {
      setBusy(false);
      setOpen(false);
      setFreshOpen(false);
    });
    notice = { name, line: done, warn, popup: true };
    removedCount += 1;
    tell();
    navigate('/members');
  };

  /** F476, NEEDS_SURE: the warning of this pop-up and the box; the confirm button stays off until REMOVE is typed. */
  const sureBox = (fresh: boolean) =>
    sure === null ? null : (
      <>
        <ErrorBanner>{fresh ? W.sureFresh(name) : W.sureRemove(name)}</ErrorBanner>
        <div data-testid="remove-test-member-sure" style={{ margin: `-${space.md}px 0 ${space.lg}px` }}>
          <TextField label={W.typeRemove} value={sure} onChange={setSure} />
        </div>
      </>
    );

  // F395: "Start as a new member" is "Remove test member" with the server call that also resets the app account.
  const confirmFresh = () => confirm(true);

  return (
    <div
      data-testid="remove-test-member-area"
      style={{
        gridColumn: '1 / -1',
        borderTop: compactCaption ? undefined : `1px solid ${color.border}`,
        paddingTop: compactCaption ? 0 : space.sm,
        textAlign: 'left', // the Members table's last cell is right-aligned, and the pop-ups inside took that over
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
                disabled={confirmOff}
                onClick={() => void confirm()}
              >
                {busy ? W.removing : W.remove}
              </Button>
            </>
          }
        >
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {sureBox(false)}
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
                disabled={confirmOff}
                onClick={() => void confirmFresh()}
              >
                {busy ? F.busy : F.confirm}
              </Button>
            </>
          }
        >
          {error && <ErrorBanner>{error}</ErrorBanner>}
          {sureBox(true)}
          {whoLine && (
            <p data-testid="start-as-new-member-who" style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
              {whoLine}
            </p>
          )}
          {/* F476, picture review point 7: after "We did not delete anything" the pop-up no longer says what it deletes. */}
          {!refused && (
            <>
              <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
                {F.body1(name)}
              </p>
              <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
                <strong style={{ color: color.ink }}>{W.body2a}</strong> {F.body2b}
              </p>
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}
