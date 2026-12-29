/**
 * F586 (owner, 23 Dec 2026): "Invite & QR poster" at the bottom right of every page, above the AI Assistant's button.
 * The two rules that need no screen: where it stands, and on which pages it is not shown. The screen itself:
 * e2e/invite-button-uat.spec.mjs.
 */
import { describe, expect, it } from 'vitest';

import { inviteBottom, inviteHiddenOn, inviteRight } from '../../src/crm/ui/InviteFab';

describe('where the invite button stands', () => {
  it('is above the AI Assistant button with a 12 px gap, on a phone and on a computer', () => {
    // The AI button: a phone 90 px up and 48 px tall, a computer 28 px up and 52 px tall (AssistantFab.tsx).
    expect(inviteBottom(true, true)).toBe('calc(150px + env(safe-area-inset-bottom))');
    expect(inviteBottom(false, true)).toBe('92px');
  });

  it('takes the AI Assistant button\'s place when there is none, so no empty gap shows', () => {
    expect(inviteBottom(true, false)).toBe('calc(90px + env(safe-area-inset-bottom))');
    expect(inviteBottom(false, false)).toBe('28px');
  });

  it('F658: on a phone\'s Today page it stands low, beside the AI Assistant button with a 12 px gap', () => {
    expect(inviteBottom(true, true, true)).toBe('calc(68px + env(safe-area-inset-bottom))');
    expect(inviteBottom(true, false, true)).toBe('calc(68px + env(safe-area-inset-bottom))');
    expect(inviteRight(true, true, true)).toBe(76);
    expect(inviteRight(true, false, true)).toBe(16);
    // Every other page and every computer stay as they were.
    expect(inviteRight(true, true, false)).toBe(16);
    expect(inviteBottom(false, true, true)).toBe('92px');
    expect(inviteRight(false, true, true)).toBe(28);
  });
});

describe('the pages without the invite button', () => {
  it('is not on the page it opens, nor on the check-in poster page, nor on the AI Assistant page', () => {
    expect(inviteHiddenOn(['settings', 'invite'])).toBe(true);
    expect(inviteHiddenOn(['attendance', 'qr'])).toBe(true);
    expect(inviteHiddenOn(['assistant'])).toBe(true);
  });

  it('is on every other page, Today and the other settings pages included', () => {
    for (const page of [[], ['attendance'], ['members'], ['members', 'm1'], ['money'], ['more'], ['settings'], ['settings', 'people'], ['invite']]) {
      expect(inviteHiddenOn(page), `/${page.join('/')}`).toBe(false);
    }
  });
});
