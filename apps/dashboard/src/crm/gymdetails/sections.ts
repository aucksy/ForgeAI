/**
 * R-1022 (ADM-2, 12 Dec 2026): ONE Gym details page (owner, 10 Dec 2026). The left list of sections with a status pill
 * each: Basics, Brand, Hours, Payments, Web page, Plans (admin prototype v2, frames S1-S3). Design: docs/designs/R-1022.md.
 * PURE.
 */
export type SectionId = 'basics' | 'brand' | 'hours' | 'payments' | 'web' | 'plans';

export interface SectionPill {
  tone: 'done' | 'todo' | 'info';
  text: string;
}

export interface GymSection {
  id: SectionId;
  label: string;
  path: string;
  pill: SectionPill | null;
}

export interface SectionsInput {
  role: 'owner' | 'staff';
  /** Gym web pages are open to visitors (the Worker's GYM_PAGES switch). */
  pagesOpen: boolean;
  gym: { name?: string | null; phone?: string | null; upiId?: string | null };
  pagePublished: boolean;
  plans: number;
}

const ORDER: readonly SectionId[] = ['basics', 'brand', 'hours', 'payments', 'web', 'plans'];
const LABEL: Record<SectionId, string> = {
  basics: 'Basics',
  brand: 'Brand',
  hours: 'Hours',
  payments: 'Payments',
  web: 'Web page',
  plans: 'Plans',
};
/** The front desk sees when the gym is open and the web page's address, as before; the rest is the owner's. */
const STAFF: readonly SectionId[] = ['hours', 'web'];

export const gymSectionPath = (id: SectionId): string => `/gym/${id}`;

const filled = (v: string | null | undefined): boolean => Boolean(v && v.trim());
const toFinish = (n: number): SectionPill => (n === 0 ? { tone: 'done', text: 'Done' } : { tone: 'todo', text: `${n} to finish` });

function pillOf(id: SectionId, o: SectionsInput): SectionPill | null {
  switch (id) {
    case 'basics':
      return toFinish([o.gym.name, o.gym.phone].filter((v) => !filled(v)).length);
    case 'payments':
      return toFinish(filled(o.gym.upiId) ? 0 : 1);
    case 'web':
      return o.pagePublished ? { tone: 'done', text: 'Live' } : { tone: 'todo', text: 'Not live' };
    case 'plans':
      return o.plans === 0 ? { tone: 'todo', text: 'No plans yet' } : { tone: 'info', text: o.plans === 1 ? '1 plan' : `${o.plans} plans` };
    default:
      return null;
  }
}

function allowed(role: 'owner' | 'staff', pagesOpen: boolean): SectionId[] {
  return ORDER.filter((id) => (role === 'owner' || STAFF.includes(id)) && (id !== 'web' || pagesOpen));
}

export function gymSections(o: SectionsInput): GymSection[] {
  return allowed(o.role, o.pagesOpen).map((id) => ({ id, label: LABEL[id], path: gymSectionPath(id), pill: pillOf(id, o) }));
}

/** The section an address opens for this person: a section they may not see opens their first one. */
export function sectionToOpen(role: 'owner' | 'staff', wanted: string | undefined, pagesOpen: boolean): SectionId {
  const list = allowed(role, pagesOpen);
  return (list as string[]).includes(wanted ?? '') ? (wanted as SectionId) : list[0]!;
}

/** The old Settings addresses (Get started, What's new, bookmarks) and the section each now opens. */
export function oldSettingsSection(id: string | undefined): SectionId | null {
  if (id === 'branding') return 'brand';
  if (id === 'timings') return 'hours';
  if (id === 'web-page') return 'web';
  if (id === 'payments') return 'payments';
  return null;
}
