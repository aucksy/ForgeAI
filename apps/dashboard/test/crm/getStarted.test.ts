/** Launch I5: the five first steps tick themselves from the records where they can. */
import { describe, expect, it } from 'vitest';

import { PHONE_PATH, getStartedSteps, isAlsoPath, nextStepAfter, onlineDone, stepForPath, stepsLine } from '../../src/crm/logic/getStarted';

const m = (archived = false, appUserId: string | null = null) => ({ archived, appUserId }) as never;

describe('Get started (I5)', () => {
  it('an empty gym: nothing done, in the order an owner needs', () => {
    const steps = getStartedSteps({ plans: [], members: [] }, new Set());
    expect(steps.map((s) => s.key)).toEqual(['plans', 'members', 'brand', 'phone', 'staff', 'timings', 'poster', 'app']);
    expect(stepsLine(steps)).toBe('0 of 8 done');
  });

  it('plans, members and the app tick from the records; staff and poster only when ticked', () => {
    const steps = getStartedSteps({ plans: [{ active: true } as never], members: [m(), m(false, 'u1')] }, new Set(['staff']));
    expect(steps.filter((s) => s.done).map((s) => s.key)).toEqual(['plans', 'members', 'staff', 'app']);
  });

  it('logo and colours: ticked by the owner or the Branding screen, opens Branding', () => {
    const brand = getStartedSteps({ plans: [], members: [] }, new Set(['brand'])).find((s) => s.key === 'brand')!;
    expect(brand).toMatchObject({ done: true, manual: true, path: '/settings/branding' });
  });

  it('a stopped plan or an archived member does not count', () => {
    const steps = getStartedSteps({ plans: [{ active: false } as never], members: [m(true, 'u1')] }, new Set());
    expect(stepsLine(steps)).toBe('0 of 8 done');
  });

  it('UAT 1 Nov 2026: members opens Members, the poster step opens the CHECK-IN poster, not the join poster', () => {
    const steps = getStartedSteps({ plans: [], members: [] }, new Set());
    const by = (k: string) => steps.find((s) => s.key === k)!;
    expect(by('members').path).toBe('/members');
    expect(by('poster').path).toBe('/attendance/qr');
    expect(by('app').path).toBe('/settings/invite');
  });

  it('UAT 1 Nov 2026: every hint is a whole sentence', () => {
    for (const s of getStartedSteps({ plans: [], members: [] }, new Set())) expect(s.hint).toMatch(/^[A-Z].*\.$/);
  });

  it('R-571: one journey "Let people find and join your gym online" for an online gym; none without one (the demo)', () => {
    const none = { plans: [], members: [] };
    expect(getStartedSteps(none, new Set()).some((s) => s.key === 'online')).toBe(false);
    const base = { pagePart: true, published: false, takenDown: false, pageNotNow: false, linkShared: false };
    const steps = getStartedSteps(none, new Set(), base);
    expect(steps.map((s) => s.key)).toEqual(['plans', 'members', 'brand', 'phone', 'staff', 'timings', 'online', 'poster', 'app']);
    expect(stepsLine(steps)).toBe('0 of 9 done');
    const step = steps.find((s) => s.key === 'online')!;
    expect(step).toMatchObject({ title: 'Let people find and join your gym online', path: '/setup/online', manual: false, done: false });
    expect(step.hint).toMatch(/^[A-Z].*\.$/);
    expect(step.hint).not.toMatch(/\bAI\b/);
    // Plans and timings say the page shows them only while the page part is here.
    expect(steps.find((s) => s.key === 'plans')!.hint).toMatch(/web page/);
    expect(steps.find((s) => s.key === 'timings')!.hint).toMatch(/web page/);
    // Gym web pages off (or HQ switched this gym's page off): the same step, about the join link only.
    const join = getStartedSteps(none, new Set(), { ...base, pagePart: false });
    const j = join.find((s) => s.key === 'online')!;
    expect(j.title).toBe('Let people join your gym online');
    expect(j.hint).not.toMatch(/web page/);
    for (const s of join) expect(s.hint).not.toMatch(/web page/);
  });

  it('R-571: done when the page is published, or after "Not now" and sharing the link', () => {
    const base = { pagePart: true, published: false, takenDown: false, pageNotNow: false, linkShared: false };
    expect(onlineDone(base)).toBe(false);
    expect(onlineDone({ ...base, published: true })).toBe(true);
    expect(onlineDone({ ...base, linkShared: true })).toBe(false);
    expect(onlineDone({ ...base, pageNotNow: true })).toBe(false);
    expect(onlineDone({ ...base, pageNotNow: true, linkShared: true })).toBe(true);
    // Taken down by MettleUp, or no page part: sharing the join link is the step.
    expect(onlineDone({ ...base, takenDown: true, linkShared: true })).toBe(true);
    expect(onlineDone({ ...base, pagePart: false })).toBe(false);
    expect(onlineDone({ ...base, pagePart: false, linkShared: true })).toBe(true);
  });

  it('R-571: the screens the journey sends the owner to offer "Back to" it (exact paths only)', () => {
    const steps = getStartedSteps({ plans: [], members: [] }, new Set(), { pagePart: true, published: false, takenDown: false, pageNotNow: false, linkShared: false });
    const online = steps.find((s) => s.key === 'online')!;
    for (const p of ['/settings/web-page', '/settings/payments', '/settings']) {
      expect(stepForPath(steps, p)?.key).toBe('online');
      expect(isAlsoPath(online, p)).toBe(true);
    }
    expect(stepForPath(steps, '/setup/online')?.key).toBe('online');
    expect(isAlsoPath(online, '/setup/online')).toBe(false);
    // Other Settings screens keep their own step (or none).
    expect(stepForPath(steps, '/settings/invite')?.key).toBe('app');
    expect(stepForPath(steps, '/settings/branding')?.key).toBe('brand');
    expect(stepForPath(steps, '/settings/machines')).toBeNull();
  });

  describe('R-1424: "Let members check in by location"', () => {
    const online = { pagePart: true, published: false, takenDown: false, pageNotNow: false, linkShared: false };
    const none = { plans: [], members: [] };
    const withSpot = (saved: boolean, skipped: boolean) => getStartedSteps(none, new Set(), online, { saved, skipped });
    const step = (saved: boolean, skipped: boolean) => withSpot(saved, skipped).find((s) => s.key === 'location')!;

    it('S1: stands before the check-in poster, on its own screen, and is never ticked by "Mark done"', () => {
      const steps = withSpot(false, false);
      expect(steps.map((s) => s.key)).toEqual(['plans', 'members', 'brand', 'phone', 'staff', 'timings', 'online', 'location', 'poster', 'app']);
      expect(stepsLine(steps)).toBe('0 of 10 done');
      expect(step(false, false)).toMatchObject({
        title: 'Let members check in by location',
        hint: 'When a member works out at your gym and saves the workout in the MettleUp app, MettleUp marks their attendance. They allow location once.',
        path: '/setup/location',
        done: false,
        manual: false,
      });
      expect(stepForPath(steps, '/setup/location')?.key).toBe('location');
      expect(nextStepAfter(steps, 'location')?.key).toBe('poster');
    });

    it('S3, S8, S9: a saved spot or a skip ticks it; only a skip without a spot says so', () => {
      expect(step(true, false).done).toBe(true);
      expect(step(false, true)).toMatchObject({ done: true, hint: 'You skipped this step. You can turn it on at any time.' });
      expect(step(true, true)).toMatchObject({ done: true, hint: step(true, false).hint });
      expect(step(true, true).hint).not.toMatch(/skipped/);
    });

    it('S5: no such step for a gym with branches, or a server without the calls', () => {
      expect(getStartedSteps(none, new Set(['location']), online, null).some((s) => s.key === 'location')).toBe(false);
    });

    it('S4: the 9 older steps are done, and this one is left', () => {
      const steps = getStartedSteps(
        { plans: [{ active: true } as never], members: [m(false, 'u1')], gym: { phone: '9876543210' } },
        new Set(['brand', 'staff', 'timings', 'poster']),
        { ...online, published: true },
        { saved: false, skipped: false },
      );
      expect(stepsLine(steps)).toBe('9 of 10 done');
      expect(steps.filter((s) => !s.done).map((s) => s.key)).toEqual(['location']);
    });
  });

  it('R-525: gym timings ticks itself (never by hand), opens Gym timings; no hint names the web page while it is hidden', () => {
    const steps = getStartedSteps({ plans: [], members: [] }, new Set());
    expect(steps.find((s) => s.key === 'timings')).toMatchObject({ done: false, manual: false, path: '/settings/timings', title: 'Set your gym timings' });
    expect(getStartedSteps({ plans: [], members: [] }, new Set(['timings'])).find((s) => s.key === 'timings')!.done).toBe(true);
    for (const s of steps) expect(s.hint).not.toMatch(/web page/);
  });

  describe('R-950: "Add your gym’s phone number"', () => {
    const online = { pagePart: true, published: false, takenDown: false, pageNotNow: false, linkShared: false };
    const withPhone = (phone: string | null) => getStartedSteps({ plans: [], members: [], gym: { phone } }, new Set(), online);

    it('sits after the logo and before staff, with the approved words, on its own screen, ticking itself', () => {
      const steps = withPhone(null);
      const at = steps.findIndex((s) => s.key === 'phone');
      expect(steps[at - 1]!.key).toBe('brand');
      expect(steps[at + 1]!.key).toBe('staff');
      expect(steps[at]).toMatchObject({
        title: 'Add your gym’s phone number',
        hint: 'People who are not on your member list use it to reach you.',
        path: '/setup/phone',
        manual: false,
        done: false,
      });
      // It cannot be ticked by hand: a tick in the browser's list changes nothing.
      expect(getStartedSteps({ plans: [], members: [] }, new Set(['phone'])).find((s) => s.key === 'phone')!.done).toBe(false);
    });

    it('is done once a number the member app can dial is saved; a number the server would not hand out is not', () => {
      const done = (phone: string | null) => withPhone(phone).find((s) => s.key === 'phone')!.done;
      expect(done('9876543210')).toBe(true);
      expect(done('+91 98765 43210')).toBe(true);
      expect(done('022 2345 6789')).toBe(true);
      expect(done(null)).toBe(false);
      expect(done('')).toBe(false);
      expect(done('0141 1234')).toBe(false);
      expect(done('12345')).toBe(false);
    });

    // G2 (9 Dec 2026), the setup-step path clash: two steps must never lead to the same screen, and no step's screen
    // may sit under another's (stepForPath matches a path or anything under it), or "Next step" and "Back to" point
    // at the wrong step. A phone step on /settings would have taken the journey's /settings and every /settings/<page>.
    it('every step has its own key and its own screen; none is another step\'s screen or under it', () => {
      const location = getStartedSteps({ plans: [], members: [], gym: { phone: null } }, new Set(), online, { saved: false, skipped: false });
      for (const steps of [withPhone(null), location, getStartedSteps({ plans: [], members: [] }, new Set())]) {
        const keys = steps.map((s) => s.key);
        expect(new Set(keys).size).toBe(keys.length);
        for (const a of steps) {
          for (const b of steps) {
            if (a === b) continue;
            expect(a.path, `${a.key} vs ${b.key}`).not.toBe(b.path);
            expect(a.path.startsWith(`${b.path}/`), `${a.key} under ${b.key}`).toBe(false);
            expect(b.alsoPaths ?? [], `${a.key} is ${b.key}'s other screen`).not.toContain(a.path);
          }
          // Each step's own screen finds that step, and no other.
          expect(stepForPath(steps, a.path)?.key).toBe(a.key);
        }
      }
    });

    it('the journey keeps Settings as its other screen; the Settings pages keep their own steps', () => {
      const steps = withPhone(null);
      expect(PHONE_PATH).toBe('/setup/phone');
      expect(stepForPath(steps, '/setup/phone')?.key).toBe('phone');
      expect(stepForPath(steps, '/settings')?.key).toBe('online');
      expect(stepForPath(steps, '/settings/people')?.key).toBe('staff');
      expect(stepForPath(steps, '/settings/timings')?.key).toBe('timings');
      expect(stepForPath(steps, '/setup/online')?.key).toBe('online');
      // From the logo, the next step is the phone; from the phone, staff.
      expect(nextStepAfter(steps, 'brand')?.key).toBe('phone');
      expect(nextStepAfter(steps, 'phone')?.key).toBe('staff');
    });
  });
});
