/**
 * CRM UI kit — the primitives every screen is built from.
 *
 * Styling stays inline (matching the existing dashboard) with one exception:
 * anything that needs a media query lives in `index.css`, because inline styles
 * cannot express one. The layout switch itself is done in JS via `useMediaQuery`
 * so the shell can render a genuinely different structure on a phone rather than
 * a squashed desktop one.
 *
 * Accessibility is built in here rather than retrofitted (the mobile app is paying
 * for that lesson under W5): every control is a real button/input/label, focus is
 * never removed, hit targets are >= 44px, and status is carried by text as well as
 * colour.
 */

import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

import { color, font, gradients, radius, space } from '../../theme';
import { t } from '../lang/lang';
import { CLOSE_WORDS } from '../logic/formTyped';
import { NEEDS_INTERNET_WORDS, useOffline } from './offlineContext';

/** Minimum comfortable touch target. Google and Apple both land near 44px. */
export const TOUCH = 44;

// ---------------------------------------------------------------- responsive

/**
 * Track a media query.
 *
 * Listens to BOTH the MediaQueryList `change` event and window `resize`, because
 * the former is not dependable everywhere — under viewport emulation it can be
 * skipped entirely, which left the desktop sidebar rendered at phone width with the
 * page scrolling sideways. Two components using this hook disagreeing about the
 * layout is the exact failure that produces, so it re-reads on any resize as well.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    window.addEventListener('resize', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('resize', onChange);
    };
  }, [query]);

  return matches;
}

/** True on phone-width screens, where the shell switches to a bottom nav. */
export function useIsCompact(): boolean {
  return useMediaQuery('(max-width: 860px)');
}

// ---------------------------------------------------------------- surfaces

/**
 * F658: a card that stands inside another card or under a row that is its title already (Today's request cards and closed
 * rows). 'card' and 'titled': the next Card draws no box of its own; under 'card' its title is only for screen readers.
 * A sheet, and a card inside that card, are drawn as always.
 */
type Plain = 'no' | 'card' | 'titled' | 'hide-title';
/**
 * R-1415 (TF-625 and its family): a part of a page that can be closed (Today's request cards) gives this to what is in it.
 * Each sheet says here that it is open, and that it is gone. So the part is never closed around an open sheet, whoever
 * opened it: a tap, an alert, or an answer of the server that came late.
 */
export const SheetHomeContext = createContext<((opened: boolean) => void) | null>(null);
/** The same for an answer in words (ErrorBanner): it can come late too, and in a closed part nobody would read it. */
export const AnswerHomeContext = createContext<(() => void) | null>(null);
/** The sheets that are open now, and how the page scrolled before the first one. */
let openSheets = 0;
let pageOverflow = '';
const PlainContext = createContext<Plain>('no');

export function PlainCard({ title = false, children }: { title?: boolean; children: ReactNode }) {
  return <PlainContext.Provider value={title ? 'titled' : 'card'}>{children}</PlainContext.Provider>;
}

export function Card({
  children,
  style,
  pad = space.xl,
}: {
  children: ReactNode;
  style?: CSSProperties;
  pad?: number;
}) {
  const plain = useContext(PlainContext);
  if (plain === 'card' || plain === 'titled') {
    return (
      <PlainContext.Provider value={plain === 'card' ? 'hide-title' : 'no'}>
        <div style={{ minWidth: 0, ...style, margin: undefined, marginTop: undefined, marginBottom: undefined, borderColor: undefined }}>{children}</div>
      </PlainContext.Provider>
    );
  }
  return (
    <div
      style={{
        background: color.surface,
        border: `1px solid ${color.border}`,
        borderRadius: radius.lg,
        padding: pad,
        minWidth: 0,
        ...style,
      }}
    >
      {plain === 'no' ? children : <PlainContext.Provider value="no">{children}</PlainContext.Provider>}
    </div>
  );
}

/**
 * F198 (R-389): the small "new feature" dot (8 px, the accent colour, never a number). Screen readers
 * hear "New". `data-new-dot` lets the journeys find it.
 */
export function NewDot() {
  return (
    <span
      data-new-dot=""
      style={{
        display: 'inline-block',
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: color.accent,
        flexShrink: 0,
        verticalAlign: 'middle',
      }}
    >
      <span style={visuallyHidden}>New</span>
    </span>
  );
}

/** F198: what sits beside this page's heading (a NewDot on a new feature's page; set by the app shell). */
export const PageMarkContext = createContext<ReactNode>(null);
/** F685: the button of this page's help videos, after the mark; null = no video (set by PageVideosProvider). */
export const PageHelpContext = createContext<ReactNode>(null);

export function PageHeader({
  title,
  subtitle,
  beside = false,
  actions,
}: {
  title: string;
  subtitle?: string;
  /** F658: on a phone the subtitle stands at the right of the title, so the page starts one line higher. */
  beside?: boolean;
  actions?: ReactNode;
}) {
  const compact = useIsCompact();
  const mark = useContext(PageMarkContext);
  const help = useContext(PageHelpContext);
  const oneLine = beside && compact;
  const heading = (
    <h1
      style={{
        margin: 0,
        fontFamily: font.display,
        fontSize: 24,
        fontWeight: 700,
        color: color.ink,
        letterSpacing: -0.3,
      }}
    >
      {title}
    </h1>
  );
  return (
    <header
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: space.md,
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        marginBottom: space.xl,
      }}
    >
      <div style={oneLine ? { width: '100%', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md } : { minWidth: 0 }}>
        {mark || help ? (
          // Beside the heading, outside the h1: the heading's name stays the page's name.
          <div style={{ display: 'flex', alignItems: 'center', gap: space.sm }}>
            {heading}
            {mark}
            {help}
          </div>
        ) : (
          heading
        )}
        {subtitle && (
          <p style={{ margin: oneLine ? 0 : '4px 0 0', color: color.inkSecondary, fontFamily: font.body, fontSize: 14, whiteSpace: oneLine ? 'nowrap' : undefined }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions &&
        (compact ? (
          // On a phone the buttons share the full row. Left alone they
          // hung under the title at their own widths, anchored to nothing.
          // UAT U-A15 (17 Oct 2026): a row, not a one-row grid, so buttons that do not fit (Edit,
          // Collect payment, Sell membership in a wider font: before the web font loads, or
          // offline) go onto a second line instead of pushing the page wider than the phone.
          // index.css `.page-actions > *` lets each one grow to share its line.
          <div className="page-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, width: '100%' }}>
            {actions}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap' }}>{actions}</div>
        ))}
    </header>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  if (useContext(PlainContext) === 'hide-title') {
    return (
      <>
        <h2 style={visuallyHidden}>{children}</h2>
        {action ? <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: space.sm }}>{action}</div> : null}
      </>
    );
  }
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.md,
        margin: `0 0 ${space.lg}px`,
      }}
    >
      <h2 style={{ margin: 0, fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>
        {children}
      </h2>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------- data display

/** Read by screen readers, never seen. */
const visuallyHidden: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

export function StatTile({
  label,
  value,
  sub,
  tone,
  onClick,
  fullValue,
  'data-testid': testId,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'accent' | 'good' | 'warn' | 'critical';
  onClick?: () => void;
  /** The exact figure behind a short one (₹1.2L → ₹1,23,456), on hover and for screen readers. */
  fullValue?: string;
  'data-testid'?: string;
}) {
  const valueColor =
    tone === 'good'
      ? color.goodText
      : tone === 'critical'
        ? color.criticalText
        : tone === 'warn'
          ? color.warning
          : tone === 'accent'
            ? color.accentBright
            : color.ink;

  const body = (
    <>
      <div
        title={fullValue}
        style={{
          fontFamily: font.mono,
          fontSize: 28,
          fontWeight: 700,
          color: valueColor,
          lineHeight: 1.15,
          overflowWrap: 'anywhere',
        }}
      >
        {fullValue ? (
          <>
            <span aria-hidden="true">{value}</span>
            <span style={visuallyHidden}>{fullValue}</span>
          </>
        ) : (
          value
        )}
      </div>
      <div
        style={{
          fontFamily: font.body,
          fontSize: 12,
          color: color.inkMuted,
          marginTop: 6,
          textTransform: 'uppercase',
          letterSpacing: 0.6,
        }}
      >
        {label}
      </div>
      {sub && (
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary, marginTop: 4 }}>
          {sub}
        </div>
      )}
    </>
  );

  const shell: CSSProperties = {
    background: color.surface,
    border: `1px solid ${color.border}`,
    borderRadius: radius.lg,
    padding: space.lg,
    minWidth: 0,
    textAlign: 'left',
    width: '100%',
    // A <button> centres its content vertically, so a clickable tile's number sat
    // 8px lower than the plain tiles beside it. Every tile now starts at the top.
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-start',
    alignItems: 'stretch',
    font: 'inherit',
    color: 'inherit',
  };

  if (!onClick) return <div data-testid={testId} style={shell}>{body}</div>;
  return (
    <button type="button" data-testid={testId} onClick={onClick} style={{ ...shell, cursor: 'pointer', appearance: 'none' }}>
      {body}
    </button>
  );
}

export type Tone = 'good' | 'warn' | 'critical' | 'muted' | 'accent';

const TONE_TEXT: Record<Tone, string> = {
  good: color.goodText,
  warn: color.warning,
  critical: color.criticalText,
  muted: color.inkSecondary,
  accent: color.accentBright,
};

/** `wrap`: a name that people type can be longer than a phone is wide; it then takes a second line. */
export function Pill({ children, tone = 'muted', wrap = false }: { children: ReactNode; tone?: Tone; wrap?: boolean }) {
  return (
    <span
      style={{
        display: 'inline-block',
        fontFamily: font.body,
        fontSize: 11,
        fontWeight: 700,
        color: TONE_TEXT[tone],
        background: color.surfaceSunken,
        border: `1px solid ${color.border}`,
        borderRadius: radius.pill,
        padding: '3px 9px',
        whiteSpace: wrap ? 'normal' : 'nowrap',
        overflowWrap: wrap ? 'anywhere' : undefined,
      }}
    >
      {children}
    </span>
  );
}

export function Avatar({ text, size = 36 }: { text: string; size?: number }) {
  return (
    <div
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: radius.pill,
        background: color.accentSoft,
        border: `1px solid ${color.border}`,
        display: 'grid',
        placeItems: 'center',
        fontFamily: font.body,
        fontWeight: 700,
        fontSize: size * 0.36,
        color: color.accentBright,
        flexShrink: 0,
      }}
    >
      {text}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'grid',
        gap: space.sm,
        justifyItems: 'center',
        textAlign: 'center',
        padding: `${space.xxxl}px ${space.xl}px`,
        color: color.inkSecondary,
        fontFamily: font.body,
      }}
    >
      <div style={{ fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>
        {title}
      </div>
      {body && <div style={{ fontSize: 14, maxWidth: 380 }}>{body}</div>}
      {action && <div style={{ marginTop: space.sm }}>{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- controls

/** Run a click handler; an async one's uncaught error is logged, never dropped. */
export function runClick(handler: () => unknown): void {
  try {
    const out = handler();
    if (out instanceof Promise) out.catch((e: unknown) => console.error('[ForgeErr] button', e));
  } catch (e) {
    console.error('[ForgeErr] button', e);
    throw e;
  }
}

export function Button({
  children,
  onClick,
  type = 'button',
  disabled,
  variant = 'primary',
  tone,
  full,
  ariaLabel,
  wrap,
  needsInternet,
  'data-testid': testId,
}: {
  children: ReactNode;
  /** The hidden test name on the <button> itself (scripts/ci/button_names.py). */
  'data-testid'?: string;
  /**
   * May be async (15 Oct 2026, promise ratchet): an error the handler did not catch itself is
   * logged as [ForgeErr] here instead of vanishing as an unhandled rejection.
   */
  onClick?: () => unknown;
  type?: 'button' | 'submit';
  disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'quiet';
  tone?: 'danger';
  full?: boolean;
  /**
   * Overrides the visible text for screen readers. Needed wherever the same short
   * label repeats down a list: forty rows of "Undo, button" with no indication of
   * whose check-in each one removes is unusable, and undo is the only destructive
   * control in the product.
   */
  ariaLabel?: string;
  /** Let a long label (a member's name) wrap onto a second line instead of overflowing. */
  wrap?: boolean;
  /**
   * Offline front desk, step 3: this action cannot be kept for later. While the gym's server cannot
   * be reached the button is greyed out with "Needs internet" under it.
   */
  needsInternet?: boolean;
}) {
  const offline = useOffline().offline && needsInternet === true;
  disabled = disabled || offline;
  const danger = tone === 'danger';
  const base: CSSProperties = {
    appearance: 'none',
    minHeight: TOUCH,
    padding: '10px 18px',
    borderRadius: radius.pill,
    fontFamily: font.body,
    fontWeight: 700,
    fontSize: 14,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.45 : 1,
    width: full ? '100%' : undefined,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    ...(wrap
      ? { whiteSpace: 'normal', textAlign: 'center', overflowWrap: 'anywhere', lineHeight: 1.25, minWidth: 0 }
      : { whiteSpace: 'nowrap' }),
  };

  const skin: CSSProperties =
    variant === 'primary'
      ? {
          border: 'none',
          background: danger ? color.critical : gradients.ember,
          color: danger ? '#FFF' : '#1F0D05',
        }
      : variant === 'ghost'
        ? {
            border: `1px solid ${color.borderStrong}`,
            background: 'transparent',
            color: danger ? color.criticalText : color.ink,
          }
        : {
            border: '1px solid transparent',
            background: 'transparent',
            color: danger ? color.criticalText : color.inkSecondary,
          };

  const button = (
    <button
      type={type}
      onClick={onClick ? () => runClick(onClick) : undefined}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-description={offline ? NEEDS_INTERNET_WORDS : undefined}
      data-testid={testId}
      style={{ ...base, ...skin }}
    >
      {children}
    </button>
  );
  if (!offline) return button;
  return (
    <span style={{ display: 'inline-grid', gap: 2, justifyItems: 'center', width: full ? '100%' : undefined }}>
      {button}
      <span style={{ fontFamily: font.body, fontSize: 11, color: color.inkMuted }}>{NEEDS_INTERNET_WORDS}</span>
    </span>
  );
}

const fieldShell: CSSProperties = {
  width: '100%',
  minHeight: TOUCH,
  background: color.surfaceSunken,
  border: `1px solid ${color.borderStrong}`,
  borderRadius: radius.md,
  padding: '10px 12px',
  color: color.ink,
  fontFamily: font.body,
  fontSize: 15, // >=16 avoids iOS zoom-on-focus; 15 is the compromise with density
  outline: 'none',
};

function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return (
    <label
      htmlFor={htmlFor}
      style={{
        display: 'block',
        fontFamily: font.body,
        fontSize: 12,
        color: color.inkSecondary,
        marginBottom: 5,
      }}
    >
      {children}
    </label>
  );
}

/** The tallest an autoGrow box gets before it scrolls inside: about 26 lines, so only a very long note scrolls. */
export const AUTO_GROW_MAX_PX = 600;

/** Sets a textarea's height to show all its lines (box-sizing is border-box, so the 1 px borders are added). */
function fitToLines(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  const full = el.scrollHeight + el.offsetHeight - el.clientHeight;
  el.style.height = `${Math.min(full, AUTO_GROW_MAX_PX)}px`;
  el.style.overflowY = full > AUTO_GROW_MAX_PX ? 'auto' : 'hidden';
}

export function TextField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  error,
  hint,
  prefix,
  autoFocus,
  inputMode,
  multiline,
  autoGrow,
  autoComplete = 'off',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** R-580: 'tel-national' on a box for the person's OWN mobile, so the keyboard offers it; 'off' everywhere else. */
  autoComplete?: 'off' | 'tel-national';
  type?: string;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  prefix?: string;
  autoFocus?: boolean;
  inputMode?: 'text' | 'numeric' | 'tel' | 'decimal' | 'email';
  multiline?: boolean;
  /** Multiline only: the box grows to show every line (on load and while typing) up to AUTO_GROW_MAX_PX, then scrolls. */
  autoGrow?: boolean;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const grow = Boolean(multiline && autoGrow);
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!grow || !el) return;
    fitToLines(el);
    if (typeof ResizeObserver === 'undefined') return;
    // A wider or narrower box wraps differently (phone turned, sheet opened), so fit again when the width changes.
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fitToLines(el);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [grow, value]);
  const invalid = Boolean(error);
  const border = invalid ? color.critical : color.borderStrong;
  // Without this the error text is an unassociated div: `aria-invalid` announces
  // THAT the field is wrong but never WHY.
  const describedBy = error || hint ? noteId : undefined;

  return (
    <div style={{ marginTop: space.md, minWidth: 0 }}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div style={{ display: 'flex', alignItems: 'stretch' }}>
        {prefix && (
          <span
            aria-hidden
            style={{
              display: 'grid',
              placeItems: 'center',
              padding: '0 10px',
              background: color.surfaceSunken,
              border: `1px solid ${border}`,
              borderRight: 'none',
              borderRadius: `${radius.md}px 0 0 ${radius.md}px`,
              color: color.inkSecondary,
              fontFamily: font.mono,
              fontSize: 14,
            }}
          >
            {prefix}
          </span>
        )}
        {multiline ? (
          <textarea
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            rows={3}
            ref={areaRef}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            style={{ ...fieldShell, border: `1px solid ${border}`, resize: grow ? 'none' : 'vertical', minHeight: 80 }}
          />
        ) : (
          <input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            type={type}
            inputMode={inputMode}
            placeholder={placeholder}
            autoFocus={autoFocus}
            autoComplete={autoComplete}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            style={{
              ...fieldShell,
              border: `1px solid ${border}`,
              borderRadius: prefix ? `0 ${radius.md}px ${radius.md}px 0` : radius.md,
            }}
          />
        )}
      </div>
      {(error || hint) && (
        <div
          id={noteId}
          style={{
            fontFamily: font.body,
            fontSize: 12,
            color: invalid ? color.criticalText : color.inkMuted,
            marginTop: 5,
          }}
        >
          {error ?? hint}
        </div>
      )}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  error?: string | null;
}) {
  const id = useId();
  return (
    <div style={{ marginTop: space.md, minWidth: 0 }}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        style={{ ...fieldShell, border: `1px solid ${error ? color.critical : color.borderStrong}` }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} style={{ background: color.surface }}>
            {o.label}
          </option>
        ))}
      </select>
      {error && (
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.criticalText, marginTop: 5 }}>
          {error}
        </div>
      )}
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** The box's name for screen readers, when the placeholder is shortened to fit a phone. */
  label?: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type="search"
      placeholder={placeholder}
      aria-label={label ?? placeholder}
      style={{ ...fieldShell, maxWidth: 360 }}
    />
  );
}

/**
 * Filter chips. `role="group"` + `aria-pressed`, NOT tablist/tab: these do not
 * control tab panels, and a screen reader announcing "tab 3 of 6" for a filter is
 * actively misleading.
 */
export function ChipToggle({
  options,
  value,
  onChange,
  label,
  variant = 'filter',
  wrap = false,
}: {
  /** `dot` (F198, tabs only): a new feature sits behind this tab. */
  options: { value: string; label: string; count?: number; dot?: boolean }[];
  value: string;
  onChange: (v: string) => void;
  label: string;
  /**
   * A few choices that must all be seen at once (Messages & offers' kinds of message): wrap onto a
   * second line on a phone instead of scrolling sideways, where the last chips hide off-screen.
   */
  wrap?: boolean;
  /**
   * `tabs` switches between sections of a screen and is drawn as one segmented
   * control; `filter` narrows a list and is drawn as separate chips. They used to be
   * the same pill, so a screen showed two identical rows that did different things.
   */
  variant?: 'filter' | 'tabs';
}) {
  const compact = useIsCompact();

  if (variant === 'tabs') {
    return (
      <div
        role="group"
        aria-label={label}
        style={{
          display: 'inline-flex',
          maxWidth: '100%',
          gap: 2,
          padding: 3,
          borderRadius: radius.pill,
          background: color.surfaceSunken,
          border: `1px solid ${color.border}`,
        }}
      >
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <button
              key={o.value}
              aria-pressed={selected}
              type="button"
              onClick={() => onChange(o.value)}
              style={{
                appearance: 'none',
                minHeight: TOUCH - 4,
                // R-86: three tabs on a 360 px phone (Messages | Workout offer | Reminders) need the
                // room; two keep the roomier padding.
                padding: compact && options.length > 2 ? '6px 12px' : '6px 18px',
                borderRadius: radius.pill,
                border: `1px solid ${selected ? color.borderStrong : 'transparent'}`,
                background: selected ? color.surfaceRaised : 'transparent',
                color: selected ? color.ink : color.inkSecondary,
                fontFamily: font.body,
                fontSize: 14,
                fontWeight: selected ? 700 : 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flex: compact ? '1 1 0' : undefined,
              }}
            >
              {o.label}
              {o.count !== undefined && (
                <span style={{ marginLeft: 6, color: selected ? color.accentBright : color.inkMuted }}>{o.count}</span>
              )}
              {o.dot ? (
                <span style={{ marginLeft: 6 }}>
                  <NewDot />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={label}
      style={{
        display: 'flex',
        gap: space.sm,
        // One row that scrolls sideways on a phone: wrapping left three ragged rows
        // with a single chip stranded on the last one.
        flexWrap: compact && !wrap ? 'nowrap' : 'wrap',
        overflowX: compact && !wrap ? 'auto' : undefined,
        scrollbarWidth: 'none',
        minWidth: 0,
      }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            data-testid={`chip-${o.value}`}
            aria-pressed={selected}
            type="button"
            onClick={() => onChange(o.value)}
            style={{
              appearance: 'none',
              minHeight: TOUCH,
              padding: '6px 14px',
              borderRadius: radius.pill,
              border: `1px solid ${selected ? 'transparent' : color.borderStrong}`,
              background: selected ? color.accentSoft : 'transparent',
              color: selected ? color.accentBright : color.inkSecondary,
              fontFamily: font.body,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              // A long choice (F673, in Hinglish) takes a second line and never leaves the screen.
              whiteSpace: wrap ? 'normal' : 'nowrap',
              maxWidth: wrap ? '100%' : undefined,
              flexShrink: 0,
            }}
          >
            {o.label}
            {o.count !== undefined && (
              <span style={{ marginLeft: 6, color: selected ? color.accentBright : color.inkMuted }}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- overlay

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The dimmed layer a Sheet sits on. Exported for the test lane (C7-15). */
export function sheetOverlayStyle(compact: boolean): CSSProperties {
  return {
    position: 'fixed',
    inset: 0,
    zIndex: 50,
    display: 'grid',
    placeItems: compact ? 'stretch' : 'center',
    // A definite row on a phone. Without it the grid row grew to fit the form,
    // `maxHeight: 100%` resolved against that, and a long form (Add product)
    // pushed its Save button 1,500px below a screen that cannot scroll.
    gridTemplateRows: compact ? 'minmax(0, 1fr)' : undefined,
    // Admin audit C7-15: the same for the column. An "auto" column grew to the widest unbreakable
    // line (Freeze / extra days came out 595 px on a 390 px phone), so the close button and Save
    // sat off-screen on a page that cannot scroll sideways.
    gridTemplateColumns: 'minmax(0, 1fr)',
    background: 'rgba(3, 4, 8, 0.72)',
    padding: compact ? 0 : space.xl,
  };
}

/** R-1314: the question of a form with typed words (useCloseAsk). While it stands, the form under it cannot be used. */
export interface SheetAsk {
  words: string;
  stay?: 'stay' | 'close';
  onClose: () => void;
  onKeep: () => void;
}

/**
 * Modal sheet. Full-height on a phone (where it reads as a page), centred card on
 * desktop.
 *
 * Escape closes, focus moves in on open and is RESTORED to whatever opened it on
 * close, and Tab is trapped inside. Without the trap, `aria-modal="true"` tells a
 * screen reader the rest of the page is inert while the keyboard walks straight
 * out into it and operates the obscured form behind.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  wide,
  steps,
  ask,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** R-978: a step-by-step form with a step list and a live bill beside it (the widest sheet). */
  steps?: boolean;
  /** R-1314: the question before the form closes. It takes the place of the footer. */
  ask?: SheetAsk;
}) {
  const compact = useIsCompact();
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const askRef = useRef<HTMLDivElement>(null);
  // The box that was typed in last. Of the body only: a click on the cross moves the focus before the question opens.
  const lastInBody = useRef<HTMLElement | null>(null);
  // Admin audit C7-16 (16 Oct 2026): the latest onClose, read when it is needed. The setup below
  // depended on onClose, and every redraw (the 15-second refresh, the shop's 30-second clock) hands
  // a new one, so the setup re-ran and pulled the focus to the panel: the phone keyboard closed
  // mid-amount. Now the setup runs once per opening.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // While the question stands, Escape and the cross mean "Keep typing": a second Escape never loses work.
  if (ask) onCloseRef.current = ask.onKeep;

  // Before the first picture: the part of the page around this sheet opens with it.
  const home = useContext(SheetHomeContext);
  useLayoutEffect(() => {
    home?.(true);
    return () => home?.(false);
  }, [home]);

  const asking = ask !== undefined;
  const asked = useRef(false);
  useEffect(() => {
    const body = bodyRef.current;
    if (asking) {
      asked.current = true;
      // Set by hand: this React does not know the attribute. An old browser without it only lets the desk type on.
      body?.setAttribute('inert', '');
      askRef.current?.querySelector<HTMLElement>('[data-testid="form-close-keep"]')?.focus();
      return;
    }
    if (!asked.current) return;
    asked.current = false;
    body?.removeAttribute('inert');
    const last = lastInBody.current;
    (last && document.contains(last) ? last : panelRef.current)?.focus();
  }, [asking]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;

      const panel = panelRef.current;
      if (!panel) return;
      const focusable = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => (el.offsetParent !== null || el === panel) && !el.closest('[inert]'),
      );
      if (focusable.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (active && !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    // R-1415: counted, so the page scrolls again when the last sheet goes, in whatever order they close.
    if (openSheets === 0) pageOverflow = document.body.style.overflow;
    openSheets += 1;
    document.body.style.overflow = 'hidden';
    // R-1392: from now on an error that comes is scrolled into view (ErrorBanner), not one that stood there at the opening.
    const drawn = requestAnimationFrame(() => {
      const panel = panelRef.current;
      panel?.setAttribute('data-open', '');
      // R-1415: the card around it was closed until now, and a hidden sheet cannot take the keyboard.
      if (panel && !document.activeElement?.closest('[aria-modal="true"]')) panel.focus();
    });

    return () => {
      cancelAnimationFrame(drawn);
      document.removeEventListener('keydown', onKey);
      openSheets -= 1;
      if (openSheets === 0) document.body.style.overflow = pageOverflow;
      // Return the keyboard to where it came from, not to the top of the page.
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  return (
    <div style={sheetOverlayStyle(compact)}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{
          background: color.surfaceRaised,
          border: `1px solid ${color.border}`,
          borderRadius: compact ? 0 : radius.lg,
          width: '100%',
          maxWidth: compact ? undefined : steps ? 1080 : wide ? 720 : 520,
          maxHeight: compact ? '100%' : '90vh',
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          outline: 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space.md,
            padding: `${space.lg}px ${space.xl}px`,
            borderBottom: `1px solid ${color.border}`,
          }}
        >
          <h2 style={{ margin: 0, fontFamily: font.display, fontSize: 17, fontWeight: 600, color: color.ink }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="Close"
            style={{
              appearance: 'none',
              background: 'transparent',
              border: 'none',
              color: color.inkSecondary,
              fontSize: 22,
              lineHeight: 1,
              cursor: 'pointer',
              minWidth: TOUCH,
              minHeight: TOUCH,
            }}
          >
            ×
          </button>
        </div>

        <div
          ref={bodyRef}
          onFocusCapture={(e) => {
            lastInBody.current = e.target as HTMLElement;
          }}
          style={{ padding: `${space.md}px ${space.xl}px ${space.xl}px`, overflowY: 'auto', flex: 1 }}
        >
          {/* F658: a form opened from a card without a box of its own keeps its own cards and titles. */}
          <PlainContext.Provider value="no">{children}</PlainContext.Provider>
        </div>

        {ask ? (
          <div
            ref={askRef}
            role="alertdialog"
            aria-label={ask.words}
            data-testid="form-close-ask"
            style={{
              display: 'flex',
              gap: space.sm,
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              padding: `${space.lg}px ${space.xl}px`,
              borderTop: `1px solid ${color.border}`,
            }}
          >
            <p style={{ margin: `0 0 ${space.sm}px`, flexBasis: '100%', fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.ink, overflowWrap: 'anywhere' }}>
              {ask.words}
            </p>
            {ask.stay === 'close' ? (
              <>
                <Button variant="ghost" onClick={ask.onKeep} data-testid="form-close-keep">
                  {t(CLOSE_WORDS.stay)}
                </Button>
                <Button onClick={ask.onClose} data-testid="form-close-yes">
                  {t(CLOSE_WORDS.close)}
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" tone="danger" onClick={ask.onClose} data-testid="form-close-yes">
                  {t(CLOSE_WORDS.close)}
                </Button>
                <Button onClick={ask.onKeep} data-testid="form-close-keep">
                  {t(ask.stay ? CLOSE_WORDS.stay : CLOSE_WORDS.keep)}
                </Button>
              </>
            )}
          </div>
        ) : footer && (
          <div
            style={{
              display: 'flex',
              gap: space.sm,
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              padding: `${space.lg}px ${space.xl}px`,
              borderTop: `1px solid ${color.border}`,
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A tick box with its words (#38 terms, #41 "can train at every branch"). The whole line is the
 * touch target (44 px high), so a thumb never misses the small box.
 */
export function CheckField({
  checked,
  onChange,
  children,
  hint,
  disabled = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <div style={{ marginTop: space.md }}>
      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: space.sm,
          minHeight: TOUCH,
          paddingTop: 10,
          cursor: disabled ? 'default' : 'pointer',
          fontFamily: font.body,
          fontSize: 14,
          lineHeight: 1.45,
          color: color.ink,
        }}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          style={{ width: 20, height: 20, flex: 'none', margin: 0, accentColor: color.accent }}
        />
        <span style={{ minWidth: 0 }}>{children}</span>
      </label>
      {hint && (
        <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, margin: `2px 0 0 ${20 + space.sm}px` }}>{hint}</div>
      )}
    </div>
  );
}

/** Inline error banner for a failed action. */
/** R-1392: in a sheet it comes into view, because the button is at the bottom and the words are at the top. Not on a page. */
export function ErrorBanner({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef('');
  const home = useContext(AnswerHomeContext);
  useEffect(() => {
    const el = box.current;
    const words = el?.textContent ?? '';
    if (!el || words === seen.current) return;
    seen.current = words;
    home?.();
    if (el.closest('[role="dialog"][data-open]')) el.scrollIntoView({ block: 'nearest' });
  });
  return (
    <div
      ref={box}
      role="alert"
      style={{
        background: 'rgba(208, 59, 59, 0.12)',
        border: `1px solid ${color.critical}`,
        borderRadius: radius.md,
        padding: `${space.md}px ${space.lg}px`,
        color: color.criticalText,
        fontFamily: font.body,
        fontSize: 14,
        marginBottom: space.lg,
      }}
    >
      {children}
    </div>
  );
}

/** Transient confirmation, announced to screen readers. */
export function Toast({ message }: { message: string }) {
  return (
    <div
      // F201: the AI Assistant's floating button steps aside while this shows.
      data-floating="toast"
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 92,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 60,
        background: color.surfaceRaised,
        border: `1px solid ${color.borderStrong}`,
        // A long message (two or three lines on a phone) uses the width of the screen, and is a box, not a round blob.
        borderRadius: 16,
        padding: '10px 20px',
        color: color.ink,
        fontFamily: font.body,
        fontSize: 14,
        boxShadow: '0 8px 30px rgba(0,0,0,0.45)',
        width: 'max-content',
        maxWidth: 'min(560px, calc(100vw - 32px))',
        textAlign: 'center',
      }}
    >
      {message}
    </div>
  );
}

/**
 * A toast with an Undo button (a step that is easy to take back: an enquiry marked not interested,
 * a plan sent in one tap). The screen shows it for a few seconds, then takes it away.
 */
export function UndoBar({ message, onUndo, undoLabel }: { message: string; onUndo: () => void; undoLabel?: string }) {
  return (
    <div
      // F201: the AI Assistant's floating button steps aside while this shows.
      data-floating="toast"
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 92,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        gap: space.md,
        background: color.surfaceRaised,
        border: `1px solid ${color.borderStrong}`,
        borderRadius: radius.pill,
        padding: '4px 6px 4px 18px',
        color: color.ink,
        fontFamily: font.body,
        fontSize: 14,
        boxShadow: '0 8px 30px rgba(0,0,0,0.45)',
        // Without a width, half the screen is the limit (left: 50%), and a short line breaks into three on a phone.
        width: 'max-content',
        maxWidth: 'calc(100vw - 32px)',
      }}
    >
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{message}</span>
      <Button variant="ghost" onClick={onUndo} ariaLabel={undoLabel}>
        Undo
      </Button>
    </div>
  );
}

/** Horizontal-scroll container so a wide table never makes the page scroll sideways. */
export function ScrollX({ children }: { children: ReactNode }) {
  return <div style={{ overflowX: 'auto', margin: `0 -${space.xl}px`, padding: `0 ${space.xl}px` }}>{children}</div>;
}

export function Row({
  children,
  gap = space.md,
  wrap = true,
  align = 'center',
}: {
  children: ReactNode;
  gap?: number;
  wrap?: boolean;
  align?: CSSProperties['alignItems'];
}) {
  return (
    <div style={{ display: 'flex', gap, flexWrap: wrap ? 'wrap' : 'nowrap', alignItems: align, minWidth: 0 }}>
      {children}
    </div>
  );
}

/**
 * Pick a column count that never leaves a lonely card.
 *
 * Exported for tests. `max` is how many columns physically fit. Prefer the widest
 * count (down to half of `max`) that divides the items exactly — four orders read
 * as 2 x 2, never 3 + 1. When nothing divides, keep `max`; the grid then stretches
 * the last row so it still fills the width (see `lastRowSpan`).
 */
export function balancedColumns(count: number, max: number): number {
  if (count <= 1 || max <= 1) return 1;
  const top = Math.min(max, count);
  const floor = Math.max(2, Math.ceil(top / 2));
  for (let c = top; c >= floor; c--) if (count % c === 0) return c;
  return top;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Track columns and spans for `count` items in `cols` columns with every row full.
 * The track is lcm(cols, remainder) wide: ordinary items span track/cols, items in
 * a short last row span track/remainder, so 3 + 2 becomes three thirds over two
 * halves instead of two cards and a hole.
 */
export function gridPlan(count: number, cols: number): { track: number; span: number; lastSpan: number; lastFrom: number } {
  const rem = count % cols;
  if (rem === 0) return { track: cols, span: 1, lastSpan: 1, lastFrom: count };
  const track = (cols * rem) / gcd(cols, rem);
  return { track, span: track / cols, lastSpan: track / rem, lastFrom: count - rem };
}

/**
 * Responsive card grid that never orphans a card.
 *
 * `repeat(auto-fit, minmax())` — what this used to be — fills as many columns as
 * fit and drops the rest onto a new row, so seven stat tiles became 6 + 1 at 1440px
 * and 5 + 2 at 1280px. This measures its own width, picks a balanced column count
 * and fills any short last row edge to edge. Children keep their own height: each
 * is wrapped in a one-cell grid, so a Card inside still stretches to the row.
 */
export function Grid({ children, min = 200 }: { children: ReactNode; min?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const gap = space.md;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const items = Children.toArray(children).filter((c) => isValidElement(c) || typeof c === 'string');

  if (width === null) {
    return (
      <div
        ref={ref}
        style={{ display: 'grid', gap, gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))` }}
      >
        {items}
      </div>
    );
  }

  const max = Math.max(1, Math.floor((width + gap) / (min + gap)));
  const cols = balancedColumns(items.length, max);
  const plan = gridPlan(items.length, cols);

  return (
    <div ref={ref} style={{ display: 'grid', gap, gridTemplateColumns: `repeat(${plan.track}, minmax(0, 1fr))` }}>
      {items.map((child, i) => (
        <div
          key={isValidElement(child) && child.key != null ? child.key : i}
          style={{ display: 'grid', minWidth: 0, gridColumn: `span ${i >= plan.lastFrom ? plan.lastSpan : plan.span}` }}
        >
          {child}
        </div>
      ))}
    </div>
  );
}

export { color, font, radius, space };
