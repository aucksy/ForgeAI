/**
 * T155 (R-1283): the iPhone share picture came out 3240 pixels wide with the workout in its top left corner.
 * exportBox gives the size to ask the native drawing part for (iPhone counts points, Android counts pixels);
 * pngSize reads the size of the picture that was really made, so a wrong one is written to the log.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { exportBox, pngSize } from '@/tracker/share/exportSize';

const SIZES = [
  { width: 1080, height: 1080 },
  { width: 1080, height: 1350 },
  { width: 1080, height: 1920 },
];

/** The first 33 bytes of a PNG of this size: the signature and the whole IHDR part (its checksum left at 0). */
function pngHeader(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

describe('T155: the size to ask for', () => {
  it('his reported case: a 1080 x 1350 picture on a 3x iPhone is asked for as 360 x 450 points', () => {
    expect(exportBox({ width: 1080, height: 1350 }, 'ios', 3)).toEqual({ width: 360, height: 450 });
  });

  for (const scale of [3, 2]) {
    for (const p of SIZES) {
      it(`iPhone ${scale}x, ${p.width} x ${p.height}: whole points that come out as exactly the picked pixels`, () => {
        const box = exportBox(p, 'ios', scale);
        // The native part cuts decimals, so a part of a point would make the picture smaller.
        expect(Number.isInteger(box.width)).toBe(true);
        expect(Number.isInteger(box.height)).toBe(true);
        expect({ width: box.width * scale, height: box.height * scale }).toEqual(p);
      });
    }
  }

  for (const p of SIZES) {
    it(`Android, ${p.width} x ${p.height}: the picked size itself, whatever the screen scale`, () => {
      for (const scale of [1, 2.625, 3]) expect(exportBox(p, 'android', scale)).toEqual(p);
    });
  }
});

describe('T155: the size of the picture that was made', () => {
  it('reads a real 1 x 1 PNG', () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    expect(pngSize(png)).toEqual({ width: 1, height: 1 });
  });

  it('reads the picked size, and the wrong size of the old fault', () => {
    expect(pngSize(pngHeader(1080, 1350).toString('base64'))).toEqual({ width: 1080, height: 1350 });
    expect(pngSize(pngHeader(3240, 4050).toString('base64'))).toEqual({ width: 3240, height: 4050 });
  });

  it('reads text that is broken into lines, as the native parts may send it', () => {
    const lines = pngHeader(1080, 1920).toString('base64').replace(/(.{20})/g, '$1\r\n');
    expect(pngSize(lines)).toEqual({ width: 1080, height: 1920 });
  });

  it('gives null for anything that is not a PNG', () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]).toString('base64');
    const noHeaderPart = pngHeader(1080, 1350);
    noHeaderPart.write('IDAT', 12, 'latin1');
    const cut = pngHeader(1080, 1350).subarray(0, 20).toString('base64');
    for (const bad of ['', 'not a picture', '????'.repeat(12), jpeg, noHeaderPart.toString('base64'), cut]) {
      expect(pngSize(bad)).toBeNull();
    }
  });
});

describe('T155: the share sheet uses them', () => {
  const sheet = readFileSync(join(__dirname, '../../src/tracker/components/ShareSheet.tsx'), 'utf8');

  it('asks the native part for the box, and the iPhone drawing on screen is that same box', () => {
    expect(sheet).toMatch(/exportBox\(picture, onIphone\(\) \? 'ios' : 'android', PixelRatio\.get\(\)\)/);
    expect(sheet).toMatch(/\{ width: box\.width, height: box\.height \},\s*\);/);
    expect(sheet).toMatch(/<SceneSvg ref=\{ref\} scene=\{picture\} width=\{box\.width\} \/>/);
    expect(sheet).toMatch(/transform: \[\{ scale: previewW \/ box\.width \}\]/);
  });

  it('still works: Android draws the preview at its on-screen width', () => {
    expect(sheet).toMatch(/<SceneSvg ref=\{ref\} scene=\{picture\} width=\{previewW\} \/>/);
  });

  it('writes the size to the log, and a wrong one as an error', () => {
    expect(sheet).toMatch(/\[share\] picture /);
    expect(sheet).toMatch(/\[ForgeErr\] share picture size /);
  });
});
