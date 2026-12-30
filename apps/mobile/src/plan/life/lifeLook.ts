/**
 * R-1425 (F666): the colours and letters of "MettleUp Plus, free for life". The page is a dark room with warm light, in both
 * looks of the app, in one family with the last page of the New Year reel. No theme tokens: a gym's colours never paint it.
 */
export const LIFE_LOOK = {
  room: '#0E1116',
  glow: '#F0662A',
  ink: '#EEF0F3',
  soft: '#C9CED6',
  ember: '#FF8A4C',
  peach: '#FFB88C',
  /** Words on the ember card. */
  onCard: '#1B0C05',
  line: 'rgba(255, 184, 140, 0.22)',
  plate: 'rgba(255, 184, 140, 0.08)',
} as const;

/** The metal letters P, L, U and S, each with its place from the left (the reel's word, 322 x 111 with its thickness). */
export const PLUS_LETTERS: readonly { x: number; d: string }[] = [
  { x: 0, d: 'M9 0L61 0L76 9L76 51L61 60L25 60L25 100L9 100L0 95L0 5ZM25 35L51 35L51 25L25 25Z' },
  { x: 84, d: 'M9 0L25 0L25 75L66 75L66 100L9 100L0 95L0 5Z' },
  { x: 158, d: 'M0 0L25 0L25 75L55 75L55 0L80 0L80 91L65 100L15 100L0 91Z' },
  { x: 246, d: 'M76 0L76 25L25 25L25 38.5L67 38.5L76 43.5L76 95L67 100L0 100L0 75L51 75L51 61.5L9 61.5L0 56.5L0 5L9 0Z' },
];
export const PLUS_BOX = { w: 326, h: 115 } as const;

/** When each part moves, in ms from the start of the show. All of it is over in under 2.5 seconds. */
export const SHOW = {
  glowMs: 500,
  cardAt: 120,
  cardMs: 780,
  /** The card lands: one strong vibration and the confetti. */
  landAt: 720,
  burstMs: 1650,
  shineAt: 960,
  shineMs: 850,
  wordsAt: 860,
  wordsStep: 110,
  wordsMs: 360,
  /** Design B: the lid flies away before the card comes. */
  boxMs: 420,
} as const;
