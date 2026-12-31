/**
 * R-1424 (F664, owner, 30 Dec 2026): the "Set up your gym" step "Let members check in by location" (/setup/location,
 * logic/getStarted.ts). It holds the same card as Settings (ui/CheckinSpotCard.tsx). The step ticks when the spot is saved,
 * or when the owner skips it. "Skip this step" shows only when the gym's server can keep it (supabase 0235). The owner's
 * (permissions.ts: /setup).
 */
import { useEffect } from 'react';

import { t } from '../../lang/lang';
import { CHECKIN_SPOT_WORDS as W } from '../../logic/checkinSpot';
import { LOCATION_HINT, LOCATION_TITLE } from '../../logic/getStarted';
import { useCrm } from '../../store';
import { CheckinSpotCard } from '../CheckinSpotCard';
import { readSetupAgain, rememberOpened, tickGetStarted, useGetStarted } from '../GetStartedCard';
import { Button, PageHeader, color, font, space } from '../kit';
import { navigate } from '../router';
import { openedSetup } from '../spotStepStore';

const line = { margin: `0 0 ${space.md}px`, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary } as const;

export function LocationStepScreen() {
  const gymId = useCrm().snapshot.gym.gymId;
  const { steps, saved, owner, canSkipLocation } = useGetStarted();
  const step = steps.find((s) => s.key === 'location');
  const skipped = saved.ticked.includes('location');
  // Opened from anywhere (What's new, a typed address): the bar on top still belongs to this step.
  useEffect(() => {
    rememberOpened('location');
    readSetupAgain();
    return openedSetup(gymId);
  }, [gymId]);
  if (!owner) return null;

  return (
    <>
      <PageHeader title={t(LOCATION_TITLE)} subtitle={t(LOCATION_HINT)} />
      <CheckinSpotCard page note={step && !step.done ? t(W.notHere) : undefined} />
      {step?.done ? (
        <div role="status">
          {/* Only a skipped step has the "skipped" hint: a saved spot is stronger. */}
          {skipped && step.hint !== LOCATION_HINT ? (
            <p style={line}>{t(W.skipped)}</p>
          ) : (
            <p style={{ ...line, color: color.good, fontWeight: 700 }}>✓ {t('This step is done. You can come back here at any time.')}</p>
          )}
          <Button variant="ghost" onClick={() => navigate('/setup')} data-testid="location-step-list">
            {t('Back to “{step}”', { step: t('Set up your gym') })}
          </Button>
        </div>
      ) : step && canSkipLocation ? (
        // 19 = the button's own side padding and border (kit.tsx): its words start on the same left line as the page.
        <div style={{ marginLeft: -19 }}>
          <Button variant="quiet" onClick={() => tickGetStarted(gymId, 'location')} data-testid="location-step-skip">
            {t(W.skip)}
          </Button>
        </div>
      ) : null}
    </>
  );
}
