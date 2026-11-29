/**
 * R-634 device UAT: on a QA build only (qa-device.yml writes 'readFail' into extra.qaStandIns), the cloud
 * phone test can make one named read fail on purpose, so it can photograph the "Couldn't load ..." states a
 * real phone shows only when its database misbehaves. mettleup://qa-fail?at=calendar/day-read arms that
 * place for ONE failure; "<place>*2" arms it for two (20 at most: a read now tries 4 times before it fails, R-691); at= (empty) clears them all. Kept in memory only, so a
 * restart clears it too. Store and GitHub release builds never carry the stand-in: qaRead just reads.
 */
import Constants from 'expo-constants';

const armed = new Map<string, number>();

/** Does this build carry the stand-in? PURE apart from reading app.json. */
export function hasFaultStandIn(): boolean {
  const list = (Constants.expoConfig?.extra as { qaStandIns?: unknown } | undefined)?.qaStandIns;
  return Array.isArray(list) && list.includes('readFail');
}

/** "a,b*2" -> [['a', 1], ['b', 2]]. PURE. */
export function parseFaults(at: string): [string, number][] {
  return at
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /^(.*?)\*(\d+)$/.exec(s);
      return m ? [m[1], Math.min(20, Number(m[2]))] : [s, 1];
    });
}

/** Arms the listed places (empty clears every one). Does nothing without the stand-in. */
export function armQaFaults(at: string): void {
  if (!hasFaultStandIn()) return;
  armed.clear();
  for (const [where, n] of parseFaults(at)) armed.set(where, n);
}

/** The read, or (QA build, place armed) a failure made on purpose that uses up one arming. */
export function qaRead<T>(where: string, read: () => Promise<T>): Promise<T> {
  const left = armed.get(where);
  if (left && left > 0) {
    if (left === 1) armed.delete(where);
    else armed.set(where, left - 1);
    return Promise.reject(new Error(`QA stand-in: ${where} failed on purpose`));
  }
  return read();
}
