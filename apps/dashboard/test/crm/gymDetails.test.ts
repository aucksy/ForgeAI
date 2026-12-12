/** R-1022 (ADM-2): one Gym details page. The section list, its pills, who sees what, and the old addresses. */
import { describe, expect, it } from 'vitest';

import { gymSections, oldSettingsSection, sectionToOpen } from '../../src/crm/gymdetails/sections';

const base = { role: 'owner' as const, pagesOpen: true, gym: { name: 'Iron Temple', phone: '9000000001', upiId: 'iron@okhdfc' }, pagePublished: true, plans: 3 };

describe('Gym details sections (R-1022)', () => {
  it('the owner sees every section in the approved order', () => {
    expect(gymSections(base).map((s) => s.id)).toEqual(['basics', 'brand', 'hours', 'payments', 'web', 'plans']);
    expect(gymSections(base).map((s) => s.path)).toEqual(['/gym/basics', '/gym/brand', '/gym/hours', '/gym/payments', '/gym/web', '/gym/plans']);
  });

  it('pills: done when the facts are there, "to finish" when not', () => {
    const done = gymSections(base);
    expect(done.find((s) => s.id === 'basics')?.pill).toEqual({ tone: 'done', text: 'Done' });
    expect(done.find((s) => s.id === 'payments')?.pill).toEqual({ tone: 'done', text: 'Done' });
    expect(done.find((s) => s.id === 'web')?.pill).toEqual({ tone: 'done', text: 'Live' });
    expect(done.find((s) => s.id === 'plans')?.pill).toEqual({ tone: 'info', text: '3 plans' });
    const empty = gymSections({ ...base, gym: { name: 'Iron Temple', phone: '', upiId: '' }, pagePublished: false, plans: 0 });
    expect(empty.find((s) => s.id === 'basics')?.pill).toEqual({ tone: 'todo', text: '1 to finish' });
    expect(empty.find((s) => s.id === 'payments')?.pill).toEqual({ tone: 'todo', text: '1 to finish' });
    expect(empty.find((s) => s.id === 'web')?.pill).toEqual({ tone: 'todo', text: 'Not live' });
    expect(empty.find((s) => s.id === 'plans')?.pill).toEqual({ tone: 'todo', text: 'No plans yet' });
    expect(gymSections({ ...base, plans: 1 }).find((s) => s.id === 'plans')?.pill?.text).toBe('1 plan');
  });

  it('the web page section is hidden while gym web pages are closed', () => {
    expect(gymSections({ ...base, pagesOpen: false }).map((s) => s.id)).not.toContain('web');
  });

  it('the front desk sees only Hours and Web page', () => {
    expect(gymSections({ ...base, role: 'staff' }).map((s) => s.id)).toEqual(['hours', 'web']);
    expect(sectionToOpen('staff', 'basics', true)).toBe('hours');
    expect(sectionToOpen('staff', 'web', true)).toBe('web');
    expect(sectionToOpen('owner', undefined, true)).toBe('basics');
    expect(sectionToOpen('owner', 'nonsense', true)).toBe('basics');
    expect(sectionToOpen('owner', 'web', false)).toBe('basics');
  });

  it('every old address opens the matching section', () => {
    expect(oldSettingsSection('branding')).toBe('brand');
    expect(oldSettingsSection('timings')).toBe('hours');
    expect(oldSettingsSection('web-page')).toBe('web');
    expect(oldSettingsSection('payments')).toBe('payments');
    expect(oldSettingsSection('people')).toBeNull();
    expect(oldSettingsSection(undefined)).toBeNull();
  });
});
