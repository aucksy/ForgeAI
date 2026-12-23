/**
 * join-one-journey (review of group B, repair d): the questions of one tap (the 18+ tick, the age, the open orders) run in
 * order, and a page that has closed meanwhile stops them: no next question, no words, no join.
 */
import { describe, expect, it } from 'vitest';

import { tapQuestions, type TapQuestion } from '@/onboarding/tapQuestions';

/** A question that notes its turn, and what happens on the phone while it is asked. */
const make = (log: string[]) => (name: string, answer: string | null, meanwhile?: () => void): TapQuestion => async () => {
  log.push(name);
  await Promise.resolve();
  meanwhile?.();
  return answer;
};

describe('tapQuestions', () => {
  it('asks in order, one after the other, and goes on when nothing stands in the way', async () => {
    const log: string[] = [];
    const q = make(log);
    const slow: TapQuestion = async () => {
      log.push('tick');
      await new Promise((r) => setTimeout(r, 5));
      log.push('tick answered');
      return null;
    };
    expect(await tapQuestions(() => false, [slow, q('age', null), () => null])).toEqual({ kind: 'go' });
    expect(log).toEqual(['tick', 'tick answered', 'age']);
  });
  it('the first words stop the tap, and no later question is asked', async () => {
    const log: string[] = [];
    const q = make(log);
    expect(await tapQuestions(() => false, [q('tick', null), q('age', 'You need to be 18.'), q('orders', null)])).toEqual({ kind: 'words', words: 'You need to be 18.' });
    expect(log).toEqual(['tick', 'age']);
  });
  it('the page closes during a question: it stops right there, also when that question has words, and also after the last', async () => {
    for (const [at, answer] of [[0, null], [1, 'words'], [2, null]] as const) {
      const log: string[] = [];
      const q = make(log);
      let closed = false;
      const ask = ['a', 'b', 'c'].map((n, i) => q(n, i === at ? answer : null, i === at ? () => void (closed = true) : undefined));
      expect(await tapQuestions(() => closed, ask)).toEqual({ kind: 'closed' });
      expect(log).toEqual(['a', 'b', 'c'].slice(0, at + 1));
    }
  });
  it('no question at all: go on; a page that is closed before the first: nothing is asked', async () => {
    expect(await tapQuestions(() => false, [])).toEqual({ kind: 'go' });
    const log: string[] = [];
    expect(await tapQuestions(() => true, [make(log)('tick', null)])).toEqual({ kind: 'closed' });
    expect(log).toEqual([]);
  });
  it('a question that fails: the tap gets the failure, as before', async () => {
    let said = '';
    await tapQuestions(() => false, [() => Promise.reject(new Error('no storage'))]).catch((e: Error) => (said = e.message));
    expect(said).toBe('no storage');
  });
});
