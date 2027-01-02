/**
 * WhatsApp with the words already typed (Gym Panel step 4). Two shapes:
 *  - WhatsAppSheet: one member — pick the message (fees, plan ending, ended, haven't seen you,
 *    birthday, years with us, welcome), edit it, "Send on WhatsApp" opens the owner's WhatsApp on
 *    that member with it typed.
 *  - WhatsAppQueue: a whole list (a home tile's list, the fees-due list) one person at a time —
 *    "Send" then "Next", the way owners already work through a register. Sent ones are ticked.
 * The message goes from the owner's own WhatsApp, so there is no cost and no SMS credit.
 * Messages & offers step 1 (22 Oct 2026): English · हिन्दी · Both, remembered (ui/MessageLanguage).
 */

import { useCallback, useMemo, useState } from 'react';

import { t } from '../lang/lang';
import { atRiskList } from '../logic/attendance';
import { isBirthdayToday } from '../logic/homeTiles';
import { asksForMoney, buildMessage, kindLabel, messageGym, messageKindsFor, yearsWithGym, type MessageKind } from '../logic/whatsapp';
import { validateE164 } from '../logic/members';
import { whatsAppHref } from '../shop/invite';
import { useAppSends } from '../shop/birthdayAuto';
import { useMessageMarks } from '../shop/messageMarks';
import { useCrm } from '../store';
import type { MemberView } from '../types';
import { AppSendsLine } from './AppSendsLine';
import { ChipToggle, ErrorBanner, Sheet, TextField, color, font, radius, space } from './kit';
import { LanguagePicker, useMessageLang } from './MessageLanguage';
import { MemberAvatar } from './MemberPhoto';
import { Preview, WayButton, WayMark, firstName } from './NoticeParts';
import { MessagedMark } from './MessagedMark';
import { HeldMoneyMark } from './offline';
import { useOffline } from './offlineContext';
import { navigate } from './router';

const body = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;

/** The green button that opens the desk's own WhatsApp with the words typed (also PtTellSheet.tsx). */
export function SendLink({ href, onSent, disabled }: { href: string; onSent?: () => void; disabled?: boolean }) {
  if (disabled) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={onSent}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 48,
        borderRadius: radius.pill,
        background: '#25D366',
        color: '#06280F',
        fontFamily: font.body,
        fontWeight: 800,
        fontSize: 15,
        textDecoration: 'none',
      }}
    >
      Send on WhatsApp
    </a>
  );
}

export function WhatsAppSheet({
  view,
  onClose,
  startWith,
  note,
}: {
  view: MemberView;
  onClose: () => void;
  /** R-168: the message to open on, when it fits this member (a list of renewals opens on "Plan ending"). */
  startWith?: MessageKind;
  /** F687: why it does not go in the app. */
  note?: string;
}) {
  const { snapshot, today } = useCrm();
  const { noteOpened } = useMessageMarks();
  const appSends = useAppSends();
  const [lang, setLang] = useMessageLang();
  const kinds = useMemo(() => {
    // "Haven't seen you" only for a member on the Away list (logic/attendance.ts), the same rule as
    // Visits → Stopped coming; "Years with us" only on the day they joined, a year or more ago.
    const away = atRiskList(snapshot.members, snapshot.memberships, snapshot.visits, today).some((r) => r.member.id === view.member.id);
    return messageKindsFor(view, isBirthdayToday(view.member.dateOfBirth, today), {
      away,
      yearsWithGym: yearsWithGym(view.member.joinedOn, today),
      today,
    });
  }, [view, today, snapshot.members, snapshot.memberships, snapshot.visits]);
  const first = startWith && kinds.includes(startWith) ? startWith : kinds[0];
  const [kind, setKind] = useState<MessageKind>(first);
  const [text, setText] = useState(() => buildMessage(first, view, messageGym(snapshot), today, lang));
  const pick = (k: MessageKind) => {
    setKind(k);
    setText(buildMessage(k, view, messageGym(snapshot), today, lang));
  };
  const phoneOk = validateE164(view.member.phone) !== null;
  return (
    <Sheet title={`WhatsApp ${view.member.fullName}`} onClose={onClose}>
      {note && <p data-testid="notice-reason" style={{ ...body, color: color.ink, marginBottom: space.md }}>{note}</p>}
      <ChipToggle
        label="Which message"
        value={kind}
        onChange={(v) => pick(v as MessageKind)}
        options={kinds.map((k) => ({ value: k, label: kindLabel(k) }))}
      />
      <div style={{ marginTop: space.md }}>
        <LanguagePicker
          value={lang}
          onChange={(l) => {
            setLang(l);
            setText(buildMessage(kind, view, messageGym(snapshot), today, l));
          }}
        />
      </div>
      <MessagedMark memberId={view.member.id} style={{ marginTop: space.md }} />
      <AppSendsLine show={appSends(kind, view)} />
      <TextField label="Message (you can change it)" value={text} onChange={setText} multiline autoGrow />
      {!phoneOk && (
        <div style={{ marginTop: space.md }}>
          <ErrorBanner>
            This mobile number is not complete, so WhatsApp can’t open it. Tap Edit on their page to fix it.
          </ErrorBanner>
        </div>
      )}
      <div style={{ marginTop: space.lg }}>
        <SendLink href={whatsAppHref(text, view.member.phone)} onSent={() => noteOpened(view.member.id, kind)} disabled={!phoneOk} />
      </div>
    </Sheet>
  );
}

export function WhatsAppQueue({ views, kind, onClose }: { views: MemberView[]; kind: MessageKind; onClose: () => void }) {
  const { snapshot, today } = useCrm();
  const { heldMoney } = useOffline();
  const { noteOpened } = useMessageMarks();
  const appSends = useAppSends();
  const [lang, setLang] = useMessageLang();
  // The list as it was when the queue opened. Working through it changes it (a member who pays
  // drops off "fees due"), and a live list would skip people or point past its end.
  const [list] = useState(() => views);
  const people = useMemo(() => list.filter((v) => validateE164(v.member.phone) !== null), [list]);
  const skipped = list.length - people.length;
  const [at, setI] = useState(0);
  const i = Math.min(at, Math.max(0, people.length - 1));
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const v = people[i];
  const [edited, setEdited] = useState<Record<string, string>>({});
  const text = v ? edited[v.member.id] ?? buildMessage(kind, v, messageGym(snapshot), today, lang) : '';
  const markSent = useCallback(() => {
    if (!v) return;
    setSent((s) => new Set(s).add(v.member.id));
    noteOpened(v.member.id, kind);
  }, [v, kind, noteOpened]);

  const isSent = sent.has(v?.member.id ?? '');
  const atEnd = i >= people.length - 1;
  const held = v !== undefined && asksForMoney(kind) && heldMoney.some((h) => h.memberId === v.member.id);
  const next = () => (atEnd ? onClose() : setI(i + 1));
  const second = { appearance: 'none', minHeight: 46, border: `1px solid ${color.borderStrong}`, borderRadius: radius.pill, background: 'transparent', color: color.ink, fontFamily: font.body, fontSize: 14, fontWeight: 700 } as const;
  return (
    <Sheet
      title={t('{kind} · one by one', { kind: t(kindLabel(kind)) })}
      onClose={onClose}
      footer={
        <div style={{ display: 'grid', gap: space.sm, width: '100%' }}>
          {people.length === 0 ? (
            <WayButton way="app" data-testid="notice-done" onClick={onClose}>{t('Done')}</WayButton>
          ) : held ? (
            // R-1183: their dues are not sure, so no fee message goes out from here: their page says why.
            <WayButton
              way="app"
              data-testid="held-open-page"
              onClick={() => {
                onClose();
                navigate(`/members/${v.member.id}`);
              }}
            >
              {t('Open their page')}
            </WayButton>
          ) : isSent ? (
            <WayButton way="app" data-testid="queue-next" onClick={next}>{atEnd ? t('Done') : t('Next: {name}', { name: firstName(people[i + 1].member.fullName) })}</WayButton>
          ) : (
            <WayButton way="whatsapp" data-testid="queue-send" href={whatsAppHref(text, v.member.phone)} onClick={markSent}>{t('Send on WhatsApp')}</WayButton>
          )}
          {people.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: space.sm }}>
              <button type="button" className="tap-line" data-testid="queue-back" disabled={i === 0} onClick={() => setI(Math.max(0, i - 1))} style={{ ...second, opacity: i === 0 ? 0.45 : 1 }}>{t('Back')}</button>
              {isSent && !held ? (
                <a className="tap-line" data-testid="queue-again" href={whatsAppHref(text, v.member.phone)} target="_blank" rel="noreferrer" onClick={markSent} style={{ ...second, display: 'grid', placeItems: 'center', textDecoration: 'none' }}>{t('Send again')}</a>
              ) : (
                <button type="button" className="tap-line" data-testid="queue-skip" onClick={next} style={second}>{atEnd ? t('Done') : t('Skip')}</button>
              )}
            </div>
          )}
        </div>
      }
    >
      {people.length === 0 ? (
        <p style={body}>{t('Nobody on this list has a full mobile number.')}</p>
      ) : (
        <div style={{ display: 'grid', gap: space.md }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: space.md }}>
            <MemberAvatar memberId={v.member.id} name={v.member.fullName} size={44} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ ...body, fontSize: 17, fontWeight: 700, lineHeight: 1.3, color: color.ink, overflowWrap: 'anywhere' }}>{v.member.fullName}</p>
              <p style={{ ...body, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: `0 ${space.md}px`, fontVariantNumeric: 'tabular-nums' }}>
                <span>
                  {t('{i} of {n}', { i: i + 1, n: people.length })}
                  {isSent ? ' · sent' : ''}
                </span>
                <span>{t('{n} sent so far', { n: sent.size })}</span>
              </p>
            </div>
            {isSent && <WayMark way="whatsapp" done />}
          </div>
          <div role="progressbar" aria-label={t('{n} sent so far', { n: sent.size })} aria-valuemin={0} aria-valuemax={people.length} aria-valuenow={sent.size} style={{ height: 6, borderRadius: radius.pill, background: color.surfaceSunken, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(100 * sent.size) / people.length}%`, borderRadius: radius.pill, background: color.goodText }} />
          </div>
          {skipped > 0 && <p style={body}>{t('{n} without a full mobile number left out', { n: skipped })}</p>}
          <MessagedMark memberId={v.member.id} />
          <AppSendsLine show={appSends(kind, v)} />
          {asksForMoney(kind) && <HeldMoneyMark memberId={v.member.id} />}
          <Preview
            way="whatsapp"
            gym={snapshot.gym.name}
            who={firstName(v.member.fullName)}
            title=""
            body={text}
            lang={lang}
            onLang={(l) => {
              setLang(l);
              // Words changed by hand were in the other language: start from the ready words.
              setEdited({});
            }}
            onText={(w) => setEdited((e) => ({ ...e, [v.member.id]: w }))}
          />
        </div>
      )}
    </Sheet>
  );
}
