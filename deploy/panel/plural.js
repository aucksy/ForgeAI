/**
 * "1 day", "2 days" — a count with its word, for the panel Worker's own words (R-894). PURE.
 *
 * The admin app has the same helper (apps/dashboard/src/crm/logic/plural.ts countOf); the Worker is plain JS in
 * another runtime, so it keeps this copy. A count read from stored data may arrive as text ("1"), so it is made a
 * number first. apps/dashboard/test/crm/pluralGuard.test.ts fails on a new "${n} days" here with no one-or-many choice.
 */
export function countOf(n, one, many = `${one}s`) {
  return `${n} ${Number(n) === 1 ? one : many}`;
}
