/**
 * R-1267: after the desk books or cancels a personal-training session, the ready message to the member (logic/ptMessage.ts).
 * It goes from the desk's own WhatsApp, as the other ready messages do (WhatsAppSheet.tsx). "Done" sends nothing.
 */
import { useState } from 'react';

import { validateE164 } from '../logic/members';
import { ptMessage, type PtSession, type PtTold } from '../logic/ptMessage';
import { greetingName, messageGym } from '../logic/whatsapp';
import { whatsAppHref } from '../shop/invite';
import { useCrm } from '../store';
import { Button, Sheet, TextField, color, font, space } from './kit';
import { LanguagePicker, useMessageLang } from './MessageLanguage';
import { MessagedMark } from './MessagedMark';
import { SendLink } from './WhatsAppSheet';

const line = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;

export interface PtTell {
  kind: PtTold;
  memberId: string;
  session: PtSession;
  /** What happened, in the panel's words. */
  words: string;
  /** Opened from a booking that was made before: nothing happened just now. */
  again?: boolean;
}

/** The member's mobile when a message can go to it, else null (then the caller shows its short note instead). */
export function ptTellPhone(members: readonly { id: string; phone: string }[], memberId: string): string | null {
  const phone = members.find((m) => m.id === memberId)?.phone ?? '';
  return validateE164(phone) === null ? null : phone;
}

export function PtTellSheet({ tell, onClose }: { tell: PtTell; onClose: () => void }) {
  const { snapshot } = useCrm();
  const [lang, setLang] = useMessageLang();
  const gym = messageGym(snapshot);
  const [text, setText] = useState(() => ptMessage(tell.kind, tell.session, gym, lang));
  const phone = ptTellPhone(snapshot.members, tell.memberId);
  const first = greetingName(tell.session.memberName) || 'the member';
  return (
    <Sheet
      title={tell.again ? `Message ${tell.session.memberName}` : tell.kind === 'booked' ? 'Session booked' : 'Session cancelled'}
      onClose={onClose}
      footer={
        <Button variant="ghost" data-testid="pt-tell-close" onClick={onClose}>
          {tell.again ? 'Close' : 'Done'}
        </Button>
      }
    >
      <div data-testid="pt-tell">
        <p style={{ ...line, color: color.ink, fontWeight: 700 }}>{tell.words}</p>
        <p style={{ ...line, marginTop: space.xs }}>{`Nothing is sent to ${first} by itself. You can send this message from your own WhatsApp.`}</p>
        <div style={{ marginTop: space.md }}>
          <LanguagePicker
            value={lang}
            onChange={(l) => {
              setLang(l);
              setText(ptMessage(tell.kind, tell.session, gym, l));
            }}
          />
        </div>
        <MessagedMark memberId={tell.memberId} style={{ marginTop: space.md }} />
        <TextField label="Message (you can change it)" value={text} onChange={setText} multiline autoGrow />
        <div style={{ marginTop: space.lg }}>{phone ? <SendLink href={whatsAppHref(text, phone)} /> : null}</div>
      </div>
    </Sheet>
  );
}
