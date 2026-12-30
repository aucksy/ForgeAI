/**
 * The branch switch at the top of the panel (#41). Only an owner with 2 or more branches sees it;
 * everyone else sees the gym's name, as before. "All branches" opens the totals page for every
 * branch; a branch makes it the open one (every screen is then that branch's).
 */

import { useRef, useState } from 'react';

import { color, font, radius, space } from '../ui/kit';
import { navigate, replace, useRoute } from '../ui/router';
import { useBranchActions } from './BranchProvider';
import { useBranches } from './context';
import { cannotLeaveBranch, NEEDS_INTERNET_WORDS, useOffline } from '../ui/offlineContext';

export const ALL_BRANCHES = '__all';

/** Things saved on this device are still being sent: another branch opens once they are. */
export const WAIT_FIRST_WORDS = 'Another branch opens when everything saved on this device is sent.';

/** R-1397: with the keyboard a branch is only named while the arrow keys move; Enter opens it. */
export const OPEN_WITH_ENTER_WORDS = 'Press Enter to open this branch.';

export function BranchSwitch({ gymName, compact = false, listSoon = false }: { gymName: string; compact?: boolean; listSoon?: boolean }) {
  const { branches, multi, known, canOpenOthers, currentGymId } = useBranches();
  // R-1420: the list of branches is taller than the name. Its room is there before it comes, so the menu below stays.
  const soon = listSoon && !known;
  const { switchTo } = useBranchActions();
  const route = useRoute();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // R-1397: a closed list changes with each arrow key (and letter). The branch then waits here for Enter.
  const lastKey = useRef<string | null>(null);
  const waiting = useRef<string | null>(null);
  const [named, setNamed] = useState<string | null>(null);
  // Offline front desk, step 3: another branch opens only online (this device keeps one branch's copy).
  const desk = useOffline();
  const { offline } = desk;
  // Review SHOULD 7: another branch's panel would not send this branch's waiting items: send them first.
  // R-1363: not in a paused gym, where nothing can be sent for days.
  const blocked = cannotLeaveBranch(desk);

  if (!multi || !canOpenOthers) {
    return (
      <div
        style={
          compact
            ? { fontFamily: font.display, fontSize: 15, fontWeight: 700, color: color.ink, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
            : { fontFamily: font.display, fontSize: 15, fontWeight: 700, color: color.ink, ...(soon ? { minHeight: 40, display: 'flex', alignItems: 'center' } : {}) }
        }
      >
        {gymName}
      </div>
    );
  }

  const onAll = route.segments[0] === 'branches';
  const value = onAll ? ALL_BRANCHES : currentGymId;

  const wait = (id: string | null) => {
    waiting.current = id;
    setNamed(id);
  };
  const choose = (id: string) => {
    if (id === value) return wait(null); // back to the open branch: nothing to open
    const key = lastKey.current;
    if (key !== null && !['Enter', ' ', 'Tab'].includes(key)) return wait(id);
    wait(null);
    void pick(id);
  };

  const pick = async (id: string) => {
    setError(null);
    if (id === ALL_BRANCHES) return navigate('/branches');
    if (id === currentGymId) return navigate('/');
    setBusy(true);
    try {
      replace('/');
      await switchTo(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That branch could not be opened. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minWidth: 0, flex: compact ? 1 : undefined }}>
      <label style={{ display: 'block' }}>
        <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Branch</span>
        <select
          aria-label="Branch"
          value={blocked ? value : (named ?? value)}
          disabled={busy || blocked}
          onPointerDown={() => {
            lastKey.current = null;
            wait(null); // the open branch stands in the list again, so a pick of any other one is a change
          }}
          onKeyDown={(e) => {
            lastKey.current = e.key;
            const id = waiting.current;
            if (e.key === 'Escape' || e.key === ' ') wait(null);
            if (e.key !== 'Enter' || id === null) return;
            e.preventDefault();
            wait(null);
            void pick(id);
          }}
          onBlur={() => {
            lastKey.current = null;
            wait(null);
          }}
          aria-description={offline ? NEEDS_INTERNET_WORDS : blocked ? WAIT_FIRST_WORDS : undefined}
          onChange={(e) => choose(e.target.value)}
          style={{
            width: '100%',
            maxWidth: compact ? '100%' : 210,
            minHeight: 40,
            padding: `0 ${space.sm}px`,
            borderRadius: radius.md,
            border: `1px solid ${color.borderStrong}`,
            background: color.surface,
            color: color.ink,
            fontFamily: font.display,
            fontSize: 15,
            fontWeight: 700,
          }}
        >
          <option value={ALL_BRANCHES}>All branches</option>
          {branches.map((b) => (
            <option key={b.gymId} value={b.gymId}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      {named !== null && !blocked && (
        <div role="status" style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 4 }}>
          {OPEN_WITH_ENTER_WORDS}
        </div>
      )}
      {/* "All branches" says it itself, under its title (R-1202). */}
      {!offline && blocked && !onAll && (
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 4 }}>{WAIT_FIRST_WORDS}</div>
      )}
      {busy && <div role="status" style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 4 }}>Opening the branch…</div>}
      {error && <div role="alert" style={{ fontFamily: font.body, fontSize: 12, color: color.criticalText, marginTop: 4 }}>{error}</div>}
    </div>
  );
}
