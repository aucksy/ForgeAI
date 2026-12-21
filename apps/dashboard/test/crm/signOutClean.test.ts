/**
 * R-850 slice 1 (21 Dec 2026): every sign-out on this browser clears the help questions (Sign out, a dead key or a
 * removed person, a lost shop key). The helper is tested, and a source-text check keeps every clearCloudGym() caller
 * calling it (the pattern of pushKeepAlive.test.ts).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { cleanOnSignOut } from '../../src/crm/logic/signOutClean';

const read = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');

class FakeStorage {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

/** The body of each function (const x = useCallback / a function) that calls clearCloudGym(). */
function callersOfClear(code: string): string[] {
  const out: string[] = [];
  let at = code.indexOf('clearCloudGym();');
  while (at >= 0) {
    const start = Math.max(code.lastIndexOf('useCallback(', at), code.lastIndexOf('function ', at));
    const end = code.indexOf('\n  }', at);
    out.push(code.slice(start, end));
    at = code.indexOf('clearCloudGym();', at + 1);
  }
  return out;
}

describe('R-850: sign-out clears the help questions', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Sign out: cleanOnSignOut empties the help keys in both browser stores', () => {
    const local = new FakeStorage();
    const session = new FakeStorage();
    local.setItem('mettleup_help_questions:g1:owner', '[]');
    local.setItem('mettleup_feedback_sender:g1:owner', 'abcdefgh-1234');
    local.setItem('forgeai.cloudGym.v1', '{}');
    session.setItem('mettleup_help_questions:demo:owner', '[]');
    vi.stubGlobal('localStorage', local);
    vi.stubGlobal('sessionStorage', session);
    cleanOnSignOut();
    expect([...local.m.keys()]).toEqual(['forgeai.cloudGym.v1']);
    expect([...session.m.keys()]).toEqual([]);
  });

  it('Sign out and "Dead key or removed person": signOut and lost both clean up after the offline copy', () => {
    const auth = read('auth/AuthProvider.tsx');
    const signOut = auth.slice(auth.indexOf('const signOut = useCallback'), auth.indexOf('const lost = useCallback'));
    expect(signOut).toMatch(/forgetOfflineCopy\(\);\s*\r?\n\s*cleanOnSignOut\(\);/);
    const lost = auth.slice(auth.indexOf('const lost = useCallback'));
    expect(lost.slice(0, lost.indexOf('\n  }, ['))).toMatch(/forgetOfflineCopy\(\);\s*\r?\n\s*cleanOnSignOut\(\);/);
  });

  it('every function that calls clearCloudGym() also calls cleanOnSignOut() (AuthProvider and ShopProvider)', () => {
    for (const file of ['auth/AuthProvider.tsx', 'shop/ShopProvider.tsx']) {
      const bodies = callersOfClear(read(file));
      expect(bodies.length, file).toBeGreaterThan(0);
      for (const b of bodies) expect(b, `${file}: ${b.slice(0, 60)}`).toContain('cleanOnSignOut();');
    }
  });

  it('still works: other tabs follow sign-out (the storage listener is unchanged)', () => {
    expect(read('auth/AuthProvider.tsx')).toContain('e.key === CLOUD_GYM_KEY');
  });
});
