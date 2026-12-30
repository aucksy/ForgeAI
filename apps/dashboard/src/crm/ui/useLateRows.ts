/**
 * R-1420 (TF-582): which of the six late rows the menu draws now, for the side menu (CrmApp.tsx) and the page More, and
 * the two numbers beside them. The rule and the reason: logic/lateRows.ts. A number comes when the server says it; its
 * row is already in its place, so nothing below it moves.
 */
import { useEffect, useMemo, useState } from 'react';

import { useAssistant } from '../assistant/useAssistant';
import { useAuth, useRole } from '../auth/AuthProvider';
import { useBranches } from '../branches/context';
import { useDemo } from '../demo/demoMode';
import { useWebPage } from '../gympage/pageState';
import { usePagesOpenState } from '../gympage/pagesOpen';
import { keepAnswers, lateRowShown, readKeptRows, saveKeptRows, type KeptRows, type LateAnswer, type LateAnswers, type LateRow } from '../logic/lateRows';
import { menuStore } from '../logic/navGroups';
import { memberMessagesMissing } from '../shop/memberMessagesApi';
import { questionsMissing } from '../shop/questionsApi';
import { useMemberMessageAnswered, useMemberMessageCount } from './MemberMessageParts';
import { useQuestionAnswered, useQuestionCount } from './QuestionParts';
import { useTrainerAccess } from './TrainerParts';

export interface LateRowsNow {
  shows: Readonly<Record<LateRow, boolean>>;
  /** Conversations waiting for a reply; undefined while not known. */
  talkWaiting: number | undefined;
  /** Members' questions waiting; undefined while not known. */
  questionsOpen: number | undefined;
}

/** A count's answer: a number is yes; an answer without a number is no (no such page, or not for this person). */
const counted = (count: number | null, answered: boolean): LateAnswer => (count !== null ? 'yes' : answered ? 'no' : 'unknown');

export function useLateRows(): LateRowsNow {
  const { session } = useAuth();
  const role = useRole();
  const owner = role === 'owner';
  const demo = useDemo() !== null;
  // A gym kept only in this browser has no server: every answer is a "no" at once.
  const online = Boolean(session?.online && session.ownerKey);
  const who = online && !demo && session ? `${session.gymId}:${session.person?.staffId ?? 'key'}:${role}` : null;

  const ai = useAssistant();
  const { multi, canOpenOthers, known: branchesKnown } = useBranches();
  const trainerAccess = useTrainerAccess();
  // The real answer, not the kept one: a person without the Trainer tick is never asked about.
  const trainer: LateAnswer = trainerAccess === 'unknown' ? 'unknown' : trainerAccess === 'no' ? 'no' : 'yes';
  const questions = useQuestionCount(trainer === 'yes');
  const questionsAnswered = useQuestionAnswered();
  const talk = useMemberMessageCount();
  const talkAnswered = useMemberMessageAnswered();
  const pagesOpen = usePagesOpenState();
  const webPage = useWebPage();

  const answers: LateAnswers = {
    assistant: ai.on ? 'yes' : ai.waiting ? 'unknown' : ai.unread ? 'unread' : 'no',
    branches: !owner || !online ? 'no' : multi && canOpenOthers ? 'yes' : branchesKnown ? 'no' : 'unknown',
    talk: !online || memberMessagesMissing() ? 'no' : counted(talk, talkAnswered),
    trainer,
    questions: trainer === 'no' || questionsMissing() ? 'no' : trainer === 'unknown' ? 'unknown' : counted(questions, questionsAnswered),
    webPage: !online || demo || pagesOpen === false ? 'no' : pagesOpen === undefined || webPage === undefined ? 'unknown' : webPage ? 'yes' : 'unread',
  };

  // What this device was told before, read once for this person and branch; newer answers go on top.
  const stored = useMemo<KeptRows>(() => (who ? readKeptRows(menuStore(), who) : {}), [who]);
  const [told, setTold] = useState<{ who: string | null; rows: KeptRows }>({ who: null, rows: {} });
  const kept = told.who === who ? told.rows : stored;
  const next = who ? keepAnswers(kept, answers) : kept;
  const news = next === kept ? null : JSON.stringify(next);
  useEffect(() => {
    if (!who || news === null) return;
    const rows = JSON.parse(news) as KeptRows;
    setTold({ who, rows });
    saveKeptRows(menuStore(), who, rows);
  }, [who, news]);

  const show = (row: LateRow): boolean => lateRowShown(row, answers[row], next, owner);
  return {
    shows: { assistant: show('assistant'), branches: show('branches'), talk: show('talk'), trainer: show('trainer'), questions: show('questions'), webPage: show('webPage') },
    talkWaiting: talk ?? undefined,
    questionsOpen: questions ?? undefined,
  };
}
