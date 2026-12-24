/**
 * One line of the phone part (modules/forge-crash) becomes one crash report (R-1139, design D1 to D5). PURE.
 *
 * An allow list: only the kind, the class name of the error, the signal name, "on screen" or "in the background",
 * the code places, the app version and the time are read. Everything else in the line, such as Apple's stop text,
 * never goes into a report, because it can hold a member's words.
 */
import { crashBody } from './crashReport';

const MAX_PLACES = 12;
const OWN_FIRST = 4;

/** Signal numbers of iPhone; Android gives the name. */
const APPLE_SIGNALS: Record<number, string> = { 4: 'SIGILL', 5: 'SIGTRAP', 6: 'SIGABRT', 8: 'SIGFPE', 9: 'SIGKILL', 10: 'SIGBUS', 11: 'SIGSEGV' };
/** Our app's own binaries on iPhone. */
const APPLE_OWN = new Set(['MettleUp', 'React', 'hermes', 'hermesvm', 'ReactNativeDependencies']);
/** The binaries where every thread starts. */
const APPLE_START = new Set(['dyld', 'libsystem_pthread.dylib']);
/** Apple's code for "the app did not answer", as hexadecimal or as a plain number. */
const APPLE_FROZEN = /8badf00d|\b2343432205\b/i;

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag => (typeof v === 'object' && v !== null ? (v as Bag) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** A class or signal name: cut at the first character that cannot be in one, so no text behind it stays. */
const nameOnly = (v: unknown): string => (/^[A-Za-z0-9_.$]{1,120}/.exec(text(v)) ?? [''])[0];
/** An app version, or '' (the report still goes out). */
const version = (v: unknown): string => (/^[0-9A-Za-z.+-]{1,32}$/.test(text(v)) ? text(v) : '');

/** Hexadecimal with 0..f written as a..p, as Places.kt does: the server blanks digits when it names a kind. */
const letters = (offset: number): string =>
  [...offset.toString(16)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

/** The code places of Apple's tree, as lines: our own first (at most 4), then the others, in their order. */
function applePlaces(tree: unknown): string[] {
  const stacks = list(bag(bag(tree).callStackTree ?? tree).callStacks).map(bag);
  const crashed = stacks.find((s) => s.threadAttributed === true) ?? stacks[0];
  const all: { line: string; binary: string }[] = [];
  let frame: unknown = list(crashed?.callStackRootFrames)[0];
  while (frame) {
    const f = bag(frame);
    const binary = text(f.binaryName).replace(/[^A-Za-z0-9_.+-]/g, '').slice(0, 80) || 'unknown';
    const offset = f.offsetIntoBinaryTextSegment;
    const known = typeof offset === 'number' && Number.isSafeInteger(offset) && offset >= 0;
    all.push({ line: known ? `${binary} +${letters(offset)}` : binary, binary });
    frame = list(f.subFrames)[0];
  }
  // Apple does not say which end is the crash. A list that begins where threads begin is upside down.
  if (all.length > 0 && APPLE_START.has(all[0].binary)) all.reverse();
  const own = all.filter((p) => APPLE_OWN.has(p.binary)).slice(0, OWN_FIRST);
  return [...own, ...all.filter((p) => !own.includes(p))].map((p) => p.line);
}

/** What the line says, or null for a kind we do not know or a crash that the screen code has told already. */
function read(line: Bag): { screen: string; message: string; places: string[]; app: string } | null {
  if (line.kind === 'apple') {
    if (text(line.name).startsWith('RCTFatalException')) return null;
    const app = version(line.app);
    const build = version(line.build);
    const told = { places: applePlaces(line.tree), app: app && build ? `${app}+${build}`.slice(0, 32) : app };
    if (APPLE_FROZEN.test(text(line.stop))) return { ...told, screen: 'iphone/frozen', message: 'Phone froze' };
    const n = line.signal;
    const signal = typeof n === 'number' && Number.isInteger(n) ? (APPLE_SIGNALS[n] ?? `signal ${n}`) : 'unknown signal';
    return { ...told, screen: 'iphone/native', message: `Phone crash (native): ${signal}` };
  }

  const name = nameOnly(line.name);
  if (name.endsWith('JavascriptException')) return null;
  const where = line.where === 'on screen' || line.where === 'in the background' ? `, ${line.where}` : '';
  // One line each: the phone part has chosen and ordered them (Places.kt).
  const places = list(line.frames).map((f) => text(f).split('\n')[0].slice(0, 200)).filter(Boolean);
  const told = { places, app: version(line.app) };
  switch (line.kind) {
    case 'java':
      return { ...told, screen: 'android/java', message: `Phone crash (java): ${name || 'unknown class'}` };
    case 'native':
      return { ...told, screen: 'android/native', message: `Phone crash (native): ${name || 'unknown signal'}${where}` };
    case 'frozen':
      return { ...told, screen: 'android/frozen', message: `Phone froze${where}` };
    case 'memory':
      return { ...told, screen: 'android/memory', message: `Phone memory ran out${where}` };
    case 'start':
      return { ...told, screen: 'android/start', message: 'App could not start' };
    default:
      return null;
  }
}

/** The report of one line, and when it crashed (undefined when the line has no usable time). */
export function reportFromNative(json: string): { body: string; at: number | undefined } | null {
  let line: Bag;
  try {
    line = bag(JSON.parse(json));
  } catch {
    return null; // quiet: a line cut off by a full phone says nothing that can be told
  }
  const r = read(line);
  if (!r) return null;
  const at = typeof line.at === 'number' && Number.isFinite(line.at) && line.at > 0 ? line.at : undefined;
  return { body: crashBody(r.message, r.places.slice(0, MAX_PLACES).join('\n'), r.app, r.screen, true), at };
}
