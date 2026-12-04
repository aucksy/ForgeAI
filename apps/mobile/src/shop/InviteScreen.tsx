/**
 * Invite link (14 Oct 2026): the screen a gym's link opens — https://forgeai.aakashpahuja.in/j/RAMS01
 * from WhatsApp or the front-desk QR (Android opens the app straight here), or forgeai://j/RAMS01
 * from the link's web page. It shows the gym first (gym_preview: its name and logo), then ONE button:
 *  - not in a gym  → "Join this gym" (the name is filled in from the profile);
 *  - in that gym   → "You're already in <gym>", "Check in now" (R-781: one gate QR joins and checks in) and
 *                    "Open your gym";
 *  - in another    → "Switch to this gym": the new gym is joined first, the old one let go after. Open
 *                    orders at the old gym are asked about and cancelled before (UAT U-G1, leaveFlow.ts).
 * Audit C9-34: the gym's name is the heading (GymFace); the buttons never repeat it, so a long name
 * ("RAM'S FITNESS CLUB IMPACT") never wraps a button at the owner's text size.
 * A code no gym has, or a link that is not a gym's, says so and points at Settings → Your gym's code box
 * (R-77: no gym, no Shop tab).
 * Joining is never automatic: a link anyone can forward must not move a member by itself.
 */
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { pictureUrl } from '@/cloud/picture';
import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { getProfile } from '@/db/repos/userRepo';
import { color, radius, space, type } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { ensureAlertPermission } from '@/tracker/services/workoutAlerts';

import { afterJoinPath, codeFromInvite, gymInitial, inviteStanding, previewErrorText, type GymPreview } from './gym';
import { GymNotFoundCard } from './GymNotFoundCard';
import { joinFromInvite } from './gymActions';
import { JoinAgreement } from './JoinAgreement';
import { JOIN_NAME, showJoiningAs } from './joinName';
import { applyJoinSharing, SHARING_NONE, UNDER18_JOIN_WORDS, type SharingChoice } from './joinSharing';
import { JoinSharingBox } from './JoinSharingBox';
import { agreementWords } from './joinTerms';
import { saveTermsAgreed } from './useTermsAgreement';
import { BOARD_WORDS } from './boardWords';
import { askAndSwitchGym } from './leaveFlow';
import { apiPreview } from './gymApi';
import { claimIfJoined, proofWaiting } from './findGymApi';
import { offerVerifyAfterJoin } from './VerifyPromptHost';
import { useGymShop } from './gymStore';
import { takePendingInvite } from './pendingInvite';
import { sendPendingTick } from './termsTickRun';
import { leave, shopInputStyle } from './ShopParts';
import { useGymHydrated } from './shopSource';
import { armCheckInNow, CHECK_IN_NOW, checkInNowPath } from './checkInNow';
import { BubbleRoom } from '@/components/BubbleRoom';
import { joinClearsConnect } from '@/onboarding/connectGym';

type Look = { state: 'loading' } | { state: 'found'; gym: GymPreview } | { state: 'none' } | { state: 'failed'; words: string };

export function InviteScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    code?: string | string[];
    then?: string | string[];
    from?: string | string[];
    after?: string | string[];
  }>();
  const code = codeFromInvite(params.code);
  // R-782 review: opened from Find my gym (often at home), not the gate QR: no "Check in now" there.
  const fromFind = (Array.isArray(params.from) ? params.from[0] : params.from) === 'find';
  const hydrated = useGymHydrated();
  const link = useGymShop((s) => s.link);
  const [look, setLook] = useState<Look>(code ? { state: 'loading' } : { state: 'none' });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  // R-630 3e: empty at first; nothing is shared with the gym until the member ticks.
  const [sharing, setSharing] = useState<SharingChoice>(SHARING_NONE);
  const nameTouched = useRef(false);
  // R-782 item 4: the name box shows only after "Change" (or when the app does not know the name).
  const [editingName, setEditingName] = useState(false);

  // This screen is open: a code kept from the welcome flow (app/_layout.tsx) has done its job.
  useEffect(() => {
    takePendingInvite();
  }, []);


  const ask = useCallback(async () => {
    if (!code) return;
    setLook({ state: 'loading' });
    const r = await apiPreview(code);
    if (!r.ok) setLook({ state: 'failed', words: previewErrorText(r.error) });
    else setLook(r.data ? { state: 'found', gym: r.data } : { state: 'none' });
  }, [code]);

  useEffect(() => {
    void ask();
  }, [ask]);

  // The name the gym's desk sees: the member's own, from the gym they are in or the profile.
  useEffect(() => {
    let live = true;
    const fromLink = useGymShop.getState().link?.name;
    if (fromLink) {
      setName(fromLink);
      return;
    }
    getProfile()
      .then((p) => {
        if (live && !nameTouched.current && p.name) setName(p.name);
      })
      .catch((e: unknown) => console.warn('[invite] could not read the profile name', e));
    return () => {
      live = false;
    };
  }, []);

  const toShop = () => router.replace('/shop');
  // Release A (A2): the code box is the Gym tab's "Join your gym" screen.
  const toCodeBox = () => router.replace('/shop');

  const onJoin = async () => {
    if (busy || !code) return;
    // Launch D5/D6: 18+ and the terms, ticked before anything is sent.
    const notAgreed = agreementWords(agreed);
    if (notAgreed) {
      setError(notAgreed);
      return;
    }
    setBusy(true);
    setError(null);
    // G5 code review (29 Nov 2026): a member whose saved age is under 18 does not join (nothing is sent).
    const { profileUnder18 } = await import('@/cloud/copySync');
    if (await profileUnder18()) {
      setBusy(false);
      setError(UNDER18_JOIN_WORDS);
      return;
    }
    // R-630 3e + G5 code review: the member's choice is set BEFORE the join, because the join itself starts the
    // pop-up code and the other sends; afterwards was too late for a "no".
    applyJoinSharing(sharing, usePhonePrefs.getState());
    // D7: the same tick as "Continue with Google": remembered, so a later sign-in does not ask again.
    void saveTermsAgreed(true);
    // UAT U-G1: a switch leaves the old gym, so its open orders are asked about and cancelled first.
    const gymName = look.state === 'found' ? look.gym.gymName : code;
    // R-782: read before the join, which hands a waiting Find my gym proof in (that member needs no pop-up).
    const hadProof = proofWaiting();
    const words = standing === 'other' ? await askAndSwitchGym(code, name, gymName) : await joinFromInvite(code, name);
    setBusy(false);
    if (words === 'stayed') return;
    if (words) {
      setError(words);
      return;
    }
    // R-630 3d: the tick goes to the new gym's member record now (resent at the next open if this fails).
    void sendPendingTick();
    // R-782: Android, gym not linked yet: one pop-up offers "Verify with WhatsApp" once the screen settles.
    offerVerifyAfterJoin(gymName, hadProof);
    if (sharing.messages) {
      // Chosen by the member: the one moment the app may ask for notifications for the gym's messages.
      void ensureAlertPermission().catch((e: unknown) => console.warn('[ForgeErr] gym notices: asking for notifications', e));
    }
    // R-891: started on Connect your gym (phone number -> Find my gym -> here): those pages go, so Back from the
    // Workout tab never shows them again. Only now, after the join: Back from this screen before it still returns.
    if (joinClearsConnect(params.after) && router.canDismiss()) {
      router.dismissAll();
      // replace, not navigate: if Connect your gym was the first page (the app opened on it), it goes too.
      router.replace('/workout');
      return;
    }
    // C6-16: opened from the check-in poster → straight back to the check-in, not the Shop.
    router.replace(afterJoinPath(code, params.then));
  };

  const standing = code && hydrated ? inviteStanding(link, code) : null;

  // R-721 item 19: "Verify my number" (Find my gym) found the gym this phone is already in, joined with a code: the
  // number proof it kept is handed in here, as after a join, so the membership links and MettleUp Plus opens.
  // Does nothing without a fresh proof for this gym; never throws.
  useEffect(() => {
    if (standing === 'same') void claimIfJoined(link);
  }, [standing, link]);

  return (
    <Screen title="Join your gym" onBack={() => leave(router, '/shop')}>
      {look.state === 'loading' || !hydrated ? (
        <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
          <ActivityIndicator color={color.accent} />
          <Text style={quiet()}>Finding your gym…</Text>
        </View>
      ) : look.state === 'failed' ? (
        <Card style={{ gap: space.md }}>
          <InlineError message={look.words} />
          <PrimaryButton label="Try again" onPress={() => void ask()} testID="invite-screen-try-again" />
        </Card>
      ) : look.state === 'none' ? (
        <GymNotFoundCard code={code} onClose={toCodeBox} />
      ) : (
        <Card style={{ gap: space.lg }}>
          <GymFace gym={look.gym} />

          {standing === 'same' ? (
            <>
              <Text style={body()}>You're already in {look.gym.gymName}.</Text>
              {/* R-781 (owner, 1 Dec 2026: "keep it one QR"): the join QR on the gate also checks in, with this tap. */}
              {code && !fromFind ? (
                <PrimaryButton
                  label={CHECK_IN_NOW}
                  onPress={() => {
                    armCheckInNow(code);
                    router.replace(checkInNowPath(code));
                  }}
                  testID="invite-screen-button"
                />
              ) : null}
              <GhostButton label="Open your gym" onPress={toShop} />
            </>
          ) : (
            <>
              <Text style={body()}>
                {standing === 'other' && link
                  ? `You're in ${link.gymName} now. Switching takes you out of ${link.gymName} on this phone.`
                  : "Join to see your membership and your gym's messages here. Your workouts stay on this phone."}
              </Text>
              {/* R-133 (owner, 26 Oct: automatic + a line at join): said before joining, as the privacy notice does. */}
              <Text style={body()}>{BOARD_WORDS.joinNote}</Text>
              {showJoiningAs({ name, editing: editingName }) ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} testID="joining-as">
                  <Text style={[body(), { flex: 1, color: color.ink }]} numberOfLines={2}>
                    {JOIN_NAME.joiningAs(name.trim())}
                  </Text>
                  <Pressable
                    onPress={() => setEditingName(true)}
                    accessibilityRole="button"
                    accessibilityLabel={`${JOIN_NAME.change} name`}
                    accessibilityHint={JOIN_NAME.changeHint}
                    hitSlop={12}
                    style={{ minHeight: 48, justifyContent: 'center' }}
                    testID="invite-screen-name"
                  >
                    <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>
                      {JOIN_NAME.change}
                    </Text>
                  </Pressable>
                </View>
              ) : (
              <View>
                <Text style={label()}>Your name</Text>
                <TextInput
                  value={name}
                  onChangeText={(t) => {
                    nameTouched.current = true;
                    setName(t.slice(0, 70));
                    setError(null);
                  }}
                  autoFocus={editingName}
                  autoCapitalize="words"
                  autoComplete="name"
                  returnKeyType="go"
                  onSubmitEditing={() => void onJoin()}
                  placeholder="So the desk knows who you are"
                  placeholderTextColor={color.inkFaint}
                  accessibilityLabel="Your name"
                  style={shopInputStyle()}
                />
              </View>
              )}
              <JoinSharingBox choice={sharing} onChange={setSharing} />
              <JoinAgreement agreed={agreed} onChange={(v) => { setAgreed(v); setError(null); }} />
              <InlineError message={error ?? null} />
              <PrimaryButton
                testID="join-this-gym"
                label={standing === 'other' ? 'Switch to this gym' : 'Join this gym'}
                onPress={() => void onJoin()}
                loading={busy}
              />
            </>
          )}
        </Card>
      )}
      <BubbleRoom />
    </Screen>
  );
}

/** The gym as the link names it: its logo (on its own background tone) and name, and the code. */
function GymFace({ gym }: { gym: GymPreview }) {
  const [failed, setFailed] = useState(false);
  const logo = gym.brand?.logoUrl && !failed ? gym.brand.logoUrl : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: radius.md,
          backgroundColor: gym.brand?.bg ?? color.surfaceSunken,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {logo ? (
          <Image source={{ uri: pictureUrl(logo) }} contentFit="contain" style={{ width: 56, height: 56 }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
        ) : (
          <Text style={{ fontFamily: type.display, fontSize: 28, color: gym.brand?.accent ?? color.accent }}>
            {gymInitial(gym.gymName)}
          </Text>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" style={heading()} numberOfLines={3}>
          {gym.gymName}
        </Text>
        <Text style={quiet()}>Gym code {gym.joinCode}</Text>
      </View>
    </View>
  );
}

/** Read when drawn: gym branding repaints the tokens. */
const heading = () => ({ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }) as const;
const body = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }) as const;
const quiet = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }) as const;
const label = () => ({ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.xs }) as const;
