/**
 * Launch audit, 3 Nov 2026: the Workout tab's small "Your plan ends on Friday. Renew at the front
 * desk." card (planEnds.ts) for a gym member whose plan ends within a week, with no renewal on record.
 *
 * Read on each visit from the "My membership" answer kept on the phone (membershipKept.ts, saved by the
 * Gym tab's MembershipCard). Only when that says the plan ends soon is the gym asked again (one read,
 * the same one the Gym tab makes), so a renewal at the desk takes the card away; offline, the kept
 * answer stands. No gym, no kept answer, or a gym that does not keep plans in MettleUp: no card.
 * R-763: a kept answer older than FRESH.gymFacts (lib/freshness) is never shown: the gym is asked, and
 * offline there is no card rather than an old "Your plan ends" after a renewal at the desk.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { useReportWant, type NoticeSlotProps } from '@/components/noticeSlot';
import { Card } from '@/components/ui';
import { todayISO } from '@/lib/date';
import { FRESH, isFresh } from '@/lib/freshness';
import { color, space, type } from '@/theme/tokens';

import { apiMembership } from './gymApi';
import { refreshGymReminders } from './gymReminders';
import { beginGymJob } from './gymJob';
import { requestGymSection } from './gymSectionRequest';
import { useGymShop } from './gymStore';
import { keepMembership, readKeptMembership } from './membershipKept';
import { membershipShown } from './membershipShown';
import { planEndsInDays, planEndsWords } from './planEnds';

export function PlanEndsCard({ hidden = false, onWant }: NoticeSlotProps = {}) {
  const router = useRouter();
  const memberId = useGymShop((s) => s.link?.memberId ?? null);
  const memberKey = useGymShop((s) => s.link?.memberKey ?? null);
  const [words, setWords] = useState<{ for: string; text: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!memberId || !memberKey) return undefined;
      let live = true;
      const stillMine = beginGymJob(memberKey); // R-1132: the answer is kept only for this phone, account and gym
      void (async () => {
        const show = (a: Parameters<typeof planEndsInDays>[0]): void => {
          if (!live) return;
          const today = todayISO();
          const left = planEndsInDays(a, today);
          setWords(left != null && a?.ok && a.current ? { for: memberId, text: planEndsWords(a.current.endsOn, left) } : null);
        };
        const kept = await readKeptMembership(memberId);
        const fresh = kept != null && isFresh(kept.at, Date.now(), FRESH.gymFacts);
        if (fresh && planEndsInDays(kept.answer, todayISO()) == null) {
          show(null);
          return;
        }
        // An old copy (or none) is not shown; the gym's answer below decides.
        show(fresh ? kept.answer : null);
        if (!kept) return;
        // It ends soon by what the phone kept, or the copy is old: ask the gym again (a renewal at the desk ends the card).
        const r = await apiMembership(memberKey);
        if (!live) return;
        if (r.ok) {
          // TF-121: keep (and show) what the Gym tab card shows, never the server's raw answer over it (QA builds:
          // the made-up answer or a stand-in plan). No link, or another member's: the server's answer, as before.
          const link = useGymShop.getState().link;
          const answer = link && link.memberId === memberId ? membershipShown(r.data, link) : r.data;
          show(answer);
          void keepMembership(memberId, answer, { stillMine }).then(() => refreshGymReminders());
        } else if ('missing' in r) {
          show(null);
        }
        // Offline or slow: the kept answer stands.
      })();
      return () => {
        live = false;
      };
    }, [memberId, memberKey]),
  );

  const shows = words != null && words.for === memberId;
  useReportWant(shows, onWant);
  if (!shows || hidden) return null;
  return (
    <Pressable
      onPress={() => {
        // R-1159: "My gym", where the plan is, also when she used "Shop" before.
        requestGymSection('gym');
        router.push('/shop');
      }}
      accessibilityRole="button"
      accessibilityHint="Opens your gym's page with your plan"
      testID="plan-ends-card-button"
    >
      <Card style={{ gap: space.xs, borderLeftWidth: 3, borderLeftColor: color.warning }}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.ink }}>{words.text}</Text>
      </Card>
    </Pressable>
  );
}
