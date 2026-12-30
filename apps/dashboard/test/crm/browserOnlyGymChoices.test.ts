/**
 * R-1000 (A-63, 12 Dec 2026) family guard: the owner's set-up ticks lived only in the browser that ticked them, so a
 * second laptop showed none. Every browser key the admin app keeps PER GYM (a key with the gym id in it) is listed
 * here with the reason it may stay in one browser. A new per-gym key fails this test until someone decides: keep it
 * with the gym on the server (like "Set up your gym", supabase 0155), or add it here with its reason.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));

const ALLOWED: Record<string, string> = {
  'forgeai.getStarted.': 'a copy only: the gym server keeps the choices too (R-1000, owner_save_setup_state)',
  'forgeai.feeAsks.': 'requests to pay that this device still has to close on the server, 30 days at most (a device fact, R-1199)',
  'forgeai.sendQueue.': 'which members this device already sent a message to (a device fact)',
  'forgeai.messageGroup.': 'who had no app in a group message sent from this device (member ids only); another device says to pick the group again (R-1253)',
  'forgeai.staffJobs.v1.': 'a copy only until 0079 is live: the typed job is then sent to the gym server (R-522)',
  'forgeai.messageLang.': 'the language this device last wrote member messages in; one for the whole gym was left out of R-1211 as a rare need',
  'forgeai.quickActions.': 'read only while the gym has no buttons of its own (R-1211)',
  'forgeai.todayFolds.v1.': 'which closed rows of Today this browser left open, for each role (a device fact, R-1415)',
  'mettleup.spotStep.v1.': 'a copy of the server answer about check-in by location, so the first steps do not jump (R-1424)',
  'mettleup.lastDownload.': 'when this device last downloaded the gym data (a device fact)',
};

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(f) ? [p] : [];
  });

/** Every `forgeai.x.${gymId}` / `mettleup.x.${...}` key written in the app's code: its fixed start. */
function perGymKeys(): Map<string, string> {
  const found = new Map<string, string>();
  for (const f of files(SRC)) {
    for (const m of readFileSync(f, 'utf8').matchAll(/`((?:forgeai|mettleup)[.\w-]*\.)\$\{[^}]*[gG]ym[^}]*\}/g)) found.set(m[1], f);
  }
  return found;
}

describe('per-gym choices kept only in one browser', () => {
  it('finds the keys at all (the search still works)', () => {
    expect(perGymKeys().has('forgeai.getStarted.')).toBe(true);
  });

  it('every per-gym browser key is either kept with the gym or named here with its reason', () => {
    const unknown = [...perGymKeys().entries()].filter(([k]) => !(k in ALLOWED)).map(([k, f]) => `${k} (${f})`);
    expect(unknown).toEqual([]);
  });

  it('a reason is a reason: none puts the choice off to a later card', () => {
    expect(Object.entries(ALLOWED).filter(([, why]) => /later card/i.test(why))).toEqual([]);
  });

  it('"Set up your gym" is sent to the gym server', () => {
    const card = readFileSync(join(SRC, 'crm/ui/GetStartedCard.tsx'), 'utf8');
    expect(card).toMatch(/saveSetupState\(/);
    expect(card).toMatch(/fetchSetupState\(/);
  });
});
