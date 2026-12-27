// R-1391 (D-90): after a change of branch, the credits of the branch he left never land on the branch he opened.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const waits = new Map<string, (w: unknown) => void>();
vi.mock('../../../src/crm/assistant/api', async (real) => ({
  ...(await real<typeof import('../../../src/crm/assistant/api')>()),
  aiWallet: (key: string) => new Promise((done) => waits.set(key, done)),
  aiQuestions: async () => null,
}));

import { assistantStateNow, noteBalance, refreshAssistantWallet, resetAssistantState } from '../../../src/crm/assistant/useAssistant';

const wallet = (balance: number) => ({ balance, freeLeft: 0 });

describe('the AI credits after a change of branch', () => {
  beforeEach(() => {
    waits.clear();
    resetAssistantState();
  });

  it('asks for the new branch too, while the old question still runs', async () => {
    const old = refreshAssistantWallet('branch-a');
    const now = refreshAssistantWallet('branch-b');
    expect([...waits.keys()]).toEqual(['branch-a', 'branch-b']);
    waits.get('branch-b')!(wallet(7));
    await now;
    expect(assistantStateNow()).toMatchObject({ key: 'branch-b', wallet: { balance: 7 }, asked: true });
    // The late answer of the branch he left changes nothing.
    waits.get('branch-a')!(wallet(40));
    await old;
    expect(assistantStateNow()).toMatchObject({ key: 'branch-b', wallet: { balance: 7 } });
  });

  it('a message of the old branch was paid after he opened the new one: the new branch keeps its own number', async () => {
    const now = refreshAssistantWallet('branch-b');
    waits.get('branch-b')!(wallet(84));
    await now;
    noteBalance('branch-a', 0);
    expect(assistantStateNow()).toMatchObject({ key: 'branch-b', wallet: { balance: 84 } });
    // Still works: its own payment shows at once.
    noteBalance('branch-b', 83);
    expect(assistantStateNow()).toMatchObject({ key: 'branch-b', wallet: { balance: 83 } });
  });

  it('still works: the same branch asks one time', async () => {
    const one = refreshAssistantWallet('branch-a');
    const two = refreshAssistantWallet('branch-a');
    expect(waits.size).toBe(1);
    waits.get('branch-a')!(wallet(12));
    await Promise.all([one, two]);
    expect(assistantStateNow()).toMatchObject({ key: 'branch-a', wallet: { balance: 12 } });
  });
});
