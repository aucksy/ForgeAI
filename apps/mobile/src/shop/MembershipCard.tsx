/**
 * "My membership" (OWNER-INBOX #6): the member's plan from the gym's own records, at the top of the
 * gym's Shop and in Settings → Your gym. Read on every visit; the last answer is kept on the phone
 * so it still shows at the gym with no signal. Hidden until the server has 0023 (and on any answer
 * it can't read), so nothing half-working is ever on screen. Words: membership.ts (tested).
 * "Show my workouts to the desk" (#49 step 1) was removed 2 Nov 2026 (R-279): the workout offer (#49 step 2,
 * offerActions.ts) adds the free days by itself, so the desk code was not needed any more.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';

import { Card, PrimaryButton } from '@/components/ui';
import { NamedGhost } from './VerifyMembership';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { clockTime } from '@/lib/date';
import { color, space, type } from '@/theme/tokens';

import { deskLink, deskMessage, FRONT_DESK_WORDS, type Desk, type DeskWhy } from './frontDesk';
import { apiMembership, apiRelink } from './gymApi';
import { refreshGymReminders } from './gymReminders';
import { GymReportPanel } from './GymReportPanel';
import { keptLine, membershipView, staleAfterVerify, type MembershipAnswer, type MembershipTone } from './membership';
import { keepMembership, readKeptMembership } from './membershipKept';
import { membershipShown } from './membershipShown';
import { QA_MEMBERSHIP_NOTE, qaMembershipAnswer, qaMembershipOn } from './membershipQa';
import { newestOnly, watchComeBack } from './membershipRecheck';
import { PlanRequestPanel } from './PlanRequestPanel';
import { useReportReady } from './gymSectionReady';
import { isNoPlanYet } from './planRequest';
import { MembershipPayPanel } from './PayPanel';
import type { GymLink } from './types';
import { WholeWordsText } from '@/components/WholeWordsText';

type Shown = { answer: MembershipAnswer; keptAt: number | null } | null;

/**
 * R-950 (G): "My membership", and when the gym's list does not know her number yet, one try to link the number she
 * proved on "not on the list" (member_relink: the desk may have added it since). Linked = read once more. So she never
 * sends a second WhatsApp message. Only for those two answers: a linked member never writes here.
 */
async function readMembership(key: string): ReturnType<typeof apiMembership> {
  const r = await apiMembership(key);
  if (!r.ok || r.data.ok || (r.data.problem !== 'NO_PHONE' && r.data.problem !== 'NOT_ON_ROSTER')) return r;
  return (await apiRelink(key)) ? apiMembership(key) : r;
}

/**
 * R-950: "Contact the front desk" (WhatsApp, the ready message) or "Call the front desk" (the dialer). R-1014: the
 * message matches the card (plan ended: renew; declined; no plan yet: join).
 */
function openDesk(desk: Desk, gymName: string, name: string, why: DeskWhy): void {
  Linking.openURL(deskLink(desk, deskMessage(why, gymName, name, ''))).catch((e: unknown) => console.warn('[gym] the front desk link did not open', e));
}

/** TF-121: what kind of answer is kept, for the offline log line (never a name, number or date). */
function answerKind(a: MembershipAnswer): string {
  if (a.ok) return a.current ? 'plan' : 'no plan';
  if (a.joinDeclined) return 'declined';
  if (a.joinWaiting) return 'waiting';
  return a.problem;
}

const toneColor =(t: MembershipTone): string => (t === 'good' ? color.goodText : t === 'soon' ? color.warning : t === 'ended' ? color.criticalText : color.inkSecondary);

/**
 * `refreshKey`: R-966 (F359) the Gym tab's pull counter: each pull re-reads the plan (and R-950's relink try), so a
 * plan the desk just sold shows without leaving the tab. Coming back to the app also re-reads (watchComeBack).
 */
export function MembershipCard({ link, refreshKey = 0 }: { link: GymLink; refreshKey?: number }) {
  const router = useRouter();
  const [shown, setShown] = useState<Shown>(null);
  // R-966: a come-back from the background (WhatsApp, the home screen) while the Gym tab is open re-reads too.
  const [comeBacks, setComeBacks] = useState(0);
  // R-966 G2: a pull, a come-back and the tab focus can overlap; only the newest read is drawn.
  const latest = useRef(newestOnly());
  // R-966 G5: a pull or a come-back is a re-check, not a new visit: what shows stays up while it re-reads.
  const asked = useRef({ refreshKey, comeBacks });
  // Another gym (or a rejoin) on a screen that stays open: never keep the last member's plan.
  const [forMember, setForMember] = useState(link.memberId);
  if (forMember !== link.memberId) {
    setForMember(link.memberId);
    setShown(null);
  }
  // D9: the Gym part waits for the first answer (an answer, a kept copy, hidden or failed all count).
  const [answered, setAnswered] = useState(false);
  useReportReady('membership', answered);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      const recheck = asked.current.refreshKey !== refreshKey || asked.current.comeBacks !== comeBacks;
      asked.current = { refreshKey, comeBacks };
      // R-917: back from the verify screen, a "Verify your membership" from before never stays up (staleAfterVerify).
      // R-966 G5: not on a pull or a come-back (the card would blink off, and stay off with no signal).
      if (!recheck) setShown((s) => (s && staleAfterVerify(s.answer) ? null : s));
      const mine = latest.current.next();
      void (async () => {
        const kept = await readKeptMembership(link.memberId);
        const keptOk = kept && !staleAfterVerify(kept.answer) ? kept : null;
        if (live && keptOk) {
          setShown((s) => s ?? { answer: keptOk.answer, keptAt: keptOk.at });
          setAnswered(true);
        }
        const r = await readMembership(link.memberKey);
        if (!live || !latest.current.isNewest(mine)) return;
        // D9: the answer below (shown, hidden or failed) is the first answer; drawn in the same update.
        setAnswered(true);
        // R-1014, QA builds only: the phone tests' made-up answer (declined, waiting, no plan). Kept like a real one,
        // so the offline test sees the real kept path ("No internet. As of ..."); with no signal the kept copy shows.
        // The next real answer online (after mship=off) replaces it.
        const qaAnswer = qaMembershipAnswer(link.gymName);
        const noSignal = !r.ok && !('missing' in r) && (r.error.kind === 'offline' || r.error.kind === 'timeout');
        if (qaAnswer && !noSignal) {
          setShown({ answer: qaAnswer, keptAt: null });
          void keepMembership(link.memberId, qaAnswer);
          return;
        }
        if (r.ok) {
          // F123: QA builds only - the device UAT's stand-in pass until the server has 0055 (membership.ts).
          // R-917: QA builds only - after the made-up "found" verify, a stand-in plan (the server never heard of it).
          // TF-121: the same rule as every other writer of the kept copy (membershipShown.ts).
          const answer = membershipShown(r.data, link);
          setShown({ answer, keptAt: null });
          // R-86: the gym reminders follow the plan (a renewal cancels "ends soon").
          void keepMembership(link.memberId, answer).then(() => refreshGymReminders());
        } else if ('missing' in r) {
          setShown(null);
        } else if (keptOk && (r.error.kind === 'offline' || r.error.kind === 'timeout')) {
          // TF-121: one line a no-signal read, so a phone test's log says which branch ran (no member data).
          console.log(`[gym] membership offline: kept line shown (kept ${answerKind(keptOk.answer)})`);
          setShown({ answer: keptOk.answer, keptAt: keptOk.at });
        } else if (recheck && (r.error.kind === 'offline' || r.error.kind === 'timeout')) {
          // R-966 G5: a re-check with no signal leaves what shows (the last answer) as it is.
          console.log(`[gym] membership offline: left as it is (kept ${kept ? answerKind(kept.answer) : 'none'})`);
          return;
        } else {
          if (r.error.kind === 'offline' || r.error.kind === 'timeout') console.log('[gym] membership offline: nothing (none kept)');
          // Not a network problem (a key the gym no longer knows, an answer it can't read): a kept
          // plan would be wrong under "No internet", so nothing shows.
          if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ForgeErr] membership', r.error);
          setShown(null);
        }
      })();
      return () => {
        live = false;
      };
    }, [link.memberId, link.memberKey, refreshKey, comeBacks]),
  );
  useFocusEffect(
    useCallback(() => watchComeBack(AppState, () => setComeBacks((n) => n + 1)), []),
  );

  if (!shown) return null;
  const v = membershipView(shown.answer);
  return (
    <Card style={{ gap: space.xs, marginBottom: space.md }}>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.accentBright, letterSpacing: 1.4, textTransform: 'uppercase' }}>
        My membership
      </Text>
      <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: v.big ? type.size.h2 : type.size.h3, color: color.ink }}>
        {v.title}
      </WholeWordsText>
      {v.when ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: toneColor(v.tone) }}>{v.when}</Text> : null}
      <View style={{ gap: 2, marginTop: space.xs }}>
        {v.lines.map((line) => (
          <Text key={line} style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>
            {line}
          </Text>
        ))}
        {qaMembershipOn() ? <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>{QA_MEMBERSHIP_NOTE}</Text> : null}
        {shown.keptAt != null ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs }}>{keptLine(shown.keptAt, Date.now(), clockTime)}</Text>
        ) : null}
      </View>
      {/* R-917 (D, F326): the gym has no number for this member yet: "Verify with WhatsApp" opens the verify screen. */}
      {/* R-872: the round help button no longer floats over this button: the tab bar keeps a clear strip for it. */}
      {v.action === 'verify' ? (
        <View style={{ marginTop: space.sm }}>
          <PrimaryButton label={GYM_FIRST_WORDS.verifyButton} onPress={() => router.push('/verify-gym' as never)} testID="membership-verify" />
        </View>
      ) : null}
      {/* F150: "Pause my plan" / "Renew my plan" - only for a member the gym's list knows, and only
          once the server has 0044 (the panel hides itself until then). Not on a kept (offline) plan. */}
      {/* F123: not for a pass member (FITPASS, cultpass...): there is no plan to pause or renew. */}
      {shown.answer.ok && shown.keptAt == null && !shown.answer.pass ? <PlanRequestPanel link={link} hasCurrentPlan={shown.answer.current != null} noPlanYet={isNoPlanYet(shown.answer)} /> : null}
      {/* R-950: the plan has ended: the front desk, under "Renew my plan" (the gym's own number; none when it saved none). */}
      {v.desk ? (
        <View style={{ marginTop: space.xs }}>
          <NamedGhost
            label={v.desk.whatsApp ? FRONT_DESK_WORDS.contact : FRONT_DESK_WORDS.call}
            onPress={() => v.desk && openDesk(v.desk, shown.answer.gymName, link.name, v.deskWhy ?? 'renew')}
            testID="membership-desk"
          />
        </View>
      ) : null}
      {/* F121: "Send your report to the gym?" - only while this gym's desk has asked, and only once
          the server has 0045 (the panel hides itself until then). Not on a kept (offline) plan. */}
      {shown.answer.ok && shown.keptAt == null ? <GymReportPanel link={link} /> : null}
      {/* F79 (R-328): fees the desk asked this member to pay online (hidden until the server has it). */}
      {shown.answer.ok && shown.keptAt == null ? <MembershipPayPanel link={link} /> : null}
    </Card>
  );
}
