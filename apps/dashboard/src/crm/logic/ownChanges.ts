/**
 * owner-forms-own-fields (R-1204): a save sends only what this person changed. On Settings -> Gym details, a page that
 * stays open, a box nobody changed also shows the newest saved text. PURE: no screen and no clock here.
 */
import type { Plan, PlanDraft } from '../types';
import { cleanTrainer, isPtPlan } from './pt';
import { cleanUpiId } from './upiPay';

/**
 * The details of `now` that differ from `was`, both tidied as they are saved. `together`: details that mean something
 * only as one (3 and "months"): when one of them changed, all of them are in the answer. PURE.
 */
export function ownChanges<T extends object>(was: T, now: T, together: readonly (readonly (keyof T)[])[] = []): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(now) as (keyof T)[]) {
    const group = together.find((g) => g.includes(k)) ?? [k];
    if (group.some((g) => now[g] !== was[g])) out[k] = now[k];
  }
  return out;
}

// ---------------------------------------------------------------- Settings -> Gym details

/** The text boxes of Gym details. The phone and its WhatsApp switch are in logic/deskPhone.ts. */
const GYM_BOXES = ['name', 'address', 'gstin', 'upiId'] as const;
export type GymBox = (typeof GYM_BOXES)[number];
export type GymTexts = Record<GymBox, string>;
/**
 * The boxes this person changed: the text the box showed before (`was`) and the text in it (`now`). `tried`: the texts a
 * tap on "Save details" sent for this box and that got no "Saved." yet; each of them can still arrive at the gym.
 */
export type TypedGym = Partial<Record<GymBox, { was: string; now: string; tried?: readonly string[] }>>;

/** The text in each box: what was typed, else the newest saved text. `side` 'was': the text before it was changed. PURE. */
export function gymTexts(saved: GymTexts, typed: TypedGym, side: 'now' | 'was' = 'now'): GymTexts {
  const text = (k: GymBox) => typed[k]?.[side] ?? saved[k];
  return { name: text('name'), address: text('address'), gstin: text('gstin'), upiId: text('upiId') };
}

/**
 * `text` was typed in box `k`, which showed `shown`. Back to the text it had before = not changed, except when a text of
 * this box was sent and has no "Saved." yet (`tried`): then the box keeps what was typed. PURE.
 */
export function typeInGymBox(typed: TypedGym, k: GymBox, shown: string, text: string): TypedGym {
  const box = typed[k];
  const was = box?.was ?? shown;
  const out: TypedGym = { ...typed };
  if (text === was && !box?.tried) delete out[k];
  else out[k] = { ...box, was, now: text };
  return out;
}

/** A save of the texts `sent` starts: each changed box remembers what was sent for it. PURE. */
export function gymBoxesTried(typed: TypedGym, sent: GymTexts): TypedGym {
  const out: TypedGym = {};
  for (const k of GYM_BOXES) {
    const box = typed[k];
    if (box) out[k] = sent[k] === box.was ? box : { ...box, tried: [...(box.tried ?? []), sent[k]] };
  }
  return out;
}

/** After a save of the texts `sent`: a saved box follows the gym again; a text typed during the save stays. PURE. */
export function gymBoxesSaved(typed: TypedGym, sent: GymTexts): TypedGym {
  const out: TypedGym = {};
  for (const k of GYM_BOXES) {
    const box = typed[k];
    if (box && box.now !== sent[k]) out[k] = { was: sent[k], now: box.now };
  }
  return out;
}

function tidyGym(f: GymTexts) {
  return {
    name: f.name.trim(),
    address: f.address.trim() || null,
    gstin: f.gstin.trim().toUpperCase() || null,
    upiId: cleanUpiId(f.upiId),
  };
}

/**
 * The saved texts are new. A box whose text is the saved one now follows the gym again. When the saved text is one this
 * page sent before, and another text is in the box now, that other text is a change. A box with the text it had before
 * follows the gym too. PURE.
 */
export function gymBoxesLanded(typed: TypedGym, saved: GymTexts): TypedGym {
  const there = tidyGym(saved);
  const isSaved = (k: GymBox, text: string) => tidyGym({ ...saved, [k]: text })[k] === there[k];
  const out: TypedGym = {};
  for (const k of GYM_BOXES) {
    const box = typed[k];
    if (!box || isSaved(k, box.now)) continue;
    if (box.tried?.some((text) => isSaved(k, text))) out[k] = { was: saved[k], now: box.now };
    else if (box.now !== box.was) out[k] = box;
  }
  return out;
}

/** What "Save details" sends for the text boxes: only the ones this person changed. An extra space is no change. PURE. */
export function gymTextsPatch(saved: GymTexts, typed: TypedGym) {
  return ownChanges(tidyGym(gymTexts(saved, typed, 'was')), tidyGym(gymTexts(saved, typed)));
}

// ---------------------------------------------------------------- Plans -> Edit plan

/** The plan as its form shows it on opening, tidied as the form saves it. */
function planAsOpened(p: Plan): PlanDraft {
  const pt = isPtPlan(p);
  return {
    name: p.name.trim(),
    durationUnit: p.durationUnit,
    durationCount: p.durationCount,
    priceP: p.priceP,
    joiningFeeP: p.joiningFeeP,
    description: p.description?.trim() || null,
    active: p.active,
    sortOrder: p.sortOrder,
    ptSessions: pt ? (p.ptSessions ?? null) : null,
    trainer: pt ? cleanTrainer(p.trainer) : null,
  };
}

/**
 * What "Edit plan" sends: only what this person changed since the form opened (`opened`: the plan at that moment).
 * The number and the unit of the length go together. "PT plan" switched on or off takes the trainer with it. `tried`:
 * the details an earlier tap on "Save plan" sent from this open form; they are sent again, as the form shows them. PURE.
 */
export function planEditPatch(opened: Plan, now: PlanDraft, tried: readonly (keyof PlanDraft)[] = []): Partial<PlanDraft> {
  const was = planAsOpened(opened);
  const out = ownChanges(was, now, [['durationUnit', 'durationCount']]);
  if ((was.ptSessions === null) !== (now.ptSessions === null)) out.trainer = now.trainer;
  for (const k of tried) Object.assign(out, { [k]: now[k] });
  return out;
}
