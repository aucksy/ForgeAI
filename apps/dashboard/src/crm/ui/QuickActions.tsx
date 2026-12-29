/**
 * Today → quick action buttons (owner backlog, Planned; logic/quickActions.ts). Big icon buttons for
 * the desk's common jobs. The owner picks up to six and their order with "Change buttons"; the choice is kept with
 * the gym (R-1211, GymRecord.quickButtons), so every device shows it. Until the owner picks for the gym, a device shows
 * the choice it kept in its own browser before.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { canOpen } from '../auth/permissions';
import { useAuth, useCan, useRole } from '../auth/AuthProvider';
import {
  MAX_QUICK,
  QUICK_ACTIONS,
  acceptToggle,
  moveQuick,
  moveTarget,
  placeWords,
  quickButtons,
  quickFor,
  quickToSave,
  sameQuick,
  sheetRows,
  toggleQuick,
  type MoveTap,
  type QuickAction,
  type QuickActionId,
} from '../logic/quickActions';
import { useCrm } from '../store';
import { Icon } from './icons';
import { Button, ErrorBanner, Sheet, TOUCH, color, font, radius, space } from './kit';
import { Link } from './router';
import { t } from '../lang/lang';

const QUICK_LABEL = new Map(sheetRows([]).map((r) => [r.action.id, r.action.label]));
const VISUALLY_HIDDEN = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

const keyFor = (gymId: string) => `forgeai.quickActions.${gymId}`;

/** What this device kept before R-1211: read only while the gym has no list of its own; never written any more. */
function readSaved(gymId: string): unknown {
  try {
    const raw = localStorage.getItem(keyFor(gymId));
    return raw == null ? null : JSON.parse(raw);
  } catch (e) {
    console.warn('[quick actions] saved choice unreadable', e);
    return null;
  }
}

/** R-1211: the lists that were not saved, by gym. The owner may be on another page when the answer comes; Today then says it. */
const unsaved = new Map<string, QuickActionId[]>();

/** `changeAt` (F658): where "Change buttons" stands, away from the buttons used every day; undefined: under the buttons. */
export function QuickActions({ changeAt }: { changeAt?: HTMLElement | null } = {}) {
  const { snapshot, updateGym } = useCrm();
  const online = Boolean(useAuth().session?.online);
  const role = useRole();
  const owner = useCan()('eraseOrDemo');
  const gymId = snapshot.gym.gymId;
  const gymList = snapshot.gym.quickButtons;
  /** The list being edited, or on its way to the server; null = show what is saved. */
  const [edited, setEdited] = useState<QuickActionId[] | null>(null);
  const ids = edited ?? quickFor(gymList, readSaved(gymId));
  const [editing, setEditing] = useState(false);
  const buttons = quickButtons(ids, (p) => canOpen(role, p));

  // R-1211: one save at a time decides what shows. `opens` counts the openings of the sheet, `saves` the saves: a save
  // that ends late never closes a sheet that was opened again since, and an older save never speaks for a newer one.
  const opens = useRef(0);
  const saves = useRef(0);
  /** What the gym has, as far as the open sheet knows: also a list on its way; null = a save failed, and may still land. */
  const base = useRef<QuickActionId[] | null>([]);
  const sheetOpen = useRef(false);
  /** The opening of the sheet whose list is on its way; null = nothing is on its way. */
  const [savingFor, setSavingFor] = useState<number | null>(null);
  const [failed, showFailed] = useState<QuickActionId[] | null>(() => unsaved.get(gymId) ?? null);
  const setFailed = useCallback(
    (list: QuickActionId[] | null) => {
      if (list) unsaved.set(gymId, list);
      else unsaved.delete(gymId);
      showFailed(list);
    },
    [gymId],
  );
  const busy = savingFor !== null && savingFor === opens.current;

  // A save that got no answer can still land by itself: then there is nothing left to say.
  const landed = failed !== null && Array.isArray(gymList) && sameQuick(gymList, failed);
  useEffect(() => {
    if (!landed) return;
    base.current = failed;
    setFailed(null);
  }, [landed, failed, setFailed]);

  const send = async (list: QuickActionId[]) => {
    const n = ++saves.current;
    const from = opens.current;
    setSavingFor(from);
    setFailed(null);
    try {
      await updateGym({ quickButtons: list });
      if (n !== saves.current) return;
      base.current = list;
      if (from === opens.current) {
        sheetOpen.current = false;
        setEditing(false);
        setEdited(null);
      }
    } catch (e) {
      console.warn('[quick actions] the buttons were not saved', e instanceof Error ? e.message : e);
      if (n !== saves.current) return;
      base.current = null;
      setFailed(list);
      if (!sheetOpen.current) setEdited(null);
    }
    setSavingFor(null);
  };

  const closeSheet = () => {
    sheetOpen.current = false;
    setEditing(false);
  };
  const dropEdit = () => {
    setEdited(null);
    setFailed(null);
  };
  /** "Done" waits for the answer; every other way out closes at once and the save goes on. */
  const finish = (how: 'done' | 'close') => {
    if (busy) {
      if (how === 'close') closeSheet();
      return;
    }
    const list = base.current === null ? [...ids] : quickToSave(ids, base.current, Array.isArray(gymList), how);
    if (how === 'close' || !list) closeSheet();
    if (list) void send(list);
    else dropEdit();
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
    setEdited(next);
    setSaid(placeWords(a.label, next, a.id));
    setFocusNext({ id: a.id, want: dir < 0 ? 'earlier' : 'later' });
  };
  const tick = (a: QuickAction) => {
    const now = Date.now();
    if (!acceptToggle(lastTick.current, a.id, now)) return;
    lastTick.current = { id: a.id, at: now };
    const next = toggleQuick(ids, a.id);
    setEdited(next);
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
    opens.current += 1;
    sheetOpen.current = true;
    base.current = savingFor !== null ? ids : quickFor(gymList, readSaved(gymId));
    setFailed(null);
    setEdited(ids);
    setEditing(true);
  };

  return (
    <nav aria-label={t('Quick actions')} style={{ marginBottom: space.lg }}>
      {buttons.length > 0 ? (
        // On a computer the buttons fill the line and each name stands on one line; two in a row on a phone, as before.
        <div data-testid="quick-buttons" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(172px, max(150px, calc(50% - 4px))), 1fr))', maxWidth: buttons.length * 320, gridAutoRows: '1fr', gap: space.sm }}>
          {buttons.map((b) => (
            <Link key={b.id} to={b.path} style={{ display: 'grid' }}>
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
      {failed && owner && !editing ? (
        <div style={{ marginTop: space.sm }}>
          <ErrorBanner>
            <p style={{ margin: 0 }}>{t('Could not save. Check your internet and try again.')}</p>
            <div style={{ marginTop: space.sm }}>
              <Button
                variant="ghost"
                data-testid="quick-save-again"
                onClick={() => {
                  // The new buttons show at once, as after the X; no answer brings this line back.
                  setEdited(failed);
                  void send(failed);
                }}
              >
                {t('Try again')}
              </Button>
            </div>
          </ErrorBanner>
        </div>
      ) : null}
      {owner ? elsewhere(changeAt,
        <button
          type="button"
          data-testid="quick-change-buttons"
          onClick={openSheet}
          style={{ marginTop: space.xs, minHeight: TOUCH, background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: color.inkSecondary, fontFamily: font.body, fontSize: 14, fontWeight: 700 }}
        >
          {t('Change buttons')}
        </button>,
      ) : null}
      {editing ? (
        <Sheet
          title={t('Quick buttons')}
          onClose={() => finish('close')}
          footer={
            <>
              {failed ? (
                <Button
                  variant="ghost"
                  data-testid="quick-sheet-close"
                  onClick={() => {
                    closeSheet();
                    dropEdit();
                  }}
                >
                  {t('Close')}
                </Button>
              ) : null}
              <Button data-testid="quick-sheet-done" disabled={busy} onClick={() => finish('done')}>
                {busy ? t('Saving…') : t('Done')}
              </Button>
            </>
          }
        >
          {failed ? (
            <ErrorBanner>
              <p style={{ margin: 0 }}>{t('Could not save. Check your internet and try again.')}</p>
              <p style={{ margin: `${space.xs}px 0 0` }}>{t('Your change may still be saved when the internet is back.')}</p>
            </ErrorBanner>
          ) : null}
          <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
            {t('Pick up to {max} buttons and put them in order. Staff see only the ones they may use.', { max: MAX_QUICK })}
            {online ? ` ${t('Every phone and computer of this gym shows these buttons.')}` : ''}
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
                    <input type="checkbox" data-quick={a.id} checked={on} disabled={full || busy} onChange={() => tick(a)} style={{ width: 20, height: 20 }} />
                    {t(a.label)}
                  </label>
                  {on ? (
                    <>
                      <Button data-testid="quick-earlier" variant="quiet" disabled={busy || at === 0} onClick={() => move(a, -1)} ariaLabel={`Move ${a.label} earlier`}>
                        ↑
                      </Button>
                      <Button data-testid="quick-later" variant="quiet" disabled={busy || at === ids.length - 1} onClick={() => move(a, 1)} ariaLabel={`Move ${a.label} later`}>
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

/** Draws `node` in another place of the page; null: that place is not on the page yet, so nothing for this moment. */
function elsewhere(place: HTMLElement | null | undefined, node: ReactNode): ReactNode {
  if (place === undefined) return node;
  return place ? createPortal(node, place) : null;
}
