/**
 * R-1377 (audit C-34): a phone that updates takes new exercises and new names only when CATALOG_VERSION went up. A forgotten
 * number means that only new installs get them. So the version and the library facts that are stored on the phone stand here
 * together. Steps are read from the app itself, so they are not in it.
 */
import { createHash } from 'node:crypto';

import { expect, it } from 'vitest';

import { CATALOG, CATALOG_VERSION } from '@/tracker/catalog/exerciseCatalog';

/** The stored facts of the library with their version. Changed the library? Raise CATALOG_VERSION first, then write both here. */
const STORED = { version: 2, facts: '92c5525e7c6fce4a' };

const facts = (rows: typeof CATALOG) =>
  createHash('sha256')
    .update(
      JSON.stringify(
        rows.map((e) => [e.key, e.name, e.aliases, e.linkNames, e.equipment, e.primary, e.secondary, e.type, e.compound, e.incrementKg, e.loadMode, e.bwShare]),
      ),
    )
    .digest('hex')
    .slice(0, 16);

it('a change of the exercise library raises CATALOG_VERSION, so phones that update get it too', () => {
  expect({ version: CATALOG_VERSION, facts: facts(CATALOG) }).toEqual(STORED);
});

it('one new exercise, one new name or one new other name changes the facts; new steps do not', () => {
  const [first, ...rest] = CATALOG;
  expect(facts(CATALOG.slice(1))).not.toBe(STORED.facts);
  expect(facts([{ ...first, name: 'New name' }, ...rest])).not.toBe(STORED.facts);
  expect(facts([{ ...first, aliases: [...first.aliases, 'other'] }, ...rest])).not.toBe(STORED.facts);
  expect(facts([{ ...first, steps: ['One.', 'Two.'] }, ...rest])).toBe(STORED.facts);
});
