/**
 * F658 (R-1415): a closed row of the calm Today page. Its name on the left and its number under it, so most days nobody
 * has to open it. The same button as the bell's folds (WhatsNew.tsx NewsFold). What is inside is drawn only when it is
 * open. Which rows are open is kept in this browser for each gym and role: the owner's open money rows never open for the
 * front desk on the same computer.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { Chevron } from './BellInbox';
import { Icon } from './icons';
import { PlainCard, TOUCH, color, font, space } from './kit';

type IconName = Parameters<typeof Icon>[0]['name'];

const keyFor = (gymId: string, role: string) => `forgeai.todayFolds.v1.${gymId}.${role}`;

function read(key: string): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch (e) {
    console.warn('[today] open rows unreadable', e);
    return [];
  }
}

/** The rows this browser left open. A private window forgets them: then all are closed. */
export function useFolds(gymId: string, role: string): { isOpen: (id: string) => boolean; toggle: (id: string) => void } {
  const key = keyFor(gymId, role);
  const [state, setState] = useState(() => ({ key, ids: read(key) }));
  const ids = state.key === key ? state.ids : read(key);
  const toggle = useCallback(
    (id: string) => {
      const had = read(key);
      const now = had.includes(id) ? had.filter((x) => x !== id) : [...had, id];
      try {
        localStorage.setItem(key, JSON.stringify(now));
      } catch (e) {
        console.warn('[today] open rows not kept', e);
      }
      setState((s) => {
        const was = s.key === key ? s.ids : had;
        return { key, ids: was.includes(id) ? was.filter((x) => x !== id) : [...was, id] };
      });
    },
    [key],
  );
  return { isOpen: (id) => ids.includes(id), toggle };
}

export function Fold({
  id,
  icon,
  name,
  closed,
  open,
  onToggle,
  first = false,
  keepTitles = false,
  prefix = 'today-fold',
  sign,
  count,
  children,
}: {
  /** Its name in the browser's memory and in the tests ("today-fold-<id>"). */
  id: string;
  icon: IconName;
  name: string;
  /** The number or the word that shows while it is closed. */
  closed?: string | null;
  open: boolean;
  onToggle: () => void;
  first?: boolean;
  /** Two cards inside: each keeps its own title. */
  keepTitles?: boolean;
  /** F687: the same row outside Today: its own test name, a sign in place of the icon, and how many people are in it. */
  prefix?: string;
  sign?: ReactNode;
  count?: number;
  children: ReactNode;
}) {
  const boxId = useId();
  const box = useRef<HTMLElement>(null);
  const tapped = useRef(false);
  // What a tap opened is moved into view; a row that was open already never moves the page.
  useEffect(() => {
    if (open && tapped.current) box.current?.scrollIntoView({ block: 'nearest' });
    tapped.current = false;
  }, [open]);
  return (
    <section ref={box} data-testid={`${prefix}-${id}`} style={{ borderTop: first ? 'none' : `1px solid ${color.border}`, scrollMarginBottom: 80 }}>
      <h3 style={{ margin: 0 }}>
        <button
          type="button"
          data-testid={`${prefix}-${id}-button`}
          className="tap-row bell-fold"
          aria-expanded={open}
          aria-controls={boxId}
          onClick={() => {
            tapped.current = true;
            onToggle();
          }}
          style={{
            width: '100%',
            minHeight: TOUCH + 12,
            display: 'flex',
            alignItems: 'center',
            gap: space.md,
            padding: `${space.sm}px 0`,
            border: 'none',
            background: 'transparent',
            color: color.ink,
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <span aria-hidden style={{ display: 'grid', placeItems: 'center', width: 24, color: color.inkSecondary, flexShrink: 0 }}>
            {sign ?? <Icon name={icon} size={20} />}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontFamily: font.body, fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{name}</span>
            {closed && !open ? (
              <span data-testid={`${prefix}-${id}-closed`} style={{ display: 'block', fontFamily: font.body, fontSize: 13, fontWeight: 400, lineHeight: 1.45, color: color.inkSecondary }}>
                {closed}
              </span>
            ) : null}
          </span>
          {count !== undefined && <span style={{ flexShrink: 0, fontFamily: font.body, fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{count}</span>}
          <Chevron dir={open ? 'up' : 'down'} />
        </button>
      </h3>
      <div id={boxId}>
        {open ? (
          <div className="fold-in" style={{ padding: `${space.xs}px 0 ${space.lg}px` }}>
            <PlainCard title={keepTitles}>{children}</PlainCard>
          </div>
        ) : null}
      </div>
    </section>
  );
}
