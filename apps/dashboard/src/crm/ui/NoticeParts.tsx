/**
 * F687 (openspec app-first-messages): the parts of "send a ready message", shared by a whole list (AppNoticeSheet), one member
 * (MessageSheet) and the one-by-one WhatsApp page (WhatsAppQueue). Each part is a part of the panel: the rows of Today (Fold),
 * the message box of the one-by-one list (SendQueueSheet), the sign of "Saved" (JoinedNote), the squares of the quick buttons
 * (QuickActions), the kit's buttons. Two parts are new: the pop-up (it shows that the amount is not on the locked phone) and the
 * waiting page.
 */
import { useState, type CSSProperties, type ReactNode } from 'react';

import { GymLogo } from '../brand/GymLogo';
import { t } from '../lang/lang';
import { initials } from '../logic/members';
import type { MessageLang } from '../logic/messageWords';
import type { MemberView } from '../types';
import { Fold } from './Fold';
import { Icon } from './icons';
import { Avatar, Button, Card, SectionTitle, TOUCH, TextField, color, font, radius, runClick, space } from './kit';
import { LanguagePicker } from './MessageLanguage';

export type Way = 'app' | 'whatsapp';

export const words: CSSProperties = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.45, color: color.inkSecondary };
const label: CSSProperties = { ...words, fontSize: 12, color: color.inkMuted };
/** The message box of the one-by-one list (SendQueueSheet). */
const messageBox: CSSProperties = { padding: space.md, borderRadius: radius.md, background: color.surfaceSunken, border: `1px solid ${color.border}` };
export const firstName = (full: string): string => full.trim().split(/\s+/)[0] ?? full;

/** The pop-up of a locked phone: the gym and the title, never the amount. */
export function PopUp({ gym, title, hidden }: { gym: string; title: string; hidden?: CSSProperties }) {
  return (
    <div data-testid="notice-popup" style={{ ...messageBox, display: 'flex', alignItems: 'center', gap: space.md }}>
      <span style={{ position: 'relative', width: 36, height: 36, flexShrink: 0, overflow: 'hidden', display: 'grid', placeItems: 'center', borderRadius: radius.sm, background: color.accentSoft, color: color.accentBright, fontFamily: font.body, fontSize: 13, fontWeight: 700 }}>
        {initials(gym)}
        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <GymLogo gymName={gym} size={36} testId="notice-logo" load={false} borderColor="transparent" />
        </span>
      </span>
      <div style={{ minWidth: 0 }}>
        <p style={{ ...label, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{gym}</p>
        <p style={{ ...words, fontWeight: 700, color: color.ink, ...hidden }}>{title}</p>
      </div>
    </div>
  );
}

/** The message as the member sees it. `onText`: for one member the words can be changed right here. WhatsApp has no pop-up of the gym. */
export function Preview({ way, gym, who, title, body, lang, onLang, onText, money = false, waiting = false, error = null }: {
  way: Way;
  gym: string;
  who: string;
  title: string;
  body: string;
  lang: MessageLang;
  onLang: (l: MessageLang) => void;
  onText?: (v: string) => void;
  money?: boolean;
  /** The words are asked again: the boxes stay, and keep their height, with no old words in them. */
  waiting?: boolean;
  /** Under the box with the words to change: why they can not go. */
  error?: string | null;
}) {
  const hidden: CSSProperties | undefined = waiting ? { visibility: 'hidden' } : undefined;
  const change = way === 'whatsapp' ? t('Message (you can change it)') : money ? t('In the app, with the amount (you can change it)') : t('In the app (you can change it)');
  const inApp = money ? t('In the app. Only here they see the amount.') : t('In the app');
  return (
    <section data-testid="notice-preview" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: space.md, minWidth: 0 }}>
      <LanguagePicker value={lang} onChange={onLang} />
      {way === 'app' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: space.xs }}>
          <p style={label}>{t('{name} sees this on the locked phone', { name: who })}</p>
          <PopUp gym={gym} title={title} hidden={hidden} />
        </div>
      )}
      {onText && waiting ? (
        <div data-testid="notice-bubble" aria-busy className="notice-wait" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: space.xs }}>
          <p style={label}>{change}</p>
          <div style={{ ...messageBox, height: 104 }}><p style={words}>{t('Getting the message…')}</p></div>
        </div>
      ) : onText ? (
        <div data-testid="notice-bubble">
          <TextField label={change} value={body} onChange={onText} error={error} multiline autoGrow />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: space.xs }}>
          <p style={label}>{way === 'app' ? inApp : t('{name} sees this on WhatsApp', { name: who })}</p>
          <div data-testid="notice-bubble" aria-busy={waiting} style={messageBox}>
            {way === 'app' && <p style={{ ...words, fontWeight: 700, color: color.ink, ...hidden }}>{title}</p>}
            <p style={{ ...words, color: color.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', ...hidden }}>{body}</p>
          </div>
        </div>
      )}
    </section>
  );
}

export interface RowPerson {
  view: MemberView;
  reason: string | null;
}
const FIRST_NAMES = 8;

/** One way, with its people: a row of Today. A tap opens the names and the reasons. */
export function WayRow({ way, name, line, people, first = false, startOpen = false, foot }: {
  way: Way | 'none';
  name: string;
  line: string;
  people: RowPerson[];
  first?: boolean;
  startOpen?: boolean;
  /** The quiet button at the end of the open row. */
  foot?: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, FIRST_NAMES);
  return (
    <Fold id={`notice-${way}`} icon={way === 'whatsapp' ? 'whatsapp' : 'tick'} sign={way === 'app' ? <img src="/favicon.svg" alt="" width={20} height={20} style={{ display: 'block' }} /> : undefined} name={name} closed={line} count={people.length} open={open} onToggle={() => setOpen(!open)} first={first}>
      <ul data-testid={`notice-people-${way}`} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {shown.map((p) => (
          <li key={p.view.member.id} style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: TOUCH }}>
            <Avatar text={initials(p.view.member.fullName)} size={32} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink, overflowWrap: 'anywhere' }}>{p.view.member.fullName}</div>
              {p.reason && <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkSecondary }}>{p.reason}</div>}
            </div>
          </li>
        ))}
      </ul>
      {people.length > shown.length && (
        <div style={{ marginTop: space.sm }}>
          <Button full variant="ghost" data-testid={`notice-all-${way}`} onClick={() => setAll(true)}>{t('Show all {n}', { n: people.length })}</Button>
        </div>
      )}
      {foot && <div style={{ marginTop: space.sm }}>{foot}</div>}
    </Fold>
  );
}

export function WhoGetsIt({ title = true, children }: { title?: boolean; children: ReactNode }) {
  return (
    <section style={{ minWidth: 0 }}>
      {title && <div style={{ marginBottom: -space.sm }}><SectionTitle>{t('Who gets it')}</SectionTitle></div>}
      {children}
    </section>
  );
}

/** It worked: the round sign and the title of the panel's "Saved" page. */
export function Sent({ children, sub = [] }: { children: ReactNode; sub?: readonly (string | null)[] }) {
  return (
    <div role="status" data-testid="notice-news" style={{ display: 'grid', justifyItems: 'center', gap: space.sm, textAlign: 'center', padding: `${space.md}px 0` }}>
      <span aria-hidden style={{ width: 56, height: 56, borderRadius: radius.pill, display: 'grid', placeItems: 'center', background: color.surfaceSunken, color: color.goodText, fontSize: 26, fontWeight: 700 }}>✓</span>
      <h3 style={{ margin: 0, fontFamily: font.display, fontSize: 20, fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' }}>{children}</h3>
      {sub.map((line) => line && <p key={line} style={words}>{line}</p>)}
    </div>
  );
}

/** Something to know before you send: the panel's note card with the yellow edge. */
export function Note({ children, sub, 'data-testid': testId = 'notice-news' }: { children: ReactNode; sub: string; 'data-testid'?: string }) {
  return (
    <Card pad={space.lg} style={{ borderColor: color.warning }}>
      <div role="note" data-testid={testId}>
        <p style={{ ...words, fontWeight: 700, color: color.ink }}>{children}</p>
        <p style={words}>{sub}</p>
      </div>
    </Card>
  );
}

/** The panel's green WhatsApp button (SendLink): a link into WhatsApp, or a button to the one-by-one page. */
export function GreenButton({ onClick, href, disabled = false, children, 'data-testid': testId }: { onClick?: () => unknown; href?: string; disabled?: boolean; children: ReactNode; 'data-testid': string }) {
  const style: CSSProperties = { appearance: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 48, padding: '6px 18px', border: 'none', borderRadius: radius.pill, background: '#25D366', color: '#06280F', fontFamily: font.body, fontWeight: 800, fontSize: 15, textAlign: 'center', textDecoration: 'none', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.45 : 1 };
  if (href && !disabled) return <a data-testid={testId} href={href} target="_blank" rel="noreferrer" onClick={onClick} style={style}>{children}</a>;
  return <button type="button" data-testid={testId} disabled={disabled} onClick={onClick ? () => runClick(onClick) : undefined} style={style}>{children}</button>;
}

/** The buttons in the bar: on a phone one under the other at full width (two long names), on a computer at the right, as in each form. */
export function SendBar({ compact, children }: { compact: boolean; children: ReactNode }) {
  return <div style={compact ? { display: 'grid', gap: space.sm, width: '100%' } : { display: 'flex', flexDirection: 'row-reverse', gap: space.sm, whiteSpace: 'nowrap' }}>{children}</div>;
}

/** The page before the answer comes: the same boxes, so nothing jumps. */
export function NoticeSkeleton({ rows = 3 }: { rows?: number }) {
  const bar = (width: string, height: number): ReactNode => <span style={{ display: 'block', width, height, borderRadius: radius.sm, background: color.border }} />;
  return (
    <div role="status" aria-label={t('Loading…')} data-testid="notice-loading" className="notice-wait" style={{ display: 'grid', gap: space.md }}>
      {bar('75%', TOUCH)}
      <div style={{ ...messageBox, height: 62 }} />
      <div style={{ ...messageBox, height: 104 }} />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: TOUCH + 12, borderTop: i === 0 ? 'none' : `1px solid ${color.border}` }}>
          {bar('24px', 24)}
          <span style={{ flex: 1, display: 'grid', gap: space.xs }}>{bar('45%', 14)}{bar('65%', 12)}</span>
        </div>
      ))}
    </div>
  );
}

/** An action of a person: the square of Today's quick buttons (QuickActions), the same size and the same colours. */
export function ActionTile({ icon, name, onClick, href, disabled = false, done = false, note, 'data-testid': testId }: {
  icon: 'messages' | 'call' | 'visits' | 'idcard' | 'tick';
  name: string;
  onClick?: () => unknown;
  href?: string;
  disabled?: boolean;
  done?: boolean;
  note?: string;
  'data-testid': string;
}) {
  const inner = (
    <>
      <span aria-hidden style={{ display: 'grid', placeItems: 'center', width: 36, height: 36, borderRadius: radius.md, background: done ? color.surfaceSunken : color.accentSoft, color: done ? color.goodText : color.accentBright, flexShrink: 0 }}>
        <Icon name={icon} size={20} />
      </span>
      <span style={{ minWidth: 0 }}>
        {name}
        {note && <span style={{ display: 'block', fontSize: 11, fontWeight: 400, color: color.inkMuted }}>{note}</span>}
      </span>
    </>
  );
  const style: CSSProperties = { appearance: 'none', display: 'flex', alignItems: 'center', gap: space.sm, minWidth: 0, minHeight: TOUCH + 12, padding: `${space.sm}px ${space.md}px`, borderRadius: radius.lg, border: `1px solid ${color.border}`, background: color.surfaceRaised, color: color.ink, fontFamily: font.body, fontSize: 15, fontWeight: 700, textAlign: 'left', textDecoration: 'none', cursor: disabled ? 'default' : 'pointer', opacity: disabled && !done ? 0.45 : 1 };
  if (href) return <a data-testid={testId} href={href} style={style}>{inner}</a>;
  return <button type="button" data-testid={testId} disabled={disabled} onClick={onClick ? () => runClick(onClick) : undefined} style={style}>{inner}</button>;
}
