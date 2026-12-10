// node --test deploy/panel. R-946: every copy of the once-only id helper makes the same ids for the same action and
// content (scripts/ci/once_id_vectors.json): the admin app's lib/onceId.ts, the phone app's lib/onceId.ts, and the plain
// script blocks in the Join online page and the gym page ("// R-946 once id >>>" ... "// <<< R-946 once id").
// And each page sends its id with the form.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const repo = (f) => new URL(`../../${f}`, import.meta.url);
const read = (f) => readFileSync(repo(f), 'utf8').replace(/\r\n/g, '\n');
const { cases } = JSON.parse(read('scripts/ci/once_id_vectors.json'));
const START = '// R-946 once id >>>';
const END = '// <<< R-946 once id';
const PAGES = ['apps/dashboard/public/join-online.html', 'apps/dashboard/public/gym-page/page.js'];
const APPS = ['apps/dashboard/src/lib/onceId.ts', 'apps/mobile/src/lib/onceId.ts'];

function pageCopy(file) {
  const s = read(file);
  const a = s.indexOf(START);
  const b = s.indexOf(END);
  assert.ok(a >= 0 && b > a, `${file}: the R-946 once id block is missing`);
  return new Function(`${s.slice(a, b)}\nreturn { onceIdOf: onceIdOf, newOnceAction: newOnceAction };`)();
}

function check(name, h) {
  assert.ok(cases.length > 4);
  for (const c of cases) assert.equal(h.onceIdOf(c.action, c.content), c.id, `${name}: ${JSON.stringify(c.content)}`);
  const a = h.newOnceAction();
  assert.match(a, /^[A-Za-z0-9]{16}$/, name);
  assert.notEqual(h.newOnceAction(), a, name);
}

for (const f of PAGES) test(`${f}: the page copy matches every shared vector`, () => check(f, pageCopy(f)));
for (const f of APPS) test(`${f}: the app copy matches every shared vector`, async () => check(f, await import(repo(f).href)));

test('each page sends its once-only id with the form', () => {
  assert.match(read('apps/dashboard/public/join-online.html'), /once: onceIdOf\(S\.onceAct, /);
  assert.match(read('apps/dashboard/public/gym-page/page.js'), /once: onceIdOf\(askAct, /);
});

test('the phone copy: a book keeps one id per content until it is done', async () => {
  const { OnceBook } = await import(repo('apps/mobile/src/lib/onceId.ts').href);
  const book = new OnceBook();
  const a = book.id('["question",false,"Open on Sunday?"]');
  assert.equal(book.id('["question",false,"Open on Sunday?"]'), a);
  assert.notEqual(book.id('["question",false,"Open on Monday?"]'), a);
  book.done('["question",false,"Open on Sunday?"]');
  assert.notEqual(book.id('["question",false,"Open on Sunday?"]'), a);
});

// R-946 (owner approved the Hindi words 9 Dec 2026, chat 70b71f32): the Hindi join page shows its own "Still saving"
// line, not the English fallback.
test('the Hindi join page has its own Still saving line', () => {
  const page = read('apps/dashboard/public/join-online.html');
  const hi = page.slice(page.indexOf('    hi: {'));
  assert.match(hi, /STILL_SAVING: 'अभी सेव हो रहा है। थोड़ा रुकें, फिर दोबारा भेजने से पहले चेक करें।'/);
});

// G5 code review A2 (10 Dec 2026): the join's once id left out the checked number, so a lost answer, then a fixed
// number, got the first join's answer and the right number was never saved. The id now covers the number and the pay
// choice too.
test('the join id covers the checked number and the pay choice', () => {
  const page = read('apps/dashboard/public/join-online.html');
  const m = /once: onceIdOf\(S\.onceAct, JSON\.stringify\(\[([^\]]*)\]\)\)/.exec(page);
  assert.ok(m, 'the join sends onceIdOf(S.onceAct, JSON.stringify([...]))');
  for (const part of ['code', 'S.name', 'S.proofPhone', 'S.plan', 'S.start', 'payChoice()']) {
    assert.ok(m[1].split(',').map((x) => x.trim()).includes(part), `the join id covers ${part}`);
  }
});
