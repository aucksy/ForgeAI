/**
 * R-1003 (12 Dec 2026): the server and the admin app each keep a hand-typed list of which alert kinds are news
 * ('info': gone from the number once seen) and which are jobs ('action': stay until done). They drifted: fee_due
 * (0126) was news in the app but a job on the server, so each day's item stayed in the bell number for 30 days.
 * This guard reads the server's list from the NEWEST migration that defines _alert_needs and holds it equal to the
 * app's 'info' kinds, apart from the written KNOWN list. Move a kind in one list, and this fails until the other
 * list moves with it, or the difference is written down here with its reason.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { HANDLED_BY } from '../../src/crm/logic/alertHandled';
import * as BG from '../../src/crm/logic/bellGroups';
import { GYM_ALERT_KINDS } from '../../src/crm/logic/gymAlerts';

const MIGRATIONS = join(__dirname, '../../../../supabase/migrations');

/**
 * App says news, server says job, on purpose. pin_reset: as news the server would move it to History after 7 days
 * even if nobody opened it, and call it done; a security notice must not vanish unseen (docs/designs/R-1003.md s4).
 * The notifications redesign gives it real buttons and a done rule, and then removes it from here.
 * support_open (R-1224, 0179): the same reason; the server takes it off a person's list once that person opened it.
 * plan_payment_refused (R-1235, 0192): the same reason; the server closes it when the owner sends the payment again.
 */
const KNOWN_APP_INFO_SERVER_ACTION = ['pin_reset', 'support_open', 'plan_payment_refused'];

/** The body of the last `_alert_needs` definition, from the highest-numbered migration that has one. */
function newestAlertNeeds(): { file: string; body: string } {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
  let found: { file: string; body: string } | null = null;
  for (const file of files) {
    const sql = readFileSync(join(MIGRATIONS, file), 'utf8');
    const parts = sql.split(/create or replace function public\._alert_needs\(/i);
    if (parts.length < 2) continue;
    const last = parts[parts.length - 1];
    const end = last.indexOf('$$;');
    found = { file, body: end >= 0 ? last.slice(0, end) : last };
  }
  if (!found) throw new Error('no migration defines public._alert_needs');
  return found;
}

/** The kinds in the server's "p_kind in (...)" news list. */
function serverInfoKinds(body: string): string[] {
  const m = body.match(/p_kind\s+in\s*\(([^)]*)\)/i);
  if (!m) throw new Error('the news list (p_kind in (...)) was not found in _alert_needs');
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
}

describe('R-1003: server and admin app agree on which alerts are news', () => {
  const { file, body } = newestAlertNeeds();
  const server = serverInfoKinds(body);
  // friend_referred is news only when it points at a member page: both sides keep that as a route rule, not a kind.
  const app = GYM_ALERT_KINDS.filter((k) => HANDLED_BY[k] === 'info').sort();
  const appMinusKnown = app.filter((k) => !KNOWN_APP_INFO_SERVER_ACTION.includes(k));

  it(`the news list in ${file} equals the app's 'info' kinds (plus the server-only test alert, minus the known list)`, () => {
    expect(server.filter((k) => k !== 'test_alert')).toEqual(appMinusKnown);
  });

  it('every known difference is still a real difference (remove it here when the lists agree)', () => {
    for (const k of KNOWN_APP_INFO_SERVER_ACTION) {
      expect(app).toContain(k);
      expect(server).not.toContain(k);
    }
  });

  it("the browser tests' fake server (e2e/support.mjs) uses the server's list exactly", () => {
    const fake = readFileSync(join(__dirname, '../../e2e/support.mjs'), 'utf8');
    const m = fake.match(/box\.info\s*=\s*\[([^\]]*)\]/);
    expect(m, 'box.info = [...] in e2e/support.mjs').not.toBeNull();
    const kinds = [...(m?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
    expect(kinds).toEqual(server);
  });

  it('fees due is news on both sides', () => {
    expect(server).toContain('fee_due');
    expect(app).toContain('fee_due');
  });

  it('both sides keep the friend_referred route rule', () => {
    expect(body).toMatch(/p_kind\s*=\s*'friend_referred'\s+and\s+coalesce\(p_route,\s*''\)\s*<>\s*'\/enquiries'/);
  });

  it('R-1007: the bell\'s kind table agrees: its news kinds plus fee_due, new_pin_ask, owner_back and stopped_coming (news for the count, a job on the board) are the server\'s list', () => {
    const band = (BG as unknown as { BELL_BAND?: Record<string, string> }).BELL_BAND ?? {};
    const news = Object.keys(band).filter((k) => band[k] === 'info');
    expect([...news, 'fee_due', 'new_pin_ask', 'owner_back', 'stopped_coming'].sort()).toEqual(server.filter((k) => k !== 'test_alert'));
  });
});
