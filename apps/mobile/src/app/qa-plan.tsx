/**
 * F56 MettleUp Plus device UAT link (R-461), QA builds only (the 'memberPlan' stand-in written into app.json by
 * qa-device.yml): mettleup://qa-plan?gate=1&day=26 turns the plan on for this phone and makes today day 26 of
 * the free month. Also: bought=monthly|yearly|lifetime|none, staff=<gym>, gym=<gym>&ends=YYYY-MM-DD&lock=1|0,
 * today=YYYY-MM-DD, reset=1 (memberPlan.qaPlanFrom); coach=cards (R-795: the coach chat with "Delete this?" cards, ai/qaCoach.ts); find=found|none|other|off (&findGym, &findCode) for "Find my gym" (other = F590, the message came from another number); slow=<ms>|off (R-1134: "Verify with WhatsApp" gets its real answer later); wa=down|down-desk|silent|silent-desk|well|lost|off (R-1403: what the server says about WhatsApp while a check waits, findGymApi.setQaWa); near=, nearanswer=, nearwait=, nearphone=, nearday= in a link of their own (R-1208: check-in by location, shop/nearCheckInQa.ts), with nearshow=1 the page stays open with the test line and "Measure now". Store and GitHub release builds ignore it. Goes straight
 * back to where the member was (a Redirect stacks a second copy of the tabs, R-336).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { applyQaCoach } from '@/ai/qaCoach';
import { PrimaryButton, Screen } from '@/components/ui';
import { applyQaPlan, isQaJoinProofBuild, isQaPlanBuild } from '@/plan/memberPlanStore';
import { useChat } from '@/store/chatStore';
import { setQaFind, setQaSlow, setQaWa } from '@/shop/findGymApi';
import { setQaDesk, setQaMembership } from '@/shop/membershipQa';
import { qaNearLine, setQaNear } from '@/shop/nearCheckInQa';
import { measureNearQa, nearGymAsked } from '@/shop/nearCheckInRun';
import { color, space, type } from '@/theme/tokens';
import { seedQaRoutines } from '@/tracker/services/qaRoutines';

export default function QaPlan() {
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string>>();
  const key = JSON.stringify(params);
  /** R-1208, nearshow=1: the page stays open. `busy` = the link or a look is at work. */
  const [near, setNear] = useState<{ busy: boolean; line: string | null } | null>(null);
  const goBack = useCallback((): void => {
    if (router.canGoBack()) router.back();
    else router.replace('/workout');
  }, [router]);
  useEffect(() => {
    const p: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(params)) p[k] = Array.isArray(v) ? v[0] : v;
    if (p.bought === 'none') p.bought = '';
    // R-1208: ends here, before the line below that prints the whole link: a typed place must never reach a log.
    if (Object.keys(params).some((k) => k.startsWith('near'))) {
      const stays = p.nearshow === '1' && isQaPlanBuild();
      if (stays) setNear({ busy: true, line: null });
      void setQaNear(p, isQaPlanBuild())
        .then((set) => (set ? nearGymAsked() : undefined))
        .finally(() => {
          if (stays) setNear({ busy: false, line: qaNearLine() });
        });
      if (!stays) goBack();
      return;
    }
    // R-795 G5: coach=cards opens the coach chat with "Delete this?" cards to photograph (QA builds only).
    if (p.coach === 'cards') {
      void applyQaCoach(p)
        .then(async (on) => {
          if (!on) return router.replace('/workout');
          await useChat.getState().load();
          console.log('[QA] coach delete cards written');
          router.replace('/coach');
        })
        .catch((e) => console.warn('[QA] coach delete cards not written', e));
      return;
    }
    // F438 lab (R-1103 #13): routines=N writes N real-looking routines for the Workout tab pictures (QA builds only).
    if (p.routines && isQaPlanBuild()) {
      void seedQaRoutines(Number(p.routines), Number(p.from ?? 0))
        .then((n) => console.log(`[QA] routines written: ${n}`))
        .catch((e) => console.warn('[QA] routines not written', e))
        .finally(() => router.replace('/workout'));
      return;
    }
    if (applyQaPlan(p)) {
      console.log(`[QA] member plan: ${key}`);
      // "Find my gym": a made-up answer for the next check (find=found|none|off).
      if (p.find) setQaFind(p);
      // R-1014: a made-up Gym tab answer (mship=declined|waiting|noplan|notlisted|off) for the decline phone tests.
      if (p.mship) setQaMembership(p, true);
      // R-1103, F475, F477: the gym's made-up answer to "Ask the desk to add me" (desk= now, deskNext= from the next start).
      if (p.desk || p.deskNext) setQaDesk(p, true);
    } else if (p.find && isQaJoinProofBuild()) {
      // R-1059: the 'joinProof' stand-in: only the made-up WhatsApp answer, no plan pages.
      setQaFind(p);
      console.log(`[QA] join proof: ${p.find}`);
    }
    // R-1134: a slow answer for the pictures between the tap and WhatsApp (0 outside a QA build).
    if (p.slow) console.log(`[QA] slow answer: ${setQaSlow(p.slow)} ms`);
    // R-1403: the made-up server while WhatsApp is down (nothing outside a QA build).
    setQaWa(p.wa);
    goBack();
    // `key` stands for params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, goBack, key]);
  if (!near) return null;
  const measure = async (): Promise<void> => {
    setNear({ busy: true, line: null });
    await measureNearQa();
    setNear({ busy: false, line: qaNearLine() });
  };
  return (
    <Screen title="Check-in test" onBack={goBack}>
      <View style={{ gap: space.lg }}>
        <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.ink }}>{near.busy ? 'Test build: please wait' : (near.line ?? 'Test build: no look yet')}</Text>
        {near.busy ? null : <PrimaryButton label="Measure now" onPress={() => void measure()} testID="qa-near-measure" />}
      </View>
    </Screen>
  );
}
