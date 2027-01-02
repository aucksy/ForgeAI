/**
 * F687 (openspec app-first-messages, D7): a whole list gets a ready message in the MettleUp app first; the others get it on
 * WhatsApp, one by one. On top the message as the member sees it, then who gets it on which way, and one main button in the bar.
 * PICTURES ONLY on a try/ branch: this file is not the build.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import { newOnceAction } from '../../lib/onceId';
import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { groupOf, noticeTitle, reasonOf, type NoticeLook, type NoticePerson, type NoticeSent } from '../logic/appNotice';
import { buildMessage, kindLabel, messageGym, type MessageKind } from '../logic/whatsapp';
import { call } from '../shop/api';
import { useAppSends } from '../shop/birthdayAuto';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { Icon } from './icons';
import { Button, EmptyState, ErrorBanner, Sheet, color, space, useIsCompact } from './kit';
import { useMessageLang } from './MessageLanguage';
import { GreenButton, Note, NoticeSkeleton, Preview, SendBar, Sent, WayRow, WhoGetsIt, firstName, words, type RowPerson } from './NoticeParts';
import { WhatsAppQueue } from './WhatsAppSheet';

/** The one line under "No message needed": the reason, when it is the same for all. */
function whyNone(people: RowPerson[]): string {
  const reasons = [...new Set(people.map((p) => p.reason).filter((r): r is string => r !== null))];
  return reasons.length === 1 ? reasons[0] : t('Tap to see why');
}

export function AppNoticeSheet({ views, kind, onClose }: { views: MemberView[]; kind: MessageKind; onClose: () => void }) {
  const { session } = useAuth();
  const { snapshot, today } = useCrm();
  const appSends = useAppSends();
  const compact = useIsCompact();
  const key = session?.ownerKey ?? '';
  const [lang, setLang] = useMessageLang();
  const [list] = useState(() => views);
  const [look, setLook] = useState<NoticeLook | null>(null);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [unsure, setUnsure] = useState(false);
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
  const rows = (ps: NoticePerson[], reasons = true): RowPerson[] => ps.flatMap((p) => { const view = viewOf.get(p.id); return view ? [{ view, reason: reasons ? reasonOf(p) : null }] : []; });
  const app = people.filter((p) => groupOf(p.state) === 'app');
  const told = people.filter((p) => p.state === 'told');
  const out = people.filter((p) => groupOf(p.state) === 'out');
  const none = people.filter((p) => groupOf(p.state) === 'auto' || (groupOf(p.state) === 'none' && p.state !== 'told'));
  const atLimit = look !== null && look.left === 0 && app.length > 0;
  const ready = sent === null && app.length > 0 && !atLimit;
  // Never a member with today's automatic reminder: they would get the same message two times on one day.
  const onWhatsApp = rows(atLimit ? [...out, ...app] : out);
  const gotIt = rows(sent !== null ? [...told, ...app] : told, false);
  const everybody = onWhatsApp.length === list.length;
  const gym = snapshot.gym.name;
  const title = noticeTitle(kind, lang);

  const send = async () => {
    setSending(true);
    setUnsure(false);
    try {
      const r = await call<NoticeSent>('desk_notice_send', { p_key: key, p_kind: kind, p_lang: lang, p_people: list.map((v) => v.member.id), p_once: once });
      setSent(r.sent);
    } catch (e) {
      console.warn('[messages] the send has no answer', e);
      setUnsure(true);
    } finally {
      setSending(false);
    }
  };

  if (queue) return <WhatsAppQueue views={queue} kind={kind} onClose={onClose} />;

  const toWhatsApp = (second: boolean, who: MemberView[], all: boolean, these = false) => {
    const name = these ? t('WhatsApp these {n}, one by one', { n: who.length }) : all ? t('WhatsApp all {n}, one by one', { n: who.length }) : who.length === 1 ? t('WhatsApp the other member') : t('WhatsApp the other {n}, one by one', { n: who.length });
    const go = () => setQueue(who);
    return second ? <Button full wrap={compact} variant="ghost" data-testid="notice-whatsapp" onClick={go}><Icon name="whatsapp" size={18} />{name}</Button> : <GreenButton data-testid="notice-whatsapp" onClick={go}>{name}</GreenButton>;
  };
  const others = onWhatsApp.map((p) => p.view);
  const done = (second: boolean) => <Button full variant={second ? 'ghost' : 'primary'} data-testid="notice-done" onClick={onClose}>{t('Done')}</Button>;
  const again = (act: () => void) => <Button full needsInternet data-testid="notice-again" disabled={sending} onClick={act}>{sending ? t('Sending…') : t('Try again')}</Button>;
  const error = (what: string, next: string) => <div data-testid="notice-news" style={{ marginBottom: -space.lg }}><ErrorBanner><strong>{what}</strong><br />{next}</ErrorBanner></div>;

  /** The words of WhatsApp for the first person of that list. */
  const chat = (v: MemberView) => (
    <Preview way="whatsapp" gym={gym} who={firstName(v.member.fullName)} title={title} body={buildMessage(kind, v, messageGym(snapshot), today, lang)} lang={lang} onLang={setLang} />
  );

  let top = null;
  let bar = null;
  const first = app[0];
  const firstView = first ? viewOf.get(first.id) : undefined;
  if (failed) {
    top = <>{error(t('We could not see who has the app.'), t('Try again, or send it on WhatsApp.'))}{list[0] && chat(list[0])}</>;
    // Without an answer the panel still knows who gets today's automatic reminder: never a second one for them.
    const known = list.filter((v) => !appSends(kind, v));
    bar = <>{again(() => void read())}{known.length > 0 && toWhatsApp(true, known, known.length === list.length, known.length < list.length)}</>;
  } else if (look && ready && first && firstView) {
    top = (
      <>
        {unsure && error(t('We could not confirm that it was sent.'), t('Tap “Try again”. Nobody gets it twice.'))}
        <Preview way="app" gym={gym} who={firstName(firstView.member.fullName)} title={title} body={first.body ?? ''} lang={lang} onLang={setLang} money={kind === 'fees'} />
      </>
    );
    bar = (
      <>
        {unsure ? again(() => void send()) : (
          <Button full needsInternet data-testid="notice-send" disabled={sending} onClick={send}>
            {sending ? t('Sending…') : app.length === 1 ? t('Send to 1 member in the app') : t('Send to {n} in the app', { n: app.length })}
          </Button>
        )}
        {others.length > 0 && !sending && toWhatsApp(true, others, false)}
      </>
    );
  } else if (look && sent !== null) {
    top = (
      <Sent sub={others.length > 0 ? t('Now WhatsApp the others.') : undefined}>{sent === 1 ? t('Sent to 1 member in the app.') : t('Sent to {n} members in the app.', { n: sent })}</Sent>
    );
    bar = others.length > 0 ? <>{toWhatsApp(false, others, false)}{done(true)}</> : done(false);
  } else if (look && others.length > 0 && onWhatsApp[0]) {
    top = (
      <>
        {atLimit && <Note sub={app.length === 1 ? t('Send it on WhatsApp now. 1 of them can get it in the app tomorrow.') : t('Send it on WhatsApp now. {n} of them can get it in the app tomorrow.', { n: app.length })}>{t('Your gym sent 10 messages today. That is the most for one day.')}</Note>}
        {told.length > 0 && !atLimit && <p role="status" data-testid="notice-news" style={{ ...words, fontWeight: 600, color: color.goodText }}>{told.length === 1 ? t('1 member already got it in the app today.') : t('{n} members already got it in the app today.', { n: told.length })}</p>}
        {told.length === 0 && !atLimit && <p style={words}>{t('Nobody on this list gets messages in the app, so they all go on WhatsApp.')}</p>}
        {chat(onWhatsApp[0].view)}
      </>
    );
    bar = toWhatsApp(false, others, everybody, !everybody && told.length === 0);
  } else if (look) {
    top = <EmptyState title={t('Nobody on this list needs this message now.')} body={t('See the reasons below.')} />;
    bar = done(false);
  } else {
    bar = <Button full data-testid="notice-send" disabled>{t('Send in the app')}</Button>;
  }

  const appLine = gotIt.length > 0 ? (sent !== null ? t('Sent just now') : t('Sent today')) : t('All with one tap');
  const appPeople = gotIt.length > 0 ? gotIt : ready ? rows(app, false) : [];
  const noneRows = rows(none);
  const nobody = appPeople.length === 0 && others.length === 0;
  return (
    <Sheet wide title={list.length === 1 ? t('{kind} · 1 member', { kind: t(kindLabel(kind)) }) : t('{kind} · {n} members', { kind: t(kindLabel(kind)), n: list.length })} onClose={onClose} footer={<SendBar compact={compact}>{bar}</SendBar>}>
      {!look && !failed ? <NoticeSkeleton /> : (
        <div style={{ display: 'grid', gridTemplateColumns: compact || failed || nobody ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'start', gap: compact ? space.lg : space.xl }}>
          <div style={{ display: 'grid', gap: space.md, minWidth: 0 }}>{top}</div>
          {look && !failed && (
            <WhoGetsIt title={!nobody}>
              {appPeople.length > 0 && <WayRow key={`app-${gotIt.length > 0}`} way="app" name={t('MettleUp app')} line={appLine} people={appPeople} first />}
              {others.length > 0 && <WayRow way="whatsapp" name="WhatsApp" line={t('You send one by one')} people={onWhatsApp} first={appPeople.length === 0} />}
              {noneRows.length > 0 && <WayRow way="none" name={t('No message needed')} line={whyNone(noneRows)} people={noneRows} first={nobody} startOpen={nobody} />}
            </WhoGetsIt>
          )}
        </div>
      )}
    </Sheet>
  );
}
