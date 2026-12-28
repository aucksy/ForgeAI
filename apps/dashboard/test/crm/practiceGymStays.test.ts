/** R-1400 (F646): the practice gym of a new owner stays in this browser; an own gym goes online as before. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { onlineCardFor } from '../../src/crm/auth/GoOnlineCard';
import type { Person } from '../../src/crm/auth/signin';
import { DEMO_GYM_ID } from '../../src/crm/data/demo';

const G = { gymId: DEMO_GYM_ID };
const R = { gymId: 'gym-of-its-own' };
const person = { staffId: 's1', name: 'Ramesh Sharma', role: 'owner' } as Person;

describe('the card in Settings', () => {
  it.each([
    ['nothing kept, own gym', null, R, 'put-online'],
    ['nothing kept, practice gym', null, G, 'demo-browser'],
    ['demo with a shop, practice gym', { demo: true, person: null }, G, 'demo'],
    ['demo with a shop, own gym', { demo: true, person: null }, R, 'demo'],
    ['stopped half-way, own gym', { demo: false, person }, R, 'put-online'],
    ['stopped half-way, practice gym', { demo: false, person }, G, 'demo-browser'],
    ['demo and a person, practice gym', { demo: true, person }, G, 'demo'],
    ['demo and a person, own gym', { demo: true, person }, R, 'put-online'],
    ['the shop is on, own gym', { demo: false, person: null }, R, 'put-online'],
    ['the shop is on, practice gym', { demo: false, person: null }, G, 'demo-browser'],
  ] as const)('%s', (_name, pending, gym, card) => {
    expect(onlineCardFor(pending, gym)).toBe(card);
  });
});

it('a practice gym that another tab opened is stopped before anything goes up', () => {
  const card = readFileSync(join(__dirname, '../../src/crm/auth/GoOnlineCard.tsx'), 'utf8');
  const go = card.slice(card.indexOf('const go = async () => {'), card.indexOf('adopt(signed,'));
  const at = (words: string) => {
    expect(go.split(words), words).toHaveLength(2);
    return go.indexOf(words);
  };
  expect(at('return setError(DEMO_STAYS_WORDS)')).toBeLessThan(at('setBusy(true)'));
  expect(at('throw new DemoStays()')).toBeLessThan(at('uploadSnapshot('));
});
