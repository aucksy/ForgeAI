/**
 * R-1008 (owner, 12 Dec 2026, "yes to all 5"; plan docs/plans/notifications-complaints-door.md slice 2; note
 * docs/designs/R-1008.md): on a server with 0158 a member picks WHAT a message is about (8 topics), not who reads it.
 * The gym's fixed table decides the readers. A complaint or feedback about a trainer or the front desk reaches the
 * owner only. PURE: the topics, their words, the member app's copy of the table (TOPIC_READERS, held equal to the
 * server's _talk_readers by test/shop/talkTopics.test.ts) and the one readers line under the tiles.
 */
import type { IconName } from '@/components/ui/Icon';

import type { TalkKind } from './gymTalk';

export type TalkTopic = 'workout' | 'trainer' | 'desk_staff' | 'cleanliness' | 'machines' | 'fees' | 'timings' | 'other';
/** The board's order. */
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

export const TOPIC_ICONS: Record<TalkTopic, IconName> = {
  workout: 'dumbbell',
  trainer: 'person',
  desk_staff: 'home',
  cleanliness: 'sparkle',
  machines: 'zap',
  fees: 'list',
  timings: 'clock',
  other: 'chat',
};

/** The screen's words (board "Complaints", member frames). */
export const TOPIC_UI = {
  step1: 'What do you want to send?',
  step2: 'What is your message about?',
  hint: 'For example: The treadmill near the window is not working.',
  send: 'Send message',
  sent: "Sent. Your gym's reply will show here.",
  trainerLabel: 'Which trainer?',
  anyTrainer: 'Any trainer',
  yours: (name: string): string => `${name} (your trainer)`,
} as const;

export type TopicReader = 'owner' | 'desk' | 'trainers';

/**
 * Who reads a message, per kind and topic: the member app's copy of 0158 _talk_readers (the only server copy).
 * 'desk' = signed-in staff not ticked Trainer; 'trainers' = staff ticked Trainer (or the one picked trainer).
 */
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

const gymWords = (gymName: string | null | undefined): string => (gymName ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'your gym';

/**
 * The one line under the tiles: who at the gym reads this message. Never promises more people than the server
 * shows. `trainerName`: a "My workout" question to one picked trainer. PURE.
 */
export function topicReadersLine(kind: TalkKind, topic: TalkTopic, gymName: string | null | undefined, opts: { hasTrainers: boolean; trainerName?: string | null }): string {
  const g = gymWords(gymName);
  const readers = TOPIC_READERS[kind][topic];
  if (readers.includes('trainers')) {
    const name = (opts.trainerName ?? '').replace(/\s+/g, ' ').trim();
    if (name) return `${name} and the owner of ${g} read this.`;
    if (!opts.hasTrainers) return `The owner of ${g} reads this.`;
    // "My workout" is not about a person: steer feedback or a complaint about a trainer to the owner-only tile.
    return `Your trainers and the owner at ${g} read this.${kind === 'question' ? '' : ' About a trainer? Pick A trainer.'}`;
  }
  if (readers.includes('desk')) return `The owner and the front desk staff at ${g} read this.`;
  return `Only the owner of ${g} reads this. Trainers and front desk staff never see it.`;
}

/** The trainer chips show only for a "My workout" question. PURE. */
export function topicNeedsTrainerPick(kind: TalkKind, topic: TalkTopic): boolean {
  return kind === 'question' && topic === 'workout';
}

/** Send stays off until a kind, a topic and some words. PURE. */
export function canSendTopic(kind: TalkKind | null, topic: TalkTopic | null, text: string): boolean {
  return kind != null && topic != null && text.trim().length > 0;
}

/** A sent message's heading: "Complaint · Machines" (no topic: the kind alone). PURE. */
export function topicHeading(kind: TalkKind, topic: TalkTopic | null | undefined): string {
  const k = kind === 'question' ? 'Question' : kind === 'feedback' ? 'Feedback' : 'Complaint';
  return topic ? `${k} · ${TOPIC_WORDS[topic]}` : k;
}
