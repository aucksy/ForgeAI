/**
 * "My membership" (OWNER-INBOX #6): the member's plan from the gym's own records, at the top of the
 * gym's Shop and in Settings → Your gym. Read on every visit; the last answer is kept on the phone
 * so it still shows at the gym with no signal. Hidden until the server has 0023 (and on any answer
 * it can't read), so nothing half-working is ever on screen. Words: membership.ts (tested).
 * "Show my workouts to the desk" (#49 step 1) was removed 2 Nov 2026 (R-279): the workout offer (#49 step 2,
 * offerActions.ts) adds the free days by itself, so the desk code was not needed any more.
 */
import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Card, PrimaryButton } from '@/components/ui';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { clockTime, todayISO } from '@/lib/date';
import { FEEDBACK_BUTTON_SIZE } from '@/lib/feedbackButton';
import { useFeedbackButton } from '@/lib/feedbackButtonStore';
import { color, space, type } from '@/theme/tokens';

import { qaFoundStandIn } from './findGymApi';
import { apiMembership } from './gymApi';
import { refreshGymReminders } from './gymReminders';
import { GymReportPanel } from './GymReportPanel';
import { hasQaPassStandIn, keptLine, membershipView, staleAfterVerify, withQaFoundStandIn, withQaPassStandIn, type MembershipAnswer, type MembershipTone } from './membership';
import { keepMembership, readKeptMembership } from './membershipKept';
import { PlanRequestPanel } from './PlanRequestPanel';
import { isNoPlanYet } from './planRequest';
import { MembershipPayPanel } from './PayPanel';
import type { GymLink } from './types';

type Shown = { answer: MembershipAnswer; keptAt: number | null } | null;

const toneColor = (t: MembershipTone): string => (t === 'good' ? color.goodText : t === 'soon' ? color.warning : t === 'ended' ? color.criticalText : color.inkSecondary);

export function MembershipCard({ link }: { link: GymLink }) {
  const router = useRouter();
  const bubbleOn = useFeedbackButton((st) => st.loaded && st.enabled);
  const bubbleSide = useFeedbackButton((st) => st.spot.side);
  const [shown, setShown] = useState<Shown>(null);
  // Another gym (or a rejoin) on a screen that stays open: never keep the last member's plan.
  const [forMember, setForMember] = useState(link.memberId);
  if (forMember !== link.memberId) {
    setForMember(link.memberId);
    setShown(null);
  }

  useFocusEffect(
    useCallback(() => {
      let live = true;
      // R-917: back from the verify screen, a "Verify your membership" from before never stays up (staleAfterVerify).
      setShown((s) => (s && staleAfterVerify(s.answer) ? null : s));
      void (async () => {
        const kept = await readKeptMembership(link.memberId);
        const keptOk = kept && !staleAfterVerify(kept.answer) ? kept : null;
        if (live && keptOk) setShown((s) => s ?? { answer: keptOk.answer, keptAt: keptOk.at });
        const r = await apiMembership(link.memberKey);
        if (!live) return;
        if (r.ok) {
          // F123: QA builds only - the device UAT's stand-in pass until the server has 0055 (membership.ts).
          // R-917: QA builds only - after the made-up "found" verify, a stand-in plan (the server never heard of it).
          const answer = withQaFoundStandIn(
            withQaPassStandIn(r.data, hasQaPassStandIn(Constants.expoConfig?.extra)),
            qaFoundStandIn(),
            link.name,
            todayISO(),
          );
          setShown({ answer, keptAt: null });
          // R-86: the gym reminders follow the plan (a renewal cancels "ends soon").
          void keepMembership(link.memberId, answer).then(() => refreshGymReminders());
        } else if ('missing' in r) {
          setShown(null);
        } else if (keptOk && (r.error.kind === 'offline' || r.error.kind === 'timeout')) {
          setShown({ answer: keptOk.answer, keptAt: keptOk.at });
        } else {
          // Not a network problem (a key the gym no longer knows, an answer it can't read): a kept
          // plan would be wrong under "No internet", so nothing shows.
          if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ForgeErr] membership', r.error);
          setShown(null);
        }
      })();
      return () => {
        live = false;
      };
    }, [link.memberId, link.memberKey]),
  );

  if (!shown) return null;
  const v = membershipView(shown.answer);
  return (
    <Card style={{ gap: space.xs, marginBottom: space.md }}>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.accentBright, letterSpacing: 1.4, textTransform: 'uppercase' }}>
        My membership
      </Text>
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
        {v.title}
      </Text>
      {v.when ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: toneColor(v.tone) }}>{v.when}</Text> : null}
      <View style={{ gap: 2, marginTop: space.xs }}>
        {v.lines.map((line) => (
          <Text key={line} style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>
            {line}
          </Text>
        ))}
        {shown.keptAt != null ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs }}>{keptLine(shown.keptAt, Date.now(), clockTime)}</Text>
        ) : null}
      </View>
      {/* R-917 (D, F326): the gym has no number for this member yet: "Verify with WhatsApp" opens the verify screen. */}
      {/* R-917 / R-872: the round help button floats at the screen's edge; on the Gym tab right after a join (largest
          text) it sat on this button's end, so a tap there opened Help. While it shows, the button keeps its width clear
          on the side the round button is docked. */}
      {v.action === 'verify' ? (
        <View style={{ marginTop: space.sm, ...(bubbleOn ? (bubbleSide === 'left' ? { marginLeft: FEEDBACK_BUTTON_SIZE } : { marginRight: FEEDBACK_BUTTON_SIZE }) : null) }}>
          <PrimaryButton label={GYM_FIRST_WORDS.verifyButton} onPress={() => router.push('/verify-gym' as never)} testID="membership-verify" />
        </View>
      ) : null}
      {/* F150: "Pause my plan" / "Renew my plan" - only for a member the gym's list knows, and only
          once the server has 0044 (the panel hides itself until then). Not on a kept (offline) plan. */}
      {/* F123: not for a pass member (FITPASS, cultpass...): there is no plan to pause or renew. */}
      {shown.answer.ok && shown.keptAt == null && !shown.answer.pass ? <PlanRequestPanel link={link} hasCurrentPlan={shown.answer.current != null} noPlanYet={isNoPlanYet(shown.answer)} /> : null}
      {/* F121: "Send your report to the gym?" - only while this gym's desk has asked, and only once
          the server has 0045 (the panel hides itself until then). Not on a kept (offline) plan. */}
      {shown.answer.ok && shown.keptAt == null ? <GymReportPanel link={link} /> : null}
      {/* F79 (R-328): fees the desk asked this member to pay online (hidden until the server has it). */}
      {shown.answer.ok && shown.keptAt == null ? <MembershipPayPanel link={link} /> : null}
    </Card>
  );
}
