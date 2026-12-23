/**
 * R-908 guard (owner, 5 Dec 2026 ~15:15 IST, "Yes, hide it"): the round help button is never drawn on the consent
 * and join screens. On the terms sheet it sat on the "Get news from your gym" switch at large text (phone run
 * 47485024837); on the join screen it took the sharing switch's tap.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { HIDDEN_ON_SHEETS, listEndRoom, showsFloatingButton } from '@/lib/feedbackButton';

const APP = resolve(__dirname, '../../src/app');
const on = { enabled: true, keyboardOpen: false, unread: 0, undoBars: 0 };

/** Every route the list covers, as the phone sees its address, and the route file that draws it. */
const SCREENS: { path: string; file: string }[] = [
  { path: '/terms-changed', file: 'terms-changed.tsx' },
  { path: '/j/ABC123', file: 'j/[code].tsx' },
  // R-917 / R-872: the join's next step (the verify screen) has none either.
  { path: '/verify-gym', file: 'verify-gym.tsx' },
  // R-1135: "Add your photo", the step after "Ask the desk to add me".
  { path: '/desk-photo', file: 'desk-photo.tsx' },
];

describe('R-908: no round help button on consent and join screens', () => {
  it('the list names exactly the terms sheet, the join screen, the verify screen and the photo page', () => {
    expect([...HIDDEN_ON_SHEETS].sort()).toEqual(['/desk-photo', '/j', '/terms-changed', '/verify-gym']);
  });

  it.each(SCREENS)('$path: route file exists and the button is not drawn (also with a reply waiting)', ({ path, file }) => {
    expect(existsSync(resolve(APP, file))).toBe(true);
    expect(showsFloatingButton({ ...on, pathname: path })).toBe(false);
    expect(showsFloatingButton({ ...on, unread: 2, pathname: path })).toBe(false);
    expect(showsFloatingButton({ ...on, pathname: `${path}/` })).toBe(false);
    expect(showsFloatingButton({ ...on, pathname: `${path}?from=link` })).toBe(false);
    expect(listEndRoom(path, 24)).toBe(0);
  });

  it('normal screens keep the button, including ones whose names only start the same', () => {
    for (const path of ['/', '/workout', '/progress', '/settings', '/journal', '/terms-changed-old']) {
      expect(showsFloatingButton({ ...on, pathname: path })).toBe(true);
    }
  });
});
