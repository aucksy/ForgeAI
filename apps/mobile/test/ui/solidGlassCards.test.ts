/**
 * R-783 (2 Dec 2026, family guard): GlassCard is 88% see-through, and on Android its own shadow shows through as a
 * darker box inside the card (R-782 picture tour-22). GlassCard is frozen, so every caller outside components/ui must
 * give it a solid fill: `backgroundColor: color.surface`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return p.includes(join('components', 'ui')) ? [] : tsxFiles(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

describe('R-783: every GlassCard has a solid fill', () => {
  it('no GlassCard caller leaves the see-through fill', () => {
    const bad: string[] = [];
    for (const f of tsxFiles(join(__dirname, '..', '..', 'src'))) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<GlassCard\b[^>]*>/g)) {
        if (!/backgroundColor:\s*color\.surface/.test(m[0])) bad.push(`${f}: ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
