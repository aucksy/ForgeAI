/**
 * "Continue with Google" — the first section of the welcome (R-131, owner 25 Oct 2026: "When a user logs
 * in with Google, the system automatically checks for any backup and asks to restore").
 *
 * For everyone: signs in to the member's own Google Drive (drive.file: only what this app made; no server
 * space, so R-106 holds), looks for the newest MettleUp backup without making a folder, and asks: "We
 * found your backup from 20 Oct 2026 with 412 workouts. Bring it back?" → "Restore my backup" downloads it
 * and restores it exactly like Settings → Back up and restore → "Restore from Drive" (backupStore), then
 * the screens refresh and the app opens on it. Nothing found: they start fresh, or try another Google
 * account. Drive stays linked, so Settings shows it.
 *
 * A gym member (a gym code waits, or this phone is in a gym: cloud/accountGate.ts, tracker #43/#50) signs
 * in to MettleUp's server copy instead, as before 0.57.1: their workouts come back from there.
 * Hidden when the build cannot sign in to Google at all.
 *
 * R-277 (owner-approved design, 2 Nov 2026): the welcome's ONE orange button, with Google's G. With nothing
 * to bring back (or a backup without a profile, or a gym member signed in), "Next" goes on to the 3 setup
 * questions (`onContinue`), as "Start fresh" did before.
 *
 * D7 (owner, 10 Nov 2026, "all as recommended"): above the button, the same "I'm 18 or older, and I agree to
 * MettleUp's terms and privacy notice" box as a gym join (shop/JoinAgreement). Google's sign-in starts only
 * with it ticked; a tap without it says "Please tick the box to confirm...". Once ticked on this phone it is remembered
 * (shop/useTermsAgreement.ts), so the box is not shown again.
 *
 * 0.57.1 review: one sign-in and one restore at a time (a ref, not the drawn phase: two taps in one frame
 * both saw "found"); the welcome around it is held while a restore runs (`onBusy`, cleared on unmount).
 */
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { askAboutRestoredReminders } from '@/backup/remindersAfterRestore';
import { accountOffered } from '@/cloud/accountGate';
import { ACCOUNT_WORDS, welcomeRefusal } from '@/cloud/accountWords';
import { RestoredUntidyError, welcomeDriveError } from '@/cloud/backupWords';
import { isDriveConfigured, peekNewestDriveBackup, signOutDrive, type DriveBackupFile } from '@/cloud/drive';
import { refreshAfterRestore } from '@/components/settings/BackupFilePanels';
import { ConfirmSheet, GhostButton, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { success, thud } from '@/lib/haptics';
import { useGymShop } from '@/shop/gymStore';
import { JoinAgreement } from '@/shop/JoinAgreement';
import { useTermsAgreement, type TermsAgreement } from '@/shop/useTermsAgreement';
import { useAccount } from '@/store/accountStore';
import { useBackup } from '@/store/backupStore';
import { color, space, type } from '@/theme/tokens';

import { useOnboarding } from '../store/onboardingStore';
import { foundBackupLine, replaceBody, RESTORED_NO_PROFILE, START_WORDS, welcomeGoogleShown, welcomeRestoreOutcome } from '../welcomeStart';
import { EraseForAnother } from './EraseForAnother';
import { GoogleG, OrangePill, OutlinePill } from './WelcomeParts';

type Phase =
  | { kind: 'idle' }
  | { kind: 'looking' }
  | { kind: 'found'; file: DriveBackupFile }
  | { kind: 'declined'; file: DriveBackupFile }
  | { kind: 'nothing' }
  | { kind: 'restoring'; file: DriveBackupFile }
  /** A gym member signed in to the server copy: on to the setup questions. */
  | { kind: 'signedIn' };

/** The section's last settled state, kept while the welcome shows another of its screens (R-281). */
const googleKept: { phase: Phase; line: string | null } = { phase: { kind: 'idle' }, line: null };

/** Is the Google section shown at all? R-715: the rule lives in welcomeStart.ts (pure; never on iPhone). */
export { welcomeGoogleShown };

export function WelcomeGoogle({
  onName,
  gymCodeWaiting,
  keptWorkouts,
  onBusy,
  onBeforeRestore,
  onContinue,
  small,
  agreement: sharedAgreement,
  backupOnly = false,
}: {
  /**
   * F203: "Continue with your phone number" is the welcome's one orange button, so Google's sits under it as an
   * outlined pill (Google stays for backups). Only the first button changes; what it does is the same.
   */
  small?: boolean;
  onName: (name: string) => void;
  gymCodeWaiting: boolean;
  /** Workouts already on this phone (kept after "Remove demo data"): a restore replaces them, so it asks first. */
  keptWorkouts: number;
  /** True while a restore runs: the welcome holds every other button and Back. */
  onBusy?: (busy: boolean) => void;
  /** Just before a restore: the welcome forgets a Hevy / Strong pick (it would open the import afterwards). */
  onBeforeRestore?: () => void;
  /** "Next": on to the 3 setup questions (nothing to bring back, or signed in to the gym's copy). */
  onContinue: () => void;
  /**
   * R-1081 (1b lab run 50477761863): on the phone view the phone form above draws the one 18+ box; this part reads
   * that same tick and draws no box of its own (two boxes on one screen, each read by only one button, told a member
   * who ticked the lower box to tick the box). Omitted = this part's own box.
   */
  agreement?: TermsAgreement;
  /** R-1296: the member joined her gym here a moment ago (WelcomePhone's backupOnly): no erase link, it would take that too. */
  backupOnly?: boolean;
}) {
  const configured = useAccount((s) => s.configured);
  const inGym = useGymShop((s) => s.link != null);
  const ready = useAccount((s) => s.ready);
  const accountBusy = useAccount((s) => s.busy);
  const backupBusy = useBackup((s) => s.busy);
  // R-281 review: "Join my gym" / "Bring workouts" unmount this section; a found backup (or the sign-in note)
  // is remembered so Back shows it again. A search or restore in progress is never remembered.
  const [phase, setPhaseNow] = useState<Phase>(() => googleKept.phase);
  const [line, setLineNow] = useState<string | null>(() => googleKept.line);
  const setPhase = (p: Phase): void => {
    googleKept.phase = p.kind === 'looking' || p.kind === 'restoring' ? googleKept.phase : p;
    setPhaseNow(p);
  };
  const setLine = (l: string | null): void => {
    googleKept.line = l;
    setLineNow(l);
  };
  const [error, setError] = useState<string | null>(null);
  /** R-1296: refused, because this phone holds another person's workouts (or only data): the erase link shows. */
  const [refused, setRefused] = useState<{ noWorkouts: boolean } | null>(null);
  const [askReplace, setAskReplace] = useState(false);
  // D7: 18 or older + the terms, ticked before Google's sign-in (remembered once given).
  const ownAgreement = useTermsAgreement();
  const agreement = sharedAgreement ?? ownAgreement;
  const ownBox = sharedAgreement == null;
  // One sign-in or restore at a time, however fast the taps.
  const inFlight = useRef(false);

  useEffect(() => {
    if (!ready) void useAccount.getState().init().catch((e: unknown) => console.warn('[welcome] account check failed', e));
  }, [ready]);

  const restoring = phase.kind === 'restoring';
  useEffect(() => {
    onBusy?.(restoring);
  }, [restoring, onBusy]);
  // Leaving mid-restore never leaves the welcome held.
  useEffect(() => () => onBusy?.(false), [onBusy]);

  const working = phase.kind === 'looking' || restoring || accountBusy || backupBusy;
  const serverCopy = accountOffered({ configured, inGym, gymCodeWaiting });
  if (!welcomeGoogleShown({ driveReady: isDriveConfigured(), configured, inGym, gymCodeWaiting })) return null;

  // Gym members: the server copy, exactly as before.
  const goServer = async (): Promise<void> => {
    const r = await useAccount.getState().signIn({ fromWelcome: true });
    if (r.kind === 'cancelled') return;
    if (r.kind === 'error') {
      thud();
      const canErase = r.refused === true && !backupOnly;
      setRefused(canErase ? { noWorkouts: r.noWorkouts === true } : null);
      setError(canErase ? welcomeRefusal(r.noWorkouts === true) : r.words);
      return;
    }
    // D34: this older path has no welcome-back screen: the app opens as before.
    if (r.welcomeBack) await (await import('../welcomeBackMark')).finishWelcomeBack();
    success();
    if (r.name) onName(r.name);
    setLine(r.note);
    setPhase({ kind: 'signedIn' });
  };

  // Everyone else: their own Google Drive.
  const goDrive = async (): Promise<void> => {
    try {
      const email = await useBackup.getState().linkGoogle();
      if (!email) return; // they closed Google's sign-in
      setPhase({ kind: 'looking' });
      const newest = await peekNewestDriveBackup();
      if (newest) {
        success();
        setPhase({ kind: 'found', file: newest });
      } else {
        setPhase({ kind: 'nothing' });
      }
    } catch (e) {
      thud();
      setPhase({ kind: 'idle' });
      setError(welcomeDriveError(e, ACCOUNT_WORDS.couldNotSignIn, 'welcome Google sign-in').words);
    }
  };

  const go = async (): Promise<void> => {
    if (working || inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setRefused(null);
    setLine(null);
    try {
      const notAgreed = await agreement.check();
      if (notAgreed) {
        thud();
        setError(notAgreed);
        return;
      }
      await (serverCopy ? goServer() : goDrive());
    } finally {
      inFlight.current = false;
    }
  };

  // The wrong Google account: sign out of it and pick again.
  const otherAccount = async (): Promise<void> => {
    if (inFlight.current) return;
    await useBackup
      .getState()
      .unlinkGoogle()
      .catch(() => signOutDrive());
    setPhase({ kind: 'idle' });
    await go();
  };

  const restore = async (file: DriveBackupFile): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setPhase({ kind: 'restoring', file });
    onBeforeRestore?.();
    const backup = useBackup.getState();
    try {
      const { found } = await backup.checkForBackup();
      if (!found) {
        setPhase({ kind: 'nothing' });
        return;
      }
      const applied = await backup.restoreFound();
      if (!applied) throw new Error('the backup was not applied');
      success();
      await refreshAfterRestore();
      await useOnboarding.getState().boot();
      void askAboutRestoredReminders(); // R-1300: only when the app opened on it (status "ready")
      // A backup without a profile leaves the welcome up: say so instead of spinning.
      if (welcomeRestoreOutcome(useOnboarding.getState().status) === 'needs-name') {
        setPhase({ kind: 'nothing' });
        setLine(RESTORED_NO_PROFILE);
      }
    } catch (e) {
      if (e instanceof RestoredUntidyError) {
        // The data WAS replaced: open the app on it (the next start finishes the tidy-up).
        await refreshAfterRestore();
        await useOnboarding.getState().boot();
        void askAboutRestoredReminders();
        // UAT 1 Nov 2026: a backup without a profile leaves the welcome up. Without this the button kept
        // spinning and the whole start view (and Back) stayed held for good.
        if (welcomeRestoreOutcome(useOnboarding.getState().status) === 'needs-name') {
          setPhase({ kind: 'nothing' });
          setLine(RESTORED_NO_PROFILE);
        }
        return;
      }
      thud();
      const said = welcomeDriveError(e, 'Could not restore your backup. Please try again.', 'welcome Drive restore');
      // R-1145: a new sign-in needs the button "Continue with Google", which only the first state has.
      setPhase(said.signInAgain ? { kind: 'idle' } : { kind: 'found', file });
      setError(said.words);
    } finally {
      inFlight.current = false;
    }
  };

  const onRestore = (file: DriveBackupFile): void => {
    if (inFlight.current) return;
    if (keptWorkouts > 0) setAskReplace(true);
    else void restore(file);
  };

  const offered = phase.kind === 'found' || phase.kind === 'declined' || phase.kind === 'restoring' ? phase.file : null;

  return (
    <View style={{ gap: space.md }}>
      {/* D7: the 18+ / terms box, before the button, until it has been ticked once on this phone. */}
      {ownBox && (phase.kind === 'idle' || phase.kind === 'looking') && agreement.ask ? (
        <JoinAgreement
          agreed={agreement.ticked}
          onChange={(v) => {
            agreement.tick(v);
            setError(null);
          }}
        />
      ) : null}
      {/* R-277: the welcome's one orange button. Double taps wait on `inFlight` / `working` inside go(). */}
      {(phase.kind === 'idle' || phase.kind === 'looking') && small ? (
        <OutlinePill
          label={phase.kind === 'looking' ? START_WORDS.looking : accountBusy || backupBusy ? 'Signing in…' : START_WORDS.googleButton}
          glyph={<GoogleG size={18} fill={color.ink} />}
          loading={phase.kind === 'looking'}
          onPress={() => void go()}
        />
      ) : phase.kind === 'idle' || phase.kind === 'looking' ? (
        <OrangePill
          label={phase.kind === 'looking' ? START_WORDS.looking : accountBusy || backupBusy ? 'Signing in…' : START_WORDS.googleButton}
          glyph={<GoogleG />}
          loading={phase.kind === 'looking'}
          onPress={() => void go()}
        />
      ) : null}

      {phase.kind === 'found' || phase.kind === 'restoring' ? (
        <>
          <Said>{restoring ? START_WORDS.restoring : foundBackupLine(phase.file.modifiedTime, phase.file.workouts)}</Said>
          <PrimaryButton
            label={restoring ? START_WORDS.restoring : START_WORDS.restoreButton}
            icon="check"
            loading={restoring}
            disabled={restoring}
            onPress={() => onRestore(phase.file)}
            testID="welcome-google-restore"
          />
          {phase.kind === 'found' ? <GhostButton label={START_WORDS.notNow} onPress={() => setPhase({ kind: 'declined', file: phase.file })} /> : null}
        </>
      ) : null}

      {/* "Not now": the backup stays on offer, quietly; Next goes on without it. */}
      {phase.kind === 'declined' ? (
        <>
          <OrangePill label={START_WORDS.next} onPress={onContinue} />
          <GhostButton label={START_WORDS.restoreButton} icon="check" onPress={() => onRestore(phase.file)} />
        </>
      ) : null}

      {line ? <Said>{line}</Said> : null}
      {phase.kind === 'nothing' ? (
        <>
          {line ? null : <Said>{START_WORDS.nothing}</Said>}
          <OrangePill label={START_WORDS.next} onPress={onContinue} />
          <GhostButton label={START_WORDS.otherAccount} icon="person" onPress={() => void otherAccount()} />
        </>
      ) : null}
      {phase.kind === 'signedIn' ? <OrangePill label={START_WORDS.next} onPress={onContinue} /> : null}
      <InlineError message={error} />
      {refused && error ? (
        <EraseForAnother
          noWorkouts={refused.noWorkouts}
          onErased={() => {
            setRefused(null);
            setError(null);
          }}
          onFailed={setError}
        />
      ) : null}

      <ConfirmSheet
        visible={askReplace}
        title={START_WORDS.replaceTitle}
        body={replaceBody(keptWorkouts)}
        confirmLabel={START_WORDS.replaceConfirm}
        destructive
        onConfirm={() => {
          setAskReplace(false);
          if (offered) void restore(offered);
        }}
        onCancel={() => setAskReplace(false)}
      />
    </View>
  );
}

function Said({ children }: { children: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.ink, lineHeight: 20 }}>
      {children}
    </Text>
  );
}
