/**
 * R-917 (owner-approved prototype, Sat 5 Dec 2026; screen "joinW"): a gym code waits (QR, Play referrer, link) on a
 * new phone, so the welcome opens on the gym's join screen first, never phone sign-in. In the R-908 terms design
 * (owner's change 2): the gym's logo, "Join <gym>", "Gym code <CODE>", "Your name", "Optional features" (3 switches
 * that start ON, owner 18:35 IST, each with Learn more), the 18+ terms box, "Join gym", "Not your gym? Other ways to
 * start". "Join gym" joins now (the same join as the gym's join screen) with the member's own feature choice, then the
 * welcome shows "Verify your gym membership" (gymFirstApi.noteJoined). JoinHead and JoinChoices are reused by the
 * set-up app's join screen (shop/InviteScreen.tsx), so both look and save the same.
 * Shared code: Android and iPhone alike (news pop-ups are not shown on iPhone, so they are never saved on there).
 */
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, TextInput, View } from 'react-native';

import { pictureUrl } from '@/cloud/picture';
import { Card, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { firstNameOf } from '@/shop/findGym';
import { gymInitial, previewErrorText, type GymPreview } from '@/shop/gym';
import { joinGym } from '@/shop/gymActions';
import { apiPreview } from '@/shop/gymApi';
import { GymNotFoundCard } from '@/shop/GymNotFoundCard';
import { agreementWords } from '@/shop/joinTerms';
import { applyJoinSharing, joinStartChoice, withSwitch, type SharingChoice } from '@/shop/joinSharing';
import { takePendingInvite } from '@/shop/pendingInvite';
import { AgreeBox, Bullet, FeatureSwitch, LearnMore, sheetText } from '@/shop/TermsSheetParts';
import { choiceToSave, REASK_WORDS, shownFeatures } from '@/shop/termsReask';
import { sendPendingTick } from '@/shop/termsTickRun';
import { saveTermsAgreed } from '@/shop/useTermsAgreement';
import { color, radius, space, type } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { ensureAlertPermission } from '@/tracker/services/workoutAlerts';

import { GYM_FIRST_WORDS } from '../gymFirst';
import { noteJoined } from '../gymFirstApi';
import { dropHiddenMachines } from '../phoneSignInApi';
import { TextLink } from './WelcomeParts';
import { WholeWordsText } from '@/components/WholeWordsText';

/**
 * The features a join screen shows. Busy machines is the gym's own switch, known only after the join: it shows, and a
 * gym that has it off gets it saved off right after (dropHiddenMachines). PURE.
 */
export function joinFeatures(os: string) {
  return shownFeatures({ os, machinesOn: true });
}

/** The start state: the shown switches ON (JOIN_FEATURES_START_ON), a hidden one off. PURE. */
export function joinFeaturesStart(os: string): SharingChoice {
  const keys = new Set(joinFeatures(os).map((f) => f.key));
  return joinStartChoice({ trainers: keys.has('trainers'), machines: keys.has('machines'), messages: keys.has('messages') });
}

/** "Join <gym>" with the gym's logo (on its own tone) or first letter, and "Gym code <CODE>" (prototype joinHead). */
export function JoinHead({ gym, title }: { gym: GymPreview; title: string }) {
  const [failed, setFailed] = useState(false);
  const logo = gym.brand?.logoUrl && !failed ? gym.brand.logoUrl : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.md,
          backgroundColor: gym.brand?.bg ?? color.surfaceSunken,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {logo ? (
          <Image source={{ uri: pictureUrl(logo) }} contentFit="contain" style={{ width: 48, height: 48 }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
        ) : (
          <Text style={{ fontFamily: type.display, fontSize: 24, color: gym.brand?.accent ?? color.accent }}>{gymInitial(gym.gymName)}</Text>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h2, color: color.ink }} numberOfLines={3}>
          {title}
        </WholeWordsText>
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{GYM_FIRST_WORDS.codeLine(gym.joinCode)}</Text>
      </View>
    </View>
  );
}

/** "Optional features" (3 switches, Learn more each), the stay line, then the 18+ terms box with its Learn more. */
export function JoinChoices({
  choice,
  onChoice,
  agreed,
  onAgreed,
  tickLine,
}: {
  choice: SharingChoice;
  onChoice: (c: SharingChoice) => void;
  agreed: boolean;
  onAgreed: (v: boolean) => void;
  /** R-1059 (D2): given = no 18+ box; this line shows in its place (the switch screen). */
  tickLine?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (k: string) => setOpen((o) => (o === k ? null : k));
  const features = joinFeatures(Platform.OS);
  return (
    <View style={{ gap: space.md }} testID="join-choices">
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted, letterSpacing: 0.6, textTransform: 'uppercase' }}>
        {GYM_FIRST_WORDS.featuresHeading}
      </Text>
      <View style={{ gap: space.sm }}>
        {features.map((f) => (
          <FeatureSwitch
            key={f.key}
            id={f.key}
            title={f.title}
            more={f.more}
            value={choice[f.key]}
            onChange={(on) => onChoice(withSwitch(choice, f.key, on))}
            open={open === f.key}
            onToggle={() => toggle(f.key)}
          />
        ))}
      </View>
      <Text style={[sheetText(), { color: color.inkMuted }]}>{REASK_WORDS.stay}</Text>
      <View style={{ height: 1, backgroundColor: color.border, marginVertical: space.sm }} />
      {tickLine ? (
        <Text style={[sheetText(), { color: color.inkMuted }]} testID="join-tick-line">
          {tickLine}
        </Text>
      ) : (
        <View>
          <AgreeBox agreed={agreed} onChange={onAgreed} />
          <View style={{ paddingLeft: 48 + space.xs }}>
            <LearnMore about="what joining shares" open={open === 'agree'} onToggle={() => toggle('agree')} testID="join-agree-more">
              {GYM_FIRST_WORDS.agreeMore.map((line) => (
                <Bullet key={line}>{line}</Bullet>
              ))}
            </LearnMore>
          </View>
        </View>
      )}
    </View>
  );
}

type Look = { state: 'loading' } | { state: 'found'; gym: GymPreview } | { state: 'none' } | { state: 'failed'; words: string };

export function GymFirstJoin({ code, initialName, onOtherWays }: { code: string; initialName: string; onOtherWays: () => void }) {
  const [look, setLook] = useState<Look>({ state: 'loading' });
  const [name, setName] = useState(initialName);
  const [choice, setChoice] = useState<SharingChoice>(() => joinFeaturesStart(Platform.OS));
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = useCallback(async () => {
    setLook({ state: 'loading' });
    const r = await apiPreview(code);
    if (!r.ok) setLook({ state: 'failed', words: previewErrorText(r.error) });
    else setLook(r.data ? { state: 'found', gym: r.data } : { state: 'none' });
  }, [code]);

  useEffect(() => {
    void ask();
  }, [ask]);

  const join = async (): Promise<void> => {
    if (busy || look.state !== 'found') return;
    const typed = name.trim();
    if (!typed) return setError(GYM_FIRST_WORDS.nameError);
    const notAgreed = agreementWords(agreed);
    if (notAgreed) return setError(notAgreed);
    setBusy(true);
    setError(null);
    try {
      // Set BEFORE the join (the join starts the sends). A switch not shown is saved off (termsReask.choiceToSave).
      const saved = choiceToSave(choice, joinFeatures(Platform.OS));
      applyJoinSharing(saved, usePhonePrefs.getState());
      // D7: the same tick as the gym's join screen and Continue with Google: remembered.
      void saveTermsAgreed(true);
      const words = await joinGym(code, typed);
      if (words) {
        setError(words);
        return;
      }
      // At once, before the gym's colours draw the welcome afresh: the new welcome opens on the verify step.
      noteJoined({ code, gymName: look.gym.gymName, firstName: firstNameOf(typed) });
      // This code did its job: the gym's join screen must not open again after the welcome.
      takePendingInvite();
      void sendPendingTick();
      void dropHiddenMachines();
      if (saved.messages) {
        void ensureAlertPermission().catch((e: unknown) => console.warn('[ForgeErr] gym notices: asking for notifications', e));
      }
    } catch (e) {
      console.warn('[gym-first] the join failed', e);
      setError('That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (look.state === 'loading') {
    return (
      <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }} testID="gym-first-finding">
        <ActivityIndicator color={color.accent} />
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{GYM_FIRST_WORDS.finding}</Text>
      </View>
    );
  }
  if (look.state === 'failed') {
    return (
      <Card style={{ gap: space.md }}>
        <InlineError message={look.words} />
        <PrimaryButton label={GYM_FIRST_WORDS.tryAgain} onPress={() => void ask()} testID="gym-first-try-again" />
        <TextLink label={GYM_FIRST_WORDS.notYourGym} onPress={onOtherWays} testID="gym-first-other-ways" />
      </Card>
    );
  }
  if (look.state === 'none') {
    return (
      <View style={{ gap: space.md }}>
        <GymNotFoundCard code={code} onClose={onOtherWays} />
        <TextLink label={GYM_FIRST_WORDS.notYourGym} onPress={onOtherWays} testID="gym-first-other-ways" />
      </View>
    );
  }

  const label = { fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.xs } as const;
  return (
    <View style={{ gap: space.lg }} testID="gym-first-join">
      <JoinHead gym={look.gym} title={GYM_FIRST_WORDS.joinTitle(look.gym.gymName)} />
      <View>
        <Text style={label}>{GYM_FIRST_WORDS.nameLabel}</Text>
        <TextInput
          value={name}
          onChangeText={(t) => {
            setName(t.slice(0, 70));
            setError(null);
          }}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          placeholder="So the desk knows who you are"
          placeholderTextColor={color.inkFaint}
          accessibilityLabel={GYM_FIRST_WORDS.nameLabel}
          testID="gym-first-name"
          style={{
            backgroundColor: color.surfaceSunken,
            borderWidth: 1,
            borderColor: color.borderStrong,
            borderRadius: radius.md,
            paddingHorizontal: space.md,
            paddingVertical: 12,
            minHeight: 48,
            color: color.ink,
            fontFamily: type.body,
            fontSize: type.size.body,
          }}
        />
      </View>
      <JoinChoices
        choice={choice}
        onChoice={setChoice}
        agreed={agreed}
        onAgreed={(v) => {
          setAgreed(v);
          setError(null);
        }}
      />
      <InlineError message={error} />
      <PrimaryButton label={GYM_FIRST_WORDS.joinButton} onPress={() => void join()} loading={busy} testID="gym-first-join-button" />
      <TextLink label={GYM_FIRST_WORDS.notYourGym} onPress={onOtherWays} testID="gym-first-other-ways" />
    </View>
  );
}
