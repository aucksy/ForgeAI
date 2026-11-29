import { describe, expect, it } from 'vitest';

import { gymChoiceLabel, gymChoicesFrom, pickGymFrom, PickGymError, roleWord } from '../../src/crm/auth/gymPick';

// R-653 (A-02, supabase 0121): a mobile number on two gym businesses asks "Which gym?" instead of opening the one
// seen last (sign-in) or resetting every gym (Forgot PIN).
describe('Which gym?', () => {
  const answer = {
    error: 'PICK_GYM',
    gyms: [
      { gymId: 'g1', gymName: 'Iron Temple', role: 'owner', madeAt: '2026-11-03T10:00:00Z' },
      { gymId: 'g2', gymName: 'Iron Temple', role: 'staff', madeAt: '2025-02-01T10:00:00Z' },
      { gymId: 'g3', gymName: 'Body Shop', role: 'trainer', madeAt: '2026-01-01T00:00:00Z' },
    ],
  };

  it('reads the PICK_GYM answer into a list; anything else is not a pick', () => {
    const pick = pickGymFrom(answer);
    expect(pick).toBeInstanceOf(PickGymError);
    expect(pick?.gyms.map((g) => g.gymId)).toEqual(['g1', 'g2', 'g3']);
    expect(pickGymFrom({ error: 'WRONG_CODE' })).toBeNull();
    expect(pickGymFrom({ gymId: 'g1', sessionKey: 'k' })).toBeNull();
    expect(pickGymFrom(null)).toBeNull();
    // A list of one (or none) is not a choice.
    expect(pickGymFrom({ error: 'PICK_GYM', gyms: [answer.gyms[0]] })).toBeNull();
  });

  it('drops broken entries and keeps a name for each gym', () => {
    const list = gymChoicesFrom([{ gymId: '' }, 'x', { gymId: 'g9', gymName: '  ', role: 'owner' }]);
    expect(list).toEqual([{ gymId: 'g9', gymName: 'Your gym', role: 'owner', madeAt: 0 }]);
    expect(gymChoicesFrom('nope')).toEqual([]);
  });

  it('says the gym and the role; two gyms with one name also say since when each is on MettleUp', () => {
    const list = gymChoicesFrom(answer.gyms);
    expect(gymChoiceLabel(list, list[0])).toBe('Iron Temple · Owner · on MettleUp since Nov 2026');
    expect(gymChoiceLabel(list, list[1])).toBe('Iron Temple · Staff · on MettleUp since Feb 2025');
    expect(gymChoiceLabel(list, list[2])).toBe('Body Shop · Trainer');
    expect(roleWord('desk')).toBe('Staff');
  });
});
