/** R-1059 (J1, D18): "This number is on another account". TESTS FIRST: not built yet. */
export const NUMBER_TAKEN_WORDS = {} as {
  title: string;
  body: (shown: string) => string;
  signIn: string;
  another: string;
  later: string;
  moveLine: string;
};

export function numberTakenFrom(_data: unknown, _error: { code?: string } | null): boolean {
  throw new Error('R-1059: not built yet');
}

export function numberTakenButtons(_workoutsHere: number): { signIn: boolean; another: boolean; later: boolean; moveLine: boolean } {
  throw new Error('R-1059: not built yet');
}
