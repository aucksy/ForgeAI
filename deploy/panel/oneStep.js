// R-1195 (24 Dec 2026): a daily limit is counted and written in ONE database statement. D1 runs one statement at a time,
// so calls at the same moment can never pass the number of a limit together. This file holds the parts that the forms share.

/** Did the statement write its one row? A limit inside the statement writes no row when it is full. PURE. */
export function took(r) {
  return Number(r?.meta?.changes ?? 0) === 1;
}

/**
 * The network a limit counts by: one home or phone gets a whole /64 of IPv6 (R-286).
 * One form for one network, as the gym server has it (supabase 0178 _ip_form): an IPv4 as it is, an IPv4 inside IPv6 as
 * that IPv4, any other IPv6 as its first 64 bits ("2001:db8:0:1::/64"). Text that is no address stays as it is. PURE.
 */
export function limitNet(ip) {
  const text = String(ip ?? '');
  const t = text.trim().toLowerCase();
  const v4 = (s) => {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
    const n = m ? m.slice(1).map(Number) : null;
    return n && n.every((x) => x <= 255) ? n : null;
  };
  const plain = v4(t);
  if (plain) return plain.join('.');
  // An IPv4 at the end ("::ffff:1.2.3.4") becomes its two groups.
  const cut = t.lastIndexOf(':') + 1;
  const end = v4(t.slice(cut));
  const six = end ? `${t.slice(0, cut)}${((end[0] << 8) | end[1]).toString(16)}:${((end[2] << 8) | end[3]).toString(16)}` : t;
  const halves = six.split('::');
  if (!six.includes(':') || halves.length > 2) return text;
  const [head, rest] = halves.map((h) => (h ? h.split(':') : []));
  const missing = 8 - head.length - (rest ? rest.length : 0);
  if (rest ? missing < 1 : missing !== 0) return text;
  const groups = [...head, ...Array(missing).fill('0'), ...(rest ?? [])];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return text;
  const n = groups.map((g) => parseInt(g, 16));
  if (n.slice(0, 5).every((g) => g === 0) && n[5] === 0xffff) return [n[6] >> 8, n[6] & 255, n[7] >> 8, n[7] & 255].join('.');
  return `${n.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64`;
}

/**
 * SQL: could the table feedback hold more than `many` rows newer than `since`? True only when the row `many` places
 * before the newest one is that new. One read by id, so a statement can ask it each time and run its big count only then.
 */
export const manySince = (many, since) =>
  `(SELECT at FROM feedback WHERE id <= (SELECT MAX(id) FROM feedback) - ${many} ORDER BY id DESC LIMIT 1) > ${since}`;

/**
 * One send of an address (`ipHash`) in friend_asks, only while it has fewer than `perDay` since `since`.
 * -> true = its place is taken, false = the limit is reached. Throws when the table cannot be used.
 */
export async function takeAddressPlace(db, { at, since, ipHash, perDay }) {
  return took(
    await db
      .prepare('INSERT INTO friend_asks (at, ip_hash) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM friend_asks WHERE ip_hash = ?2 AND at > ?3) < ?4')
      .bind(at, ipHash, since, perDay)
      .run(),
  );
}
