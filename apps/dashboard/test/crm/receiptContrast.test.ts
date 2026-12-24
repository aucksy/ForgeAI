/**
 * The printed receipt's text greys must be readable on its white paper (axe, 16 Oct 2026:
 * "of ₹10,000" and "Computer-generated receipt…" were #7C818E on white, 3.89:1, under the
 * 4.5:1 WCAG AA bar). Every ink in the receipt's PAPER palette is checked against white.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { contrastRatio } from '@forgeai/theme';

const src = readFileSync(resolve(__dirname, '../../src/crm/ui/ReceiptPaper.tsx'), 'utf8');
const paper = src.slice(src.indexOf('const PAPER = {'), src.indexOf('} as const;', src.indexOf('const PAPER = {')));
const inks = [...paper.matchAll(/^\s*(ink\w*|void|good):\s*'(#[0-9A-Fa-f]{6})'/gm)].map((m) => ({ name: m[1], hex: m[2] }));

describe('receipt paper text contrast', () => {
  it('finds the receipt inks', () => {
    expect(inks.map((i) => i.name)).toContain('ink');
    expect(inks.map((i) => i.name)).toContain('inkSoft');
  });

  it('every ink reads at 4.5:1 or better on white', () => {
    for (const { name, hex } of inks) {
      expect(contrastRatio(hex, '#FFFFFF'), `${name} ${hex}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('F470: the words on the green payment card read at 4.5:1 or better too', () => {
    const green = /goodPaper: '(#[0-9A-Fa-f]{6})'/.exec(paper)![1]!;
    for (const { name, hex } of inks.filter((i) => ['ink', 'good'].includes(i.name!))) {
      expect(contrastRatio(hex!, green), `${name} on the card`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the styles use only the paper\'s own colours, so no other grey can slip in', () => {
    const css = readFileSync(resolve(__dirname, '../../src/index.css'), 'utf8');
    const used = [...css.matchAll(/^[^\n]*\.rcpt[^{]*\{([^}]*)\}/gm)].flatMap((m) => [...m[1]!.matchAll(/#[0-9A-Fa-f]{3,8}\b/g)].map((c) => c[0].toUpperCase()));
    expect(used.length).toBeGreaterThan(5);
    const allowed = [...paper.matchAll(/#[0-9A-Fa-f]{6}/g)].map((c) => c[0].toUpperCase());
    expect(used.filter((c) => !allowed.includes(c))).toEqual([]);
    // The rule colour is for lines, never for words.
    expect(css).not.toMatch(/\.rcpt[^}]*[^-]color: #(D8DBE2|9AA0AC)/i);
  });

  it('the old 3.9:1 grey is gone from the receipt', () => {
    expect(src).not.toMatch(/#7C818E/i);
  });
});
