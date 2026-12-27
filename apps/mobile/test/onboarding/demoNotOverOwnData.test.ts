/**
 * R-1346 (audit C-06): "Load demo data" empties the phone: workouts, routines, body weight, measurements, photos and the
 * member's own exercise pictures. The welcome's question named only the workouts, so the welcome does not offer the demo
 * at all while the phone holds anything of the member's own. A new person finds it where it always was.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { startButtons } from '@/onboarding/welcomeStart';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/cloud/sync', () => ({ maybeSync: async () => undefined }));

const screen = readFileSync(path.join(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');

describe('the welcome offers the demo to a new person only', () => {
  const each = [true, false].flatMap((phoneOn) => [true, false].map((googleShown) => ({ phoneOn, googleShown, others: true })));

  it('own data on the phone: no demo; every other way in stays', () => {
    for (const i of each) {
      const without = startButtons({ ...i, ownData: true });
      expect(without).not.toContain('demo');
      expect([...without, 'demo']).toEqual(startButtons({ ...i, ownData: false }));
    }
  });

  it('nothing of her own: the demo is the last way in, as before', () => {
    for (const i of each) expect(startButtons({ ...i, ownData: false }).at(-1)).toBe('demo');
  });

  it('the screen hides it until the phone was read, and reads again at the tap and at the answer', () => {
    expect(screen).toContain('const [ownData, setOwnData] = useState(true);');
    expect(screen.match(/await readOwnData\(\)/g)).toHaveLength(2);
    expect(screen).not.toContain('} deleted.`');
  });
});

describe('what counts as her own', () => {
  let db: RealDb;
  const own = async () => (await import('@/onboarding/db/dataActions')).holdsOwnData();
  beforeEach(async () => {
    db = await bootRealApp();
  });

  it('an empty phone holds nothing', async () => {
    expect(await own()).toBe(false);
  });

  it('body weight, a measurement or a routine, with 0 workouts, is enough', async () => {
    db.raw.run("INSERT INTO body_weight (id, date_iso, weight_kg) VALUES ('w1', '2026-12-01', 80)");
    expect(await own()).toBe(true);
    db.raw.run('DELETE FROM body_weight');
    expect(await own()).toBe(false);
    const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
    await createFolderWithRoutines('My week', [{ name: 'Day 1', dayType: 'full' as const, exercises: [] }], {});
    expect(await own()).toBe(true);
  });
});
