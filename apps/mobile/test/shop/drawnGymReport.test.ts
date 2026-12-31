/**
 * R-1300: "Send your report to the gym?" on the plan card, drawn for real (test/helpers/draw.ts). Before, only the words
 * were tested: no test drew the question, the state "said yes before, the sending failed", or the tap on "No".
 * The card and its calls are the app's own; the gym's server and the file maker are stand-ins. Made-up gym and member.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({
  agreed: false,
  /** Every call that reached the gym's server. */
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  /** How many times the phone made the file. */
  files: 0,
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/store/settingsStore', async () => ({ useSettings: await (await import('../helpers/draw')).storePart({ unitSystem: 'metric' }) }));
vi.mock('@/shop/gymReportMake', () => ({
  makeGymReport: async () => {
    srv.files += 1;
    return { csv: 'title,start_time\nPush,1', workouts: 1, sets: 1 };
  },
}));
vi.mock('@/cloud/client', () => {
  const request = (status: string): object => ({ id: 'r1', status, fromDay: '2025-11-03', agreed: srv.agreed });
  const handle = (fn: string, args: Record<string, unknown>): object => {
    srv.calls.push({ fn, args });
    if (fn === 'member_report_requests') return { ok: true, day: '2026-12-10', requests: [request('pending')] };
    if (fn === 'member_answer_report_request') return { ok: true, request: request(args.p_answer === 'no' ? 'declined' : 'pending') };
    return { ok: true, request: request('sent') };
  };
  return {
    getSupabase: () => ({
      auth: { getSession: async () => ({ data: { session: null }, error: null }) },
      rpc: (fn: string, args: Record<string, unknown>) => ({ abortSignal: async () => ({ data: handle(fn, args), error: null, status: 200 }) }),
    }),
  };
});

import { GymReportPanel } from '@/shop/GymReportPanel';
import type { GymLink } from '@/shop/types';

import { draw, phone, type Drawn } from '../helpers/draw';

const LINK = { gymId: 'g1', gymName: 'Iron Den', joinCode: 'IRONDE', memberId: 'm1', memberKey: 'k1', name: 'Asha', brand: null } as unknown as GymLink;
const TITLE = 'Send your report to the gym?';
const WHO = "Iron Den wants a copy of your workouts from 3 Nov 2025, the day you joined. The gym's owner and staff can open and download it for 30 days. Older workouts stay on your phone.";
const WHAT = "It has each workout's name, start, end, exercises, supersets and all your notes. For each set it has the kind, weight, reps, distance, time, effort, and the machine's speed, incline and level.";
const OWN = 'Want your own copy? Go to Settings and save all your workouts.';
const NOTHING_SENT = 'OK. Nothing was sent to the gym.';

let page: Drawn | null = null;
async function open(): Promise<Drawn> {
  page = draw(createElement(GymReportPanel, { link: LINK }));
  await page.settle();
  return page;
}
/** What the phone sent after it read the request. */
const sent = (): unknown[] => srv.calls.filter((c) => c.fn !== 'member_report_requests').map((c) => [c.fn, c.args.p_answer ?? null]);

beforeEach(() => {
  phone.reset();
  Object.assign(srv, { agreed: false, calls: [], files: 0 });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the gym asked for a report', () => {
  it('G1: both paragraphs stand above the two buttons', async () => {
    expect((await open()).words()).toEqual([TITLE, WHO, WHAT, 'Yes, send it', 'No', OWN]);
    expect(sent()).toEqual([]);
  });

  it('G1b: she said yes before and the sending failed: the same question, "Try again" and "No"', async () => {
    srv.agreed = true;
    const p = await open();
    expect(p.words()).toEqual([TITLE, WHO, WHAT, 'Try again', 'No', OWN]);
    await p.tap('Try again');
    expect(srv.files).toBe(1);
    expect(sent()).toEqual([['member_attach_report', null]]);
    expect(p.words()).toEqual(['Report sent to the gym.']);
  });

  it.each([
    ['at the first question', false],
    ['after a yes whose sending failed', true],
  ])('"No" %s: the gym hears "no", no file is made, and the page says so', async (_when, agreed) => {
    srv.agreed = agreed;
    const p = await open();
    await p.tap('No');
    expect(sent()).toEqual([['member_answer_report_request', 'no']]);
    expect(srv.files).toBe(0);
    expect(p.words()).toEqual([NOTHING_SENT]);
  });
});
