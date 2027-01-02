/**
 * F687 (openspec app-first-messages, D7): a whole list gets a ready message in the MettleUp app first; the others get it on
 * WhatsApp, one by one. PICTURES ONLY on a try/ branch: this file is not the build.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import { newOnceAction } from '../../lib/onceId';
import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { groupLine, groupOf, noticeTitle, reasonOf, type NoticeLook, type NoticeSent } from '../logic/appNotice';
import { kindLabel, type MessageKind } from '../logic/whatsapp';
import { call } from '../shop/api';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { Chevron } from './BellInbox';
import { Button, ErrorBanner, Sheet, TOUCH, color, font, radius, space } from './kit';
import { LanguagePicker, useMessageLang } from './MessageLanguage';
import { WhatsAppQueue } from './WhatsAppSheet';

const line = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.45, color: color.inkSecondary } as const;

/** The message as the member reads it in the app. */
export function NoticeBubble({ gym, title, body }: { gym: string; title: string; body: string }) {
  return (
    <div data-testid="notice-bubble" style={{ marginTop: space.xs, padding: space.md, borderRadius: radius.md, border: `1px solid ${color.border}`, background: color.surface }}>
      <p style={{ ...line, fontSize: 12, color: color.inkMuted }}>{gym}</p>
      <p style={{ ...line, marginTop: 2, fontSize: 15, fontWeight: 700, color: color.ink }}>{title}</p>
      <p style={{ ...line, marginTop: space.xs, color: color.ink, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{body}</p>
    </div>
  );
}

export function AppNoticeSheet({ views, kind, onClose }: { views: MemberView[]; kind: MessageKind; onClose: () => void }) {
  const { session } = useAuth();
  const { snapshot } = useCrm();
  const key = session?.ownerKey ?? '';
  const [lang, setLang] = useMessageLang();
  const [list] = useState(() => views);
  const [look, setLook] = useState<NoticeLook | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<number | null>(null);
  const [queue, setQueue] = useState<MemberView[] | null>(null);
  const [once] = useState(() => newOnceAction());

  const read = useCallback(async () => {
    setFailed(false);
    try {
      setLook(await call<NoticeLook>('desk_notice_look', { p_key: key, p_kind: kind, p_lang: lang, p_people: list.map((v) => v.member.id) }));
    } catch (e) {
      console.warn('[messages] who has the app was not read', e);
      setFailed(true);
    }
  }, [key, kind, lang, list]);
  useEffect(() => {
    void read();
  }, [read]);

  const viewOf = useMemo(() => new Map(list.map((v) => [v.member.id, v])), [list]);
  const people = look?.people ?? [];
  const inGroup = (g: ReturnType<typeof groupOf>) => people.filter((p) => groupOf(p.state) === g);
  const app = inGroup('app');
  const out = inGroup('out');
  const viewsOf = (ps: typeof people) => ps.flatMap((p) => viewOf.get(p.id) ?? []);
  const first = app[0];
  const atLimit = look !== null && look.left === 0 && app.length > 0;
  const canSend = app.length > 0 && !atLimit;
  // Another desk sent it before: these members have it already, so only the others are left.
  const told = people.filter((p) => p.state === 'told').length;
  // Never a member with today's automatic reminder: they would get the same message two times on one day.
  const others = canSend || sent !== null ? out : [...out, ...app];
  const notAll = canSend || sent !== null || told > 0 || inGroup('auto').length > 0;

  const send = async () => {
    setSending(true);
    try {
      const r = await call<NoticeSent>('desk_notice_send', { p_key: key, p_kind: kind, p_lang: lang, p_people: list.map((v) => v.member.id), p_once: once });
      setSent(r.sent);
      setOpen(false);
    } finally {
      setSending(false);
    }
  };

  if (queue) return <WhatsAppQueue views={queue} kind={kind} onClose={onClose} />;

  const whatsAppOthers = others.length > 0 && (
    <Button full wrap variant={sent !== null || !canSend ? 'primary' : 'ghost'} data-testid="notice-whatsapp" onClick={() => setQueue(viewsOf(others))}>
      {t(notAll ? 'WhatsApp the other {n}, one by one' : 'WhatsApp all {n}, one by one', { n: others.length })}
    </Button>
  );

  return (
    <Sheet title={t('{kind} · {n} members', { kind: t(kindLabel(kind)), n: list.length })} onClose={onClose}>
      {failed ? (
        <div style={{ display: 'grid', gap: space.md }}>
          <ErrorBanner>{t('We could not see who has the app.')}</ErrorBanner>
          <Button full data-testid="notice-again" onClick={() => void read()}>{t('Try again')}</Button>
          <Button full variant="ghost" data-testid="notice-whatsapp-all" onClick={() => setQueue(list)}>{t('WhatsApp all {n}, one by one', { n: list.length })}</Button>
        </div>
      ) : !look ? null : (
        <div style={{ display: 'grid', gap: space.md }}>
          {sent !== null && (
            <p role="status" data-testid="notice-sent" style={{ ...line, fontSize: 16, fontWeight: 700, color: color.ink }}>
              {`✓ ${t('Sent to {n} members in the app.', { n: sent })}`}
            </p>
          )}
          {sent === null && app.length === 0 && others.length > 0 && (
            <p data-testid="notice-lead" style={{ ...line, color: color.ink }}>
              {told === 0 ? t('None of these members gets it in the app. Send it on WhatsApp.') : told === 1 ? t('1 member already got it in the app today. Send it to the others on WhatsApp.') : t('{n} members already got it in the app today. Send it to the others on WhatsApp.', { n: told })}
            </p>
          )}
          {atLimit && sent === null && (
            <p data-testid="notice-limit" style={{ ...line, color: color.ink }}>{t('Your gym sent 10 messages today. That is the most for one day. Send it on WhatsApp now, or in the app tomorrow.')}</p>
          )}

          <div style={{ border: `1px solid ${color.border}`, borderRadius: radius.md, padding: `${space.xs}px ${space.md}px` }}>
            {(['app', 'auto', 'out', 'none'] as const).map((g) => {
              const n = inGroup(g).length;
              if (n === 0 || (sent !== null && g === 'app')) return null;
              return (
                <p key={g} data-testid={`notice-${g}`} style={{ ...line, padding: `${space.xs}px 0`, fontSize: 15, fontWeight: g === 'app' ? 700 : 500, color: g === 'none' ? color.inkSecondary : color.ink }}>
                  {groupLine(g, n)}
                </p>
              );
            })}
            <button
              type="button"
              data-testid="notice-who"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              style={{ width: '100%', minHeight: TOUCH, display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: 'none', borderTop: `1px solid ${color.border}`, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}
            >
              {t('See who')}
              <Chevron dir={open ? 'up' : 'down'} />
            </button>
            {open && (
              <div data-testid="notice-people" style={{ paddingBottom: space.sm }}>
                {(['app', 'auto', 'out', 'none'] as const).map((g) =>
                  inGroup(g).length === 0 ? null : (
                    <section key={g} style={{ marginTop: space.sm }}>
                      <h3 style={{ ...line, fontSize: 12, fontWeight: 700, color: color.inkMuted }}>{sent !== null && g === 'app' ? t('Sent in the app') : groupLine(g, inGroup(g).length)}</h3>
                      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                        {inGroup(g).map((p) => (
                          <li key={p.id} style={{ ...line, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: `0 ${space.md}px`, padding: '6px 0', color: color.ink }}>
                            <span>{viewOf.get(p.id)?.member.fullName}</span>
                            {reasonOf(p) && <span style={{ fontSize: 13, color: color.inkSecondary }}>{reasonOf(p)}</span>}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ),
                )}
              </div>
            )}
          </div>

          {sent === null && canSend && first && (
            <>
              <LanguagePicker value={lang} onChange={setLang} />
              <div>
                <p style={{ ...line, fontSize: 13 }}>{t('Example: what {name} reads', { name: viewOf.get(first.id)?.member.fullName ?? '' })}</p>
                <NoticeBubble gym={snapshot.gym.name} title={noticeTitle(kind, lang)} body={first.body ?? ''} />
                {kind === 'fees' && (
                  <p style={{ ...line, marginTop: space.sm, fontSize: 13 }}>{t('The locked phone shows only “{title}”. The amount shows inside the app.', { title: noticeTitle(kind, lang) })}</p>
                )}
              </div>
            </>
          )}

          <div style={{ display: 'grid', gap: space.sm }}>
            {sent === null && canSend && (
              <Button full data-testid="notice-send" needsInternet disabled={sending} onClick={send}>
                {sending ? t('Sending…') : app.length === 1 ? t('Send to 1 member in the app') : t('Send to {n} in the app', { n: app.length })}
              </Button>
            )}
            {whatsAppOthers}
            {sent !== null && (
              <Button full variant="ghost" data-testid="notice-done" onClick={onClose}>
                {t('Done')}
              </Button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
