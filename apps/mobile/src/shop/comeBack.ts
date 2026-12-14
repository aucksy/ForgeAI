/** R-1055: coming back to the app after the join page or the front desk. TESTS FIRST: not built yet. */
import type { VerifyStep } from './verifyMembership';
import type { MembershipAnswer } from './membership';
import type { NotOnListButtons } from './frontDesk';

export const LEFT_KEY = 'forgeai-gym-left';

export interface LeftMark {
  code: string;
  kind: 'join' | 'desk';
  at: number;
}

export const COME_BACK_WORDS = {} as {
  sentTitle: (gym: string) => string;
  sentLines: readonly string[];
  continue: string;
  gaveUp: string;
  verifyAgain: string;
  relaunch: (gym: string) => string;
  deskLine: string;
  tryAgain: string;
  offline: string;
  deskNotYet: string;
};

export function makeLeftMark(_code: string, _kind: 'join' | 'desk', _nowMs: number): LeftMark {
  throw new Error('R-1055: not built yet');
}

export function parseLeftMark(_raw: string | null, _code: string, _nowMs: number): LeftMark | null {
  throw new Error('R-1055: not built yet');
}

export function isComeBack(_prev: string, _next: string): boolean {
  throw new Error('R-1055: not built yet');
}

export function comeBackView(_a: MembershipAnswer | 'offline' | null): 'sent' | 'found' | 'same' | 'offline' {
  throw new Error('R-1055: not built yet');
}

export function deskComeBack(_i: { linked: boolean | 'offline'; under18: boolean }): 'found' | 'deskWait' | 'offline' | 'verifyAgain' {
  throw new Error('R-1055: not built yet');
}

export function becomeButton(_i: { buttons: NotOnListButtons; proofAtMs: number | null; nowMs: number; sent: boolean }): 'become' | 'verifyAgain' | null {
  throw new Error('R-1055: not built yet');
}

export type BackWhere = 'joinW' | 'back' | 'joinSwitch' | 'verifyForm' | 'signFirst';
export type BackStep = VerifyStep | 'sent' | 'taken';
export type BackAction = 'later' | 'oldGym' | 'wait' | 'skip' | 'continue' | 'startAgain' | 'system';

export function backPressAction(_i: { where: BackWhere; step: BackStep }): BackAction {
  throw new Error('R-1055: not built yet');
}
