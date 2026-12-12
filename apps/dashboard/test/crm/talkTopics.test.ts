/**
 * R-1008 (owner, 12 Dec 2026): members pick what their message is about; the gym's fixed routing decides who reads it.
 * The admin side:
 *  - the admin copy of the routing table equals the server's _talk_readers in 0158 (24 cells), the same guard as
 *    R-1003's alertNeedsSameList, so Settings "Who handles each topic" can never say other than the server does;
 *  - Settings rows and footnotes in the board's words (feedback about a person stays owner-only: the approved plan,
 *    lead 12 Dec; only the footnote words differ from the board);
 *  - the topic chip on each thread in Member messages; an old thread keeps its "To:" line;
 *  - a trainer's note and filters follow the table (trainers now read My workout feedback and complaints);
 *  - every new line has its Hinglish twin.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MEMBER_MESSAGE_WORDS, talkFilters, talkThreadFrom, talkToLine, type TalkKind } from '../../src/crm/logic/memberMessages';
import {
  ROUTING_ROWS,
  ROUTING_WORDS,
  ROUTING_WORDS_HI,
  TALK_TOPICS,
  TOPIC_READERS,
  TOPIC_WORDS,
  TOPIC_WORDS_HI,
  topicChip,
  type TalkTopic,
} from '../../src/crm/logic/talkTopics';

const KINDS: TalkKind[] = ['question', 'feedback', 'complaint'];

describe('the admin table is the server table (0158), all 24 cells', () => {
  it('matches the migration', () => {
    const sql = readFileSync(join(__dirname, '../../../../supabase/migrations/0158_message_topics.sql'), 'utf8');
    const cells = new Map<string, string>();
    for (const m of sql.matchAll(/\('(question|feedback|complaint)',\s*'([a-z_]+)',\s*array\[([^\]]*)\]\)/g)) {
      cells.set(`${m[1]}/${m[2]}`, m[3].replace(/['\s]/g, '').split(',').sort().join(','));
    }
    expect(cells.size).toBe(24);
    for (const k of KINDS) for (const t of TALK_TOPICS) expect([...TOPIC_READERS[k][t]].sort().join(','), `${k}/${t}`).toBe(cells.get(`${k}/${t}`));
  });
  it('matches the member app copy', () => {
    const src = readFileSync(join(__dirname, '../../../mobile/src/shop/talkTopics.ts'), 'utf8');
    const body = src.slice(src.indexOf('TOPIC_READERS'));
    for (const k of KINDS) {
      const row = body.slice(body.indexOf(`${k}: {`));
      for (const t of TALK_TOPICS) {
        const m = row.match(new RegExp(`\\b${t}: \\[([^\\]]*)\\]`));
        expect(m?.[1].replace(/['\s]/g, '').split(',').sort().join(','), `${k}/${t}`).toBe([...TOPIC_READERS[k][t]].sort().join(','));
      }
    }
  });
});

describe('Settings: Who handles each topic (board, owner frame 3)', () => {
  it('rows in the board order and words', () => {
    expect(ROUTING_ROWS.map((r) => `${r.label}: ${r.who}`)).toEqual([
      'My workout: Trainers, you',
      'A trainer: Only you*',
      'Front desk staff: Only you*',
      'Cleanliness: Front desk, you',
      'Machines: Front desk, you',
      'Fees and payments: Front desk, you',
      'Timings: Front desk, you',
      'Something else: Front desk, you†',
    ]);
  });
  it('title, line and footnotes are true for an owner who also trains', () => {
    expect(ROUTING_WORDS.title).toBe('Who handles each topic');
    expect(ROUTING_WORDS.intro).toBe('You always see every message. A complaint about a trainer or the front desk goes only to you.');
    expect(ROUTING_WORDS.foot).toEqual(['* Questions on these go to the front desk too.', '† Complaints go only to you.']);
  });
  it('the rows say what the table says', () => {
    for (const r of ROUTING_ROWS) {
      const c = TOPIC_READERS.complaint[r.topic];
      if (r.who.startsWith('Only you')) expect(c).toEqual(['owner']);
      if (r.who.startsWith('Trainers')) expect(c).toContain('trainers');
    }
  });
});

describe('Member messages: the topic chip', () => {
  const base = { id: 't1', kind: 'complaint', createdAt: 1, lastAt: 1, name: 'Ravi', messages: [{ id: 'm1', text: 'Broken', at: 1, fromGym: false }] };
  it('a topic thread shows its chip and no "To:" line', () => {
    const t = talkThreadFrom({ ...base, topic: 'machines' });
    expect(t?.topic).toBe('machines');
    expect(topicChip(t?.topic ?? null)).toBe('Machines');
    expect(talkToLine(t!)).toBeNull();
  });
  it('an old thread keeps its "To:" line and no chip', () => {
    const t = talkThreadFrom({ ...base, to: 'owner' });
    expect(t?.topic ?? null).toBeNull();
    expect(topicChip(null)).toBeNull();
    expect(talkToLine(t!)).toBe(MEMBER_MESSAGE_WORDS.toOwner);
  });
});

describe('trainers', () => {
  it('get the Feedback and Complaints filters when they read My workout ones', () => {
    expect(talkFilters('staff', true, true)).toEqual(['all', 'question', 'feedback', 'complaint']);
  });
  it('their note no longer promises "never"', () => {
    expect(MEMBER_MESSAGE_WORDS.trainerNote).toBe('You see messages about "My workout". Messages about a trainer, the front desk and other topics go to the owner and the front desk.');
  });
});

describe('Hinglish', () => {
  it('every topic and Settings line has its twin', () => {
    for (const t of TALK_TOPICS as TalkTopic[]) expect(TOPIC_WORDS_HI[t], t).toBeTruthy();
    expect(Object.keys(TOPIC_WORDS_HI).sort()).toEqual(Object.keys(TOPIC_WORDS).sort());
    expect(ROUTING_WORDS_HI.title).toBeTruthy();
    expect(ROUTING_WORDS_HI.intro).toBeTruthy();
    expect(ROUTING_WORDS_HI.foot).toHaveLength(2);
  });
});

// HOLD MARKER (lead, 12 Dec 2026): this branch must not go green, because green lands by itself and R-1008 must land
// after R-1007 (the bell). Delete this block only when the lead says R-1007 has landed.
describe('R-1008 hold', () => {
  it('waits for R-1007 to land (delete this block when the lead says so)', () => {
    expect('R-1007 not landed yet').toBe('R-1007 landed');
  });
});
