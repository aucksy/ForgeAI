// R-1246 (24 Dec 2026): how many visits each printed pamphlet brings. The QR code on the English pamphlet opens
// gyms.mettleup.fit/?from=paper-en, the one on the Hinglish pamphlet ?from=paper-hi. The Worker adds 1 to one total a
// day for each language. It counts page openings, not people: a second look at the page adds 1 again. TOTALS ONLY: no address, no phone, no cookie, nothing about the person.
// Kept in Cloudflare D1 `forgeai-web`, table `help_usage` (0008): row '<India day>:paper-en', column `calls`. The help
// answers read only the row '<India month>' (help.js), so their monthly money limit never sees these rows.
// Read the totals (from deploy/panel, wrangler d1 execute): SELECT month, calls FROM help_usage WHERE month LIKE '%:paper-%'
import { indiaDay } from './aiMatch.js';

export const PAPERS = ['paper-en', 'paper-hi'];
/** Robots that open a link to look at it (a chat's link picture, a search engine). They are no visit. */
const ROBOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|curl|wget|python|headless/i;

/** The row a page request counts in, or null (no pamphlet link, not a GET, a robot). PURE. */
export function paperRow(request, url, now) {
  if (request.method !== 'GET') return null;
  const from = url.searchParams.get('from');
  if (!PAPERS.includes(from)) return null;
  if (ROBOT.test(request.headers.get('User-Agent') || 'bot')) return null;
  return `${indiaDay(now)}:${from}`;
}

/** Adds 1 to the pamphlet's total of today. The page never waits for it, and a fault only leaves a log line. */
export async function countPaperVisit(request, env, url, now = new Date()) {
  const row = paperRow(request, url, now);
  if (!row || !env.WEB) return false;
  try {
    await env.WEB.prepare('INSERT INTO help_usage (month, calls) VALUES (?1, 1) ON CONFLICT(month) DO UPDATE SET calls = calls + 1').bind(row).run();
    return true;
  } catch (e) {
    console.error(`[paper] a visit was not counted (${row}): ${String(e?.message || e).slice(0, 160)}`);
    return false;
  }
}
