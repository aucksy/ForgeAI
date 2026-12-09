/**
 * R-950: the gym's phone box with its "This number is on WhatsApp" switch, in Settings -> Gym details and on the Set up
 * your gym step "Add your gym's phone number" (/setup/phone). One place, so both say the same.
 *  - The Phone box says when the member app cannot dial what is typed (logic/deskPhone.ts, the gym server's own rule
 *    in supabase 0147). It never stops Save: the number is also printed on receipts, as typed.
 *  - The switch is the owner's own setting (gym details phoneWhatsApp), apart from the web page's "Show my phone
 *    number" and its WhatsApp button. Never set, it shows what the server uses then: the web page's WhatsApp switch.
 *  - Switch on with a landline (a 0, then 1-5): one gentle line that WhatsApp needs a mobile.
 */
import { mobileOrAsTyped } from '@forgeai/theme';
import { useState } from 'react';

import { useWebPage } from '../gympage/pageState';
import { t } from '../lang/lang';
import { deskPhoneNote, phoneWhatsAppShown, type GymPhoneDraft } from '../logic/deskPhone';
import { SETTING_LINES } from '../logic/settingLines';
import { CheckField, TextField, color, font, space } from './kit';

/** The draft for a gym, with the switch as the server reads it today. */
export function useGymPhoneDraft(gym: { phone: string | null; phoneWhatsApp?: boolean | null }) {
  const pageWhatsApp = useWebPage()?.page?.whatsapp ?? null;
  const shown = phoneWhatsAppShown(gym.phoneWhatsApp, pageWhatsApp);
  const [draft, setDraft] = useState<GymPhoneDraft>(() => ({ phone: gym.phone ?? '', whatsApp: shown, touched: false }));
  // The page's switch can arrive after the first draw: follow it until the owner touches the switch here.
  const view: GymPhoneDraft = draft.touched ? draft : { ...draft, whatsApp: shown };
  return [view, setDraft] as const;
}

export function GymPhoneFields({
  draft,
  onChange,
  hint,
  switchLabel,
}: {
  draft: GymPhoneDraft;
  onChange: (d: GymPhoneDraft) => void;
  /** The line under the Phone box (Settings: SETTING_LINES.phone or phoneNoPage, already translated). */
  hint?: string;
  /** "This number is on WhatsApp", or with "(recommended)" on the setup step (already translated). */
  switchLabel: string;
}) {
  const note = deskPhoneNote(draft.phone, draft.whatsApp);
  return (
    <div>
      <TextField
        label={t('Phone')}
        value={draft.phone}
        onChange={(v) => onChange({ ...draft, phone: mobileOrAsTyped(v) })}
        inputMode="tel"
        error={note.field ? t(note.field) : null}
        hint={hint}
      />
      <CheckField checked={draft.whatsApp} onChange={(v) => onChange({ ...draft, whatsApp: v, touched: true })} hint={t(SETTING_LINES.phoneWhatsApp)}>
        {switchLabel}
      </CheckField>
      {note.switchNote ? (
        <p
          data-testid="desk-phone-landline"
          style={{ margin: `${space.xs}px 0 0 ${20 + space.sm}px`, fontFamily: font.body, fontSize: 13, color: color.warning }}
        >
          {t(note.switchNote)}
        </p>
      ) : null}
    </div>
  );
}
