/**
 * R-1182 (openspec request-done-by-hand): the parts of verify.md that no test looked at and that need no screen: the
 * words of the help page and What's new. The others: e2e/desk-request-parts.spec.mjs and supabase/tests/0182_parts.sql.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ADMIN_NEWS } from '../../src/crm/logic/whatsNew';

describe('R-1182 part: the help page and What’s new', () => {
  it('R-1182 part: "Use the Today page" says what a request does now, beside the older words', () => {
    const file = readFileSync(join(process.cwd(), '../../deploy/panel/helpArticles.js'), 'utf8');
    const from = file.indexOf("id: 'today-page'");
    expect(from).toBeGreaterThan(0);
    const article = file.slice(from, file.indexOf('screens:', from));
    expect(article).toContain('If you renewed the member on their page, the request closes by itself. If you gave the days of a pause by hand, Approve asks you first.');
    expect(article).toContain('"Requests from the app" lists members who asked to pause or renew their plan. Tap Approve or Decline.');
  });

  it('R-1182 part: What’s new has the two new lines, and the older ones are still there', () => {
    const texts = ADMIN_NEWS.flatMap((e) => e.lines.map((l) => l.text));
    expect(texts).toContain('When you renew a member on their page, their renewal request from the app now closes by itself.');
    expect(texts).toContain('If you already did what a request asks for, "Approve" asks you before it adds anything a second time.');
    expect(texts).toContain('On Today, a tap on a line under "Needs you" now opens that person\'s request. If several people wait, it shows their list.');
  });
});
