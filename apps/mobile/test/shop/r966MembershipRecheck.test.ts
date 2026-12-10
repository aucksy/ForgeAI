/**
 * R-966 (F359; owner's test 10 Dec 2026): after the desk added her and sold a plan, the Gym tab kept saying "Verify
 * with WhatsApp", also after pulling down. The membership card (and R-950's relink try) now re-reads on every pull and
 * when the app comes back from the background while the Gym tab is open; only the newest read is drawn.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { FOREGROUND_RECHECK_MS, newestOnly, watchComeBack, type AppStateLike } from '@/shop/membershipRecheck';

function fakeAppState(start = 'active') {
  let cb: ((s: string) => void) | null = null;
  const st: AppStateLike & { go: (s: string) => void; removed: boolean } = {
    currentState: start,
    removed: false,
    addEventListener: (_e, f) => {
      cb = f;
      return {
        remove: () => {
          st.removed = true;
          cb = null;
        },
      };
    },
    go: (s) => {
      st.currentState = s;
      cb?.(s);
    },
  };
  return st;
}

describe('R-966 the Gym tab re-checks when the app comes back', () => {
  it('back from the background (WhatsApp, home screen): one re-read', () => {
    const st = fakeAppState();
    let t = 1_000_000;
    let n = 0;
    watchComeBack(st, () => (n += 1), () => t);
    st.go('background');
    st.go('active');
    expect(n).toBe(1);
    // Again a moment later: not again within a minute (no server call on every app switch).
    t += 10_000;
    st.go('background');
    st.go('active');
    expect(n).toBe(1);
    t += FOREGROUND_RECHECK_MS;
    st.go('background');
    st.go('active');
    expect(n).toBe(2);
  });
  it('a pulled-down notification shade (inactive -> active) is not a come-back', () => {
    const st = fakeAppState();
    let n = 0;
    watchComeBack(st, () => (n += 1), () => 5_000_000);
    st.go('inactive');
    st.go('active');
    st.go('active');
    expect(n).toBe(0);
  });
  it('stops listening when the tab closes', () => {
    const st = fakeAppState();
    const stop = watchComeBack(st, () => undefined, () => 0);
    stop();
    expect(st.removed).toBe(true);
  });
});

describe('R-966 only the newest membership read is drawn', () => {
  it('an older read that comes back last is dropped', () => {
    const latest = newestOnly();
    const a = latest.next();
    const b = latest.next();
    expect(latest.isNewest(b)).toBe(true);
    expect(latest.isNewest(a)).toBe(false);
  });
});

describe('R-966 the pull reaches the membership card', () => {
  const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8');
  it('ShopScreen passes its pull counter to MembershipCard', () => {
    expect(src('shop/ShopScreen.tsx')).toMatch(/<MembershipCard link=\{link\} refreshKey=\{pulls\} \/>/);
  });
  it('MembershipCard re-reads on the key and on a come-back, newest read only', () => {
    const c = src('shop/MembershipCard.tsx');
    expect(c).toMatch(/refreshKey/);
    expect(c).toMatch(/watchComeBack\(/);
    expect(c).toMatch(/isNewest\(/);
  });
  it('G5: a pull never blinks the verify card off, and a re-check with no signal leaves it up', () => {
    const c = src('shop/MembershipCard.tsx');
    expect(c).toContain('if (!recheck) setShown((s) => (s && staleAfterVerify(s.answer) ? null : s));');
    expect(c).toMatch(/recheck && \(r\.error\.kind === 'offline' \|\| r\.error\.kind === 'timeout'\)\) \{\s*\/\/[^
]*
\s*return;/);
  });
  it('G5: the proven number never goes into the demo profile', () => {
    expect(src('app/_layout.tsx')).toContain("if (status !== 'ready' || useOnboarding.getState().demo) return;");
  });
});
