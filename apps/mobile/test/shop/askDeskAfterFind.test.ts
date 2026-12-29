/**
 * join-one-journey, review of group B, point 5: "Find my gym" of a member who has a gym found no gym for her number.
 * "Type a gym code" did nothing for her (the code box is only for a member with no gym). Now the page says that her
 * number is not on her gym's list, with "Try another number" and, for adults, "Ask the desk to add me". The server holds
 * no waiting number after a search only, so the ask hands in the kept proof first. The gym's server is made up here.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Kept = { proof: string; mobile: string; at: number };
const st = vi.hoisted(() => ({
  link: null as { memberKey: string; gymName: string } | null,
  kept: null as Kept | null,
  qa: null as unknown,
  notOnList: null as unknown,
  claim: null as unknown,
  membership: null as unknown,
  ask: null as unknown,
  calls: [] as string[],
  /** She leaves the gym while this call runs. */
  leaveDuring: null as string | null,
}));
const OK = { ok: true, gymName: 'Iron Paradise', onList: false, joinOpen: true, desk: null };

vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: st.link }) } }));
vi.mock('@/shop/findGymApi', () => ({
  looseProof: () => st.kept,
  keepLooseProof: (_proof: string, mobile: string | null) => {
    if (mobile === null) st.kept = null;
  },
  qaFindAnswer: () => st.qa,
}));
vi.mock('@/shop/gymApi', () => ({
  apiNotOnList: async (key: string, proof: string, adult: boolean) => {
    st.calls.push(`notOnList ${key} ${proof} ${adult}`);
    if (st.leaveDuring === 'notOnList') st.link = null;
    return st.notOnList;
  },
  apiClaimPhone: async (key: string, proof: string) => {
    st.calls.push(`claim ${key} ${proof}`);
    if (st.leaveDuring === 'claim') st.link = null;
    return st.claim;
  },
  apiMembership: async (key: string) => {
    st.calls.push(`membership ${key}`);
    if (st.leaveDuring === 'membership') st.link = null;
    return st.membership;
  },
}));
vi.mock('@/onboarding/gymFirstApi', () => ({
  askDeskFromTab: async () => {
    st.calls.push('ask');
    return st.ask;
  },
}));

import { findNoneCard, findNoneShows } from '@/onboarding/connectGym';
import { askDeskAfterFind } from '@/shop/askDeskAfterFind';
import { askForCodeBox, peekCodeBoxAsk, takeCodeBoxAsk } from '@/shop/scanPoster';

beforeEach(() => {
  st.link = { memberKey: 'k-1', gymName: 'Iron Paradise' };
  st.kept = { proof: 'p1', mobile: '9876543210', at: 1 };
  st.qa = null;
  st.notOnList = OK;
  st.claim = { ok: true };
  st.membership = { ok: false, error: { kind: 'offline' } };
  st.ask = { ok: true, linked: false };
  st.calls = [];
  st.leaveDuring = null;
});

describe('which card "Find my gym" shows when no gym has the number', () => {
  for (const inGym of [true, false]) {
    for (const adult of [true, false]) {
      for (const askBlocked of [true, false]) {
        const who = `${inGym ? 'has a gym' : 'no gym'}, ${adult ? 'adult' : 'under 18 or age not read'}${askBlocked ? ', the ask cannot help now' : ''}`;
        it(`${who}: opened from the Gym tab, a link or the iPhone's own ask`, () => {
          for (const from of [undefined, 'iphonecode', 'anything']) {
            expect(findNoneShows({ from, inGym, adult, askBlocked })).toEqual(inGym ? { card: 'inGym', ask: adult && !askBlocked } : { card: 'tell', ask: false });
          }
        });
        it(`${who}: opened from the verify pop-up or Connect your gym: its own words stay`, () => {
          for (const from of ['verify', 'connect']) {
            expect(findNoneShows({ from, inGym, adult, askBlocked })).toEqual({ card: 'list', ask: false });
            expect(findNoneCard(from)).toBe('list');
          }
        });
      }
    }
  }
});

describe('"Ask the desk to add me" after a search', () => {
  it('the server gets the number that she verified just now, then the request goes', async () => {
    expect(await askDeskAfterFind()).toEqual({ ok: true, linked: false });
    expect(st.calls).toEqual(['notOnList k-1 p1 true', 'ask']);
    // The proof is not used by this: it still joins the gym whose QR she scans next.
    expect(st.kept).not.toBeNull();
  });
  it('the desk added her number a moment ago: it is linked, and no request goes', async () => {
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    expect(await askDeskAfterFind()).toEqual({ ok: true, linked: true });
    expect(st.calls).toEqual(['notOnList k-1 p1 true', 'claim k-1 p1']);
    expect(st.kept).toBeNull();
  });
  it('R-1341: the list gives no answer, or the gym removed this join: that is what the page hears, and no request goes', async () => {
    for (const problem of ['OFFLINE', 'NO_ANSWER', 'GONE', 'OTHER'] as const) {
      st.calls = [];
      st.notOnList = { ok: false, problem };
      expect(await askDeskAfterFind()).toEqual({ ok: false, problem });
      expect(st.calls).toEqual(['notOnList k-1 p1 true']);
      expect(st.kept).not.toBeNull();
    }
  });
  it('that link gets no answer: "try again" works, because the proof stays', async () => {
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    st.claim = { ok: false, problem: 'OFFLINE' };
    expect(await askDeskAfterFind()).toEqual({ ok: false, problem: 'OFFLINE' });
    st.claim = { ok: true };
    expect(await askDeskAfterFind()).toEqual({ ok: true, linked: true });
  });
  it('that link got no answer but it landed: the membership is read once, and she is linked', async () => {
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    st.claim = { ok: false, problem: 'OFFLINE' };
    st.membership = { ok: true, data: { ok: true, gymName: 'Iron Paradise' } };
    expect(await askDeskAfterFind()).toEqual({ ok: true, linked: true });
    expect(st.calls).toEqual(['notOnList k-1 p1 true', 'claim k-1 p1', 'membership k-1']);
    // The proof is used now: it never goes a second time.
    expect(st.kept).toBeNull();
  });
  it('that link got no answer and did not land: "try again", and the proof stays', async () => {
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    st.claim = { ok: false, problem: 'OFFLINE' };
    for (const m of [{ ok: true, data: { ok: false, problem: 'NO_PHONE' } }, { ok: false, error: { kind: 'offline' } }, { ok: false, missing: true }]) {
      st.membership = m;
      expect(await askDeskAfterFind()).toEqual({ ok: false, problem: 'OFFLINE' });
      expect(st.kept).not.toBeNull();
    }
    expect(st.calls.filter((c) => c === 'membership k-1')).toHaveLength(3);
  });
  it('F475: the gym removed the join before that link: gone, as for the request itself', async () => {
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    st.claim = { ok: false, problem: 'GONE' };
    expect(await askDeskAfterFind()).toEqual({ ok: false, problem: 'GONE' });
    expect(st.kept).not.toBeNull();
  });
  it('that link is answered: no membership read', async () => {
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    for (const claim of [{ ok: true }, { ok: false, problem: 'OTHER' }]) {
      st.kept = { proof: 'p1', mobile: '9876543210', at: 1 };
      st.claim = claim;
      await askDeskAfterFind();
    }
    expect(st.calls).not.toContain('membership k-1');
  });
  it('that link is refused: words, never silence', async () => {
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    st.claim = { ok: false, problem: 'OTHER' };
    expect(await askDeskAfterFind()).toEqual({ ok: false, problem: 'OTHER' });
    expect(st.kept).toBeNull();
  });
  it('the proof is over (here, or for the server): she verifies again, and no older number goes to the desk', async () => {
    st.kept = null;
    expect(await askDeskAfterFind()).toEqual({ ok: false, problem: 'NO_PROOF' });
    expect(st.calls).toEqual([]);
    st.kept = { proof: 'p1', mobile: '9876543210', at: 1 };
    st.notOnList = { ok: false, problem: 'BAD_PROOF' };
    expect(await askDeskAfterFind()).toEqual({ ok: false, problem: 'NO_PROOF' });
    expect(st.calls).toEqual(['notOnList k-1 p1 true']);
  });
  it('no signal or an answer that cannot be read: no request goes', async () => {
    for (const problem of ['OFFLINE', 'OTHER']) {
      st.notOnList = { ok: false, problem };
      expect(await askDeskAfterFind()).toEqual({ ok: false, problem });
    }
    expect(st.calls).toEqual(['notOnList k-1 p1 true', 'notOnList k-1 p1 true']);
  });
  it('she left the gym, before the tap or meanwhile: nothing more goes, and no words', async () => {
    st.leaveDuring = 'notOnList';
    expect(await askDeskAfterFind()).toBeNull();
    expect(st.calls).toEqual(['notOnList k-1 p1 true']);
    expect(await askDeskAfterFind()).toBeNull();
    st.link = { memberKey: 'k-1', gymName: 'Iron Paradise' };
    st.notOnList = { ok: false, problem: 'CLAIMABLE' };
    st.leaveDuring = 'claim';
    expect(await askDeskAfterFind()).toBeNull();
    // No answer to the link, and she leaves before or during the read: no read for a gym she left, and no words.
    st.claim = { ok: false, problem: 'OFFLINE' };
    st.link = { memberKey: 'k-1', gymName: 'Iron Paradise' };
    st.kept = { proof: 'p1', mobile: '9876543210', at: 1 };
    expect(await askDeskAfterFind()).toBeNull();
    expect(st.calls).not.toContain('membership k-1');
    st.link = { memberKey: 'k-1', gymName: 'Iron Paradise' };
    st.leaveDuring = 'membership';
    expect(await askDeskAfterFind()).toBeNull();
    expect(st.calls).not.toContain('ask');
  });
  it('a test build with a made-up search has no proof: its made-up desk answer follows', async () => {
    st.kept = null;
    st.qa = { gyms: [] };
    expect(await askDeskAfterFind()).toEqual({ ok: true, linked: false });
    expect(st.calls).toEqual(['ask']);
  });
});

describe('"Type a gym code" is armed only with no gym', () => {
  it('a member who has a gym never leaves an ask that opens the code box later', () => {
    askForCodeBox(true);
    expect(peekCodeBoxAsk()).toBe(false);
    askForCodeBox(false);
    expect(takeCodeBoxAsk()).toBe(true);
    expect(peekCodeBoxAsk()).toBe(false);
  });
});

describe('the page (source checks: it draws with React Native)', () => {
  const page = readFileSync(resolve(__dirname, '../../src/app/find-gym.tsx'), 'utf8').replace(/\r\n/g, '\n');
  const card = page.slice(page.indexOf("none.card === 'inGym' && link && notListed ? ("), page.indexOf(") : step.kind === 'none' ? ("));
  it('draws the title and line of the Gym tab card, "Try another number", and the ask with what it sends', () => {
    expect(page).toContain('findNoneShows({ from, inGym: link != null, adult, askBlocked: askNote?.blocked === true })');
    expect(page).toContain("membershipView({ ok: false, problem: 'NOT_ON_ROSTER', gymName: link.gymName })");
    expect(card).toContain('{notListed.title}');
    expect(card).toContain('{notListed.lines.map(');
    expect(card).toContain('label={FIND_GYM.tryAnother} onPress={restart}');
    expect(card).toContain('{none.ask ? (');
    expect(card).toContain('FRONT_DESK_WORDS.askDesk');
    expect(card).toContain('FRONT_DESK_WORDS.askWhat(link.gymName)');
    expect(card).not.toContain('typeCode');
  });
  it('a sent request is kept and opens the Gym tab; a page that she left never moves her', () => {
    const ask = page.slice(page.indexOf('const askTheDesk = '), page.indexOf('// Item 7: "Use another number"'));
    expect(ask).toMatch(/await keepMembership\(link\.memberId, s\.answer, \{ quiet: true \}\);\s*if \(!stillHere\(\)\) return;/);
    expect(ask).toMatch(/requestGymSection\('gym'\);\s*router\.replace\('\/shop'\);/);
    expect(page).toContain('askForCodeBox(link != null);');
  });
  it('F475: the gym no longer knows this phone: that gym goes (never a newer one), then the Gym tab says so', () => {
    const ask = page.slice(page.indexOf('const askTheDesk = '), page.indexOf('// Item 7: "Use another number"'));
    expect(ask).toMatch(/const key = link\.memberKey;[\s\S]*askDeskAfterFind\(\)[\s\S]*if \(s\.gone\) gymLetGo\(key\);[\s\S]*if \(!stillHere\(\)\) return;[\s\S]*router\.replace\('\/shop'\)/);
  });
});
