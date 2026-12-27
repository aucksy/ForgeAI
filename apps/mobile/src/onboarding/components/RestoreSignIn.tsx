/**
 * R-1054 part B (owner, 14 Dec 2026: "A"; design note docs/designs/R-1054.md B4.5): a phone restored from Android's
 * backup (the workouts and the stored account came back, the sign-in did not) signs in first. Today's SignFirst in the
 * welcome's page frame, with the "Welcome back" words and the gym's tile. Drawn by the root layout INSTEAD of the app
 * while the restore gate says 'signFirst' (one screen at a time: nothing else opens until it is left).
 *
 * Ways out:
 * - Google: every finished sign-in (the 'app' step, or "Continue without waiting") writes the install mark and opens.
 *   A phone-number account never tries Google (it can only be refused): the Google tap shows the phone line.
 * - "Continue with phone number": this same screen swaps to the existing Settings phone sign-in (no navigation, so
 *   nothing stacks). Once that sign-in finishes and is live: mark, open.
 * - "Other ways to start" turns into the existing "Use without an account": mark, open (Home with the R-942 card).
 * - Offline "Start a workout": open for this run only (no mark: back online, the next start asks again).
 */
import NetInfo from '@react-native-community/netinfo';
import * as Linking from 'expo-linking';
import { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { ACCOUNT_WORDS } from '@/cloud/accountWords';
import { PhoneBackup } from '@/components/settings/PhoneBackup';
import { Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { useScreenBottomInset } from '@/components/ui/Screen';
import { warn } from '@/lib/haptics';
import { useGymShop } from '@/shop/gymStore';
import { JoinAgreement } from '@/shop/JoinAgreement';
import { inviteCodeFromUrl } from '@/shop/pendingInvite';
import { useTermsAgreement } from '@/shop/useTermsAgreement';
import { useAccount } from '@/store/accountStore';
import { space } from '@/theme/tokens';

import { SIGN_IN } from '../phoneSignIn';
import { RESTORE_FACE, restoreGoogleNote } from '../restoreGate';
import { askGoneAgain, openRestoreGate, useRestoreGate } from '../restoreGateRun';
import { isOffline } from '../signFirst';
import { START_WORDS } from '../welcomeStart';
import { SignFirst } from './SignFirst';
import { BackRow, OutlinePill, SubHeading } from './WelcomeParts';

/** The phone step lives in the gate's store (see restoreGateRun.ts: it survives a redraw of the app root). */
function setPhoneWay(v: boolean): void {
  useRestoreGate.setState({ phoneWay: v });
}

export function RestoreSignIn() {
  const bottomInset = useScreenBottomInset();
  const account = useRestoreGate((s) => s.account);
  // The gym's face: the gym code in the launch link (read only, never kept), else the stored gym's (reactive: a gym
  // store that loads late still shows it).
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const storedCode = useGymShop((s) => s.link?.joinCode ?? null) || null;
  useEffect(() => {
    let live = true;
    void Linking.getInitialURL()
      .then((url) => {
        if (live) setLinkCode(inviteCodeFromUrl(url));
      })
      .catch((e: unknown) => console.warn('[restore] could not read the launch link', e));
    return () => {
      live = false;
    };
  }, []);
  // The welcome's network listener (isOffline: "unknown" counts as online).
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const stop = NetInfo.addEventListener((st) => setOffline(isOffline(st)));
    return () => stop();
  }, []);
  const phoneWay = useRestoreGate((s) => s.phoneWay);
  // R-1291: nobody answered if the account still exists: asked one time more, when the internet comes back or the app
  // comes back to the front.
  const wasOffline = useRef(false);
  useEffect(() => {
    if (wasOffline.current && !offline) void askGoneAgain();
    wasOffline.current = offline;
  }, [offline]);
  useEffect(() => {
    const stop = AppState.addEventListener('change', (st) => {
      if (st === 'active') void askGoneAgain();
    });
    return () => stop.remove();
  }, []);
  const [othersOpen, setOthersOpen] = useState(false);
  const agreement = useTermsAgreement('phone');
  const [notAgreed, setNotAgreed] = useState<string | null>(null);

  // The phone sign-in finished (the account store stops being busy): open only when this phone really holds a
  // sign-in now (a refused or failed one keeps the member here, with the phone screen's own line).
  // Also asked when the phone step opens (a redraw of the app root shows it again) and each time the app comes back
  // to the front (back from WhatsApp): a sign-in that finished while the screen was away still opens the app.
  useEffect(() => {
    if (!phoneWay) return;
    const openIfLive = () => {
      void import('@/cloud/account')
        .then((m) => m.signInState())
        .then((state) => {
          if (state === 'live') openRestoreGate(true);
        })
        .catch((e: unknown) => console.warn('[restore] could not read the sign-in after the phone way', e));
    };
    openIfLive();
    const stopAccount = useAccount.subscribe((s, prev) => {
      if (!prev.busy || s.busy || s.account == null) return;
      openIfLive();
    });
    const stopApp = AppState.addEventListener('change', (st) => {
      if (st === 'active') openIfLive();
    });
    // Android Back on the phone step goes back to "Welcome back" (no navigator behind this screen: without this,
    // Back closed the app).
    const stopBack = BackHandler.addEventListener('hardwareBackPress', () => {
      setPhoneWay(false);
      return true;
    });
    return () => {
      stopAccount();
      stopApp.remove();
      stopBack.remove();
    };
  }, [phoneWay]);

  const agreedForPhone = async (): Promise<boolean> => {
    const words = await agreement.check();
    setNotAgreed(words);
    if (words) warn();
    return !words;
  };

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: space.xxl + bottomInset }}
          testID="restore-sign-in"
        >
          {phoneWay ? (
            <View style={{ gap: space.xl }}>
              <BackRow testID="restore-phone-back" onPress={() => setPhoneWay(false)} />
              <SubHeading title={SIGN_IN.title} body={ACCOUNT_WORDS.signInAgainBody} />
              {agreement.ask ? (
                <JoinAgreement
                  agreed={agreement.ticked}
                  onChange={(v) => {
                    agreement.tick(v);
                    setNotAgreed(null);
                  }}
                />
              ) : null}
              <PhoneBackup before={agreedForPhone} />
              <InlineError message={notAgreed} />
            </View>
          ) : (
            <SignFirst
              code={linkCode ?? storedCode}
              finding={false}
              offline={offline}
              onOffline={setOffline}
              mode="restore"
              faceWords={RESTORE_FACE}
              googleNote={restoreGoogleNote(account)}
              onApp={() => openRestoreGate(true)}
              onDone={() => openRestoreGate(true)}
              onPhone={() => setPhoneWay(true)}
              onOtherWays={() => setOthersOpen(true)}
              otherWays={
                othersOpen ? (
                  <OutlinePill label={START_WORDS.useWithout} onPress={() => openRestoreGate(true)} testID="restore-use-without" />
                ) : undefined
              }
              onOfflineStart={() => openRestoreGate(false)}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
