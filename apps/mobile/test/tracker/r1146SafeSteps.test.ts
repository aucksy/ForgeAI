/**
 * R-1146: the steps of an exercise are safe in the order that they stand. These rules read EVERY exercise of the
 * library, so a new exercise with the same danger fails here before a member can read it.
 */
import { describe, expect, it } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';

type Entry = (typeof CATALOG)[number];
const all = (e: Entry): string => e.steps.join(' ');
/** The place in the whole text; -1 = not there. */
const at = (e: Entry, re: RegExp): number => all(e).search(re);
const keys = (list: readonly Entry[]): string[] => list.map((e) => e.key);
const bad = (list: readonly Entry[], ok: (e: Entry) => boolean): string[] => keys(list.filter((e) => !ok(e)));
/** The exercises that a rule must see. An empty answer = it sees them all. */
const missing = (list: readonly Entry[], want: string[]): string[] => want.filter((k) => !keys(list).includes(k));

const UNHOOK = /unhook|off the hooks/i;
const HOOK_BACK = /hook (it|the bar) back|bar back onto the hooks/i;
const STOPS = /safety stops/i;
const RACK_BACK = /put the bar back on the rack/i;
const HELP = /safety bars|spotter/i;

const NOT_ON_SHOULDERS = /bench_press|incline_barbell_press|seated_barbell_shoulder_press|jm_press|skull_crusher|hip_thrust|glute_bridge|_row$|deadlift|curl/;

/** On these four the bar hangs from straight or bent arms in front of the body: nobody lies or stands under it. */
const BAR_HANGS = ['smith_machine_deadlift', 'smith_machine_row', 'smith_machine_shrug', 'smith_machine_upright_row'];

describe('R-1146: safe exercise steps', () => {
  const smith = CATALOG.filter((e) => /^smith_machine_/.test(e.key));

  it('each Smith machine exercise hooks the bar back, after it was unhooked', () => {
    expect(smith.length).toBeGreaterThanOrEqual(13);
    expect(bad(smith, (e) => at(e, HOOK_BACK) > at(e, UNHOOK) && at(e, UNHOOK) >= 0)).toEqual([]);
  });

  it('each Smith machine exercise with the bar over or on the body sets the safety stops first', () => {
    const over = smith.filter((e) => !BAR_HANGS.includes(e.key));
    expect(over.length).toBeGreaterThanOrEqual(9);
    expect(bad(over, (e) => at(e, STOPS) >= 0 && at(e, STOPS) < at(e, UNHOOK))).toEqual([]);
  });

  it('a safety lock that a step opens is closed again before the member gets out', () => {
    const OPEN = /(release|unlock|open) (the (safety|lock)|them|it)\b/i;
    const CLOSE = /lock the safety|put the (safety lever|lock) back/i;
    const locks = CATALOG.filter((e) => OPEN.test(all(e)) && /safety|lock|lever/i.test(all(e)));
    expect(
      missing(locks, ['belt_squat', 'hack_squat', 'leg_press', 'leg_press_calf_raise', 'reverse_hack_squat', 'seated_calf_raise', 'single_leg_press']),
    ).toEqual([]);
    expect(bad(locks, (e) => at(e, CLOSE) > at(e, OPEN))).toEqual([]);
  });

  it('a barbell on the shoulders comes from a rack or has safety bars, and goes back', () => {
    // Lying and seated presses have their own rule below; in a hip thrust the member's back, not the bar, is on the bench.
    const onBody = CATALOG.filter(
      (e) => e.equipment === 'barbell' && /\b(bar|barbell)\b[^.]*\b(your (upper )?back|front of your shoulders|your upper chest)\b|rest it on your upper (back|chest)/i.test(all(e)) && !NOT_ON_SHOULDERS.test(e.key),
    );
    expect(missing(onBody, [
      'barbell_back_squat', 'barbell_bulgarian_split_squat', 'barbell_calf_raise', 'barbell_lunge', 'barbell_reverse_lunge',
      'barbell_step_up', 'barbell_sumo_squat', 'box_squat', 'front_squat', 'good_morning', 'overhead_press', 'pause_squat', 'push_press',
    ])).toEqual([]);
    expect(bad(onBody, (e) => /safety bars|from a rack/i.test(all(e)) && at(e, RACK_BACK) > at(e, /safety bars|from a rack/i))).toEqual([]);
  });

  it('a barbell over the face or the neck: safety bars, a spotter or a light start in step 1, and help is named', () => {
    // Each barbell press is in, also a new one, but the presses that a standing member does. Those have the rule above.
    const STANDING = ['landmine_press', 'overhead_press', 'push_press'];
    const over = CATALOG.filter(
      (e) => e.equipment === 'barbell' && /press|skull_crusher|pullover|overhead_extension/.test(e.key) && !STANDING.includes(e.key),
    );
    expect(over.length).toBeGreaterThanOrEqual(14);
    expect(bad(over, (e) => HELP.test(all(e)) && (HELP.test(e.steps[0]) || /start light/i.test(e.steps[0])))).toEqual([]);
    const press = over.filter((e) => /press/.test(e.key));
    expect(bad(press, (e) => HELP.test(e.steps[0]))).toEqual([]);
  });

  it('no step changes legs while a loose bar or plate is still on the member', () => {
    const PARKED = /hook the bar back|put the bar back|lock the safety/i;
    const legs = CATALOG.filter((e) => (e.equipment === 'barbell' || e.equipment === 'machine') && /split_squat|single_leg_press/.test(e.key));
    expect(legs.length).toBeGreaterThanOrEqual(3);
    expect(bad(legs, (e) => at(e, PARKED) >= 0 && at(e, PARKED) < at(e, /(change|switch) (your )?legs/i))).toEqual([]);
  });

  it('an assisted machine and a band say how to get off, and a step-up lowers the other foot first', () => {
    const assisted = CATALOG.filter((e) => e.type === 'assisted');
    expect(assisted.length).toBeGreaterThanOrEqual(4);
    expect(bad(assisted, (e) => /to finish/i.test(all(e)))).toEqual([]);
    const steps = CATALOG.filter((e) => /_step_up$/.test(e.key));
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(bad(steps, (e) => /lower your other foot/i.test(all(e)) && !/same leg/i.test(all(e)))).toEqual([]);
  });

  it('a machine that moves by itself stops before the member steps off', () => {
    const moving = CATALOG.filter((e) => /treadmill|elliptical|stair_climber/.test(e.key));
    expect(moving.length).toBeGreaterThanOrEqual(4);
    expect(bad(moving, (e) => /wait for the \w+ to stop before/i.test(e.steps[e.steps.length - 1]))).toEqual([]);
  });

  it('a member with a weight on a belt gets a foot support back before the end, and holds nothing between the feet', () => {
    const belt = CATALOG.filter((e) => /^weighted_(pull_up|chin_up|dip)$/.test(e.key));
    expect(belt.length).toBe(3);
    expect(bad(belt, (e) => /back onto the box|feet on the steps/i.test(e.steps[e.steps.length - 1]))).toEqual([]);
    expect(bad(CATALOG, (e) => !/between your feet/i.test(all(e)) || !/box/i.test(all(e)))).toEqual([]);
  });
});
