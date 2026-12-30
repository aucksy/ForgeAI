/**
 * R-1425, ONLY on the branch lab/r1425-design: what the picture part asks for (mettleup://qa-plan?life=given&look=b&...).
 * look = which design (a, b); buy=1 = as if buying were open, so the price shows; film = the show runs that many times slower
 * (the cloud phone draws few pictures a second; the film is made fast again after it); lifename = the name on the card.
 */
export interface LifeLookQa {
  look: 'a' | 'b';
  /** Which card: dark steel or calm orange (round 3). */
  card: 'dark' | 'orange';
  buy: boolean;
  slow: number;
  name: string | null;
  /** The day on the card when this phone has no gift: only for the look in the Preview app. */
  day: string | null;
}
let qa: LifeLookQa = { look: 'b', card: 'dark', buy: false, slow: 1, name: null, day: null };

export function setLifeLookQa(p: Record<string, string | undefined>): void {
  if (p.look === undefined) return;
  const slow = Number(p.film ?? '1');
  qa = { look: p.look === 'a' ? 'a' : 'b', card: p.card === 'orange' ? 'orange' : 'dark', buy: p.buy === '1', slow: slow >= 1 && slow <= 10 ? slow : 1, name: p.lifename === undefined || p.lifename === 'real' ? null : p.lifename === 'none' ? '' : p.lifename, day: p.lifeday ?? null };
}

export const lifeLookQa = (): LifeLookQa => qa;
