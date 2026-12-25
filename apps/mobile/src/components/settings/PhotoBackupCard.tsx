/**
 * Settings → "Backup and restore" → the "Photos" card (R-1150, design D8, W1 to W6b; before: audit PG-17).
 * Android: the switch "Keep copies of my photos". On: small copies of the newest photos that fit go into the folder that
 * Android's own backup carries, capped so the whole backup stays well under Android's 25 MB limit (over it, Android backs
 * up nothing at all), and the card says exactly what is covered. Off: the copies are deleted.
 * iPhone: no switch, for iCloud Backup carries the photos themselves; the card says when they come back.
 * Both: the button to the file that holds every photo.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { Card, GhostButton } from '@/components/ui';
import { navigateOnce } from '@/lib/guardedAction';
import { color, space, type } from '@/theme/tokens';
import { isPhotoBackupOn, syncPhotoBackup, togglePhotoBackup } from '@/tracker/services/photoBackup';
import { PHOTO_WORDS, photoBackupLine } from '@/tracker/services/photoBackupPlan';
import { QA_CARD_COUNTS, useQaPhotos } from '@/tracker/services/qaPhotos';

import { ToggleRow } from './SettingRow';

export function PhotoBackupCard() {
  const router = useRouter();
  const nav = useRef(false);
  return (
    <Card>
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
        {PHOTO_WORDS.cardTitle}
      </Text>
      {Platform.OS === 'ios' ? (
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19, marginTop: space.xs }}>{PHOTO_WORDS.iphoneCard}</Text>
      ) : (
        <CopiesSwitch />
      )}
      <View style={{ marginTop: space.lg }}>
        <GhostButton
          label={PHOTO_WORDS.saveFile}
          oneLine
          onPress={() => navigateOnce(nav, () => router.push('/settings/save-backup'))}
          testID="photo-card-save-file"
        />
      </View>
    </Card>
  );
}

/**
 * Review fix (Phase 5): the switch always ends on the STORED choice. Before, a copy run that
 * failed after "on" was saved flipped the switch back to "off" while the setting stayed on.
 * Copy runs go one at a time in the service; "off" waits for a running one, then deletes.
 */
function CopiesSwitch() {
  const sample = useQaPhotos((s) => s.card); // QA builds only (lab pictures)
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the newest read or toggle may write the card (an on-focus run can finish late).
  const req = useRef(0);

  const refresh = useCallback(async (): Promise<void> => {
    const id = ++req.current;
    const now = await isPhotoBackupOn();
    if (req.current !== id) return;
    setOn(now);
    if (!now) {
      setLine(null);
      return;
    }
    setLine('Checking your photos…');
    const state = await syncPhotoBackup();
    const stored = await isPhotoBackupOn();
    if (req.current !== id) return;
    setOn(stored);
    setLine(stored ? photoBackupLine(state) : null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => setLine(null));
    }, [refresh]),
  );

  const onChange = async (next: boolean): Promise<void> => {
    if (busy) return;
    if (sample) {
      useQaPhotos.setState({ card: next ? 'on' : 'off' });
      return;
    }
    const id = ++req.current;
    setBusy(true);
    setError(null);
    setOn(next);
    setLine(next ? 'Copying your newest photos…' : null);
    try {
      const r = await togglePhotoBackup(next);
      if (req.current !== id) return;
      setOn(r.on);
      setLine(r.on && r.state ? photoBackupLine(r.state) : null);
      if (r.failed) {
        setError(r.on === next && next ? 'Couldn’t copy your photos just now. It tries again next time you open the app.' : 'Couldn’t change this. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const shownOn = sample ? sample !== 'off' : on;
  const shownLine = sample ? (sample === 'off' ? null : photoBackupLine(QA_CARD_COUNTS[sample])) : line;

  return (
    <>
      <ToggleRow title={PHOTO_WORDS.switchTitle} caption={PHOTO_WORDS.switchCaption} value={shownOn} onChange={(v) => void onChange(v)} />
      <View style={{ gap: space.sm }}>
        {shownLine ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>{shownLine}</Text> : null}
        <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, lineHeight: 16 }}>
          {shownOn ? PHOTO_WORDS.switchOn : PHOTO_WORDS.switchOff}
        </Text>
        {error ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.criticalText }}>{error}</Text> : null}
      </View>
    </>
  );
}
