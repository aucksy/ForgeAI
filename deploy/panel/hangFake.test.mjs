// R-1013 test-fault gate (owner rule 4 Dec 2026: "a red test must mean a real bug").
// CI run 48941654952 cancelled three panel tests while the Worker was right: a fake fetch that "hangs" until
// AbortSignal.timeout fires had nothing keeping Node 22 alive (that timer is unref'd), so node:test ended with
// "Promise resolution is still pending but the event loop has already resolved". aiMatch.test.mjs made the same
// mistake on 23 Oct 2026. This test fails the next time any Node test file CI runs does it: a promise that waits
// for an 'abort' event must hold a ref'd timer (setInterval) until it settles, or say why not in
// "// keepalive-ok: <reason>" inside that promise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
// The folders .github/workflows/ci.yml runs with node --test.
const DIRS = ['deploy/panel', 'scripts/watch', 'scripts/backup', 'deploy/hq', 'apps/hq/test'];

/** PURE. Line numbers of abort waits with no keep-alive timer in the same promise. */
export function unkeptAbortWaits(src) {
  const out = [];
  const re = /addEventListener\(\s*['"]abort['"]/g;
  let m;
  while ((m = re.exec(src))) {
    const start = src.lastIndexOf('new Promise', m.index);
    if (start < 0) continue; // not inside a promise this file makes
    const body = src.slice(start, m.index + 400);
    if (/setInterval\(/.test(body) || /\/\/\s*keepalive-ok:\s*\S/.test(body)) continue;
    out.push(src.slice(0, m.index).split('\n').length);
  }
  return out;
}

test('R-1013 gate: the old mistake (a fake hang waiting only for the abort) is caught', () => {
  const old = `globalThis.fetch = async (url, init) => new Promise((_, reject) => {
    const s = init && init.signal;
    if (s) s.addEventListener('abort', () => reject(s.reason || new Error('aborted')));
  });`;
  assert.deepEqual(unkeptAbortWaits(old), [3]);
  const fixed = `globalThis.fetch = async (url, init) => new Promise((_, reject) => {
    const keepAlive = setInterval(() => {}, 1000);
    const s = init && init.signal;
    if (s) s.addEventListener('abort', () => { clearInterval(keepAlive); reject(s.reason); });
  });`;
  assert.deepEqual(unkeptAbortWaits(fixed), []);
  assert.deepEqual(unkeptAbortWaits(old.replace('new Promise((_, reject) => {', 'new Promise((_, reject) => { // keepalive-ok: a real server answers')), []);
});

test('R-1013 gate: no Node test file CI runs waits for an abort with nothing keeping Node alive', () => {
  const hits = [];
  let files = 0;
  for (const dir of DIRS) {
    const url = new URL(`${dir}/`, ROOT);
    if (!existsSync(url)) continue;
    // This file's own examples of the mistake are not tests.
    for (const f of readdirSync(url).filter((n) => n.endsWith('.test.mjs') && !(dir === 'deploy/panel' && n === 'hangFake.test.mjs'))) {
      files += 1;
      for (const line of unkeptAbortWaits(readFileSync(new URL(f, url), 'utf8'))) hits.push(`${dir}/${f}:${line}`);
    }
  }
  assert.ok(files > 10, `read ${files} test files`);
  assert.deepEqual(hits, [], 'hold a ref\'d setInterval until the abort settles the promise (see the header)');
});
