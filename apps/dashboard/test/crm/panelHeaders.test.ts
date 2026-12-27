/** The panel's own page rules (public/_headers): what the browser may use, and only for the panel itself. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const headers = readFileSync(fileURLToPath(new URL('../../public/_headers', import.meta.url)), 'utf8');

describe('public/_headers', () => {
  it('gives camera (F107), microphone (F201) and location (F221) to the panel itself, and to nobody else', () => {
    const rules = [...headers.matchAll(/^\s+Permissions-Policy: (.+)$/gm)].map((m) => m[1]!.trim());
    expect(rules).toEqual(['camera=(self), microphone=(self), geolocation=(self)']);
  });
});
