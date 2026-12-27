/**
 * R-1208 (F221) task 3.10, the log guard: the place of the phone never gets into a log, a crash report, a kept value or a
 * call. It reads the source of every file whose name starts with "near" in src/shop, so later files are held too. What
 * really is kept and logged during a workout is tested in nearCheckInRun.test.ts ("what is kept").
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SHOP = path.resolve(__dirname, '../../src/shop');
const read = (f: string): string => readFileSync(path.join(SHOP, f), 'utf8').replace(/\r\n/g, '\n');
const FILES = readdirSync(SHOP).filter((f) => /^near.*\.tsx?$/i.test(f));

/** From the bracket at `from` to its partner, both left out. Brackets inside a text do not count. */
function inside(src: string, from: number): string {
  const open = src[from];
  const close = open === '(' ? ')' : '}';
  let deep = 0;
  let quote = '';
  for (let i = from; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') i += 1;
      else if (c === quote || c === '\n') quote = '';
    } else if (c === "'" || c === '"') quote = c;
    else if (c === '`') {
      // A template can hold a value: its text stays, only its end is found here.
      const end = src.indexOf('`', i + 1);
      if (end > 0) i = end;
    } else if (c === open) deep += 1;
    else if (c === close && --deep === 0) return src.slice(from + 1, i);
  }
  return src.slice(from + 1);
}

/** Comments go (never the "//" of a link). */
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
/** The values in a call: plain texts go; of a template only what stands in ${} stays. */
const values = (args: string): string =>
  args.replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '').replace(/`[^`]*`/g, (t) => (t.match(/\$\{[^}]*\}/g) ?? []).join(' '));

const PLACE = /\b(?:lat|lng|latitude|longitude|coords|accuracy|fix|spots?)\b/i;
/** The whole store, printed. */
const STORE = /\bnow\(\)(?!\.)|\bgetState\(\)(?!\.)/;
const LOG = /\b(?:console\.\w+|report[A-Z]\w*|captureException|addBreadcrumb)\(/g;
const KEEP = /\b(?:setMeta|setItem|keep[A-Z]?\w*)\(/g;
const ASKS_PHONE = /import\('expo-location'\)|\b(?:getCurrentPosition|getLastKnownPosition|watchPosition)Async\(/g;

/** What breaks the promise in one source file; empty = nothing. */
function finds(raw: string): string[] {
  const src = code(raw);
  const out: string[] = [];
  for (const m of src.matchAll(LOG)) {
    const args = values(inside(src, m.index + m[0].length - 1));
    if (PLACE.test(args) || STORE.test(args)) out.push(`log: ${m[0]}${args.trim()}`);
  }
  for (const m of src.matchAll(KEEP)) {
    if (/\bfunction\s*$/.test(src.slice(0, m.index))) continue; // where it is written, not where it is called
    const args = values(inside(src, m.index + m[0].length - 1));
    // `spots` = the gym's spot, which is kept; the phone's own place is not.
    if (/\b(?:lat|lng|latitude|longitude|coords|accuracy|fix)\b/i.test(args)) out.push(`kept: ${m[0]}${args.trim()}`);
  }
  for (const m of src.matchAll(ASKS_PHONE)) {
    // The nearest `try` around it. Its error can name the place, so the catch must not take it.
    let held = false;
    for (const t of src.matchAll(/\btry \{/g)) {
      const from = t.index + t[0].length - 1;
      const body = inside(src, from);
      if (from < m.index && m.index < from + body.length) held = /^\s*catch \{/.test(src.slice(from + body.length + 2));
    }
    if (!held) out.push(`its error is not dropped: ${m[0]}`);
  }
  if (/from 'expo-location'/.test(src)) out.push('expo-location is loaded at the top of the file');
  for (const m of src.matchAll(/\bapiCheckInNear\(/g)) {
    const args = inside(src, m.index + m[0].length - 1);
    // The key, the gym's code, the minutes: a comma inside a bracket is not a new value.
    let flat = args;
    while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, '');
    if (flat.split(',').length !== 3 || PLACE.test(args)) out.push(`sent: ${args}`);
  }
  return out;
}

describe('the place of the phone stays out of logs, kept values and calls (3.10)', () => {
  it('reads the files of this part', () => {
    expect(FILES).toContain('nearCheckIn.ts');
    expect(FILES).toContain('nearCheckInRun.ts');
    const all = FILES.map(read).join('\n');
    expect(all).toContain('getCurrentPositionAsync(');
    expect(all).toContain('apiCheckInNear(');
  });

  it.each(FILES)('%s', (f) => {
    expect(finds(read(f))).toEqual([]);
  });

  it('the call to the server names the key, the code and the minutes', () => {
    const src = code(read('gymApi.ts'));
    const at = src.indexOf("call('member_check_in_near'");
    expect(at).toBeGreaterThan(0);
    const args = inside(src, src.indexOf('(', at));
    expect((args.match(/\bp_\w+(?=:)/g) ?? []).sort()).toEqual(['p_code', 'p_key', 'p_minutes_ago']);
    expect(PLACE.test(values(args))).toBe(false);
  });

  it('the test link: a typed place ends before the line that prints the link (3.11)', () => {
    const src = code(readFileSync(path.resolve(SHOP, '../app/qa-plan.tsx'), 'utf8').replace(/\r\n/g, '\n'));
    const at = src.indexOf("if (Object.keys(params).some((k) => k.startsWith('near'))) {");
    expect(at).toBeGreaterThan(0);
    const body = inside(src, src.indexOf('{', at));
    expect(body).toContain('setQaNear(p, isQaPlanBuild())');
    expect(body.trim().endsWith('return;')).toBe(true);
    expect(finds(body)).toEqual([]);
    // Nothing prints the values of the link before it.
    for (const m of src.slice(0, at).matchAll(LOG)) expect(values(inside(src, m.index + m[0].length - 1))).not.toMatch(/\b(?:key|p|params)\b/);
    expect(src.slice(0, at)).not.toContain('${key}');
  });

  const LOAD = ['import', "('expo-location')"].join('');
  // Bad samples: a guard that finds nothing here guards nothing.
  it.each([
    ['a value of the place', "console.warn('here', p.coords.latitude);"],
    ['inside a template', 'console.log(`[QA] at ${fix.lat}, it is ${d} m`);'],
    ['after a bracket in a text', "console.warn('here :) (', spot);"],
    ['a crash report', "reportCaught('near/look', new Error(String(fix.lng)));"],
    ['the whole store', "console.log('state', useNearCheckIn.getState());"],
    ['a kept value', 'void setMeta(NEAR_TRY_KEY, JSON.stringify({ lat: p.lat }));'],
    ['through the own keeper', 'keepTry({ startedAt, coords });'],
    ['one of two values that are kept together', 'void keep(dayNow(), [NEAR_TRY_KEY, { startedAt, lat: p.lat }]);'],
    ['through the own keeper, after an arrow', 'const f = () => keepTry({ startedAt, coords });'],
    ['the error of the location part', `async function f() { try { const L = await ${LOAD}; } catch (e) { console.warn('x', e); } }`],
    ['no catch at all', `async function f() { const L = await ${LOAD}; }`],
    ['asked outside a try', 'const p = await L.getCurrentPositionAsync({});'],
    ['loaded at the top', "import * as L from 'expo-location';"],
    ['a fourth value to the server', 'await apiCheckInNear(v.key, v.code, Math.max(0, age) / 60_000, metres);'],
    ['the place to the server', 'await apiCheckInNear(v.key, v.code, fix.lat);'],
  ])('a bad sample is found: %s', (_name, bad) => {
    expect(finds(bad)).not.toEqual([]);
  });

  it('a good sample passes', () => {
    const good = [
      "console.warn('[ForgeErr] near check-in: no lat, no coords', key, e);",
      '// console.log(fix.lat)',
      `async function f() { try { const L = await ${LOAD}; } catch { console.warn('no answer'); } }`,
      'await apiCheckInNear(v.key, v.code, Math.max(0, age) / 60_000);',
      'keepSpots(r.data, Date.now());',
    ].join('\n');
    expect(finds(good)).toEqual([]);
  });
});
