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
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { Sheet, space, useIsCompact } from './kit';
import { useMessageLang } from './MessageLanguage';
import { News, NoticeSkeleton, PopUp, Preview, SendBar, WayButton, WayRow, WhoGetsIt, firstName, type RowPerson } from './NoticeParts';
import { WhatsAppQueue } from './WhatsAppSheet';

/** The one line under "No message needed": the reasons, when they are few. */
function whyNone(people: RowPerson[]): string {
  const reasons = [...new Set(people.map((p) => p.reason).filter((r): r is string => r !== null))];
  return reasons.length > 0 && reasons.length < 3 ? reasons.join(' · ') : t('Tap to see why');
}

export function AppNoticeSheet({ views, kind, onClose }: { views: MemberView[]; kind: MessageKind; onClose: () => void }) {
  const { session } = useAuth();
  const { snapshot, today } = useCrm();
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

  const toWhatsApp = (soft: boolean, who: MemberView[], all: boolean) => (
    <WayButton way="whatsapp" soft={soft} data-testid="notice-whatsapp" onClick={() => setQueue(who)}>
      {all ? t('WhatsApp all {n}, one by one', { n: who.length }) : who.length === 1 ? t('WhatsApp the other member') : t('WhatsApp the other {n}, one by one', { n: who.length })}
    </WayButton>
  );
  const others = onWhatsApp.map((p) => p.view);
  const done = (soft: boolean) => <WayButton way="app" soft={soft} data-testid="notice-done" onClick={onClose}>{t('Done')}</WayButton>;
  const again = (act: () => void) => <WayButton way="app" needsInternet data-testid="notice-again" disabled={sending} onClick={act}>{sending ? t('Sending…') : t('Try again')}</WayButton>;

  /** The words of WhatsApp for the first person of that list. */
  const chat = (v: MemberView) => (
    <Preview way="whatsapp" gym={gym} who={firstName(v.member.fullName)} title={title} body={buildMessage(kind, v, messageGym(snapshot), today, lang)} lang={lang} onLang={setLang} />
  );

  let top = null;
  let bar = null;
  const first = app[0];
  const firstView = first ? viewOf.get(first.id) : undefined;
  if (failed) {
    top = <><News tone="bad" sub={t('Try again, or send it on WhatsApp.')}>{t('We could not see who has the app.')}</News>{list[0] && chat(list[0])}</>;
    bar = <>{again(() => void read())}{toWhatsApp(true, list, true)}</>;
  } else if (look && ready && first && firstView) {
    top = (
      <>
        {unsure && <News tone="bad" sub={t('Tap “Try again”. Nobody gets it twice.')}>{t('We could not confirm that it was sent.')}</News>}
        <Preview way="app" gym={gym} who={firstName(firstView.member.fullName)} title={title} body={first.body ?? ''} lang={lang} onLang={setLang} money={kind === 'fees'} />
      </>
    );
    bar = (
      <>
        {unsure ? again(() => void send()) : (
          <WayButton way="app" needsInternet data-testid="notice-send" disabled={sending} onClick={send}>
            {sending ? t('Sending…') : app.length === 1 ? t('Send to 1 member in the app') : t('Send to {n} in the app', { n: app.length })}
          </WayButton>
        )}
        {others.length > 0 && !sending && toWhatsApp(true, others, false)}
      </>
    );
  } else if (look && sent !== null) {
    top = (
      <>
        <News tone="good" sub={others.length > 0 ? t('Now WhatsApp the others.') : undefined}>{sent === 1 ? t('Sent to 1 member in the app.') : t('Sent to {n} members in the app.', { n: sent })}</News>
        {others.length > 0 && onWhatsApp[0] ? chat(onWhatsApp[0].view) : <PopUp gym={gym} title={title} sent />}
      </>
    );
    bar = others.length > 0 ? <>{toWhatsApp(false, others, false)}{done(true)}</> : done(false);
  } else if (look && others.length > 0 && onWhatsApp[0]) {
    top = (
      <>
        {atLimit && <News tone="plain" sub={t('Send it on WhatsApp now, or in the app tomorrow.')}>{t('Your gym sent 10 messages today. That is the most for one day.')}</News>}
        {told.length > 0 && !atLimit && <News tone="good" sub={t('Now WhatsApp the others.')}>{told.length === 1 ? t('1 member already got it in the app today.') : t('{n} members already got it in the app today.', { n: told.length })}</News>}
        {chat(onWhatsApp[0].view)}
      </>
    );
    bar = toWhatsApp(false, others, everybody);
  } else if (look) {
    top = <News tone="good" sub={t('See the reasons below.')}>{t('Nobody on this list needs this message now.')}</News>;
    bar = done(false);
  } else {
    bar = <WayButton way="app" data-testid="notice-send" disabled>{t('Send in the app')}</WayButton>;
  }

  const appLine = gotIt.length > 0
    ? sent !== null ? t('Sent just now') : t('Sent today')
    : ready ? t('All with one tap') : atLimit ? t('Again tomorrow') : t('Nobody on this list gets it there');
  const appPeople = gotIt.length > 0 ? gotIt : ready ? rows(app, false) : [];
  const noneRows = rows(none);
  const showApp = appPeople.length > 0 || others.length > 0;
  return (
    <Sheet wide title={list.length === 1 ? t('{kind} · 1 member', { kind: t(kindLabel(kind)) }) : t('{kind} · {n} members', { kind: t(kindLabel(kind)), n: list.length })} onClose={onClose} footer={<SendBar compact={compact}>{bar}</SendBar>}>
      {!look && !failed ? <NoticeSkeleton /> : (
        <div style={{ display: 'grid', gridTemplateColumns: compact || failed || !showApp ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'start', gap: compact ? space.lg : space.xl }}>
          <div style={{ display: 'grid', gap: space.md, minWidth: 0 }}>{top}</div>
          {look && !failed && (
            <WhoGetsIt>
              {showApp && <WayRow key={`app-${gotIt.length > 0}`} way="app" name={t('MettleUp app')} line={appLine} people={appPeople} done={gotIt.length > 0} off={appPeople.length === 0} last={others.length === 0 && noneRows.length === 0} />}
              {others.length > 0 && <WayRow way="whatsapp" name="WhatsApp" line={t('You send one by one')} people={onWhatsApp} last={noneRows.length === 0} />}
              {noneRows.length > 0 && <WayRow way="none" name={t('No message needed')} line={whyNone(noneRows)} people={noneRows} last startOpen={!showApp} />}
            </WhoGetsIt>
          )}
        </div>
      )}
    </Sheet>
  );
}
