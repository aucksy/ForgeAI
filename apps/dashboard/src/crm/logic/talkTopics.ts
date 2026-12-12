/**
 * R-1008 (owner, 12 Dec 2026, "yes to all 5"; note docs/designs/R-1008.md): members pick what their message is about
 * (8 topics); the gym's fixed table decides who reads it. The admin side, PURE:
 *  - TOPIC_READERS: the admin copy of 0158 _talk_readers (held equal to the server and the member app by
 *    test/crm/talkTopics.test.ts), so Settings "Who handles each topic" never says other than the server does;
 *  - the topic chip on a Member messages thread; the Settings card's rows and footnotes, English and Hinglish.
 *    (Hinglish lives here until R-1007 lands; the bell row words then move to hinglish.ts with it.)
 * Feedback about a trainer or the front desk goes to the owner only (approved plan; lead 12 Dec 2026), so the board's
 * footnote says "Questions on these go to the front desk too", not "Questions and feedback".
 */
import type { TalkKind } from './memberMessages';

export type TalkTopic = 'workout' | 'trainer' | 'desk_staff' | 'cleanliness' | 'machines' | 'fees' | 'timings' | 'other';
export const TALK_TOPICS: readonly TalkTopic[] = ['workout', 'trainer', 'desk_staff', 'cleanliness', 'machines', 'fees', 'timings', 'other'];

export const TOPIC_WORDS: Record<TalkTopic, string> = {
  workout: 'My workout',
  trainer: 'A trainer',
  desk_staff: 'Front desk staff',
  cleanliness: 'Cleanliness',
  machines: 'Machines',
  fees: 'Fees and payments',
  timings: 'Timings',
  other: 'Something else',
};

export const TOPIC_WORDS_HI: Record<TalkTopic, string> = {
  workout: 'Meri workout',
  trainer: 'Koi trainer',
  desk_staff: 'Front desk staff',
  cleanliness: 'Safai',
  machines: 'Machines',
  fees: 'Fees aur payment',
  timings: 'Timings',
  other: 'Kuch aur',
};

export type TopicReader = 'owner' | 'desk' | 'trainers';

/** The admin copy of 0158 _talk_readers. */
export const TOPIC_READERS: Record<TalkKind, Record<TalkTopic, readonly TopicReader[]>> = {
  question: {
    workout: ['owner', 'trainers'],
    trainer: ['owner', 'desk'],
    desk_staff: ['owner', 'desk'],
    cleanliness: ['owner', 'desk'],
    machines: ['owner', 'desk'],
    fees: ['owner', 'desk'],
    timings: ['owner', 'desk'],
    other: ['owner', 'desk'],
  },
  feedback: {
    workout: ['owner', 'trainers'],
    trainer: ['owner'],
    desk_staff: ['owner'],
    cleanliness: ['owner', 'desk'],
    machines: ['owner', 'desk'],
    fees: ['owner', 'desk'],
    timings: ['owner', 'desk'],
    other: ['owner', 'desk'],
  },
  complaint: {
    workout: ['owner', 'trainers'],
    trainer: ['owner'],
    desk_staff: ['owner'],
    cleanliness: ['owner', 'desk'],
    machines: ['owner', 'desk'],
    fees: ['owner', 'desk'],
    timings: ['owner', 'desk'],
    other: ['owner'],
  },
};

export function isTalkTopic(v: unknown): v is TalkTopic {
  return typeof v === 'string' && (TALK_TOPICS as readonly string[]).includes(v);
}

/** The chip on a thread ("Machines"); null for an old thread (it keeps its "To:" line). PURE. */
export function topicChip(topic: TalkTopic | null | undefined, hinglish = false): string | null {
  if (!topic) return null;
  return (hinglish ? TOPIC_WORDS_HI : TOPIC_WORDS)[topic];
}

/** Settings "Who handles each topic": one row per topic, in the board's words. */
export const ROUTING_ROWS: readonly { topic: TalkTopic; label: string; who: string; whoHi: string }[] = TALK_TOPICS.map((topic) => {
  const c = TOPIC_READERS.complaint[topic];
  const q = TOPIC_READERS.question[topic];
  if (c.includes('trainers')) return { topic, label: TOPIC_WORDS[topic], who: 'Trainers, you', whoHi: 'Trainers, aap' };
  // Owner-only complaints: "*" when questions still go to the desk too (about a person), "†" when everything else does.
  if (c.length === 1 && q.includes('desk') && TOPIC_READERS.feedback[topic].length === 1) return { topic, label: TOPIC_WORDS[topic], who: 'Only you*', whoHi: 'Sirf aap*' };
  if (c.length === 1) return { topic, label: TOPIC_WORDS[topic], who: 'Front desk, you†', whoHi: 'Front desk, aap†' };
  return { topic, label: TOPIC_WORDS[topic], who: 'Front desk, you', whoHi: 'Front desk, aap' };
});

export const ROUTING_WORDS = {
  title: 'Who handles each topic',
  intro: 'You always see every message. A complaint about a trainer or the front desk goes only to you.',
  foot: ['* Questions on these go to the front desk too.', '† Complaints go only to you.'],
} as const;

export const ROUTING_WORDS_HI = {
  title: 'Kaunsa topic kaun dekhta hai',
  intro: 'Aap har message dekhte hain. Kisi trainer ya front desk ki complaint sirf aapke paas aati hai.',
  foot: ['* Inke sawaal front desk ke paas bhi jaate hain.', '† Complaints sirf aapke paas aati hain.'],
} as const;

/** Hinglish of the staff notes on Member messages on a server with 0158 (memberMessages.ts holds the English). */
export const STAFF_NOTE_WORDS_HI = {
  trainerNote: 'Aapko "Meri workout" wale messages dikhte hain. Trainer, front desk aur baaki topics ke messages owner aur front desk ke paas jaate hain.',
  deskTopicNote: 'Kisi trainer ya front desk ke baare mein feedback aur complaints sirf owner ke paas jaati hain, isliye yahan nahi dikhti. "Meri workout" wale messages bhi nahi.',
} as const;
