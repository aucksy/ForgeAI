/**
 * F687 (openspec app-first-messages, D7): a whole list gets a ready message in the MettleUp app first; the others get it on
 * WhatsApp, one by one. On top the message as the member sees it, then who gets it on which way, and one main button in the bar.
 * Which page shows and who stands where: logic/noticePage.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { canStillWhatsApp, reasonOf, type SortedPerson } from '../logic/appNotice';
import { gotIt, leftOutLine, noticePage, notSentLine, rowWhatsAppName, sendName, sentLine, toldLine, tomorrowLine, warnLine, whatsAppName, type PageFacts, type SentNow } from '../logic/noticePage';
import { buildMessage, kindLabel, messageGym, type MessageKind } from '../logic/whatsapp';
import { lookNotice, NOTICE_MAX, noticeKey, sendNotice } from '../shop/appNoticeApi';
import { readAutoAgain, useAutoToday } from '../shop/birthdayAuto';
import { readNotices } from '../shop/messageMarks';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { Icon } from './icons';
import { Button, EmptyState, ErrorBanner, Sheet, color, space, useIsCompact } from './kit';
import { useMessageLang } from './MessageLanguage';
import { GreenButton, Note, NoticeSkeleton, Preview, SendBar, Sent, WayRow, WhoGetsIt, firstName, words, type RowPerson, type Way } from './NoticeParts';
import { useOffline } from './offlineContext';
import { WhatsAppQueue } from './WhatsAppSheet';

/** The one line under "No message needed": the reason, when it is the same for all. */
function whyNone(people: RowPerson[]): string {
  const reasons = [...new Set(people.map((p) => p.reason).filter((r): r is string => r !== null))];
  return reasons.length === 1 ? reasons[0] : t('Tap to see why');
}

const rows = (people: readonly SortedPerson[]): RowPerson[] => people.map((p) => ({ view: p.view, reason: reasonOf(p.why, p.person.payBy) }));
const noReasons = (people: readonly SortedPerson[]): RowPerson[] => people.map((p) => ({ view: p.view, reason: null }));

const Good = ({ children }: { children: string }) => <p role="status" data-testid="notice-news" style={{ ...words, fontWeight: 600, color: color.goodText }}>{children}</p>;

export function AppNoticeSheet({ views, kind, onClose, onDone }: {
  views: MemberView[];
  kind: MessageKind;
  onClose: () => void;
  /** Who is done now: after a send in the app, and at each tap that opens WhatsApp. */
  onDone?: (ids: string[]) => void;
}) {
  const { session } = useAuth();
  const { snapshot, today } = useCrm();
  const { heldMoney } = useOffline();
  const compact = useIsCompact();
  const key = session?.ownerKey ?? '';
  const [lang, setLang] = useMessageLang();
  const [list] = useState(() => views);
  const [found, setFound] = useState<Pick<PageFacts, 'end' | 'look'>>({ end: 'waiting', look: null });
  const [reading, setReading] = useState(true);
  const [sending, setSending] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [trouble, setTrouble] = useState<'no_answer' | { refused: string } | null>(null);
  const [sent, setSent] = useState<SentNow | null>(null);
  const [queue, setQueue] = useState<MemberView[] | null>(null);
  const [once] = useState(noticeKey);
  /** Who was in the send that has no answer: "Try again" asks for the same people. */
  const tried = useRef<readonly string[] | null>(null);
  const turn = useRef(0);

  // The reminders of today as they were when the page opened: a later reading never moves a person under a finger.
  const autoNow = useAutoToday();
  const autoThen = useRef<Exclude<typeof autoNow, 'waiting' | 'failed'> | null>(null);
  if (!autoThen.current && typeof autoNow === 'function') autoThen.current = autoNow;
  const auto = autoThen.current ?? autoNow;
  const held = useMemo(() => new Set(heldMoney.map((h) => h.memberId)), [heldMoney]);

  const read = useCallback(async () => {
    const mine = (turn.current += 1);
    setReading(true);
    const r = await lookNotice(key, { kind, lang, people: list.map((v) => v.member.id) });
    if (mine !== turn.current) return; // another language was picked meanwhile
    setReading(false);
    if (r.end === 'ok') {
      setStopped(false);
      setTrouble(null);
      setFound({ end: 'ok', look: r.look });
    } else setFound((f) => ({ ...f, end: r.end }));
  }, [key, kind, lang, list]);
  useEffect(() => {
    void read();
  }, [read]);

  const page = useMemo(() => noticePage({ kind, views: list, ...found, auto, held, sent, stopped, most: NOTICE_MAX }), [kind, list, found, auto, held, sent, stopped]);

  const send = async () => {
    const ids = tried.current ?? page.part.ids;
    setSending(true);
    setTrouble(null);
    const r = await sendNotice(key, { kind, lang, people: ids, once });
    tried.current = r.end === 'no_answer' ? ids : null;
    if (r.end === 'sent') {
      const now: SentNow = { ids, count: r.sent.sent, notSent: r.sent.notSent };
      if (now.count > 0) {
        setSent(now);
        onDone?.(gotIt(now));
      }
      void readNotices(key);
      // Nobody got it, or the list is longer than one send: ask again, and show the page that fits.
      if (now.count === 0 || page.part.more) await read();
    } else if (r.end === 'no_answer') setTrouble('no_answer');
    else if (r.end === 'old') setFound((f) => ({ ...f, end: 'old' }));
    else if (r.full) setStopped(true);
    else setTrouble({ refused: r.words });
    setSending(false);
  };

  const readAgain = async () => {
    setReading(true);
    if (auto === 'failed') await readAutoAgain(key);
    await read();
  };

  const toQueue = page.page === 'old' ? list : queue;
  if (toQueue) return <WhatsAppQueue views={toQueue} kind={kind} onClose={onClose} onOpened={(id) => onDone?.([id])} />;

  const gym = snapshot.gym.name;
  const others = page.whatsapp.people.map((p) => p.view);
  const toWhatsApp = (second: boolean) => {
    const name = whatsAppName(page.whatsapp.word, others.length);
    const go = () => setQueue(others);
    return second ? <Button full wrap={compact} variant="ghost" data-testid="notice-whatsapp" onClick={go}><Icon name="whatsapp" size={18} />{name}</Button> : <GreenButton data-testid="notice-whatsapp" onClick={go}>{name}</GreenButton>;
  };
  const done = (second: boolean) => <Button full variant={second ? 'ghost' : 'primary'} data-testid="notice-done" onClick={onClose}>{t('Done')}</Button>;
  const again = (act: () => void) => <Button full needsInternet data-testid="notice-again" disabled={sending || reading} onClick={act}>{t('Try again')}</Button>;
  const error = (what: string, next?: string, risk?: string) => <div data-testid="notice-news" style={{ marginBottom: -space.lg }}><ErrorBanner><strong>{what}</strong>{risk && <><br /><span data-testid="notice-no-settings">{risk}</span></>}{next && <><br />{next}</>}</ErrorBanner></div>;
  /** The words of WhatsApp for the first person of that list. */
  const chat = (v: MemberView | undefined) => v && <Preview way="whatsapp" gym={gym} who={firstName(v.member.fullName)} title="" body={buildMessage(kind, v, messageGym(snapshot), today, lang)} lang={lang} onLang={setLang} />;
  const notSent = sent?.notSent.length ? notSentLine(sent.notSent.length, list.find((v) => v.member.id === sent.notSent[0].id)?.member.fullName ?? '') : null;

  let top = null;
  let bar = null;
  if (page.page === 'waiting') {
    bar = <Button full data-testid="notice-send" disabled>{t('Send in the app')}</Button>;
  } else if (page.page === 'failed') {
    top = (
      <>
        {error(t('We could not see who has the app.'), t('Try again, or send it on WhatsApp.'), auto === 'failed' ? t('We could not read today’s automatic reminders, so some members may get this two times.') : undefined)}
        {page.leftOut.map((x) => <p key={x.why} data-testid={`notice-left-out-${x.why}`} style={words}>{leftOutLine(x)}</p>)}
        {chat(others[0])}
      </>
    );
    bar = <>{again(() => void readAgain())}{others.length > 0 && toWhatsApp(true)}</>;
  } else if (page.page === 'ready') {
    const first = page.app.people[0];
    top = (
      <>
        {trouble === 'no_answer' ? error(t('We could not confirm that it was sent.'), t('Tap “Try again”. Nobody gets it twice.')) : trouble && error(trouble.refused)}
        {sent && <Good>{sentLine(sent.count)}</Good>}
        {notSent && <p data-testid="notice-not-sent" style={words}>{notSent}</p>}
        {page.warn > 0 && trouble !== 'no_answer' && <Note data-testid="notice-warning" sub={t('Members who get many messages start to ignore them.')}>{warnLine(page.warn, list.length === 1 ? first.view.member.fullName : null)}</Note>}
        <Preview way="app" gym={gym} who={firstName(first.view.member.fullName)} title={found.look?.title ?? ''} body={first.person.body ?? ''} lang={lang} onLang={setLang} money={kind === 'fees'} waiting={reading && !sending} />
      </>
    );
    bar = (
      <>
        {trouble === 'no_answer' ? again(() => void send()) : (
          <Button full needsInternet data-testid="notice-send" disabled={sending || reading} onClick={send}>{sending ? t('Sending…') : sendName(page.part)}</Button>
        )}
        {others.length > 0 && !sending && toWhatsApp(true)}
      </>
    );
  } else if (page.page === 'sent') {
    top = <Sent sub={[notSent, others.length > 0 ? t('Now WhatsApp the others.') : null]}>{sentLine(sent?.count ?? 0)}</Sent>;
    bar = others.length > 0 ? <>{toWhatsApp(false)}{done(true)}</> : done(false);
  } else if (page.page === 'stop' || page.page === 'whatsapp') {
    const waitN = page.whatsapp.people.filter((p) => p.group === 'app').length;
    top = (
      <>
        {page.page === 'stop' && <Note sub={tomorrowLine(waitN)}>{t('Your gym already sent 300 messages in the app today. That is the most for one day.')}</Note>}
        {sent && <Good>{sentLine(sent.count)}</Good>}
        {page.page === 'whatsapp' && page.told > 0 && <Good>{toldLine(page.told)}</Good>}
        {page.page === 'whatsapp' && page.noApp && <p style={words}>{t('Nobody on this list gets messages in the app, so they all go on WhatsApp.')}</p>}
        {chat(others[0])}
      </>
    );
    bar = toWhatsApp(false);
  } else {
    top = <EmptyState title={t('Nobody on this list needs this message now.')} body={t('See the reasons below.')} />;
    bar = done(false);
  }

  /** The end of an open row: the same people on WhatsApp, when the desk wants that. */
  const rowToWhatsApp = (way: Way | 'none', people: readonly SortedPerson[]) => {
    const who = people.filter(canStillWhatsApp).map((p) => p.view);
    return who.length > 0 && <Button full wrap variant="ghost" data-testid={`notice-row-whatsapp-${way}`} disabled={sending} onClick={() => setQueue(who)}><Icon name="whatsapp" size={18} />{rowWhatsAppName(who.length, way === 'app' && page.page === 'ready')}</Button>;
  };
  const app = page.app.people;
  const appLine = { before: t('All with one tap'), now: t('Sent just now'), today: t('Sent today') }[page.app.line];
  const noneRows = rows(page.none);
  const nobody = app.length === 0 && others.length === 0;
  const showRows = page.page !== 'waiting' && page.page !== 'failed';
  return (
    <Sheet wide title={list.length === 1 ? t('{kind} · 1 member', { kind: t(kindLabel(kind)) }) : t('{kind} · {n} members', { kind: t(kindLabel(kind)), n: list.length.toLocaleString('en-IN') })} onClose={onClose} footer={<SendBar compact={compact}>{bar}</SendBar>}>
      {page.page === 'waiting' ? <NoticeSkeleton /> : (
        <div style={{ display: 'grid', gridTemplateColumns: compact || !showRows || nobody ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'start', gap: compact ? space.lg : space.xl }}>
          <div style={{ display: 'grid', gap: space.md, minWidth: 0 }}>{top}</div>
          {showRows && (
            <WhoGetsIt title={!nobody}>
              {app.length > 0 && <WayRow key={`app-${page.app.line}`} way="app" name={t('MettleUp app')} line={appLine} people={noReasons(app)} first foot={rowToWhatsApp('app', app)} />}
              {others.length > 0 && <WayRow way="whatsapp" name="WhatsApp" line={t('You send one by one')} people={rows(page.whatsapp.people)} first={app.length === 0} />}
              {noneRows.length > 0 && <WayRow key={`none-${page.page === 'nobody'}`} way="none" name={t('No message needed')} line={whyNone(noneRows)} people={noneRows} first={nobody} startOpen={page.page === 'nobody'} foot={rowToWhatsApp('none', page.none)} />}
            </WhoGetsIt>
          )}
        </div>
      )}
    </Sheet>
  );
}
