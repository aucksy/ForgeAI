/**
 * R-1136 (openspec alerts-and-changes-in-time, D14), QA builds only: mettleup://qa-gym-note?step=<n> stands in for a
 * gym that changes a workout plan or sends a message, so a cloud phone can prove what the member then sees. Every rule
 * after the gym's answer (the mark, the print, the save, the pop-up that goes) is the real one. Always for the gym that
 * this phone is in; a phone in no gym, another step or another build: nothing.
 *  - step=1: the gym sends "QA Plan" (one routine, "Push 1"). An arrival with no tap.
 *  - step=2: the trainer changed it (4 sets, and the Barbell Squat). Android gets the pop-up; an iPhone does what a tap does.
 *  - step=4: "QA Plan" changed once more, and the new "QA Extra" beside it. The pop-up again, and an arrival with no tap.
 *  - step=3: one unread gym message and one answered question to a trainer, both with their pop-up in the phone's list.
 */
import { Platform } from 'react-native';

import { gymSaidChanged } from '@/shop/gymFresh';
import { hasGymNoteStandIn } from '@/shop/gymNoteStandIn';
import { gymPlanFromRow, type GymPlan, type GymPlansAnswer } from '@/shop/gymPlans';
import { GYM_MESSAGE_KIND, GYM_MESSAGES_CHANNEL } from '@/shop/gymPopup';
import { useGymShop } from '@/shop/gymStore';
import type { InboxMessage } from '@/shop/inbox';
import { useGymInbox } from '@/shop/inboxStore';
import { ASK_REPLY_ROUTE, postPushInFront } from '@/shop/noticeAlertsRun';
import { NOTICE_ROUTE } from '@/shop/noticeAlerts';
import type { GymLink } from '@/shop/types';

import { setGymPlansAnswerForQa } from './gymPlansSync';

/** The id of the made-up message, question and pop-ups. */
export const QA_NOTE_ID = 'qa';

const row = (name: string, sets: number, primary: string) => ({ name, logType: 'weight_reps', sets, repMin: 8, repMax: 8, primary: [primary] });
const BENCH = (sets: number) => row('Barbell Bench Press', sets, 'chest');
const SQUAT = row('Barbell Squat', 3, 'quads');
const ROW = row('Barbell Row', 3, 'lats');

function plan(id: string, version: number, name: string, routine: string, dayType: string, exercises: object[]): GymPlan | null {
  return gymPlanFromRow({ id, version, name, byName: 'QA Trainer', routines: [{ name: routine, dayType, exercises }] });
}

/** What the gym answers from this step on; null = the step changes no plan. PURE. */
export function qaGymPlans(step: string | undefined, link: Pick<GymLink, 'gymId' | 'gymName'>): GymPlansAnswer | null {
  const plans =
    step === '1'
      ? [plan('qa-plan', 1, 'QA Plan', 'Push 1', 'push', [BENCH(3)])]
      : step === '2'
        ? [plan('qa-plan', 2, 'QA Plan', 'Push 1', 'push', [BENCH(4), SQUAT])]
        : step === '4'
          ? [plan('qa-plan', 4, 'QA Plan', 'Push 1', 'push', [BENCH(4), SQUAT, ROW]), plan('qa-extra', 3, 'QA Extra', 'Legs 1', 'legs', [SQUAT])]
          : null;
  if (!plans) return null;
  return { ok: true, gymId: link.gymId, gymName: link.gymName, plans: plans.filter((p): p is GymPlan => p !== null) };
}

function post(link: GymLink, identifier: string, body: string, data: Record<string, unknown>): void {
  void postPushInFront({
    identifier,
    title: link.gymName,
    body,
    data: { kind: GYM_MESSAGE_KIND, gymId: link.gymId, ...data },
    channelId: GYM_MESSAGES_CHANNEL,
  });
}

let stopKeeping: (() => void) | null = null;
/** The made-up message stays in Messages when the real gym answers with a list that does not have it, and the real gym never hears of it. */
function keepQaMessage(memberId: string, message: InboxMessage): void {
  stopKeeping?.();
  const keep = (): void => {
    const s = useGymInbox.getState();
    if (s.unsent.includes(message.id)) return s.confirmSeen([message.id]);
    if (s.memberId === memberId && s.messages.some((m) => m.id === message.id)) return;
    if (useGymShop.getState().link?.memberId === memberId) s.setList(memberId, [message, ...(s.memberId === memberId ? s.messages : [])]);
  };
  stopKeeping = useGymInbox.subscribe(keep);
  keep();
}

/** Does what the step says. 'workout' = open the Workout tab, as a tap on the pop-up does (iPhone, step 2). Never throws. */
export function applyQaGymNote(step: string | undefined, extra: unknown): 'back' | 'workout' {
  try {
    if (!hasGymNoteStandIn(extra)) return 'back';
    const link = useGymShop.getState().link;
    if (!link) {
      console.warn('[QA] gym note: this phone is in no gym');
      return 'back';
    }
    const planNote = { route: '/workout', push: 'workout_plan' };
    const said = { kind: GYM_MESSAGE_KIND, gymId: link.gymId, ...planNote };
    const answer = qaGymPlans(step, link);
    if (answer) {
      setGymPlansAnswerForQa(answer, extra);
      console.log(`[QA] gym note: step ${step}, ${answer.ok ? answer.plans.map((p) => p.name).join(' and ') : ''}`);
      if (step !== '1') post(link, 'gym-workout_plan-qa', 'Your gym changed your workout plan: QA Plan. Tap to see it on the Workout tab.', planNote);
      if (step === '2' && Platform.OS === 'ios') {
        gymSaidChanged(said, true);
        return 'workout';
      }
      if (step !== '2') gymSaidChanged(said, false);
      return 'back';
    }
    if (step === '3') {
      const at = Date.now();
      keepQaMessage(link.memberId, { id: QA_NOTE_ID, kind: 'announcement', title: 'QA gym news', body: 'New timings from Monday.', createdAt: new Date(at).toISOString(), seen: false });
      void import('@/shop/trainerSync')
        .then((m) =>
          m.setAskQuestionForQa(
            { id: QA_NOTE_ID, question: 'QA question to my trainer', trainer: null, askedAt: at - 60_000, answer: 'QA answer from my trainer', answeredBy: 'QA Trainer', answeredAt: at, withdrawn: false, open: false },
            extra,
          ),
        )
        .catch((e: unknown) => console.warn('[QA] gym note: the question', e));
      post(link, `gym-notice-${QA_NOTE_ID}`, 'QA gym news', { route: NOTICE_ROUTE, push: 'message', noticeId: QA_NOTE_ID });
      post(link, `trainer-reply-${QA_NOTE_ID}`, 'QA answer from my trainer', { route: ASK_REPLY_ROUTE, push: 'reply', noticeId: QA_NOTE_ID });
      console.log('[QA] gym note: step 3, a message and a reply');
    }
    return 'back';
  } catch (e) {
    console.warn('[QA] the gym note link could not be applied', e);
    return 'back';
  }
}
