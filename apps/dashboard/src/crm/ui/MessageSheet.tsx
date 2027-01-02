/**
 * F687 (openspec app-first-messages, D7): a ready message to one member. Two ways side by side, the MettleUp app first when it
 * reaches them; the message stands in the middle and can be changed there. Which way shows, and why: logic/onePage.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import type { NoticeLook } from '../logic/appNotice';
import { atRiskList } from '../logic/attendance';
import { isBirthdayToday } from '../logic/homeTiles';
import { validateE164 } from '../logic/members';
import type { MessageLang } from '../logic/messageWords';
import { warnLine } from '../logic/noticePage';
import { itWent, lettersOver, onePage, ownWords, tooLongLine, WAIT_MS, type OnePage } from '../logic/onePage';
import { buildMessage, kindLabel, messageGym, messageKindsFor, yearsWithGym, type MessageKind } from '../logic/whatsapp';
import { lookNotice, NOTICE_TEXT_MAX, noticeKey, sendNotice } from '../shop/appNoticeApi';
import { readAutoAgain, useAppSends, useAutoToday } from '../shop/birthdayAuto';
import { whatsAppHref } from '../shop/invite';
import { readNotices, useMessageMarks } from '../shop/messageMarks';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { AppSendsLine } from './AppSendsLine';
import { Button, ChipToggle, ErrorBanner, Sheet, space, useIsCompact } from './kit';
import { useMessageLang } from './MessageLanguage';
import { MessagedMark } from './MessagedMark';
import { GreenButton, Note, NoticeSkeleton, Preview, SendBar, Sent, firstName, words, type Way } from './NoticeParts';
import { useOffline } from './offlineContext';

/** The server's answer for one kind in one language. `again`: it stays on the page, and the server is asked once more. */
interface Answer {
  end: 'ok' | 'failed';
  look: NoticeLook | null;
  again: boolean;
}
type Answers = Record<string, Answer | undefined>;
const askAgain = (all: Answers, slot: string): Answers => {
  const a = all[slot];
  return a ? { ...all, [slot]: { ...a, again: true } } : all;
};

export function MessageSheet({ view, startWith, onClose }: {
  view: MemberView;
  /** The message to open on, when it fits this member (a list of renewals opens on "Plan ending"). */
  startWith?: MessageKind;
  onClose: () => void;
}) {
  const { session } = useAuth();
  const { snapshot, today } = useCrm();
  const { cloud } = useShop();
  const { heldMoney } = useOffline();
  const { noteOpened, appOff } = useMessageMarks();
  const appSends = useAppSends();
  const compact = useIsCompact();
  const key = session?.ownerKey ?? '';
  const [lang, setLang] = useMessageLang();
  const kinds = useMemo(() => {
    // "Haven't seen you" only for a member on the Away list (logic/attendance.ts), the same rule as Visits → Stopped coming;
    // "Years with us" only on the day they joined, a year or more ago.
    const away = atRiskList(snapshot.members, snapshot.memberships, snapshot.visits, today).some((r) => r.member.id === view.member.id);
    return messageKindsFor(view, isBirthdayToday(view.member.dateOfBirth, today), { away, yearsWithGym: yearsWithGym(view.member.joinedOn, today), today });
  }, [view, today, snapshot.members, snapshot.memberships, snapshot.visits]);
  const [kind, setKind] = useState<MessageKind>(startWith && kinds.includes(startWith) ? startWith : kinds[0]);
  const [answers, setAnswers] = useState<Answers>({});
  const [gone, setGone] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [slowFor, setSlowFor] = useState<string | null>(null);
  const [typed, setTyped] = useState<Record<string, string | undefined>>({});
  const [picked, setPicked] = useState<Way | null>(null);
  const [settings, setSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [trouble, setTrouble] = useState<'no_answer' | { refused: string } | null>(null);
  const [once] = useState(noticeKey);
  /** The message of the send that has no answer; 'many' = the desk changed it and tried again, so nobody knows which one went. */
  const tried = useRef<string | null>(null);

  const id = view.member.id;
  const name = view.member.fullName;
  const slot = `${kind}-${lang}`;
  const now = answers[slot];
  // No member app at this gym, or a server without messages in the app: WhatsApp only, as before.
  const old = cloud === null || appOff || gone;
  const ask = !old && (!now || now.again);
  useEffect(() => {
    if (!ask) return undefined;
    let mine = true;
    void lookNotice(key, { kind, lang, people: [id] }).then((r) => {
      if (!mine) return; // another kind or language was picked meanwhile
      if (r.end === 'old') setGone(true);
      else if (r.end === 'ok') {
        setStopped(false);
        setAnswers((all) => ({ ...all, [slot]: { end: 'ok', look: r.look, again: false } }));
      } else setAnswers((all) => ({ ...all, [slot]: { end: 'failed', look: all[slot]?.look ?? null, again: false } }));
    });
    return () => {
      mine = false;
    };
  }, [ask, key, kind, lang, id, slot]);

  // The reminders of today as they were when the page opened, as on the page of a list.
  const autoNow = useAutoToday();
  const autoThen = useRef<Exclude<typeof autoNow, 'waiting' | 'failed'> | null>(null);
  if (!autoThen.current && typeof autoNow === 'function') autoThen.current = autoNow;
  const auto = autoThen.current ?? autoNow;
  const held = useMemo(() => new Set(heldMoney.map((h) => h.memberId)), [heldMoney]);

  const before = useRef<Pick<OnePage, 'tabs' | 'way'> | null>(null);
  const page = onePage({ kind, view, end: old ? 'old' : (now?.end ?? 'waiting'), look: now?.look ?? null, auto, held, stopped, slow: slowFor === slot, picked, before: before.current });
  const reading = ask || settings;
  const waits = page.waits || reading;
  const { tabs, way, grey } = page;
  useEffect(() => {
    if (!grey) before.current = { tabs, way };
  }, [grey, tabs, way]);
  useEffect(() => {
    if (!waits) return undefined;
    const timer = window.setTimeout(() => setSlowFor(slot), WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [waits, slot]);

  const box = `${way}-${slot}`;
  const body = way === 'app' ? (now?.look?.people.find((p) => p.id === id)?.body ?? '') : buildMessage(kind, view, messageGym(snapshot), today, lang);
  const text = typed[box] ?? body;
  const own = ownWords(text, body);
  const over = way === 'app' && !grey ? lettersOver(own, NOTICE_TEXT_MAX) : 0;
  const phoneOk = validateE164(view.member.phone) !== null;

  /** Another kind or language: a refusal was about the message before, and a question that failed is asked again. */
  const go = (k: MessageKind, l: MessageLang) => {
    setKind(k);
    if (l !== lang) setLang(l);
    setTrouble((x) => (x === 'no_answer' ? x : null));
    setAnswers((all) => (all[`${k}-${l}`]?.end === 'failed' ? askAgain(all, `${k}-${l}`) : all));
  };

  const readAgain = async () => {
    setSlowFor(null);
    setSettings(true);
    if (auto === 'failed') await readAutoAgain(key);
    setAnswers((all) => askAgain(all, slot));
    setSettings(false);
  };

  const send = async () => {
    const message = JSON.stringify([slot, own]);
    const same = tried.current === null || tried.current === message;
    setBusy(true);
    setTrouble(null);
    const r = await sendNotice(key, { kind, lang, people: [id], once, text: own });
    if (r.end === 'no_answer') {
      tried.current = same ? message : 'many';
      setTrouble('no_answer');
    } else {
      tried.current = null;
      if (r.end === 'sent') {
        void readNotices(key);
        if (itWent(r.sent, same)) setSent(true);
        // Not this message: ask again, and show the page that fits. What the server just said about the member shows at once.
        else setAnswers(now?.look && r.sent.again !== true && r.sent.notSent.length > 0 ? { [slot]: { end: 'ok', look: { ...now.look, people: r.sent.notSent }, again: true } } : {});
      } else if (r.end === 'old') setGone(true);
      else if (r.full) {
        setStopped(true);
        setAnswers(now ? { [slot]: { ...now, again: true } } : {});
      } else setTrouble({ refused: r.words });
    }
    setBusy(false);
  };

  const inApp = way === 'app' && !sent;
  const bar = sent ? (
    <Button full data-testid="notice-done" onClick={onClose}>{t('Done')}</Button>
  ) : inApp ? (
    <Button full needsInternet data-testid={trouble === 'no_answer' ? 'notice-again' : 'notice-send-one'} disabled={busy || grey || over > 0 || text.trim() === ''} onClick={send}>
      {busy ? t('Sending…') : trouble === 'no_answer' ? t('Try again') : t('Send in the app')}
    </Button>
  ) : (
    <>
      <GreenButton data-testid="notice-whatsapp-one" disabled={!phoneOk || grey || busy} href={whatsAppHref(text, view.member.phone)} onClick={() => noteOpened(id, kind)}>
        {t('Send on WhatsApp')}
      </GreenButton>
      {page.again && <Button full needsInternet variant="ghost" data-testid="notice-again" disabled={reading} onClick={() => void readAgain()}>{t('Try again')}</Button>}
    </>
  );

  return (
    <Sheet title={t('Message {name}', { name })} onClose={onClose} footer={<SendBar compact={compact}>{bar}</SendBar>}>
      {sent ? (
        <Sent>{t('Sent to {name} in the app.', { name: firstName(name) })}</Sent>
      ) : grey && !before.current ? <NoticeSkeleton rows={0} /> : (
        <div style={{ display: 'grid', gap: space.md }}>
          {inApp && trouble && (
            <div data-testid="notice-news" style={{ marginBottom: -space.lg }}>
              <ErrorBanner>
                {trouble === 'no_answer' ? <><strong>{t('We could not confirm that it was sent.')}</strong><br />{t('Tap “Try again”. Nobody gets it twice.')}</> : <strong>{trouble.refused}</strong>}
              </ErrorBanner>
            </div>
          )}
          {/* Two ways only when the app reaches them; else the reason stands here and WhatsApp is the way. */}
          {tabs && (
            <div>
              <ChipToggle variant="tabs" label={t('How to send it')} value={way} onChange={(v) => setPicked(v as Way)} options={[{ value: 'app', label: t('MettleUp app') }, { value: 'whatsapp', label: 'WhatsApp' }]} />
            </div>
          )}
          {page.warn && trouble !== 'no_answer' && <Note data-testid="notice-warning" sub={t('Members who get many messages start to ignore them.')}>{warnLine(1, name)}</Note>}
          {page.line && <p data-testid="notice-reason" style={words}>{page.line}</p>}
          {page.note && <Note data-testid="notice-not-needed" sub={t('You can still send it on WhatsApp.')}>{page.note}</Note>}
          {kinds.length > 1 && <ChipToggle label={t('Which message')} value={kind} onChange={(v) => go(v as MessageKind, lang)} options={kinds.map((k) => ({ value: k, label: t(kindLabel(k)) }))} />}
          <Preview
            way={way}
            gym={snapshot.gym.name}
            who={firstName(name)}
            title={grey ? '\u00a0' : (now?.look?.title ?? '')}
            body={text}
            lang={lang}
            onLang={(l) => go(kind, l)}
            money={kind === 'fees'}
            waiting={grey}
            error={over > 0 ? tooLongLine(over) : null}
            onText={(v) => setTyped((x) => ({ ...x, [box]: v === body ? undefined : v }))}
          />
          <MessagedMark memberId={id} />
          {/* The yellow card says it already. */}
          {way === 'whatsapp' && !grey && !page.note && <AppSendsLine show={appSends(kind, view)} />}
          {way === 'whatsapp' && !phoneOk && <ErrorBanner>{t('This mobile number is not complete, so WhatsApp can’t open it. Tap Edit on their page to fix it.')}</ErrorBanner>}
        </div>
      )}
    </Sheet>
  );
}
