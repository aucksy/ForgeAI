/**
 * R-1200 (D7): "Edit member", under the number box: this person uses the MettleUp app with the old number, and the plan
 * stops there after the save. The form draws this only while a new whole number stands in the box, so the app list is
 * read only then. No list yet, offline, or no verified number in the app: no line (the panel does not know).
 */
import { t } from '../lang/lang';
import { appNumberStops, NUMBER_STOPS } from '../logic/numberChange';
import { firstName } from '../shop/invite';
import type { Member } from '../types';
import { appPhoneE164, useAppSplit } from './AppMemberNote';
import { color, font, space } from './kit';

/** `member` is the SAVED person; `after` is the new number in the box, as E.164. */
export function NumberStopsLine({ member, after }: { member: Member; after: string }) {
  const phone = useAppSplit().byRosterId.get(member.id)?.phone;
  if (!appNumberStops({ appPhone: phone ? appPhoneE164(phone) : null, before: member.phone, after })) return null;
  return (
    <div
      role="status"
      data-testid="number-app-stops"
      style={{
        border: `1px solid ${color.borderStrong}`,
        borderRadius: 14,
        background: color.surface,
        padding: `${space.md}px ${space.lg}px`,
        margin: `${space.md}px 0 ${space.lg}px`,
        fontFamily: font.body,
        fontSize: 14,
        color: color.ink,
      }}
    >
      {t(NUMBER_STOPS, { name: firstName(member.fullName) })}
    </div>
  );
}
