/**
 * F687 (openspec app-first-messages, D7): a ready message to one member. Two ways side by side, the MettleUp app first when it
 * reaches them; the message stands in the middle and can be changed there. PICTURES ONLY on a try/ branch: this is not the build.
 */
import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { atRiskList } from '../logic/attendance';
import { groupOf, noticeTitle, reasonOf, type NoticeLook, type NoticeSent } from '../logic/appNotice';
import { isBirthdayToday } from '../logic/homeTiles';
import { validateE164 } from '../logic/members';
import { buildMessage, kindLabel, messageGym, messageKindsFor, yearsWithGym, type MessageKind } from '../logic/whatsapp';
import { call } from '../shop/api';
import { useAppSends } from '../shop/birthdayAuto';
import { whatsAppHref } from '../shop/invite';
import { useMessageMarks } from '../shop/messageMarks';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { AppSendsLine } from './AppSendsLine';
import { Button, ChipToggle, ErrorBanner, Sheet, space, useIsCompact } from './kit';
import { useMessageLang } from './MessageLanguage';
import { MessagedMark } from './MessagedMark';
import { GreenButton, Note, NoticeSkeleton, Preview, SendBar, Sent, firstName, words, type Way } from './NoticeParts';

export function MessageSheet({ view, onClose }: { view: MemberView; onClose: () => void }) {
  const { session } = useAuth();
  const { snapshot, today } = useCrm();
  const { noteOpened } = useMessageMarks();
  const appSends = useAppSends();
  const compact = useIsCompact();
  const key = session?.ownerKey ?? '';
  const [lang, setLang] = useMessageLang();
  const kinds = useMemo(() => {
    const away = atRiskList(snapshot.members, snapshot.memberships, snapshot.visits, today).some((r) => r.member.id === view.member.id);
    return messageKindsFor(view, isBirthdayToday(view.member.dateOfBirth, today), { away, yearsWithGym: yearsWithGym(view.member.joinedOn, today), today });
  }, [view, today, snapshot.members, snapshot.memberships, snapshot.visits]);
  const [kind, setKind] = useState<MessageKind>(kinds[0]);
  const [look, setLook] = useState<NoticeLook | null>(null);
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<Way | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const id = view.member.id;
  const name = view.member.fullName;
  const gym = snapshot.gym.name;
  useEffect(() => {
    void call<NoticeLook>('desk_notice_look', { p_key: key, p_kind: kind, p_lang: lang, p_people: [id] }).then(setLook, (e) => {
      console.warn('[messages] who has the app was not read', e);
      setFailed(true);
    });
  }, [key, kind, lang, id]);
  const p = look?.people[0];
  const reaches = p?.state === 'app' && look?.place !== false;
  const way: Way = picked ?? (reaches ? 'app' : 'whatsapp');
  const slot = `${way}-${kind}-${lang}`;
  const text = typed[slot] ?? (way === 'app' ? p?.body ?? '' : buildMessage(kind, view, messageGym(snapshot), today, lang));
  const phoneOk = validateE164(view.member.phone) !== null;
  const title = noticeTitle(kind, lang);
  const why = failed
    ? t('We could not see who has the app.')
    : p && !reaches
      ? look?.place === false
        ? t('{name} already got 2 messages in the app today. Send this one on WhatsApp.', { name })
        : groupOf(p.state) === 'out'
          ? t('{name} does not get messages in the app. Reason: {reason}.', { name, reason: reasonOf(p) ?? '' })
          : p.state === 'told'
            ? t('{name} already got this message in the app today.', { name })
            : t('{name} may not need this message. Reason: {reason}.', { name, reason: reasonOf(p) ?? '' })
      : null;

  const bar = sent ? (
    <Button full data-testid="notice-done" onClick={onClose}>{t('Done')}</Button>
  ) : way === 'app' ? (
    <Button
      full
      needsInternet
      data-testid="notice-send-one"
      disabled={busy || !p || text.trim() === ''}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await call<NoticeSent>('desk_notice_send', { p_key: key, p_kind: kind, p_lang: lang, p_people: [id], p_once: 'one', p_text: text });
          setSent(r.sent === 1);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? t('Sending…') : t('Send in the app')}
    </Button>
  ) : (
    <GreenButton data-testid="notice-whatsapp-one" disabled={!phoneOk || (!look && !failed)} href={whatsAppHref(text, view.member.phone)} onClick={() => noteOpened(id, kind)}>
      {t('Send on WhatsApp')}
    </GreenButton>
  );

  return (
    <Sheet title={t('Message {name}', { name })} onClose={onClose} footer={<SendBar compact={compact}>{bar}</SendBar>}>
      {!look && !failed ? <NoticeSkeleton rows={0} /> : sent ? (
        <Sent>{t('Sent to {name} in the app.', { name: firstName(name) })}</Sent>
      ) : (
        <div style={{ display: 'grid', gap: space.md }}>
          {/* Two ways only when the app reaches them; else the reason stands here and WhatsApp is the way. */}
          {reaches && (
            <div>
              <ChipToggle variant="tabs" label={t('How to send it')} value={way} onChange={(v) => setPicked(v as Way)} options={[{ value: 'app', label: t('MettleUp app') }, { value: 'whatsapp', label: 'WhatsApp' }]} />
            </div>
          )}
          {why && (p && groupOf(p.state) !== 'out' && p.state !== 'app' ? <Note data-testid="notice-reason" sub={t('You can still send it on WhatsApp.')}>{why}</Note> : <p data-testid="notice-reason" style={words}>{why}</p>)}
          {kinds.length > 1 && <ChipToggle label={t('Which message')} value={kind} onChange={(v) => setKind(v as MessageKind)} options={kinds.map((k) => ({ value: k, label: t(kindLabel(k)) }))} />}
          <Preview way={way} gym={gym} who={firstName(name)} title={title} body={text} lang={lang} onLang={setLang} money={kind === 'fees'} onText={(v) => setTyped((x) => ({ ...x, [slot]: v }))} />
          <MessagedMark memberId={id} />
          {way === 'whatsapp' && <AppSendsLine show={appSends(kind, view)} />}
          {way === 'whatsapp' && !phoneOk && <ErrorBanner>This mobile number is not complete, so WhatsApp can’t open it. Tap Edit on their page to fix it.</ErrorBanner>}
        </div>
      )}
    </Sheet>
  );
}
