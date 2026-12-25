/**
 * R-1287 (design 3.6): the two guests inside Up next, the muscle tip and the easy-week offer. They are worked out while
 * the page is read. In time: part of the first picture. Late: at the next visit, so "Routines" never moves down under
 * the member's finger. After a change made on the tab (Add, Swap, Undo, another plan) the new answer shows at once.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { todayISO } from '@/lib/date';
import { reportCaught } from '@/lib/reportCaught';
import { readWithRetry } from '@/lib/retryRead';
import { useHeldValue } from '@/lib/useHeldValue';

import { getRoutineAnywhere, type Folder } from '../db/folderRepo';
import type { BalanceGroup } from '../engine/muscleBalance';
import { tipFor, tipSignature, type HeldTip } from '../lib/heldTip';
import { quietAdvice } from '../lib/quietAdvice';
import { quietGroups, useMuscleTips } from '../store/muscleTipsStore';
import { stalledLiftsInPlan } from './coachTargets';
import { muscleTipFor, type MuscleTip } from './muscleTips';
import type { TodayInfo } from './todayService';
import { upNextToday } from './upNextService';
import { getWorkoutFolders } from './workoutFolders';

/** One read round of the tab. `asked`: it was begun by a change on the tab, not by a visit. */
interface Round {
  visit: number;
  tick: number;
  firstTick: number;
}
interface Answer<T> {
  round: Round;
  asked: boolean;
  value: T;
}

export interface UpNextGuests {
  round: Round;
  tip: Answer<HeldTip | null> | null;
  stalled: Answer<number> | null;
  /** Both have answered in this round. */
  ready: boolean;
  /** For `workoutReads`. */
  tipAsk: () => (up: TodayInfo | null) => void;
  /** The member answered the tip: it goes at once. */
  tipDone: () => void;
}

/** The tip for the routine up next (never once it is done today), with the routines it is for. Never throws. */
export async function workOutTip(up: TodayInfo | null): Promise<HeldTip | null> {
  if (!up) return null;
  const next = upNextToday(up);
  if (next.status !== 'next' || !next.nextId) return null;
  try {
    const routine = await getRoutineAnywhere(next.nextId);
    if (!routine) return null;
    const sig = tipSignature(await getWorkoutFolders());
    const tip = await muscleTipFor(routine, todayISO());
    return tip && tip.routineId === next.nextId ? { routineId: next.nextId, sig, tip } : null;
  } catch (e) {
    console.warn('[ForgeErr] muscle tip: the routine could not be read', e);
    return null;
  }
}

/** `tick` goes up with each change made on the tab (it reads everything again). */
export function useUpNextGuests({ visit, tick }: { visit: number; tick: number }): UpNextGuests {
  const now = useRef<Round>({ visit, tick, firstTick: tick });
  if (now.current.visit !== visit) now.current = { visit, tick, firstTick: tick };
  else if (now.current.tick !== tick) now.current = { ...now.current, tick };
  const [tip, setTip] = useState<Answer<HeldTip | null> | null>(null);
  const [stalled, setStalled] = useState<Answer<number> | null>(null);

  const tipAsk = useCallback(() => {
    const round = now.current;
    return (up: TodayInfo | null): void => {
      workOutTip(up)
        .then((value) => {
          if (now.current === round) setTip({ round, asked: round.tick !== round.firstTick, value });
        })
        .catch((e: unknown) => console.warn('[ForgeErr] muscle tip', e));
    };
  }, []);
  const tipDone = useCallback(() => setTip({ round: now.current, asked: true, value: null }), []);

  useEffect(() => {
    if (visit === 0) return undefined;
    const round = now.current;
    let alive = true;
    const answer = (value: number): void => {
      if (alive) setStalled({ round, asked: round.tick !== round.firstTick, value });
    };
    readWithRetry(stalledLiftsInPlan, { wanted: () => alive })
      .then(answer)
      .catch((e: unknown) => {
        // The easy-week offer stays hidden, as before; now it leaves a trace.
        reportCaught('workout/stalled-lifts-read', e);
        answer(0);
      });
    return () => {
      alive = false;
    };
  }, [visit, tick]);

  return { round: now.current, tip, stalled, ready: tip?.round === now.current && stalled?.round === now.current, tipAsk, tipDone };
}

/** What is drawn. `open` = this visit's first picture is drawn; `nextId` = the routine up next on that picture. */
export function useShownGuests(
  g: UpNextGuests,
  o: { open: boolean; nextId: string | null; folders: Folder[] | undefined },
): { tip: MuscleTip | null; stalled: number } {
  const held = useHeldValue(g.tip?.value ?? null, { open: o.open, now: g.tip?.asked });
  const stalled = useHeldValue(g.stalled?.value ?? 0, { open: o.open, now: g.stalled?.asked });
  const read = useMemo(() => (o.folders ? tipSignature(o.folders) : null), [o.folders]);
  // Worked out in this very round, or the answer to a change on the tab is on its way: nothing to compare yet.
  const sure = g.tip != null && ((g.tip.round === g.round && g.tip.value === held) || g.tip.round.tick !== g.round.tick);
  const quiet = (group: BalanceGroup): boolean => {
    const prefs = useMuscleTips.getState();
    return !prefs.on || quietAdvice(quietGroups(prefs, todayISO())).groups.has(group);
  };
  return { tip: tipFor(held, { nextId: o.nextId, sig: sure && held ? held.sig : read, quiet }), stalled };
}
