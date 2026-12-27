/**
 * R-1363 (design D5): this device still holds money of ANOTHER branch of this owner (a removed person took it, or a
 * PIN sign-in opened the branch seen before). Only the open branch's things are sent, so the line names the other one,
 * with a button that opens it. The panel starts again after a switch, so this is read again then.
 */
import { useEffect, useState } from 'react';

import { browserLeftHere, type LeftHere } from '../data/outbox';
import { Button, color, font, space } from '../ui/kit';
import { otherBranchWords } from '../ui/leftHere';
import { cannotLeaveBranch, useOffline } from '../ui/offlineContext';
import { replace } from '../ui/router';
import { useBranchActions } from './BranchProvider';
import { useBranches } from './context';

export function OtherBranchHere() {
  const { branches, multi, canOpenOthers, currentGymId } = useBranches();
  const { switchTo } = useBranchActions();
  const desk = useOffline();
  const asks = multi && canOpenOthers;
  const [rows, setRows] = useState<LeftHere[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!asks) return undefined;
    let live = true;
    void browserLeftHere().then((r) => {
      if (live) setRows(r);
    });
    return () => {
      live = false;
    };
  }, [asks, currentGymId]);

  if (!asks) return null;
  const others = rows.flatMap((row) => {
    const branch = branches.find((b) => b.gymId === row.gymId && b.gymId !== currentGymId);
    return branch ? [{ row, branch }] : [];
  });
  if (others.length === 0) return null;

  const open = async (gymId: string) => {
    setBusy(true);
    setError(null);
    try {
      replace('/');
      await switchTo(gymId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That branch could not be opened. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      style={{
        background: color.surfaceSunken,
        color: color.warning,
        borderBottom: `2px solid ${color.warning}`,
        padding: '8px 16px',
        fontFamily: font.body,
        fontSize: 14,
        lineHeight: 1.4,
        display: 'grid',
        gap: 6,
      }}
    >
      {others.map(({ row, branch }) => (
        <div key={row.gymId} data-testid="other-branch-line" style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
          <span style={{ flex: '1 1 220px', minWidth: 0, overflowWrap: 'anywhere' }}>{otherBranchWords(row, branch.name)}</span>
          <Button variant="ghost" data-testid="other-branch-open" disabled={busy || cannotLeaveBranch(desk)} onClick={() => void open(row.gymId)}>
            {busy ? 'Opening the branch…' : `Open ${branch.name}`}
          </Button>
        </div>
      ))}
      {error && <div role="alert" style={{ color: color.criticalText }}>{error}</div>}
    </div>
  );
}
