/**
 * R-1136 (D14), QA builds only: the 'gymNote' stand-in that qa-device.yml and ios.yml write into app.json. Only such a
 * build lets mettleup://qa-gym-note stand in for the gym's answer (tracker/services/qaGymNote.ts). Store and GitHub
 * release builds carry no stand-in, so each setter that asks this does nothing there. PURE.
 */
export function hasGymNoteStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('gymNote');
}
