/**
 * R-1011 (ledger ON-A): Google's first and last name, kept apart so the join screen (ON-B: First name + Last name)
 * can fill both. Google's answer has givenName / familyName / name; any of them can be missing. PURE.
 */
export interface NameParts {
  first: string | null;
  last: string | null;
  full: string | null;
}

const clean = (s: string | null | undefined): string | null => {
  const t = (s ?? '').trim().replace(/\s+/g, ' ');
  return t.length > 0 ? t : null;
};

export function googleNameParts(u: { givenName?: string | null; familyName?: string | null; name?: string | null } | null | undefined): NameParts {
  const given = clean(u?.givenName);
  const family = clean(u?.familyName);
  const name = clean(u?.name);
  if (given) return { first: given, last: family, full: name ?? [given, family].filter(Boolean).join(' ') };
  if (!name) return { first: null, last: family, full: family };
  const at = name.indexOf(' ');
  return at < 0 ? { first: name, last: null, full: name } : { first: name.slice(0, at), last: name.slice(at + 1), full: name };
}
