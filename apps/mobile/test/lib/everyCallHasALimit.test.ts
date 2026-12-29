/**
 * R-1142: every call that leaves the phone has a limit, so no page waits for ever on a line that is silent.
 * This test counts the raw calls in src/. A new one goes through fetchWithTimeout (src/lib/fetchTimeout.ts), or it comes
 * into the list below with the reason why it ends by itself.
 * Calls to the server through the client (`.rpc(`, `.auth.`) are not counted: src/cloud/client.ts limits all of them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');

interface Listed {
  file: string;
  calls: number;
  why: string;
}

/** The reasons are those of openspec/changes/slow-line-never-hangs/design.md, "Every outside call". */
const LIST: readonly Listed[] = [
  { file: 'lib/fetchTimeout.ts', calls: 1, why: 'the shared helper: the limit covers the whole call, also the body' },
  { file: 'cloud/client.ts', calls: 1, why: 'only a call with its own stop signal; one without goes through the shared helper (15 or 30 s)' },
  { file: 'cloud/account.ts', calls: 1, why: 'phone sign-in: goes out through cloud/client.ts, 30 s' },
  { file: 'plan/plusServer.ts', calls: 1, why: 'the Plus check: its own limit, and the page goes on' },
  { file: 'lib/helpVideosStore.ts', calls: 1, why: 'the links of the Hindi videos: its own stop signal, also for the body; the kept links stay' },
  { file: 'cloud/drive.ts', calls: 2, why: 'a backup file up and down (Android only): stops after 60 s without data' },
  { file: 'tracker/clips/clipFs.ts', calls: 1, why: 'an exercise clip: a foreground download, stops after 60 s without data' },
  { file: 'ai/providers/anthropic.ts', calls: 1, why: 'the coach is switched off' },
  { file: 'ai/providers/openai.ts', calls: 1, why: 'the coach is switched off' },
];

const CALL = /\bfetch\(|\bdownloadAsync\(|\buploadAsync\(|\bfunctions\.invoke\b/g;

/** The line of each raw call. Comment lines do not count, and NetInfo.fetch asks the phone, not a server. */
function callLines(text: string): number[] {
  return text.split('\n').flatMap((line, i) => {
    if (/^\s*(\/\/|\/?\*)/.test(line)) return [];
    const found = line.replace(/\bNetInfo\.fetch\(/g, '').match(CALL) ?? [];
    return found.map(() => i + 1);
  });
}

/** What is wrong, one line for each file; empty when every call is known. */
function faults(files: readonly { file: string; text: string }[], list: readonly Listed[]): string[] {
  const out: string[] = [];
  for (const { file, text } of files) {
    const lines = callLines(text);
    const known = list.find((l) => l.file === file)?.calls ?? 0;
    if (lines.length === known) continue;
    out.push(`${file}: ${lines.length} raw call(s) at line ${lines.join(', ') || '-'}, the list says ${known}. Use fetchWithTimeout, or list it with its reason.`);
  }
  for (const l of list) if (!files.some((f) => f.file === l.file)) out.push(`${l.file}: is in the list and not in src.`);
  return out;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? sourceFiles(join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [join(dir, d.name)] : [],
  );
}

const app = sourceFiles(SRC).map((path) => ({ file: relative(SRC, path).split(sep).join('/'), text: readFileSync(path, 'utf8') }));

describe('every call that leaves the phone has a limit (R-1142)', () => {
  it('src holds only the raw calls of the list', () => {
    expect(app.length).toBeGreaterThan(300); // it did read the app
    expect(faults(app, LIST)).toEqual([]);
  });

  it('a raw call in a file that is not in the list is told with file and line', () => {
    const text = "import x from 'y';\nexport const ask = () => fetch('https://example.com');\n";
    const got = faults([...app, { file: 'shop/newThing.ts', text }], LIST);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain('shop/newThing.ts: 1 raw call(s) at line 2,');
  });

  it('a second call in a listed file is told too', () => {
    const more = app.map((f) => (f.file === 'lib/fetchTimeout.ts' ? { ...f, text: `${f.text}\nvoid fetch('https://example.com');\n` } : f));
    const got = faults(more, LIST);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain('lib/fetchTimeout.ts: 2 raw call(s)');
  });

  it('a listed call that is gone is told, so the list stays true', () => {
    expect(faults([{ file: 'a.ts', text: 'const a = 1;' }], [{ file: 'a.ts', calls: 1, why: 'made up' }])).toHaveLength(1);
    expect(faults([], [{ file: 'a.ts', calls: 1, why: 'made up' }])).toHaveLength(1);
  });

  it('each way out counts; a comment and a question to the phone do not', () => {
    const text = [
      '// fetch(url) in words',
      ' * fetch(url) in a block',
      'const net = await NetInfo.fetch();',
      'await fetchWithTimeout(url);',
      'await FileSystem.downloadAsync(url, path);', // old words on purpose
      'await FileSystem.uploadAsync(url, path);',
      "await client.functions.invoke('name');",
    ].join('\n');
    expect(callLines(text)).toEqual([5, 6, 7]);
  });
});
