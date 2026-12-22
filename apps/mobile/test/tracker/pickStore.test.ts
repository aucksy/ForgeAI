/** F438 part A, task 1.1: the ticked body parts (kept in body order) and the picks (kept in pick order). */
import { beforeEach, describe, expect, it } from 'vitest';

import { PART_LABEL, PART_ORDER, usePickStore } from '@/tracker/store/pickStore';

const s = () => usePickStore.getState();

beforeEach(() => s().clear());

describe('pickStore', () => {
  it('several body parts: Arms then Chest are kept in body order', () => {
    s().togglePart('arm');
    s().togglePart('chest');
    expect(s().parts).toEqual(['chest', 'arm']);
  });
  it('untick the only part: Chest twice leaves nothing ticked', () => {
    s().togglePart('chest');
    s().togglePart('chest');
    expect(s().parts).toEqual([]);
  });
  it('untick the first pick: the second moves up to first', () => {
    s().togglePick('A');
    s().togglePick('B');
    s().togglePick('A');
    expect(s().picks).toEqual(['B']);
  });
  it('negative: clear() empties both', () => {
    s().togglePart('leg');
    s().togglePick('A');
    s().clear();
    expect(s().parts).toEqual([]);
    expect(s().picks).toEqual([]);
  });
  it('six tiles in order, with the words members read', () => {
    expect(PART_ORDER.map((p) => PART_LABEL[p])).toEqual(['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core']);
  });
});
