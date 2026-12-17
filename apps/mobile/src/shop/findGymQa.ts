/**
 * QA builds only: the made-up "Find my gym" answer (mettleup://qa-plan?find=...) and the R-917 found stand-in.
 * U1014 (change gym-card-offline-line): moved here from findGymApi.ts (which re-exports it) so this state has no
 * imports: the shared membershipForThisBuild (membershipThisBuild.ts) reads qaFoundStandIn without pulling the gym
 * server calls or the plan store into every file that loads the gym reminders. Same code, same behaviour.
 */
import type { FoundGym } from './findGym';

let qaFind: { gyms: FoundGym[] } | null = null;
/** R-917: the made-up "found" was used by a verify (the Gym tab then shows its stand-in plan, membership.ts). */
let qaFoundDone = false;

/**
 * QA builds only (mettleup://qa-plan?find=found&findGym=QA%20UAT%20Gym&findCode=QAGYM1, or find=none): the next
 * "Verify with WhatsApp" answers at once with this made-up result (the screen says so); find=off clears it.
 */
export function setQaFind(p: Record<string, string | undefined>): void {
  const before = JSON.stringify(qaFind);
  if (p.find === 'off') qaFind = null;
  else if (p.find === 'none') qaFind = { gyms: [] };
  else if (p.find === 'found') {
    const code = String(p.findCode ?? 'QAGYM1').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'QAGYM1';
    qaFind = { gyms: [{ gymId: 'qa-find', gymName: (p.findGym ?? 'QA UAT Gym').slice(0, 80), joinCode: code, endsOn: /^\d{4}-\d{2}-\d{2}$/.test(p.findEnds ?? '') ? (p.findEnds as string) : null, pass: p.findPass === '1' }] };
  }
  // R-917: the app opening after the welcome's found verify reads the same qa-plan link again (cloud phone run
  // 47579886852): the same answer keeps the stand-in plan; only a different answer clears it.
  if (JSON.stringify(qaFind) !== before) qaFoundDone = false;
}

/** The made-up answer, when a QA link set one (never in a store build: qa-plan applies only in QA builds). */
export function qaFindAnswer(): { gyms: FoundGym[] } | null {
  return qaFind;
}

/** R-917, QA builds only: a verify just took the made-up "found" answer. */
export function noteQaFound(): void {
  if (qaFind && qaFind.gyms.length > 0) qaFoundDone = true;
}

/**
 * R-917, QA builds only: the made-up gym a verify was "found" on, else null. The made-up check never reaches the
 * gym's server, so the server still answers NO_PHONE; the Gym tab shows a stand-in plan instead (withQaFoundStandIn).
 */
export function qaFoundStandIn(): FoundGym | null {
  return qaFoundDone ? (qaFind?.gyms[0] ?? null) : null;
}
