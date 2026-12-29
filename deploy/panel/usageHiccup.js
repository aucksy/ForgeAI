// R-1418 (audit D-30): our small web database (D1) did not answer, so nobody can count this use of the AI.
// That passes by itself in a minute. "Not switched on yet" is only true when the table is not there at all, and the
// panel hides the whole assistant on it: a short fault must not do that.

export const TRY_AGAIN = 'Something went wrong on our side. Please try again in a minute.';
export const TRY_OR_TYPE = 'Something went wrong on our side. Try again in a minute, or type your message.';

/** True = the table was never made (a migration is missing); false = a fault that passes. PURE. */
export const neverMade = (e) => /no such table/i.test(String(e?.message ?? e));

/** The body of the 503: { reason: 'off' } with `offWords` when the table was never made, else { reason: 'busy' }. PURE. */
export function hiccup(e, offWords, again = TRY_AGAIN) {
  return neverMade(e) ? { reason: 'off', error: offWords } : { reason: 'busy', error: again };
}
