/**
 * other-forms-own-fields (R-1205): what a save of each of these forms sends: the newest record with only this person's
 * changes on top (logic/ownOverNewest.ts). Everything is compared as it is saved, never as it is typed. When there is
 * nothing to put the changes on (a new record, or one that is gone), the form is sent as it is and the gym's server
 * answers as before. `tried`: the form as earlier taps on Save sent it without an answer. PURE.
 */
import type { GymBrand, GymHours } from '@forgeai/theme';

import { draftFromBrand, saveArgs, type BrandDraft } from '../brand/brandLogic';
import { REMINDER_CASES, type ReminderSettings } from './autoReminders';
import { draftOfMeasure, measurePayload, type BodyMeasure, type MeasureDraft, type MeasurePayload } from './bodyMeasures';
import { draftFrom, machinesPayload, newOwnId, type MachineDraft, type MachineSetup, type SaveMachine } from './busyMachines';
import { challengePayload, draftFromChallenge, type Challenge, type ChallengeDraft, type ChallengePayload, type TypeLimits } from './challenges';
import { dietPayload, draftOfDiet, type DietDraft, type DietPayload, type DietPlan } from './dietPlans';
import { timingsPayload } from './gymTimings';
import { wodDraftOf, wodPayload, type GymWod, type WodDraft, type WodPayload } from './gymWod';
import { ownListOverNewest, ownMapOverNewest, ownOverNewest } from './ownOverNewest';
import type { TrainerProfile, WeekHours } from './trainerSchedule';
import type { AlertSettings } from './webPush';

/** Automatic reminders: the switch and the days of each reminder are two details. */
export function ownReminders(opened: ReminderSettings, mine: ReminderSettings, newest: ReminderSettings, tried: readonly ReminderSettings[] = []): ReminderSettings {
  const out = { ...newest };
  for (const { key } of REMINDER_CASES) out[key] = ownOverNewest(opened[key], mine[key], newest[key], { tried: tried.map((x) => x[key]) });
  return out;
}

/**
 * Gym timings: each weekday, each special day (by its date) and the note. With a problem, `form` is what the form shows
 * then, so the owner sees everything the problem is about.
 */
export function ownTimings(
  opened: GymHours | null,
  mine: GymHours,
  newest: GymHours | null,
  todayISO: string,
  tried: readonly GymHours[] = [],
): { payload: GymHours | null; problem: string | null; form: GymHours } {
  if (!opened || !newest) return { payload: mine, problem: null, form: mine };
  const saved = (h: GymHours) => timingsPayload(h, todayISO).payload ?? h;
  const was = saved(opened);
  const now = saved(newest);
  const note = (h: GymHours) => ({ note: h.note });
  const form: GymHours = {
    week: ownOverNewest(was.week, mine.week, now.week, { tried: tried.map((x) => x.week) }),
    special: ownListOverNewest(was.special, mine.special, now.special, (s) => s.date, tried.map((x) => x.special)),
    note: ownOverNewest(note(was), note(mine), note(now), { tried: tried.map(note) }).note,
  };
  return { ...timingsPayload(form, todayISO), form };
}

/** A diet plan: each box, the meals as one, and each member and each membership plan it goes to by itself. */
export function ownDiet(opened: DietDraft, mine: DietPayload, newest: DietPlan | null | undefined, tried: readonly DietPayload[] = []): DietPayload {
  const was = dietPayload(opened).payload;
  const now = newest && !newest.withdrawn ? dietPayload(draftOfDiet(newest)).payload : null;
  if (!was || !now) return mine;
  const ids = (pick: (p: DietPayload) => string[]) => ownListOverNewest(pick(was), pick(mine), pick(now), (id) => id, tried.map(pick));
  return { ...ownOverNewest(was, mine, now, { tried }), assign: { memberIds: ids((p) => p.assign.memberIds), planIds: ids((p) => p.assign.planIds) } };
}

/** A challenge that has not started: its name; the free days; what counts, the goal and the days as one. */
export function ownChallenge(
  opened: ChallengeDraft,
  mine: ChallengePayload,
  newest: Challenge | null | undefined,
  today: string,
  tried: readonly ChallengePayload[] = [],
  limits?: TypeLimits,
): ChallengePayload {
  const was = challengePayload(opened, today, { limits, savedStart: opened.startsOn }).payload;
  const now = newest ? challengePayload(draftFromChallenge(newest), today, { limits, savedStart: newest.startsOn }).payload : null;
  if (!was || !now) return mine;
  return ownOverNewest(was, mine, now, { together: [['measure', 'goal', 'startsOn', 'endsOn']], tried });
}

/** Branding: the two colours as one, the logo, the heading. */
export function ownBrand(opened: GymBrand | null, mine: BrandDraft, newest: GymBrand | null, tried: readonly BrandDraft[] = []): ReturnType<typeof saveArgs> {
  const args = (b: GymBrand | null) => saveArgs(draftFromBrand(b));
  return ownOverNewest(args(opened), saveArgs(mine), args(newest), { together: [['p_accent', 'p_bg']], tried: tried.map(saveArgs) });
}

/**
 * Busy machines: the switch, and each machine by its id. An id that another device gave to a different new machine is
 * not used twice; a new machine with the same name on both devices is one machine. With a problem, `form` is what the
 * form shows then, so the owner sees both machines the problem is about.
 */
export function ownMachines(
  opened: MachineSetup,
  mine: MachineDraft,
  newest: MachineSetup,
  tried: readonly MachineDraft[] = [],
): { enabled: boolean; payload: SaveMachine[] | null; problem: string | null; form: MachineDraft } {
  const { enabled } = ownOverNewest({ enabled: opened.enabled }, { enabled: mine.enabled }, { enabled: newest.enabled }, { tried: tried.map((x) => ({ enabled: x.enabled })) });
  const typed = machinesPayload(mine);
  const was = machinesPayload(draftFrom(opened)).payload;
  const now = machinesPayload(draftFrom(newest)).payload;
  if (!typed.payload || !was || !now) return { enabled, ...typed, form: mine };
  const asSaved = (list: readonly SaveMachine[]) => {
    const taken: { id: string }[] = [...now, ...list];
    return list.map((m) => {
      if (!m.own || was.some((x) => x.id === m.id)) return m;
      const twin = now.find((x) => x.own && !was.some((w) => w.id === x.id) && x.name.toLowerCase() === m.name.toLowerCase());
      if (twin) return { ...m, id: twin.id };
      if (!now.some((x) => x.id === m.id)) return m;
      const id = newOwnId(taken);
      taken.push({ id });
      return { ...m, id };
    });
  };
  const sent = tried.map((x) => asSaved(machinesPayload(x).payload ?? was));
  const form: MachineDraft = { enabled, counts: {}, own: [] };
  for (const m of ownListOverNewest(was, asSaved(typed.payload), now, (x) => x.id, sent)) {
    if (m.own) form.own.push({ id: m.id, name: m.name, units: String(m.units), ex: m.ex });
    else form.counts[m.id] = String(m.units);
  }
  return { enabled, ...machinesPayload(form), form };
}

/** What a trainer's page saves. */
export type TrainerPage = { teaches: string; hours: WeekHours };
/**
 * A trainer's page: "What they teach", and the hours as one. The form sets the same hours on every ticked day and says
 * so: when the hours it opened with differ from day to day, the form's hours are always this person's.
 */
export function ownTrainerPage(
  opened: Pick<TrainerProfile, 'teaches' | 'hours'>,
  mine: TrainerPage,
  newest: Pick<TrainerProfile, 'teaches' | 'hours'> | null | undefined,
  tried: readonly TrainerPage[] = [],
): TrainerPage {
  if (!newest) return mine;
  const page = (p: Pick<TrainerProfile, 'teaches' | 'hours'>): TrainerPage => ({ teaches: (p.teaches ?? '').trim().slice(0, 80), hours: p.hours });
  return ownOverNewest(page(opened), mine, page(newest), { tried });
}

/** One day's measurements: the day, the weight, the body fat, the note and each tape size. */
export function ownMeasure(opened: MeasureDraft, mine: MeasurePayload, newest: BodyMeasure | null | undefined, today: string, tried: readonly MeasurePayload[] = []): MeasurePayload {
  const was = measurePayload(opened, today).payload;
  const now = newest ? measurePayload(draftOfMeasure(newest), today).payload : null;
  if (!was || !now) return mine;
  const tape = (p: MeasurePayload) => p.tape as Record<string, number>;
  return { ...ownOverNewest(was, mine, now, { tried }), tape: ownMapOverNewest<number>(tape(was), tape(mine), tape(now), 0, tried.map(tape)) as MeasurePayload['tape'] };
}

/** The workout of a day, when that day already had one as the form opened: the workout as one, and the note. */
export function ownWod(opened: WodDraft, mine: WodPayload, newest: GymWod | null, tried: readonly WodPayload[] = []): WodPayload {
  const was = wodPayload(opened).payload;
  const now = newest ? wodPayload(wodDraftOf(newest)).payload : null;
  if (!was || !now || was.day !== mine.day || now.day !== mine.day) return mine;
  return ownOverNewest(was, mine, now, { together: [['name', 'dayType', 'exercises']], tried: tried.filter((x) => x.day === mine.day) });
}

/** When the gym's alerts come: how often, the time and the weekday. */
export type AlertTimes = Pick<AlertSettings, 'mode' | 'minute' | 'weekday'>;
export const alertTimes = (s: AlertTimes): AlertTimes => ({ mode: s.mode, minute: s.minute, weekday: s.weekday });
export function ownAlertTimes(opened: AlertTimes, mine: AlertTimes, newest: AlertTimes, tried: readonly AlertTimes[] = []): AlertTimes {
  return ownOverNewest(alertTimes(opened), alertTimes(mine), alertTimes(newest), { tried });
}
