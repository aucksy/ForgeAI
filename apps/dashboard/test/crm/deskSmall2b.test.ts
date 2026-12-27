/**
 * R-1207 (openspec desk-small-2, part A), line 35: a receipt whose save is not confirmed has no "Send on WhatsApp",
 * because its number can still change. The real screen: e2e/offline3.spec.mjs and e2e/desk-small-2b.spec.mjs.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('R-1207, line 35: a receipt whose number is not sure', () => {
  it('is not sent: the button is gone before the WhatsApp link is made', () => {
    const text = readFileSync(fileURLToPath(new URL('../../src/crm/ui/ReceiptSend.tsx', import.meta.url)), 'utf8');
    expect(text).toContain('unconfirmedIds.includes(paymentId)');
    const stop = text.search(/if \([^)]*\bunconfirmed\) return null;/);
    expect(stop).toBeGreaterThan(-1);
    expect(stop).toBeLessThan(text.indexOf('whatsAppHref('));
  });
});
