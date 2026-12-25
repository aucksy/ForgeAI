/**
 * R-695 (owner, 27 Nov 2026: "we need to remove that watch screen log switch. That was just for my one time
 * assessment"). The "Add my watch's screen log" switch (R-441) is gone from both feedback surfaces, nothing on
 * the phone or the watch keeps or sends the watch's screen diary, and the one thing that stays, the watch's
 * "watch is here" time on the /forge/diag item, still matches on both sides (the watch update pop-up, R-575,
 * reads it). Read as text: the watch and the phone module are Kotlin and build in the cloud.
 *
 * TESTS FIRST, ON A SHARED MAIN (30 Nov 2026): the 9 checks the build must turn green are it.fails() until the
 * R-695 build, so main's CI stays green for every other card meanwhile. The R-695 build turns each it.fails back
 * into it (a passing it.fails fails, so the build cannot forget).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const mobile = resolve(__dirname, '../..');
const repo = resolve(mobile, '../..');
const read = (p: string): string => readFileSync(resolve(mobile, p), 'utf8');
const readRepo = (p: string): string => readFileSync(resolve(repo, p), 'utf8');

const WATCH = 'android/wear/src/main';
const AMBIENT = `${WATCH}/java/com/forgeai/wear/AmbientDiag.kt`;
const LISTENER = `${WATCH}/java/com/forgeai/wear/ForgeListenerService.kt`;
const MANIFEST = `${WATCH}/AndroidManifest.xml`;
const REST = 'modules/forge-rest/android/src/main/java/com/forgeai/rest';
const WIRE = `${REST}/WearWire.kt`;
const SYNC = `${REST}/WearSync.kt`;
const MODULE = `${REST}/ForgeRestModule.kt`;
const SIGNALS = `${REST}/WatchSignalRead.kt`;

const constant = (src: string, name: string): string | undefined => new RegExp(`const val ${name} = "([^"]+)"`).exec(src)?.[1];

/** Every .ts / .tsx file under [dir] (no node_modules). */
function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe('R-695: the switch is gone from the phone app', () => {
  it.fails('the switch, its helper and the watch answer piece no longer exist', () => {
    expect(existsSync(resolve(mobile, 'src/components/feedback/WatchLogSwitch.tsx'))).toBe(false);
    expect(existsSync(resolve(mobile, 'src/lib/watchDiag.ts'))).toBe(false);
    expect(existsSync(resolve(mobile, `${WATCH}/java/com/forgeai/wear/DiagSend.kt`))).toBe(false);
  });

  it.fails('no phone source names the screen log, its words or its send', () => {
    const banned = /watch-diary|screen log|WATCH_LOG|sendWatchLog|useWatchLog|WatchLogSwitch|nativeWatchDiag|lastPopupNote|lib\/watchDiag/i;
    const hits = sources(resolve(mobile, 'src'))
      .filter((f) => banned.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(mobile.length + 1));
    expect(hits).toEqual([]);
  });

  it('after Send, Help and feedback shows the plain sent line, or nothing when the reply shows below', () => {
    const page = read('src/app/settings/feedback.tsx');
    expect(page).toContain('const words = sentNote(r.reply);');
    expect(page).toContain('setNote(words ? { ok: true, words } : null);');
    // The rows that share the page stay: the message box, Send, Your questions and the button switch.
    for (const kept of ['<FeedbackComposer', 'label="Send"', '<HelpQuestions', 'FEEDBACK_BUTTON_WORDS.switchTitle']) expect(page).toContain(kept);
  });

  it.fails('after Send, the Feedback sheet shows the sent line with the reply, and no second line', () => {
    const sheet = read('src/components/feedback/FeedbackButton.tsx');
    expect(sheet).toContain('setNote({ ok: true, words: quick ? FEEDBACK_WORDS.sent : FEEDBACK_WORDS.sentNoAnswer, reply: quick })');
    expect(sheet).not.toMatch(/logNote|setLogNote/);
  });
});

describe('R-695: nothing asks for, keeps or sends the diary', () => {
  it.fails('the phone module has no diary function, ask message or diary text', () => {
    expect(read(MODULE)).not.toContain('AsyncFunction("watchDiag")');
    for (const src of [read(WIRE), read(SYNC)]) {
      expect(src).not.toMatch(/PATH_WATCH_DIAG_ASK|KEY_DIAG_LOG|watchDiagJson|WATCH_DIAG_UNKNOWN|class WatchDiag\b|fun watchDiag\(/);
    }
  });

  it.fails('the watch no longer listens for the ask message', () => {
    expect(read(MANIFEST)).not.toContain('/forge/diag-ask');
    expect(read(LISTENER)).not.toContain('DiagSend');
  });

  it.fails('the watch writes no diary to its storage and sends no diary text', () => {
    const diag = read(AMBIENT);
    expect(diag).not.toContain('putString("log"');
    expect(diag).not.toMatch(/putString\(KEY\b/);
    expect(diag).not.toContain('MAX_LINES');
    // The old store is removed on every start of the watch app, if it is there.
    expect(diag).toContain('deleteSharedPreferences(OLD_STORE)');
    expect(constant(diag, 'OLD_STORE')).toBe('forgeai_watch_diag');
  });

  it('the diary line still reaches the watch system log (the cloud watch-dim tests read it)', () => {
    expect(read(AMBIENT)).toContain('Log.i(TAG, "diag $line")');
    expect(readRepo('scripts/ci/watch_dim_uat.sh')).toContain('diag');
  });
});

describe('R-695: the "watch is here" time still matches on both sides (moved from watchDiag.test.ts)', () => {
  const diag = read(AMBIENT);
  const wire = read(WIRE);

  it('same item path and time key on the watch and the phone', () => {
    expect(constant(diag, 'PATH')).toBe('/forge/diag');
    expect(constant(wire, 'PATH_WATCH_DIAG')).toBe(constant(diag, 'PATH'));
    expect(constant(wire, 'KEY_DIAG_AT')).toBe('at');
    expect(diag).toContain('putLong("at"');
  });

  it('the phone reads only the time from that item, so an old watch (time and text) and a new one (time only) both count', () => {
    const signals = read(SIGNALS);
    expect(signals).toContain('pathUri(WearWire.PATH_WATCH_DIAG)');
    expect(signals).toContain('getLong(WearWire.KEY_DIAG_AT');
    expect(signals).not.toContain('KEY_DIAG_LOG');
  });
});

describe('R-695: what stays outside the app', () => {
  it.fails('the team reader keeps hiding old diary rows from the new list, and loses its watch command', () => {
    const py = readRepo('scripts/feedback.py');
    expect(py).toContain("screen <> 'watch-diary'");
    expect(py).not.toContain('cmd == "watch"');
  });

  it.fails('the data-flows row keeps its words and points at code that stays', () => {
    const flows = JSON.parse(readRepo('docs/legal/data-flows.json')) as {
      rows: { id: string; what: string; source_link?: string; code?: { markers?: { file: string; has: string }[] } }[];
    };
    const row = flows.rows.find((r) => r.id === 'watch-screen-log');
    expect(row?.what).toBe("'Add my watch's screen log': when the watch screen turned on, off or dim, and Battery Saver and screen settings");
    for (const m of row?.code?.markers ?? []) expect(m.file).not.toContain('watchDiag');
    expect(row?.source_link ?? '').not.toContain('watchDiag');
  });

  it.fails('the iOS parity list no longer names the diary function', () => {
    expect(readRepo('docs/ios/PARITY.yaml')).not.toContain('forge-rest.watchDiag');
  });
});
