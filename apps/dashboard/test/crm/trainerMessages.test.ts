/**
 * R-1253: a trainer cannot open Messages & offers, so he sees no "Sent in the app" list and no WhatsApp button. A trainer
 * is a person of the staff with the Trainer tick (0050); the panel knows only owner and staff.
 */
import { describe, expect, it } from 'vitest';

import { canOpen, navFor, oldMessagesLinkTo, roleOf } from '../../src/crm/auth/permissions';
import { personFromRow } from '../../src/crm/auth/signin';

describe('R-1253: a trainer and Messages & offers', () => {
  // The Trainer tick as the server sends it, and a word for the role that the panel does not know.
  const rows = [
    { staffId: 't1', name: 'Rohit', phone: '9829054321', role: 'staff', trainer: true },
    { staffId: 't2', name: 'Meena', phone: '9829054322', role: 'trainer' },
  ];

  it('the page, a ready message in it, the old Shop link and the menu row are closed to him', () => {
    for (const row of rows) {
      const person = personFromRow(row);
      expect(person?.name).toBe(row.name);
      const role = roleOf({ person });
      expect(canOpen(role, '/messages')).toBe(false);
      expect(canOpen(role, '/messages/birthday')).toBe(false);
      expect(oldMessagesLinkTo(role)).toBe('/shop');
      expect(navFor(role, [{ path: '/messages' }, { path: '/workouts' }])).toEqual([{ path: '/workouts' }]);
    }
  });

  it('the same page is open to an owner', () => {
    expect(canOpen(roleOf({ person: personFromRow({ ...rows[0], role: 'owner' }) }), '/messages')).toBe(true);
  });
});
