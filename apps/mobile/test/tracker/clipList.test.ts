/**
 * R-1295: the list of exercise clips (src/tracker/clips/clipList.ts): the app's own, the kept one on the phone and the
 * site's. A new clip shows with no app update, a wrong one goes a day later, and a broken list changes nothing.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { LIST_GOOD_MS, LIST_RETRY_MS, OWN_LIST, createClipListReader, currentClipList, goodList, listIsOld, pickList, setClipList, watchClipList, type ClipList } from '@/tracker/clips/clipList';

const row = (n = 1) => ({ n, mp4: 1000, still: 100 });
const own: ClipList = { v: 1, rev: 5, clips: { a: row(), b: row(), c: row(), d: row() } };
const known = (k: string) => ['a', 'b', 'c', 'd', 'e'].includes(k);
const good = (raw: unknown) => goodList(raw, known, own);

describe('goodList: a list that may be used', () => {
  it('a good list comes back as it is, with the checksums left out', () => {
    expect(good({ v: 1, rev: 6, clips: { a: { ...row(2), sha: 'x', stillSha: 'y' }, e: row() } })).toEqual({ v: 1, rev: 6, clips: { a: row(2), e: row() } });
  });

  it('one bad row takes only its own exercise out', () => {
    const clips = { a: row(), b: { ...row(), n: 0 }, c: { ...row(), n: 1.5 }, d: { ...row(), mp4: -1 }, e: row() };
    expect(good({ v: 1, rev: 6, clips })?.clips).toEqual({ a: row(), e: row() });
    expect(good({ v: 1, rev: 6, clips: { a: row(), b: row(), c: null, d: { n: 1 } } })?.clips).toEqual({ a: row(), b: row() });
  });

  it('an exercise that is not in our library is ignored, and does not count', () => {
    expect(good({ v: 1, rev: 6, clips: { a: row(), b: row(), zzz: row() } })?.clips).toEqual({ a: row(), b: row() });
    expect(good({ v: 1, rev: 6, clips: { a: row(), x: row(), y: row(), z: row() } })).toBeNull();
  });

  it('refused: fewer than half of the clips of the app, another version of the file, no number, no list', () => {
    expect(good({ v: 1, rev: 6, clips: { a: row() } })).toBeNull();
    for (const bad of [null, 'text', [], {}, { v: 2, rev: 6, clips: own.clips }, { v: 1, clips: own.clips }, { v: 1, rev: 0, clips: own.clips }, { v: 1, rev: 6 }, { v: 1, rev: 6, clips: [] }]) expect(good(bad)).toBeNull();
  });
});

describe('pickList: the highest number counts', () => {
  const l = (rev: number): ClipList => ({ ...own, rev });
  it('the site is newer; the kept one is newer; an app update is newer', () => {
    const [a, k, s] = [l(5), l(6), l(7)];
    expect(pickList(a, k, s)).toBe(s);
    expect(pickList(a, l(8), s).rev).toBe(8);
    expect(pickList(l(9), k, s).rev).toBe(9);
    expect(pickList(a, null)).toBe(a);
  });
  it("the same number: the app's own (a damaged kept copy with the same number never wins)", () => {
    const a = l(5);
    expect(pickList(a, l(5))).toBe(a);
  });
});

describe('listIsOld', () => {
  it('after 24 hours, never read, or the clock set back', () => {
    expect(listIsOld(1000, 1000 + LIST_GOOD_MS - 1)).toBe(false);
    expect(listIsOld(1000, 1000 + LIST_GOOD_MS)).toBe(true);
    expect(listIsOld(null, 1000)).toBe(true);
    expect(listIsOld(2000, 1000)).toBe(true);
  });
});

/** A phone with a kept file and a site; `site` = the text, or an error. */
function phone(keptText: string | null, site: string | Error) {
  const p = { kept: keptText, site, reads: 0, now: 1_000_000_000, logs: [] as string[], used: [] as number[] };
  const start = () =>
    createClipListReader({
      readKept: async () => p.kept,
      writeKept: async (t) => {
        p.kept = t;
      },
      readSite: async () => {
        p.reads += 1;
        if (p.site instanceof Error) throw p.site;
        return p.site;
      },
      isKnown: (k) => k in OWN_LIST.clips || k === 'stomach_vacuum',
      log: (m) => p.logs.push(m),
      now: () => p.now,
      onList: (l) => p.used.push(l.rev),
    });
  return { p, start };
}
const REV = OWN_LIST.rev;
const siteList = (rev: number, clips: ClipList['clips'] = OWN_LIST.clips) => JSON.stringify({ v: 1, rev, clips });

describe('reading the list on the phone', () => {
  beforeEach(() => setClipList(OWN_LIST));

  it('a clip that is added on the site shows with the same app version, and stays after a restart with no internet', async () => {
    const { p, start } = phone(null, siteList(REV + 1, { ...OWN_LIST.clips, stomach_vacuum: row() }));
    const drawn: number[] = [];
    const stop = watchClipList(() => drawn.push(currentClipList().rev));
    await start().refresh();
    stop();
    expect(currentClipList().clips.stomach_vacuum).toEqual(row());
    expect([drawn, p.used]).toEqual([[REV + 1], [REV + 1]]);
    setClipList(OWN_LIST); // the app starts again
    p.site = new Error('offline');
    await start().kept();
    expect(currentClipList().clips.stomach_vacuum).toEqual(row());
  });

  it('the site is read one time in 24 hours, also over a restart; two pages that open together share one read', async () => {
    const { p, start } = phone(null, siteList(REV));
    const one = start();
    await Promise.all([one.refresh(), one.refresh()]);
    await one.refresh();
    expect(p.reads).toBe(1);
    await start().refresh();
    expect(p.reads).toBe(1);
    p.now += LIST_GOOD_MS;
    await start().refresh();
    expect(p.reads).toBe(2);
  });

  it('a read that fails is quiet: the last good list stays, and the next try is after 5 minutes', async () => {
    const { p, start } = phone(null, new Error('offline'));
    const r = start();
    await r.refresh();
    await r.refresh();
    expect([p.reads, currentClipList(), p.kept]).toEqual([1, OWN_LIST, null]);
    p.now += LIST_RETRY_MS;
    p.site = siteList(REV + 1);
    await r.refresh();
    expect([p.reads, currentClipList().rev]).toEqual([2, REV + 1]);
  });

  it('a broken answer of the site changes nothing and is not kept', async () => {
    for (const bad of ['<html>404</html>', '{}', siteList(REV + 1, { lateral_raise: row() })]) {
      const { p, start } = phone(null, bad);
      await start().refresh();
      expect([currentClipList(), p.kept, p.logs.length]).toEqual([OWN_LIST, null, 1]);
    }
  });

  it('a damaged kept list: the list of the app counts, and the site is read at once', async () => {
    const { p, start } = phone('{"at":1000000000,"list":{"v":1}}', siteList(REV + 1));
    const r = start();
    await r.kept();
    expect(currentClipList()).toBe(OWN_LIST);
    await r.refresh();
    expect([p.reads, currentClipList().rev]).toEqual([1, REV + 1]);
  });

  it('the app is newer than the kept list: the list of the app counts', async () => {
    const { start } = phone(JSON.stringify({ at: 999_999_999, list: JSON.parse(siteList(REV - 1)) }), new Error('not asked'));
    await start().refresh();
    expect(currentClipList()).toBe(OWN_LIST);
  });

  it('a clip that is taken away is gone after the next read', async () => {
    const { lateral_raise: _gone, ...rest } = OWN_LIST.clips;
    const { start } = phone(null, siteList(REV + 1, rest));
    await start().refresh();
    expect('lateral_raise' in currentClipList().clips).toBe(false);
  });
});
