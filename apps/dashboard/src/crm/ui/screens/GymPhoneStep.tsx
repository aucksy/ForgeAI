/**
 * R-950 (owner's yes, 9 Dec 2026 ~23:35 IST): the Set up your gym step "Add your gym's phone number" (/setup/phone,
 * logic/getStarted.ts). The board's words: the title, "People who are not on your member list use it to reach you.",
 * the phone box, the switch "This number is on WhatsApp (recommended)" and "Save". It saves the same gym details as
 * Settings -> Gym details (the phone, and the switch once touched); the step ticks itself once a number the member
 * app can dial is saved. The owner's (permissions.ts: /setup).
 */
import { useEffect, useState } from 'react';

import { t } from '../../lang/lang';
import { PHONE_HINT, PHONE_TITLE } from '../../logic/getStarted';
import { useCrm } from '../../store';
import { gymPhonePatch, gymPhoneSaved, gymPhoneTried } from '../../logic/deskPhone';
import { GymPhoneFields, useGymPhoneDraft } from '../GymPhoneFields';
import { Button, Card, ErrorBanner, PageHeader, Toast, space } from '../kit';

/** Words: member-words + Gemini (9 Dec 2026). Save with an empty box. */
export const PHONE_EMPTY = 'Type your gym’s phone number before you tap “Save”.';

export function GymPhoneStepScreen() {
  const { snapshot, updateGym } = useCrm();
  const [draft, setDraft] = useGymPhoneDraft(snapshot.gym);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const id = window.setTimeout(() => setSaved(false), 2600);
    return () => window.clearTimeout(id);
  }, [saved]);

  const save = async () => {
    if (!draft.phone.trim()) {
      setError(t(PHONE_EMPTY));
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    setDraft((cur) => gymPhoneTried(cur, draft));
    try {
      await updateGym(gymPhonePatch(draft));
      setDraft((cur) => gymPhoneSaved(cur, draft));
      setSaved(true);
    } catch (e) {
      console.warn('[ForgeErr] gym phone step: saving', e);
      setError(e instanceof Error ? e.message : t('Could not save your gym details.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title={t(PHONE_TITLE)} subtitle={t(PHONE_HINT)} />
      {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      <Card style={{ marginBottom: space.lg }}>
        <GymPhoneFields
          draft={draft}
          onChange={(d) => {
            setDraft(d);
            setSaved(false);
          }}
          switchLabel={t('This number is on WhatsApp (recommended)')}
        />
        <div style={{ marginTop: space.lg }}>
          <Button onClick={save} disabled={saving} data-testid="gym-phone-save">
            {saving ? t('Saving…') : t('Save')}
          </Button>
        </div>
      </Card>
      {saved ? <Toast message={t('Saved.')} /> : null}
    </>
  );
}
