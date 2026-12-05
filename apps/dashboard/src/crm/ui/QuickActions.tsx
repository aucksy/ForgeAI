/**
 * Today → quick action buttons (owner backlog, Planned; logic/quickActions.ts). Big icon buttons for
 * the desk's common jobs. The owner picks up to six and their order with "Change buttons"; the choice
 * is kept in this browser per gym (a convenience: losing it brings the default four back).
 */
import { useEffect, useRef, useState } from 'react';

import { canOpen } from '../auth/permissions';
import { useCan, useRole } from '../auth/AuthProvider';
import {
  MAX_QUICK,
  QUICK_ACTIONS,
  acceptToggle,
  moveQuick,
  moveTarget,
  normalizeQuick,
  placeWords,
  quickButtons,
  sheetRows,
  toggleQuick,
  type MoveTap,
  type QuickAction,
  type QuickActionId,
} from '../logic/quickActions';
import { useCrm } from '../store';
import { Icon } from './icons';
import { Button, Sheet, TOUCH, color, font, radius, space } from './kit';
import { Link } from './router';
import { t } from '../lang/lang';

const QUICK_LABEL = new Map(sheetRows([]).map((r) => [r.action.id, r.action.label]));
const VISUALLY_HIDDEN = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

const keyFor = (gymId: string) => `forgeai.quickActions.${gymId}`;

function readSaved(gymId: string): QuickActionId[] {
  try {
    const raw = localStorage.getItem(keyFor(gymId));
    return normalizeQuick(raw == null ? null : JSON.parse(raw));
  } catch (e) {
    console.warn('[quick actions] saved choice unreadable', e);
    return normalizeQuick(null);
  }
}

function save(gymId: string, ids: QuickActionId[]) {
  try {
    localStorage.setItem(keyFor(gymId), JSON.stringify(ids));
  } catch (e) {
    console.warn('[quick actions] could not save', e);
  }
}

export function QuickActions() {
  const { snapshot } = useCrm();
  const role = useRole();
  const owner = useCan()('eraseOrDemo');
  const gymId = snapshot.gym.gymId;
  const [ids, setIds] = useState(() => readSaved(gymId));
  const [editing, setEditing] = useState(false);
  const buttons = quickButtons(ids, (p) => canOpen(role, p));

  const update = (next: QuickActionId[]) => {
    setIds(next);
    save(gymId, next);
  };

  // R-846: rows move when the order changes, so focus and the screen reader follow the moved row on purpose.
  const listRef = useRef<HTMLUListElement>(null);
  const [said, setSaid] = useState('');
  const [focusNext, setFocusNext] = useState<{ id: QuickActionId; want: 'earlier' | 'later' | 'box' } | null>(null);
  const lastTick = useRef<{ id: QuickActionId; at: number } | null>(null);
  useEffect(() => {
    const ul = listRef.current;
    if (!focusNext || !ul) return;
    setFocusNext(null);
    const label = QUICK_LABEL.get(focusNext.id) ?? '';
    const order: ('earlier' | 'later' | 'box')[] =
      focusNext.want === 'box' ? ['box'] : focusNext.want === 'earlier' ? ['earlier', 'later', 'box'] : ['later', 'earlier', 'box'];
    for (const w of order) {
      const el =
        w === 'box'
          ? ul.querySelector<HTMLInputElement>(`input[data-quick="${focusNext.id}"]`)
          : ul.querySelector<HTMLButtonElement>(`button[aria-label="Move ${label} ${w}"]`);
      if (el && !el.disabled) {
        el.focus();
        el.scrollIntoView?.({ block: 'nearest' });
        return;
      }
    }
  }, [focusNext]);

  const lastMove = useRef<MoveTap | null>(null);
  const move = (tapped: QuickAction, dir: -1 | 1) => {
    const now = Date.now();
    const id = moveTarget(lastMove.current, tapped.id, dir, now);
    const a = id ? QUICK_ACTIONS.find((x) => x.id === id) : undefined;
    if (!a) return;
    lastMove.current = { id: a.id, dir, at: now };
    const next = moveQuick(ids, a.id, dir);
    update(next);
    setSaid(placeWords(a.label, next, a.id));
    setFocusNext({ id: a.id, want: dir < 0 ? 'earlier' : 'later' });
  };
  const tick = (a: QuickAction) => {
    const now = Date.now();
    if (!acceptToggle(lastTick.current, a.id, now)) return;
    lastTick.current = { id: a.id, at: now };
    const next = toggleQuick(ids, a.id);
    update(next);
    setSaid(placeWords(a.label, next, a.id));
    setFocusNext({ id: a.id, want: 'box' });
  };

  // R-921: the sheet opens with nothing remembered from the last time it was open. A press from before Done
  // never steers the first press after it opens again, and a screen reader never hears an old place.
  const openSheet = () => {
    lastMove.current = null;
    lastTick.current = null;
    setSaid('');
    setFocusNext(null);
    setEditing(true);
  };

  return (
    <nav aria-label={t('Quick actions')} style={{ marginBottom: space.lg }}>
      {buttons.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: space.sm }}>
          {buttons.map((b) => (
            <Link key={b.id} to={b.path}>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: space.sm,
                  minHeight: TOUCH + 12,
                  padding: `${space.sm}px ${space.md}px`,
                  borderRadius: radius.lg,
                  border: `1px solid ${color.border}`,
                  background: color.surfaceRaised,
                  color: color.ink,
                  fontFamily: font.body,
                  fontSize: 15,
                  fontWeight: 700,
                }}
              >
                <span style={{ display: 'grid', placeItems: 'center', width: 36, height: 36, borderRadius: radius.md, background: color.accentSoft, color: color.accentBright, flexShrink: 0 }}>
                  <Icon name={b.icon} size={20} />
                </span>
                {t(b.label)}
              </span>
            </Link>
          ))}
        </div>
      ) : null}
      {owner ? (
        <button
          type="button"
          data-testid="quick-change-buttons"
          onClick={openSheet}
          style={{ marginTop: space.xs, minHeight: TOUCH, background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: color.inkSecondary, fontFamily: font.body, fontSize: 14, fontWeight: 700 }}
        >
          {t('Change buttons')}
        </button>
      ) : null}
      {editing ? (
        <Sheet title={t('Quick buttons')} onClose={() => setEditing(false)} footer={<Button onClick={() => setEditing(false)}>{t('Done')}</Button>}>
          <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            {t('Pick up to {max} buttons and put them in order. Staff see only the ones they may use.', { max: MAX_QUICK })}
          </p>
          <ul ref={listRef} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid' }}>
            {sheetRows(ids).map(({ action: a, on, at, groupStart }, i) => {
              const full = !on && ids.length >= MAX_QUICK;
              return (
                <li
                  key={a.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: space.sm,
                    minHeight: TOUCH + 4,
                    borderTop: groupStart ? `2px solid ${color.borderStrong}` : i ? `1px solid ${color.border}` : 'none',
                  }}
                >
                  <label style={{ flex: 1, display: 'flex', alignItems: 'center', gap: space.sm, fontFamily: font.body, fontSize: 15, color: full ? color.inkMuted : color.ink, cursor: full ? 'not-allowed' : 'pointer', minHeight: TOUCH }}>
                    <input type="checkbox" data-quick={a.id} checked={on} disabled={full} onChange={() => tick(a)} style={{ width: 20, height: 20 }} />
                    {t(a.label)}
                  </label>
                  {on ? (
                    <>
                      <Button variant="quiet" disabled={at === 0} onClick={() => move(a, -1)} ariaLabel={`Move ${a.label} earlier`}>
                        ↑
                      </Button>
                      <Button variant="quiet" disabled={at === ids.length - 1} onClick={() => move(a, 1)} ariaLabel={`Move ${a.label} later`}>
                        ↓
                      </Button>
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <span role="status" aria-live="polite" style={VISUALLY_HIDDEN}>
            {said}
          </span>
        </Sheet>
      ) : null}
    </nav>
  );
}
