/**
 * F687 (openspec app-first-messages): the parts of "send a ready message", shared by a whole list (AppNoticeSheet), one member
 * (MessageSheet) and the one-by-one WhatsApp page (WhatsAppQueue). One idea everywhere: orange is the MettleUp app, green is
 * WhatsApp, in the sign, the preview and the button. PICTURES ONLY on a try/ branch: this file is not the build.
 */
import { useState, type CSSProperties, type ReactNode } from 'react';

import { gradients } from '../../theme';
import { GymLogo } from '../brand/GymLogo';
import { t } from '../lang/lang';
import { initials } from '../logic/members';
import { MESSAGE_LANGS, type MessageLang } from '../logic/messageWords';
import type { MemberView } from '../types';
import { Chevron } from './BellInbox';
import { Icon } from './icons';
import { TOUCH, TextField, color, font, radius, runClick, space } from './kit';
import { MemberAvatar } from './MemberPhoto';
import { NEEDS_INTERNET_WORDS, useOffline } from './offlineContext';

export type Way = 'app' | 'whatsapp';

const WA_GREEN = '#25D366';
const WA_INK = '#06280F';
const WA_SOFT = 'rgba(37, 211, 102, 0.14)';
const words: CSSProperties = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.45, color: color.inkSecondary };
export const firstName = (full: string): string => full.trim().split(/\s+/)[0] ?? full;

/** The sign of a way: the MettleUp mark on orange, the WhatsApp bubble on green, a grey tick for "nothing to do". */
export function WayMark({ way, size = 40, done = false, off = false }: { way: Way | 'none'; size?: number; done?: boolean; off?: boolean }) {
  const art = Math.round(size * 0.56);
  return (
    <span aria-hidden style={{ position: 'relative', display: 'grid', placeItems: 'center', flexShrink: 0, width: size, height: size, borderRadius: size * 0.3, background: way === 'app' ? color.accentSoft : way === 'whatsapp' ? WA_SOFT : color.surfaceSunken, color: way === 'whatsapp' ? color.goodText : color.inkSecondary }}>
      <span style={{ display: 'grid', filter: off ? 'grayscale(1)' : undefined, opacity: off ? 0.55 : 1 }}>
        {way === 'app' ? <img src="/favicon.svg" alt="" width={art} height={art} style={{ display: 'block' }} /> : <Icon name={way === 'whatsapp' ? 'whatsapp' : 'tick'} size={art} />}
      </span>
      {done && (
        <span style={{ position: 'absolute', right: -5, bottom: -5, display: 'grid', placeItems: 'center', width: 20, height: 20, borderRadius: radius.pill, background: color.goodText, color: color.surfaceRaised, border: `2px solid ${color.surfaceRaised}` }}>
          <Icon name="tick" size={12} />
        </span>
      )}
    </span>
  );
}

/** One of two or three choices that change what stands below. Small for the language, full width for the way. */
export function Segments<V extends string>({ label, value, onChange, options, full = false }: {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: readonly { value: V; label: string; icon?: ReactNode; off?: boolean }[];
  full?: boolean;
}) {
  return (
    <div role="group" aria-label={label} style={{ display: full ? 'grid' : 'inline-flex', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)', gap: 2, padding: 3, flexShrink: 0, borderRadius: radius.pill, background: full ? color.surfaceSunken : color.surfaceRaised, border: `1px solid ${color.border}` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            className="tap-line"
            data-testid={`notice-pick-${o.value}`}
            aria-pressed={on}
            disabled={o.off}
            onClick={() => onChange(o.value)}
            style={{ appearance: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: space.sm, minWidth: 0, minHeight: full ? TOUCH : 38, padding: full ? '6px 10px' : '4px 11px', border: `1px solid ${on ? color.borderStrong : 'transparent'}`, borderRadius: radius.pill, background: on ? (full ? color.surfaceRaised : color.accentSoft) : 'transparent', color: on ? (full ? color.ink : color.accentBright) : color.inkSecondary, opacity: o.off ? 0.5 : 1, fontFamily: font.body, fontSize: full ? 14 : 13, fontWeight: on ? 700 : 600, cursor: o.off ? 'not-allowed' : 'pointer' }}
          >
            {o.icon}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The gym's own sign on a pop-up: its logo, or its first letters. */
function GymSign({ gym }: { gym: string }) {
  return (
    <span style={{ position: 'relative', width: 36, height: 36, flexShrink: 0, overflow: 'hidden', display: 'grid', placeItems: 'center', borderRadius: 10, background: color.accentSoft, color: color.accentBright, fontFamily: font.body, fontSize: 13, fontWeight: 800 }}>
      {initials(gym)}
      <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
        <GymLogo gymName={gym} size={36} testId="notice-logo" load={false} borderColor="transparent" />
      </span>
    </span>
  );
}

const Caption = ({ icon, children }: { icon?: 'lock'; children: ReactNode }) => (
  <p style={{ ...words, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: color.inkMuted }}>
    {icon && <Icon name={icon} size={14} />}
    {children}
  </p>
);

/** The pop-up of a locked phone: the gym and the title, never the amount. */
export function PopUp({ gym, title, sent = false }: { gym: string; title: string; sent?: boolean }) {
  return (
    <div data-testid="notice-popup" style={{ display: 'flex', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: 18, background: color.surfaceRaised, border: `1px solid ${color.borderStrong}`, boxShadow: '0 8px 18px -8px rgba(0, 0, 0, 0.45)' }}>
      <GymSign gym={gym} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ ...words, display: 'flex', justifyContent: 'space-between', gap: space.sm, fontSize: 12 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{gym}</span>
          {sent ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, fontWeight: 700, color: color.goodText }}>
              <Icon name="tick" size={14} />
              {t('Sent')}
            </span>
          ) : (
            <span style={{ flexShrink: 0, color: color.inkMuted }}>{t('now')}</span>
          )}
        </p>
        <p style={{ ...words, fontSize: 15, fontWeight: 700, color: color.ink, lineHeight: 1.35 }}>{title}</p>
      </div>
    </div>
  );
}

/**
 * The message as the member sees it, the first thing on each page. `onText`: for one member the words can be changed right here.
 * `way` 'whatsapp' draws the chat bubble of WhatsApp, without a pop-up of the gym.
 */
export function Preview({ way, gym, who, title, body, lang, onLang, onText, money = false }: {
  way: Way;
  gym: string;
  who: string;
  title: string;
  body: string;
  lang: MessageLang;
  onLang: (l: MessageLang) => void;
  onText?: (v: string) => void;
  money?: boolean;
}) {
  const app = way === 'app';
  const text = onText ? <TextField label={t('Message (you can change it)')} value={body} onChange={onText} multiline autoGrow /> : <p style={{ ...words, fontSize: 15, color: color.ink, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{body}</p>;
  return (
    <section aria-label={t('What {name} sees', { name: who })} data-testid="notice-preview" style={{ display: 'grid', gap: space.sm, minWidth: 0, padding: space.md, borderRadius: radius.lg, background: color.surfaceSunken, border: `1px solid ${color.border}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm }}>
        <p style={{ ...words, flex: '1 1 84px', minWidth: 0, fontSize: 13, overflowWrap: 'anywhere' }}>{t('What {name} sees', { name: who })}</p>
        <Segments label={t('Language of the message')} value={lang} onChange={onLang} options={MESSAGE_LANGS} />
      </div>
      {app && (
        <>
          <Caption icon="lock">{t('On the locked phone')}</Caption>
          <PopUp gym={gym} title={title} />
          <div style={{ height: 2 }} />
          <Caption>{money ? t('In the app. Only here they see the amount.') : t('In the app')}</Caption>
        </>
      )}
      <div data-testid="notice-bubble" style={app ? { padding: `${space.md}px ${space.lg}px`, borderRadius: 18, background: color.surfaceRaised, border: `1px solid ${color.border}` } : { padding: `${space.md}px ${space.lg}px`, borderRadius: '18px 4px 18px 18px', background: WA_SOFT }}>
        {app && <p style={{ ...words, marginBottom: onText ? -4 : 4, fontSize: 15, fontWeight: 700, color: color.ink }}>{title}</p>}
        {text}
      </div>
    </section>
  );
}

export interface RowPerson {
  view: MemberView;
  reason: string | null;
}
const FIRST_NAMES = 8;

/** One way, with its people. A tap opens the names and the reasons. */
export function WayRow({ way, name, line, people, done = false, off = false, last = false, startOpen = false }: {
  way: Way | 'none';
  name: string;
  line: string;
  people: RowPerson[];
  done?: boolean;
  off?: boolean;
  last?: boolean;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  const id = way === 'none' ? 'none' : way;
  const shown = all ? people : people.slice(0, FIRST_NAMES);
  const head = (
    <>
      <WayMark way={way} done={done} off={off} />
      <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <span style={{ display: 'block', fontFamily: font.body, fontSize: 15, fontWeight: 700, lineHeight: 1.3, color: off ? color.inkSecondary : color.ink }}>{name}</span>
        <span style={{ display: 'block', fontFamily: font.body, fontSize: 13, fontWeight: 400, lineHeight: 1.4, color: done ? color.goodText : color.inkSecondary }}>{line}</span>
      </span>
      {people.length > 0 && (
        <>
          {way !== 'none' && (
            <span aria-hidden style={{ display: 'flex', flexShrink: 0 }}>
              {people.slice(0, 3).map((p, i) => (
                <span key={p.view.member.id} style={{ marginLeft: i === 0 ? 0 : -9, borderRadius: radius.pill, background: color.surfaceRaised, boxShadow: `0 0 0 2px ${color.surfaceRaised}` }}>
                  <MemberAvatar memberId={p.view.member.id} name={p.view.member.fullName} size={26} />
                </span>
              ))}
            </span>
          )}
          <span style={{ minWidth: 24, flexShrink: 0, textAlign: 'right', fontFamily: font.display, fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: way === 'none' ? color.inkSecondary : color.ink }}>{people.length}</span>
          <Chevron dir={open ? 'up' : 'down'} />
        </>
      )}
    </>
  );
  const rowStyle: CSSProperties = { width: '100%', minHeight: 68, display: 'flex', alignItems: 'center', gap: space.md, padding: `${space.sm}px ${space.md}px`, border: 'none', background: 'transparent', color: color.ink };
  return (
    <section data-testid={`notice-row-${id}`} style={{ borderBottom: last ? 'none' : `1px solid ${color.border}` }}>
      {people.length === 0 ? (
        <div style={rowStyle}>{head}</div>
      ) : (
        <button type="button" className="tap-line bell-fold" data-testid={`notice-who-${id}`} aria-expanded={open} onClick={() => setOpen(!open)} style={{ ...rowStyle, cursor: 'pointer' }}>
          {head}
        </button>
      )}
      {open && (
        <ul className="fold-in" data-testid={`notice-people-${id}`} style={{ listStyle: 'none', margin: 0, padding: `0 ${space.md}px ${space.md}px` }}>
          {shown.map((p) => (
            <li key={p.view.member.id} style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: TOUCH, paddingLeft: 7 }}>
              <MemberAvatar memberId={p.view.member.id} name={p.view.member.fullName} size={26} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: `0 ${space.md}px` }}>
                <span style={{ ...words, color: color.ink, overflowWrap: 'anywhere' }}>{p.view.member.fullName}</span>
                {p.reason && <span style={{ ...words, fontSize: 13 }}>{p.reason}</span>}
              </span>
            </li>
          ))}
          {people.length > shown.length && (
            <li>
              <button type="button" className="tap-line" data-testid={`notice-all-${id}`} onClick={() => setAll(true)} style={{ width: '100%', minHeight: TOUCH, marginTop: space.xs, border: `1px solid ${color.borderStrong}`, borderRadius: radius.pill, background: 'transparent', color: color.ink, fontFamily: font.body, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                {t('Show all {n}', { n: people.length })}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

export function WhoGetsIt({ children }: { children: ReactNode }) {
  return (
    <section style={{ minWidth: 0 }}>
      <h3 style={{ margin: `0 0 ${space.sm}px`, fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.ink }}>{t('Who gets it')}</h3>
      <div style={{ borderRadius: radius.lg, border: `1px solid ${color.border}`, overflow: 'hidden' }}>{children}</div>
    </section>
  );
}

/** What just happened, or what stands in the way: one line with its sign, above everything else. */
export function News({ tone, children, sub }: { tone: 'good' | 'plain' | 'bad'; children: ReactNode; sub?: string }) {
  const ink = tone === 'good' ? color.goodText : tone === 'bad' ? color.criticalText : color.warning;
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} data-testid="notice-news" style={{ display: 'flex', alignItems: 'center', gap: space.md, padding: `${space.xs}px 0` }}>
      <span aria-hidden style={{ display: 'grid', placeItems: 'center', flexShrink: 0, width: 40, height: 40, borderRadius: radius.pill, color: ink, background: color.surfaceSunken, border: `1px solid ${color.border}` }}>
        <Icon name={tone === 'good' ? 'tick' : tone === 'bad' ? 'feedback' : 'clock'} size={22} />
      </span>
      <div style={{ minWidth: 0 }}>
        <p style={{ ...words, fontSize: tone === 'good' ? 17 : 15, fontWeight: tone === 'good' ? 700 : 600, lineHeight: 1.4, color: color.ink }}>{children}</p>
        {sub && <p style={{ ...words, fontSize: 14 }}>{sub}</p>}
      </div>
    </div>
  );
}

/** The button of a way: orange for the app, green for WhatsApp; `soft` is the second choice. With `href` it opens WhatsApp. */
export function WayButton({ way, soft = false, onClick, href, disabled = false, needsInternet = false, children, 'data-testid': testId }: {
  way: Way;
  soft?: boolean;
  onClick?: () => unknown;
  href?: string;
  disabled?: boolean;
  needsInternet?: boolean;
  children: ReactNode;
  'data-testid': string;
}) {
  const offline = useOffline().offline && needsInternet;
  const style: CSSProperties = {
    appearance: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: space.sm, width: '100%', minWidth: 0, minHeight: 50, padding: '10px 18px', borderRadius: radius.pill, textDecoration: 'none', textAlign: 'center', fontFamily: font.body, fontSize: 15, fontWeight: 700, lineHeight: 1.25,
    border: soft ? `1px solid ${color.borderStrong}` : '1px solid transparent',
    background: soft ? 'transparent' : way === 'app' ? gradients.ember : WA_GREEN,
    backgroundOrigin: 'border-box',
    color: soft ? color.ink : way === 'app' ? '#1F0D05' : WA_INK,
    cursor: disabled || offline ? 'not-allowed' : 'pointer', opacity: disabled || offline ? 0.45 : 1,
  };
  const inner = (
    <>
      {way === 'whatsapp' && <span style={{ display: 'grid', color: soft ? color.goodText : WA_INK }}><Icon name="whatsapp" size={20} /></span>}
      <span>{children}</span>
    </>
  );
  if (href && !disabled) return <a className="tap-line" data-testid={testId} href={href} target="_blank" rel="noreferrer" onClick={onClick} style={style}>{inner}</a>;
  return (
    <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
      <button type="button" data-testid={testId} disabled={disabled || offline} aria-description={offline ? NEEDS_INTERNET_WORDS : undefined} onClick={onClick ? () => runClick(onClick) : undefined} style={style}>{inner}</button>
      {offline && <span style={{ ...words, textAlign: 'center', fontSize: 12 }}>{t(NEEDS_INTERNET_WORDS)}</span>}
    </span>
  );
}

/** The bar that stays in view. On a phone the main button stands on top; on a computer it stands at the right. */
export function SendBar({ compact, children }: { compact: boolean; children: ReactNode }) {
  return <div style={compact ? { display: 'grid', gap: space.sm, width: '100%' } : { display: 'flex', flexDirection: 'row-reverse', gap: space.sm, width: '100%' }}>{children}</div>;
}

/** The page before the answer comes: the same shape, so nothing jumps. */
export function NoticeSkeleton({ rows = 3 }: { rows?: number }) {
  const bar = (w: string, h: number, r = 8): ReactNode => <span style={{ display: 'block', width: w, maxWidth: '100%', height: h, borderRadius: r, background: color.border }} />;
  return (
    <div role="status" aria-label={t('Loading…')} data-testid="notice-loading" className="notice-wait" style={{ display: 'grid', gap: space.lg }}>
      <div style={{ display: 'grid', gap: space.md, padding: space.md, borderRadius: radius.lg, background: color.surfaceSunken, border: `1px solid ${color.border}` }}>
        {bar('45%', 14)}
        {bar('100%', 62, 18)}
        {bar('100%', 104, 18)}
      </div>
      {rows > 0 && (
        <div style={{ borderRadius: radius.lg, border: `1px solid ${color.border}` }}>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: 68, padding: `0 ${space.md}px`, borderTop: i === 0 ? 'none' : `1px solid ${color.border}` }}>
              {bar('40px', 40, 12)}
              <span style={{ flex: 1, display: 'grid', gap: 6 }}>{bar('55%', 14)}{bar('75%', 11)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The actions of a person: equal round buttons with their word under them, as on a phone's contact page. */
export function RoundAction({ icon, label, onClick, href, disabled = false, done = false, note, 'data-testid': testId }: {
  icon: 'messages' | 'call' | 'visits' | 'idcard' | 'tick';
  label: string;
  onClick?: () => unknown;
  href?: string;
  disabled?: boolean;
  done?: boolean;
  note?: string;
  'data-testid': string;
}) {
  const inner = (
    <>
      <span aria-hidden className="round-action" style={{ display: 'grid', placeItems: 'center', width: 52, height: 52, borderRadius: radius.pill, background: done ? color.surfaceSunken : color.accentSoft, color: done ? color.goodText : color.accentBright, border: `1px solid ${done ? color.border : 'transparent'}` }}>
        <Icon name={icon} size={23} />
      </span>
      <span style={{ fontFamily: font.body, fontSize: 13, fontWeight: 600, lineHeight: 1.25, color: color.ink, overflowWrap: 'anywhere' }}>{label}</span>
      {note && <span style={{ fontFamily: font.body, fontSize: 11, lineHeight: 1.25, color: color.inkSecondary }}>{note}</span>}
    </>
  );
  const style: CSSProperties = { appearance: 'none', display: 'grid', justifyItems: 'center', alignContent: 'start', gap: 6, minWidth: 0, padding: 0, border: 'none', background: 'transparent', textAlign: 'center', textDecoration: 'none', cursor: disabled ? 'default' : 'pointer', opacity: disabled && !done ? 0.5 : 1 };
  if (href) return <a className="tap-row" data-testid={testId} href={href} style={style}>{inner}</a>;
  return <button type="button" className="tap-row" data-testid={testId} disabled={disabled} onClick={onClick ? () => runClick(onClick) : undefined} style={style}>{inner}</button>;
}
