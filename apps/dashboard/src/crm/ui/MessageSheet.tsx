/**
 * F687 (openspec app-first-messages, D7): a ready message to one member. In the MettleUp app when it reaches them, else the
 * WhatsApp page of today with the reason. PICTURES ONLY on a try/ branch: this file is not the build.
 */
import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { groupOf, noticeTitle, reasonOf, type NoticeLook, type NoticeSent } from '../logic/appNotice';
import { isBirthdayToday } from '../logic/homeTiles';
import { kindLabel, messageKindsFor, yearsWithGym, type MessageKind } from '../logic/whatsapp';
import { call } from '../shop/api';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { Button, ChipToggle, Sheet, TextField, color, font, space } from './kit';
import { LanguagePicker, useMessageLang } from './MessageLanguage';
import { WhatsAppSheet } from './WhatsAppSheet';

const line = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.45, color: color.inkSecondary } as const;

export function MessageSheet({ view, onClose }: { view: MemberView; onClose: () => void }) {
  const { session } = useAuth();
  const { today } = useCrm();
  const key = session?.ownerKey ?? '';
  const [lang, setLang] = useMessageLang();
  const kinds = useMemo(
    () => messageKindsFor(view, isBirthdayToday(view.member.dateOfBirth, today), { away: false, yearsWithGym: yearsWithGym(view.member.joinedOn, today), today }),
    [view, today],
  );
  const [kind, setKind] = useState<MessageKind>(kinds[0]);
  const [look, setLook] = useState<NoticeLook | null>(null);
  const [text, setText] = useState('');
  const [whatsApp, setWhatsApp] = useState(false);
  const [sent, setSent] = useState(false);
  const id = view.member.id;
  const name = view.member.fullName;
  useEffect(() => {
    void call<NoticeLook>('desk_notice_look', { p_key: key, p_kind: kind, p_lang: lang, p_people: [id] }).then(
      (r) => {
        setLook(r);
        setText(r.people[0]?.body ?? '');
      },
      (e) => console.warn('[messages] who has the app was not read', e),
    );
  }, [key, kind, lang, id]);
  const p = look?.people[0];
  if (!p) return null;
  if (whatsApp) return <WhatsAppSheet view={view} startWith={kind} onClose={onClose} />;
  if (groupOf(p.state) === 'out') {
    return <WhatsAppSheet view={view} startWith={kind} onClose={onClose} note={t('{name} does not get messages in the app. Reason: {reason}.', { name, reason: reasonOf(p) ?? '' })} />;
  }
  const full = look?.place === false;
  return (
    <Sheet title={t('Message {name}', { name })} onClose={onClose}>
      {!sent && <ChipToggle label={t('Which message')} value={kind} onChange={(v) => setKind(v as MessageKind)} options={kinds.map((k) => ({ value: k, label: t(kindLabel(k)) }))} />}
      {sent ? (
        <div style={{ display: 'grid', gap: space.md }}>
          <p role="status" style={{ ...line, fontSize: 16, fontWeight: 700, color: color.ink }}>{`✓ ${t('Sent to {name} in the app.', { name })}`}</p>
          <Button full data-testid="notice-done" onClick={onClose}>{t('Done')}</Button>
        </div>
      ) : (
        <>
          <div style={{ marginTop: space.md }}>
            <LanguagePicker value={lang} onChange={setLang} />
          </div>
          <p style={{ ...line, marginTop: space.md, color: color.ink }}>
            {full ? t('{name} already got 2 messages in the app today. Send this one on WhatsApp.', { name }) : t('{name} gets it in the MettleUp app.', { name })}
          </p>
          {!full && (
            <>
              <p style={{ ...line, marginTop: space.md, fontSize: 15, fontWeight: 700, color: color.ink }}>{noticeTitle(kind, lang)}</p>
              <TextField label={t('Message (you can change it)')} value={text} onChange={setText} multiline autoGrow />
              {kind === 'fees' && (
                <p style={{ ...line, marginTop: space.sm, fontSize: 13 }}>{t('The locked phone shows only “{title}”. The amount shows inside the app.', { title: noticeTitle(kind, lang) })}</p>
              )}
            </>
          )}
          <div style={{ display: 'grid', gap: space.sm, marginTop: space.lg }}>
            {!full && (
              <Button
                full
                data-testid="notice-send-one"
                needsInternet
                onClick={async () => {
                  const r = await call<NoticeSent>('desk_notice_send', { p_key: key, p_kind: kind, p_lang: lang, p_people: [id], p_once: 'one', p_text: text });
                  setSent(r.sent === 1);
                }}
              >
                {t('Send in the app')}
              </Button>
            )}
            <Button full variant={full ? 'primary' : 'ghost'} data-testid="notice-whatsapp-one" onClick={() => setWhatsApp(true)}>
              {t('Send on WhatsApp instead')}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
