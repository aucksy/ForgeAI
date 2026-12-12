/**
 * R-1008 (owner, 12 Dec 2026, "yes to all 5"): members pick WHAT their message is about (8 topics), not who reads it.
 * The gym's fixed routing (server 0158 _talk_readers) decides the readers; a complaint about a trainer or the front
 * desk reaches the owner only. These tests pin:
 *  - the 8 topics, in the board's order, with the board's words;
 *  - the member app's copy of the routing table equals _talk_readers in the migration (24 cells), so the readers
 *    line can never promise other people than the server shows;
 *  - the one readers line per kind and topic (board words), the picked-trainer and no-trainer lines;
 *  - My workout + Question offers the trainer chips; nothing else does;
 *  - a thread from the server keeps its topic; an old thread (no topic) reads as before.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { talkThreadFrom, type TalkKind } from '../../src/shop/gymTalk';
import {
  TALK_TOPICS,
  TOPIC_READERS,
  TOPIC_WORDS,
  TOPIC_UI,
  canSendTopic,
  isTalkTopic,
  topicHeading,
  topicNeedsTrainerPick,
  topicReadersLine,
  type TalkTopic,
} from '../../src/shop/talkTopics';

const KINDS: TalkKind[] = ['question', 'feedback', 'complaint'];

describe('the 8 topics (board "Complaints", member frame 1)', () => {
  it('are in the board order with the board words', () => {
    expect(TALK_TOPICS.map((t) => TOPIC_WORDS[t])).toEqual([
      'My workout', 'A trainer', 'Front desk staff', 'Cleanliness', 'Machines', 'Fees and payments', 'Timings', 'Something else',
    ]);
    expect(TALK_TOPICS).toEqual(['workout', 'trainer', 'desk_staff', 'cleanliness', 'machines', 'fees', 'timings', 'other']);
  });
  it('knows a topic key only', () => {
    expect(isTalkTopic('machines')).toBe(true);
    expect(isTalkTopic('parking')).toBe(false);
    expect(isTalkTopic(null)).toBe(false);
  });
  it('carries the screen words from the board', () => {
    expect(TOPIC_UI.step1).toBe('What do you want to send?');
    expect(TOPIC_UI.step2).toBe('What is your message about?');
    expect(TOPIC_UI.hint).toBe('For example: The treadmill near the window is not working.');
    expect(TOPIC_UI.send).toBe('Send message');
    expect(TOPIC_UI.sent).toBe("Sent. Your gym's reply will show here.");
  });
});

describe('the routing table is the server table (0158 _talk_readers), all 24 cells', () => {
  // Written out by hand from the owner-approved table (docs/designs/R-1008.md section 6).
  const want: Record<TalkKind, Record<TalkTopic, string>> = {
    question: { workout: 'owner,trainers', trainer: 'desk,owner', desk_staff: 'desk,owner', cleanliness: 'desk,owner', machines: 'desk,owner', fees: 'desk,owner', timings: 'desk,owner', other: 'desk,owner' },
    feedback: { workout: 'owner,trainers', trainer: 'owner', desk_staff: 'owner', cleanliness: 'desk,owner', machines: 'desk,owner', fees: 'desk,owner', timings: 'desk,owner', other: 'desk,owner' },
    complaint: { workout: 'owner,trainers', trainer: 'owner', desk_staff: 'owner', cleanliness: 'desk,owner', machines: 'desk,owner', fees: 'desk,owner', timings: 'desk,owner', other: 'owner' },
  };
  it('the app copy matches the approved table', () => {
    for (const k of KINDS) for (const t of TALK_TOPICS) expect([...TOPIC_READERS[k][t]].sort().join(','), `${k}/${t}`).toBe(want[k][t]);
  });
  it('the migration matches the approved table', () => {
    const sql = readFileSync(join(__dirname, '../../../../supabase/migrations/0158_message_topics.sql'), 'utf8');
    // The server table is written one cell per line: ('kind', 'topic', array['owner', ...]).
    const cells = new Map<string, string>();
    for (const m of sql.matchAll(/\('(question|feedback|complaint)',\s*'([a-z_]+)',\s*array\[([^\]]*)\]\)/g)) {
      cells.set(`${m[1]}/${m[2]}`, m[3].replace(/['\s]/g, '').split(',').sort().join(','));
    }
    expect(cells.size).toBe(24);
    for (const k of KINDS) for (const t of TALK_TOPICS) expect(cells.get(`${k}/${t}`), `${k}/${t}`).toBe(want[k][t]);
  });
  it('a complaint about a trainer or the front desk never reaches the desk or a trainer', () => {
    for (const t of ['trainer', 'desk_staff'] as TalkTopic[]) expect(TOPIC_READERS.complaint[t]).toEqual(['owner']);
  });
});

describe('the readers line (one line under the tiles)', () => {
  const g = 'Crispy Curves';
  it('desk topics', () => {
    expect(topicReadersLine('complaint', 'machines', g, { hasTrainers: true })).toBe('The owner and the front desk staff at Crispy Curves read this.');
  });
  it('about a person: owner only, true even when the owner also trains', () => {
    expect(topicReadersLine('complaint', 'trainer', g, { hasTrainers: true })).toBe('Only the owner of Crispy Curves reads this. Trainers and front desk staff never see it.');
    expect(topicReadersLine('feedback', 'desk_staff', g, { hasTrainers: true })).toBe('Only the owner of Crispy Curves reads this. Trainers and front desk staff never see it.');
    expect(topicReadersLine('complaint', 'other', g, { hasTrainers: true })).toBe('Only the owner of Crispy Curves reads this. Trainers and front desk staff never see it.');
  });
  it('My workout: trainers, with a nudge to A trainer for a complaint about one', () => {
    expect(topicReadersLine('complaint', 'workout', g, { hasTrainers: true })).toBe('Your trainers and the owner at Crispy Curves read this. About a trainer? Pick A trainer.');
  });
  it('a picked trainer', () => {
    expect(topicReadersLine('question', 'workout', g, { hasTrainers: true, trainerName: 'Tara Singh' })).toBe('Tara Singh and the owner of Crispy Curves read this.');
  });
  it('a gym with no trainers listed', () => {
    expect(topicReadersLine('question', 'workout', g, { hasTrainers: false })).toBe('The owner of Crispy Curves reads this.');
  });
  it('no gym name', () => {
    expect(topicReadersLine('question', 'timings', '  ', { hasTrainers: true })).toBe('The owner and the front desk staff at your gym read this.');
  });
});

describe('what the screen offers', () => {
  it('the trainer chips only for a My workout question', () => {
    for (const k of KINDS) for (const t of TALK_TOPICS) expect(topicNeedsTrainerPick(k, t), `${k}/${t}`).toBe(k === 'question' && t === 'workout');
  });
  it('Send stays off until a kind, a topic and some words', () => {
    expect(canSendTopic(null, 'machines', 'x')).toBe(false);
    expect(canSendTopic('complaint', null, 'x')).toBe(false);
    expect(canSendTopic('complaint', 'machines', '   ')).toBe(false);
    expect(canSendTopic('complaint', 'machines', 'Broken')).toBe(true);
  });
  it('the sent message heading (member frame 3)', () => {
    expect(topicHeading('complaint', 'machines')).toBe('Complaint · Machines');
    expect(topicHeading('question', null)).toBe('Question');
  });
});

describe('threads from the server', () => {
  const base = { id: 't1', kind: 'complaint', createdAt: 1, messages: [{ id: 'm1', text: 'Broken', at: 1, fromGym: false }] };
  it('keep their topic', () => {
    expect(talkThreadFrom({ ...base, topic: 'machines' })?.topic).toBe('machines');
  });
  it('old threads (no topic) and unknown topics read as before', () => {
    expect(talkThreadFrom(base)?.topic ?? null).toBeNull();
    expect(talkThreadFrom({ ...base, topic: 'parking' })?.topic ?? null).toBeNull();
    expect(talkThreadFrom(base)?.kind).toBe('complaint');
  });
});
