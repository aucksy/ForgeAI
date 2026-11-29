/**
 * R-653 (A-02, supabase 0121): "Which gym?". Shown when the mobile number (and PIN) is on the logins of two or more
 * gym businesses: one button per business, and only the picked one opens (sign-in) or gets the new PIN (Forgot PIN).
 * Shown only after the PIN or the WhatsApp check, so a stranger who types the number never sees the list.
 */
import { t } from '../lang/lang';
import { Button, color, font, space } from '../ui/kit';
import { gymChoiceLabel, type GymChoice } from './gymPick';

export const GYM_PICK_WORDS = {
  title: 'Which gym?',
  line: 'Your mobile number is added to more than one gym. Pick the gym you want to open now.',
  linePin:
    'Your mobile number is added to more than one gym, and each gym has its own PIN. Pick the gym that gets this new PIN. To change your PIN for the other gym, tap “Forgot your PIN?” again.',
  back: 'Back to sign in',
  /** Forgot PIN: Back goes to the Forgot PIN form, not to sign-in (code review 29 Nov). */
  backPin: 'Back',
  /** Feel review 29 Nov: after Forgot PIN, say the PIN is already saved, so the list is not read as a second step. */
  saved: 'Your new PIN is saved.',
} as const;

export function GymPicker({
  gyms,
  busy,
  forPin,
  saved,
  onPick,
  onBack,
}: {
  gyms: readonly GymChoice[];
  busy: boolean;
  forPin?: boolean;
  /** The new PIN is already saved (Forgot PIN, then this list for signing in). */
  saved?: boolean;
  onPick: (gymId: string) => void;
  onBack: () => void;
}) {
  return (
    <div role="group" aria-label={t(GYM_PICK_WORDS.title)}>
      {saved && (
        <p role="status" style={{ margin: `0 0 ${space.sm}px`, fontFamily: font.body, fontSize: 15, fontWeight: 700, color: color.goodText }}>
          {t(GYM_PICK_WORDS.saved)}
        </p>
      )}
      <h2 style={{ margin: `0 0 ${space.xs}px`, fontFamily: font.display, fontSize: 20, color: color.ink }}>
        {t(GYM_PICK_WORDS.title)}
      </h2>
      <p style={{ margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 15, color: color.inkSecondary }}>
        {t(forPin ? GYM_PICK_WORDS.linePin : GYM_PICK_WORDS.line)}
      </p>
      <div style={{ display: 'grid', gap: space.sm }}>
        {gyms.map((g) => (
          <Button key={g.gymId} full wrap disabled={busy} onClick={() => onPick(g.gymId)}>
            {gymChoiceLabel(gyms, g)}
          </Button>
        ))}
        <Button variant="ghost" full disabled={busy} onClick={onBack}>
          {t(forPin ? GYM_PICK_WORDS.backPin : GYM_PICK_WORDS.back)}
        </Button>
      </div>
    </div>
  );
}
