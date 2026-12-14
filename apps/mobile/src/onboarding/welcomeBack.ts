/** R-1061: welcome back on a new phone. TESTS FIRST: not built yet. */
export interface WelcomeBack {
  firstName: string;
  workouts: number;
  photoUrl: string | null;
  gymCode: string | null;
}

export function welcomeBackOf(_done: unknown): WelcomeBack | null {
  throw new Error('R-1061: not built yet');
}

export function backWords(_b: WelcomeBack, _restored: boolean): { title: string; body: string } {
  throw new Error('R-1061: not built yet');
}

export function backJoinTarget(_i: { backCode: string | null; foundCode: string | null }): 'auto' | 'verified' | 'none' {
  throw new Error('R-1061: not built yet');
}
