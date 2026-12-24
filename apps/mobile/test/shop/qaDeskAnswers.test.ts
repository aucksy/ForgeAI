/**
 * join-one-journey task 6.7 (F475, F477): the test builds' made-up answers of the gym's desk (shop/membershipQa.ts),
 * which the phone flows uat-join-answer.yaml and ios-join-answer.yaml walk. A store build never sets, keeps or reads one.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: (fn: string) => ({
      abortSignal: async () => {
        h.calls.push(fn);
        return fn === 'member_relink' ? { data: { linked: false }, error: null, status: 200 } : { data: { error: 'NO_PHONE', gymName: 'Iron Temple' }, error: null, status: 200 };
      },
    }),
  }),
}));

import { apiAskDesk, apiDeskRead, apiMembership } from '@/shop/gymApi';
import { deskAskWaiting } from '@/shop/deskAskCard';
import { QA_DESK_NEXT_KEY, qaDeskStart, qaMembershipAnswer, resetQaDeskForTests, setQaDesk, startQaDesk } from '@/shop/membershipQa';

const kept = new Map<string, string>();
let opened = 0;
const store = async () => {
  opened += 1;
  return {
    getItem: async (k: string) => kept.get(k) ?? null,
    setItem: async (k: string, v: string) => void kept.set(k, v),
    removeItem: async (k: string) => void kept.delete(k),
  };
};
const settle = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  h.calls.length = 0;
  kept.clear();
  opened = 0;
  resetQaDeskForTests();
});

describe('the made-up answer of the desk (test builds)', () => {
  const rows = [
    ['sent', { ok: true, linked: false }, 'waiting'],
    ['in', { ok: true, linked: true }, 'in'],
    ['gone', { ok: false, problem: 'GONE' }, 'gone'],
    ['noanswer', { ok: false, problem: 'NO_ANSWER' }, 'noAnswer'],
    ['offline', { ok: false, problem: 'OFFLINE' }, 'offline'],
  ] as const;
  for (const [desk, ask, read] of rows) {
    it(`desk=${desk}: the ask, the read, and no server call`, async () => {
      setQaDesk({ desk }, true, store);
      expect(await apiAskDesk('key-a')).toEqual(ask);
      expect(await apiDeskRead('key-a')).toBe(read);
      expect(h.calls).toEqual([]);
    });
  }

  it('the Gym tab: her waiting request until the desk added her, then her plan; desk=off: the real answer', () => {
    for (const desk of ['sent', 'gone', 'noanswer', 'offline']) {
      setQaDesk({ desk }, true, store);
      expect(deskAskWaiting(qaMembershipAnswer('Iron Temple'))).toBe(true);
    }
    setQaDesk({ desk: 'in' }, true, store);
    const a = qaMembershipAnswer('Iron Temple');
    expect(a?.ok).toBe(true);
    setQaDesk({ desk: 'off' }, true, store);
    expect(qaMembershipAnswer('Iron Temple')).toBe(null);
  });

  it('a word that is not in the list changes nothing', async () => {
    setQaDesk({ desk: 'sent' }, true, store);
    setQaDesk({ desk: 'maybe', deskNext: 'maybe' }, true, store);
    await settle();
    expect(await apiDeskRead('key-a')).toBe('waiting');
    expect(kept.size).toBe(0);
  });
});

describe('deskNext: the answer from the next start of the app', () => {
  it('nothing changes in this run; the next start has it, also for a read that comes before the storage answered', async () => {
    setQaDesk({ desk: 'sent' }, true, store);
    setQaDesk({ deskNext: 'in' }, true, store);
    await settle();
    expect(await apiDeskRead('key-a')).toBe('waiting');
    expect(kept.get(QA_DESK_NEXT_KEY)).toBe('in');
    resetQaDeskForTests();
    startQaDesk(true, store);
    expect(await apiDeskRead('key-a')).toBe('in');
    expect(h.calls).toEqual([]);
  });

  it('the Gym tab card: the membership read waits for the kept answer', async () => {
    kept.set(QA_DESK_NEXT_KEY, 'sent');
    startQaDesk(true, store);
    await apiMembership('key-a');
    expect(deskAskWaiting(qaMembershipAnswer('Iron Temple'))).toBe(true);
  });

  it('a link of this run wins over the kept answer, and desk=off removes it', async () => {
    kept.set(QA_DESK_NEXT_KEY, 'gone');
    startQaDesk(true, store);
    setQaDesk({ desk: 'offline' }, true, store);
    expect(await apiDeskRead('key-a')).toBe('offline');
    setQaDesk({ desk: 'off' }, true, store);
    await settle();
    expect(kept.size).toBe(0);
  });
});

describe('a store build ignores all of it', () => {
  it('no link sets or keeps an answer, and a kept one is never read: every call goes to the server', async () => {
    kept.set(QA_DESK_NEXT_KEY, 'in');
    startQaDesk(false, store);
    expect(qaDeskStart()).toBe(null);
    for (const desk of ['sent', 'in', 'gone', 'noanswer', 'offline']) {
      setQaDesk({ desk, deskNext: desk }, false, store);
      expect(qaMembershipAnswer('Iron Temple')).toBe(null);
      h.calls.length = 0;
      await apiDeskRead('key-a');
      expect(h.calls).toEqual(['member_relink', 'member_membership']);
    }
    await settle();
    expect(opened).toBe(0);
    expect(kept.get(QA_DESK_NEXT_KEY)).toBe('in');
  });

  it('the app gives it the test switch of app.json only, on the link and at the start', () => {
    const src = (f: string) => readFileSync(path.resolve(__dirname, '../../src', f), 'utf8').replace(/\r\n/g, '\n');
    expect(src('plan/planSync.ts')).toContain('startQaDesk(isQaPlanBuild());');
    const page = src('app/qa-plan.tsx');
    const inBuild = page.slice(page.indexOf('if (applyQaPlan(p)) {'), page.indexOf('} else if (p.find && isQaJoinProofBuild())'));
    expect(inBuild).toContain('if (p.desk || p.deskNext) setQaDesk(p, true);');
    expect(page.split('setQaDesk(').length).toBe(2);
  });
});
