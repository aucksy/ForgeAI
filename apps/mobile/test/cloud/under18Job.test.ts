/**
 * R-630 slice A (No Gaps G3): the under-18 delete job. "Deleted" only after every needed part is confirmed; no
 * internet and no sign-in keep the job; a gym staff login is never deleted and never retried.
 */
import { describe, expect, it, vi } from 'vitest';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { eraseAnywayAsk, eraseWaitsForUnder18, gymDeleteOutcome, jobRunning, jobState, newJob, parseJob, stepJob, type JobDeps } from '@/cloud/under18Job';

const deps = (over: Partial<JobDeps> = {}): JobDeps => ({
  gymDelete: async () => 'done',
  accountDelete: async () => 'deleted',
  ...over,
});

describe('newJob and parseJob', () => {
  it('needs only the parts this phone has', () => {
    expect(newJob(true, false)).toEqual({ gym: 'todo', account: 'none', last: null });
    expect(newJob(false, true)).toEqual({ gym: 'none', account: 'todo', last: null });
  });
  it('reads back what it wrote, and a damaged value as nothing', () => {
    const j = { gym: 'done', account: 'todo', last: 'offline' } as const;
    expect(parseJob(JSON.stringify(j))).toEqual(j);
    expect(parseJob('{bad')).toBeNull();
    expect(parseJob('')).toBeNull();
  });
});

describe('stepJob', () => {
  it('both confirmed: Deleted', async () => {
    const j = await stepJob(newJob(true, true), deps());
    expect(j).toEqual({ gym: 'done', account: 'done', last: null });
    expect(jobState(j)).toBe('deleted');
  });

  it('no internet keeps the job and says so; never "deleted"', async () => {
    const j = await stepJob(newJob(true, true), deps({ gymDelete: async () => 'offline', accountDelete: async () => 'offline' }));
    expect(j.gym).toBe('todo');
    expect(j.account).toBe('todo');
    expect(jobState(j)).toBe('offline');
  });

  it('a remembered account with no sign-in asks to sign in once', async () => {
    const j = await stepJob(newJob(false, true), deps({ accountDelete: null }));
    expect(j.account).toBe('todo');
    expect(jobState(j)).toBe('signInNeeded');
  });

  it('half done is not done: the gym part waits while the account is gone', async () => {
    const j = await stepJob(newJob(true, true), deps({ gymDelete: async () => 'missing' }));
    expect(j).toEqual({ gym: 'todo', account: 'done', last: 'failed' });
    expect(jobState(j)).toBe('failed');
  });

  it('a staff login is kept and the job ends without claiming a delete', async () => {
    const j = await stepJob(newJob(false, true), deps({ accountDelete: async () => 'staff' }));
    expect(j.account).toBe('staff');
    expect(jobState(j)).toBe('staff');
  });

  it('a later try finishes only what is left', async () => {
    let gymCalls = 0;
    const first = await stepJob(newJob(true, true), deps({ gymDelete: async () => (gymCalls++, 'done'), accountDelete: async () => 'offline' }));
    const second = await stepJob(first, deps({ gymDelete: async () => (gymCalls++, 'done') }));
    expect(gymCalls).toBe(1);
    expect(jobState(second)).toBe('deleted');
  });

  // R-630 gap "BAD_KEY": the gym no longer knows this member key because the member left or the gym removed them.
  // Leaving fires the delete triggers (0037, 0038, 0050) and removing cascades, so nothing of theirs is left there.
  it('a member key the gym no longer knows counts as done, never as a failure for ever', () => {
    expect(gymDeleteOutcome({ ok: true, data: true })).toBe('done');
    expect(gymDeleteOutcome({ ok: false, error: { kind: 'BAD_KEY' } })).toBe('done');
    expect(gymDeleteOutcome({ ok: false, missing: true })).toBe('missing');
    expect(gymDeleteOutcome({ ok: false, error: { kind: 'offline' } })).toBe('offline');
    expect(gymDeleteOutcome({ ok: false, error: { kind: 'timeout' } })).toBe('offline');
    expect(gymDeleteOutcome({ ok: false, error: { kind: 'other' } })).toBe('failed');
  });

  it('a call that throws is a failure, not a crash', async () => {
    const j = await stepJob(newJob(true, false), deps({ gymDelete: async () => { throw new Error('x'); } }));
    expect(jobState(j)).toBe('failed');
  });
});

// R-630, fresh review 29 Nov 2026: the erase waited for the under-18 delete with no way out. When the server
// delete never finishes (0101 not live yet, or the member can never sign in again), the member could never erase
// this phone or load the demo. Now they are asked once, with the reason, and may go on.
describe('eraseAnywayAsk: the member is asked, never locked out', () => {
  const todoOffline = { gym: 'todo', account: 'done', last: 'offline' } as const;

  it('asks nothing when the delete is done or was never needed', () => {
    expect(eraseAnywayAsk(null, 'erase')).toBeNull();
    expect(eraseAnywayAsk({ gym: 'done', account: 'done', last: null }, 'erase')).toBeNull();
  });

  it('says why, what erasing now means, and where to ask later', () => {
    const ask = eraseAnywayAsk(todoOffline as never, 'erase');
    expect(ask).not.toBeNull();
    expect(ask?.title).toBe('Your saved copy is not deleted yet');
    expect(ask?.body).toContain('Waiting for internet to delete your saved copy.');
    expect(ask?.body).toContain('If you erase this phone now, the app stops trying, and MettleUp keeps that copy.');
    expect(ask?.body).toContain('contact@mettleup.fit');
    expect(ask?.confirmLabel).toBe('Erase anyway');
    expect(ask?.cancelLabel).toBe('Wait');
    // The status line shown when the member picks "Wait" is the one the card already shows.
    expect(ask?.waits).toBe(eraseWaitsForUnder18(todoOffline as never));
  });

  it('names the demo when the demo is loaded', () => {
    const ask = eraseAnywayAsk(todoOffline as never, 'demo');
    expect(ask?.body).toContain('If you load the demo now, the app stops trying');
    expect(ask?.confirmLabel).toBe('Load demo anyway');
  });

  it('Erase and Load demo both ask, and never stop with no way on', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'components', 'settings', 'DataCard.tsx'), 'utf8');
    expect(src.match(/under18AskFirst\('(erase|demo)'\)/g)?.sort()).toEqual(["under18AskFirst('demo')", "under18AskFirst('erase')"]);
    expect(src).toContain('eraseAnywayAsk(');
    expect(src).not.toMatch(/if \(waits\) \{\s*thud\(\);\s*setProblem\(waits\);\s*return;/);
  });
});

// R-630 G5 code review (29 Nov 2026), families E and F.
describe('a finished delete does not stop a new one (E), and "no gym" waits for the gym store (F)', () => {
  const read = (...p: string[]) => readFileSync(join(__dirname, '..', '..', 'src', ...p), 'utf8');

  it('jobRunning is true only while a part is still to do', () => {
    expect(jobRunning(null)).toBe(false);
    expect(jobRunning({ gym: 'done', account: 'done', last: null })).toBe(false);
    expect(jobRunning({ gym: 'none', account: 'staff', last: null })).toBe(false);
    expect(jobRunning({ gym: 'todo', account: 'done', last: 'offline' })).toBe(true);
    expect(jobRunning({ gym: 'done', account: 'todo', last: null })).toBe(true);
  });

  it('17, then 30, then 16: a finished job is replaced by a new one, and the age change asks again', () => {
    const run = read('cloud', 'under18Run.ts');
    expect(run).toContain('const job = had && jobRunning(had) ? had : newJob(');
    expect(run).not.toContain('const job = had ?? newJob(');
    const card = read('components', 'settings', 'ProfileCard.tsx');
    expect(card).toContain('ageNeedsAsk(r.write.profile?.age, jobRunning(await readUnder18Job()))');
    expect(card).not.toContain('(await readUnder18Job()) != null');
  });

  it('F153: the Gym feed leaves the phone, also when the gym cannot be told yet', async () => {
    const forgetFeed = vi.fn(async () => undefined);
    let saved = JSON.stringify(newJob(true, false));
    vi.doMock('@/db', () => ({ getMeta: async () => saved, setMeta: async (_: string, v: string) => void (saved = v) }));
    vi.doMock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => null }));
    vi.doMock('@/cloud/account', () => ({ hasLiveSignIn: async () => false, signOutAccount: async () => undefined }));
    vi.doMock('@/cloud/copyApi', () => ({ apiUnder18Delete: async () => null }));
    vi.doMock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }) } }));
    vi.doMock('@/shop/gymApi', () => ({ apiGymUnder18Delete: async () => ({ ok: false, error: { kind: 'offline' } }) }));
    vi.doMock('@/shop/feed/feedStore', () => ({ forgetFeed }));
    const { runUnder18Job } = await import('@/cloud/under18Run');
    await runUnder18Job({ memberKey: 'k' } as never);
    expect(parseJob(saved)?.gym).toBe('todo');
    await vi.waitFor(() => expect(forgetFeed).toHaveBeenCalledTimes(1));
  });

  it('no gym link counts as done only once the gym store has loaded; before that it tries again', () => {
    const run = read('cloud', 'under18Run.ts');
    expect(run).toContain('const gym = link ?? useGymShop.getState().link;');
    expect(run).toMatch(/if \(!gym\) \{[\s\S]{0,200}return useGymShop\.persist\.hasHydrated\(\) \? 'done' : 'offline';/);
    expect(run).toContain('apiGymUnder18Delete(gym.memberKey)');
    expect(run).not.toContain("if (!link) return 'done'");
  });
});
