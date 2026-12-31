/**
 * Settings → Backup and restore → "Keep your workouts on MettleUp" (tracker #50, owner 24 Oct 2026): sign in with
 * Google, see that the copy is up to date (or what is waiting for the internet), bring the copy back,
 * sign out, or delete the account. Hidden until the build can sign in (account.ts), so nothing here
 * promises a copy that does not exist. Google Drive backup stays below it as an extra copy.
 * R-320: offered to every member (cloud/accountGate.ts).
 * D7 (owner, 10 Nov 2026): "Continue with Google" waits for the same 18+ / terms box as a gym join, shown
 * above it until it has been ticked once on this phone (shop/useTermsAgreement.ts).
 * F237 (owner, 25 Nov 2026, R-627): the phone number comes first ("Continue with your phone number", one WhatsApp
 * message, PhoneBackup); Google is the second way ("Use Google instead"). A phone account shows "Backed up with your
 * phone number ending in 67", never its made-up e-mail.
 * R-1057 (15 Dec 2026): Google signs in on both phones; the iPhone also offers Sign in with Apple (first, Apple's own
 * black button). S1: "Sign in again" offers the way the stored account was made with: a phone-number account always
 * gets the phone sign-in (the phone switch is off in store builds, and Google would only be refused), an Apple account
 * on iPhone gets Apple.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { accountOffered } from '@/cloud/accountGate';
import { onSignInMark } from '@/cloud/accountMeta';
import { ACCOUNT_WORDS, copyStatusLine, deleteAccountBody, runningPlanStore, signInAgainWords, storedWay } from '@/cloud/accountWords';
import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { PhoneBackup } from '@/components/settings/PhoneBackup';
import { Under18Status, useUnder18State } from '@/components/settings/Under18Status';
import { askConfirm, Card, GhostButton, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { clockTime, tinyDateWithYear, toISO } from '@/lib/date';
import { success, warn } from '@/lib/haptics';
import { onIphone } from '@/lib/onIphone';
import { usePhoneSignInShown } from '@/onboarding/phoneSignInApi';
import { deleteTakesLife, useMemberPlan } from '@/plan/memberPlanStore';
import { buyingLiveHere } from '@/plan/playBilling';
import { useGymShop } from '@/shop/gymStore';
import { JoinAgreement } from '@/shop/JoinAgreement';
import { useTermsAgreement } from '@/shop/useTermsAgreement';
import { AppleButton } from '@/onboarding/components/SignFirst';
import { followCopyStatus, useAccount } from '@/store/accountStore';
import { useAppearance } from '@/theme/appearance';
import { color, space, type } from '@/theme/tokens';

const body = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }) as const;

export function AccountCard() {
  const configured = useAccount((s) => s.configured);
  const account = useAccount((s) => s.account);
  const status = useAccount((s) => s.status);
  const busy = useAccount((s) => s.busy);
  /** The delete works: with a lost answer that can take 40 seconds. */
  const [removing, setRemoving] = useState(false);
  const note = useAccount((s) => s.note);
  const inGym = useGymShop((s) => s.link != null);
  // D7: 18 or older + the terms, ticked before Google's sign-in (remembered once given).
  const agreement = useTermsAgreement();
  const [notAgreed, setNotAgreed] = useState<string | null>(null);
  const phoneOn = usePhoneSignInShown();
  // R-630: after an under-18 "Delete and continue", only the delete's line shows here (no sign-in, no backup).
  const [under18, reloadUnder18] = useUnder18State();
  const dark = useAppearance((st) => st.scheme) === 'dark';
  const [signingWay, setSigningWay] = useState<'google' | 'apple' | null>(null);

  useFocusEffect(
    useCallback(() => {
      void useAccount.getState().init().catch((e: unknown) => console.warn('[account card] could not read the account', e));
      return followCopyStatus();
    }, []),
  );
  // F490: "Sign in again" comes and goes in the moment the app learns it. During a sign-in its own end reads the state.
  useEffect(
    () =>
      onSignInMark(() => {
        if (!useAccount.getState().busy) void useAccount.getState().refreshStatus();
      }),
    [],
  );

  if (under18) return <Under18Status state={under18} onChanged={reloadUnder18} />;
  if (!accountOffered({ configured, inGym, signedIn: account != null })) return null;

  const signIn = async (way: 'google' | 'apple' = 'google'): Promise<void> => {
    if (busy) return;
    const words = await agreement.check();
    setNotAgreed(words);
    if (words) {
      warn();
      return;
    }
    setSigningWay(way);
    try {
      const r = await useAccount.getState().signIn({ way });
      if (r.kind === 'signed-in') success();
      else if (r.kind === 'error') warn();
    } finally {
      setSigningWay(null);
    }
  };
  /** F237: the same 18+ / terms box before the WhatsApp message. */
  const agreedForPhone = async (): Promise<boolean> => {
    const words = await agreement.check();
    setNotAgreed(words);
    if (words) warn();
    return !words;
  };
  const signOut = async (): Promise<void> => {
    if (!(await askConfirm({ title: ACCOUNT_WORDS.signOutTitle, body: ACCOUNT_WORDS.signOutBody, confirmLabel: ACCOUNT_WORDS.signOut }))) return;
    await useAccount.getState().signOut();
  };
  const remove = async (): Promise<void> => {
    // R-899 (Apple 5.1.1(v)), R-870: with a monthly or yearly plan, say that deleting does not stop it, in the words of the
    // store that sold it.
    const store = runningPlanStore(useMemberPlan.getState().bought, buyingLiveHere());
    // Apple 5.1.1(v): an account made with Sign in with Apple: Apple's own screen comes after the tap.
    const appleAccount = onIphone() && account?.way === 'apple';
    if (!(await askConfirm({ title: ACCOUNT_WORDS.deleteTitle, body: deleteAccountBody(store, deleteTakesLife(), appleAccount), confirmLabel: ACCOUNT_WORDS.deleteConfirm, destructive: true }))) return;
    setRemoving(true);
    try {
      await useAccount.getState().deleteAccount();
    } finally {
      setRemoving(false);
    }
  };

  // D7: the box above "Continue with Google", until it has been ticked once on this phone.
  const tickBox = agreement.ask ? (
    <JoinAgreement
      agreed={agreement.ticked}
      onChange={(v) => {
        agreement.tick(v);
        setNotAgreed(null);
      }}
    />
  ) : null;

  // R-942: the account is still stored but this phone lost its sign-in. Say "Sign in again", never "Signed in as".
  const lost = account != null && status?.needsSignIn === true;
  // R-1057: Sign in with Apple is on iPhone only (D17).
  const iphone = onIphone();
  // S1: the way the stored account was made with (an Apple account cannot sign in on Android: Google is offered).
  const way = storedWay(account);
  const againWay = way === 'apple' && !iphone ? null : way;
  const appleButton = (testID: string) => (
    <AppleButton label={ACCOUNT_WORDS.appleSignIn} loading={signingWay === 'apple'} dark={dark} onPress={() => void signIn('apple')} testID={testID} />
  );

  return (
    <Card>
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
        {lost ? ACCOUNT_WORDS.signInAgainTitle : ACCOUNT_WORDS.cardTitle}
      </Text>
      {account ? (
        <View style={{ gap: space.sm, marginTop: space.xs }}>
          {lost ? (
            <Text style={body()}>{signInAgainWords(againWay)}</Text>
          ) : (
            <>
              <Text style={{ ...body(), color: color.ink }}>
                {account.phoneEnd ? PHONE_ACCOUNT_WORDS.signedIn(account.phoneEnd) : ACCOUNT_WORDS.signedInAs(account.email)}
              </Text>
              <Text accessibilityLiveRegion="polite" style={body()}>
                {copyStatusLine(status, (ms) => `${tinyDateWithYear(toISO(new Date(ms)))}, ${clockTime(ms)}`)}
              </Text>
            </>
          )}
          <Text style={{ ...body(), fontSize: type.size.caption, color: color.inkMuted }}>{ACCOUNT_WORDS.privacy}</Text>
          {status?.needsSignIn ? (
            againWay === 'phone' ? (
              // S1 (a): a phone-number account signs in again with its number, whatever the phone switch says.
              <>
                {tickBox}
                <PhoneBackup before={agreedForPhone} />
                <InlineError message={notAgreed} />
              </>
            ) : (
              <>
                {tickBox}
                {/* An Apple account: Apple only. No known way yet (an older account) on iPhone: Apple, then Google. */}
                {iphone && againWay !== 'google' ? appleButton('account-card-apple') : null}
                {againWay !== 'apple' ? (
                  <PrimaryButton label={ACCOUNT_WORDS.signIn} icon="person" loading={signingWay === 'google'} onPress={() => void signIn('google')} testID="account-card-sign-in" />
                ) : null}
                <InlineError message={notAgreed} />
              </>
            )
          ) : null}
          <GhostButton label={ACCOUNT_WORDS.bringBack} icon="import" onPress={() => void useAccount.getState().bringBack()} />
          <GhostButton label={ACCOUNT_WORDS.signOut} onPress={() => void signOut()} />
          <GhostButton label={removing ? 'Working…' : ACCOUNT_WORDS.deleteAccount} icon="trash" disabled={removing} onPress={() => void remove()} testID="account-card-delete" />
        </View>
      ) : (
        <View style={{ gap: space.md, marginTop: space.xs }}>
          <Text style={body()}>{phoneOn ? PHONE_ACCOUNT_WORDS.cardBody : iphone ? ACCOUNT_WORDS.cardBodyIphone : ACCOUNT_WORDS.cardBody}</Text>
          <Text style={{ ...body(), fontSize: type.size.caption, color: color.inkMuted }}>{ACCOUNT_WORDS.privacy}</Text>
          {phoneOn ? <Text style={{ ...body(), fontSize: type.size.caption, color: color.inkMuted }}>{PHONE_ACCOUNT_WORDS.privacy}</Text> : null}
          {tickBox}
          {phoneOn ? (
            <>
              <PhoneBackup before={agreedForPhone} />
              <InlineError message={notAgreed} />
              {/* R-1057: Google on both phones; Apple on iPhone too. */}
              {iphone ? appleButton('account-card-apple-2') : null}
              <GhostButton label={PHONE_ACCOUNT_WORDS.googleButton} onPress={() => void signIn('google')} testID="account-card-google-2" />
            </>
          ) : (
            <>
              {iphone ? appleButton('account-card-apple-2') : null}
              <PrimaryButton label={ACCOUNT_WORDS.signIn} icon="person" loading={signingWay === 'google'} onPress={() => void signIn('google')} testID="account-card-sign-in-2" />
              <InlineError message={notAgreed} />
            </>
          )}
        </View>
      )}
      {note ? (
        <Text accessibilityLiveRegion="polite" style={{ ...body(), color: color.ink, marginTop: space.md }}>
          {busy ? '' : note}
        </Text>
      ) : null}
    </Card>
  );
}
